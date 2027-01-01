// All amounts are integer IDR. No account access, system clock or I/O in this module.
export const components = Object.freeze(['admin', 'service', 'shipping', 'other']);
export const kinds = Object.freeze(['payout', 'refund', 'debit']);
export const orderFields = Object.freeze(['market', 'shop', 'order_id', 'date', 'gross', ...components]);
export const eventFields = Object.freeze(['market', 'shop', 'order_id', 'date', 'event_id', 'kind', 'amount', ...components]);

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function safe(n) {
  if (!Number.isSafeInteger(n)) throw new RangeError('IDR overflow / jumlah di luar batas');
  return n;
}

const SAFE_LIMIT = BigInt(Number.MAX_SAFE_INTEGER);
function safeBig(n) {
  if (n > SAFE_LIMIT || n < -SAFE_LIMIT) throw new RangeError('IDR overflow / jumlah di luar batas');
  return Number(n);
}

// Signed totals may temporarily exceed the safe range even when their final
// exact value does not. BigInt avoids rounding and input-order-dependent errors.
function sum(values) {
  let total = 0, exact = null;
  for (const n of values) {
    if (exact !== null) exact += BigInt(n);
    else if (Number.isSafeInteger(total + n)) total += n;
    else exact = BigInt(total) + BigInt(n);
  }
  return exact === null ? total : safeBig(exact);
}

export function amount(value, signed = false) {
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) value = Number(value);
  if (!Number.isSafeInteger(value) || (!signed && value < 0)) {
    throw new Error('Expected whole IDR / harus rupiah bulat' + (signed ? '' : ' ≥ 0'));
  }
  return value === 0 ? 0 : value;
}

function normalize(input, isOrder, i) {
  const source = typeof input?.source === 'string' && input.source.trim()
    ? input.source.trim().slice(0, 250) : (isOrder ? 'orders' : 'events') + '#' + (i + 1);
  const row = {};
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid row');
    if (input.currency !== undefined && input.currency !== 'IDR') throw new Error('IDR only');
    for (const field of isOrder ? orderFields : eventFields) {
      const value = input[field];
      if (components.includes(field)) {
        row[field] = amount(value ?? 0, !isOrder);
      } else if (field === 'gross' || field === 'amount') {
        row[field] = amount(value);
      } else {
        if (typeof value !== 'string' || !value.trim() || value.length > 160 ||
            /[\u0000-\u001f\u007f]/.test(value)) throw new Error('invalid / tidak valid: ' + field);
        row[field] = value.trim();
      }
    }
    if (!validDate(row.date)) throw new Error('date: YYYY-MM-DD');
    if (!isOrder) {
      if (!kinds.includes(row.kind)) throw new Error('kind: payout, refund, debit');
      if (row.kind !== 'payout' && components.some(c => row[c] !== 0)) {
        throw new Error('Only payout may carry fees / potongan hanya pada payout');
      }
      if (row.amount === 0 && (row.kind !== 'payout' || !components.some(c => row[c]))) {
        throw new Error('amount: > 0');
      }
    }
    return { ...row, source };
  } catch (error) {
    throw new Error(source + ': ' + error.message);
  }
}

const key = (row, id) => JSON.stringify([row.market, row.shop, row[id]]);
const orderKey = row => key(row, 'order_id');
function unique(rows, isOrder, asOf, stats) {
  const map = new Map();
  const fields = isOrder ? orderFields : eventFields;
  for (let i = 0; i < rows.length; i++) {
    const row = normalize(rows[i], isOrder, i);
    if (row.date > asOf) {
      stats[isOrder ? 'futureOrders' : 'futureEvents']++;
      continue;
    }
    const k = isOrder ? orderKey(row) : key(row, 'event_id');
    const prev = map.get(k);
    if (!prev) map.set(k, row);
    else if (fields.some(name => prev[name] !== row[name])) {
      throw new Error('Conflicting ID / ID bertentangan ' + k + ': ' + prev.source + ' ↔ ' + row.source);
    } else {
      stats.replays.push({ type: isOrder ? 'order' : 'event', market: row.market, shop: row.shop,
        order_id: row.order_id, event_id: row.event_id ?? null, original: prev.source, repeated: row.source });
    }
  }
  return [...map.values()];
}

