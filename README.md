# PayoutTrace

**Trace marketplace payouts. Explain discrepancies. Keep financial data local.**

PayoutTrace is an open-source reconciliation engine and offline financial workspace. It helps marketplace sellers, e-commerce operations teams, analysts, and ERP developers investigate differences between expected seller entitlement and received settlement, down to an individual order and statement line.

[![GitHub pre-release](https://img.shields.io/badge/alpha-0.3.0--alpha.2-blue)](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2)
[![CI](https://github.com/wauprianto/PayoutTrace/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wauprianto/PayoutTrace/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Zenodo DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25888801.svg)](https://doi.org/10.5281/zenodo.25888801)
[![Sponsor](https://img.shields.io/badge/support-GitHub%20Sponsors-ea4aaa)](https://github.com/sponsors/wauprianto)

[**Download offline Studio**](https://github.com/wauprianto/PayoutTrace/releases/download/v0.3.0-alpha.2/PayoutTrace.html) · [Bahasa Indonesia](README.id.md) · [Quick start](docs/getting-started.md) · [Docs](docs/index.md) · [Validation evidence](docs/validation-status.md) · [Support the project](docs/sponsorship.md)

![Unified PayoutTrace Studio: local synthetic order reconciliation, gross composition, review table and order-level receipt](media/traceflow-desktop-light.png)

*Actual TraceFlow Studio source build for 0.3.0-alpha.2, captured 2 January 2027. All 12,450 orders and shop labels shown are synthetic. [Dark and mobile views](docs/studio-preview.md).*

> **Release status: public alpha, not production accounting software.** Core and extended functionality have automated and synthetic verification. Current Shopee, Tokopedia and TikTok Shop seller exports, real bank statement compatibility and independent user acceptance are not yet validated. PayoutTrace flags evidence for investigation, not a finding of fraud, certified loss or accounting opinion.

**Public alpha 0.3.0-alpha.2.** GitHub, npm next, PyPI, GHCR, Docker Hub, Homebrew owner tap and Zenodo are verified; Odoo Apps reports the module published in the owner dashboard. WinGet is submitted, not listed. See [distribution evidence](docs/distribution.md) and [exact release artifacts](docs/releases/0.3.0-alpha.2.md). The [previous alpha](docs/releases/0.3.0-alpha.1.md) remains immutable; TraceFlow changes the Offline Studio UI, not accounting formulas.

## Why PayoutTrace?

A single settlement total can hide offsetting short payments, duplicated payouts, delayed refunds and fee changes. PayoutTrace separates those outcomes instead of pretending that a net difference tells the whole story.

- **Transparent calculations:** integer IDR reconciliation with scoped order and event identifiers, explicit cutoff, input maps and order-level evidence.
- **Local-first:** offline HTML, SDKs and CLI do not require a marketplace account or cloud database. Export or save a workspace only when you choose to; protect every real report and manifest.
- **Integration without lock-in:** MIT-licensed JavaScript, TypeScript declarations, Python reconciliation SDK and optional read-only ERP routes. New financial modules are JS/TS only.

## Try TraceFlow alpha

| Path | Start here | Distribution path |
| --- | --- | --- |
| Offline Studio | [HTML and SHA256SUMS.txt](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2) | Browser-ready, no installation |
| Windows | Same release, portable x64/ARM64 launchers | Hosted CI passed; unsigned, no physical-device claim |
| Node 20+ / TypeScript | `npm install payouttrace@0.3.0-alpha.2` | [npm with signed provenance](https://www.npmjs.com/package/payouttrace/v/0.3.0-alpha.2) |
| Python 3.10+ | `python -m pip install payouttrace==0.3.0a2` | [PyPI alpha](https://pypi.org/project/payouttrace/0.3.0a2/) |
| Container | `docker pull wauprianto/payouttrace:0.3.0-alpha.2` | [Docker Hub](https://hub.docker.com/r/wauprianto/payouttrace/tags) · [GHCR](https://github.com/wauprianto/PayoutTrace/pkgs/container/payouttrace); identical OCI index, AMD64/ARM64 |
| Homebrew CLI | `brew install wauprianto/payouttrace/payouttrace` | [Owner tap](https://github.com/wauprianto/homebrew-payouttrace); Apple Silicon macOS/Linux x64 tested, not Homebrew Core |
| Research archive | [Version DOI](https://doi.org/10.5281/zenodo.25888801) | Zenodo MIT source archive, not peer review |
| Odoo 19 read-only exporter | [PayoutTrace Sales Export](https://apps.odoo.com/apps/modules/19.0/payouttrace_odoo) | Free module 19.0.0.2.1, owner dashboard published; anonymous access not verified |
| WinGet | [Microsoft PR #525480](https://github.com/microsoft/winget-pkgs/pull/525480) | Preview viewer only. [CLA passed](https://github.com/microsoft/winget-pkgs/runs/164899093873). Microsoft validation pending, **not yet listed** |

Download the HTML and checksum, compare SHA-256, then open the file directly in a modern browser. Do not bypass warnings to run an unsigned executable. The demo is synthetic. To build from the [tagged source](https://github.com/wauprianto/PayoutTrace/archive/refs/tags/v0.3.0-alpha.2.zip) with Node 20+:

```sh
node scripts/build.js
```

Open `dist/PayoutTrace.html`. Use **Import data** with local files, and inspect the receipt for an individual order. Select ID/EN and light/dark without switching workspaces. [Full tutorial](docs/getting-started.md).

### Reproduce a six-order reconciliation

From the extracted tagged source folder:

```sh
node bin/payouttrace.js run --orders examples/orders.csv --events examples/november.csv --events examples/december.csv --as-of 2026-12-31 --out review-js
node bin/payouttrace.js verify --dir review-js
```

| Synthetic control | Whole IDR |
| --- | ---: |
| Gross seller entitlement | 910,000 |
| Expected net entitlement | 870,000 |
| Received net, order-matched scope | 948,000 |
| Signed variance | +78,000 |
| Outstanding, tracked separately | 120,000 |
| Unexplained absolute residual | **210,000** |

A possible double payout contributes 205,000 and a shortage contributes 5,000 to the residual. The signed variance is different because positive and negative amounts offset. Outstanding, fee variances, replayed rows and orphan events are reviewed separately. This teaching case is not seller revenue, a loss estimate or detected fraud. [Independent walkthrough](docs/getting-started.md#2-reproduce-a-six-order-investigation).

### SDK and CLI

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

Run the example from a Node project with the installed package and the tagged source's `examples/` files. For the installed CLI and Python equivalents:

```sh
npx payouttrace demo --out demo-js
npx payouttrace verify --dir demo-js
python -m payouttrace demo --out demo-python
python -m payouttrace verify --dir demo-python
```

Use new output directories. Both CLIs generate report artifacts and an SHA-256 manifest. The manifest detects changes relative to a trusted retained manifest; it does not authenticate the source or replace financial review. [Input contract](docs/guide.md) · [Python SDK](python/README.md).

## What the Studio implements

| Capability | Current scope |
| --- | --- |
| Marketplace mappings | Explicit CSV/JSON profiles; Shopee, Tokopedia and TikTok Shop examples are **illustrative, not certified exports** |
| Bank reconciliation and multi-store | Conservative reference-based bank matching; explicit store and account scope |
| Fee rules and settlement tracking | Effective-dated fee scenarios, due dates and settlement references |
| Disputes and workspace history | Local review notes and deliberate versioned snapshot export/restore |
| Excel and ERP | Bounded local XLSX exchange; read-only normalized ERP and optional Odoo 19 sales input |
| SKU contribution and cash flow | Cost-based contribution estimates and conditional receivable schedules, not audited net profit or guaranteed forecasts |
| Currency handling | Separate ledgers per currency and explicit dated FX assumptions; core reconciliation remains IDR |

The table groups **12 implemented capabilities**. The extended functions are in `payouttrace/finance`, `payouttrace/analytics`, and `payouttrace/exchange` (JavaScript/TypeScript); Python retains the whole-IDR v1 reconciliation contract. [Workspace details](docs/financial-workspace.md) · [Architecture](docs/architecture.md) · [Feature evidence](docs/validation-status.md).

## Evidence, not adoption claims

- **147 automated tests at alpha.2 release** across Node (99), Python (28), packaging (11) and local Odoo logic (9).
- **510/510 synthetic adapter assertions**, not 510 real transactions or verified marketplace formats.
- [TraceFlow main CI: 11/11 jobs passed](https://github.com/wauprianto/PayoutTrace/actions/runs/53237581834), including Chromium, Windows/macOS/Linux and Python 3.10/3.12/3.14. Browser viewport emulation is not physical-device certification.
- Previous alpha registry installs reproduced the same 12,450-order synthetic demo and six manifest checksums per CLI. TraceFlow retains the engine; Rp3,750,000 is a synthetic residual, not actual seller data.
- [TraceFlow release notes](docs/releases/0.3.0-alpha.2.md) · [Previous alpha artifact evidence](docs/releases/0.3.0-alpha.1.md).

No external pilot user or real vendor compatibility is claimed. Consult the [validation matrix](docs/validation-status.md) for what is not yet verified.

## Make the next release better

If you work with marketplace statements, ERP, finance operations, or data engineering, you can help by trying a synthetic case, reporting an ambiguity, reviewing a mapping or contributing a regression test.

[Start the 10–15 minute pilot](docs/community-feedback.md) · [Feedback issue #4](https://github.com/wauprianto/PayoutTrace/issues/4) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Security](SECURITY.md)

**Sponsorship helps maintain an inspectable, local-first reconciliation toolkit:** independent financial validation, compatibility testing, accessibility and documentation. It is voluntary support, not a purchase of access, financial certification or guaranteed support SLA. [See the funding priorities and evidence](docs/sponsorship.md) · [GitHub Sponsors](https://github.com/sponsors/wauprianto).

## Distribution notes

npm next is 0.3.0-alpha.2; pin the exact version. The latest tag remains the earlier 0.2 alpha, not a stable release. For a local-only container:

```sh
docker pull ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1:8080:8080 ghcr.io/wauprianto/payouttrace:0.3.0-alpha.2
```

Open http://127.0.0.1:8080. Do not expose the port publicly. The [Docker Hub mirror](docs/dockerhub-mirror-alpha2.md) preserves the GHCR OCI digest; hosted AMD64 runtime passed, not a physical ARM64 test. Cite [version DOI 10.5281/zenodo.25888801](https://doi.org/10.5281/zenodo.25888801) for the exact source release and the [concept DOI](https://doi.org/10.5281/zenodo.25888800) for the evolving project. [Distribution details and limitations](docs/distribution.md).

Maintained by [Prianto Sanema Wau](https://github.com/wauprianto) · [MIT License](LICENSE) · [Citation](CITATION.cff)
