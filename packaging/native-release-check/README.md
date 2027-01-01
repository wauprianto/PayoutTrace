# Native validation overlay: PayoutTrace alpha

Copy this overlay into a separate, reviewed **PR branch** of the public
PayoutTrace repository. Do not merge it or update the original tagged
release merely to run native checks. The PR-only workflow uses ordinary
GitHub-hosted standard macOS (ARM64/Intel) and Windows (x64/ARM64) runners,
which GitHub currently provides without compute charges for public repositories.
No package publication, tag mutation, registry credential or account sign-in
is needed. It does not invoke the release workflow.

Only PRs from this same repository trigger native jobs. Treat runner
availability, client support, timeouts, or actual failure as failure/pending
evidence, not a green result.

## What it tests

- Both macOS architectures: download the exact release tarball and verify
  its SHA-256, initialize a local ephemeral git tap, audit the formula,
  install from the reviewed release, run Homebrew's formula test plus
  independent synthetic reconciliation, and uninstall/untap.
- Both Windows architectures: require the runner's official App Installer/
  WinGet; verify the exact downloaded binary hash and report Authenticode
  status; run `winget validate`; enable the documented LocalManifestFiles
  authoring capability only inside this disposable runner; install under
  user scope from the exact local multi-file manifest; verify the installed
  command alias and binary SHA-256, launcher help/version, embedded HTML hash
  and overwrite refusal; uninstall the matching manifest and verify alias
  cleanup; disable LocalManifestFiles in the finally block.

Current release is unsigned. No hash bypass, `Unblock-File`, antivirus
disablement, security policy downgrade, developer mode or automatic agreement
acceptance is included. A security block is a real failed validation; do not
work around it. Both test binaries are public exact release artifacts.

## Remaining limits before WinGet community submission

Hosted runner WinGet can be missing, outdated for schema 1.28, or behave
differently from physical Windows / Windows Sandbox (including symlink,
administrator policy and SmartScreen/Defender behavior). Native CLI smoke on a
runner does not prove GUI/default browser launches, physical-device usability,
Microsoft validation, signing, or Store acceptance. The owner must complete
any required Microsoft CLA personally. Review the Microsoft repository's current
PR template and duplicate checks again before opening a manifest-only PR.
This workflow neither submits a PR to Microsoft nor proves package inclusion.

Sources:
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- https://docs.brew.sh/Tap-Trust
- https://docs.brew.sh/How-to-Create-and-Maintain-a-Tap
- https://learn.microsoft.com/windows/package-manager/winget/validate
- https://learn.microsoft.com/windows/package-manager/winget/install
- https://learn.microsoft.com/windows/package-manager/winget/uninstall
- https://github.com/microsoft/winget-pkgs/blob/master/doc/FirstContribution.md

### Verified first native run and compatibility note

Run 53155869667 on PR #2 recorded a full macOS ARM64 install, formula test,
synthetic CLI and uninstall pass. Its strict audit only rejected an explicit
version identical to the URL-scanned version, now removed. Intel strict audit
also failed; the installation was cancelled before completion. WinGet x64
runner v1.11.510 downloaded the correct unsigned binary, then returned the
documented validation-warning HRESULT 0x8A150028 for the three correct 1.28.0
schema URLs. No installation occurred in that run. Official WinGet was missing
on Windows ARM64. The revised script tests the direct native launcher even
when WinGet is absent, marks that install specifically BLOCKED, and only
continues past the exact known header-warning on v1.11.510. This remains a
warning, not clean supported-client/community validation. Any other warning,
exit code or security block is fatal. Actual rerun results must be checked.
