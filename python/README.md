# PayoutTrace — native Python SDK

**Alpha `0.3.0a2`** · MIT · Python 3.10+

Version alignment only: this SDK retains the existing whole-IDR reconciliation API v1. New finance, analytics and exchange workspace SDK modules are JavaScript/TypeScript only. This version accompanies the TraceFlow Studio release; the Python engine API is unchanged. [PyPI 0.3.0a2](https://pypi.org/project/payouttrace/0.3.0a2/) is published; registry wheel and sdist match CI and GitHub release assets byte-for-byte. The clean installed CLI demo verified six checksums.

[Repository](https://github.com/wauprianto/PayoutTrace) · [Report contract](https://github.com/wauprianto/PayoutTrace/blob/main/docs/guide.md) · [Bahasa Indonesia](#bahasa-indonesia)

Reconcile marketplace orders and settlement statements in whole Indonesian rupiah (IDR)
using standard-library Python. No Node.js, third-party runtime dependencies, account password,
hosted database or internet connection is needed. Inputs remain local unless you deliberately
send the resulting reports elsewhere. The JavaScript SDK is a separate implementation; cross-SDK
tests compare complete version-1 report objects.

## Install the alpha

```sh
python -m pip install payouttrace==0.3.0a2
python -m payouttrace --version
```

## Install locally from this source

From the repository root, with Python 3.10+:

```sh
python -m pip install ./python
python -m payouttrace --version
```

These commands install local source rather than the published wheel. Verify the package version against its registry listing. To use a local wheel instead, build from this directory with
`python -m build` (build tooling is separate from runtime requirements).

## Optional pandas adapter for this checkout

The published `0.3.0a2` wheel predates this adapter. From the repository root in a clean Python environment, run `python -m pip install "./python[pandas]"` to try it. The standard-library API works without pandas.

```python
from pathlib import Path
import pandas as pd
from payouttrace.pandas import reconcile_frames, results_frame

root = Path("python/tests/fixtures")
orders = pd.read_csv(root / "orders.csv", dtype="string", keep_default_na=False)
events = pd.concat([pd.read_csv(root / name, dtype="string", keep_default_na=False)
                    for name in ("november.csv", "december.csv")], ignore_index=True)
report = reconcile_frames(orders, events, as_of="2026-12-31")
review = results_frame(report)
print(review.loc[review.status != "matched", ["order_id", "status", "delta"]])
print(report["summary"]["orphanEvents"])
```

Use canonical columns and ISO date strings. Load identifiers as text to preserve leading zeros. Amounts must be whole-IDR strings, integers or exact integral `Decimal` values. Omit an unused fee column to default it to zero. Missing cells, floats, duplicate headers and non-IDR rows are rejected. When reading CSV, check raw headers first because some readers rename duplicates.

The flat view preserves whole IDR as nullable integers. Retain the full report for event history, unmatched events and duplicate audit details. The adapter ignores the index and extra columns. Identifiers and any supplied source labels remain visible in reports.

**Bahasa Indonesia.** Adaptor pandas tersedia dari kode sumber ini. Baca nominal dan kode pesanan sebagai teks. Gunakan `0` untuk biaya yang memang nol dan periksa sel kosong sebelum rekonsiliasi. Simpan laporan lengkap untuk memeriksa mutasi tanpa pesanan, pengembalian dana, dan duplikasi. Contoh memakai data sintetis. Validasi praktisi tetap diperlukan untuk data marketplace yang sebenarnya.

## Read CSV or JSON reports

```python
from pathlib import Path
from payouttrace import read_report, reconcile

def load(file, role):
    path = Path(file)
    return read_report(path.read_bytes().decode("utf-8"), role, filename=path.name)

orders = load("examples/orders.csv", "orders")
events = (
    load("examples/november.csv", "events")
    + load("examples/december.csv", "events")
)
report = reconcile(orders, events, as_of="2026-12-31")
print(report["summary"])
for row in report["rows"]:
    if row["flags"]:
        print(row["order_id"], row["flags"], row["residual"])
```

The report uses JS-compatible camelCase result keys (e.g. `asOf`, `feeReview`),
but Python arguments use snake_case. The engine returns new objects and never mutates the
supplied lists. A conflicting identifier, invalid date, or unsafe amount raises `ValueError`.
IDR amounts are exact integers bounded by ±(2**53−1), including aggregate totals, to ensure
interoperability with JavaScript. Identifiers are case-sensitive strings; a JSON numeric ID is
not a valid identifier. JSON numeric amount literals in reports are parsed as exact decimals
before conversion, rejecting fractions even if rounded to integers by binary64; duplicate
JSON object keys are rejected. Use digit strings to preserve numbers in previously parsed input.

### Profiles

`read_report` accepts `standard`, `indonesia`, `odoo`,
`shopee-example-v1`, `tokopedia-example-v1`, and `tiktok-shop-example-v1`.
The three versioned marketplace profiles are synthetic interchange formats; they are **not
certified official marketplace export layouts**. Validate any real anonymized report against
a trusted statement before relying on it. Use a JSON mapping object for alternate header
layouts. The Odoo CSV profile imports confirmed sales exports; it is not a network client
and does not post journal entries.

```python
from payouttrace import read_report, create_registry
import json

profile = json.loads(open("examples/profile.json", encoding="utf-8").read())
data = read_report(open("examples/mutasi.csv", encoding="utf-8").read(), "events", profile)

# Only register application code you trust; never execute untrusted report contents.
registry = create_registry().register("json-lines", lambda text, role, file: [
    json.loads(line) for line in text.splitlines() if line
])
```

### Offline CLI

From the repository root after installation:

```sh
python -m payouttrace demo --out demo-python
python -m payouttrace run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out review-python --fail-on-findings
python -m payouttrace verify --dir review-python
```

The alternative executable is `payouttrace-py`. It avoids colliding with the Node.js CLI
`payouttrace`. Each report directory must be new. The output contains spreadsheet-protected
`results.csv`, `orphans.csv`, full `report.json`, and `summary.json` with complete audit evidence.
An additional `manifest.json` records input/output byte lengths and SHA-256 digests, config and
source basenames without absolute paths. The verifier reads only the fixed expected output
filenames and rejects missing/extra manifest entries or altered files. Both SDKs use the same
manifest schema; the Python verifier can also verify JS CLI outputs. This is integrity
checking, not authentication: the manifest itself is not signed, so retain a trusted copy
of its fingerprint independently. The demo additionally exports synthetic orders and events. The CLI exits 0 normally, 1 on
invalid arguments/data or output failure, and 2 with
`--fail-on-findings` when warnings, orphan events or replays are present. A nonzero status
does not mean any funds have moved: this program does not contact payment systems.
Never publish real transaction exports in open-source issues. A report is supporting evidence,
not an independent financial audit opinion.

## Validation

Run the native tests from the repository root after installing:

```sh
python -m unittest discover -s python/tests -v
```

When Node.js is available, parity tests also compare complete nested report structures for
the 12,450-order deterministic demo, generated cases including overflow boundaries and malformed
rows, CSV/JSON profiles, and result CSV bytes. These are evidence for the tested cases, not
universal financial-system certification. Network Odoo integrations, vendor API compatibility
and real marketplace exports require separate verification.

## Bahasa Indonesia

SDK Python native ini memproses rekonsiliasi pesanan, pencairan, komponen biaya, refund lintas
periode, serta mutasi duplikat secara lokal. Tidak perlu Node.js ketika memakai SDK dan CLI
Python; Node.js hanya diperlukan untuk pengujian kesetaraan lintas SDK di repository.

Instal dari source dengan `python -m pip install ./python`. Contoh di atas memuat tiga berkas
CSV UTF-8 dan menghasilkan laporan dengan struktur sama seperti SDK JavaScript. Gunakan
`as_of` untuk menetapkan tanggal cutoff inklusif. Jika sebuah order belum memiliki pencairan
dan hak penjual masih positif, nilai outstanding dilaporkan terpisah dari residual tak
terjelaskan. Selisih antarorder tidak saling menghapus pada ukuran unexplained absolut.

Jalankan `python -m payouttrace demo --out demo-python` untuk mencoba dataset sintetis.
Dukungan format Shopee, Tokopedia, dan TikTok Shop dalam versi ini merupakan **template
contoh** yang belum disertifikasi sebagai format ekspor resmi. Gunakan data anonim/sintetis
untuk pengembangan dan uji pembandingan terhadap laporan terpercaya sebelum mengandalkan
hasil pada data nyata. CSV Odoo hanya mengimpor ekspor data; tidak membuat jurnal akuntansi.
Semua hasil dan file data harus tetap pada perangkat yang dipercaya.
