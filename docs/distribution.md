# Distribution / Distribusi

PayoutTrace is an **offline, whole-IDR reconciliation engine and viewer**. This
document describes the 0.2.0-alpha.1 / Python 0.2.0a1 **release candidate**.
The repository contains build and platform templates; those files are not
evidence of a published package. Do not advertise a registry, DOI, marketplace
addon, stable production claim, or signed Windows binary until that target has
been approved and verified independently.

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

Open `dist/PayoutTrace.html` directly in a modern browser. It contains the
application and synthetic examples, runs without Node, and works without a
network connection. Import and reconciliation happen in the browser; real
customer reports should not be published in a GitHub issue or CI artifact.

### Docker: local machine only

Docker serves the **same offline viewer** from a read-only HTTP server. The
container is not a backend/API/upload service. Build locally:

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
installation. These executables are unsigned; native device and Windows
Defender/SmartScreen validation plus code-signing decisions are required before
broad distribution. Do not instruct users to bypass security warnings.

The launcher is an offline-viewer distribution, not a replacement for the
full Node/Python CLI. WinGet would provision this viewer and its
`payouttrace-studio` command; Homebrew would provision the Node CLI.

## Release workflow (manual, owner-approved)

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
   (for this candidate `v0.2.0-alpha.1`) on that exact commit. The workflow
   refuses a missing or different tag, main/CI mismatch, version mismatch,
   fork repository or wrong confirmation.
3. Run **PayoutTrace manual release** from `main`. Enter the reviewed tag and
   the exact confirmation `RELEASE v0.2.0-alpha.1`. Select **only** authorized
   targets. All-off still builds and verifies downloadable artifacts without
   registry publication; use that mode first to review output. The workflow
   produces the npm tarball, Python wheel/sdist, offline HTML, Windows x64/arm64
   binaries, source-only Odoo module ZIP and `SHA256SUMS.txt`.
4. Independently verify the available assets and checksums, clean installation
   from each registry, metadata and release visibility. Never reuse a published
   immutable version, force-tag, overwrite a release, or retry a successful
   target merely because a different registry failed. Registries are separate
   transactions; partial results are possible.

| Target | Prepared | Owner steps before public availability |
| --- | --- | --- |
| GitHub Release | Versioned files + SHA-256 manifest, explicit pre-release flag | Review and run the gated release; inspect asset hashes/release visibility |
| npm | `payouttrace` tarball, Node 24 + OIDC trusted publication | Confirm/reserve exact package name on npm, bootstrap first package using npm's supported interactive process, configure repository `wauprianto/PayoutTrace`, workflow `release.yml`, environment `npm`. No token in source. Alpha publishes under `next`, not `latest`. Verify the live package/version afterwards. |
| PyPI | Wheel/sdist, OIDC trusted publish environment | Confirm the name `payouttrace`; configure a pending trusted publisher if this is a new project, or an existing project's publisher, for repo `wauprianto/PayoutTrace`, workflow `release.yml`, environment `pypi`. Verify actual published files and hash/install afterwards. |
| GitHub Packages | GHCR versioned container (AMD64/ARM64) | Approve target, confirm linked repository permissions and package visibility. GHCR may create a private package initially; make it public only through an explicitly authorized GitHub package visibility change. This does not claim a scoped npm package in GitHub Packages. |
| Docker Hub | Versioned container (AMD64/ARM64), SBOM/provenance | Confirm authorized owner/namespace and create the public repository; set environment `dockerhub` variable `DOCKERHUB_USERNAME` and environment secret `DOCKERHUB_TOKEN` via owner's secure UI. Confirm free limits and avoid build-cloud/paid extras. Do not expose the application service to internet. |
| Homebrew | Formula template from the same npm tarball distributed via GitHub Release | Generate only after actual public assets verify; create/authorize a tap repo, run `brew audit` / `brew install` / `brew test` on macOS and Linux, then submit. Prefer owner tap for alpha rather than claiming Homebrew Core inclusion. |
| WinGet | Version/installer/defaultLocale templates for two portable binaries | Generate only after public release asset verification, validate native architecture and installer behavior, run `winget validate`, verify publisher/package identifier, then submit to Microsoft winget-pkgs for review. Do not advertise inclusion during review. |
| Zenodo | `CITATION.cff`, `.zenodo.json` | Owner connects only intended GitHub repository in Zenodo, confirms metadata and archive policy, and explicitly publishes/archives the reviewed release. Verify actual DOI before adding DOI badge/link. No DOI fabricated. |
| Odoo Apps | Odoo addon source ZIP | Separate Odoo install/upgrade and company-authorization tests on a real Odoo/PostgreSQL staging system are required, plus store metadata and owner's explicit submission. Pure tests do not certify marketplace readiness. |

### Homebrew and WinGet generation after a real release

Before an asset exists, templates under `packaging/homebrew` and
`packaging/winget` contain placeholders deliberately. Do not copy them into
public package repositories. Once the reviewed release is actually published:

```sh
python packaging/generate-platform-manifests.py \
  --version 0.2.0-alpha.1 --out platform-manifests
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

Versi ini **kandidat alpha**, belum klaim sudah terbit di npm, PyPI, Docker
Hub, GitHub Packages, Homebrew, WinGet, Zenodo atau Odoo Apps. Aplikasi HTML
bisa dipakai offline; Docker hanya menyajikan file HTML di mesin lokal,
bukan tempat untuk data pelanggan atau web SaaS publik. Jalankan perintah
Docker dengan binding `127.0.0.1`, jangan membuka port publik. Launcher
Windows mendukung x64/ARM64, memuat HTML tanpa Node.js; status native/device
dan penandatanganan belum boleh diklaim sebelum diuji.

Setiap kanal publikasi memerlukan persetujuan pemilik: pastikan CI untuk
commit main yang tepat lulus; tinjau lisensi, privasi, metadata dan catatan
rilis; verifikasi tag. Jalankan workflow manual dengan semua target
dinonaktifkan dahulu untuk meninjau artefak dan SHA-256, kemudian aktifkan
hanya kanal yang disetujui. OIDC npm/PyPI dan token Docker Hub perlu
konfigurasi melalui dashboard resmi, bukan dibagikan melalui chat atau
disimpan di repository. Homebrew/WinGet baru menghasilkan manifest
publikasi setelah file rilis publik dan SHA-256 berhasil diverifikasi.
Zenodo baru boleh mencantumkan DOI setelah arsip publik benar-benar terbit.
Odoo Apps masih memerlukan uji instalasi nyata. Jika kanal gagal sementara
kanal lain berhasil, jangan ulangi publikasi versi yang sudah terbit.

## Official references

- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
- [PyPI Trusted Publishing](https://docs.pypi.org/trusted-publishers/)
- [Docker build workflows](https://docs.docker.com/build/ci/github-actions/)
- [GitHub Packages Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Homebrew Node formula guidance](https://docs.brew.sh/Language-Specific-Formulae) and [checksums](https://docs.brew.sh/Checksum-Requirements)
- [WinGet manifest guidance](https://learn.microsoft.com/en-us/windows/package-manager/package/manifest)
- [Zenodo enable repository](https://help.zenodo.org/docs/vcs/enable-repository/) and [software metadata](https://help.zenodo.org/docs/vcs/describe-software/zenodo-json/)
