# PayoutTrace Sales Export — Odoo 19 alpha add-on

A free local export wizard for confirmed IDR orders. It invokes the ordinary Odoo sales ORM without elevated privileges; no API credentials, external transmission, ledger posting, or sales updates. Generated files stay in the user's temporary wizard until Odoo vacuums it.

Copy the entire `payouttrace_odoo` directory to a configured Odoo 19 add-ons path. On a disposable development database with Sales installed, update the Apps list and install **PayoutTrace Sales Export**. Open Sales → Orders → Export for PayoutTrace as an authorized sales user.

Choose the active company, exact marketplace/order reference prefix, marketplace name, shop, inclusive UTC date window, reporting time zone, and JSON/CSV. Import the normalized result into PayoutTrace with the **Standard** profile. Marketplace settlements and expected commissions/fees are supplied separately.

The add-on ZIP is included in the [published GitHub alpha release](https://github.com/wauprianto/PayoutTrace/releases/tag/v0.3.0-alpha.2). On 1 January 2027 an isolated local Odoo Community 19/PostgreSQL installation with synthetic data passed three framework tests, record-rule checks, JSON/CSV browser export and JSON-2 access tests. Nine local logic tests pass. It has not been validated on a seller production instance or published to Odoo Apps. Run installation, ACL and regression tests in a disposable database before use. [Detailed Odoo evidence](https://github.com/wauprianto/PayoutTrace/blob/main/docs/odoo.md).

**Indonesia:** Modul ini mengekspor pesanan IDR yang sudah terkonfirmasi untuk satu perusahaan aktif dan satu awalan toko, tanpa mengubah data Odoo. Instal pada database uji Odoo 19 yang mengizinkan add-on Python kustom. Gunakan file keluaran dengan profil Standar di PayoutTrace; laporan mutasi dan biaya tetap terpisah. Simpan hasil ekspor secara privat. Instalasi Odoo 19 lokal terisolasi lulus dengan data sintetis; instalasi produksi seller dan Odoo Apps belum terverifikasi.

This proposed Odoo Apps package is module version 19.0.0.2.1 (metadata/docs only); the published alpha.2 ZIP contains the previous module version 19.0.0.2.0. The exporter logic and access rules are unchanged.

License: MIT (see LICENSE). No telemetry, external ads, or paid component.