function compare(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

function inspect(order, events, tolerance, feeTolerance) {
  const flags = [];
  const payouts = events.filter(e => e.kind === 'payout');
  const refunds = events.filter(e => e.kind === 'refund');
  const credits = sum(payouts.map(e => e.amount));
  const debits = sum(events.filter(e => e.kind === 'debit').map(e => e.amount));
  const refunded = sum(refunds.map(e => e.amount));
  const actual = safe(credits - debits);
  const fees = components.map(name => {
    const charged = sum(payouts.map(e => e[name]));
    return { name, expected: order[name], charged, delta: safe(charged - order[name]) };
  });
  const plannedFees = sum(fees.map(f => f.expected));
  const chargedFees = sum(fees.map(f => f.charged));
  const expected = safe(order.gross - plannedFees - refunded);
  const delta = safe(actual - expected);
  const pending = payouts.length === 0 && debits === 0 && expected > 0;
  // Do not infer a fee variance on an order without a settlement statement.
  const residual = pending ? 0 : safeBig(BigInt(delta) + (payouts.length ? BigInt(chargedFees) - BigInt(plannedFees) : 0n));
  const crossPeriod = refunds.some(e => e.date.slice(0, 7) !== order.date.slice(0, 7));
  const feeReview = payouts.length > 0 && fees.some(f => Math.abs(f.delta) > feeTolerance);
  // Multiple valid instalments must not be mistaken for duplicate disbursements.
  const duplicate = payouts.filter(p => p.amount > 0).length > 1 &&
    BigInt(credits) - BigInt(order.gross) + BigInt(plannedFees) > BigInt(tolerance) &&
    BigInt(credits) - BigInt(order.gross) + BigInt(chargedFees) > BigInt(tolerance);
  if (duplicate) flags.push('double_payout');
  if (refunded > order.gross) flags.push('excess_refund');
  if (events.some(e => e.date < order.date)) flags.push('early_event');
  if (plannedFees > order.gross) flags.push('excess_fee');
  if (pending) flags.push('unpaid');
  if (feeReview) flags.push('fee_review');
  if (Math.abs(residual) > tolerance) flags.push(residual < 0 ? 'short' : 'over');
  if (!pending && !feeReview && Math.abs(delta) > tolerance && Math.abs(residual) <= tolerance) {
    flags.push('net_review');
  }
  return { ...order, events, flags, fees, crossPeriod, credits, debits, refunded, plannedFees,
    chargedFees, expected, actual, delta, residual, status: flags[0] || 'matched' };
}

export function reconcile({ orders, events, asOf = '9999-12-31', tolerance = 0, feeTolerance = 0 }) {
  if (!Array.isArray(orders) || !Array.isArray(events)) throw new Error('orders & events must be arrays');
  if (!validDate(asOf)) throw new Error('asOf: YYYY-MM-DD');
  tolerance = amount(tolerance);
  feeTolerance = amount(feeTolerance);
  const audit = { futureOrders: 0, futureEvents: 0, replays: [] };
  const sales = unique(orders, true, asOf, audit);
  const ledger = unique(events, false, asOf, audit);
  const groups = new Map();
  for (const event of ledger) {
    const k = orderKey(event);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(event);
  }
  const byDate = (a, b) => compare(a.date, b.date) || compare(a.event_id, b.event_id);
  const rows = sales.map(order => {
    const k = orderKey(order);
    const related = groups.get(k) || [];
    groups.delete(k);
    return inspect(order, related.sort(byDate), tolerance, feeTolerance);
  });
  const orphans = [];
  for (const group of groups.values()) for (const event of group) orphans.push(event);
  orphans.sort(byDate);
  const count = flag => rows.filter(r => r.flags.includes(flag)).length;
  const total = field => sum(rows.map(r => r[field]));
  const summary = {
    orders: rows.length, matched: rows.filter(r => r.status === 'matched').length,
    unpaid: count('unpaid'), feeReview: count('fee_review'), doublePayout: count('double_payout'),
    refunds: rows.filter(r => r.refunded > 0).length, crossPeriod: rows.filter(r => r.crossPeriod).length,
    replayedRows: audit.replays.length, orphanEvents: orphans.length,
    gross: total('gross'), expected: total('expected'), actual: total('actual'), delta: total('delta'),
    refunded: total('refunded'), outstanding: sum(rows.filter(r => r.flags.includes('unpaid')).map(r => r.expected)),
    unexplained: sum(rows.map(r => Math.abs(r.residual) > tolerance ? Math.abs(r.residual) : 0))
  };
  return { version: 1, currency: 'IDR', asOf, tolerance, feeTolerance, summary, rows, orphans, audit };
}
