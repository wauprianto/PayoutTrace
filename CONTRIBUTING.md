# Contributing / Berkontribusi

Use synthetic data only. Never attach actual order exports, names, bank details, ERP credentials, database URLs or API keys to an issue, test, screenshot or pull request. Put local experiments under the ignored private/ directory.

1. Create a focused branch. Describe the report layout, locale, date range and expected behavior.
2. For new formats, provide a small synthetic fixture and a JSON profile where possible. Document signs, required columns, rounding and the version of the input format. Avoid hard-coded marketplace rates.
3. Cover at least one correct settlement and one failure. Verify that re-importing the same event cannot increase totals.
4. Run `npm test`, `npm run build` and `npm pack --dry-run` with Node.js 20+. The runtime has no third-party dependencies.
5. For Python changes, follow the Python SDK test instructions in `python/README.md` and cross-SDK parity checks. For interface changes, test the generated file without a server. If Python Playwright and Chromium are installed, run `python test/browser.py`. Set CHROMIUM_PATH for a custom Chromium binary. Browser testing is optional for local development.

For a suspected privacy or security issue, use GitHub private vulnerability reporting if enabled. Do not post sensitive evidence publicly.

Gunakan data sintetis. Ajukan perubahan dengan contoh format, aturan tanda, versi laporan, serta hasil yang diharapkan. Sertakan pengujian pencairan yang benar, transaksi bermasalah, dan impor berulang. Jalankan pengujian serta build sebelum mengirim pull request. Simpan data pribadi di luar repositori.

## Release work / Rilis

Read [release distribution](docs/distribution.md) and [security](SECURITY.md).
Do not publish a registry release, container, DOI or vendor listing based solely
on a green build; verify installed artifacts and obtain maintainer approval.
