PayoutTrace Sales Export
========================

This free MIT-licensed alpha add-on provides read-only, local sales exports for
marketplace reconciliation. It does not reconcile payouts or edit Odoo records.

Installation
------------

Copy the complete ``payouttrace_odoo`` directory into an Odoo 19 add-ons path.
Use a disposable database with Sales installed. Update the Apps list and install
PayoutTrace Sales Export. Custom Python add-ons and IANA time-zone data must be
available.

Workflow
--------

#. Sign in as an authorized Sales user and select the intended active company.
#. Open Sales, Orders, Export for PayoutTrace.
#. Enter the marketplace and shop, a literal marketplace reference prefix,
   inclusive UTC dates and the reporting time zone.
#. Choose JSON (recommended) or CSV, generate and download.
#. Process the downloaded file with the matching marketplace settlement
   events and fee assumptions separately.

Output fields are ``market, shop, order_id, date, gross, currency, source``.
Gross is whole IDR. There are no more than 10,000 records in an export;
duplicate marketplace references, unsupported amounts and currency are rejected.

Privacy and status
------------------

The exporter reads only sales visible under existing Odoo permissions;
it does not elevate those permissions or transmit information to another host.
The generated file is temporarily stored in a user-owned wizard record.
Keep downloaded files private. Ordinary Odoo transient cleanup is not a
guarantee of deletion from backups.

The unchanged exporter has passed isolated Odoo Community 19 and PostgreSQL
synthetic tests, including three framework cases and browser export checks.
Other Odoo versions, physical mobile devices, production upgrades, hosted
seller instances and real marketplace settlements remain unverified.
