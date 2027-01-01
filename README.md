# PayoutTrace

[Bahasa Indonesia](README.id.md) · [Input specification](docs/guide.md) · [Odoo](docs/odoo.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

**Find which orders explain a marketplace payout discrepancy.** PayoutTrace matches orders to settlement events, checks individual fees and follows refunds into later months. Run the offline HTML app, call a JavaScript library with TypeScript declarations, or process UTF-8 files from a terminal.

No marketplace password, hosted database or runtime package required. This source checkout is the 0.2.0-alpha.1 candidate, using whole Indonesian rupiah (IDR). It is not a published registry release.

## Try it locally

With Node.js 20+ installed, run these commands from a clone or an extracted [source archive](https://github.com/wauprianto/PayoutTrace/archive/refs/heads/main.zip).

```sh
node scripts/build.js
node bin/payouttrace.js demo --out demo-output
```

Open **dist/PayoutTrace.html** directly in a modern browser. The built file can be copied to another device and runs without Node.js. It starts with synthetic records, defaults to Indonesian and switches to English via **ID**. The Reconciliation Command Center traces the gross order value, expected net entitlement, actual payout, and unexplained absolute residual using the active report. Select a stage to inspect its underlying explanation; open a row to inspect payout IDs, fee components and source records. Net variance and absolute residual are distinct measures.

Choose **Import data** to replace the demo. Select [orders.csv](examples/orders.csv) and both [november.csv](examples/november.csv) and [december.csv](examples/december.csv) as the event files. Switch to **Refund** for the November order with a December refund. **Data audit** shows one replayed event and one event without an order.

The browser keeps inputs in memory until you reload or close it. Keep your original exports. CSV downloads follow the current filters. Full JSON includes all orders and events in scope. Do not post real exports to public issues.

## What the large demo measures

| Check | Synthetic result |
| --- | ---: |
| Unique orders | 12,450 |
| Unpaid orders | 127 |
| Orders with a fee outside tolerance | 43 |
| Possible double payouts | 12 |
| Unexplained absolute difference | Rp3,750,000 |

Twelve overpayments and thirteen short payments each contribute Rp150,000. The total measures the absolute size of differences needing review. It excludes outstanding balances, differences explained by fees and events without a matching order. A separate signed net variance is available in the audit. The demo also includes 100 refunded orders, 64 across months. Marketplace labels are illustrative. The bundled templates are normalized examples, with no claim of compatibility with a specific vendor's current export.

## Use it in an application

```js
import { readFileSync } from 'node:fs';
import { readReport, reconcile } from './src/index.js';

const load = (file, role) => readReport(readFileSync(file, 'utf8'), role, 'standard', file);
const report = reconcile({
  orders: load('examples/orders.csv', 'orders'),
  events: ['examples/november.csv', 'examples/december.csv'].flatMap(f => load(f, 'events')),
  asOf: '2026-12-31', tolerance: 0, feeTolerance: 0
});
console.log(report.summary);
console.table(report.rows.filter(r => r.flags.length).map(r => ({
  order: r.order_id, flags: r.flags.join(', '), residual: r.residual
})));
```

Run `npm pack` to create a local package. Install that tarball in your own project and import from `payouttrace`. See [plugins and data formats](docs/guide.md) for declarative mappings and trusted code adapters. The optional [Odoo integration](docs/odoo.md) reads confirmed sales via JSON-2 and includes a candidate Odoo 19 export add-on. It never posts journal entries.

## Automate a review

```sh
node bin/payouttrace.js run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out review-01
```

The output directory must be new. It contains results.csv, orphans.csv, report.json, summary.json and manifest.json. Add `--fail-on-findings` for exit code 2 on flagged orders, unmatched events or replayed rows. Invalid input exits with 1. A clean run exits with 0. Use `npm test` to run the dependency-free tests.

## Cross-platform SDK and audit

The native Python SDK lives under `python/`. Try the source candidate locally
with Python 3.10+ (no Node.js runtime needed for Python):

```sh
python -m pip install ./python
python -m payouttrace demo --out demo-python
python -m payouttrace verify --dir demo-python
```

JavaScript and Python share the
normalized report/API v1 contract and synthetic reference cases. See
[architecture](docs/architecture.md) and [distribution status](docs/distribution.md)
for installation paths and the distinction between prepared and published
artifacts.

Both CLIs write a private `manifest.json` containing the input byte hashes,
configuration and output checksums. Run:

```sh
node bin/payouttrace.js verify --dir review-01
```

This detects changes against the retained manifest; it is not a digital
signature or independent proof of accounting correctness. Keep originals
and manifest separately in protected storage.

## Support the project

ERP teams, accounting vendors, sellers and omnichannel platforms can contribute anonymized format specifications, synthetic fixtures or [sponsor maintenance](https://github.com/sponsors/wauprianto). High-value work includes versioned report mappings and documented refund cases. See [contribution guidelines](CONTRIBUTING.md). Licensed under [MIT](LICENSE).
