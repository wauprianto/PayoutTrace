# Marketplace validation protocol / Protokol validasi marketplace

**Status: real marketplace format validation remains pending.** All bundled Shopee, Tokopedia and TikTok Shop examples are invented. They do not imply support for a current or historical official export format. The reviewer tool below checks a narrowly scoped, independently calculated sample; it does not contact a marketplace, upload data, identify a seller, or prove provenance. Never classify generated, simulated or synthetic data as actual evidence.

## 1. Prepare data privately

Only use authorized, anonymized copies of the order report and settlement statement(s) for the matching seller/months. Obtain the owner's consent for validation before creating either copy. Do not retrieve marketplace credentials or ask someone to send their raw exports in a public issue, shared chat or this repository.

- Work locally on a trusted computer. Put all real extracts, mappings, oracle files and reports in a private directory **outside the checkout/package**. Keep original exports offline under the seller's own access controls.
- Replace shop, order and event identifiers with consistent opaque aliases. The same order alias must link exports; each settlement line needs a stable and unique event alias within a shop. Do not use a public unsalted hash of an actual identifier; use a private mapping and keep it separate. Retain leading zeroes and case. Remove names, email, addresses, phone, descriptions, payment details, tracking numbers and all unrelated columns.
- Use UTF-8 CSV or JSON arrays with one normalized order per whole cart and one event per statement item. Use whole IDR; no other currencies or unallocated bank batches. Do not invent missing values, aggregate unrelated orders, merge distinct shops, or reuse a batch ID as an event ID.
- Retain enough statement periods to cover prior-order refunds and subsequent cash deductions. Make the cutoff inclusive and verify all records through the date; explicitly count later rows rather than deleting them without evidence. Keep a copy of the exact authorized export versions for local review only.
- Establish the meaning of seller gross and every planned/actual fee, refunds, debits and settlement amounts from the seller's documentation and statements. A refund is an entitlement reduction; a debit is a cash clawback. Do not count the same cash deduction twice when the net payout already includes a refund. If a column cannot be interpreted with confidence, stop and mark that format revision unsupported.

## 2. Create explicit mapping and independent oracle

Copy the corresponding **synthetic examples** as schemas (never their data):

| Marketplace label | Illustrative mapping | Independently hand-calculated synthetic oracle |
| --- | --- | --- |
| Shopee | [profile](../examples/validation/shopee/profile.json) | [expected](../examples/validation/shopee/expected.json) |
| TikTok Shop | [profile](../examples/validation/tiktok-shop/profile.json) | [expected](../examples/validation/tiktok-shop/expected.json) |
| Tokopedia | [profile](../examples/validation/tokopedia/profile.json) | [expected](../examples/validation/tokopedia/expected.json) |

Prepare a private mapping describing only the actual anonymized extract's fields. Each `orders` and `events` section must explicitly specify `delimiter`, `money`, `date`, `map`, and `defaults`; events also specify `kinds`. No implicit inheritance. Every canonical field must map to a distinct source column or have a narrowly permitted fixed default:

- Market can be fixed to the chosen vendor (`Shopee`, `TikTok Shop`, or `Tokopedia`); currency can be fixed to `IDR` only when confirmed.
- Fee components (`admin`, `service`, `shipping`, `other`) may be fixed to zero **only when absent by design** and not unknown. All mandatory IDs, shop, dates, gross, event kind and amount must be mapped. Map every observed event kind explicitly, including already-standard values.
- Every source column must be mapped; unneeded columns must be removed from the private extract. A repeated source column or a mapped field with a default is rejected.
- A missing mandatory column, undefined fee, duplicate JSON key, ambiguous mapping, conflicting scoped ID, malformed timestamp, unsafe integer or extra source field fails closed.

Before running PayoutTrace, have an authorized reviewer manually calculate the expected reconciliation in a private spreadsheet or independent ledger calculation (not from PayoutTrace output). Record the results in `expected.json`, following the example schema:

