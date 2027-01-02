# TraceFlow — guided reconciliation workspace / Ruang kerja rekonsiliasi

**TraceFlow UI (source version 0.3.0-alpha.2).** This design applies the owner's TraceFlow reference. The versioned release and registry pages establish publication status; the core engine/API remains unchanged.

## English

TraceFlow keeps the existing engine, scope, ledger, receipt drawer, refunds,
audit, financial tools and exports in one Studio. The four buttons guide
users through Import, Mapping, Reconcile and Report. Import and Mapping
open the existing import dialog, with Mapping focusing the format/profile
selector. A check mark indicates that the current scoped report has records
and that its mapped format was accepted, not that marketplace data has been
independently verified. A blank scope is not marked complete.

The investigation focus uses the exact report order count minus matched
count, exact absolute residual count and existing outstanding amount.
Start reviewing resets the ledger's search, marketplace and finding filters
and enters the review tab within the current store and cutoff scope; when
all orders match it opens all orders instead. Selecting a case updates the
existing evidence receipt; detailed source evidence remains in the drawer.
Export continues to distinguish report scope from filtered table exports.

The layout uses a horizontal desktop navigation bar, an accessible mobile
bottom rail, compact metrics, a scrollable desktop case ledger and a clear
evidence panel. The financial composition diagram remains based on gross
partitioned into entitlement, planned fees and refunds (not a statement of
received cash). It is rendered below the ledger. Short one-time reveal
animation on entry highlights the existing proportional paths. The key
controls have restrained CSS perspective on fine-pointer hover; receipt
selection transitions without constant animation. Reduced-motion settings
disable added animation and transforms. No new external service, dependency,
storage, request, user tracking or financial formula is introduced.

## Bahasa Indonesia

TraceFlow mempertahankan mesin, cakupan, ledger, bukti transaksi, refund,
audit, alat keuangan, dan ekspor dalam satu Studio. Empat tombol
Impor–Pemetaan–Rekonsiliasi–Laporan menjalankan kontrol yang sudah ada,
bukan indikator dekoratif. Pemetaan membuka dialog impor dan memfokuskan
pilihan format/profil. Tanda centang berarti cakupan saat ini memiliki data
yang formatnya diterima, bukan bukti seluruh data marketplace benar.
Cakupan kosong tidak ditandai selesai.

Fokus pemeriksaan menggunakan jumlah pesanan dikurangi jumlah cocok,
jumlah residual, dan saldo belum cair dari mesin. Mulai pemeriksaan
menghapus filter pencarian, marketplace, dan temuan pada ledger untuk
meninjau laporan sesuai toko dan batas tanggal aktif. Bila semua pesanan
cocok, daftar semua pesanan dibuka. Pilih kasus untuk memperbarui panel
bukti; detail sumber tetap dapat dilihat melalui drawer. Ekspor tetap
membedakan cakupan laporan dan filter tabel.

Navigasi desktop horizontal, navigasi mobile di bawah, metrik ringkas,
ledger desktop dapat digulir, dan panel bukti berdampingan. Jejak dana
di bawah ledger menunjukkan komposisi bruto ke neto diharapkan, biaya
acuan, serta refund; bukan kas aktual. Animasi singkat dimulai saat diagram
masuk layar. Kontrol memakai perspektif CSS pada pointer halus, perubahan
bukti memakai transisi satu kali, tanpa gerakan terus menerus. Pengaturan
reduced motion mematikan gerakan tambahan. Tidak ada layanan, dependensi,
penyimpanan, permintaan eksternal, pelacakan atau rumus finansial baru.

## Verification

```sh
npm test
npm run build
CHROMIUM_PATH=/path/to/chromium python test/traceflow-browser.py
CHROMIUM_PATH=/path/to/chromium python test/browser.py
CHROMIUM_PATH=/path/to/chromium python test/financial-browser.py
CHROMIUM_PATH=/path/to/chromium python test/studio-geometry.py
```
