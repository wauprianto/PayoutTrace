import base64

from odoo import _, fields, models
from odoo.exceptions import AccessError, UserError

from .export_data import MAX_ROWS, SALE_FIELDS, normalize_sales, sale_domain, serialize_sales, validate_scope

class PayoutTraceExport(models.TransientModel):
    _name = "payouttrace.sales.export"
    _description = "PayoutTrace confirmed sales export"
    _transient_max_hours = 1.0

    company_id = fields.Many2one("res.company", required=True, readonly=True,
        default=lambda self: self.env.company, string="Active company")
    market = fields.Char(required=True, string="Marketplace")
    shop = fields.Char(required=True, string="Shop")
    prefix = fields.Char(required=True, string="Marketplace reference prefix",
        help="Exact prefix unique to this shop in the selected company. No wildcard characters.")
    date_from = fields.Date(required=True, string="From (UTC)")
    date_until = fields.Date(required=True, string="Through (UTC)")
    reporting_zone = fields.Char(required=True, default="Asia/Jakarta", string="Reporting time zone")
    export_format = fields.Selection([("json", "JSON (recommended)"), ("csv", "CSV")],
        required=True, default="json", string="File format")
    export_file = fields.Binary(attachment=False, readonly=True, string="Download")
    export_filename = fields.Char(readonly=True)
    export_count = fields.Integer(readonly=True, string="Orders exported")

    def action_generate(self):
        self.ensure_one()
        # Public RPC method: recheck record access and group on the server.
        self.check_access("write")
        if not self.env.user.has_group("sales_team.group_sale_salesman"):
            raise AccessError(_("A sales role is required."))
        company = self.company_id.id
        if company != self.env.company.id or company not in self.env.user.company_ids.ids:
            raise AccessError(_("Select an authorized active company before exporting."))
        try:
            start, end, _zone = validate_scope(
                company, self.market, self.shop, self.prefix, self.date_from, self.date_until, self.reporting_zone
            )
        except (ValueError, OverflowError) as exc:
            raise UserError(str(exc)) from exc
        # No elevated privileges. Odoo sale.order ACLs, record rules and field
        # security apply; only the active company is in the ORM context.
        orders = self.env["sale.order"].with_context(
            allowed_company_ids=[company], lang="en_US", tz="UTC"
        ).search_read(
            sale_domain(company, self.prefix, start, end), fields=list(SALE_FIELDS),
            limit=MAX_ROWS + 1, order="id asc",
        )
        try:
            rows = normalize_sales(
                orders, company=company, market=self.market, shop=self.shop, prefix=self.prefix,
                date_from=start, date_until=end, reporting_zone=self.reporting_zone,
            )
            content = serialize_sales(rows, self.export_format)
        except (ValueError, OverflowError) as exc:
            raise UserError(str(exc)) from exc
        # Only the user's transient wizard is written; no sale/order/accounting
        # records are modified and no external destination receives the file.
        self.write({
            "export_file": base64.b64encode(content),
            "export_filename": "payouttrace-orders." + self.export_format,
            "export_count": len(rows),
        })
        return {
            "type": "ir.actions.act_window",
            "name": _("PayoutTrace Sales Export"),
            "res_model": self._name,
            "res_id": self.id,
            "view_mode": "form",
            "target": "new",
        }
