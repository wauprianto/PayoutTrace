# Report contract and reconciliation rules

[English](../README.md) · [Bahasa Indonesia](../README.id.md) · [Odoo](odoo.md)

## Input / Masukan

Supply a UTF-8 CSV with a header or a JSON array of objects per role. Identifiers are case-sensitive strings. Surrounding spaces are trimmed. Leave the currency column out for IDR or explicitly set it to IDR. Convert other currencies outside the engine. Financial amounts and aggregate totals must fit JavaScript's safe integer range.

| Fields | Order / Pesanan | Event / Mutasi |
| --- | --- | --- |
| market, shop, order_id | Required composite key | Same composite key |
| date | Order date | Event date |
| gross | Gross seller entitlement before deductions | Omit |
| event_id | Omit | Unique statement line ID within market and shop |
| kind | Omit | payout, refund or debit |
| amount | Omit | Positive magnitude in whole IDR |
| admin, service, shipping, other | Planned deductions, nonnegative | Actual deductions on payout lines only |

Use one line per order, even for multi-item carts. Allocate batch settlements upstream using the original statement line IDs. A shared bank batch ID alone cannot identify a line. Do not merge different shops into a shared shop identifier. An absent optional fee column means zero. Fill present columns with explicit numbers. Negative actual fees may represent a fee credit. A zero payout amount is allowed only with a nonzero fee component. Refund and debit lines carry zero fees.

The standard profile expects ISO dates (YYYY-MM-DD) and plain integers. Numeric JSON IDs are rejected. For exact interchange, use digit strings where spreadsheet or JSON conversion might round numbers. The Indonesian profile requires the header names in the example files, DD/MM/YYYY or ISO dates, semicolons and whole IDR such as Rp105.000,00. For partial or missing fee data, normalize the statements before drawing conclusions.

## Rules / Aturan

1. Validate rows and apply the inclusive cutoff to both streams. Include earlier periods and every relevant event up to that date. Later rows are counted in the audit. The default is 9999-12-31.
2. Deduplicate each stream by exact scoped ID. A repeated normalized row counts once and both source references are retained. A conflicting ID aborts the entire reconciliation. Source numbers are record indices including the CSV header, excluding blank records. Events without an order go to `orphans`.
3. **Expected net** = gross − planned fees − refunds. **Received net** = net payouts − actual debits. A refund changes entitlement. A separate debit records money taken back. If a payout already includes the refund, supply the refund event and omit a second cash deduction.
4. **Signed variance** = received − expected. A positive entitlement without any payout or debit is unpaid. Its balance is reported separately with zero residual. A zero entitlement with no cash flows can match.
5. For settled orders, **residual** = signed variance + actual fees − planned fees. On other non-pending orders without a payout, use signed variance. **Unexplained** sums the absolute values of residuals strictly above the order tolerance. Never offset a shortage on one order with excess on another.
6. Flag a fee when the absolute variance of any component exceeds its own tolerance, including offsetting differences. Set `--fee-tolerance` and `--tolerance` in whole IDR. Defaults are zero. A combined net difference above tolerance can still trigger `net_review`.
7. Flag a possible duplicate when at least two distinct positive payouts total more than both gross minus planned fees and gross minus charged fees, beyond tolerance. Compare pre-refund entitlements to avoid treating an outstanding refund as proof of duplication. Verify against bank records. A split payment within entitlement passes. A partial payment is a shortfall until the balance arrives.
8. Compare the order year and month with each refund year and month. The cross-period count is by order. The timeline retains each event. Refund allocations are at order level. An early event, refunds above gross or planned fees above gross trigger separate warnings.

**Ringkasan.** Batas tanggal mencakup tanggal yang dipilih. Jika baris identik terbaca ulang, jumlahnya tetap dihitung sekali. Bila ID sama berisi nilai berbeda, proses dihentikan. Selisih neto dihitung dari dana diterima dikurangi hak penjual. Kartu utama menjumlahkan nilai absolut setelah koreksi selisih biaya dan pemisahan saldo belum cair. Satu pesanan dapat memiliki beberapa tanda. Kolom status hanya menampilkan tanda utama. Klik baris untuk melihat semua tanda.

## Plugins / Plugin

Use a declarative mapping to read a new header layout without running external code. In the browser select **Plugin JSON sendiri**. In the CLI pass the profile path.

```sh
node bin/payouttrace.js run --profile examples/profile.json --orders examples/odoo.csv --events examples/mutasi.csv
```

The [mapping example](../examples/profile.json) combines a sales export with an Indonesian ledger. Each role can override `delimiter` (comma, semicolon, tab or pipe), `date` (iso, dmy, datetime), `money` (integer, id, fixed), `map` (canonical key → source header), `kinds` (input value → event kind), and `defaults` (only for absent columns). Role options replace corresponding top-level options. A mapped column is mandatory unless a default is supplied. Never infer a missing order ID or money amount from a default.

For trusted program code, register an isolated synchronous adapter. Always pass its output to reconcile for validation.

```js
import { createRegistry, reconcile } from './src/index.js';
const registry = createRegistry().register('json-lines', text =>
  text.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line))
);
const rows = registry.read('json-lines',
  '{"market":"Pasar","shop":"Nusa","order_id":"01","date":"2026-12-01","gross":50000}',
  'orders');
console.log(reconcile({ orders: rows, events: [] }).summary.outstanding); // 50000
```

Jalankan contoh JavaScript dari direktori utama proyek. Arahkan `map` dari nama kolom standar ke judul asli. Gunakan `defaults` hanya untuk nilai tetap yang diketahui, misalnya toko. `kinds` menerjemahkan jenis mutasi. File JSON adalah konfigurasi data saja. Jalankan adapter kode hanya jika sudah ditinjau.

## Audit boundaries

Upload no account secrets. Keep reports on trusted devices. JSON retains raw identifiers, event IDs and source filenames. Exported CSV prefixes formula-like text with an apostrophe for spreadsheet viewing. Store source identifiers as text to preserve leading zeros. The tool uses memory, has no persistent database and does not reconcile bank deposits or post journal entries. It cannot detect transactions absent from both input sources. Validate mappings against a known statement before relying on a new format.
