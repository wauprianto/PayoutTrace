// Independently generated accounting cases: expected outcomes are determined
// by fixture construction rather than computed with the production engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../src/index.js';

function fixtures() {
  const orders = [], events = [];
  const expected = {orders:0, matched:0, unpaid:0, feeReview:0, doublePayout:0, refunds:0,
    crossPeriod:0, replayedRows:0, orphanEvents:0, gross:0, expected:0, actual:0,
    delta:0, refunded:0, outstanding:0, unexplained:0};
  let state = 9313;
  const next = max => ((state = (Math.imul(state,1664525)+1013904223) >>> 0) % max);
  for (let i=0;i<600;i++) {
    const key={market:'Synthetic',shop:String(i%3),order_id:'00'+i};
    const gross=50000+next(100000),fee=1000+next(4000);
    // Six controlled scenarios per 6 records.
    const kind=i%6;
    const refund=(kind===1||kind===5)?10000:0;
    const seller=gross-fee-refund;
    let received=seller, feeCharged=fee;
    if(kind===2) received=0;
    if(kind===3) received=seller-2500;
    if(kind===4) {received=seller-1000;feeCharged+=1000;}
    if(kind===5) received=seller+3000;
    orders.push({...key,date:'2026-11-20',gross,admin:fee,source:'synthetic-orders:'+i});
    if(refund) events.push({...key,event_id:'refund-'+i,date:'2026-12-02',kind:'refund',amount:refund,source:'synthetic-refunds:'+i});
    if(kind!==2) events.push({...key,event_id:'pay-'+i,date:'2026-12-05',kind:'payout',amount:received,admin:feeCharged,source:'synthetic-payouts:'+i});
    expected.orders++;
    if(kind===0||kind===1) expected.matched++;
    if(kind===2) {expected.unpaid++;expected.outstanding+=seller;}
    if(kind===4) expected.feeReview++;
    if(refund){expected.refunds++;expected.crossPeriod++;}
    if(kind===3) expected.unexplained+=2500;
    if(kind===5) expected.unexplained+=3000;
    expected.gross+=gross;expected.expected+=seller;expected.actual+=received;
    expected.delta+=received-seller;expected.refunded+=refund;
  }
  return {orders,events,expected};
}

test('independently constructed 600-order accounting oracle, six scenarios and cross-period refunds', () => {
  const {orders,events,expected}=fixtures();
  const r=reconcile({orders,events,asOf:'2026-12-31'});
  assert.deepEqual(r.summary,expected);
  const reordered=reconcile({orders:[...orders].reverse(),events:[...events].reverse(),asOf:'2026-12-31'});
  assert.deepEqual(reordered.summary,expected);
  const originalRows=new Map(r.rows.map(row=>[row.shop+'|'+row.order_id,row]));
  for(const row of reordered.rows) assert.deepEqual(row,originalRows.get(row.shop+'|'+row.order_id));
});

test('re-import replay never increases monetary totals; an earlier inclusive cutoff excludes subsequent settlements',()=>{
  const {orders,events,expected}=fixtures();
  const repeat=reconcile({orders,events:[...events,...events],asOf:'2026-12-31'});
  assert.deepEqual(repeat.summary,{...expected,replayedRows:events.length});
  const earlier=reconcile({orders,events,asOf:'2026-11-30'});
  assert.equal(earlier.summary.unpaid,600);
  assert.equal(earlier.summary.actual,0);
  assert.equal(earlier.summary.unexplained,0);
  assert.equal(earlier.summary.refunded,0);
  assert.equal(earlier.audit.futureEvents,events.length);
});
