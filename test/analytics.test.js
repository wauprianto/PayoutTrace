import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reconcile } from '../src/engine.js';
import { estimateProfitability, analyzeProfitability, forecastCashFlow, evaluateCashFlowForecast, reconcileCurrencies } from '../src/analytics.js';

const load = name => JSON.parse(readFileSync(new URL('../examples/analytics/'+name,import.meta.url),'utf8'));
const fixture = () => load('analytics-input.json');
const fxFixture = () => load('multi-currency-input.json');
const id = { market:'M',shop:'S',order_id:'001' };
const order = { ...id,date:'2026-12-01',gross:100000,admin:5000 };
const pay = { ...id,event_id:'p',date:'2026-12-03',kind:'payout',amount:95000,admin:5000 };
const item = { ...id,sku:'A',quantity:2,gross:100000,unit_cost:30000 };
const cutoff = '2026-12-31';

test('complete synthetic profitability reconciles exact product totals and never mutates input',()=>{
  const x=fixture(), report=reconcile(x), original=structuredClone(x);
  assert.equal(analyzeProfitability,estimateProfitability);
  const p=estimateProfitability({report,items:x.items});
  assert.equal(p.complete,true);
  assert.deepEqual([p.summary.orders,p.summary.coveredOrders,p.summary.netExpected,p.summary.netReceived,
    p.summary.cost,p.summary.estimatedContribution],[15,15,1405000,925000,580000,825000]);
  assert.equal(p.products.reduce((a,r)=>a+r.netExpected,0),p.summary.netExpected);
  assert.equal(p.products.reduce((a,r)=>a+r.netReceived,0),p.summary.netReceived);
  assert.equal(p.products.reduce((a,r)=>a+r.estimatedContribution,0),p.summary.estimatedContribution);
  assert.ok(Math.abs(p.summary.contributionMargin-58.718861209964416)<1e-12);
  assert.deepEqual(x,original);
});
test('missing costs, missing lines, refund return evidence and unlinked items gate totals',()=>{
  const x=fixture(), report=reconcile(x);
  const items=x.items.filter(i=>i.order_id!=='P1').map(i=>i.order_id==='P2'?{...i,unit_cost:null}:i.order_id==='REFUND'?{...i,returned_quantity:''}:i);
  items.push({...item,order_id:'ORPHAN'});
  const p=estimateProfitability({report,items});
  assert.equal(p.complete,false);
  assert.equal(p.summary.coveredOrders,12);
  assert.equal(p.summary.blockedOrders,3);
  for(const key of ['netExpected','netReceived','cost','estimatedContribution','contributionMargin'])assert.equal(p.summary[key],null);
  assert.ok(p.summary.coveredCost>0);
  assert.deepEqual(p.blocked.map(x=>x.reason).sort(),['missing_cost','missing_items','missing_refund_returns']);
  assert.equal(p.unlinkedItems.length,1);
  assert.equal(p.productScope,'covered-orders-only');
});
test('proportional integer allocation conserves signed amounts and stable SKU ties',()=>{
  const small={...order,gross:3,admin:1};
  const p={...pay,amount:2,admin:1};
  const report=reconcile({orders:[small],events:[p],asOf:cutoff});
  const lines=['C','A','B'].map(sku=>({...item,sku,quantity:1,gross:1,unit_cost:0}));
  const result=estimateProfitability({report,items:lines});
  assert.deepEqual(result.products.map(x=>[x.sku,x.netExpected,x.netReceived]),[['A',1,1],['B',1,1],['C',0,0]]);
  const refund={...pay,kind:'refund',event_id:'r',amount:3,admin:0};
  const negative=reconcile({orders:[small],events:[p,refund],asOf:cutoff});
  const n=estimateProfitability({report:negative,items:lines.map(x=>({...x,returned_quantity:0}))});
  assert.deepEqual(n.products.map(x=>[x.sku,x.netExpected]),[['A',-1],['B',0],['C',0]]);
  assert.equal(n.summary.estimatedContribution,-1);
  assert.equal(n.summary.contributionMargin,null);
});
test('gross mismatch and signed zero-gross allocation remain blocked',()=>{
  const report=reconcile({orders:[order],events:[pay],asOf:cutoff});
  const mismatch=estimateProfitability({report,items:[{...item,gross:99999}]});
  assert.equal(mismatch.complete,false);assert.equal(mismatch.blocked[0].reason,'gross_mismatch');
  const zero=reconcile({orders:[{...order,gross:0,admin:0}],events:[{...pay,amount:1,admin:0}],asOf:cutoff});
  const blocked=estimateProfitability({report:zero,items:[{...item,gross:0}]});
  assert.equal(blocked.complete,false);assert.equal(blocked.blocked[0].reason,'zero_gross_allocation');
  const zeroClean=reconcile({orders:[{...order,gross:0,admin:0}],events:[],asOf:cutoff});
  const allowed=estimateProfitability({report:zeroClean,items:[{...item,gross:0}]});
  assert.equal(allowed.complete,true);assert.equal(allowed.summary.estimatedContribution,-60000);
});
test('explicit resalable returned quantities change estimated cost, not order entitlement',()=>{
  const refund={...pay,event_id:'r',kind:'refund',amount:20000,admin:0,date:'2026-12-05'};
  const debit={...refund,event_id:'d',kind:'debit',date:'2026-12-06'};
  const report=reconcile({orders:[order],events:[pay,refund,debit],asOf:cutoff});
  const noReturn=estimateProfitability({report,items:[{...item,returned_quantity:0}]});
  const returned=estimateProfitability({report,items:[{...item,returned_quantity:1}]});
  assert.equal(noReturn.summary.netExpected,75000);
  assert.equal(returned.summary.netExpected,75000);
  assert.equal(noReturn.summary.cost,60000);
  assert.equal(returned.summary.cost,30000);
  assert.equal(returned.summary.estimatedContribution,45000);
});
test('profitability rejects malformed or duplicated lines and unsafe aggregate amounts',()=>{
  const report=reconcile({orders:[order],events:[pay],asOf:cutoff});
  for(const bad of [{quantity:0},{quantity:1.1},{gross:-1},{unit_cost:-1},{returned_quantity:3},{sku:'\n'}])
    assert.throws(()=>estimateProfitability({report,items:[{...item,...bad}]}));
  assert.throws(()=>estimateProfitability({report,items:[item,item]}),/Duplicate item/);
  assert.throws(()=>estimateProfitability({report,items:[{...item,unit_cost:Number.MAX_SAFE_INTEGER}]}),/overflow/);
  assert.equal(estimateProfitability({report:reconcile({orders:[],events:[],asOf:cutoff}),items:[]}).complete,false);
});
test('cash flow partitions eligible, overdue, unscheduled, out-of-horizon and excluded balances',()=>{
  const x=fixture(), report=reconcile(x);
  const f=forecastCashFlow({report,dueDates:x.dueDates});
  assert.deepEqual(f.summary,{eligibleOrders:5,scheduledOrders:1,estimatedOrders:1,overdueOrders:1,unscheduledOrders:1,
    beyondHorizonOrders:1,excludedOrders:1,eligibleBalance:475000,scheduledBalance:95000,estimatedBalance:114000,
    overdueBalance:76000,unscheduledBalance:95000,beyondHorizonBalance:95000,excludedBalance:5000});
  assert.equal(f.horizonEnd,'2027-01-30');
  assert.equal(f.days.find(d=>d.date==='2027-01-01').estimated,114000);
  assert.equal(f.days.find(d=>d.date==='2027-01-03').scheduled,95000);
  assert.equal(f.days.reduce((a,d)=>a+d.total,0),209000);
  assert.equal(f.summary.scheduledBalance+f.summary.estimatedBalance+f.summary.overdueBalance+
    f.summary.unscheduledBalance+f.summary.beyondHorizonBalance,f.summary.eligibleBalance);
  assert.equal(f.details.find(d=>d.order_id==='P3').status,'overdue');
  assert.equal(f.details.find(d=>d.order_id==='P4').method,null);
});
test('no history without explicit fallback never fabricates scheduled receipts',()=>{
  const report=reconcile({orders:[{...order,date:cutoff}],events:[],asOf:cutoff});
  const noHistory=forecastCashFlow({report});
  assert.equal(noHistory.summary.unscheduledBalance,95000);
  assert.equal(noHistory.days.reduce((a,d)=>a+d.total,0),0);
  const assumption=forecastCashFlow({report,fallbackDelayDays:7});
  assert.equal(assumption.details[0].method,'fallback_assumption');
  assert.equal(assumption.details[0].date,'2027-01-07');
  assert.equal(assumption.summary.estimatedBalance,95000);
  const explicit=forecastCashFlow({report,dueDates:[{...id,due_date:'2027-01-02'}],fallbackDelayDays:7});
  assert.equal(explicit.details[0].method,'explicit');
  assert.equal(explicit.summary.scheduledBalance,95000);
});
test('forecast requires cutoff and rejects conflicting, impossible or pre-order due dates',()=>{
  const report=reconcile({orders:[order],events:[],asOf:cutoff});
  const d={...id,due_date:'2027-01-01'};
  assert.throws(()=>forecastCashFlow({report,dueDates:[d,d]}),/Duplicate due date/);
  assert.throws(()=>forecastCashFlow({report,dueDates:[{...d,due_date:'2026-11-01'}]}),/earlier/);
  assert.throws(()=>forecastCashFlow({report,dueDates:[{...d,due_date:'2027-02-29'}]}),/Invalid due_date/);
  assert.throws(()=>forecastCashFlow({report,dueDates:[{...d,order_id:'missing'}]}),/without report order/);
  assert.throws(()=>forecastCashFlow({report,horizonDays:0}),/horizonDays/);
  assert.throws(()=>forecastCashFlow({report:reconcile({orders:[order],events:[]})}),/explicit report cutoff/);
});
test('retrospective model and baseline are compared on exactly the same past-only cases',()=>{
  const x=fixture(), report=reconcile(x);
  const e=evaluateCashFlowForecast({report,baselineDelayDays:7,minHistory:3});
  assert.equal(e.eligibleHistory,8);
  assert.equal(e.evaluatedOrders,5);
  assert.equal(e.skippedInsufficientHistory,3);
  assert.deepEqual(e.metrics,{meanAbsoluteErrorDays:0.6,baselineMeanAbsoluteErrorDays:4.4,
    meanErrorDays:-0.6,baselineMeanErrorDays:4.4,modelWins:5,baselineWins:0,ties:0});
  for(const p of e.predictions) assert.ok(p.trainingCount>=3);
  const none=evaluateCashFlowForecast({report,minHistory:100});
  assert.equal(none.evaluatedOrders,0);
  assert.equal(none.metrics.meanAbsoluteErrorDays,null);
  assert.equal(none.metrics.baselineMeanAbsoluteErrorDays,null);
});
test('evaluation excludes same-day and future-settled records from each prediction',()=>{
  const orders=[['a','2026-12-01'],['b','2026-12-03'],['c','2026-12-04'],['d','2026-12-05']]
    .map(([order_id,date])=>({...order,order_id,date}));
  const events=[['a','2026-12-04'],['b','2026-12-03'],['c','2026-12-05'],['d','2026-12-07']]
    .map(([order_id,date])=>({...pay,order_id,event_id:order_id,date}));
  const report=reconcile({orders,events,asOf:cutoff});
  const e=evaluateCashFlowForecast({report,minHistory:1});
  assert.deepEqual(e.predictions.map(p=>[p.order_id,p.trainingCount,p.predictedDelayDays]),[['c',1,0],['d',2,2]]);
});
test('currency ledger explicitly isolates IDR and USD and reports cross-currency orphan',()=>{
  const x=fxFixture(), result=reconcileCurrencies(x);
  assert.deepEqual(result.ledgers.map(l=>[l.currency,l.scale,l.report.summary.actual]),[['IDR',0,95000],['USD',2,9500]]);
  assert.equal(result.ledgers[0].report.currency,'IDR');assert.equal(result.ledgers[1].report.currency,'USD');
  assert.equal(result.ledgers[1].report.summary.orphanEvents,1);
  assert.equal(result.currencyConflicts.length,1);
  assert.deepEqual(result.currencyConflicts[0].orderCurrencies,['IDR']);
  assert.equal(result.fxView.rows.find(r=>r.currency==='USD').converted.actual,1520000);
  assert.equal(result.fxView.rows.find(r=>r.currency==='IDR').converted.actual,95000);
  assert.equal(Object.hasOwn(result,'summary'),false);
  assert.equal(Object.hasOwn(result.fxView,'total'),false);
  // The original engine remains IDR-only.
  assert.throws(()=>reconcile({orders:x.orders,events:x.events,asOf:x.asOf}),/IDR only/);
});
test('same order and event IDs in two currencies remain separate, without collision or netting',()=>{
  const orders=['IDR','USD'].map(currency=>({...order,currency}));
  const events=['IDR','USD'].map(currency=>({...pay,currency}));
  const result=reconcileCurrencies({orders,events,currencyScales:{IDR:0,USD:2},asOf:cutoff});
  assert.equal(result.ledgers.length,2);
  assert.ok(result.ledgers.every(l=>l.report.summary.matched===1 && l.report.summary.orphanEvents===0));
  assert.equal(result.currencyConflicts.length,0);
  assert.equal(result.fxView,null);
});
test('FX exact minor-unit rounding is half-away from zero, without aggregating translated ledgers',()=>{
  const small={...order,currency:'USD',gross:1,admin:0};
  const p={...pay,currency:'USD',amount:2,admin:0};
  const r={...pay,currency:'USD',event_id:'r',kind:'refund',admin:0,amount:2};
  const d={...pay,currency:'USD',event_id:'d',kind:'debit',admin:0,amount:3};
  const result=reconcileCurrencies({orders:[small],events:[p,r,d],currencyScales:{USD:2,IDR:0},asOf:cutoff,
    fx:{baseCurrency:'IDR',baseScale:0,rates:{USD:{numerator:50,denominator:1,date:cutoff,source:'synthetic'}}}});
  const values=result.fxView.rows[0].converted;
  assert.equal(values.gross,1);
  assert.equal(values.expected,-1);
  assert.equal(values.actual,-1);
  assert.equal(values.refunded,1);
});
test('currency requires explicit code/scale, safe integer minor amounts and dated complete FX assumptions',()=>{
  for(const bad of [
    {orders:[order],events:[]},
    {orders:[{...order,currency:'usd'}],events:[]},
    {orders:[{...order,currency:'USD'}],events:[]},
    {orders:[{...order,currency:'USD',gross:1.2}],events:[],currencyScales:{USD:2}},
    {orders:[{...order,currency:'IDR'}],events:[],currencyScales:{IDR:2}}
  ])assert.throws(()=>reconcileCurrencies({...bad,asOf:cutoff}));
  const x=fxFixture();
  assert.throws(()=>reconcileCurrencies({...x,fx:{...x.fx,rates:{}}}),/rate required/);
  assert.throws(()=>reconcileCurrencies({...x,fx:{...x.fx,rates:{USD:{...x.fx.rates.USD,date:'2027-01-01'}}}}),/exceeds/);
  assert.throws(()=>reconcileCurrencies({...x,fx:{...x.fx,rates:{USD:{...x.fx.rates.USD,denominator:0}}}}),/positive/);
  assert.throws(()=>reconcileCurrencies({...x,fx:{...x.fx,baseScale:2}}),/conflicts/);
  assert.throws(()=>reconcileCurrencies({...x,asOf:undefined}),/explicit reconciliation cutoff/);
});
test('IDR-only wrapper yields same unchanged core report for otherwise identical inputs',()=>{
  const original=reconcile({orders:[order],events:[pay],asOf:cutoff});
  const wrapped=reconcileCurrencies({orders:[{...order,currency:'IDR'}],events:[{...pay,currency:'IDR'}],asOf:cutoff});
  assert.deepEqual(wrapped.ledgers[0].report,original);
});
