# PayoutTrace Financial Workspace — historical candidate verification
Date of testing: 1 January 2027, WIB (before release). This is a historical test record, not current publication status. The reviewed workspace was subsequently released as [0.3.0-alpha.1](releases/0.3.0-alpha.1.md).

- Node 99/99 tests, including 20 finance, 16 analytics, 7 Excel/ERP additions to the prior 56 tests.
- Python original SDK 28/28; packaging 11/11; Odoo local 9/9. New finance/analytics/exchange SDK modules are JavaScript/TypeScript only; no new Python parity claimed.
- Existing marketplace synthetic validation harness: 510/510; actual export gate false.
- TypeScript strict smoke succeeded for old API and all three new SDK subpaths.
- Chromium 158: existing workflow regression, both themes, store scope, dispute, snapshot restore, invalid restore preservation at 320/375/390/768/1024/1440; touch simulation at 320 and 390. Zero HTTP(S) requests and JS errors.
- Extended browser acceptance: bank, settlement, fees, profit, cash flow, multiple currencies, ERP conversion and XLSX import/export; 320/390/768/1440. Zero network and runtime errors. Final visual polish and widened modal subsequently inspected in actual offline build.
- No physical device, current marketplace/bank export, accounting certification, Microsoft Excel desktop or independent actual sales forecast validation.
- The earlier alpha tag remains unchanged; beta still awaits consented redacted real data and pilot feedback.
- Original transaction source records preserved. No cloud database, credentials or personal data included.
