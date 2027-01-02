# Validation status / Status validasi

**Previous verified release:** [0.3.0-alpha.1 / Python 0.3.0a1](releases/0.3.0-alpha.1.md).
**Evidence snapshot:** 2 January 2027 (WIB). Source tag `fd414ccca17cefaaf88c8d760ccce66301ece0e9`;
documentation main `d85c6a47b177513032219f95fbab85ad83f5b669`.
Published alpha, not yet beta or certified production accounting.

**Published and verified TraceFlow 0.3.0-alpha.2:** UI-only extension of the alpha, with [main CI 11/11](https://github.com/wauprianto/PayoutTrace/actions/runs/53237581834) including new workflow, mobile, selection and motion regression. SDK/core calculations are unchanged. See [versioned release notes](releases/0.3.0-alpha.2.md) for exact package hashes, public manifest and registry install checks. The previous evidence below remains dated, not newly claimed for real marketplace data.

## What has actually been tested

| Surface | Evidence | Remaining boundary |
|---|---|---|
| Core IDR engine | Exact integer amounts, scoped identifiers, duplicates, fee/refund and cutoff rules; JavaScript/Python report parity on reference fixtures | Independent review of real normalized reports, additional adversarial and high-volume scenarios |
| Marketplace input | 510/510 synthetic assertions across illustrative marketplace fixtures; [validation protocol](marketplace-validation.md) | No actual current Shopee, Tokopedia or TikTok Shop report validation |
| JS/TS SDK | 99 Node tests including 20 finance, 16 analytics, 7 exchange additions; strict TS import smoke | New finance/analytics/exchange interfaces not in Python |
| Python SDK | 28 tests; installed wheel and sdist verified; shared core parity | No claim of full parity for newer JS/TS modules |
| Bank, settlement and fees | Scoped conservative matching, dated scenario rules, settlement schedule and local dispute notes; synthetic browser/unit cases | Actual bank and vendor files; one-to-many/many-to-one matching not inferred; no live bank connection |
| Profitability and cash flow | SKU contribution with cost coverage checks; past-only schedule evaluation against baseline using synthetic data | Not business net profit, not future order forecasting, no independent real-data forecast evaluation |
| XLSX and ERP | Independent openpyxl/xlsxwriter fixtures and 12,450-order synthetic XLSX round-trip; read-only explicit local ERP mapping | Microsoft Excel/LibreOffice desktop not tested; binary spreadsheets, formulas, hidden sheets not supported |
| Currency / workspace | Exact minor-unit currency ledgers, dated explicit rational FX view, versioned local snapshots | No live FX rate, no inferred conversion, no silent sync; core remains whole IDR |
| Odoo | 9 local logic tests; earlier real Odoo Community 19/PostgreSQL 17.12 disposable install with 3 framework cases, record rules, JSON/CSV export, JSON-2 401/403 and pagination ([evidence](odoo.md)) | [Hosted Odoo 19 install/upgrade/uninstall](https://github.com/wauprianto/PayoutTrace/actions/runs/53243311070) also passed; no seller production integration or Odoo 18 claim |
| Studio | Chromium local regression with six emulated viewport widths, two themes, accessibility controls and zero external HTTP(S)/JS errors in tested cases; [evidence](unified-studio-verification.md) | Firefox/WebKit and physical devices not independently validated |
| Packaging | Hosted Windows x64/ARM64 launcher tests; [native WinGet](https://github.com/wauprianto/PayoutTrace/actions/runs/53243104988) passed; [Homebrew CI](https://github.com/wauprianto/homebrew-payouttrace/actions/runs/53245848496) passed Apple Silicon/Linux x64 | No physical-device test; Windows unsigned; WinGet submitted, not listed; no Homebrew Core |
| Distribution | [Current release evidence](releases/0.3.0-alpha.2.md): eight assets and fresh SDK installs; GHCR/Docker Hub identical anonymous OCI index, hosted AMD64 runtime; Homebrew owner tap; Zenodo DOI and public ZIP verified; Odoo dashboard published | [Distribution matrix](distribution.md): anonymous Odoo access not verified, WinGet external review pending, no physical ARM64 runtime or beta claim |

At the alpha.2 release the four automated suites totaled 147 tests; three subsequent Zenodo metadata tests bring the packaging suite to 14. The historical release count remains unchanged. The 510 mapping assertions and 3 Odoo
framework tests are reported separately and should not be added to claim a
single comprehensive correctness score. All public examples use synthetic data.

### Reproducible evidence links

- [Release tag and downloadable checksums](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.1).
- [Release PR CI 11/11](https://github.com/wauprianto/PayoutTrace/actions/runs/53215243291),
  [tagged source main CI 11/11](https://github.com/wauprianto/PayoutTrace/actions/runs/53215451375).
- [Release artifact build, PyPI and GHCR](https://github.com/wauprianto/PayoutTrace/actions/runs/53215878905).
  The original npm step failed due to the tarball path; it was not counted as success.
- [Npm-only recovery with signed provenance](https://github.com/wauprianto/PayoutTrace/actions/runs/53217515970).
  Recovery used byte-identical CI tarball rather than rebuilding the immutable tag.
- [Documentation main CI 11/11](https://github.com/wauprianto/PayoutTrace/actions/runs/53218247485).

The installed SDK demo returned the same 12,450 orders and Rp3,750,000 unexplained
absolute residual in npm and Python; both CLI manifest verification commands
checked six hashes. The actual seller usage count is **not measured**.
No user telemetry is added to the local Studio.

## Release maturity / Tingkat kesiapan

- **Alpha (current):** implementation, versioned source, downloadable artifacts
  and synthetic regression evidence are available.
- **Beta gate (not met):** each promoted marketplace mapping needs owner-authorized,
  pseudonymized actual exports, independently calculated oracle and review per
  format revision; [coverage requirements](marketplace-validation.md#4-minimum-real-data-beta-gate).
  Pilot target is 5–10 volunteers with at least 5 participants, 80% independent
  core task success, median ease at least 4/5, and no unresolved critical/high
  correctness or privacy finding. These are planned acceptance criteria, not achieved metrics.
- **Stable gate (not met):** maintained API/format contract, versioned compatibility,
  release verification on advertised platforms, issue/incident handling and
  independently evidenced usability; not an accounting certification.

## Bahasa Indonesia

Bukti yang tersedia meliputi 147 tes otomatis, 510 assertion marketplace
sintetis, instalasi npm/PyPI, delapan aset GitHub, manifest GHCR, serta
pengujian browser berbasis emulasi. [Bukti distribusi tambahan](distribution.md) membedakan Docker Hub, Homebrew, Zenodo terverifikasi; Odoo published pada dashboard tanpa verifikasi anonim; WinGet masih review. Integrasi Odoo telah diuji pada instalasi
lokal terisolasi, bukan toko produksi. Modul lanjutan hanya JS/TS. Semua angka
demo bersifat sintetis; tidak ada klaim jumlah pengguna aktif, seller kompatibel,
sponsor, akurasi forecast nyata atau penghematan biaya yang belum terukur.

Gerbang beta belum terpenuhi. [Uji pilot](community-feedback.md),
[protokol validasi marketplace](marketplace-validation.md), dan
[kontribusi](../CONTRIBUTING.md) adalah prioritas sebelum memperluas fitur.