| Field | Manual evidence |
| --- | --- |
| `schemaVersion`, `vendor`, `dataClass`, `formatRevision`, `cutoff`, `currency` | Version 1, chosen vendor identifier, actual classification only for authorized anonymized records, a local export-format revision label, inclusive ISO cutoff, IDR |
| `review` | Boolean confirmations of mapping completeness, pseudonymization, scope, fee and date semantics, unsupported flow exclusion and independent expected calculations. `authorization` = `authorized-anonymized` only for actual review; `synthetic-only` for synthetic cases |
| `controls` | Raw order/event rows, future order/event rows, exact replayed order/event rows, unique through-cutoff statement payout/refund/debit and each fee total **including independently reviewed unmatched events** |
| `orders` | Every unique through-cutoff order with composite market/shop/order ID, order date, gross, planned fee components; independently computed credits, debits, refunds, planned/charged fee totals, expected, actual, delta, residual, charged components, all findings and primary status, cross-period flag |
| `events` | Every unique through-cutoff statement line, including orphans, exact scoped event/order IDs, date, kind, amount and each fee component |
| `summary` | All reconciliation summary fields from independent calculations, including unpaid outstanding and absolute unexplained residual |

Use plain integer JSON numbers for control figures. The strict oracle parser rejects duplicate keys and decimal/exponent ambiguity. Every exposed amount must be a safe integer with magnitude up to 9,007,199,254,740,991. Sign the fee treatment as well as the counts. Keep findings in documented engine precedence (double payout, excess refund, early event, excess fee, unpaid, fee review, short/over, net review); primary status is first finding or matched. An exact replay within cutoff is counted once and audited; conflicting duplicates fail. Future rows are counted before deduplication, as in the released engine.

For an independent worksheet, compute expected entitlement (gross minus planned fees minus refunds), cash received (payouts minus debits), signed variance, fee differences, residual per the [report contract](guide.md), and the statement controls from the original unique line inventory (including unmatched rows). Check each line's identity and each fee component. Do not rely on the difference of totals alone; offsetting errors can cancel. Review unpaid balances and potential duplicate payments separately. Deliberately retain anomalies: a manually confirmed anomaly is useful evidence, not itself a regression.

## 3. Run locally

Node.js 20+ is required. No packages, credentials, backend or internet are needed after downloading the public checkout. Run the bundled test first:

```sh
node bin/validate-marketplace.js --self-test
```

The self-test checks illustrative fixtures for all three vendors against handwritten expectations. Its results **never qualify as actual marketplace validation**.

For authorized anonymized copies and independently calculated oracle (example placeholders, replace with paths on your own computer; repeat `--orders` or `--events` for additional periods):

```sh
node bin/validate-marketplace.js --vendor shopee --data-class authorized-anonymized \
  --profile ../PRIVATE-REVIEW/profile.json \
  --orders ../PRIVATE-REVIEW/orders.csv \
  --events ../PRIVATE-REVIEW/december.csv --events ../PRIVATE-REVIEW/january.csv \
  --expected ../PRIVATE-REVIEW/expected.json --out ../PRIVATE-REVIEW/aggregate-check.json
```

Use vendor argument `tiktok-shop` or `tokopedia` for those ledgers. The validation tool uses **zero** tolerance for comparison against the agreed integer-IDR oracle and reconciliation; this is intentional, not configurable after viewing discrepancies. It checks row membership, exact order and statement fields, financial results, fees, flags, orphan classification, counts, and totals. It checks internal manual oracle consistency separately. It rejects byte-identical or normalized whole copies of the bundled examples under actual classification; this is defense in depth, not proof that some other supplied data are authentic or authorized.

The tool accepts up to 12 report files, 16 MiB per file and 64 MiB total across inputs, profile and oracle. It is a finite reviewer-sample harness, not a bulk ingestion service. The underlying engine is unchanged.

Exit codes: **0** exact synthetic comparison (never actual evidence) or exact actual sample comparison meeting minimum coverage; **1** invalid/unsupported input, mapping, oracle or file; **2** comparison mismatch or actual sample coverage incomplete. A new output file is exclusive; earlier results are never overwritten. Invalid input prints only a fixed code, no raw parser/engine diagnostic that could contain a source identifier.

The default report contains tool version, fixed vendor/data class, aggregate check counts, mismatch categories, sample coverage counts and gate status. It does **not** contain IDs, filenames, source values, absolute dates, money amounts, raw exceptions or source hashes. Even aggregate counts may be sensitive: keep the report private unless the owner approves assistance. For local reproducibility retain the exact release/commit and SHA-256 digests of the private copies and oracle locally (e.g. `sha256sum` or PowerShell `Get-FileHash`); do not publish those digests or raw files.

