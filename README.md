# PayoutTrace

[Bahasa Indonesia](README.id.md) · [10-minute tutorial](docs/getting-started.md) · [Feedback](docs/community-feedback.md) · [Input specification](docs/guide.md) · [Odoo](docs/odoo.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

**Find which orders explain a marketplace payout discrepancy.** PayoutTrace matches orders to settlement events, checks individual fees and follows refunds into later months. Run the offline HTML app, call a JavaScript library with TypeScript declarations, or process UTF-8 files from a terminal.

No marketplace password, hosted database or runtime package required. **Latest verified alpha: 0.3.0-alpha.1.** The core reconciliation engine uses whole Indonesian rupiah (IDR); the financial workspace also supports separate currency ledgers. [GitHub release](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.1) · [PyPI](https://pypi.org/project/payouttrace/0.3.0a1/) · [GHCR](https://github.com/wauprianto/PayoutTrace/pkgs/container/payouttrace). [Homebrew tap](https://github.com/wauprianto/homebrew-payouttrace) is available for the previous 0.2.0-alpha.1 (macOS ARM64 tested; this alpha's formula has not been updated). [npm](https://www.npmjs.com/package/payouttrace/v/0.3.0-alpha.1) is published and installs with `npm install payouttrace@0.3.0-alpha.1` or `npm install payouttrace@next` (the npm `latest` tag still points to the previous alpha). WinGet community listing remains pending.

## Try it locally

Download the offline `PayoutTrace.html` from the [GitHub release](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.1) and verify it against SHA256SUMS.txt. For the published 0.3 alpha source build with Node.js 20+, run these commands from the extracted [tagged source archive](https://github.com/wauprianto/PayoutTrace/archive/refs/tags/v0.3.0-alpha.1.zip).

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

The native Python SDK lives under `python/`. Install the pinned PyPI alpha in an isolated Python 3.10+ environment (no Node.js runtime needed for Python):

```sh
python -m pip install payouttrace==0.3.0a1
python -m payouttrace demo --out demo-python
python -m payouttrace verify --dir demo-python
```

JavaScript and Python share the
normalized report/API v1 contract and synthetic reference cases. See
[architecture](docs/architecture.md) and [distribution status](docs/distribution.md)
for installation paths and the distinction between prepared and published
artifacts.

For the previous 0.2 alpha Homebrew CLI, run `brew install wauprianto/payouttrace/payouttrace`.

For a local-only Docker viewer (public GHCR AMD64/ARM64 image):

```sh
docker pull ghcr.io/wauprianto/payouttrace:0.3.0-alpha.1
docker run --rm -p 127.0.0.1:8080:8080 ghcr.io/wauprianto/payouttrace:0.3.0-alpha.1
```

Open http://127.0.0.1:8080. Do not expose the port publicly. Published image manifests and CI build passed; fresh public image runtime is not independently verified. Local Odoo 19/PostgreSQL installation, three framework tests and API ACL tests, desktop JSON and mobile-viewport CSV passed on synthetic data; this is not production accounting certification.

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

### Unified Studio — 0.3.0-alpha.1

The main source includes a unified light/dark offline workspace: **bank matching, scoped multi-store reporting, effective-dated fees, settlement tracking, local disputes, XLSX, SKU contribution, cash-flow forecasting, ERP import, separate currency ledgers and snapshots**, alongside marketplace adapters. Download the verified offline HTML above or build the tagged 0.3 source. The previous alpha remains available.

The new SDK modules are JavaScript/TypeScript only: `payouttrace/finance`, `payouttrace/analytics`, `payouttrace/exchange`. Python retains the existing IDR reconciliation API v1. See [release notes](docs/releases/0.3.0-alpha.1.md), [financial workspace](docs/financial-workspace.md), [analytics](docs/analytics.md) and [Excel/ERP](docs/excel-erp.md). Actual marketplace reports and pilot acceptance remain unverified.
