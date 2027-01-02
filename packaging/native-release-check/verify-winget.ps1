# Test the exact published alpha on a fresh GitHub-hosted runner.
# No publisher access, signing, registry submission, security bypass, or auto-accepted agreements.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Use only a disposable GitHub-hosted runner.' }

$arch = $env:TARGET_ARCHITECTURE
$version = '0.3.0-alpha.2'
$release = 'https://github.com/wauprianto/PayoutTrace/releases/download/v0.3.0-alpha.2'
$shaByArch = @{
    x64   = 'B33250D6D0417E4F55CDFA0C07FD34074761E43B7F9A84337E019F30ECBB11CC'
    arm64 = '69BF05ED7F48B04C73889437ACD2ABECEDBAC9DCF1EBF39D17C7B61222FA18BB'
}
$expectedHtml = 'EBF15A8F8630C7F4A370E1B58AA2FCFEE823BE6F6BAE30E650BC913BB960A539'
if (-not $shaByArch.ContainsKey($arch)) { throw 'Unexpected architecture' }
$nativeArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
if ($nativeArch -ne $arch) { throw "Runner architecture mismatch: $nativeArch" }

function Add-CheckSummary([string]$Message) {
    Write-Host $Message
    if ($env:GITHUB_STEP_SUMMARY) {
        Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Value $Message
    }
}

$manifest = (Resolve-Path (Join-Path $PSScriptRoot 'winget')).Path
$installer = Get-Content -LiteralPath (Join-Path $manifest 'Wauprianto.PayoutTrace.Preview.installer.yaml') -Raw
foreach ($a in $shaByArch.Keys) {
    if (-not $installer.Contains("$release/PayoutTrace-$version-windows-$a.exe") -or
        -not $installer.Contains($shaByArch[$a])) { throw "Reviewed artifact pins missing for $a" }
}
$expectedSha = $shaByArch[$arch]
$download = Join-Path $env:RUNNER_TEMP "PayoutTrace-$version-windows-$arch.exe"
Invoke-WebRequest -Uri "$release/PayoutTrace-$version-windows-$arch.exe" -OutFile $download
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $download).Hash -ne $expectedSha) {
    throw 'Published executable checksum mismatch.'
}
Write-Host "Downloaded SHA256 matches reviewed $arch binary"
$signature = Get-AuthenticodeSignature -LiteralPath $download
Write-Host "Authenticode status: $($signature.Status). Do not bypass security prompts or policy."
# The published asset is unsigned. An antivirus or OS block is a legitimate failure.

function Test-Launcher([string]$Exe, [string]$Name) {
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Exe).Hash -ne $expectedSha) {
        throw 'Portable executable differs from the reviewed public binary.'
    }
    $actualVersion = & $Exe --version
    if ($LASTEXITCODE -ne 0 -or "$actualVersion".Trim() -ne $version) { throw 'Native launcher version check failed.' }
    & $Exe --help
    if ($LASTEXITCODE -ne 0) { throw 'Native launcher help check failed.' }
    $html = Join-Path $env:RUNNER_TEMP "$Name-extracted.html"
    if (Test-Path -LiteralPath $html) { throw 'Extraction test file unexpectedly already present.' }
    & $Exe --extract $html
    if ($LASTEXITCODE -ne 0) { throw 'Native launcher extraction failed.' }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $html).Hash -ne $expectedHtml) {
        throw 'Extracted HTML differed from the GitHub release app.'
    }
    & $Exe --extract $html
    if ($LASTEXITCODE -eq 0) { throw 'Native launcher allowed unexpected overwrite.' }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $html).Hash -ne $expectedHtml) {
        throw 'Failed overwrite attempt modified the HTML.'
    }
}
# Independent native launcher evidence is useful even when WinGet itself is not present.
# This does not override Windows security checks, and it never counts as a WinGet install.
Test-Launcher -Exe $download -Name "direct-$arch"
Add-CheckSummary "- $arch direct launcher: published SHA-256, native version/help, HTML extraction hash and no-overwrite passed."
$wg = Get-Command winget.exe -CommandType Application -ErrorAction SilentlyContinue
if (-not $wg) {
    Add-CheckSummary "- **BLOCKED: $arch native WinGet**: official App Installer/WinGet is unavailable on this runner; no manifest installation was attempted."
    throw 'Official WinGet/App Installer is unavailable on this runner. Do not use unofficial installers or claim native validation.'
}
function Invoke-Wg([string[]]$Arguments) {
    & $wg.Source @Arguments
    if ($LASTEXITCODE -ne 0) { throw "WinGet command failed (exit $LASTEXITCODE): $($Arguments -join ' ')" }
}
$clientOutput = & $wg.Source --version
if ($LASTEXITCODE -ne 0) { throw 'Could not determine official WinGet version.' }
$clientVersion = "$clientOutput".Trim()
Write-Host "Official WinGet client: $clientVersion"

