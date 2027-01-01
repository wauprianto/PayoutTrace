# Test the exact published alpha on a fresh GitHub-hosted runner.
# No publisher access, signing, registry submission, security bypass, or auto-accepted agreements.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Use only a disposable GitHub-hosted runner.' }

$arch = $env:TARGET_ARCHITECTURE
$version = '0.2.0-alpha.1'
$release = 'https://github.com/wauprianto/PayoutTrace/releases/download/v0.2.0-alpha.1'
$shaByArch = @{
    x64   = 'D874918B0DFA214452C6CA8B824B0FE2A7023630F7F2BD4F79011BB136CC1516'
    arm64 = '4607E1979FBC40764AF2D9743A8F3E73B0E9DB7D7F4E3BC3B4AE0BD640AAE74D'
}
$expectedHtml = '2AA0588042BCDCD3FD171227A8A8B93C5D3C664A6B501481DCE8770C689ADCCA'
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
    # Microsoft documents this precise HRESULT as MANIFEST_VALIDATION_WARNING:
    # https://github.com/microsoft/winget-cli/blob/master/doc/windows/package-manager/winget/returnCodes.md
    # The actual 1.28.0 schema URLs are correct per the current community guide. Older
    # v1.11.510 reports only a header-pattern warning. Allow that exact observed
    # warning so that independent installer behavior can be tested; do not claim a
    # clean validation or accept any other warning/error. Exact manifest stays unchanged.
    $output = @(& $wg.Source validate --manifest $manifest 2>&1 | ForEach-Object { $_.ToString().Trim() } | Where-Object { $_ })
    $code = $LASTEXITCODE
    $output | ForEach-Object { Write-Host $_ }
    if ($code -eq 0) {
        if ($output | Where-Object { $_ -match 'Manifest (Warning|Error):' }) {
            throw 'WinGet unexpectedly reported warnings/errors with a success exit code.'
        }
        Add-CheckSummary "- $arch WinGet manifest: clean native validation ($clientVersion)."
        return
    }
    if ($code -ne -1978335192 -or $clientVersion -ne 'v1.11.510') {
        throw "Native manifest validation failed (exit $code; client $clientVersion)."
    }
    $expected = @(
        @{ Type = 'installer'; File = 'Wauprianto.PayoutTrace.Preview.installer.yaml' }
        @{ Type = 'defaultLocale'; File = 'Wauprianto.PayoutTrace.Preview.locale.en-US.yaml' }
        @{ Type = 'version'; File = 'Wauprianto.PayoutTrace.Preview.yaml' }
    )
    $observedWarnings = @($output | Where-Object { $_ -like 'Manifest Warning:*' })
    $otherOutput = @($output | Where-Object {
        $_ -ne 'Manifest validation succeeded with warnings.' -and $_ -notlike 'Manifest Warning:*'
    })
    if ($observedWarnings.Count -ne 3 -or $otherOutput.Count -ne 0 -or
        -not ($output -contains 'Manifest validation succeeded with warnings.')) {
        throw 'Unexpected validation warning or error; not proceeding with install.'
    }
    foreach ($item in $expected) {
        $expectedWarning = 'Manifest Warning: The schema header URL does not match the expected pattern. Value: # yaml-language-server: $schema=https://aka.ms/winget-manifest.' + $item.Type + '.1.28.0.schema.json Line: 1, Column: 25 File: ' + $item.File
        if (-not ($observedWarnings -ccontains $expectedWarning)) {
            throw "Unexpected warning for $($item.File); not proceeding with install."
        }
    }
    Write-Host '::warning::WinGet v1.11.510 validated the current 1.28.0 manifest with only three schema-header URL warnings (HRESULT 0x8A150028). Clean validation on the current supported client remains pending; testing install behavior separately.'
    Add-CheckSummary "- **WARNING: $arch WinGet manifest**: v1.11.510 returned 0x8A150028, three exact schema-header warnings only. This is not clean current-client/community validation; install behavior is checked separately using the unchanged manifest."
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
