# Security / Keamanan

PayoutTrace is local-first. The file-based engine, SDKs and offline HTML do not
need marketplace credentials or a hosted database. The optional Odoo JSON-2 input makes explicit HTTPS requests to the configured Odoo instance; use a least-privilege read-only account. Nevertheless, imported
marketplace exports and derived reports may contain confidential business
information. Treat all export bundles and manifests as private records.

- Never attach actual transaction exports, credentials, buyer details or
  production ERP data to public issues, screenshots or demo fixtures.
- Use declarative profiles from trusted sources; inspect code plugins before
  running them. Validate report schema and reconcile against source reports.
- Open CSV safely; review neutralized spreadsheet formulas. Do not execute
  embedded worksheet formulas from an external source.
- Only use the optional Odoo adapter with a dedicated least-privilege account.
  No automatic journal entry or sale modification is required.
- Use isolated local storage or an encrypted backup for real reports. A SHA-256
  manifest detects changes only relative to a trusted original manifest; it
  does not authenticate the exporter or make edited evidence tamper-proof.

Report suspected vulnerabilities via GitHub private vulnerability reporting if
enabled, or contact the maintainer privately without sending raw sensitive data. No response-time SLA is promised; keep exploit details out of public issues until responsibly resolved.
Include the affected version and a minimal synthetic reproducer. Do not open a
public issue describing an exploitable flaw before a fix is available.

**Indonesia:** jangan unggah data transaksi asli, informasi pembeli, token API,
atau file laporan privat. Laporkan masalah melalui kanal privat dengan contoh
sintetis. Periksa hasil terhadap sumber resmi sebelum memakai untuk pembukuan.
