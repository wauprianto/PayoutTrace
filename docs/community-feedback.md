# Community feedback / Umpan balik komunitas

Try the [10-minute tutorial](getting-started.md) using synthetic data first. Then open a [GitHub issue](https://github.com/wauprianto/PayoutTrace/issues/new/choose) only if you can safely publish the information. Existing reconciliation and report-format issue templates are preferred.

Coba [tutorial 10 menit](getting-started.md) dengan data sintetis terlebih dahulu. Buka [issue GitHub](https://github.com/wauprianto/PayoutTrace/issues/new/choose) hanya bila kontennya aman dipublikasikan. Gunakan template rekonsiliasi atau format laporan yang sudah tersedia.

## Pilot feedback / Evaluasi pilot

Voluntary, 10–15 minutes / Sukarela, 10–15 menit:

- Version/release, OS and browser or SDK version / Versi, OS dan browser atau SDK.
- Download and checksum verification: success, assisted, failed, skipped / Unduh dan verifikasi checksum.
- Open HTML and locate the residual evidence / Buka HTML dan cari bukti selisih.
- Reproduce six-order case: expected 6 orders and Rp210,000 unexplained / Reproduksi enam pesanan, selisih Rp210.000.
- Ease of import (1–5), confidence understanding variance (1–5) / Kemudahan impor serta keyakinan memahami selisih.
- Most confusing step and desired improvement / Langkah paling membingungkan dan saran.
- Optional: would local SDK/CLI integration be useful? / Opsional: apakah integrasi SDK/CLI bermanfaat?

Do not request real spreadsheets, account email, shop names, order numbers, credentials, bank details or customer records. Replace IDs, dates, amounts and labels consistently with fabricated data that reproduces the behavior. Strip filenames and screenshots of confidential information. Do not use public issues for suspected security vulnerabilities; consult [SECURITY.md](../SECURITY.md).

Jangan meminta spreadsheet asli, email akun, nama toko, nomor pesanan, kredensial, detail bank, atau data pelanggan. Buat ulang kasus dengan identitas, tanggal, nilai dan label buatan yang mempertahankan perilaku bug. Hapus informasi rahasia dari nama file dan screenshot. Untuk kerentanan keamanan, gunakan prosedur pada [SECURITY.md](../SECURITY.md), bukan issue publik.

## Pilot acceptance target / Target penerimaan pilot

Target 5–10 volunteers (minimum five participants), at least 80% independent completion of core tasks, median ease at least 4/5, and no unresolved critical/high correctness or privacy defects. These are proposed gates, not measured results. Public feedback issue: [#4](https://github.com/wauprianto/PayoutTrace/issues/4). Current vendor compatibility needs separate authorized, anonymized validation under the [marketplace protocol](marketplace-validation.md).

Target 5–10 relawan (minimal lima), keberhasilan mandiri ≥80%, median kemudahan ≥4/5, tanpa temuan kritis/tinggi yang belum selesai. Belum ada klaim hasil pilot.

## Maintainer checklist / Checklist maintainer

Record only aggregate pilot results: number attempted, successful without help, assisted, failed and skipped per task. Review each compatibility claim separately; do not count a fabricated fixture as real-world validation. Treat incorrect monetary totals, cross-shop leakage, ID collisions and data loss as release blockers. Track reproducer, expected versus actual, fix and regression test before closing. Do not imply a response SLA, verified seller adoption, or a sponsorship commitment.

Catat hasil agregat: dicoba, berhasil mandiri, dibantu, gagal dan dilewati. Fixture buatan bukan validasi dunia nyata. Selisih angka salah, pencampuran toko, tabrakan ID dan kehilangan data merupakan penghambat rilis. Tutup temuan setelah reproduksi, perbaikan dan tes regresi. Jangan menjanjikan SLA atau pengguna/sponsor yang belum ada.
