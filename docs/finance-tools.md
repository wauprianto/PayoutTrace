# Offline finance tools / Perangkat keuangan offline

These independent JavaScript tools extend PayoutTrace's order/statement reconciliation without changing its accounting contract or previous results. **The existing engine remains unchanged.** They require manually authorized, normalized source records; no account login, network, automatic bank transfer, journal posting or database is involved. All amounts are safe whole IDR, all dates are explicit Gregorian ISO days in the seller's agreed settlement timezone, and all calculations are deterministic.

The bundled [example inputs](../examples/finance/demo.json) are **synthetic**, not financial advice, real bank data or verified marketplace exports. Keep authorized anonymized data in a private folder outside the repository. Do not paste personal/bank details into public issues. Use pseudonymous shop, order, settlement and bank-account aliases. Real vendor mapping verification remains pending under the [independent marketplace validation protocol](marketplace-validation.md).

Use `parseFinanceJSON(text)` when importing this JSON contract; it rejects duplicate decoded keys, fractional/exponent JSON number literals and values outside JavaScript's safe-integer range. Digit strings are also accepted for integer amounts by the APIs. Callers passing already-parsed JavaScript numbers must preserve exact original amounts themselves. Input rows must be plain objects, required identifiers are non-empty strings, scoped identifiers are distinct, and an explicit currency (if present) must be IDR. Repeated identical normalized cash/order/schedule rows are deduplicated and counted; conflicting scoped IDs fail. Fee rule IDs must be unique (even identical duplicates fail). Conflicts in submitted rows fail even if a row is after the cutoff; the audit counts unique future rows and separately counts exact replays.

## Bank reconciliation — `bankReconcile(options)`

This compares an independently identified marketplace transfer to a bank credit/debit in the **same market + shop + bank_account** scope. The scope describes attribution already established by the reviewer, not an assumption of account ownership. A bank account shared across shops must be allocated using explicit evidence first; never assign one bank transaction to multiple shops. Use one consistent globally distinct alias for each physical bank account. Duplicate bank-line identity (bank_account + bank_id) assigned to a different shop/market is rejected.

| Input | Fields |
| --- | --- |
| `transfers` | `market`, `shop`, `bank_account`, `transfer_id`, `date` (marketplace transfer date), `amount` signed nonzero whole IDR, optional `reference` / `settlement_id` |
| `bankRecords` | Same scope, `bank_id`, `date` (bank posting date), signed nonzero `amount`, optional `reference` |
| Options | `asOf` (inclusive cutoff), `amountTolerance` (default 0), `maxLagDays` (default 7), `maxEarlyDays` (default 0). Both date bounds are inclusive and limited to 366 days |

**Positive amount** = received cash; **negative amount** = debit/clawback. No absolute-value or cross-direction matching. References are case-sensitive exact strings (surrounding spaces trimmed); do not derive a reference from amount/date. Identity uniqueness prevents duplicate cash attribution: marketplace transfer IDs are unique within market/shop, and bank line IDs are unique within bank_account. Reusing either identity with a different account/shop allocation is rejected. Matching uses the full market/shop/bank-account scope. Both streams use the inclusive cutoff.

| Result | Meaning |
| --- | --- |
| `matched` | Unique shared nonempty reference in the same scope, exact signed amount and permitted posting window |
| `matched_with_tolerance` | Same unique reference and direction, permitted posting window and nonzero signed variance within user-specified tolerance |
| `candidate` | No confirming shared reference, but exact signed amount/date window gives one reciprocal candidate; **not a match** |
| `ambiguous` | Multiple transfers/bank lines share a reference or a nonunique amount/date candidate exists |
| `amount_mismatch` | Unique shared reference but direction or accepted amount differs |
| `date_mismatch` | Unique shared reference and accepted amount but bank posting date outside the configured window |
| `missing_bank` | No eligible counterpart in this scoped statement |

