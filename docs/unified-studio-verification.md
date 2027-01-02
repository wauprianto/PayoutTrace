# Unified PayoutTrace Studio — historical candidate verification
Date of testing: 1 January 2027, WIB (before release). This record describes the candidate testing stage; the same reviewed layout is included in the subsequent [published alpha](releases/0.3.0-alpha.1.md).

## Design and behavior
The light and dark visual references are merged into one studio. Both palettes share exactly the same sidebar navigation, three financial KPIs, proportional gross composition diagram, review table and selected transaction receipt. Summary and reconciliation navigation anchor the same studio instead of rendering two different dashboards. A theme change updates only the theme attribute, color scheme and toggle icon; filters, scope, receipt, DOM nodes and scroll location remain in place. On smaller screens the receipt stacks below the transaction ledger and an accessible shortcut jumps directly to it.

The fund diagram represents the partition of gross into expected net, planned fees and refunds. Actual cash received is compared separately; absolute residual is not a flow component, not a direct loss estimate, and not the signed net variance. Amounts and branches come from the actual reconciliation engine, not the sample visual references. The diagram falls back to numeric evidence when a proportional representation is unsuitable. Existing scope, history, dispute and all financial tools are retained.

## Local verification
- Chromium 158.0.8127.0 full existing offline browser regression and new same-studio desktop DOM/geometry identity test passed at six widths (320/375/390/768/1024/1440 px), with emulated touch dismissals at 320/390 px. Existing import/export, scope, dispute, snapshot, XSS, keyboard/focus and privacy checks passed; no external HTTP(S) or JavaScript errors.
- Final exact UI geometry check passed separately at all six widths after minor cosmetic adjustments: identical DOM nodes, content and bounding geometry on light/dark toggle, no horizontal page overflow; mobile receipt shortcut focus passed. No external HTTP(S) or JavaScript errors.
- Integrated financial browser regression passed through the actual built standalone HTML: bank, settlement, effective-dated fees, product contribution, cash-flow forecast, currencies, ERP conversion, XLSX import/export at four viewport widths. No external network or runtime errors.
- Screenshots inspected visually: light and dark 1440 × 1000 show the entire shared studio structure, adjacent table and receipt; mobile 390 × 844 shows same stacked structure. 
- Only synthetic test records used. No browser persistence, customer data, personal information or credentials included.
- Firefox/WebKit, physical devices, Microsoft Excel desktop and real current marketplace/bank exports not verified in this environment. See the preceding candidate evidence for SDK, numerical, packaging and validation coverage; no new Python parity or accounting certification implied.

## Reproduction
`node scripts/build.js`, then `python test/browser.py`, `python test/studio-geometry.py`, and `python test/financial-browser.py`. Playwright Chromium must be installed; optionally specify CHROMIUM_PATH. Open `dist/PayoutTrace.html` directly, offline.

- Local Node test rerun: 99 passed, 0 failed.
