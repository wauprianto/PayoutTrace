// Deterministic synthetic statements. The report always goes through the production engine.
export function demoData() {
  const orders = [], events = [];
  const channels = [['Shopee', 'Nusa Living'], ['Tokopedia', 'Kedai Rupa'], ['TikTok Shop', 'Rona Studio']];
  const date = (month, day) => '2026-' + month + '-' + String(day).padStart(2, '0');
  let seed = 547;
  const random = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 12450; i++) {
    const [market, shop] = channels[i % 3];
    const id = { market, shop, order_id: ['SP', 'TK', 'TT'][i % 3] + '-' + (26010001 + i) };
    const double = i < 12, short = i >= 12 && i < 25, fee = i >= 25 && i < 68;
    const pending = i >= 68 && i < 195, refund = i >= 195 && i < 295;
    const cross = refund && i < 259;
    const day = refund ? 1 + random(25) : (i === 0 || i === 12 ? 28 : 1 + random(28));
    const gross = double ? 160000 : (short ? 240000 : 55_000) + random(90) * 5_000;
    const costs = { admin: double ? 8000 : gross / 20, service: 2000, shipping: 0, other: 0 };
    const net = gross - costs.admin - costs.service;
    const month = cross ? 11 : 12;
    orders.push({ ...id, date: date(month, day), gross, ...costs });
    const post = (kind, amount, when, extra = {}) => events.push({ ...id, date: when,
      event_id: 'EV-' + (9000001 + events.length), kind, amount, admin: 0, service: 0, shipping: 0, other: 0, ...extra });
    if (pending) continue;
    const charge = fee ? 1500 + random(5) * 250 : 0;
    post('payout', net - charge - (short ? 150000 : 0), date(month, day + 2),
      { ...costs, service: costs.service + charge });
    if (double) post('payout', net, date(month, day + 3));
    if (refund) {
      post('refund', 25000, date(12, day + 4));
      post('debit', 25000, date(12, day + 5));
    }
  }
  return { orders, events, asOf: '2026-12-31' };
}
