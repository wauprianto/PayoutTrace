"""Cross-SDK parity test: compare every report field, not just headline figures.

Node and the repository's JS implementation are required only for this CI test;
the installed Python SDK is independent.
"""
from __future__ import annotations

import hashlib
import itertools
import json
from pathlib import Path
import random
import shutil
import subprocess
import sys
import tempfile
import unittest

from payouttrace import MAX_SAFE_INTEGER, PROFILES, demo_data, read_report, reconcile, results_csv, verify_manifest

ROOT = Path(__file__).resolve().parents[2]
NODE = shutil.which("node")
RUNNER = r"""
import { readFileSync } from 'node:fs';
import { reconcile, demoData, readReport, resultsCSV } from './src/index.js';
const request = JSON.parse(readFileSync(0,'utf8'));
if (request.mode === 'demo') {
  const report = reconcile(demoData());
  process.stdout.write(JSON.stringify(report));
} else if (request.mode === 'reports') {
  process.stdout.write(JSON.stringify(request.cases.map(input=>{
    try { return {ok:true,report:reconcile(input)}; }
    catch(error) { return {ok:false}; }
  })));
} else if (request.mode === 'formats') {
  process.stdout.write(JSON.stringify(request.cases.map(input=>{
    try { return {ok:true,rows:readReport(input.text,input.role,input.profile,input.filename)}; }
    catch(error) { return {ok:false}; }
  })));
} else if (request.mode === 'resultsCSV') {
  process.stdout.write(JSON.stringify(resultsCSV(reconcile(request.input).rows)));
}
"""

def js(request):
    result = subprocess.run([NODE, "--input-type=module", "-e", RUNNER], input=json.dumps(request).encode(),
                            capture_output=True, cwd=ROOT, timeout=60)
    if result.returncode:
        raise AssertionError(result.stderr.decode(errors="replace"))
    return json.loads(result.stdout)

def canonical_hash(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"),
                                    ensure_ascii=True).encode()).hexdigest()

def py(input):
    try:
        return {"ok": True, "report": reconcile(input["orders"], input["events"],
                    as_of=input.get("asOf", "9999-12-31"), tolerance=input.get("tolerance", 0),
                    fee_tolerance=input.get("feeTolerance", 0))}
    except (TypeError, ValueError):
        return {"ok": False}


