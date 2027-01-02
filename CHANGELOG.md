# Changelog

## 0.3.0-alpha.2 — TraceFlow UI alpha (2027-01-02 WIB)

- Guided single-Studio workflow: import, mapping, review and report controls, exact scope-aware review counts, responsive ledger and transaction evidence.
- Navy/ice-blue light and dark palettes, desktop/mobile navigation, bounded CSS 3D perspective, viewport-triggered fund-flow reveal, and reduced-motion support.
- No changes to whole-IDR reconciliation calculations, JS/TS or Python APIs, or data storage contract. Version alignment only for SDKs.
- Local automated and hosted CI verification; no real marketplace, beta, or physical-device certification claim. See [TraceFlow release notes](docs/releases/0.3.0-alpha.2.md).

## 0.3.0-alpha.1 — published alpha (2027-01-02 WIB)

- Unified offline Studio with the same workspace in light and dark themes, responsive reconciliation table and receipt inspector.
- Twelve essential and advanced capabilities: marketplace mappings, bank reconciliation, store scope, dated fee rules, settlement tracking, dispute notes, XLSX, SKU contribution, cash-flow forecasting, read-only ERP mapping, currency ledgers/FX views and workspace snapshots.
- JavaScript/TypeScript adds finance, analytics and exchange subpaths; the Python SDK retains the existing IDR reconciliation API v1 (version alignment only).
- Synthetic test evidence and privacy checks; no actual marketplace compatibility, bank connectivity, accounting certification or beta readiness claim.
- GitHub, npm next, PyPI and versioned GHCR published and verified. The previous 0.2 alpha remains available. See [release verification](docs/releases/0.3.0-alpha.1.md).

## 0.2.0-alpha.1 — published alpha (2027-01-01)

- Expanded engine input validation and reconciliation edge-case coverage.
- Versioned synthetic marketplace mapping examples; not validated against actual
  vendor exports.
- Native Python SDK candidate, cross-SDK parity verification and CLI.
- Reproducible CLI audit output manifest with SHA-256 input/output digests and a
  local verification command.
- Reconciliation Command Center with interactive report-backed funds stages, improved offline app import, audit reporting, responsive layout and accessibility.
- Read-only Odoo integration and distribution candidates.
- Release infrastructure for npm/PyPI, containers, desktop/install packages and
  archival metadata; external releases require separate approval and
  registry/installer verification.

## 0.1.0 — source milestone, 2027-01-01

- Initial open-source marketplace reconciliation engine, JS/TS SDK, Node CLI,
  offline HTML app, synthetic reports and optional Odoo read-only adapter.
- GitHub CI: 24 tests each on four Node/OS combinations (Node 20/22/24 Linux,
  Node 24 Windows); offline artifact and package dry-run built.
