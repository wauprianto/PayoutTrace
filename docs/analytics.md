# Analytics extensions (experimental)

[English](#english) · [Bahasa Indonesia](#bahasa-indonesia)

## English

These browser-safe, dependency-free JavaScript functions are separate from the established
IDR reconciliation engine. They return estimates and scenarios, not certified accounting
results or guaranteed forecasts. Inputs are synthetic examples or data intentionally entered
on the trusted local device. None of these functions retrieves live exchange rates, connects
to a payment processor, assumes unseen sales, sends report files, or writes to an ERP.

### 1. Product contribution estimate

`estimateProfitability({ report, items })` accepts an original IDR report from `reconcile()`
and one cost line per exact (market, shop, order_id, sku). Required item fields:

| Field | Meaning |
| --- | --- |
| market, shop, order_id | Exact case-sensitive identifiers matching the reconciled order. |
| sku | Product identifier; group repeated SKU lines in an order before import. |
| quantity | Positive whole number of sold units. |
| gross | Line gross seller entitlement before marketplace deductions, whole IDR. The line gross values must sum exactly to the reconciled order gross. |
| unit_cost | Explicit nonnegative whole IDR cost per unit; zero is allowed when actually known. Blank/null is **missing**, not zero. |
| returned_quantity | Whole units returned in a condition that reverses inventory cost (e.g. resalable). Must be explicitly entered for every line in a refunded order, including zero when appropriate. Cannot exceed sold quantity. |

The order's **expected net** (gross minus planned marketplace fees and refunds) is
allocated to product lines in proportion to each line's gross. The actual received net is
allocated separately for comparison. Integer allocation uses largest remainder with
lexicographically sorted SKU ties, conserving both signed order totals exactly. Allocation
does not infer which specific item produced a fee or refund; use item-level evidence in
formal accounting instead. Zero-gross orders with nonzero expected or received net are
blocked because the proportional rule has no meaningful denominator.

- Estimated cost of sold units = (quantity – resalable returned quantity) × unit cost.
- Estimated marketplace contribution = allocated expected net – estimated cost.
- Contribution margin = estimated contribution / positive allocated expected net × 100%.
  A zero or negative denominator has no percentage margin (`null`).

The result is **not net business profit**: it excludes wages, overhead, tax, inventory
write-offs, bank charges and other costs not explicitly represented in the provided values.
It uses expected entitlement rather than bank cash; unmatched net amounts still require
review. Actual received net is shown even for unpaid/underpaid cases, not marketed as
realized profit. An explicit returned quantity of zero is appropriate for a damaged return
whose cost should not be reversed.

Every order with missing item lines, an inconsistent item gross total, missing cost, or
missing returned-quantity evidence is excluded as a whole. Unlinked product-cost lines are
reported separately. `complete=false` means all headline money and margin fields are
`null`, not zero, including a report with no orders. Covered-subset values are explicitly
named `coveredNetExpected`, `coveredNetReceived`, `coveredCost`,
`coveredEstimatedContribution`, `coveredContributionMargin`; product rows describe
covered orders only. `coverageRate` is the proportion of orders covered (0–1).
Multiple reasons can be reported for one blocked order. Do not add blocked counts per
reason to infer unique orders. Duplicate order/SKU cost lines or invalid values fail closed.
All money calculations use exact integer intermediates and fail when a result exceeds the
JavaScript safe range.

Synthetic fixture (`examples/analytics/analytics-input.json`): 15 orders, gross-margin
estimate after marketplace deductions (expected IDR 1,405,000, known cost IDR 580,000)
gives estimated contribution IDR 825,000 = 58.72% of expected net. Received net is
IDR 925,000. This is only a worked software example, not a real business or sponsor claim.

### 2. Settlement cash-flow forecast

`forecastCashFlow({ report, dueDates=[], horizonDays=30, fallbackDelayDays=null, minHistory=3 })`
requires an IDR report with a genuine explicit inclusive cutoff date. The all-date sentinel
`9999-12-31` is rejected. Calendar-day forecast buckets run from cutoff + 1 through
cutoff + horizonDays (1–365 days). This is a **receivables schedule**, not a forecast of
future orders or business-wide net cash flow.

The eligible pipeline is restricted to wholly unpaid orders with positive entitlement,
actual received net zero, and no finding except `unpaid`. A positive gap on any other
order is classified as excluded (for example a partial underpayment, fee anomaly, or
possible duplicate), not assumed collectible. Zero/negative balances do not enter
the eligible pipeline. A date can come from:

1. Explicit known due date supplied by the user, in `dueDates` rows
   `{ market, shop, order_id, due_date }` (one row per report order; due date ≥ order date).
2. Same-market/same-shop median observed calendar-day settlement delay, using at least
   `minHistory` completed, clean, fully matched, non-refunded **positive** orders.
   Completion date is the last positive payout date; all history is within the report
   cutoff. Even-sized medians round upward to a whole day.
3. Optional, explicit `fallbackDelayDays` (0–3650). This is a scenario assumption,
   **not** a learned delay. Default is null. No sufficient history and no fallback
   means the balance remains unscheduled.

Estimated due dates are calculated from each order date. Past due dates, including
the cutoff day, remain **overdue**, not shifted into tomorrow's projected receipts.
Beyond-horizon balances and unscheduled balances remain separate. Within-horizon
daily buckets distinguish explicit `scheduled` and estimated amounts. The eligible
balance is the sum of scheduled, estimated, overdue, unscheduled and beyond-horizon
balances. Unused due date evidence is counted; dates for unlinked orders, invalid dates
or duplicate rows are rejected.

`evaluateCashFlowForecast({report, baselineDelayDays=7, minHistory=3})` is a retrospective
rolling-origin delay benchmark. It uses only completed clean matched orders and trains
the same-shop median with orders whose settlement was observed **strictly before** each
test order's date (same-day history is excluded). It evaluates the constant baseline
on the exact same test cases. Results include mean absolute calendar-day error,
signed mean error, win/tie counts, training counts and evaluation predictions. Insufficient
history is counted; no evaluated cases means the error metrics are null, not artificially
zero. This is conditional completion-delay evaluation, **not** a survival model, a calibrated
prediction interval, an estimate of credit loss or a test of future-sales accuracy.
Selection of completed orders introduces censoring bias; refunds/disputes and holidays
may change payment timing.

Synthetic fixture: 475,000 IDR eligible, 95,000 explicitly scheduled and 114,000
estimated within the 30-day horizon; 76,000 overdue, 95,000 unscheduled, 95,000 beyond
the horizon. A 5,000 IDR underpayment is excluded, not treated as guaranteed collection.
Five completed-order rolling evaluations yield median-heuristic MAE 0.6 days and a
constant seven-day baseline MAE 4.4 days **on this intentionally synthetic fixture only**.
Real-world accuracy has not been validated, so no model-performance superiority is claimed.

### 3. Explicit multi-currency ledger

`reconcileCurrencies({ orders, events, currencyScales, asOf, toleranceByCurrency={}, feeToleranceByCurrency={}, fx=null })`
requires an explicit uppercase three-letter `currency` on every row. The same
integer reconciliation arithmetic is reused independently per currency, without changing
the original `reconcile()` IDR-only contract. Explicit scales define decimal digits
(0–6); IDR is always scale 0 (whole rupiah), USD might be scale 2 by user-supplied
definition. Supply monetary fields in **integer minor units**: for USD $95.00, use
9500, never 95 or 95.00 assuming automatic scaling. The implementation does not
assert that a supplied currency code/scale matches an official currency registry.
Each amount and totals remain within JS safe integers.

The outer result deliberately has **no global monetary summary**. Each ledger contains
currency, scale and its own reconcile-schema report; tolerances are explicitly in
that currency's minor units. If a payment refers to an order that only exists in another
currency, it remains an orphan and appears in `currencyConflicts`. The program never
implicitly converts or merges it. Identifiers that legitimately recur across currencies
are kept separate. Use original source scopes to review conflicts.

Optional FX annotation needs a genuine explicit cutoff and a user-provided rate for
every non-base ledger. For example:

```js
const fx = {
  baseCurrency: 'IDR', baseScale: 0,
  rates: {
    USD: {
      numerator: 16000, denominator: 1, // base major units per source major unit
      date: '2026-12-31',
      source: 'Synthetic illustrative assumption; not a market quote'
    }
  }
};
```

Rates are positive rational values in base-major-units per source-major-unit.
Translation of each currency report summary field = source minor amount × numerator ×
10^baseScale / (denominator × 10^sourceScale), rounded half-away from zero.
Each translation is independent and can have rounding differences. It never changes
the original currency report and no combined translated total is returned.
A rate date later than cutoff, missing rate, zero denominator or inconsistent
scale fails closed. FX assumptions can be stale; their date/source is retained instead
of presenting them as verified live rates. It is a scenario table, not realized FX accounting,
revaluation, or payment/bank reconciliation.

Synthetic fixture (`examples/analytics/multi-currency-input.json`): one IDR ledger
received 95,000 rupiah and one USD ledger received 9,500 cents; a USD event for an
IDR-only order remains an orphan. The synthetic rate 16,000 IDR/USD translates USD
9,500 cents to 1,520,000 IDR **without aggregating it with the IDR ledger**.

### Reproduce

```js
import { readFileSync } from 'node:fs';
import { reconcile } from './src/index.js';
import { estimateProfitability, forecastCashFlow, evaluateCashFlowForecast, reconcileCurrencies } from './src/analytics.js';

const x = JSON.parse(readFileSync('examples/analytics/analytics-input.json', 'utf8'));
const report = reconcile(x);
console.log(estimateProfitability({report, items:x.items}).summary);
console.log(forecastCashFlow({report, dueDates:x.dueDates}).summary);
console.log(evaluateCashFlowForecast({report}).metrics);
const currencyInput = JSON.parse(readFileSync('examples/analytics/multi-currency-input.json', 'utf8'));
console.log(reconcileCurrencies(currencyInput).ledgers.map(l => ({currency:l.currency,scale:l.scale,summary:l.report.summary})));
```

`node --test test/analytics.test.js` verifies synthetic exact allocation, missing-cost
gates, past-only lag evaluation, conservative balance partitions, minor-unit isolation,
FX rounding, validation boundaries and original IDR-engine compatibility. These new
analytics functions are JavaScript/TypeScript only in the published 0.3 alpha; Python SDK
parity for them has not been implemented or released.

## Bahasa Indonesia

- **Profitabilitas estimasi:** data biaya per produk (satu baris per pesanan/SKU) wajib
  memiliki kuantitas, bruto produk, biaya unit, serta kuantitas barang kembali yang
  dapat dipulihkan biayanya bila pesanan mengandung refund. Bruto item harus tepat
  sama dengan bruto pesanan. Pembagian neto ekspektasi pesanan ke produk dilakukan
  secara proporsional berdasarkan bruto menggunakan pembulatan rupiah yang
  mempertahankan total. Bruto, potongan dan refund per SKU yang sebenarnya belum
  diketahui dari distribusi ini. Estimasi kontribusi = neto ekspektasi – biaya
  inventaris estimasi, bukan laba bersih akuntansi. Biaya kosong tidak dianggap nol:
  headline seluruh pesanan diblokir, hanya subset lengkap ditampilkan beserta
  cakupannya. Nilai neto diterima ditampilkan terpisah dari hak penjual.
- **Proyeksi penerimaan:** hanya saldo belum cair yang layak dan tidak memiliki
  anomali lain yang dimasukkan. Tanggal cutoff eksplisit diperlukan. Urutan sumber
  tanggal: jatuh tempo yang disediakan pengguna, median keterlambatan historis
  toko yang sama (minimal tiga order bersih selesai), atau asumsi jeda yang
  secara eksplisit diberikan. Saldo overdue dan tanpa tanggal dipisahkan,
  tidak dianggap cair besok. Saldo selisih/shortfall juga dikeluarkan dari
  pipeline konservatif. Evaluasi historis membandingkan median dengan baseline
  pada kasus yang sama, menggunakan hanya order yang telah selesai sebelum tanggal
  order uji. Contoh hasil merupakan **simulasi sintetis**, bukan validasi akurasi
  pasar nyata atau jaminan tanggal dana diterima.
- **Multi-currency:** setiap baris wajib memiliki kode mata uang, dan jumlah
  berupa bilangan bulat satuan terkecil yang ditentukan (USD 9.500 cent = $95.00;
  IDR tetap rupiah bulat). Rekonsiliasi tiap mata uang terpisah, tidak
  mencampurkan saldo. Mutasi yang tak memiliki pesanan pada mata uang yang sama
  tetap orphan dan diberi bukti konflik bila order mata uang lain ada. Konversi
  opsional memakai rasio eksplisit dari sumber pengguna, tanggal dan sumber
  asumsi; tabel terjemahan per mata uang tidak membuat total gabungan.
  Tidak mengambil kurs daring atau memberi nasihat finansial.

Data aktual dan laporan toko harus tetap di perangkat tepercaya. Jangan unggah
laporan asli ke issue publik. Fungsi ini tidak memindahkan uang, melakukan posting
ke ERP, atau menyatakan hasil sebagai audit independen.