@unittest.skipUnless(NODE and (ROOT / "src/index.js").exists(), "Node and JS sources required for parity")
class ParityTests(unittest.TestCase):
    def test_full_demo_report(self):
        data = demo_data()
        native = reconcile(data["orders"], data["events"], as_of=data["asOf"])
        reference = js({"mode": "demo"})
        # Canonical full structured equality; digest avoids giant assertion dumps.
        self.assertEqual(canonical_hash(native), canonical_hash(reference))

    def test_generated_cases_and_boundaries(self):
        rng = random.Random(20270101)
        cases = []
        for i in range(210):
            identity = {"market": "Market", "shop": f"Toko-{i % 4}", "order_id": f"{i:05d}"}
            gross = rng.randrange(1000, 500000)
            fee = rng.randrange(0, gross // 3)
            actual_fee = fee + rng.randrange(-100, 100)
            refund = rng.randrange(1, max(2, gross // 2))
            order = {**identity, "date": "2026-12-30", "gross": gross, "admin": fee}
            pay = {**identity, "event_id": "p", "date": "2026-12-31", "kind": "payout",
                   "amount": gross - fee, "admin": actual_fee}
            rev = {**identity, "event_id": "r", "date": "2027-01-01", "kind": "refund", "amount": refund}
            debit = {**rev, "event_id": "d", "date": "2027-01-02", "kind": "debit"}
            pattern = rng.randrange(9)
            events = [pay]
            if pattern == 1: events = []
            if pattern == 2: events = [pay, rev, debit]
            if pattern == 3: events = [rev, debit, pay, {**pay, "source": "replayed"}]
            if pattern == 4: events = [pay, {**pay, "event_id": "second", "admin": 0}]
            if pattern == 5: events = [pay, {**pay, "order_id": "orphan", "event_id": "orphan"}]
            if pattern == 6: events = [pay, {**pay, "amount": pay["amount"] + 1}]
            if pattern == 7: events = [rev, {**pay, "amount": gross - fee - refund}]
            if pattern == 8: events = [{**pay, "amount": True}]
            rng.shuffle(events)
            cases.append({"orders": [order], "events": events, "asOf": rng.choice(["2026-12-31", "2027-01-03"]),
                          "tolerance": rng.randrange(0, 10), "feeTolerance": rng.randrange(0, 10)})
        # invalid input and exact safe final signed aggregates, UTF-16 event order.
        ident = {"market": "X", "shop": "A", "order_id": "001"}
        order = {**ident, "date": "2026-12-01", "gross": 1}
        event = {**ident, "date": "2026-12-02", "kind": "payout", "amount": 1, "event_id": "x"}
        for patch in ({"date": "0000-01-01"}, {"currency": "USD"}, {"amount": MAX_SAFE_INTEGER + 1},
                      {"amount": "01e3"}, {"amount": None}, {"kind": "bad"}, {"event_id": "a\n"}):
            cases.append({"orders": [order], "events": [{**event, **patch}]})
        for perm in itertools.permutations([
            {**event, "event_id": "😄", "amount": 0, "admin": MAX_SAFE_INTEGER},
            {**event, "event_id": "\ue000", "amount": 0, "admin": 1},
            {**event, "event_id": "x", "admin": -MAX_SAFE_INTEGER},
        ]):
            cases.append({"orders": [order], "events": list(perm)})
        cases.append({"orders":[order],"events":[{**event,"amount":MAX_SAFE_INTEGER},
                                                    {**event,"event_id":"y"}]})
        reference = js({"mode": "reports", "cases": cases})
        for i, (input, result) in enumerate(zip(cases, reference)):
            with self.subTest(case=i):
                self.assertEqual(py(input), result)
        self.assertEqual(len(reference), 224)

    def test_format_profiles_with_normalized_rows(self):
        cases = []
        def fixture(name, role, profile):
            cases.append({"text": (ROOT / "examples" / name).read_bytes().decode(), "role": role,
                          "profile": profile, "filename": name})
        fixture("orders.csv", "orders", "standard")
        fixture("november.csv", "events", "standard")
        fixture("december.csv", "events", "standard")
        fixture("pesanan.csv", "orders", "indonesia")
        fixture("mutasi.csv", "events", "indonesia")
        fixture("odoo.csv", "orders", "odoo")
        custom = json.loads((ROOT / "examples/profile.json").read_bytes())
        fixture("odoo.csv", "orders", custom)
        fixture("mutasi.csv", "events", custom)
        for profile in PROFILES:
            if profile.endswith("-example-v1"):
                for role in ("orders", "events"):
                    fixture(f"marketplaces/{profile}-{role}.csv", role, profile)
        q = {"market": "A", "shop": "B", "order_id": "001", "gross": "100", "date": "2026-12-01"}
        for text in ("\ufeff" + json.dumps([q]), json.dumps([q]), json.dumps([{**q,"date":"2026-02-30"}])):
            cases.append({"text": text, "role": "orders", "profile": "standard", "filename": "memory"})
        for profile in ({"map": []}, {"defaults": {"gross": 1}}, {"defaults": {"order_id": "1"}},
                        {"map": {"gross": "date"}}, {"map":{"date":""}}, {"orders": []},
                        {"delimiter":"x"}, {"kinds":{"P":"bad"}}):
            cases.append({"text": "[]", "role": "orders", "profile": profile, "filename":"memory"})
        base = '{"market":"M","shop":"S","order_id":"004","date":"2026-12-01","gross":'
        for suffix in ("1000.0}", "1e3}", "120e-1}", "12e-1}", "1.00000000000000001}",
                       "9007199254740991.1}", "9007199254740992}", "1000,\"gross\":1}",
                       '1000,"extra":{"a":1,"a":2}}', '1000,"extra":1.2}'):
            cases.append({"text": "["+base+suffix+"]", "role":"orders", "profile":"standard", "filename":"memory"})
        reference = js({"mode": "formats", "cases": cases})
        for i, (case, result) in enumerate(zip(cases, reference)):
            with self.subTest(case=i):
                try:
                    actual = {"ok": True, "rows": read_report(case["text"], case["role"], case["profile"], case["filename"])}
                except ValueError:
                    actual = {"ok": False}
                self.assertEqual(actual, result)
        self.assertEqual(len(reference), 35)

    def test_cross_sdk_manifest_verification(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            args = ["run", "--orders", "examples/orders.csv", "--events", "examples/november.csv",
                    "--events", "examples/december.csv"]
            js_output = root / "javascript"
            py_output = root / "python"
            subprocess.run([NODE, "bin/payouttrace.js", *args, "--out", str(js_output)],
                           cwd=ROOT, capture_output=True, check=True)
            subprocess.run([sys.executable, "-m", "payouttrace", *args, "--out", str(py_output)],
                           cwd=ROOT, capture_output=True, check=True)
            self.assertEqual(verify_manifest(js_output)["verified"], 4)
            verified = subprocess.run([NODE, "bin/payouttrace.js", "verify", "--dir", str(py_output)],
                                    cwd=ROOT, capture_output=True, check=True)
            self.assertEqual(json.loads(verified.stdout)["verified"], 4)
            js_manifest = json.loads((js_output / "manifest.json").read_bytes())
            py_manifest = json.loads((py_output / "manifest.json").read_bytes())
            self.assertEqual(js_manifest["config"], py_manifest["config"])
            self.assertEqual(js_manifest["inputs"], py_manifest["inputs"])

    def test_report_csv_bytes(self):
        input = {"orders":[{"market":"M","shop":"S","order_id":"=SUM(A1)","date":"2026-12-01","gross":1}],
                 "events":[]}
        native = py(input)["report"]
        self.assertEqual(results_csv(native["rows"]), js({"mode": "resultsCSV", "input": input}))


if __name__ == "__main__":
    unittest.main()
