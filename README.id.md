# PayoutTrace

[English](README.md) · [Format dan plugin](docs/guide.md) · [Odoo](docs/odoo.md) · [Arsitektur](docs/architecture.md) · [Kontribusi](CONTRIBUTING.md)

**Telusuri selisih pencairan hingga ke ID pesanan.** PayoutTrace mencocokkan pesanan dengan mutasi, memeriksa biaya satu per satu dan melacak refund yang baru muncul pada bulan berikutnya. Gunakan aplikasi HTML offline, pustaka JavaScript atau terminal. Checkout ini merupakan kandidat 0.2.0-alpha.1 dengan nominal rupiah bulat (IDR), belum dirilis ke registry.

## Mulai di Windows

Jika sudah punya aplikasi hasil build, klik dua kali **PayoutTrace.html** dan buka di Edge atau Chrome. Tidak perlu instalasi, internet, atau akun marketplace. Jika mulai dari [kode sumber](https://github.com/wauprianto/PayoutTrace/archive/refs/heads/main.zip), ekstrak ZIP dan buka terminal di folder proyek dengan Node.js 20 atau lebih baru.

```powershell
node scripts/build.js
Start-Process .\dist\PayoutTrace.html
```

Halaman awal memakai data simulasi. Command Center menelusuri nilai bruto, neto diharapkan, pencairan aktual, dan selisih absolut yang belum dijelaskan dari laporan aktif. Klik tahap untuk memeriksa penjelasannya, atau kartu temuan dan satu pesanan untuk melihat rincian biaya serta ID mutasi. Selisih neto berbeda dari residual absolut. Tombol **ID** mengubah bahasa ke Inggris.

### Coba dua periode

1. Klik **Impor data**. Pilih format **Standar** dan [orders.csv](examples/orders.csv).
2. Pada bagian mutasi, pilih [november.csv](examples/november.csv) dan [december.csv](examples/december.csv) sekaligus. Bisa juga menambahkan berkas Desember setelah mengimpor November dengan mencentang opsi tambah data.
3. Jalankan rekonsiliasi. Buka **Refund**, lalu pilih N-001. Hak penjual sesudah refund dan dana diterima sama-sama Rp80.000.
4. Buka **Audit data**. Mutasi P-07 muncul dua kali dan hanya dihitung sekali. Mutasi P-08 belum punya pesanan sehingga dikeluarkan dari total.
5. Klik **Ekspor** untuk menyimpan CSV sesuai filter atau JSON lengkap sampai tanggal pemeriksaan. Data dalam tab akan terhapus jika halaman ditutup atau dimuat ulang. Simpan berkas asli untuk pemeriksaan berikutnya.

### Pakai data toko sendiri

Unduh templat melalui **Impor data**. Satu baris pesanan harus mewakili satu pesanan utuh. Gunakan ID bertipe teks agar nol di depan tidak hilang. Kunci pencocokan terdiri atas marketplace, toko, dan ID pesanan. Masukkan biaya acuan pada pesanan dan biaya aktual pada mutasi pencairan.

| Jenis mutasi | Dampak | Contoh |
| --- | --- | --- |
| `payout` | Menambah dana diterima | Dana bersih Rp100.000 |
| `refund` | Mengurangi hak penjual | Pengembalian Rp20.000 |
| `debit` | Mengurangi dana diterima | Penarikan kembali Rp20.000 |

Semua nominal mutasi ditulis positif. Jika refund sudah mengurangi nilai payout, jangan catat debit yang sama lagi. Sertakan laporan lama agar mutasi lanjutan dapat dipasangkan. Format **Indonesia** menerima contoh [pesanan.csv](examples/pesanan.csv) dan [mutasi.csv](examples/mutasi.csv) dengan pemisah titik koma. File XLSX perlu diekspor ke CSV UTF-8 lebih dahulu.

### Membaca hasil simulasi

| Pemeriksaan | Hasil |
| --- | ---: |
| Total pesanan | 12.450 |
| Belum cair | 127 |
| Potongan perlu diperiksa | 43 |
| Indikasi pencairan ganda | 12 |
| Selisih belum terjelaskan | Rp3.750.000 |

Selisih Rp3.750.000 berasal dari 12 kelebihan dan 13 kekurangan pembayaran masing-masing Rp150.000. Nilainya merupakan jumlah absolut untuk ditelusuri. Saldo tertunda, potongan yang dapat dijelaskan, dan mutasi tanpa pesanan dipisahkan. Sebanyak 64 dari 100 pesanan dengan refund melintasi bulan. Nama marketplace pada simulasi hanya contoh. Sesuaikan [pemetaan kolom](docs/guide.md) dengan versi laporan toko.

### Integrasi dan pengujian

```sh
node bin/payouttrace.js demo --out simulasi
node bin/payouttrace.js run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out hasil-01
npm test
```

Gunakan folder keluaran baru untuk setiap pemeriksaan. Opsi `--fail-on-findings` memberi kode keluar 2 untuk temuan. Kesalahan masukan memberi kode 1. Lihat [contoh JavaScript](README.md#use-it-in-an-application), [panduan plugin](docs/guide.md), dan [integrasi Odoo](docs/odoo.md).

### Audit dan distribusi lintas platform

SDK Python native tersedia di `python/`; kontrak rekonsiliasi yang sama diuji
terhadap SDK JavaScript. Instal kandidat dari source dengan `python -m pip install ./python`
dan coba `python -m payouttrace demo --out demo-python`. Baca [arsitektur](docs/architecture.md) dan
[status distribusi](docs/distribution.md) untuk tahapan paket.

CLI JavaScript dan Python menghasilkan `manifest.json` privat yang mencatat hash SHA-256 berkas
masukan, konfigurasi dan hash keluaran. Jalankan
`node bin/payouttrace.js verify --dir hasil-01` untuk memeriksa hash keluaran.
Manifest bukan tanda tangan digital dan tidak menggantikan pemeriksaan
pembukuan; simpan sumber asli dan manifest di lokasi terlindungi.

Tim ERP, pengembang software akuntansi, seller, dan platform omnichannel bisa menyumbang contoh sintetis atau [mendukung pemeliharaan](https://github.com/sponsors/wauprianto). Jangan mengunggah data toko atau kredensial asli. Lisensi [MIT](LICENSE).