function Test-CommunityManifest {
    # Beta readiness requires clean validation on the official pinned current client.
    # A warning or nonzero exit is a hard failure, not an install substitute.
    if ($clientVersion -cne 'v1.30.320') { throw "Expected official WinGet v1.30.320, observed $clientVersion" }
    $output = @(& $wg.Source validate --manifest $manifest 2>&1 | ForEach-Object { $_.ToString().Trim() } | Where-Object { $_ })
    $code = $LASTEXITCODE
    $output | ForEach-Object { Write-Host $_ }
    if ($code -ne 0 -or ($output | Where-Object { $_ -match '(?i)warning|error' })) {
        throw "Native manifest requires clean validation (exit $code; client $clientVersion)."
    }
    Add-CheckSummary "- $arch WinGet manifest: clean native validation ($clientVersion)."
}
$alias = 'payouttrace-studio-preview.exe'
function Find-Alias {
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $env:Path = "$machinePath;$userPath;$env:Path"
    $cmd = Get-Command $alias -CommandType Application -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $link = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\$alias"
    if (Test-Path -LiteralPath $link) { return $link }
    return $null
}
if (Find-Alias) { throw 'The portable alias was unexpectedly present before install.' }
$localManifests = $false
$installed = $false
try {
    Test-CommunityManifest
    # Official local-manifest authoring setting only; never disables AV, hash checking,
    # SmartScreen, UAC, or malware scan. The runner is disposable and admin-capable.
    Invoke-Wg -Arguments @('settings', '--enable', 'LocalManifestFiles')
    $localManifests = $true
    Invoke-Wg -Arguments @('install', '--manifest', $manifest, '--scope', 'user',
                          '--architecture', $arch, '--no-upgrade', '--disable-interactivity')
    $installed = $true
    $cmdPath = Find-Alias
    if (-not $cmdPath) { throw 'Expected portable command alias was not created.' }
    Test-Launcher -Exe $cmdPath -Name "winget-$arch"
    Add-CheckSummary "- $arch WinGet install: command alias, executable SHA-256, version/help, HTML hash and no-overwrite passed."
}
finally {
    try {
        # Only remove the package installed by this check. Microsoft documents that
        # uninstall can query the Store by default, and --source winget avoids that
        # unrelated source/agreement. In v1.11.510, --manifest and --source are
        # mutually exclusive; use the exact installed display name/version/user scope.
        # https://learn.microsoft.com/en-us/windows/package-manager/winget/uninstall
        # --preserve retains portable user files. No purge, agreement acceptance,
        # source removal, force, or ambiguous selection is used.
        if ($installed -or (Find-Alias)) {
            Invoke-Wg -Arguments @('uninstall', '--name', 'PayoutTrace Preview', '--exact',
                                  '--version', $version, '--scope', 'user', '--source', 'winget',
                                  '--preserve', '--disable-interactivity')
            if (Find-Alias) { throw 'Portable alias remained after uninstall.' }
            Add-CheckSummary "- $arch WinGet uninstall and alias cleanup passed."
        }
    }
    finally {
        if ($localManifests) { Invoke-Wg -Arguments @('settings', '--disable', 'LocalManifestFiles') }
    }
}
exit 0