Duplicate shared reference groups are never resolved by picking the nearest amount. Unique confirmed references reserve both records before weak comparisons; conflicting references are not matched through weaker evidence. Amount-only candidates use exact signed amounts, not amount tolerance, and are never confirmed automatically. Open unresolved bank lines remain in `unmatchedBank` including candidate and ambiguous records. The summary's `matched` counts both exact and explicitly tolerated reference matches; `matchedWithTolerance` is its subset, and `matchedVariance` is signed bank minus marketplace. Net totals are signed and can offset, so always inspect unresolved counts and individual findings.

**Limitations:** only one-to-one transfer/statement lines are confirmed. Real banks may combine many marketplace payouts or split one amount. Grouping/allocating such batches needs externally verified references and explicit normalization before use; this module does not search subsets or infer allocations. It does not show whether a payout schedule was due, estimate bank fees, read statements from a bank, or prove final financial settlement. A preliminary matching result is not an accounting approval.

## Fee configuration engine — `computeFeeSchedule(options)`

Evaluate a proposed fee plan for each order using its order date in the explicitly selected marketplace/shop scope. It is a planning tool; it does not replace existing order fees, change actual charges, or apply an inferred current rate to historic orders.

| Input | Fields |
| --- | --- |
| `orders` | `market`, `shop`, `order_id`, `date`, `gross` whole nonnegative IDR |
| `rules` | `market`, `shop`, `rule_id`, `component` in admin/service/shipping/other, `valid_from`, optional `valid_to` (inclusive, omit/null for open-ended), `rate_bps` integer 0–10000, `fixed_amount` nonnegative whole IDR, optional `min_fee`, `max_fee` nonnegative whole IDR |
| Options | `asOf` (default 9999-12-31, including all valid order dates; explicit historical cutoff recommended) |

1 basis point = 0.01 percentage point. 300 bps = 3%. The exact integer calculation is:

```text
percentage = floor((gross * rate_bps + 5000) / 10000)   # nonnegative half-up to IDR
fee = percentage + fixed_amount
fee = clamp to optional inclusive min_fee/max_fee
```

Percentage applies to gross only. BigInt intermediates eliminate binary floating-point rounding; every returned amount must fit the safe range. Fee components are independent, never compounded. Zero rules must be explicit (no fabricated fee values). Any overlapping date intervals for one scoped component are rejected, including overlap on the effective end date. Missing component or no effective rule yields `missing_rule`: partial calculations may be shown, but the final proposed planned fees remain null. A total fee greater than gross yields `fee_exceeds_gross`, exposes the attempted total for review and provides no usable `planned` object. Valid `calculated` rows expose `planned` with all four fields for deliberate use by the caller. Summary valid totals exclude unresolved proposals.

```js
import { computeFeeSchedule } from '../src/finance.js';
import { reconcile } from '../src/index.js';

const plan = computeFeeSchedule({orders, rules, asOf:'2027-01-15'});
if (plan.rows.every(row => row.status === 'calculated')) {
  // Separate, explicit decision to use reviewed fee plans. Original inputs are untouched.
  const proposedOrders = plan.rows.map(row => ({...row.order, ...row.planned}));
  const report = reconcile({orders:proposedOrders, events, asOf:plan.asOf});
}
```

Do not use a missing/invalid proposal to silently omit orders from the primary reconciliation. Validate the tariff and effective dates independently. This does not implement bundled vouchers, category-dependent rate tiers, tiered bases, taxes, promotional caps, fee credits or official marketplace tariffs. Add support only for verified, explicit calculation rules.

## Settlement tracking — `trackSettlement(options)`

Track an expected schedule against explicitly linked marketplace transfer rows. This is **not bank confirmation**, and it neither predicts marketplace payout dates nor moves money.

| Input | Fields |
| --- | --- |
| `schedules` | `market`, `shop`, `bank_account`, `settlement_id`, `expected_date`, `expected_amount` signed nonzero whole IDR |
| `transfers` | Transfer contract from bank reconciliation with optional explicit `settlement_id`; transfers without a matching scoped schedule remain unassigned |
| Options | `asOf` (inclusive transfer cutoff), `tolerance` (default 0) |

