"""Run on a fresh disposable Odoo 19 database with module test tags enabled."""
import base64
import json

from odoo import Command
from odoo.exceptions import AccessError
from odoo.tests.common import TransactionCase, new_test_user


class TestPayoutTraceWizard(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.company = cls.env.company
        cls.other_company = cls.env["res.company"].create({"name": "Synthetic PayoutTrace Other Company"})
        cls.seller = new_test_user(
            cls.env, login="payouttrace-seller-a", groups="sales_team.group_sale_salesman",
            company_id=cls.company.id, company_ids=[Command.set([cls.company.id])]
        )
        cls.other_seller = new_test_user(
            cls.env, login="payouttrace-seller-b", groups="sales_team.group_sale_salesman",
            company_id=cls.company.id, company_ids=[Command.set([cls.company.id])]
        )
        cls.no_sales = new_test_user(
            cls.env, login="payouttrace-no-sales", groups="base.group_user",
            company_id=cls.company.id, company_ids=[Command.set([cls.company.id])]
        )
        idr = cls.env.ref("base.IDR")
        cls.pricelist = cls.env["product.pricelist"].create({
            "name": "Synthetic PayoutTrace IDR", "currency_id": idr.id, "company_id": cls.company.id
        })
        cls.partner = cls.env["res.partner"].create({"name": "Synthetic PayoutTrace Buyer"})
        values = {
            "partner_id": cls.partner.id, "company_id": cls.company.id,
            "pricelist_id": cls.pricelist.id, "date_order": "2026-12-31 12:00:00",
            "state": "sale", "user_id": cls.seller.id,
        }
        cls.own_sale = cls.env["sale.order"].create({**values, "client_order_ref":"PTX-001"})
        cls.hidden_sale = cls.env["sale.order"].create({
            **values, "client_order_ref":"PTX-002", "user_id":cls.other_seller.id
        })
        cls.quotation = cls.env["sale.order"].create({
            **values, "state":"draft", "client_order_ref":"PTX-003"
        })

    def _wizard(self, user=None, **changes):
        return self.env["payouttrace.sales.export"].with_user(user or self.seller).with_context(
            allowed_company_ids=[self.company.id]
        ).create({
            "company_id":self.company.id, "market":"Pasar", "shop":"Nusa", "prefix":"PTX-",
            "date_from":"2026-11-01", "date_until":"2026-12-31", "export_format":"json",
            **changes,
        })

    def test_scoped_read_and_no_sale_mutation(self):
        wizard = self._wizard()
        states_before = self.own_sale.state, self.hidden_sale.state, self.quotation.state
        self.assertFalse(self.hidden_sale.with_user(self.seller).has_access("read"))
        wizard.action_generate()
        rows = json.loads(base64.b64decode(wizard.export_file))
        self.assertEqual([r["order_id"] for r in rows], ["PTX-001"])
        self.assertEqual(wizard.export_count, 1)
        self.assertEqual((self.own_sale.state, self.hidden_sale.state, self.quotation.state), states_before)

    def test_transient_export_ownership(self):
        wizard = self._wizard()
        wizard.action_generate()
        foreign = wizard.with_user(self.other_seller).with_context(allowed_company_ids=[self.company.id])
        self.assertFalse(foreign.has_access("read"))
        with self.assertRaises(AccessError):
            foreign.action_generate()

    def test_no_sales_role_and_wrong_company(self):
        with self.assertRaises(AccessError):
            self._wizard(user=self.no_sales)
        wizard = self._wizard(company_id=self.other_company.id)
        with self.assertRaises(AccessError):
            wizard.action_generate()
