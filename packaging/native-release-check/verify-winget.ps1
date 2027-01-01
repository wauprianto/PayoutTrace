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
if (-not $shaByArch.ContainsKey($arch)) { throw 'Unexpected architecture' }
$nativeArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
if ($nativeArch -ne $arch) { throw "Runner architecture mismatch: $nativeArch" }

$wg = Get-Command winget.exe -CommandType Application -ErrorAction SilentlyContinue
if (-not $wg) {
    throw 'Official WinGet/App Installer is unavailable on this runner. Do not use unofficial installers or claim native validation.'
}
function Invoke-Wg([string[]]$Arguments) {
    & $wg.Source @Arguments
    if ($LASTEXITCODE -ne 0) { throw "WinGet command failed (exit $LASTEXITCODE): $($Arguments -join ' ')" }
}
Invoke-Wg -Arguments @('--version')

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
    Invoke-Wg -Arguments @('validate', '--manifest', $manifest)
    # Official local-manifest authoring setting only; never disables AV, hash checking,
    # SmartScreen, UAC, or malware scan. The runner is disposable and admin-capable.
    Invoke-Wg -Arguments @('settings', '--enable', 'LocalManifestFiles')
    $localManifests = $true
    Invoke-Wg -Arguments @('install', '--manifest', $manifest, '--scope', 'user',
                          '--architecture', $arch, '--no-upgrade', '--disable-interactivity')
    $installed = $true
    $cmdPath = Find-Alias
    if (-not $cmdPath) { throw 'Expected portable command alias was not created.' }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $cmdPath).Hash -ne $expectedSha) {
        throw 'Installed portable executable differs from the reviewed public binary.'
    }
    $actualVersion = & $cmdPath --version
    if ($LASTEXITCODE -ne 0 -or "$actualVersion".Trim() -ne $version) { throw 'Native launcher version check failed.' }
    & $cmdPath --help
    if ($LASTEXITCODE -ne 0) { throw 'Native launcher help check failed.' }
    $html = Join-Path $env:RUNNER_TEMP 'winget-extracted.html'
    & $cmdPath --extract $html
    if ($LASTEXITCODE -ne 0) { throw 'Native launcher extraction failed.' }
    $expectedHtml = '2AA0588042BCDCD3FD171227A8A8B93C5D3C664A6B501481DCE8770C689ADCCA'
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $html).Hash -ne $expectedHtml) {
        throw 'Extracted HTML differed from the GitHub release app.'
    }
    & $cmdPath --extract $html
    if ($LASTEXITCODE -eq 0) { throw 'Native launcher allowed unexpected overwrite.' }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $html).Hash -ne $expectedHtml) {
        throw 'Failed overwrite attempt modified the HTML.'
    }
    Write-Host 'Native command, executable integrity, extraction, and no-overwrite passed.'
}
finally {
    try {
        # Only remove the package installed by this check. No --purge, unknown package
        # selection, or modification of other software. Partial install alias is also scoped.
        if ($installed -or (Find-Alias)) {
            Invoke-Wg -Arguments @('uninstall', '--manifest', $manifest, '--disable-interactivity')
            if (Find-Alias) { throw 'Portable alias remained after uninstall.' }
            Write-Host 'WinGet uninstall and alias cleanup passed.'
        }
    }
    finally {
        if ($localManifests) { Invoke-Wg -Arguments @('settings', '--disable', 'LocalManifestFiles') }
    }
}
exit 0
