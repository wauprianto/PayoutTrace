# Odoo sales input / Sumber pesanan Odoo

## Offline CSV

Export the confirmed sales you want to examine. Use one row per order and keep only required columns. Use [the fixture](../examples/odoo.csv) as the header contract. Rename localized headings before import, or provide a profile with `map` entries. Set the market and shop for each row. Use the actual marketplace order number in `client_order_ref`. An Odoo sales document number or customer name will not match a different marketplace reference.

| Export column | PayoutTrace | Constraint |
| --- | --- | --- |
| client_order_ref | order_id | Unique within market and shop |
| date_order | date | YYYY-MM-DD or YYYY-MM-DD HH:MM:SS in the reporting zone |
| amount_total | gross | Whole IDR, optional .00 |
| currency_id | currency | IDR |
| market, shop | market, shop | Exact scope used by the ledger |
| admin, service, shipping, other | Same names | Optional planned fees |

```sh
node bin/payouttrace.js run --profile odoo --orders examples/odoo.csv --events examples/november.csv
```

Ensure the Odoo total matches the chosen gross basis, including treatment of taxes, shipping and discounts. If marketplace fees are missing, add planned costs from the merchant agreement. Absent fee columns default to zero and can cause review flags. The CSV profile uses the supplied date and does not convert time zones.

## Optional JSON-2 fetch

The `odoo` CLI command is the only network operation. It targets Odoo 19's JSON-2 interface over HTTPS. The HTML app never calls Odoo. Confirm external API access, installed fields and permissions on the destination first. Use an account with read-only sales access. Supply `ODOO_URL` as an HTTPS origin, `ODOO_API_KEY` via a secret manager or environment, and optionally `ODOO_DB`. Never commit these values or paste real keys in an issue.

```sh
node bin/payouttrace.js odoo --market Pasar --shop Nusa --company 3 --prefix SP- --from 2026-11-01 --until 2026-12-31 --zone Asia/Jakarta --out private/sales-01
```

The example requires a unique reference prefix for one shop, a numeric company ID and an inclusive UTC date window. Use the actual prefix in your ledger. Choose CSV for mixed shops, missing references or different field names. The connector reads only confirmed `sale.order` records via `search_read`. It pages by increasing database ID. Each page is a separate read. Reconcile against a stable export if concurrent edits are possible. UTC timestamps become dates in the requested reporting zone. Include boundary days as needed. Check the resulting orders.json, enrich planned fees and use it with the **standard** profile and your own event files. No payment, invoice, bank or journal entry is created.

The automated tests use a mock transport. Live server versions, access plans and custom fields require a separate check against your own instance.

## Petunjuk Indonesia

Untuk bekerja sepenuhnya offline, ekspor penjualan terkonfirmasi ke CSV dan sesuaikan nama kolom dengan tabel di atas. Gunakan satu baris per pesanan serta nomor pesanan marketplace yang sama persis dengan laporan mutasi. Pastikan dasar bruto dan komponen biaya mengikuti perjanjian toko. Pilih profil **Odoo** saat mengimpor CSV tersebut.

Perintah `odoo` opsional mengambil data melalui API JSON-2 di Odoo 19. Batasi ke satu perusahaan dan awalan nomor pesanan yang unik untuk satu toko. Rentang waktu menggunakan UTC. Tanggal hasil konversi mengikuti zona waktu pelaporan, secara bawaan Asia/Jakarta. Masukkan biaya acuan jika belum tersedia, lalu gunakan profil **Standar** untuk orders.json. Konektor hanya membaca penjualan dan belum diuji terhadap server Odoo langsung.

[Official JSON-2 reference](https://www.odoo.com/documentation/19.0/developer/reference/external_api.html) · [Panduan ekspor Odoo](https://www.odoo.com/documentation/19.0/id/applications/essentials/export_import_data.html)
