# PayoutTrace

**Telusuri pencairan marketplace. Jelaskan selisih. Jaga data keuangan tetap lokal.**

PayoutTrace adalah mesin rekonsiliasi open source dan ruang kerja finansial offline. Dibangun untuk membantu seller marketplace, tim operasional e-commerce, analis, serta pengembang ERP menelusuri perbedaan hak pencairan dan dana diterima hingga ke pesanan serta baris mutasi.

[![GitHub pre-release](https://img.shields.io/badge/alpha-0.3.0--alpha.2-blue)](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2)
[![CI](https://github.com/wauprianto/PayoutTrace/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wauprianto/PayoutTrace/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Zenodo DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25888801.svg)](https://doi.org/10.5281/zenodo.25888801)
[![Sponsor](https://img.shields.io/badge/support-GitHub%20Sponsors-ea4aaa)](https://github.com/sponsors/wauprianto)

[**Unduh Studio offline**](https://github.com/wauprianto/PayoutTrace/releases/download/v0.3.0-alpha.2/PayoutTrace.html) · [English](README.md) · [Tutorial](docs/getting-started.md) · [Dokumentasi](docs/index.md) · [Bukti validasi](docs/validation-status.md) · [Dukung proyek](docs/sponsorship.md)

![Unified Studio PayoutTrace: alur dana, tabel pemeriksaan, bukti per pesanan, data sintetis](media/traceflow-desktop-light.png)

*Tangkapan layar asli build TraceFlow 0.3.0-alpha.2 pada 2 Januari 2027. Seluruh 12.450 pesanan dan identitas toko adalah sintetis. [Mode gelap dan mobile](docs/studio-preview.md).*

> **Status: alpha publik, belum untuk keputusan akuntansi produksi.** Fungsi inti dan lanjutan lolos pengujian otomatis serta sintetis. Format laporan seller Shopee, Tokopedia, TikTok Shop saat ini, mutasi bank asli dan penerimaan pengguna independen belum tervalidasi. Temuan merupakan bukti untuk diperiksa, bukan kesimpulan fraud, kerugian pasti, ataupun opini audit.

**0.3.0-alpha.2, alpha publik.** GitHub, npm next, PyPI, GHCR, Docker Hub, tap Homebrew pemilik dan Zenodo terverifikasi; modul Odoo Apps berstatus published pada dashboard pemilik. WinGet diajukan, belum masuk katalog. Lihat [bukti distribusi](docs/distribution.md) dan [artefak rilis](docs/releases/0.3.0-alpha.2.md). [Alpha sebelumnya](docs/releases/0.3.0-alpha.1.md) tetap utuh. TraceFlow mengubah UI, bukan rumus akuntansi.

## Kenapa PayoutTrace?

Angka pencairan total dapat menyembunyikan kurang bayar yang tertutupi lebih bayar, refund lintas bulan, duplikasi mutasi, dan perubahan biaya. PayoutTrace memisahkan kasus-kasus ini sehingga pemeriksaan tidak berhenti di satu angka agregat.

- **Perhitungan transparan:** rekonsiliasi rupiah bulat, ID pesanan yang dibatasi per marketplace/toko, cutoff, mapping eksplisit, serta bukti per pesanan.
- **Data dikelola lokal:** HTML offline, SDK dan CLI tidak membutuhkan akun marketplace atau basis data cloud. Simpan atau ekspor workspace secara sengaja; lindungi laporan dan manifest asli.
- **Integrasi fleksibel:** lisensi MIT, JavaScript, TypeScript, SDK rekonsiliasi Python, serta opsi ERP baca-saja. Modul finansial baru hanya JS/TS.

## Coba TraceFlow alpha

| Jalur | Mulai | Status |
|---|---|---|
| Studio offline | [HTML dan SHA256SUMS.txt](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2) | Langsung buka di browser |
| Windows | Rilis yang sama, launcher x64/ARM64 | CI hosted lulus; belum ditandatangani dan belum diuji perangkat fisik |
| Node 20+ / TypeScript | `npm install payouttrace@0.3.0-alpha.2` | [npm dengan provenance](https://www.npmjs.com/package/payouttrace/v/0.3.0-alpha.2) |
| Python 3.10+ | `python -m pip install payouttrace==0.3.0a2` | [PyPI alpha](https://pypi.org/project/payouttrace/0.3.0a2/) |
| Container | `docker pull wauprianto/payouttrace:0.3.0-alpha.2` | [Docker Hub](https://hub.docker.com/r/wauprianto/payouttrace/tags) · [GHCR](https://github.com/wauprianto/PayoutTrace/pkgs/container/payouttrace); indeks OCI identik, AMD64/ARM64 |
| CLI Homebrew | `brew install wauprianto/payouttrace/payouttrace` | [Tap pemilik](https://github.com/wauprianto/homebrew-payouttrace); Apple Silicon macOS/Linux x64 teruji, bukan Homebrew Core |
| Arsip penelitian | [DOI versi](https://doi.org/10.5281/zenodo.25888801) | Arsip source MIT Zenodo, bukan peer review |
| Odoo 19 ekspor baca-saja | [PayoutTrace Sales Export](https://apps.odoo.com/apps/modules/19.0/payouttrace_odoo) | Modul gratis 19.0.0.2.1, published pada dashboard pemilik; akses anonim belum terverifikasi |
| WinGet | [PR Microsoft #525480](https://github.com/microsoft/winget-pkgs/pull/525480) | Khusus penampil Preview. [CLA terpenuhi](https://github.com/microsoft/winget-pkgs/runs/164899093873). Validasi Microsoft masih berjalan, **belum masuk katalog** |

Unduh HTML beserta checksum, periksa SHA-256, lalu buka HTML secara langsung. Jangan melewati peringatan keamanan untuk menjalankan executable yang belum ditandatangani. Demo memakai data buatan. Jika ingin membangun dari [source bertag](https://github.com/wauprianto/PayoutTrace/archive/refs/tags/v0.3.0-alpha.2.zip) dengan Node 20+:

```sh
node scripts/build.js
```

Buka `dist/PayoutTrace.html`, gunakan **Impor data** dengan file lokal dan tinjau bukti per pesanan. Bahasa ID/EN dan tema terang/gelap tersedia dalam satu Studio. [Tutorial lengkap](docs/getting-started.md#bahasa-indonesia).

### Reproduksi enam pesanan

Dari folder source bertag yang telah diekstrak:

```sh
node bin/payouttrace.js run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out review-js
node bin/payouttrace.js verify --dir review-js
```

| Kontrol sintetis | Rupiah bulat |
|---|---:|
| Hak bruto | 910.000 |
| Hak neto yang diharapkan | 870.000 |
| Dana diterima dalam cakupan pesanan | 948.000 |
| Selisih neto bertanda | +78.000 |
| Belum cair, ditampilkan terpisah | 120.000 |
| Residual absolut belum dijelaskan | **210.000** |

Indikasi lebih bayar 205.000 dan kurang bayar 5.000 membentuk residual 210.000. Selisih neto berbeda karena nilai positif dan negatif saling mengimbangi. Saldo belum cair, biaya, mutasi berulang dan mutasi tanpa pesanan ditinjau terpisah. Angka ini bukan omzet seller, estimasi kerugian, ataupun bukti fraud. [Contoh lengkap](docs/getting-started.md).

### SDK dan CLI

```js
import { readFileSync } from 'node:fs';
import { readReport, reconcile } from 'payouttrace';

const load = (file, role) => readReport(readFileSync(file, 'utf8'), role, 'standard', file);
const report = reconcile({
  orders: load('examples/orders.csv', 'orders'),
  events: ['examples/november.csv', 'examples/december.csv'].flatMap(f => load(f, 'events')),
  asOf: '2026-12-31', tolerance: 0, feeTolerance: 0
});
console.log(report.summary);
```

Jalankan contoh dalam proyek Node yang memiliki paket terinstal dan folder `examples/` dari source bertag. CLI yang diinstal:

```sh
npx payouttrace demo --out demo-js
npx payouttrace verify --dir demo-js
python -m payouttrace demo --out demo-python
python -m payouttrace verify --dir demo-python
```

Gunakan folder output baru. Kedua CLI menghasilkan laporan dan manifest SHA-256. Manifest dapat mendeteksi perubahan relatif terhadap manifest asli yang dipercaya, tetapi bukan tanda tangan digital ataupun pengganti review pembukuan. [Kontrak input](docs/guide.md) · [SDK Python](python/README.md).

## Kemampuan Studio

| Fitur | Cakupan saat ini |
|---|---|
| Mapping marketplace | Profil CSV/JSON eksplisit; contoh Shopee, Tokopedia dan TikTok Shop **bukan format seller tersertifikasi** |
| Rekonsiliasi bank dan multi-toko | Pencocokan konservatif berdasarkan referensi; scope toko/rekening eksplisit |
| Konfigurasi biaya dan settlement | Skenario biaya bertanggal, jatuh tempo dan referensi pencairan |
| Dispute dan riwayat | Catatan investigasi lokal, ekspor/restore snapshot eksplisit |
| Excel dan ERP | XLSX lokal terbatas, mapping ERP baca-saja, opsi penjualan Odoo 19 |
| Kontribusi SKU dan arus kas | Estimasi kontribusi berbasis biaya dan jadwal piutang kondisional, bukan laba bersih teraudit atau jaminan prakiraan |
| Multi-mata uang | Buku besar terpisah per mata uang dan skenario kurs bertanggal; mesin inti tetap IDR |

Tabel merangkum **12 kemampuan yang telah diimplementasikan**. Modul lanjutan `payouttrace/finance`, `payouttrace/analytics` dan `payouttrace/exchange` tersedia di JS/TS. Python mempertahankan kontrak rekonsiliasi IDR v1. [Ruang kerja](docs/financial-workspace.md) · [Arsitektur](docs/architecture.md) · [Bukti validasi fitur](docs/validation-status.md).

## Bukti kualitas, bukan klaim adopsi

- **147 tes otomatis pada rilis alpha.2**: Node 99, Python 28, packaging 11 dan logika lokal Odoo 9.
- **510/510 assertion adapter sintetis**, bukan 510 transaksi nyata atau sertifikasi laporan marketplace.
- [CI main TraceFlow 11/11 lulus](https://github.com/wauprianto/PayoutTrace/actions/runs/53237581834), termasuk Chromium, Windows/macOS/Linux dan Python 3.10/3.12/3.14. Emulasi viewport bukan sertifikasi perangkat fisik.
- Instalasi registry alpha sebelumnya mereproduksi demo 12.450 pesanan dan enam checksum manifest per CLI. TraceFlow mempertahankan mesin; Rp3.750.000 adalah residual sintetis.
- [Catatan rilis TraceFlow](docs/releases/0.3.0-alpha.2.md) · [Bukti artefak alpha sebelumnya](docs/releases/0.3.0-alpha.1.md).

Belum mengklaim pengguna eksternal atau kompatibilitas laporan vendor nyata. Baca [matriks validasi](docs/validation-status.md) untuk batasan bukti.

## Mari bangun rilis berikutnya

Bila kamu bekerja dengan laporan marketplace, ERP, operasional keuangan, atau data engineering, bantu mencoba kasus sintetis, melaporkan ambiguitas, meninjau mapping atau menyumbangkan tes regresi.

[Pilot 10–15 menit](docs/community-feedback.md) · [Issue feedback #4](https://github.com/wauprianto/PayoutTrace/issues/4) · [Kontribusi](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Keamanan](SECURITY.md)

**Sponsorship mendukung pemeliharaan alat rekonsiliasi lokal yang dapat diperiksa:** validasi finansial independen, pengujian kompatibilitas, aksesibilitas dan dokumentasi. Dukungan sukarela, bukan pembelian akses, sertifikasi keuangan, atau jaminan SLA. [Prioritas pendanaan dan bukti](docs/sponsorship.md) · [GitHub Sponsors](https://github.com/sponsors/wauprianto).

## Catatan distribusi

Tag npm next menunjuk 0.3.0-alpha.2; gunakan versi eksplisit. latest tetap alpha 0.2 sebelumnya, bukan stable. Untuk viewer container lokal:

```sh
docker pull ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8080:8080 ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
```

Buka http://127.0.0.1:8080. Jangan buka port publik. [Mirror Docker Hub](docs/dockerhub-mirror-alpha2.md) mempertahankan digest OCI GHCR; runtime AMD64 lulus pada runner hosted, bukan tes ARM64 fisik. Sitasi rilis tepat menggunakan [DOI versi 10.5281/zenodo.25888801](https://doi.org/10.5281/zenodo.25888801); [DOI konsep](https://doi.org/10.5281/zenodo.25888800) mewakili proyek yang berkembang. [Rincian distribusi dan batasannya](docs/distribution.md).

Dipelihara oleh [Prianto Sanema Wau](https://github.com/wauprianto) · [Lisensi MIT](LICENSE) · [Sitasi](CITATION.cff)
