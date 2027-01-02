# Odoo sales input / Sumber pesanan Odoo

PayoutTrace reconciles exported sales and marketplace settlement files locally. It never posts Odoo entries and is not an accounting system. It does not estimate a marketplace fee from an Odoo order total. Validate the gross and fee basis with your accounting team.

## Choose an input method

| Route | Requirements | Network |
| --- | --- | --- |
| Manual CSV | Odoo export access and a normalized CSV | No PayoutTrace network operation |
| Odoo Sales Export add-on | Custom Python add-ons enabled, Odoo 19 alpha add-on ZIP | No external network operation by the add-on |
| JSON-2 API adapter | Odoo 19 external API enabled, dedicated least-privilege Odoo account + key | HTTPS to the explicitly configured Odoo instance |

### 1. Manual offline CSV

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

Ensure the Odoo total matches the chosen gross basis, including taxes, shipping and discounts. If marketplace fees are missing, add planned costs from the merchant agreement. Absent fee columns default to zero and can cause review flags. The CSV profile uses the supplied date and does not convert time zones.

### 2. Odoo 19 Sales Export add-on (alpha)

The installable module source is in [addons/payouttrace_odoo](../addons/payouttrace_odoo). It is a local export integration, not a hosted marketplace connection. It requires the ability to install **custom Python add-ons** (for example a self-hosted Odoo 19 development instance); Odoo Online deployments that disallow custom Python modules are not supported. The unchanged add-on implementation was tested on a disposable local Odoo Community 19.0-20270101 / PostgreSQL 17.12 instance with synthetic records; no external seller instance was accessed.

The module's `__manifest__.py` targets Odoo 19 and depends on `sale_management`. Keep the module directory name `payouttrace_odoo` inside a configured addons path. Use a **fresh disposable database**, enable Developer Mode, update the Apps list and install **PayoutTrace Sales Export**. Equivalently, a developer with Odoo 19 and PostgreSQL installed can run the following against a new database that is safe to discard:

```sh
./odoo-bin --addons-path=/path/to/odoo/addons,/path/to/PayoutTrace/addons \
  -d payouttrace_disposable -i payouttrace_odoo --test-enable \
  --test-tags /payouttrace_odoo --stop-after-init --without-demo=all
```

On successful installation, sign in as an authorized Sales user and open **Sales → Orders → Export for PayoutTrace**:

1. Switch Odoo to the intended active company first; the wizard displays it and refuses a forged company ID.
2. Enter marketplace, shop and a literal marketplace reference prefix unique to that shop (not an Odoo internal document number). There is no wildcard, company-wide or multi-shop export.
3. Select the inclusive **UTC** start and end dates and reporting IANA time zone. The default reporting zone is Asia/Jakarta. The server needs time-zone data for `zoneinfo` (usually provided by the OS; install time-zone data in the Odoo environment if missing).
4. Select JSON or CSV, generate, and download the file. JSON preserves identifiers and numeric gross exactly. If a text cell would look like a spreadsheet formula, CSV is blocked; use JSON instead.
5. Import the generated file using PayoutTrace's **Standard** profile. The file has `market, shop, order_id, date, gross, currency, source` fields. Add planned fees and the matching marketplace settlement/event files separately. The module does not derive actual payouts, refunds, or commissions from sales alone.

**Access and privacy:** the export is scoped by active company, confirmed sales state, date window, and prefix. The querying user retains their existing Sales ACLs and record rules; the wizard grants no extra sales rights and never uses elevated privileges. A global ownership rule protects wizard records from other regular users. No customer addresses, partner names, line descriptions, or contact details are requested or written. The generated file is held temporarily in a user-owned Odoo wizard record (not an attachment); normal Odoo transient vacuum later removes it. This is not a promise of immediate erasure from the instance's database backups. No external host receives it. Keep downloaded files on controlled storage. Nor does the wizard modify sales, invoices, payments, journals, bank statements or inventory.

For safety, at most 10,000 orders per generated export, no duplicate marketplace reference, no non-IDR/fractional/overflow amounts, and no malformed or out-of-scope rows. Narrow the selected UTC period if the limit triggers. Reports may use a different local calendar day than the queried UTC boundary.

