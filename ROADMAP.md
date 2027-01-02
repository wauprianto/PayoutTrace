# Roadmap / Peta jalan

**Current verified release:** [0.3.0-alpha.2](docs/releases/0.3.0-alpha.2.md).
Previous alpha [0.3.0-alpha.1](docs/releases/0.3.0-alpha.1.md) was published and verified 2 January 2027 WIB. The next priority is evidence from users and
authorized reports, not an arbitrary increase in feature count. Dates,
platform submissions and future versions are not promised.

| Phase | Status | Gate |
| --- | --- | --- |
| 0.1 prototype | Complete | Core offline reconciliation, demo, initial CI |
| 0.2 alpha | Published | Cross-platform core SDK, traceable report artifacts |
| 0.3 alpha | Alpha | Unified Studio, 12 capabilities; TraceFlow UI; [distribution status](docs/distribution.md) |
| Alpha validation and pilot | **Next** | Real authorized independent mapping checks, usable onboarding and failure fixes |
| Beta | Not reached | Evidence for the exact promoted formats; pilot acceptance; transparent limitations |
| 1.0 stable | Future | Versioned API/format contract, verified advertised platforms, privacy and incident process |

## Next work, in order

1. **Financial correctness:** complete independently reviewed authorized
   anonymized marketplace samples, including scoped order/event IDs, cutoff,
   actual fees, refunds and debits. The minimum coverage is per vendor, not a
   certification statistic; see [protocol](docs/marketplace-validation.md).
2. **Usability pilot:** target 5–10 volunteers, at least five participants,
   independent task success at least 80%, median ease at least 4/5, no unresolved
   critical/high calculation or privacy findings. No results claimed yet.
3. **Platform evidence:** physical-device and additional browser checks,
   actual spreadsheet application interoperability and version-specific native
   installers; Homebrew owner tap alpha.2, Docker Hub and Zenodo are verified. Odoo Apps owner dashboard reports the module published; independent anonymous access remains unverified. WinGet submission is open and requires external review.
4. **SDK evolution:** prioritize documented real use cases and parity coverage
   for the three new JS/TS modules before claiming any Python parity.
5. **Maintenance:** sync docs and package metadata at the next approved
   release, monitor reproducible issues and retain release provenance.

[Validation matrix](docs/validation-status.md) · [Pilot guide](docs/community-feedback.md)
· [Support the project](docs/sponsorship.md).

## Bahasa Indonesia

Tahap alpha 0.3 telah terbit. Sasaran berikutnya bukan menambah fitur tanpa
bukti, melainkan validasi laporan yang diizinkan, pengujian pengguna, perbaikan
ketidaksesuaian dan penguatan distribusi. Beta memerlukan hasil validasi
independen dan pilot; stable membutuhkan kontrak API dan kompatibilitas yang
dijaga. Tidak ada janji tanggal rilis atau sertifikasi akuntansi.

Docker Hub, tap Homebrew, dan DOI Zenodo tersedia dan terverifikasi; Odoo Apps berstatus published pada dashboard pemilik, akses anonim belum terverifikasi. WinGet diajukan tetapi belum masuk katalog. Prioritas dan versi berikutnya akan
ditentukan dari bukti, masukan komunitas dan waktu pemeliharaan.
