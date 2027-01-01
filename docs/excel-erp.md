# Excel & local ERP interchange / Pertukaran Excel & ERP lokal

## Excel workbooks (OOXML .xlsx)

PayoutTrace reads and writes real, standards-based XLSX archives locally. There
is no spreadsheet formula engine, hosted converter, network request, or new
runtime dependency. This is intentionally a restricted, auditable interchange
format, not a replacement for Excel.

```js
import { readExcelReport, writeExcelReport, resultsXLSX, readXLSXRows } from 'payouttrace/exchange';
import { orderFields, reconcile } from 'payouttrace';

// Browser: await file.arrayBuffer(); Node: readFile(...) returns Uint8Array.
const orders = await readExcelReport(bytes, 'orders', 'standard', 'orders.xlsx');
const exportedOrders = writeExcelReport(orders, orderFields, { sheet: 'Orders' });
// 'resultsXLSX(reconcile({orders, events}).rows)' generates a results workbook.
// Node: await writeFile('results.xlsx', workbook);
// Browser: new Blob([workbook], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
```

An uploaded workbook must contain one visible worksheet, or the SDK caller must
supply its exact sheet name in the fifth argument to readExcelReport (e.g.
`{sheet:'Orders'}`). The low-level readXLSXRows returns the selected sheet,
headers, records and actual Excel row numbers. Header names must be in row 1,
with no duplicates or gaps; no merged cells. Use the same versioned mapping
profiles as CSV/JSON. Dates must be ISO text for the standard profile, order
and event IDs must be text (including leading zeros), and amounts are whole IDR.
Optional fee columns may be omitted; if present, fill explicit zeroes rather
than leaving blank. Do not calculate or assume missing fees.

Numeric cells must be plain whole values of up to 15 digits (zero-only decimal
suffix accepted). Excel itself may already have rounded wider numbers; use
text for exact long values. On export, IDs/text are typed inline strings, not
formula cells; numeric values above 15 digits are stored as text to preserve
exactness. A formula-looking reference is not evaluated. Formulas in the
selected input worksheet, including cached formulas, are rejected: copy and
paste values into a clean workbook. Date serials, locale date cells, decimal
money, binary Excel (.xls/.xlsb), encrypted files, macros, external links,
merged cells and hidden sheets are not supported. No automatic data upload or
account connection.

Compressed XLSX import uses the standard browser/Node `DecompressionStream`
deflate-raw capability (feature checked, not a network dependency). Export uses
a valid stored ZIP. Bounds: 16 MiB compressed/file size, 32 MiB total expanded,
16 MiB per entry, 128 ZIP entries, 50,000 data rows, 128 columns, 32,767
characters per cell, bounded XML depth/node count. ZIP path traversal,
overlapping entries, header/CRC discrepancies, unsupported encryption/flags,
macro/active content paths and custom XML entities/DTDs are deliberately
rejected. Local parsing cannot recover data already rounded by spreadsheet
software. Use CSV/JSON for larger exact interchange.

**Evidence:** automated round-trip and rejection tests, including independently
generated openpyxl 3.1.5 OOXML files (compressed single/multiple sheets,
formula and DTD negatives), and xlsxwriter 3.3.5 shared-string fixture. The full 12,450-order synthetic demo also round-tripped in a dedicated local run. An exported workbook was independently opened
with openpyxl, which verified exact values, leading zeros, large IDR text and
formula-like text cell type (not a formula). Microsoft Excel, LibreOffice,
physical phones and every spreadsheet variant have not been tested. Runtime
uses no openpyxl; it was used only as an independent QA tool.

## Generic local ERP sales register

This read-only adapter maps an explicitly selected sales export from an ERP,
not proprietary ERP APIs or complete double-entry general ledgers. An operator
must know whether the named status means a confirmed transaction for the source
ERP and confirm gross/expected fee definitions independently. One row per
confirmed order is expected. No posting, writes, authentication, credential
handling, deduplication, tax calculation or inferred marketplace IDs.

```js
import { mapERPJournal } from 'payouttrace/exchange';
const register = 'Ref,Day,Total,FX,Status,Fee\n0002,2026-12-30,12000,IDR,Posted,500';
const orders = mapERPJournal(register, {
  market:'Shopee', shop:'Demo', confirmedStatus:'Posted',
  map:{order_id:'Ref', date:'Day', gross:'Total', currency:'FX', status:'Status', admin:'Fee'}
}, 'synthetic-erp.csv');
// Check count and gross against the original ERP report before reconciliation.
```

Each confirmed row must explicitly declare IDR. The configuration maps
distinct columns for reference, date, amount, currency, status (optional fee
columns); unconfirmed statuses are excluded by exact comparison. Select one
shop and one marketplace in the source report; the adapter cannot infer
ownership, journal balancing or classify multi-shop exports. Compare the
selection count against the source control total: a misspelled status can
select zero rows. Planned fee components omitted from the mapping are not
estimated, and PayoutTrace's existing engine treats them as zero; confirm that
is appropriate before relying on variance findings. Preserve the raw register
and mapping separately for audit. Unmatched and duplicate/conflicting IDs are
handled by the existing reconciliation logic.

The actual existing Odoo 19 integration remains a separate adapter, verified in
an installed local Odoo instance using synthetic data. The generic register
adapter has only synthetic fixture validation. No SAP, Oracle, Accurate,
Jurnal, Microsoft Dynamics or other ERP brand compatibility is claimed.

## Ringkasan Bahasa Indonesia

- File XLSX asli diproses lokal tanpa mengirim data ke server dan tanpa
  menjalankan rumus. Simpan ID pesanan, tanggal ISO, dan angka lebih panjang
  dari 15 digit sebagai **teks** di Excel. Gunakan rupiah bulat; kolom biaya
  yang tersedia harus diisi nol secara eksplisit jika benar-benar tidak ada.
- Gunakan satu sheet dengan judul kolom di baris 1. Jika ada beberapa sheet,
  pilih nama sheet secara eksplisit melalui SDK. Rumus, makro, link eksternal,
  file terenkripsi dan format XLS lama tidak didukung. Salin hasil rumus
  sebagai nilai terlebih dahulu. Batas ukuran dan jumlah baris tercantum di atas.
- XLSX hasil ekspor mempertahankan nol di depan ID dan memperlakukan teks yang
  menyerupai formula sebagai teks. Format telah diuji dengan openpyxl
  independen; belum diuji langsung pada Microsoft Excel.
- Adapter ERP membaca register penjualan CSV yang telah diekspor pengguna,
  dengan pemetaan kolom dan status terkonfirmasi yang ditentukan secara
  eksplisit. Tidak mengakses kredensial, memposting jurnal, atau mengubah data
  ERP. Pisahkan laporan per toko/marketplace dan bandingkan jumlah serta
  nominal bruto dengan total kontrol ERP sebelum rekonsiliasi.
- Integrasi Odoo 19 telah diuji lokal dengan data sintetis; adapter generik
  tidak menyatakan kompatibilitas resmi terhadap ERP lain dan belum diuji pada
  data transaksi asli.
