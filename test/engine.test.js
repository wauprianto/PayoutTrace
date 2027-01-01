import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, demoData } from '../src/index.js';
const id = { market: 'Pasar', shop: 'A', order_id: '004' };
const order = { ...id, date: '2026-12-30', gross: 100000, admin: 3000, service: 2000 };
const pay = { ...id, event_id: 'p', date: '2026-12-31', kind: 'payout', amount: 95000, admin: 3000, service: 2000 };
const refund = { ...id, event_id: 'r', date: '2027-01-05', kind: 'refund', amount: 18000 };
const debit = { ...refund, date: '2027-01-07', event_id: 'd', kind: 'debit' };
const run = (events, options = {}) => reconcile({orders:[order],events,...options});
test('exact IDR match is pure, including IDs with leading zeroes', () => {
  const result = run([pay]);
  assert.equal(result.summary.matched,1);
  assert.equal(result.rows[0].order_id,'004');
  assert.equal(result.rows[0].delta,0);
  assert.equal(pay.source,undefined);
});
test('split payments do not imply a double payout, even with equal amounts', () => {
  const half={...pay,amount:47500,admin:1500,service:1000};
  assert.equal(run([half,{...half,event_id:'p2'}]).summary.matched,1);
});
test('same payment ID is deduplicated, distinct excess payment is flagged', () => {
  const data=run([pay,{...pay,source:'second'}, {...pay,event_id:'p2',admin:0,service:0}]);
  assert.equal(data.summary.doublePayout,1);
  assert.equal(data.summary.replayedRows,1);
  assert.equal(data.summary.unexplained,95000);
  assert.equal(data.rows[0].events.length,2);
});
test('duplicate order rows are collapsed, conflicting IDs abort', () => {
  assert.equal(run([pay],{orders:[order,order]}).summary.orders,1);
  assert.throws(()=>run([pay],{orders:[order,{...order,gross:1}]}),/Conflicting/);
  assert.throws(()=>run([pay,{...pay,order_id:'new-order'}]),/Conflicting/);
  assert.throws(()=>run([pay,{...pay,amount:1}]),/Conflicting/);
});
test('IDs are scoped to exact shop and marketplace', () => {
  const result=run([pay,{...pay,shop:'B'},{...pay,market:'X'},{...pay,order_id:'4',event_id:'px'}],
    {orders:[order,{...order,shop:'B'},{...order,market:'X'}]});
  assert.equal(result.summary.matched,3);
  assert.equal(result.orphans.length,1);
  assert.equal(result.summary.actual,285000);
});
test('cross-year refunds, partial clawback, inclusive cutoff and stable ordering', () => {
  const events=[debit,refund,pay];
  const dec=run(events,{asOf:'2026-12-31'});
  assert.equal(dec.summary.crossPeriod,0);
  assert.equal(dec.audit.futureEvents,2);
  assert.equal(dec.summary.matched,1);
  assert.equal(run(events,{asOf:'2027-01-05'}).summary.unexplained,18000);
  const jan=run(events);
  assert.equal(jan.summary.crossPeriod,1);
  assert.equal(jan.summary.actual,77000);
  assert.equal(jan.summary.expected,77000);
  assert.equal(jan.summary.unexplained,0);
  assert.deepEqual(jan.rows[0].events.map(e=>e.event_id),['p','r','d']);
});
test('payout net of refund does not require a separate debit', () => {
  assert.equal(run([refund,{...pay,amount:77000}]).summary.matched,1);
});
test('fully refunded before payout is closed when there are no fees', () => {
  const result=run([{...refund,amount:100000}],{orders:[{...order,admin:0,service:0}]});
  assert.equal(result.summary.matched,1);assert.equal(result.summary.unpaid,0);
});
test('missing settlement is outstanding, no fee anomaly or unexplained difference', () => {
  const s=run([]).summary;
  assert.equal(s.outstanding,95000);assert.equal(s.unpaid,1);
  assert.equal(s.unexplained,0);assert.equal(s.feeReview,0);
});
test('fee-only difference and offsetting components are visible', () => {
  const s=run([{...pay,amount:93000,admin:5000}]).summary;
  assert.equal(s.feeReview,1);assert.equal(s.unexplained,0);assert.equal(s.delta,-2000);
  const offset=run([{...pay,admin:5000,service:0}]).summary;
  assert.equal(offset.feeReview,1);assert.equal(offset.delta,0);
});
test('boundary tolerances include equality, aggregate net variance remains visible', () => {
  assert.equal(run([{...pay,amount:94999}],{tolerance:1}).summary.matched,1);
  assert.equal(run([{...pay,amount:94998,admin:3002}],{feeTolerance:2}).rows[0].status,'net_review');
  assert.equal(run([{...pay,amount:94998,admin:3002}],{feeTolerance:2,tolerance:2}).summary.matched,1);
});
test('opposite residuals cannot cancel each other in absolute unexplained total', () => {
  const s=run([{...pay,amount:90000},{...pay,order_id:'5',event_id:'b',amount:100000}],
    {orders:[order,{...order,order_id:'5'}]}).summary;
  assert.equal(s.delta,0);assert.equal(s.unexplained,10000);
});
test('unlinked events, future orders and pre-order events are separated', () => {
  assert.equal(run([pay],{orders:[]}).summary.orphanEvents,1);
  assert.equal(run([pay],{asOf:'2026-12-29'}).audit.futureOrders,1);
  assert.ok(run([{...pay,date:'2026-12-29'}]).rows[0].flags.includes('early_event'));
  assert.ok(run([{...refund,amount:120000}]).rows[0].flags.includes('excess_refund'));
});
test('malformed input fails closed, including impossible dates, unsafe and fractional amounts', () => {
  for(const bad of [{amount:0,admin:0,service:0},{amount:-1},{amount:0.4},{amount:'1e3'},{amount:1e20},{amount:null},
     {order_id:42},{shop:' '},{date:'2025-02-29'},{kind:'transfer'},{currency:'USD'},{kind:'debit'}]) {
    assert.throws(()=>run([{...pay,...bad}]));
  }
  assert.throws(()=>run([pay],{asOf:'2026-02-31'}));
  assert.throws(()=>run([pay],{feeTolerance:-1}));
  assert.throws(()=>run([{...pay,amount:Number.MAX_SAFE_INTEGER},{...pay,event_id:'X'}]),/overflow/);
});
test('synthetic full-scale simulation is reproducible from input rows', () => {
  const {summary:s,rows}=reconcile(demoData());
  assert.deepEqual([s.orders,s.unpaid,s.feeReview,s.doublePayout,s.unexplained],[12450,127,43,12,3750000]);
  assert.equal(s.crossPeriod,64);assert.equal(s.refunds,100);
  assert.equal(rows.filter(r=>r.flags.includes('short')).length,13);
  assert.equal(s.matched,12255);
});
