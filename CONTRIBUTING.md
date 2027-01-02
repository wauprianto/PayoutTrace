# Contributing / Berkontribusi

Thank you for helping make marketplace reconciliation more inspectable.
PayoutTrace is a published alpha. Small, reproducible contributions are valuable;
you do not need a marketplace account or a real merchant report.

## Choose a contribution

| Interest | Small starting task |
|---|---|
| Accounting/finance | Independently calculate the six synthetic orders and identify any ambiguous definition |
| Data format | Propose an explicit versioned mapping with a fabricated edge-case fixture |
| Frontend/accessibility | Check keyboard navigation or narrow mobile viewport; report exact width, browser and steps |
| Python/TypeScript | Add core parity or property tests; new JS financial modules are not yet Python ports |
| Documentation | Reproduce a pinned install or improve bilingual instructions and cite the release |

These are suggested contribution ideas, not claims of open assigned tasks. Use
[issue #4](https://github.com/wauprianto/PayoutTrace/issues/4) for pilot feedback,
or create a focused [issue](https://github.com/wauprianto/PayoutTrace/issues/new/choose).

## Local setup and tests

Use Node.js 20+ and, for Python checks, Python 3.10+. Clone the public
repository, start from main and keep your branch focused. No marketplace
login or hosted database is needed for the core toolkit.

```sh
npm test
npm run build
npm pack --dry-run
node bin/validate-marketplace.js --self-test
```

Open `dist/PayoutTrace.html` directly. If Playwright and Chromium are installed,
run `python test/browser.py`, `python test/studio-geometry.py` and
`python test/financial-browser.py`. CHROMIUM_PATH can select a local Chromium.
Local browser testing requires the browser installation; hosted CI must pass
the appropriate checks. For Python, install the local SDK in a virtual
environment and follow [python/README.md](python/README.md):

```sh
python -m pip install -e ./python
python -m unittest discover -s python/tests -v
python -m unittest discover -s packaging/tests -v
python -m unittest discover -s addons/payouttrace_odoo/tests_local -v
```

Odoo framework tests require a disposable Odoo 19/PostgreSQL environment; see
[Odoo guide](docs/odoo.md). Do not test with a production instance.

## Make a focused change

Describe the behavior, report layout/revision, locale, date range and expected
outcome. For a mapping, add a small **synthetic** fixture, explicit JSON profile,
signs and required columns. Cover matching and a failure case, including
idempotent replay; preserve amount precision and scopes. Do not hard-code
current marketplace fee schedules or relax input checks to make a test pass.

For a PR, report what ran and what did not, with the source release or commit.
Do not claim 100% correctness, actual vendor support, real-user adoption or paid
support. Review [validation](docs/validation-status.md) and [security](SECURITY.md).

## Privacy and conduct

Use fabricated records only in public. Never attach actual order exports,
names, bank details, ERP credentials, database URLs or API keys to an issue,
test, screenshot or PR. Authorized private validation belongs outside the
repository; never publish source files or their identifying hashes. Respect
other contributors; discuss behavior and evidence, not personal attacks.
For suspected vulnerabilities use private disclosure under [SECURITY.md](SECURITY.md).

## Release work

[Distribution guide](docs/distribution.md) explains the verified channels and
their limits. Publication requires maintainer approval, immutable reviewed tags,
passing CI, precise channel/version and independently checked artifacts.
Do not republish a version just to alter package descriptions; update
repository docs and a future approved release. New runtime dependencies or
public platform submissions need separate review.

## Bahasa Indonesia

Pilih tugas kecil yang dapat direproduksi: hitung kasus sintetis enam pesanan,
tinjau mapping, uji navigasi/aksesibilitas, tambah tes parity, atau perjelas
tutorial. Gunakan branch fokus dan jalankan tes terkait sebelum membuka PR.
Catat hasil dan keterbatasan; jangan menggunakan data toko asli, kredensial,
detail rekening atau data pelanggan. Validasi privat hanya dengan izin pemilik,
di luar repository. Untuk kerentanan gunakan prosedur keamanan privat.

[Umpan balik](docs/community-feedback.md) · [Dokumentasi](docs/index.md) ·
[Dukungan sponsor](docs/sponsorship.md).
