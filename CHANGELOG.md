# Changelog

## 0.2.0-alpha.1 — candidate (not published)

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
