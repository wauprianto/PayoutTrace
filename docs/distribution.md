# Distribution / Distribusi

PayoutTrace is an **offline, whole-IDR reconciliation engine and viewer**. This
document describes the **published TraceFlow 0.3.0-alpha.2 / Python 0.3.0a2** and preserves the previous alpha's historical verification. Neither is a stable or certified accounting product.
The repository contains build and platform templates; those files are not
evidence of a published package. Do not advertise a registry, DOI, marketplace
addon, stable production claim, or signed Windows binary without approval and evidence; distinguish an owner dashboard status from independent anonymous access.

## TraceFlow distribution (0.3.0-alpha.2)

The [release evidence](releases/0.3.0-alpha.2.md) confirms GitHub Release, npm next, PyPI and GHCR publication. All eight release downloads match the CI artifact hashes; both installed CLIs reproduced the synthetic demo and verified six output checksums. Subsequent owner-approved distribution, checked 2 January 2027 WIB:

| Channel | Current status and evidence |
| --- | --- |
| GitHub Release | [v0.3.0-alpha.2](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2), eight exact assets; unsigned Windows binaries. |
| npm / PyPI | [0.3.0-alpha.2](https://www.npmjs.com/package/payouttrace/v/0.3.0-alpha.2) / [0.3.0a2](https://pypi.org/project/payouttrace/0.3.0a2/), fresh installs; npm next, not latest. |
| GHCR / Docker Hub | [GHCR](https://github.com/wauprianto/PayoutTrace/pkgs/container/payouttrace) / [Docker Hub](https://hub.docker.com/r/wauprianto/payouttrace/tags), tag `0.3.0-alpha.2`. Anonymous HTTP 200 and identical OCI index `sha256:f5e508047cf434f3f5fb2e4eaae023568da353d306c79407fba67bf135174b31`, Linux AMD64/ARM64 and two attestations. [Mirror CI](https://github.com/wauprianto/PayoutTrace/actions/runs/53251591760) verify/publish passed, hosted AMD64 runtime; no physical ARM64 runtime claim. Temporary tokens deactivated and secret removed. |
| Homebrew | [Owner tap](https://github.com/wauprianto/homebrew-payouttrace) alpha.2: `brew install wauprianto/payouttrace/payouttrace`. [Main CI](https://github.com/wauprianto/homebrew-payouttrace/actions/runs/53245848496) audit/install/test/uninstall on Apple Silicon macOS ARM64 and Linux x64. Intel macOS and Linux ARM64 not verified; no Core listing. |
| Zenodo | [Version DOI](https://doi.org/10.5281/zenodo.25888801) · [Concept DOI](https://doi.org/10.5281/zenodo.25888800). Open Software archive, MIT, 175 files; anonymous download SHA-256/MD5 verified. [Evidence](zenodo.md); not peer review. |
| Odoo Apps | [PayoutTrace Sales Export v19.0](https://apps.odoo.com/apps/modules/19.0/payouttrace_odoo) owner dashboard shows published and Download for v19.0. Free module 19.0.0.2.1 on [19.0 branch](https://github.com/wauprianto/PayoutTrace/tree/19.0). [Lifecycle CI](https://github.com/wauprianto/PayoutTrace/actions/runs/53243311070) passed. Anonymous catalog verification HTTP 403; independent download and seller production not verified. |
| WinGet | [PR #525480](https://github.com/microsoft/winget-pkgs/pull/525480) open: `Wauprianto.PayoutTrace.Preview` 0.3.0-alpha.2. [Microsoft confirmed the CLA](https://github.com/microsoft/winget-pkgs/runs/164899093873). [Package validation](https://github.com/microsoft/winget-pkgs/pull/525480/checks) is pending. [Hosted native x64/ARM64 verification](https://github.com/wauprianto/PayoutTrace/actions/runs/53243104988) passed. **Not yet a public WinGet catalog listing.** |

### WinGet Preview verification

The proposed portable command `payouttrace-studio-preview` opens the offline HTML viewer. For the Node or Python CLI, use the pinned packages above. Until catalog publication, Windows users can open the checksum-verified `PayoutTrace.html` from the [GitHub release](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2).

After Microsoft merges and publishes the package, use these read-only checks on Windows before documenting an installation. Match the exact identifier, version and architecture to the release. The preview binaries are unsigned.

```powershell
winget search --id Wauprianto.PayoutTrace.Preview --exact --source winget
winget show --id Wauprianto.PayoutTrace.Preview --exact --version 0.3.0-alpha.2 --source winget
```

No additional SDK version, tag, release asset or production certification results from these distribution routes.

## Previous verified release (snapshot before alpha.2 distribution, 2 January 2027 WIB)

| Channel | Verified status |
| --- | --- |
| GitHub | [v0.3.0-alpha.1](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.1), source tag `fd414ccca17cefaaf88c8d760ccce66301ece0e9`, eight downloadable assets byte-verified against the CI build. |
| npm | [0.3.0-alpha.1](https://www.npmjs.com/package/payouttrace/v/0.3.0-alpha.1) published with signed provenance via [Trusted Publishing recovery](https://github.com/wauprianto/PayoutTrace/actions/runs/53217515970), exact CI tarball, installed and verified. `next` is 0.3.0-alpha.1; `latest` remains 0.2.0-alpha.1, not stable. |
| PyPI | [0.3.0a1](https://pypi.org/project/payouttrace/0.3.0a1/) wheel and sdist byte-identical to CI; fresh wheel installation and demo verified. |
| GHCR | `ghcr.io/wauprianto/payouttrace:0.3.0-alpha.1`; anonymous AMD64/ARM64 manifest verified, fresh public runtime not independently tested. |
| Homebrew / WinGet / Docker Hub / Odoo Apps / Zenodo | At the alpha.1 snapshot, no new publication; prior Homebrew tap served 0.2 alpha. See current matrix above. |

**Immutable package metadata:** the published npm and PyPI archives contain the README from the time they were built, which may say “candidate.” The published tag, checksums, registry versions and current repository documentation are the authority for actual status. Do not overwrite or republish the same version to change a description. Update package documentation in a separately approved future release.

Historical pins for the previous verified alpha: `npm install payouttrace@0.3.0-alpha.1`; `python -m pip install payouttrace==0.3.0a1`; `docker pull ghcr.io/wauprianto/payouttrace:0.3.0-alpha.1`. See the [previous release evidence](releases/0.3.0-alpha.1.md). The historical table below preserves the 0.2-alpha evidence; subsequent install examples below use the TraceFlow version unless explicitly marked otherwise.

## Historical verified release status (1 January 2027)

| Channel | Status and evidence |
| --- | --- |
| GitHub Release | [v0.2.0-alpha.1](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.2.0-alpha.1), exact commit `ee68f0bbe32c75075660ef54a1c0764cf11617e5`, downloadable alpha artifacts and checksum manifest. |
| PyPI | [0.2.0a1](https://pypi.org/project/payouttrace/0.2.0a1/) published; fresh install reproduced synthetic demo (12,450 orders, unexplained absolute residual IDR 3,750,000). 13 constituent wheel files and 33 constituent sdist files match the GitHub archives byte-for-byte; compressed archive hashes differ, so use the checksum for the actual asset downloaded. |
| GHCR | [Public image package](https://github.com/wauprianto/PayoutTrace/pkgs/container/payouttrace), tag `0.2.0-alpha.1`; anonymous multi-architecture AMD64 and ARM64 manifests verified; release gate/build/publication CI passed. Fresh public image runtime was not independently tested. |
| npm | Published [0.2.0-alpha.1](https://www.npmjs.com/package/payouttrace/v/0.2.0-alpha.1); clean registry install and demo verified. Public tarball SHA-256 equals GitHub asset. At the time of the 0.2 release, `next` and `latest` pointed to that alpha. No stable release. npm Trusted Publishing is configured for `wauprianto/PayoutTrace`, `release.yml`, environment `npm` for future versions; the 0.2 release was published interactively. Do not republish it. |
| WinGet | Candidate x64 install and uninstall passed in hosted Windows with a client schema-header warning; ARM64 direct executable passed but official client unavailable on runner. Direct x64 and ARM64 launcher tests passed on hosted runners (not physical devices). No winget-pkgs public listing yet. |
| Homebrew | Public [owner tap](https://github.com/wauprianto/homebrew-payouttrace), exact formula audited, installed, tested and uninstalled on hosted macOS ARM64. Intel/Linux coverage pending. No Homebrew Core listing claimed. Install with `brew install wauprianto/payouttrace/payouttrace`. |
| Odoo | [Local Odoo 19/PostgreSQL synthetic integration](odoo.md) passed clean install, three framework tests, API ACL and desktop JSON/mobile-viewport CSV. Odoo Apps submission and external production compatibility remain open. |
| Docker Hub / Zenodo | Not verified as public. No Docker Hub or DOI claims. |

## Build and use locally

From the repository root with Node 20+:

```sh
npm test
npm run build
npm pack
node bin/payouttrace.js --help
python -m pip install -e ./python --no-deps
payouttrace-py --help
python -m unittest discover -s python/tests -v
python -m unittest discover -s packaging/tests -v
```

For the published alpha, download `PayoutTrace.html` and `SHA256SUMS.txt` from the GitHub release. For a source build, open `dist/PayoutTrace.html` directly in a modern browser. It contains the
application and synthetic examples, runs without Node, and works without a
network connection. Import and reconciliation happen in the browser; real
customer reports should not be published in a GitHub issue or CI artifact.

### npm: TraceFlow alpha

Use Node 20+ and pin the pre-release after verifying registry availability:

```sh
npm install payouttrace@0.3.0-alpha.2
npx payouttrace demo --out demo-js
npx payouttrace verify --dir demo-js
```

For local package install, download the exact `payouttrace-0.3.0-alpha.2.tgz` asset and verify the checksum before `npm install ./payouttrace-0.3.0-alpha.2.tgz`. The `next` tag points to 0.3 alpha; `latest` remains 0.2 alpha.

### Python: TraceFlow alpha

Use Python 3.10+ in an isolated virtual environment:

```sh
python -m pip install payouttrace==0.3.0a2
python -m payouttrace demo --out demo-python
python -m payouttrace verify --dir demo-python
```

Use a new output directory. For offline installs, download the wheel from GitHub and verify its matching release checksum.

### Docker: local machine only

Docker serves the **same offline viewer** from a read-only HTTP server. The
container is not a backend/API/upload service. Use the public, version-pinned GHCR image or [Docker Hub mirror](dockerhub-mirror-alpha2.md) (`wauprianto/payouttrace:0.3.0-alpha.2`):

```sh
docker pull ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p 127.0.0.1:8080:8080 ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
```

Alternatively build locally:

```sh
docker build -t payouttrace:local .
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p 127.0.0.1:8080:8080 payouttrace:local
```

Open http://localhost:8080. Always publish only to loopback
(`127.0.0.1:8080:8080`), not all interfaces, and do not reverse proxy this
container or deploy it as a multi-user service. Host checks, method and route
restrictions, non-root user, restrictive CSP, no-store responses and no
file-mount/upload routes are defense in depth, not a substitute for a separate
authenticated architecture. Do not add credentials, secrets or exports to the
image. The official Node base image is pinned by multi-architecture digest;
update it as part of an approved security/release review.

### Windows offline launcher (no Node.js)

Build the HTML first, then use the verified official Go toolchain 1.26.12:

```sh
npm run build
python packaging/build-launcher.py --out launcher-dist
```

The script cross-builds AMD64 and ARM64 portable Windows executables, embedding
the HTML and project/Go runtime licenses. On Windows, launch the matching
executable to open the offline app, or use the non-overwriting
`--extract NEW_FILE.html`, `--help`, `--version` and `--license` switches.
The default launcher creates a fresh temporary HTML file containing **only
static program bytes**; the operating system may clean the file later. There
is no automatic customer-data storage, network client or administrator
installation. These executables are unsigned. Direct launcher tests on hosted x64 and ARM64 Windows runners passed; physical-device and Windows Defender/SmartScreen validation plus code-signing decisions remain required before broad distribution. Do not instruct users to bypass security warnings.

The launcher is an offline-viewer distribution, not a replacement for the
full Node/Python CLI. WinGet would provision this viewer and its
`payouttrace-studio-preview` command (submission pending); Homebrew provisions the Node CLI.

## Release workflow (manual, owner-approved)

Trusted Publishing is configured for npm (environment `npm`) and PyPI (environment `pypi`) on `wauprianto/PayoutTrace` / `release.yml`. GitHub Releases and GHCR use scoped workflow permissions. The publication of 0.3 alpha used an immutable source tag and a separate one-time npm-only recovery; do not rerun that recovery after completion. See [release evidence](releases/0.3.0-alpha.1.md).

The CI workflow tests Node 20/22/24, Linux/Windows/macOS, Python, cross-SDK
checks, browser workflows, TypeScript, container smoke tests, Odoo pure logic,
and a native Windows x64 launcher extraction smoke test. Actual CI completion
must be checked for each release; a local build or YAML lint is not evidence of
runner execution.

`.github/workflows/release.yml` runs **only** via manual workflow dispatch.
No push, tag, PR, or merge event publishes. All publishing switches are off by
default. Before invoking:

1. Review implementation, test evidence, licenses (including all bundled assets),
   privacy, version metadata, and release notes. Verify all CI jobs pass on the
   exact current `main` commit. Configure and protect the release environments
   `github-release`, `npm`, `pypi`, `ghcr`, `dockerhub` as applicable
   (approved reviewer, deployment branches/tags as supported; do not assume
   these protections are already configured).
2. With owner approval, create a reviewed tag matching the package version
   (for example `v0.3.0-alpha.1` after approval) on that exact commit. The workflow
   refuses a missing or different tag, main/CI mismatch, version mismatch,
   fork repository or wrong confirmation.
3. Run **PayoutTrace manual release** from `main`. Enter the reviewed tag and
   the exact confirmation matching the approved tag (e.g. `RELEASE v0.3.0-alpha.1`). Select **only** authorized
   targets. All-off still builds and verifies downloadable artifacts without
   registry publication; use that mode first to review output. The workflow
   produces the npm tarball, Python wheel/sdist, offline HTML, Windows x64/arm64
   binaries, source-only Odoo module ZIP and `SHA256SUMS.txt`.
4. Independently verify the available assets and checksums, clean installation
   from each registry, metadata and release visibility. Never reuse a published
   immutable version, force-tag, overwrite a release, or retry a successful
   target merely because a different registry failed. Registries are separate
   transactions; partial results are possible.

| Target | Prepared | Remaining owner gates for pending channels or future releases (do not republish existing versions) |
| --- | --- | --- |
| GitHub Release | Versioned files + SHA-256 manifest, explicit pre-release flag | Review and run the gated release; inspect asset hashes/release visibility |
| npm | `payouttrace` tarball, Node 24 + OIDC trusted publication | Confirm/reserve exact package name on npm, bootstrap first package using npm's supported interactive process, configure repository `wauprianto/PayoutTrace`, workflow `release.yml`, environment `npm`. No token in source. Alpha publishes under `next`, not `latest`. Verify the live package/version afterwards. |
| PyPI | Wheel/sdist, OIDC trusted publish environment | Confirm the name `payouttrace`; configure a pending trusted publisher if this is a new project, or an existing project's publisher, for repo `wauprianto/PayoutTrace`, workflow `release.yml`, environment `pypi`. Verify actual published files and hash/install afterwards. |
| GitHub Packages | GHCR versioned container (AMD64/ARM64) | Approve target, confirm linked repository permissions and package visibility. GHCR may create a private package initially; make it public only through an explicitly authorized GitHub package visibility change. This does not claim a scoped npm package in GitHub Packages. |
| Docker Hub | Versioned container (AMD64/ARM64), SBOM/provenance | Confirm authorized owner/namespace and create the public repository; set environment `dockerhub` variable `DOCKERHUB_USERNAME` and environment secret `DOCKERHUB_TOKEN` via owner's secure UI. Confirm free limits and avoid build-cloud/paid extras. Do not expose the application service to internet. |
| Homebrew | Formula template from the same npm tarball distributed via GitHub Release | Generate only after actual public assets verify; create/authorize a tap repo, run `brew audit` / `brew install` / `brew test` on macOS and Linux, then submit. Prefer owner tap for alpha rather than claiming Homebrew Core inclusion. |
| WinGet | Version/installer/defaultLocale templates for two portable binaries | Generate only after public release asset verification, validate native architecture and installer behavior, run `winget validate`, verify publisher/package identifier, then submit to Microsoft winget-pkgs for review. Do not advertise inclusion during review. |
| Zenodo | `CITATION.cff`, `.zenodo.json` | Use the existing Zenodo concept for separately approved future releases; review exact source and metadata, verify public DOI and ZIP, and avoid duplicate records or automatic GitHub archival without explicit consent. |
| Odoo Apps | Odoo addon source ZIP | Local Odoo 19/PostgreSQL installation and company-authorization tests passed on synthetic data. Production/upgrade compatibility, store metadata, explicit submission and vendor approval remain separate gates. |

### Homebrew and WinGet generation after a real release

Before an asset exists, templates under `packaging/homebrew` and
`packaging/winget` contain placeholders deliberately. Do not copy them into
public package repositories. Once the reviewed release is actually published:

```sh
python packaging/generate-platform-manifests.py \
  --version 0.3.0-alpha.1 --out platform-manifests
```

The generator reads the actual published GitHub release and release assets from
this repository, checks the exact version, known URL, size, SHA-256 manifest
and GitHub asset digest when available, then writes the populated Homebrew
formula and WinGet manifests into a new directory. Corrupt, missing, mismatched,
draft, or unpublished assets fail closed. The hashes refer to the published
bytes, not guessed local build values. Review the generated data and test
natively before submitting to the registries. On an appropriate machine with
Homebrew or WinGet installed use the official validation procedure (see links).

## Ringkasan bahasa Indonesia

**Status 2 Januari 2027 WIB:** alpha.2 terbit di GitHub, npm next, PyPI, GHCR, [Docker Hub](https://hub.docker.com/r/wauprianto/payouttrace/tags), [tap Homebrew pemilik](https://github.com/wauprianto/homebrew-payouttrace) dan arsip [Zenodo DOI versi](https://doi.org/10.5281/zenodo.25888801). Docker Hub dan GHCR mempunyai digest indeks OCI identik; AMD64/ARM64 tersedia, runtime AMD64 diuji hosted. Homebrew Apple Silicon macOS dan Linux x64 lulus; bukan Homebrew Core. [Odoo Apps](https://apps.odoo.com/apps/modules/19.0/payouttrace_odoo) berstatus published pada dashboard pemilik, modul 19.0.0.2.1; akses anonim HTTP 403 sehingga unduhan katalog belum terverifikasi independen. [WinGet PR #525480](https://github.com/microsoft/winget-pkgs/pull/525480) sudah diajukan. [Microsoft mengonfirmasi CLA](https://github.com/microsoft/winget-pkgs/runs/164899093873). Validasi paket masih berjalan dan penampil Preview **belum masuk katalog**. Publikasi bukan validasi seller atau gerbang beta.

Catatan historis alpha 0.2: versi ini telah terbit di GitHub Release, PyPI 0.2.0a1 dan GHCR publik 0.2.0-alpha.1. Registry npm 0.2.0-alpha.1 dan tap Homebrew juga terbit; Docker Hub, WinGet, Zenodo dan Odoo Apps belum diklaim terbit. Aplikasi HTML
bisa dipakai offline; Docker hanya menyajikan file HTML di mesin lokal,
bukan tempat untuk data pelanggan atau web SaaS publik. Jalankan perintah
Docker dengan binding `127.0.0.1`, jangan membuka port publik. Launcher
Windows mendukung x64/ARM64, memuat HTML tanpa Node.js; tes launcher langsung pada runner hosted keduanya lulus, bukan pada perangkat fisik. Launcher belum ditandatangani. Kandidat WinGet x64 lulus instalasi dan uninstall pada runner (masih ada peringatan header schema pada client lama); formula tap Homebrew lulus audit/install/test/uninstall pada runner macOS ARM64; Intel/Linux belum diverifikasi.

Setiap kanal publikasi memerlukan persetujuan pemilik: pastikan CI untuk
commit main yang tepat lulus; tinjau lisensi, privasi, metadata dan catatan
rilis; verifikasi tag. Jalankan workflow manual dengan semua target
dinonaktifkan dahulu untuk meninjau artefak dan SHA-256, kemudian aktifkan
hanya kanal yang disetujui. OIDC npm/PyPI dan token Docker Hub perlu
konfigurasi melalui dashboard resmi, bukan dibagikan melalui chat atau
disimpan di repository. Homebrew/WinGet baru menghasilkan manifest
publikasi setelah file rilis publik dan SHA-256 berhasil diverifikasi.
Zenodo baru boleh mencantumkan DOI setelah arsip publik benar-benar terbit.
Instalasi Odoo 19 lokal dengan PostgreSQL, tiga tes framework, ACL API dan ekspor synthetic lulus; validasi produksi tetap terpisah dari status katalog Odoo Apps. Jika kanal gagal sementara
kanal lain berhasil, jangan ulangi publikasi versi yang sudah terbit.

## Official references

- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
- [PyPI Trusted Publishing](https://docs.pypi.org/trusted-publishers/)
- [Docker build workflows](https://docs.docker.com/build/ci/github-actions/)
- [GitHub Packages Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Homebrew Node formula guidance](https://docs.brew.sh/Language-Specific-Formulae) and [checksums](https://docs.brew.sh/Checksum-Requirements)
- [WinGet manifest guidance](https://learn.microsoft.com/en-us/windows/package-manager/package/manifest)
- [Zenodo enable repository](https://help.zenodo.org/docs/vcs/enable-repository/) and [software metadata](https://help.zenodo.org/docs/vcs/describe-software/zenodo-json/)
