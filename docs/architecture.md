# PayoutTrace — local-first architecture / Arsitektur lokal

The reconciliation boundary is a normalized **whole-rupiah IDR ledger**, not an
up-to-date integration with every marketplace. All public examples are synthetic.
No marketplace credentials are needed for the file-based workflow.

```mermaid
flowchart TD
    A["Marketplace export • versioned mappings"] --> N["CSV / JSON normalization"]
    B["ERP / Odoo • read-only export"] --> N
    C["Local CSV / JSON"] --> N
    N --> E["Reconciliation ALGORITHM / API v1<br/>Orders • settlements • fees • refunds"]
    E --> J["JavaScript / TypeScript SDK (npm candidate)"]
    E --> P["Native Python SDK (PyPI candidate)"]
    E --> W["Offline HTML app (local browser)"]
    J --> R["CLI • financial audit • reports"]
    P --> R
    W --> R
    R --> D["CSV / JSON • evidence • review"]
    W --> K["Docker / portable desktop distribution"]
    J --> L["Homebrew CLI distribution"]
    W --> M["Windows / WinGet distribution"]
    B -.-> X["Odoo Apps candidate"]
```

JS and Python are independently implemented engines for the same documented
contract; shared fixtures and cross-language comparisons guard compatibility.
The diagram expresses target distribution surfaces, not a claim of publication.

## Data flow and audit contract

1. Preserve original exported files. Normalize orders and events using a
   versioned, explicit column map. Do not infer vendor-specific fee schedules.
2. Validate all fields, scope exact IDs by marketplace and shop, retain source
   references and reject conflicting duplicates before computing.
3. Apply the selected inclusive cutoff and integer IDR arithmetic. Separate
   outstanding balances, unexplained absolute residuals, fee variances,
   refunds, replays and unmatched events.
4. Review findings against original marketplace and accounting records.
   CSV and JSON are evidence for investigation, not automatic journal entries.
5. Both CLI implementations export a SHA-256 manifest of source bytes and output artifacts
   with effective options. `payouttrace verify --dir OUTPUT_DIR` rechecks
   outputs. The manifest is a reproducibility aid, not a digital signature
   or a substitute for an immutable audit archive. Keep it and the originals
   privately. The offline UI does not persist imported data in browser storage.

## Deployment boundary

- HTML: local file, no login or data upload. Container option is for serving the
  same static interface to a local browser, not a financial-data API server.
- SDKs: local process. Nothing requires a hosted database. Odoo is optional
  and intentionally uses a narrowly scoped read-only adapter/export flow.
- Registry, DOI and marketplace submissions are separate, externally
  reviewed release steps. The project must not claim their availability
  until exact installed artifacts are verified.

## Bahasa Indonesia

Laporan marketplace, ERP/Odoo dan CSV/JSON masuk ke format ledger yang seragam,
kemudian mesin mencocokkan pesanan, pencairan, biaya, serta refund lintas periode.
Hasilnya tersedia melalui SDK JavaScript/TypeScript, SDK Python, CLI dan aplikasi
HTML offline. Setiap kanal distribusi mempunyai gerbang rilis dan pengujian
sendiri. Gunakan data sintetis untuk demo publik, dan simpan laporan asli serta
manifest secara privat. Hasil rekonsiliasi adalah daftar bukti untuk pemeriksaan
manusia, bukan keputusan akuntansi atau posting jurnal otomatis.
