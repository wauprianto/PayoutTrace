"""Deterministic synthetic demonstration, identical to JS SDK demoData."""

def demo_data() -> dict:
    orders, events = [], []
    channels = (("Shopee", "Nusa Living"), ("Tokopedia", "Kedai Rupa"), ("TikTok Shop", "Rona Studio"))
    seed = 547

    def random(n):
        nonlocal seed
        seed = (seed * 48271) % 2147483647
        return seed % n

    for i in range(12450):
        market, shop = channels[i % 3]
        identifier = {"market": market, "shop": shop, "order_id": ("SP", "TK", "TT")[i % 3] + "-" + str(26010001 + i)}
        double, short, fee = i < 12, 12 <= i < 25, 25 <= i < 68
        pending, refund = 68 <= i < 195, 195 <= i < 295
        cross = refund and i < 259
        day = (1 + random(25)) if refund else (28 if i in (0, 12) else 1 + random(28))
        gross = 160000 if double else (240000 if short else 55000) + random(90) * 5000
        costs = {"admin": 8000 if double else gross // 20, "service": 2000, "shipping": 0, "other": 0}
        net = gross - costs["admin"] - costs["service"]
        month = 11 if cross else 12
        orders.append({**identifier, "date": f"2026-{month}-{day:02d}", "gross": gross, **costs})
        def post(kind, amt, when, extra=None):
            events.append({**identifier, "date": when, "event_id": "EV-" + str(9000001 + len(events)),
                           "kind": kind, "amount": amt, "admin": 0, "service": 0, "shipping": 0, "other": 0,
                           **(extra or {})})
        if pending:
            continue
        charge = 1500 + random(5) * 250 if fee else 0
        post("payout", net - charge - (150000 if short else 0), f"2026-{month}-{day+2:02d}",
             {**costs, "service": costs["service"] + charge})
        if double:
            post("payout", net, f"2026-{month}-{day+3:02d}")
        if refund:
            post("refund", 25000, f"2026-12-{day+4:02d}")
            post("debit", 25000, f"2026-12-{day+5:02d}")
    return {"orders": orders, "events": events, "asOf": "2026-12-31"}
