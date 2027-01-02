# PayoutTrace — local-first architecture / Arsitektur lokal

The core is a normalized **whole-rupiah IDR ledger**, not a live integration
with every marketplace. Published examples are synthetic. Runtime is local;
an optional explicitly configured read-only Odoo 19 JSON-2 route is the only
networked input described here.

```mermaid
flowchart TD
    A["Local marketplace orders and settlement files"] --> N["Explicit mapping and normalization"]
    B["Read-only ERP / Odoo export"] --> N
    C["Local CSV / JSON"] --> N
    N --> JS["JS reconciliation engine • IDR API v1"]
    N --> PY["Python reconciliation engine • IDR API v1"]
    D["Local XLSX / bank / cost / schedule records"] --> X["JS/TS extended tools"]
    JS --> X
    JS --> ST["TraceFlow Studio • offline HTML"]
    X --> ST
    JS --> JC["Node CLI + npm SDK"]
    PY --> PC["Python CLI + PyPI SDK"]
    ST --> E["Explicit local exports / snapshots"]
    JC --> F["Reports + SHA-256 manifest"]
    PC --> F
    ST --> H["Windows launchers / local GHCR viewer"]
    B -. "Optional user-configured HTTPS" .-> O["Odoo 19 JSON-2 read-only"]
    O --> N
```

JS and Python independently implement the same core report contract, verified
with reference fixtures and cross-SDK comparisons; extended finance,
analytics and exchange subpaths are JavaScript/TypeScript only. No full new
Python parity is claimed. The user chooses additional bank, XLSX, ERP and other
financial files explicitly; there is no background syncing or inference of
unseen fees, purchases or cash transfers.

## Data flow and audit contract

1. Preserve original order and event files. Map fields explicitly and verify
   the gross, planned/charged fee, refund and debit semantics independently.
2. Validate amounts/dates/scoped IDs (market/shop/order/event); identical
   replays count once, conflicts stop. Later cutoff rows and orphans are audited.
3. Compute expected net, actual received net, signed variance, fee correction
   and unexplained absolute residual. Unpaid outstanding is tracked separately.
4. Inspect per-record receipt evidence. Bank matching, fee scenarios and
   analytical estimates are separate tools, not automatic accounting adjustments.
5. The two CLIs create SHA-256 manifests with input bytes, options and artifact
   checksums. `payouttrace verify --dir OUTPUT_DIR` checks the retained manifest
   relative to its outputs. It is not an authentication or accounting opinion.
6. Studio holds uploaded data in memory; explicit snapshots are exports and
   restores, not automatic browser persistence. Keep snapshots, reports and
   manifests private. The local browser workflow requires no marketplace credentials.

## Target ecosystem / Ekosistem target

The target architecture connects marketplace files, ERP/Odoo and CSV/JSON to the local reconciliation, fees and refund engine, with JS/TS npm SDK, Python PyPI SDK and offline HTML/container delivery. Audit outputs are explicit reports and manifests, not a cloud financial service. Docker Hub, Homebrew and Zenodo are verified additional distribution routes; Odoo Apps is published according to the owner dashboard, and WinGet remains a pending submission. None is a prerequisite for the local engine. The [distribution matrix](distribution.md) separates verified channels from planned ones. The 2.0 milestone is a roadmap goal rather than the current alpha version.

## Distribution versus runtime

| Published 0.3 alpha | Other routes / boundaries |
| --- | --- |
| GitHub offline HTML and unsigned Windows x64/ARM64 launchers | Browser, hosted Windows CI; physical device tests incomplete |
| npm Node SDK/CLI, PyPI Python SDK/CLI | JS extended API only; published core packages verified |
| GHCR / Docker Hub local viewer AMD64/ARM64 | Exact OCI digest verified; not a public financial API server |
| Odoo 19 Sales Export / manual ERP exports | Owner dashboard published; disposable installation and lifecycle tested, not seller production |
| Homebrew owner tap alpha.2 | Hosted Apple Silicon/Linux x64 passed; not Homebrew Core |
| Zenodo exact tagged source | Version and concept DOI; source archive, not peer review |
| WinGet submission | Native hosted Windows x64/ARM64 passed; Microsoft PR open, no catalog listing |

See [distribution](distribution.md), [validation matrix](validation-status.md)
and [report contract](guide.md). No package version, DOI, marketplace listing
or platform compatibility is implied by the existence of a build template.

## Bahasa Indonesia

Laporan pesanan dan mutasi dinormalisasi secara eksplisit lalu mesin IDR yang
terpisah di JS/Python menghitung hak penjual, dana aktual, biaya, refund dan
residu. Tool lanjutan hanya JS/TS; akses Odoo opsional melalui ekspor baca-saja
atau JSON-2 pada server yang sengaja dikonfigurasi. Semua file ekstensi harus
dipilih pengguna, laporan dan manifest tersimpan atas keputusan pengguna.
Tidak ada posting jurnal atau transfer dana otomatis. Rilis saat ini adalah
alpha; status distribusi bukan sertifikasi format vendor atau pembukuan.