## 4. Minimum real-data beta gate

For **each** vendor separately (one vendor's pass does not transfer to another), require:

1. Verified owner permission, fully anonymized and complete source extracts; documented exact export-format revision and field meanings. The tool checks self-attested booleans and schema, not actual consent or anonymization.
2. All manual-control and per-record comparisons pass at 0 IDR. Independently review every orphan, replay, unusual fee, unpaid order and reported difference; no unexplained mapping ambiguity or silently dropped line. Confirm all observed event kinds and unsupported cases. Keep review artifacts locally.
3. Minimum reviewer sample: at least 30 unique orders, two distinct statement months, five matched orders with positive payouts, at least one matched cross-month refund and at least one matched settlement with an explicit refund/debit. These are proposed minimum evidence thresholds, **not** a statistical claim of accuracy. If a case is not present in the actual authorized records, mark that specific feature/format as unvalidated; never fabricate actual cases to meet coverage.
4. Synthetic adversarial/edge tests and SDK/CLI parity still pass. Cases not naturally available in real statements (such as conflicting duplicate IDs, overflow, malformed input) are tested synthetically and identified as such.
5. A second qualified reviewer signs off the mapping, raw control totals and interpretation for the exact vendor format. The tool reports `actual-sample-checks-passed-review-required`, not “vendor certified.” The presence of actual reviewer data alone does not prove the engine handles all variations or all future changes.

Promote marketplace compatibility only after all three separate actual gates and human review succeed. Until then the project is **alpha / beta-readiness work**, and current built-in templates must remain labeled synthetic. Pilot with an authorized anonymized sample, never a real accounting posting or bank transfer.

---

## Ringkasan Bahasa Indonesia

1. **Status saat ini: belum tervalidasi dengan ekspor marketplace nyata.** Seluruh file contoh adalah sintetis. Hanya gunakan salinan anonim yang memang diizinkan pemilik toko, dikerjakan di komputer lokal, disimpan di folder privat di luar repository. Jangan kirim ekspor asli, akses akun, data pelanggan, detail pembayaran atau hasil privat ke GitHub.
2. Untuk tiap marketplace, siapkan satu baris pesanan per transaksi, ID toko/pesanan/mutasi tersamarkan secara konsisten, beberapa bulan mutasi, dan mapping eksplisit setiap kolom. Nilai biaya nol harus benar-benar berarti tidak ada biaya, bukan biaya yang tidak diketahui. Tolak mata uang bukan IDR, ID konflik, kolom tambahan, tanggal/angka tidak valid dan batch tanpa alokasi.
3. Sebelum menjalankan engine, reviewer secara independen hitung hak bruto, biaya, refund, debit, pencairan neto, varians dan residu **per pesanan serta per baris mutasi**, termasuk orphan dan replay. Isi oracle JSON mengacu struktur contoh, bukan menyalin output PayoutTrace. Simpan bukti perhitungan secara lokal.
4. Jalankan `node bin/validate-marketplace.js --self-test` untuk pengujian sintetis; lalu per vendor gunakan mode `authorized-anonymized` dengan file privat. Report default hanya kategori mismatch dan jumlah agregat (tanpa ID, nama file, tanggal pasti, nominal, atau baris mentah).
5. Gerbang awal nyata memerlukan setiap vendor: semua assertion tepat; ≥30 pesanan unik, ≥2 bulan mutasi, ≥5 pencairan cocok, minimal satu kasus refund lintas bulan yang cocok, dan satu kasus settlement cocok dengan refund/debit; serta review ulang oleh manusia yang berwenang. Jika tidak ada kasus tertentu dalam data nyata, tetap nyatakan belum teruji. **Jangan mengubah label data sintetis menjadi aktual.** Seluruh tiga vendor harus lolos sebelum mengklaim kompatibilitas yang sudah diuji, dan hanya untuk revisi format yang diperiksa.

Tidak ada integrasi login, penulisan jurnal, transfer uang, koneksi jaringan atau upload data dari validator ini.
