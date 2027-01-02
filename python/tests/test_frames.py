"""Synthetic examples for the optional DataFrame adapter."""
from decimal import Decimal
import unittest

from payouttrace import MAX_SAFE_INTEGER, reconcile
from payouttrace.pandas import reconcile_frames, results_frame

try:
    import pandas as pd
except ImportError:
    pd = None


def sample():
    key = dict(market="Sample", shop="A", order_id="00071")
    order = dict(key, date="2026-12-30", gross=100000, admin=3000)
    pay = dict(key, event_id="p1", date="2026-12-31", kind="payout", amount=97000, admin=3000)
    refund = dict(key, event_id="r1", date="2027-01-04", kind="refund", amount=18000, admin=0)
    debit = dict(refund, event_id="d1", kind="debit")
    return order, pay, refund, debit


@unittest.skipIf(pd is None, "Install the optional pandas extra")
class FrameTests(unittest.TestCase):
    def test_refund_cutoff_replays_and_privacy(self):
        order, pay, refund, debit = sample()
        orders = pd.DataFrame([dict(order, customer="private-name")], index=["private-index"])
        events = pd.DataFrame([pay, pay, refund, debit], index=[9, 9, 9, 9])
        orders["gross"] = orders["gross"].astype("Int64")
        originals = orders.copy(), events.copy()
        full = reconcile_frames(orders, events)
        self.assertEqual(full, reconcile([order], [pay, pay, refund, debit]))
        self.assertEqual(full["summary"]["replayedRows"], 1)
        self.assertEqual(full["summary"]["crossPeriod"], 1)
        self.assertNotIn("private-", str(full))
        view = results_frame(full)
        self.assertEqual(view.order_id.tolist(), ["00071"])
        self.assertEqual(view.actual.tolist(), [79000])
        self.assertEqual(view.delta.tolist(), [0])
        self.assertEqual(str(view.actual.dtype), "Int64")
        before = reconcile_frames(orders, events, as_of="2026-12-31")
        self.assertEqual(before["audit"]["futureEvents"], 2)
        self.assertEqual(before["summary"]["actual"], 97000)
        pd.testing.assert_frame_equal(orders, originals[0])
        pd.testing.assert_frame_equal(events, originals[1])

    def test_fees_duplicates_and_orphans(self):
        order, pay, _, _ = sample()
        other = dict(pay, event_id="p2")
        orphan = dict(pay, order_id="999", event_id="x")
        events = pd.DataFrame([pay, other, orphan])
        report = reconcile_frames(pd.DataFrame([order]), events)
        self.assertEqual(report["summary"]["doublePayout"], 1)
        self.assertEqual(report["summary"]["orphanEvents"], 1)
        self.assertIn("double_payout", results_frame(report).at[0, "flags"])
        with self.assertRaises(ValueError):
            reconcile_frames(pd.DataFrame([order]), pd.DataFrame([pay, dict(pay, amount=1)]))
        changed = dict(pay, admin=3010, amount=96990)
        report = reconcile_frames(pd.DataFrame([order]), pd.DataFrame([changed]),
                                  tolerance=10, fee_tolerance=10)
        self.assertEqual(report["summary"]["matched"], 1)

    def test_missing_cells_ambiguous_amounts_and_headers(self):
        order, pay, _, _ = sample()
        events = pd.DataFrame([pay])
        for k, value in [("gross", True), ("gross", 15.0), ("gross", Decimal("1.2")),
                         ("gross", MAX_SAFE_INTEGER + 1), ("gross", pd.NA),
                         ("gross", "1e5"), ("order_id", 71), ("currency", "USD"),
                         ("admin", float("nan")), ("date", pd.NaT)]:
            with self.subTest(key=k, value=value), self.assertRaises(ValueError):
                reconcile_frames(pd.DataFrame([{**order, k: value}]), events)
        frame = pd.DataFrame([order])
        with self.assertRaises(ValueError):
            reconcile_frames(pd.concat([frame, frame[["gross"]]], axis=1), events)
        with self.assertRaises(ValueError):
            reconcile_frames(frame, events.drop(columns="event_id"))
        with self.assertRaises(TypeError):
            reconcile_frames([order], events)

    def test_empty_and_large_exact_values(self):
        order, pay, _, _ = sample()
        orders = pd.DataFrame([dict(order, gross=Decimal(MAX_SAFE_INTEGER), admin=0)])
        events = pd.DataFrame([dict(pay, amount=str(MAX_SAFE_INTEGER), admin=0)])
        self.assertEqual(results_frame(reconcile_frames(orders, events)).actual.tolist(),
                         [MAX_SAFE_INTEGER])
        empty = results_frame(reconcile_frames(orders.iloc[:0], events.iloc[:0]))
        self.assertTrue(empty.empty)
        self.assertEqual(str(empty.delta.dtype), "Int64")

    def test_shared_javascript_contract(self):
        from test_parity import js, NODE, ROOT
        if not NODE or not (ROOT / "src/index.js").exists():
            self.skipTest("JavaScript source checkout required")
        order, pay, refund, debit = sample()
        bundles = [[pay, pay], [pay, dict(pay, event_id="p2")],
                   [dict(pay, amount=96000, admin=4000)], [dict(pay, amount=96950)],
                   [pay, refund], [pay, refund, debit], [dict(pay, order_id="999")]]
        cases = [dict(orders=[order], events=events) for events in bundles]
        expected = js({"mode": "reports", "cases": cases})
        self.assertEqual(len(expected), len(cases))
        for case, result in zip(cases, expected):
            with self.subTest(events=case["events"]):
                self.assertTrue(result["ok"])
                self.assertEqual(reconcile_frames(pd.DataFrame(case["orders"]),
                                                  pd.DataFrame(case["events"])), result["report"])
