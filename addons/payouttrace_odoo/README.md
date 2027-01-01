# PayoutTrace Sales Export — Odoo 19 candidate

A free local export wizard for confirmed IDR orders. It invokes the ordinary Odoo sales ORM without elevated privileges; no API credentials, external transmission, ledger posting, or sales updates. Generated files stay in the user's temporary wizard until Odoo vacuums it.

Copy the entire `payouttrace_odoo` directory to a configured Odoo 19 add-ons path. On a disposable development database with Sales installed, update the Apps list and install **PayoutTrace Sales Export**. Open Sales → Orders → Export for PayoutTrace as an authorized sales user.

Choose the active company, exact marketplace/order reference prefix, marketplace name, shop, inclusive UTC date window, reporting time zone, and JSON/CSV. Import the normalized result into PayoutTrace with the **Standard** profile. Marketplace settlements and expected commissions/fees are supplied separately.

This candidate is source-ready, not a verified live installation or Odoo Apps publication. The pure export logic and manifest are tested locally. Odoo framework tests in `tests/` need a fresh Odoo 19/PostgreSQL environment. Review the main project's Odoo integration doc and run real test-instance ACL and UI checks before use.

**Indonesia:** Modul ini mengekspor pesanan IDR yang sudah terkonfirmasi untuk satu perusahaan aktif dan satu awalan toko, tanpa mengubah data Odoo. Instal pada database uji Odoo 19 yang mengizinkan add-on Python kustom. Gunakan file keluaran dengan profil Standar di PayoutTrace; laporan mutasi dan biaya tetap terpisah. Simpan hasil ekspor secara privat. Instalasi asli belum diverifikasi.

License: MIT (see LICENSE). No telemetry, external ads, or paid component.