Multiple unique transfers are allowed for one schedule only with its exact scoped settlement ID. The settlement ID is unique within market/shop and cannot be re-assigned to another bank account. References and equal amounts alone do not create settlement links. Transfers after the cutoff are separately counted; all supplied expected schedules (including upcoming) remain visible. A historical evaluation requires the schedule list known at that cutoff; the module cannot infer when external schedules were created.

| Status | Meaning |
| --- | --- |
| `upcoming`, `due`, `overdue` | No linked transfers; expected date later than, equal to, or earlier than cutoff |
| `partial`, `partial_overdue` | Positive magnitude gaps outside accepted tolerance; cutoff not past or past due |
| `settled` | Linked transfers in the expected direction reach expected magnitude within tolerance; `settledWithTolerance` marks a nonzero accepted difference |
| `overpaid` | Linked magnitude exceeds expected outside tolerance; for negative debit schedules this means more cash was taken than expected, not an extra credit |
| `direction_mismatch` | One or more linked transfers have the opposite sign; no automatic netting into a successful settlement |

`timing` describes the last linked pre-cutoff transfer relative to the due date (early/on_time/late, or null with no transfer). Negative expected debit schedules track outstanding signed amounts. Settled/overpaid rows have zero outstanding; opposite-direction rows have null outstanding (unknown requiring review). Summary `outstandingNet` excludes those unknowns, so inspect `directionMismatch` separately. It includes future scheduled amounts, not only overdue balances. Assigned net and unassigned net remain separate. Later bank reconciliation may be used on the independently sourced transfers, not inferred from the schedule.

## Adapter evidence

`marketplaceAdapterEvidence()` returns the three synthetic example profiles with status `synthetic_only` and `actualVerified:false`. There is no claim of verified real marketplace schema. Actual compatibility is subject to the separate, private [validation and acceptance protocol](marketplace-validation.md). Do not promote any status until the applicable real sample and independent human review pass.

## Try synthetic examples

```js
import { financeDemoData, bankReconcile, computeFeeSchedule, trackSettlement, marketplaceAdapterEvidence } from './src/finance.js';

const demo = financeDemoData();
console.log(bankReconcile(demo.bank).summary);
console.log(computeFeeSchedule(demo.fees).summary);
console.log(trackSettlement(demo.settlements).summary);
console.log(marketplaceAdapterEvidence());
```

## Ringkasan Bahasa Indonesia

- **Rekonsiliasi bank:** cocokkan mutasi melalui referensi sama yang unik, scope marketplace/toko/rekening yang sama, arah dana dan nominal yang sesuai, dan tanggal posting dalam toleransi. Nominal/tanggal saja hanya kandidat, bukan cocok terkonfirmasi. Ref duplikat, selisih atau batch gabungan wajib direview. Tidak ada koneksi akun bank.
- **Konfigurasi biaya:** biaya berdasarkan tanggal pesanan dan aturan eksplisit per komponen/scope. Tarif bps dihitung tepat (300 = 3%), dibulatkan half-up ke rupiah lalu tambah biaya tetap dan batas minimum/maksimum. Periode efektif tidak boleh tumpang tindih; aturan hilang bukan nol. Hasil rencana biaya tidak otomatis menimpa data asli.
- **Pelacakan settlement:** per jadwal pencairan bertanggal, jumlah kas diharapkan, dan transaksi dengan ID settlement yang benar. Status upcoming/due/overdue, partial, settled, overpaid atau arah kas tidak sesuai. “Settled” artinya transfer marketplace yang tercatat, bukan konfirmasi saldo bank.
- **Adapter marketplace:** ketiga contoh masih sintetis, tidak divalidasi dari laporan asli. Lakukan review dengan data anonim yang sah, sesuai protokol terpisah, sebelum mengklaim kompatibilitas.
- Seluruh jumlah menggunakan IDR bulat, input JSON wajib tanpa duplikasi kunci/nominal pecahan, dan data tetap lokal. Tidak ada pembayaran atau jurnal otomatis. Simpan data asli dan hasil uji secara privat.
