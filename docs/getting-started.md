# First reconciliation in 10 minutes / Rekonsiliasi pertama dalam 10 menit

[English](#english) · [Bahasa Indonesia](#bahasa-indonesia)

**Version:** v0.3.0-alpha.2, the TraceFlow MIT-licensed alpha. Check [GitHub release](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2), [PyPI](https://pypi.org/project/payouttrace/0.3.0a2/) and [npm](https://www.npmjs.com/package/payouttrace/v/0.3.0-alpha.2) for verified release availability. [Release checksums and evidence](releases/0.3.0-alpha.2.md). [Previous verified alpha](releases/0.3.0-alpha.1.md) remains available.

## English

PayoutTrace compares what a seller should receive from marketplace orders with what the settlement report says was paid. It is a review aid with local bank matching, not a live bank connection or certified accounting system.

### 1. Start without installing anything

1. Download `PayoutTrace.html` and `SHA256SUMS.txt` from the Assets area of the [GitHub release](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2).
2. Compare the download hash with the matching entry in the checksum file (e.g., `Get-FileHash .\PayoutTrace.html -Algorithm SHA256` in PowerShell, `shasum -a 256 PayoutTrace.html` on macOS, or `sha256sum PayoutTrace.html` on Linux). A checksum detects changes against the reference; it does not certify a file's safety.
3. Open the file in a modern browser. No account, server or Node.js is needed for this HTML viewer. Select **ID** to switch to English. Use the gross composition and payout comparison stages to trace expected versus actual entitlement; open an order for fees and source lines. The built-in 12,450-order demo is entirely synthetic.
4. Prefer the HTML file over the optional unsigned Windows launchers, which have not been validated on physical Windows hardware. Never bypass a security warning to install an unsigned binary.

### 2. Reproduce a six-order investigation

Download and extract the tagged [source ZIP](https://github.com/wauprianto/PayoutTrace/archive/refs/tags/v0.3.0-alpha.2.zip). Its `examples/` directory contains `orders.csv`, `november.csv` and `december.csv`. These are fictional orders. In **Import data**, choose the standard/normalized profile, import orders and both event files, use a cutoff of 2026-12-31 and tolerances of zero IDR. Run reconciliation; both months are needed to trace a November order refunded in December.

Inspect these values (all IDR, not seller data):

| Quantity | Expected |
|---|---:|
| Unique orders | 6 |
| Gross | 910,000 |
| Expected net entitlement | 870,000 |
| Actual net received (matched order scope) | 948,000 |
| Signed variance | +78,000 |
| Outstanding separately | 120,000 |
| Unexplained absolute residual | 210,000 |
| Refunded | 20,000 |
| Fee review / possible double payout / unpaid | 1 / 1 / 1 |
| Replay / orphan event / cross-period refund | 1 / 1 / 1 |

Why are the two variance numbers different?

- N-001: expected and actual 80,000 after December refund/debit; no unexplained residual.
- N-002: 2,000 less received, explained by charged fees 12,000 versus planned 10,000; review the fee, residual zero.
- N-003: two distinct payouts exceed entitlement by 205,000; investigate, do not automatically call this fraud.
- N-004: legitimate split payout totals 150,000.
- N-005: identical event replay counted once; received 120,000 versus expected 125,000, shortage 5,000.
- N-006: unpaid entitlement 120,000, tracked as outstanding rather than unexplained.
- N-999: orphan payout 86,000, separately reported; not in the order-scoped totals.

The unresolved magnitude is 205,000 + 5,000 = **210,000**. The signed total combines positive and negative variances (205,000 - 2,000 - 5,000 - 120,000 = 78,000), so it must not be interpreted as the total amount needing review.

### 3. Repeat in a terminal

From the extracted tagged source folder, with Node.js 20+:

```sh
node bin/payouttrace.js run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out review-js
node bin/payouttrace.js verify --dir review-js
```

Python 3.10+: install the verified pinned release from PyPI in a disposable virtual environment. Alternatively, for offline installation, download the wheel `payouttrace-0.3.0a2-py3-none-any.whl` from the same GitHub release, verify its hash, and place it in your extracted folder. The local wheel is only needed for the offline alternative. In a disposable virtual environment (activate with the platform-appropriate command):

```sh
python -m venv .venv
# POSIX: source .venv/bin/activate
# PowerShell: .venv\Scripts\Activate.ps1
python -m pip install payouttrace==0.3.0a2
# Offline alternative (instead of the preceding command):
# python -m pip install --no-index ./payouttrace-0.3.0a2-py3-none-any.whl
python -m payouttrace run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out review-py
python -m payouttrace verify --dir review-py
```

The GitHub npm tarball `payouttrace-0.3.0-alpha.2.tgz` can also be installed locally in a disposable Node project with `npm install ./payouttrace-0.3.0-alpha.2.tgz`. The npm registry package is also available: `npm install payouttrace@0.3.0-alpha.2`. The `next` tag points to this alpha; `latest` still points to the previous 0.2.0-alpha.1 (not stable). A clean install reproduced the synthetic demo and six output checksums. Each CLI output directory must be new. Inspect `summary.json`, `results.csv`, `orphans.csv`, and `report.json`. Keep `manifest.json` privately alongside retained originals; verification compares output hashes, not the correctness of your accounting or the authenticity of the records.

### 4. Optional: local Docker viewer

The public GHCR image and [Docker Hub mirror](https://hub.docker.com/r/wauprianto/payouttrace/tags) publish an identical anonymous AMD64/ARM64 OCI index. Docker Hub can be used by replacing the image reference below with `wauprianto/payouttrace:0.3.0-alpha.2`. To serve the viewer **only on this device**, run:

```sh
docker pull ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8080:8080 ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
```

Open http://127.0.0.1:8080 and stop the container with Ctrl+C. Do not expose the port publicly. [Mirror CI](https://github.com/wauprianto/PayoutTrace/actions/runs/53251591760) verified the exact image on hosted AMD64; no physical ARM64 runtime test is claimed. The viewer processes reports in your browser, not through a hosted reconciliation service.

### 5. Before using actual exports

- Normalize to whole IDR and a stable market/shop/order/event ID, one row per order. Do not double count a refund already included in a net payout.
- Illustrative marketplace mappings are not certified against current Shopee, TikTok Shop or Tokopedia statements. Test a small, independently checked settlement first. See [input rules](guide.md).
- Browser inputs are held in memory; reload/close loses the in-memory report. Save necessary reports securely; files and JSON can contain sensitive identifiers. Offline does not imply absolute secrecy on a shared or compromised device.
- No automatic bank reconciliation, live marketplace connection, ledger posting, or full financial audit. The Odoo 19 export add-on passed local Odoo 19/PostgreSQL installation, three framework tests, API access-control tests, desktop JSON and mobile-viewport CSV with synthetic records. This is not validation of a real seller installation, production ACLs, or every Odoo deployment.
- Submit only a fabricated minimal reproducer, not real customer data, seller statements, credentials or screenshots with private information. See [feedback guide](community-feedback.md).

## Bahasa Indonesia

PayoutTrace mencocokkan hak pencairan penjual dari pesanan dengan pembayaran yang tercatat pada laporan settlement. Ini alat bantu pemeriksaan, bukan rekonsiliasi rekening bank atau sistem akuntansi tersertifikasi.

### 1. Coba tanpa instalasi

1. Unduh `PayoutTrace.html` dan `SHA256SUMS.txt` dari bagian Assets [rilis GitHub](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2).
2. Bandingkan SHA-256 hasil unduhan dengan nilai referensinya. Contoh PowerShell: `Get-FileHash .\PayoutTrace.html -Algorithm SHA256`. macOS: `shasum -a 256 PayoutTrace.html`; Linux: `sha256sum PayoutTrace.html`. Hash membantu mendeteksi perubahan terhadap referensi, bukan sertifikasi keamanan.
3. Buka HTML pada browser modern; tidak perlu akun, server, atau Node.js. Bahasa awal Indonesia; tombol **ID** mengubah bahasa. Klik tahapan aliran dana untuk melihat bukti lalu buka detail pesanan. Demo 12.450 pesanan sepenuhnya sintetis.
4. Utamakan HTML dibanding launcher Windows opsional yang belum ditandatangani dan belum diuji pada perangkat Windows fisik. Jangan melewati peringatan keamanan.

### 2. Reproduksi enam pesanan

Ekstrak [kode sumber berdasarkan tag](https://github.com/wauprianto/PayoutTrace/archive/refs/tags/v0.3.0-alpha.2.zip). Dalam **Impor data**, pilih profil standar/normalisasi; masukkan `examples/orders.csv`, `examples/november.csv`, dan `examples/december.csv`. Atur batas tanggal 31 Desember 2026 dan toleransi nol rupiah. Jalankan rekonsiliasi. Kedua bulan diperlukan karena terdapat refund lintas periode.

Target hasil: 6 pesanan; bruto **Rp910.000**; hak bersih Rp870.000; diterima Rp948.000; selisih bertanda +Rp78.000; saldo belum cair Rp120.000; selisih absolut tak terjelaskan **Rp210.000**. Detail masing-masing pesanan terdapat pada tabel penjelasan Inggris di atas.

Mengapa Rp210.000 bukan Rp78.000? Pesanan N-003 mengalami kemungkinan bayar ganda Rp205.000, N-005 kurang Rp5.000. Keduanya dijumlahkan secara absolut. Selisih biaya N-002 Rp2.000 sudah dijelaskan oleh fee, saldo N-006 Rp120.000 belum cair dilaporkan terpisah. Refund Rp20.000 pada N-001 telah dikurangi dari hak penjual dan dikembalikan melalui debit. Payout tanpa pesanan N-999 Rp86.000 juga dipisahkan. Selisih bertanda bisa saling meniadakan sehingga bukan ukuran seluruh temuan.

### 3. Ulangi lewat CLI

Gunakan perintah Node.js atau Python pada bagian Inggris (perintah sama). Node minimal versi 20, Python minimal 3.10. Untuk Python, gunakan lingkungan virtual lalu `python -m pip install payouttrace==0.3.0a2` dari [PyPI](https://pypi.org/project/payouttrace/0.3.0a2/) atau wheel GitHub offline. Instalasi bersih dari PyPI telah mereproduksi demo 12.450 pesanan dan residual Rp3.750.000. Untuk npm tersedia tarball lokal, sementara registry npm tersedia dengan `npm install payouttrace@0.3.0-alpha.2`; [WinGet masih dalam review](https://github.com/microsoft/winget-pkgs/pull/525480), belum masuk katalog; CLI Homebrew alpha.2 untuk Apple Silicon dan Linux x64 terverifikasi dengan `brew install wauprianto/payouttrace/payouttrace`. Direktori output harus baru. Buka `summary.json`, `results.csv`, `orphans.csv`, `report.json`. Simpan manifest dan laporan asli secara privat. Pemeriksaan hash tidak membuktikan keaslian laporan atau kebenaran pembukuan.

### 4. Opsional: jalankan viewer Docker secara lokal

Image publik GHCR dan [Docker Hub](https://hub.docker.com/r/wauprianto/payouttrace/tags) mempunyai indeks OCI AMD64/ARM64 identik. Untuk Docker Hub, gunakan `wauprianto/payouttrace:0.3.0-alpha.2`. Ikuti perintah Docker pada bagian Inggris dengan port **127.0.0.1:8080** saja. Buka http://127.0.0.1:8080 dan hentikan dengan Ctrl+C. Jangan buka akses publik. CI mirror menjalankan image publik pada runner AMD64; bukan tes perangkat ARM64 fisik.

### 5. Pahami batas alpha

Gunakan ID toko/pesanan/mutasi stabil, data IDR bulat, dan satu baris per pesanan. Jangan menggandakan potongan refund. Mapping marketplace bersifat ilustratif, bukan format resmi yang sudah tersertifikasi; uji dahulu dengan laporan yang telah diperiksa secara mandiri. Data browser berada di memori; reload menghapus state. Simpan output privat dan lindungi perangkat. Tidak ada rekonsiliasi bank otomatis, sambungan marketplace langsung, posting jurnal, atau pengganti audit profesional. Add-on Odoo 19 telah lolos instalasi lokal Odoo 19/PostgreSQL, tiga tes framework, ACL API, ekspor JSON desktop dan CSV pada viewport mobile dengan data sintetis. Belum terbukti untuk instalasi produksi penjual atau seluruh konfigurasi ACL. Laporkan bug dengan contoh buatan; lihat [panduan feedback](community-feedback.md). Jangan unggah laporan transaksi, identitas, atau kredensial asli.
