"""Synthetic pure-writer tests; run without installing Odoo."""
import csv
import importlib.util
import io
import json
import unittest
from datetime import date, datetime
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "wizard" / "export_data.py"
spec = importlib.util.spec_from_file_location("payouttrace_export_data", path)
export = importlib.util.module_from_spec(spec)
spec.loader.exec_module(export)

SCOPE = dict(company=3, market="Pasar", shop="North", prefix="SP-",
             date_from="2026-11-01", date_until="2026-12-31", reporting_zone="Asia/Jakarta")
SALE = dict(id=11, client_order_ref="SP-001", date_order="2026-12-31 18:00:00",
            amount_total=50000.0, currency_id=(100, "IDR"), company_id=(3, "Company"), state="sale")

class LocalExportTests(unittest.TestCase):
    def test_normalized_json_and_csv(self):
        records = export.normalize_sales([SALE], **SCOPE)
        expected = dict(market="Pasar", shop="North", order_id="SP-001", date="2027-01-01",
                        gross=50000, currency="IDR", source="sale.order#11")
        self.assertEqual(records, [expected])
        self.assertEqual(json.loads(export.serialize_sales(records, "json")), [expected])
        parsed = list(csv.DictReader(io.StringIO(export.serialize_sales(records,"csv").decode())))[0]
        self.assertEqual(parsed, {key: str(value) for key, value in expected.items()})
        self.assertEqual(export.normalize_sales([], **SCOPE), [])
        self.assertEqual(json.loads(export.serialize_sales([], "json")), [])
        self.assertIn(b"order_id", export.serialize_sales([], "csv"))
        self.assertEqual(set(records[0]), set(export.EXPORT_FIELDS))
    def test_exact_company_prefix_and_utc_domain(self):
        start, end, _ = export.validate_scope(3,"Pasar","North","SP-","2026-11-01","2026-12-31","UTC")
        self.assertEqual(export.sale_domain(3,"SP-",start,end), [
            ("state","=","sale"), ("company_id","=",3), ("client_order_ref","=like","SP-%"),
            ("date_order",">=","2026-11-01 00:00:00"), ("date_order","<=","2026-12-31 23:59:59")
        ])
    def test_scope_rejections(self):
        for changes in [
            dict(company=True), dict(company=0), dict(prefix="SP_%"), dict(prefix=" SP-"),
            dict(market=""), dict(shop="A\nB"), dict(date_from="0000-01-01"),
            dict(date_from="2026-02-30"), dict(date_from="2027-01-01"), dict(reporting_zone="Unknown/Zone"),
        ]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                export.normalize_sales([], **{**SCOPE, **changes})
    def test_returned_scope_and_money_are_validated(self):
        for changes in [
            dict(company_id=(4,"Other")), dict(company_id=False), dict(state="cancel"),
            dict(client_order_ref="other-001"), dict(client_order_ref="SP-001 "), dict(client_order_ref="SP-\n001"),
            dict(date_order="2027-01-01 00:00:00"), dict(date_order="2026-10-31 23:59:59"),
            dict(date_order="2026-12-31 24:00:00"), dict(date_order="2026-12-31 23:60:00"),
            dict(currency_id=(100,"USD")), dict(currency_id=(True,"IDR")),
            dict(amount_total=0.5), dict(amount_total=True), dict(amount_total=-1),
            dict(amount_total=float("nan")), dict(amount_total=float("inf")),
            dict(amount_total=export.MAX_SAFE_IDR+1), dict(id=True), dict(id=-1),
        ]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                export.normalize_sales([{**SALE, **changes}], **SCOPE)
    def test_duplicate_refs_and_unsorted_cursor_rejected(self):
        with self.assertRaisesRegex(ValueError,"Duplicate"):
            export.normalize_sales([SALE,{**SALE,"id":12}], **SCOPE)
        with self.assertRaisesRegex(ValueError,"cursor"):
            export.normalize_sales([SALE,{**SALE,"id":10,"client_order_ref":"SP-002"}], **SCOPE)
    def test_record_limit(self):
        with self.assertRaisesRegex(ValueError,"10,000"):
            export.normalize_sales([SALE]*(export.MAX_ROWS+1), **SCOPE)
    def test_spreadsheet_formula_cells_are_rejected_without_mutating_ids(self):
        row=export.normalize_sales([SALE],**{**SCOPE,"shop":"=1+1"})[0]
        with self.assertRaisesRegex(ValueError,"choose JSON"):
            export.serialize_sales([row],"csv")
        self.assertEqual(json.loads(export.serialize_sales([row],"json"))[0]["shop"],"=1+1")
    def test_python_datetime_and_timezone(self):
        row={**SALE,"date_order":datetime(2026,11,1,0,0,0)}
        result=export.normalize_sales([row],**{**SCOPE,"date_from":date(2026,11,1),
          "reporting_zone":"America/New_York"})[0]
        self.assertEqual(result["date"],"2026-10-31")
    def test_addon_manifest_acl_rule_xml_syntax(self):
        import ast
        import xml.etree.ElementTree as ET
        root = path.parents[1]
        manifest = ast.literal_eval((root / "__manifest__.py").read_text())
        self.assertEqual(manifest["version"], "19.0.0.2.1")
        self.assertTrue(manifest["installable"])
        self.assertIn("sale_management",manifest["depends"])
        for rel in manifest["data"]+manifest["images"]:
            self.assertTrue((root / rel).is_file(), rel)
        with (root / "security/ir.model.access.csv").open(encoding="utf-8") as acl_file:
            acl=list(csv.DictReader(acl_file))
        self.assertEqual(len(acl),1)
        self.assertEqual(acl[0]["model_id:id"],"model_payouttrace_sales_export")
        self.assertEqual(acl[0]["group_id:id"],"sales_team.group_sale_salesman")
        rule=ET.parse(root / "security/export_rules.xml").find(".//record")
        self.assertEqual(rule.attrib["model"],"ir.rule")
        self.assertIn("create_uid",rule.find("./field[@name='domain_force']").text)
        ET.parse(root / "views/export_wizard.xml")
        for source in root.rglob("*.py"):
            ast.parse(source.read_text(),filename=str(source))
        wizard=(root / "wizard/export_wizard.py").read_text()
        self.assertNotIn(".sudo(",wizard)
        self.assertNotIn("self.env.cr.",wizard)

if __name__ == "__main__":
    unittest.main()
