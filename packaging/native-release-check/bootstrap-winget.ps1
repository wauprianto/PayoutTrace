# Run in Windows PowerShell on disposable public GitHub-hosted Windows VMs only.
# Install Microsoft's signed App Installer using its published stable bundle +
# matching architecture dependencies. No third-party bootstrap, policy override,
# license bypass, or machine provisioning.
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'wauprianto/PayoutTrace') {
    throw 'This verification must run on the disposable project runner.'
}
$arch = $env:TARGET_ARCHITECTURE
if ($arch -notin @('x64','arm64') -or
    [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant() -ne $arch) {
    throw 'Unexpected native Windows architecture'
}
$client = 'v1.30.320'
$appVersion = [Version]'1.30.320.0'
$base = 'https://github.com/microsoft/winget-cli/releases/download/v1.30.320'
$bundleName = 'Microsoft.DesktopAppInstaller_8wekyb3d8bbwe.msixbundle'
$depsName = 'DesktopAppInstaller_Dependencies.zip'
$bundleHash = 'B2E5161A4E767B18965712A709DDB1B9C01E277A315DEB0E125637FA2E627A3C'
$depsHash = '30201A7A84D2204EC2F22729794F86F726CDE5C6F33437D1E54A2BC113B500A0'
$deps = @{
    x64 = @{
        'Microsoft.VCLibs.140.00_14.0.33519.0_x64.appx' = '9C17B521F9D690A1F504DA5108ED6EEC5669EB3A8FD1331EEF43E40D84E74283'
        'Microsoft.VCLibs.140.00.UWPDesktop_14.0.33728.0_x64.appx' = '077A3D1A5D0622BD3004DCA85F5E192D6E98EC79B83D4AA06766759EA6C09C3D'
        'Microsoft.WindowsAppRuntime.1.8_8000.616.304.0_x64.appx' = 'A31595CC4B5AEBC18466EC24E8D4B566FE0FCAFB52D833B6D139B8691D0E5177'
    }
    arm64 = @{
        'Microsoft.VCLibs.140.00_14.0.33519.0_arm64.appx' = 'C73D0F55DDA331F9DCBEFC99FF5A420B62120773D2917387639382AA478533EE'
        'Microsoft.VCLibs.140.00.UWPDesktop_14.0.33728.0_arm64.appx' = '831118F2F5CAC8E29284E4ECC23BF4236436CCC2EA4A7C225C4946F8CFD29DD3'
        'Microsoft.WindowsAppRuntime.1.8_8000.616.304.0_arm64.appx' = '70A518282C2CE7FF7579870958C059BED48323BEF9B1020632BA10C41BAC27A0'
    }
}
function Assert-Hash([string]$File, [string]$Hash) {
    if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash -cne $Hash) {
        throw "Microsoft asset integrity check failed: $(Split-Path -Leaf $File)"
    }
}
function Add-Summary([string]$Message) {
    Write-Host $Message
    Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Value $Message -Encoding utf8
}
try {
    Import-Module Appx -ErrorAction Stop
    $existing = @(Get-AppxPackage -Name Microsoft.DesktopAppInstaller)
    if ($existing | Where-Object { $_.Version -gt $appVersion }) {
        throw 'A newer App Installer is installed; review/update the official pins rather than downgrade.'
    }
    $work = Join-Path $env:RUNNER_TEMP 'official-winget-1.30.320'
    New-Item -Path $work -ItemType Directory -ErrorAction Stop | Out-Null
    $bundle = Join-Path $work $bundleName
    $depZip = Join-Path $work $depsName
    foreach ($download in @(
        @{ Name=$bundleName; Path=$bundle; Hash=$bundleHash },
        @{ Name=$depsName; Path=$depZip; Hash=$depsHash }
    )) {
        # curl restricts protocols on every redirect, retries only a bounded number
        # of failed official downloads. No credentials are passed.
        & curl.exe --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --max-time 180 "$base/$($download.Name)" --output $download.Path
        if ($LASTEXITCODE -ne 0) { throw "Microsoft download failed: $($download.Name)" }
        Assert-Hash $download.Path $download.Hash
    }
    $expanded = Join-Path $work 'dependencies'
    Expand-Archive -LiteralPath $depZip -DestinationPath $expanded
    $archDeps = Join-Path $expanded $arch
    $depFiles = @()
    foreach ($name in $deps[$arch].Keys) {
        $path = Join-Path $archDeps $name
        Assert-Hash $path $deps[$arch][$name]
        # ARM64 runner images can already have compatible Microsoft framework
        # packages in use by WebExperience. Do not reinstall those dependencies.
        # Microsoft's Add-AppxPackage documentation explicitly permits omitting
        # dependencies already installed for the current user. Keep strict native
        # architecture, identity, signing and minimum-version checks here, and
        # let Windows AppX deployment reject any unmet requirement.
        # https://learn.microsoft.com/en-us/powershell/module/appx/add-appxpackage
        if ($arch -eq 'arm64') {
            $parts = $name -split '_'
            $depName = $parts[0]
            $depVersion = [Version]$parts[1]
            $registered = @(Get-AppxPackage -Name $depName -PackageTypeFilter Framework |
                Where-Object {
                    $_.Name -ceq $depName -and $_.IsFramework -and
                    $_.Publisher -ceq 'CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US' -and
                    $_.Version -ge $depVersion -and
                    "$($_.Architecture)".ToLowerInvariant() -in @($arch, 'neutral') -and
                    "$($_.SignatureKind)" -in @('Store', 'System') -and
                    "$($_.Status)" -eq 'Ok'
                })
            if ($registered.Count -gt 0) {
                Write-Host "Compatible registered Microsoft framework $depName satisfies minimum $depVersion; leave it untouched."
                continue
            }
            Write-Host "No compatible registered signed framework $depName; provide verified dependency package."
        }
        $depFiles += $path
    }
    # OS AppX deployment checks the publisher/signatures and applicability of both
    # the bundle and dependency packages; let any trust, policy or dependency block fail.
    if (-not ($existing | Where-Object { $_.Version -eq $appVersion })) {
        $params = @{ Path=$bundle; ErrorAction='Stop' }
        if ($depFiles.Count -gt 0) { $params.DependencyPath = $depFiles }
        # The signed bundle contains full and stub application packages. Use
        # Microsoft's documented full install selection where the cmdlet supports it.
        if ((Get-Command Add-AppxPackage).Parameters.ContainsKey('StubPackageOption')) {
            $params.StubPackageOption = 'InstallFull'
        }
        Add-AppxPackage @params
    }
    $installed = @(Get-AppxPackage -Name Microsoft.DesktopAppInstaller |
        Where-Object { $_.PackageFamilyName -ceq 'Microsoft.DesktopAppInstaller_8wekyb3d8bbwe' -and $_.Version -eq $appVersion })
    if ($installed.Count -ne 1 -or "$($installed[0].Publisher)" -cne 'CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US' -or
        "$($installed[0].Architecture)".ToLowerInvariant() -ne $arch) {
        throw 'Installed official App Installer package identity/version/architecture did not match.'
    }
    $appAliases = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps'
    $env:Path = "$appAliases;$env:Path"
    Add-Content -LiteralPath $env:GITHUB_PATH -Value $appAliases -Encoding utf8
    $wg = Get-Command winget.exe -CommandType Application -ErrorAction SilentlyContinue
    if (-not $wg) {
        # Documented registration when the user's App Installer alias is absent.
        Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe -ErrorAction Stop
        $wg = Get-Command winget.exe -CommandType Application -ErrorAction SilentlyContinue
    }
    if (-not $wg) { throw 'Official winget.exe alias remains unavailable after registration.' }
    $actual = & $wg.Source --version
    if ($LASTEXITCODE -ne 0 -or "$actual".Trim() -cne $client) {
        throw "Expected WinGet $client, observed $actual"
    }
    Add-Summary "- Official Microsoft WinGet $client installed/registered on $arch after verified hashes and OS signature checks."
}
catch {
    Add-Summary "- **BLOCKED: $arch official Microsoft WinGet $client setup**: $($_.Exception.Message)"
    throw
}
