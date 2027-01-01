import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { amount, validDate, reconcile, readReport, csv, parseCSV } from '../src/index.js';

const MAX = Number.MAX_SAFE_INTEGER;
const id = { market: 'Example', shop: 'A', order_id: '001' };
const order = { ...id, date: '2026-12-30', gross: 100000 };
const line = { ...id, event_id: 'p', date: '2026-12-31', kind: 'payout', amount: 1 };
const run = (orders, events) => reconcile({ orders, events });

test('signed fee accumulation is exact regardless of order, including cancellation beyond MAX', () => {
  const lines = [
    { ...line, event_id: 'a', amount: 0, admin: MAX },
    { ...line, event_id: 'b', amount: 0, admin: 1 },
    { ...line, event_id: 'c', amount: 0, admin: -1 },
  ];
  const orders = [{ ...order, gross:MAX }];
  const a = run(orders, lines), b = run(orders, [...lines].reverse());
  assert.equal(a.rows[0].chargedFees, MAX);
  assert.equal(a.summary.unexplained, 0);
  assert.deepEqual(a.summary, b.summary);
});

test('safe final residual after signed fee delta intermediate overflow', () => {
  const result = run([{ ...order, gross: MAX, service: 1 }], [{ ...line, admin: -MAX, amount: MAX }]);
  assert.equal(result.rows[0].delta, 1);
  assert.equal(result.rows[0].residual, -MAX);
  assert.equal(result.summary.unexplained, MAX);
});

test('duplicate detection compares exact integers without requiring a representable predicate', () => {
  const result = run([{ ...order, gross: 0, admin: MAX }], [
    { ...line, event_id: 'p1', amount: MAX - 1, admin: MAX },
    { ...line, event_id: 'p2', amount: 1 },
    { ...line, event_id: 'd', kind: 'debit', amount: MAX },
  ]);
  assert.ok(result.rows[0].flags.includes('double_payout'));
  assert.equal(result.rows[0].actual, 0);
  assert.equal(result.summary.unexplained, MAX);
});

test('a final amount beyond the common safe integer contract fails closed', () => {
  assert.throws(() => run([{ ...order, gross: MAX }], [
    { ...line, event_id:'a', amount:0, admin:MAX },
    { ...line, event_id:'b', amount:0, admin:1 }
  ]), /overflow/);
  assert.throws(() => run([{ ...order, gross: MAX }, { ...order, order_id: 'x' }], []), /overflow/);
});

test('sparse arrays and Gregorian year zero are rejected; negative zero canonicalized', () => {
  assert.throws(() => run(new Array(1), []), /invalid row/);
  assert.throws(() => run([order], new Array(1)), /invalid row/);
  assert.throws(() => run([[]], []), /invalid row/);
  assert.equal(validDate('0000-01-01'), false);
  assert.equal(validDate('0001-01-01'), true);
  assert.equal(Object.is(amount('-0'), 0), true);
});

test('malformed mappings cannot fabricate IDs, amounts, date validity, or overlap headers', () => {
  const text = JSON.stringify([order]);
  for (const profile of [
    { orders: [] }, { map: null }, { map: { gross: 123 } },
    { map: { gross: 'date' } }, { defaults: { order_id: 'constant' } },
    { defaults: { gross: 100 } }, { defaults: { admin: 100 } },
    { defaults: { market: {} } }, { kinds: { Unknown: 'typo' } }, { delimiter: 'x' }
  ]) assert.throws(() => readReport(text,'orders',profile));
  assert.throws(()=>readReport(JSON.stringify([{ ...order, date:'2026-12-30 29:00:00' }]),'orders',{date:'datetime'}), /date/);
  assert.throws(()=>readReport(JSON.stringify([{ ...order, date:'2026-12-30 24:00:00' }]),'orders',{date:'datetime'}), /date/);
  assert.throws(()=>readReport(JSON.stringify([{ ...order, date:'2026-02-30' }]),'orders'), /date/);
  assert.equal(readReport('\uFEFF' + text,'orders')[0].order_id, '001');
  assert.equal(readReport(JSON.stringify([{ ...order, date:'2026-12-30 23:59:59' }]),'orders',{date:'datetime'})[0].date,'2026-12-30');
});

test('CSV output protects control-led and fullwidth formula-like strings, leaves numeric IDR untouched', () => {
  const values = ['\tfoo','\nfoo','\rfoo','＝2+2',' ＋1',' @foo', -50, '+1', '001'];
  const decoded = parseCSV(csv(values.map(value=>({value})), ['value'])).records.map(r=>r.value);
  assert.deepEqual(decoded, ["'\tfoo","'\nfoo","'\rfoo","'＝2+2","' ＋1","' @foo", '-50', "'+1", '001']);
});

test('three versioned illustrative marketplace profiles produce identical reconciliation summaries', () => {
  const expected = {
    orders:3, matched:1, unpaid:1, feeReview:1, doublePayout:0, refunds:1, crossPeriod:1,
    replayedRows:1, orphanEvents:1, gross:205000, expected:181000, actual:130000, delta:-51000,
    refunded:18000, outstanding:49000, unexplained:1000
  };
  for (const profile of ['shopee-example-v1','tiktok-shop-example-v1','tokopedia-example-v1']) {
    const load=role=>readReport(readFileSync(new URL('../examples/marketplaces/'+profile+'-'+role+'.csv',import.meta.url),'utf8'),role,profile);
    const report = reconcile({ orders:load('orders'), events:load('events'),asOf:'2027-01-07' });
    assert.deepEqual(report.summary,expected, profile);
    assert.equal(report.rows[0].order_id,'0004');
    assert.equal(report.rows[0].crossPeriod,true);
    assert.deepEqual(report.rows[2].flags,['fee_review','short']);
    assert.equal(report.orphans[0].amount,12345);
  }
});

test('JSON import rejects duplicate decoded keys and rounded-away fractional currency literals', () => {
  const base = '[{"market":"A","shop":"B","order_id":"001","date":"2026-01-01","gross":VALUE}]';
  for (const token of ['1.00000000000000001','9007199254740991.1','1e-9999','12e-1','9007199254740992']) {
    assert.throws(()=>readReport(base.replace('VALUE',token),'orders'), /exact IDR/);
  }
  for (const token of ['1.0','1e3','120e-1','0e-9999','9007199254740991.0']) {
    assert.equal(readReport(base.replace('VALUE',token),'orders')[0].gross,Number(token)||0);
  }
  assert.throws(()=>readReport(base.replace('VALUE','1,"gross":2'),'orders'),/Duplicate JSON key/);
  assert.throws(()=>readReport(base.replace('VALUE','1,"g\\u0072oss":2'),'orders'),/Duplicate JSON key/);
  assert.throws(()=>readReport(base.replace('VALUE','1,"extra":{"x":1,"x":2}'),'orders'),/Duplicate JSON key/);
  assert.equal(readReport(base.replace('VALUE','1,"extra":{"fraction":1.25,"note":"\\\"{\\\"gross\\\":1.2}"}'),'orders')[0].gross,1);
  assert.throws(()=>readReport(base.replace('"gross":VALUE','"mapped":1.00000000000000001'),'orders',{map:{gross:'mapped'}}),/exact IDR/);
});
