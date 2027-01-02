# Financial workspace / Ruang kerja finansial
Published in [0.3.0-alpha.1](releases/0.3.0-alpha.1.md). The original whole-IDR engine contract and previous alpha tag remain unchanged. Extended modules run on local files and memory via JavaScript/TypeScript only.
The project will not upload transaction, bank or customer data, nor automatically save
a workspace on disk. Explicit exports may contain sensitive identifiers; store privately.

## Feature overview / Ringkasan
| Tool | Workflow | Boundary |
| --- | --- | --- |
| Marketplace adapter validation | Review documented mappings, import local reports with explicit per-file profiles, use the synthetic validation harness | Real Shopee, TikTok Shop and Tokopedia exports still need consented independently reviewed fixtures |
| Bank reconciliation | Import explicit store/account-scoped payout and bank references, review unmatched and ambiguous candidates | Not a live bank connection; ambiguous matches are never automatically confirmed |
| Multi-store | Select a marketplace/store scope; summaries and analysis use that scope | IDs are only unique inside their scope |
| Fee configuration | Define dated tariffs and review a separate fee scenario | No guessed marketplace tariff; original input remains unchanged |
| Settlement tracking | Supply schedule IDs and transfer references, select reporting date | Missing schedules stay unknown; no inferred bank transfers |
| Disputes | Record local investigation status and notes, export deliberately | No automatic submission or financial adjustment |
| Excel | Import/export supported local workbook formats, with explicit validation | No macro or formula execution |
| Profitability | Supply SKU quantities, gross amounts and unit costs | Contribution estimate, not audited profit; incomplete costs remain unknown |
| Cash-flow forecast | Start from eligible outstanding balances; explicitly set as-of date and assumptions | Forecast is conditional, not guaranteed; no external production validation |
| ERP | Convert confirmed local ERP records to canonical order CSV | Read-only; no automatic write-back or customer data transmission |
| Multi-currency | Separate ledgers by currency and scale; optional explicit FX view | No cross-currency nominal summation |
| History | Save and restore local versioned workspace snapshots explicitly | No silent persistence or synchronization |

## Alur penggunaan
Pilih mode terang atau gelap. Mulai pada ringkasan, pilih cakupan toko dan
tanggal laporan, kemudian impor pesanan serta mutasi. Tinjau baris yang
berselisih, bukti biaya, dan status tindak lanjut. Gunakan pusat alat finansial
untuk pemeriksaan tambahan yang memerlukan berkas tersendiri. Setiap hasil bisa
diekspor secara eksplisit; perhitungan skenario tidak menimpa data utama.
Gunakan data sintetis terlebih dahulu. Jangan mengunggah laporan asli ke issue
publik.

## Release validation
All 12 capabilities are implemented in the alpha release and have synthetic regression coverage. Independent user acceptance and actual marketplace and bank compatibility are still pending. See [validation status](validation-status.md). These checks do not establish accounting compliance.
