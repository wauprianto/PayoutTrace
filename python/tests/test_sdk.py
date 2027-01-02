"""Native SDK regression and integration tests (no proprietary inputs)."""
from __future__ import annotations

import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from payouttrace import (MAX_SAFE_INTEGER, amount, create_registry, csv_text, demo_data, parse_csv,
                         read_report, reconcile, results_csv, valid_date, fingerprint, verify_manifest)

EXAMPLES = Path(__file__).resolve().parent / "fixtures"
ID = {"market": "Pasar", "shop": "A", "order_id": "004"}
ORDER = {**ID, "date": "2026-12-30", "gross": 100000, "admin": 3000, "service": 2000}
PAY = {**ID, "event_id": "p", "date": "2026-12-31", "kind": "payout", "amount": 95000,
       "admin": 3000, "service": 2000}
REFUND = {**ID, "event_id": "r", "date": "2027-01-05", "kind": "refund", "amount": 18000}
DEBIT = {**REFUND, "date": "2027-01-07", "event_id": "d", "kind": "debit"}


class EngineTests(unittest.TestCase):
    def test_match_is_pure(self):
        original = copy.deepcopy([ORDER, PAY])
        report = reconcile([ORDER], [PAY])
        self.assertEqual(report["summary"]["matched"], 1)
        self.assertEqual(report["rows"][0]["order_id"], "004")
        self.assertEqual(report["rows"][0]["delta"], 0)
        self.assertEqual([ORDER, PAY], original)

    def test_paid_in_installments_is_not_duplicate(self):
        half = {**PAY, "amount": 47500, "admin": 1500, "service": 1000}
        report = reconcile([ORDER], [half, {**half, "event_id": "p2"}])
        self.assertEqual(report["summary"]["matched"], 1)
        self.assertEqual(report["summary"]["doublePayout"], 0)

    def test_replays_and_conflicting_ids(self):
        report = reconcile([ORDER, ORDER], [PAY, {**PAY, "source": "second"},
                            {**PAY, "event_id": "p2", "admin": 0, "service": 0}])
        self.assertEqual(report["summary"]["replayedRows"], 2)
        self.assertEqual(report["summary"]["doublePayout"], 1)
        self.assertEqual(report["summary"]["unexplained"], 95000)
        self.assertEqual(len(report["rows"][0]["events"]), 2)
        for orders, events in [([ORDER, {**ORDER, "gross": 1}], []),
                               ([ORDER], [PAY, {**PAY, "amount": 1}]),
                               ([ORDER], [PAY, {**PAY, "order_id": "else"}])]:
            with self.assertRaisesRegex(ValueError, "Conflicting"):
                reconcile(orders, events)

    def test_composite_scope_and_orphans(self):
        report = reconcile([ORDER, {**ORDER, "shop": "B"}, {**ORDER, "market": "X"}],
            [PAY, {**PAY, "shop": "B"}, {**PAY, "market": "X"}, {**PAY, "order_id": "0040", "event_id": "out"}])
        self.assertEqual(report["summary"]["matched"], 3)
        self.assertEqual(report["summary"]["orphanEvents"], 1)
        self.assertEqual(report["summary"]["actual"], 285000)

    def test_cross_year_refund_cutoff(self):
        dec = reconcile([ORDER], [DEBIT, REFUND, PAY], as_of="2026-12-31")
        self.assertEqual(dec["audit"]["futureEvents"], 2)
        self.assertEqual(dec["summary"]["crossPeriod"], 0)
        jan = reconcile([ORDER], [DEBIT, REFUND, PAY])
        self.assertEqual(jan["summary"]["actual"], 77000)
        self.assertEqual(jan["summary"]["expected"], 77000)
        self.assertEqual(jan["summary"]["unexplained"], 0)
        self.assertEqual(jan["summary"]["crossPeriod"], 1)
        self.assertEqual([e["event_id"] for e in jan["rows"][0]["events"]], ["p", "r", "d"])
        self.assertEqual(reconcile([ORDER], [REFUND, {**PAY, "amount": 77000}])["summary"]["matched"], 1)
        self.assertEqual(reconcile([ORDER], [PAY, REFUND], as_of="2027-01-05")["summary"]["unexplained"], 18000)

    def test_refund_closed_or_unpaid(self):
        result = reconcile([{**ORDER, "admin": 0, "service": 0}], [{**REFUND, "amount": 100000}])
        self.assertEqual(result["summary"]["matched"], 1)
        s = reconcile([ORDER], [])["summary"]
        self.assertEqual(s["outstanding"], 95000)
        self.assertEqual(s["feeReview"], 0)
        self.assertEqual(s["unexplained"], 0)

    def test_tolerance_boundaries_and_fees(self):
        s = reconcile([ORDER], [{**PAY, "amount": 93000, "admin": 5000}])["summary"]
        self.assertEqual((s["feeReview"], s["unexplained"], s["delta"]), (1, 0, -2000))
        self.assertEqual(reconcile([ORDER], [{**PAY, "admin": 5000, "service": 0}])["summary"]["feeReview"], 1)
        result = reconcile([ORDER], [{**PAY, "amount": 94998, "admin": 3002}], fee_tolerance=2)
        self.assertEqual(result["rows"][0]["status"], "net_review")
        result = reconcile([ORDER], [{**PAY, "amount": 94998, "admin": 3002}], fee_tolerance=2, tolerance=2)
        self.assertEqual(result["summary"]["matched"], 1)

    def test_absolute_variance(self):
        result = reconcile([ORDER, {**ORDER, "order_id": "5"}],
            [{**PAY, "amount": 90000}, {**PAY, "order_id": "5", "event_id": "b", "amount": 100000}])["summary"]
        self.assertEqual((result["delta"], result["unexplained"]), (0, 10000))

    def test_bad_rows_fail_closed(self):
        for bad in ({"amount": 0, "admin": 0, "service": 0}, {"amount": -1}, {"amount": 0.4}, {"amount": "1e3"},
                    {"amount": None}, {"amount": True}, {"amount": 1e20}, {"order_id": 42}, {"shop": " "},
                    {"date": "2025-02-29"}, {"kind": "transfer"}, {"currency": "USD"}, {"kind": "debit"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                reconcile([ORDER], [{**PAY, **bad}])
        for invalid_date in ("0000-01-01", "2026-02-29", "2026-04-31", "2026-01-01\n", "1900-02-29"):
            self.assertFalse(valid_date(invalid_date))
        self.assertTrue(valid_date("2000-02-29"))
        self.assertEqual(amount("0" * 10000 + "42"), 42)
        self.assertEqual(amount(-0.0), 0)

    def test_large_arithmetic_safe_and_order_independent(self):
        base = {**ID, "date": "2026-12-30", "gross": 1}
        settlements = [
            {**PAY, "event_id": "a", "amount": 0, "admin": MAX_SAFE_INTEGER, "service": 0},
            {**PAY, "event_id": "b", "amount": 0, "admin": 1, "service": 0},
            {**PAY, "event_id": "c", "amount": 1, "admin": -MAX_SAFE_INTEGER, "service": 0},
        ]
        result = reconcile([base], settlements)
        self.assertEqual(result["rows"][0]["chargedFees"], 1)
        self.assertEqual(result["rows"][0]["residual"], 1)
        alternative = reconcile([base], [{**settlements[0], "event_id": "c"},
                                      {**settlements[1], "event_id": "a"}, {**settlements[2], "event_id": "b"}])
        self.assertEqual(alternative["summary"], result["summary"])
        with self.assertRaisesRegex(ValueError, "overflow"):
            reconcile([ORDER], [{**PAY, "amount": MAX_SAFE_INTEGER}, {**PAY, "event_id": "X"}])

    def test_demo_summary_reference(self):
        data = demo_data()
        s = reconcile(data["orders"], data["events"], as_of=data["asOf"])["summary"]
        self.assertEqual([s[k] for k in ("orders", "unpaid", "feeReview", "doublePayout", "unexplained")],
                         [12450, 127, 43, 12, 3750000])
        self.assertEqual(s["matched"], 12255)
        self.assertEqual(s["crossPeriod"], 64)


class FormatTests(unittest.TestCase):
    def load(self, name, role, profile="standard"):
        return read_report((EXAMPLES / name).read_bytes().decode(), role, profile, name)

    def test_strict_csv(self):
        text = '\ufeffA,B\r\n"line 1\r\n2","01,""X"""\r\n'
        self.assertEqual(parse_csv(text)["records"], [{"A": "line 1\r\n2", "B": '01,"X"'}])
        for malformed in ('a,a\n1,2', 'a,b\n1', 'a\n"x', 'a\na"b', 'a\n"b"c'):
            with self.assertRaises(ValueError):
                parse_csv(malformed)

    def test_samples_profiles(self):
        report = reconcile(self.load("orders.csv", "orders"), self.load("november.csv", "events") +
                           self.load("december.csv", "events"))
        self.assertEqual(report["summary"]["unexplained"], 210000)
        self.assertEqual(report["audit"]["replays"][0]["original"], "december.csv#9")
        self.assertEqual(len(parse_csv(results_csv(report["rows"]))["records"]), 6)
        custom = json.loads((EXAMPLES / "profile.json").read_bytes())
        for name, profile, events, ep in [
            ("pesanan.csv", "indonesia", "mutasi.csv", "indonesia"),
            ("odoo.csv", custom, "mutasi.csv", custom),
            ("odoo.csv", "odoo", "november.csv", "odoo"),
        ]:
            result = reconcile(self.load(name, "orders", profile), self.load(events, "events", ep))
            self.assertEqual(result["summary"]["gross"], 105000)
            self.assertEqual(result["summary"]["matched"], 1)

    def test_illustrative_marketplace_profiles(self):
        for name in ("shopee-example-v1", "tokopedia-example-v1", "tiktok-shop-example-v1"):
            report = reconcile(self.load(f"marketplaces/{name}-orders.csv", "orders", name),
                               self.load(f"marketplaces/{name}-events.csv", "events", name))
            self.assertEqual(report["summary"]["orders"], 3)
            self.assertGreaterEqual(report["summary"]["crossPeriod"], 1)

    def test_invalid_profile_rejects_unsafe_defaults(self):
        for profile in ({"map": []}, {"map": {"gross": "order_id"}}, {"map": {"gross": 3}},
                        {"defaults": {"gross": 1}}, {"defaults": {"admin": 200}},
                        {"kinds": {"P": "bad"}}, {"delimiter": "x"}, {"orders": []}):
            with self.subTest(profile=profile), self.assertRaises(ValueError):
                read_report("[]", "orders", profile)
        for date in ("2026-12-01 29:00:00", "2026-02-29 12:30:20"):
            with self.assertRaises(ValueError):
                read_report(json.dumps([{**ORDER, "date": date}]), "orders", {"date": "datetime"})

    def test_json_bom_and_formula_guards(self):
        self.assertEqual(len(read_report("\ufeff" + json.dumps([ORDER]), "orders")), 1)
        row = parse_csv(csv_text([{"a": "=CMD()", "b": " @fake", "c": -50,
                                  "d": "＝fullwidth", "e": "\ttext"}], ["a", "b", "c", "d", "e"]))["records"][0]
        self.assertEqual(row, {"a": "'=CMD()", "b": "' @fake", "c": "-50", "d": "'＝fullwidth", "e": "'\ttext"})

    def test_exact_json_numeric_tokens_and_duplicate_keys(self):
        base = '{"market":"M","shop":"S","order_id":"004","date":"2026-12-01","gross":'
        for value in ("1000.0", "1e3", "10000e-1", "9007199254740991"):
            result = read_report("[" + base + value + "}]", "orders")
            self.assertGreater(result[0]["gross"], 0)
        for value in ("1.00000000000000001", "1.2", "1e-200", "9007199254740991.1", "9007199254740992"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                read_report("[" + base + value + "}]", "orders")
        with self.assertRaises(ValueError):
            read_report("[" + base + '1000,"gross":1}]', "orders")
        with self.assertRaises(ValueError):
            read_report("[" + base + '1000,"extra":{"a":1,"a":2}}]', "orders")
        result = read_report("[" + base + '1000,"extra":1.2}]', "orders")
        self.assertEqual(result[0]["gross"], 1000)

    def test_registry_isolated_and_json(self):
        registry = create_registry().register("lines", lambda text, role, file: [json.loads(x) for x in text.splitlines()])
        inp = json.dumps(ORDER)
        self.assertEqual(registry.read("lines", inp, "orders"), [ORDER])
        with self.assertRaises(ValueError):
            create_registry().read("lines", inp, "orders")
        self.assertEqual(len(registry.read("standard", "[" + inp + "]", "orders")), 1)


class CLITests(unittest.TestCase):
    def test_output_reconciles_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "report"
            command = [sys.executable, "-m", "payouttrace", "run", "--orders", str(EXAMPLES / "orders.csv"),
                       "--events", str(EXAMPLES / "november.csv"), "--events", str(EXAMPLES / "december.csv"),
                       "--out", str(output), "--fail-on-findings"]
            proc = subprocess.run(command, text=True, capture_output=True, check=False)
            self.assertEqual(proc.returncode, 2, proc.stderr)
            summary_file = output / "summary.json"
            summary = json.loads(summary_file.read_bytes())
            self.assertEqual(summary["unexplained"], 210000)
            self.assertEqual(set(p.name for p in output.iterdir()),
                             {"results.csv", "orphans.csv", "report.json", "summary.json", "manifest.json"})
            manifest = json.loads((output / "manifest.json").read_bytes())
            self.assertEqual(manifest["version"], "0.3.0a2")
            self.assertEqual(manifest["inputs"][0], {"role": "orders", "source": "orders.csv",
                 **fingerprint((EXAMPLES / "orders.csv").read_bytes())})
            self.assertEqual(verify_manifest(output)["verified"], 4)
            verification = subprocess.run([sys.executable, "-m", "payouttrace", "verify", "--dir", str(output)],
                                           text=True, capture_output=True, check=True)
            self.assertEqual(json.loads(verification.stdout)["verified"], 4)
            before = summary_file.read_bytes()
            retry = subprocess.run(command, text=True, capture_output=True, check=False)
            self.assertEqual(retry.returncode, 1)
            self.assertEqual(summary_file.read_bytes(), before)
            if os.name != "nt":
                self.assertEqual(summary_file.stat().st_mode & 0o777, 0o600)

    def test_audit_tamper_and_traversal_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "report"
            subprocess.run([sys.executable, "-m", "payouttrace", "run", "--orders", str(EXAMPLES / "orders.csv"),
                            "--events", str(EXAMPLES / "december.csv"), "--out", str(output)],
                           capture_output=True, check=True)
            manifest_file = output / "manifest.json"
            manifest = json.loads(manifest_file.read_bytes())
            original = (output / "results.csv").read_bytes()
            (output / "results.csv").write_bytes(original + b"changed")
            with self.assertRaisesRegex(ValueError, "mismatch"):
                verify_manifest(output)
            (output / "results.csv").write_bytes(original)
            self.assertEqual(verify_manifest(output)["verified"], 4)
            manifest["outputs"]["../unrelated"] = manifest["outputs"].pop("results.csv")
            manifest_file.write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Unexpected"):
                verify_manifest(output)

    def test_duplicate_basenames_audit_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            one = root / "first" / "events.csv"
            two = root / "second" / "events.csv"
            one.parent.mkdir(); two.parent.mkdir()
            one.write_bytes((EXAMPLES / "november.csv").read_bytes())
            two.write_bytes((EXAMPLES / "december.csv").read_bytes())
            output = root / "report"
            subprocess.run([sys.executable, "-m", "payouttrace", "run", "--orders", str(EXAMPLES / "orders.csv"),
                            "--events", str(one), "--events", str(two), "--out", str(output)],
                           capture_output=True, check=True)
            manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
            sources = [i["source"] for i in manifest["inputs"]]
            self.assertEqual(sources, ["orders.csv", "events.csv#1", "events.csv#2"])
            self.assertNotIn(str(root), json.dumps(manifest))

    def test_cli_invalid_arguments_exit_one(self):
        result = subprocess.run([sys.executable, "-m", "payouttrace", "run", "--orders", "x.csv"],
                                text=True, capture_output=True, check=False)
        self.assertEqual(result.returncode, 1)

    def test_demo_command(self):
        proc = subprocess.run([sys.executable, "-m", "payouttrace", "demo"],
                              text=True, capture_output=True, check=True)
        self.assertEqual(json.loads(proc.stdout)["orders"], 12450)


if __name__ == "__main__":
    unittest.main()