**Validation status**: native pure-Python exporter and metadata/XML tests run without Odoo:

```sh
python -m unittest discover -s addons/payouttrace_odoo/tests_local -v
```

Odoo framework TransactionCase tests in `addons/payouttrace_odoo/tests/` require an actual Odoo 19/PostgreSQL instance. On 1 January 2027, all three passed (0 failures, 0 errors) against release commit `ee68f0bbe32c75075660ef54a1c0764cf11617e5`. The local test checked non-Sales access denial, active-company authorization, restricted salesperson visibility and wizard ownership. Actual ORM and browser export of three authorized synthetic IDR orders (Rp205,000) matched the expected JSON and CSV exactly. The desktop Chromium JSON flow and desktop Chromium mobile-viewport CSV flow passed. This is not physical mobile device verification, Odoo 18 support, production upgrade evidence or proof of compatibility with real seller statements. Validate installation, upgrade, uninstall, ACLs and a known settlement separately before real use.

#### Odoo Apps distribution checklist

- [x] Odoo-19 versioned manifest, declared modules, copyable technical module folder, MIT license (manifest category `Other OSI approved licence`).
- [x] English HTML description, original icon and **illustrative workflow cover** (not an Odoo screenshot). No external ads, telemetry, executable downloads, or lock-in.
- [x] Local synthetic input/metadata tests and read-only security design.
- [x] Actual local clean Odoo 19 install, three framework tests, browser verification and record-rule regression with synthetic data.
- [x] Reviewed module metadata and source-only structure; original illustrative cover and icon, no real seller data. GitHub alpha.2 ZIP is module 19.0.0.2.0; store branch contains metadata/docs update 19.0.0.2.1. [Hosted Odoo 19 lifecycle CI](https://github.com/wauprianto/PayoutTrace/actions/runs/53243311070) passed clean install, upgrade and uninstall with synthetic data.
- [x] Reviewed listing structure for [Odoo Apps Vendor Guidelines](https://apps.odoo.com/apps/vendor-guidelines) and [Odoo Apps FAQ](https://apps.odoo.com/apps/faq); dedicated public [19.0 branch](https://github.com/wauprianto/PayoutTrace/tree/19.0), reviewed module content, no price key.
- [x] Owner registered and scanned the dedicated [19.0 branch](https://github.com/wauprianto/PayoutTrace/tree/19.0). On 2 January 2027 the maintainer dashboard displayed “This module is currently published” and “Download for v 19.0” for [PayoutTrace Sales Export](https://apps.odoo.com/apps/modules/19.0/payouttrace_odoo). Free listing; no paid hosting or seller production installation.
- [ ] Independent anonymous catalog/download verification (HTTP 403 during check), and any further vendor review or real installation. Published is not independent validation. The immutable GitHub alpha.2 ZIP remains available.

### 3. Optional JSON-2 fetch

The `odoo` CLI command is the only network operation in the JS CLI. It targets Odoo 19's JSON-2 interface over HTTPS. The HTML app never calls Odoo. Confirm external API access, installed fields and permissions on the destination first. Odoo's hosted external API requires a suitable commercial plan (see official docs); do not upgrade merely to run PayoutTrace. Choose manual CSV or a supported add-on installation when appropriate.

Use a dedicated least-privilege user with read-only sales access. Supply `ODOO_URL` as a trusted HTTPS origin, `ODOO_API_KEY` via a secret manager or environment, and optionally `ODOO_DB`. Never commit these values or paste real keys in an issue. The connector should not be served as an unrestricted server proxy or imported into an untrusted browser.

```sh
node bin/payouttrace.js odoo --market Pasar --shop Nusa --company 3 --prefix SP- --from 2026-11-01 --until 2026-12-31 --zone Asia/Jakarta --out private/sales-01
```

The example requires a unique reference prefix for one shop, a numeric company ID and an inclusive UTC date window. Choose CSV for mixed shops, missing references or different field names. Each request is a `sale.order/search_read` call, with explicit company context and domain filters. The connector requests only seven fields and independently verifies returned company ID, confirmed state, prefix, dates, cursor and IDR. It rejects duplicate reference IDs, malformed timestamps, non-whole currency, over-limit pages, and redirects. It does not return partial orders when an integrity, limit or transport error occurs. For programmatic use, `pageSize` defaults to 200 (1–1,000), `maxPages` to 1,000 (1–10,000), and `maxRecords` to 100,000 (1–1,000,000). Narrow the period as necessary.

Each page is a separate read, not a single database snapshot. Reconcile against a stable export if concurrent changes are possible. UTC timestamps become dates in the requested reporting zone. Include boundary days as needed. Check the resulting orders.json, enrich planned fees and use it with the **Standard** profile and your own event files. No payment, invoice, bank or journal entry is created.

Mock transport tests remain in the suite. Additional real local HTTPS JSON-2 validation against Odoo 19 passed: two paginated requests returned the three authorized synthetic orders (Rp205,000); invalid API key returned 401 and unauthorized company returned 403. This is not a connection to a hosted seller instance. Other live server versions, access plans, custom fields and record rules still require separate validation.

## Petunjuk Indonesia

PayoutTrace tidak mengubah transaksi, pembayaran, buku besar atau stok di Odoo. Pilih salah satu cara:

1. **Ekspor CSV manual:** gunakan kontrak kolom pada tabel. Pilih profil **Odoo** di PayoutTrace.
2. **Add-on Odoo 19 (alpha):** instal pada database uji yang mengizinkan modul Python kustom. Buka Sales → Orders → Export for PayoutTrace. Gunakan perusahaan aktif, marketplace, toko, awalan nomor pesanan yang unik, periode UTC, zona pelaporan dan format JSON/CSV. Setelah unduh pilih profil **Standar**. Hak akses dan aturan record Odoo yang sudah berlaku tidak diperluas. Tidak ada data kontak pelanggan yang diambil. Data file berada sementara pada wizard pribadi. Data pencairan, refund, serta biaya tetap harus disediakan terpisah. Instalasi lokal Odoo 19/PostgreSQL asli pada database terisolasi dengan data sintetis lulus, termasuk tiga tes framework, aturan akses, ekspor JSON desktop dan CSV pada viewport mobile. Belum diuji pada perangkat mobile fisik, instalasi produksi penjual, atau versi Odoo lain; [Odoo Apps](https://apps.odoo.com/apps/modules/19.0/payouttrace_odoo) berstatus published pada dashboard pemilik untuk modul 19.0.0.2.1 dari branch 19.0; akses anonim belum terverifikasi.
3. **JSON-2 API:** opsional untuk Odoo 19 menggunakan akun berizin baca minimal dan kunci API yang tidak disebarkan. Konektor hanya membaca perusahaan dan awalan toko yang dipilih, memvalidasi ruang lingkup data, membatasi jumlah halaman/baris serta menolak duplikasi. Gunakan profil **Standar** untuk orders.json. Pilih ekspor offline bila API tidak tersedia; tidak perlu membeli paket hanya untuk PayoutTrace.

Validasi JSON-2 lokal menggunakan HTTPS juga lulus: dua halaman memuat tiga pesanan sintetis yang diizinkan (Rp205.000), kunci salah ditolak 401, perusahaan tak berizin ditolak 403. Ini bukan sertifikasi konfigurasi penjual atau format marketplace.

Untuk semua metode, gunakan nomor marketplace yang benar-benar cocok dengan mutasi; review dasar bruto, pajak, ongkir, diskon dan komponen biaya sesuai perjanjian toko. Gunakan data sintetis dahulu dan simpan data penjualan asli di lokasi privat. Jangan mengunggah laporan pelanggan atau kredensial ke issue publik.

**Referensi resmi:** [JSON-2 API](https://www.odoo.com/documentation/19.0/developer/reference/external_api.html) · [ORM access and TransientModel](https://www.odoo.com/documentation/19.0/developer/reference/orm.html) · [Security and record rules](https://www.odoo.com/documentation/19.0/developer/reference/backend/security.html) · [Multi-company guidelines](https://www.odoo.com/documentation/19.0/developer/howtos/company.html) · [Testing Odoo](https://www.odoo.com/documentation/19.0/developer/reference/backend/testing.html).
