import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { bankReconcile, computeFeeSchedule, trackSettlement, parseFinanceJSON, financeDemoData, marketplaceAdapterEvidence } from '../src/finance.js';
import { reconcile } from '../src/index.js';

const MAX=Number.MAX_SAFE_INTEGER;
const scope={market:'Synthetic',shop:'S',bank_account:'BANK'};
const tr=(transfer_id,amount,reference=null,date='2027-01-05',extras={})=>({...scope,transfer_id,amount,reference,date,...extras});
const br=(bank_id,amount,reference=null,date='2027-01-06',extras={})=>({...scope,bank_id,amount,reference,date,...extras});
const bank=(transfers,bankRecords,opts={})=>bankReconcile({transfers,bankRecords,asOf:'2027-01-20',...opts});
const feeScope={market:scope.market,shop:scope.shop};
const fo=(order_id,gross,date='2027-01-05',extras={})=>({...feeScope,order_id,gross,date,...extras});
const fr=(rule_id,component,rate_bps=0,fixed_amount=0,extras={})=>({...feeScope,rule_id,component,rate_bps,fixed_amount,
  valid_from:'2027-01-01',valid_to:null,...extras});
const zeros=()=>['admin','service','shipping','other'].map(x=>fr(x,x));
const fees=(orders,rules,opts={})=>computeFeeSchedule({orders,rules,...opts});
const sch=(settlement_id,expected_amount,expected_date='2027-01-05',extras={})=>({...scope,settlement_id,expected_amount,expected_date,...extras});
const track=(schedules,transfers,opts={})=>trackSettlement({schedules,transfers,asOf:'2027-01-20',...opts});
const settle=(id,amount,settlement_id,date='2027-01-05',extras={})=>tr(id,amount,null,date,{settlement_id,...extras});

test('independent synthetic demo: totals, confirmed/candidate distinction, fee boundaries and settlement statuses',()=>{
  const demo=financeDemoData();
  assert.deepEqual(parseFinanceJSON(readFileSync(new URL('../examples/finance/demo.json',import.meta.url),'utf8')),demo);
  const original=JSON.stringify(demo);
  const b=bankReconcile(demo.bank), f=computeFeeSchedule(demo.fees), s=trackSettlement(demo.settlements);
  assert.equal(JSON.stringify(demo),original,'finance inputs remain untouched');
  assert.deepEqual(b.summary,{transfers:6,bankRecords:6,matched:2,matchedWithTolerance:0,candidates:1,ambiguous:1,
    amountMismatch:1,dateMismatch:0,missingBank:1,unmatchedBank:4,transferNet:217000,bankNet:206000,
    matchedTransferNet:77000,matchedBankNet:77000,matchedVariance:0,unmatchedTransferNet:140000,unallocatedBankNet:129000});
  assert.deepEqual(f.rows.map(r=>r.plannedFees),[5000,6000,null,2004]);
  assert.deepEqual(f.summary,{orders:4,calculated:2,missingRule:1,feeExceedsGross:1,totalPlannedFees:11000,totalNetBeforeRefund:189000});
  assert.deepEqual(s.rows.map(r=>r.status),['settled','partial_overdue','overdue','due','upcoming','overpaid','settled']);
  assert.deepEqual(s.summary,{schedules:7,upcoming:1,due:1,overdue:1,partial:0,partialOverdue:1,settled:2,settledWithTolerance:0,
    overpaid:1,directionMismatch:0,unassignedTransfers:1,expectedNet:227000,receivedNet:109000,outstandingNet:120000,unassignedNet:5000});
});

test('exact unique scoped shared reference confirms; different market/shop/account cannot confirm',()=>{
  const result=bank([tr('01',100,'Ref')],[
    br('0001',100,'Ref'),br('0002',100,'Ref','2027-01-06',{shop:'Other'}),
    br('0003',100,'Ref','2027-01-06',{market:'Other'}),br('0001',100,'Ref','2027-01-06',{bank_account:'Other'})
  ]);
  assert.equal(result.summary.matched,1);
  assert.equal(result.rows[0].bankRecord.bank_id,'0001');
  assert.equal(result.rows[0].lagDays,1);
  assert.equal(result.summary.unmatchedBank,3);
  assert.equal(result.summary.unallocatedBankNet,300);
});

test('a physical bank line or scoped marketplace transfer cannot be assigned twice to different shops/accounts',()=>{
  const t=tr('a',100,'R');
  const b=br('line',100,'R');
  assert.throws(()=>bank([t],[b,{...b,shop:'OTHER'}]),/conflicting/);
  assert.throws(()=>bank([t],[b,{...b,market:'OTHER'}]),/conflicting/);
  assert.throws(()=>bank([t,{...t,bank_account:'OTHER'}],[b]),/conflicting/);
  assert.throws(()=>track([sch('S1',100),sch('S1',100,'2027-01-05',{bank_account:'OTHER'})],[]),/conflicting/);
  assert.throws(()=>track([sch('S1',100)],[{...t,settlement_id:'S1'},{...t,bank_account:'OTHER'}]),/conflicting/);
  // Independent physical accounts may each have their own identical local line number.
  assert.equal(bank([t],[b,{...b,bank_account:'OTHER'}]).summary.matched,1);
});

test('reference duplicates are ambiguous even if only one amount would fit; no weak takeover',()=>{
  const result=bank([tr('a',40,'SAME'),tr('b',90,'SAME'),tr('c',40)],[
    br('one',40,'SAME'),br('two',90,'SAME'),br('three',90,'OTHER')
  ]);
  assert.deepEqual(result.rows.map(r=>r.status),['ambiguous','ambiguous','missing_bank']);
  assert.equal(result.rows[0].candidateCount,2);
  assert.equal(result.summary.matched,0);
  assert.equal(result.summary.unmatchedBank,3);
});

test('weak exact amount and date is only a candidate when both sides have unique candidates',()=>{
  const unique=bank([tr('a',100)],[br('b',100)]);
  assert.equal(unique.rows[0].status,'candidate');
  assert.equal(unique.summary.matched,0);
  assert.equal(unique.unmatchedBank[0].status,'candidate');
  const s2=bank([tr('a',100),tr('b',100)],[br('c',100)]);
  assert.deepEqual(s2.rows.map(r=>r.status),['ambiguous','ambiguous']);
  assert.equal(s2.unmatchedBank[0].status,'ambiguous');
  const s3=bank([tr('a',100)],[br('b',100),br('c',100)]);
  assert.equal(s3.rows[0].status,'ambiguous');
  assert.equal(s3.rows[0].candidateCount,2);
  assert.deepEqual(s3.unmatchedBank.map(r=>r.status),['ambiguous','ambiguous']);
  const explicitConflict=bank([tr('a',100,'REF-A')],[br('b',100,'REF-B')]);
  assert.equal(explicitConflict.rows[0].status,'missing_bank');
  assert.equal(explicitConflict.unmatchedBank[0].status,'unmatched');
});

test('amount/date tolerances are explicit; signed debit cannot match opposite cash direction',()=>{
  const result=bank([tr('a',100,'A'),tr('b',100,'B'),tr('c',-10,'C'),tr('d',100,'D'),tr('e',100,'E')],[
    br('a',101,'A'),br('b',100,'B','2027-01-13'),br('c',10,'C'),
    br('d',100,'D','2027-01-04'),br('e',100,'E','2027-01-12')
  ],{amountTolerance:1,maxLagDays:7,maxEarlyDays:0});
  assert.deepEqual(result.rows.map(r=>r.status),['matched_with_tolerance','date_mismatch','amount_mismatch','date_mismatch','matched']);
  assert.equal(result.summary.matched,2);
  assert.equal(result.summary.matchedWithTolerance,1);
  assert.equal(result.summary.matchedVariance,1);
  assert.equal(bank([tr('a',100,'A')],[br('a',100,'A','2027-01-04')],{maxEarlyDays:1}).rows[0].status,'matched');
  // Weak candidates do not use monetary tolerance.
  assert.equal(bank([tr('a',100)],[br('b',101)],{amountTolerance:1}).rows[0].status,'missing_bank');
  assert.equal(bank([tr('a',-10,'A')],[br('b',10,'A')],{amountTolerance:20}).rows[0].status,'amount_mismatch');
});

test('asOf inclusive, exact replay deduplicated, conflicting duplicate rejected even beyond cutoff',()=>{
  const a=tr('a',10,'A','2027-01-05'),b=br('a',10,'A','2027-01-05');
  const r=bank([a,{...a},tr('future',10,'B','2027-01-06')],
    [b,{...b},br('future',10,'B','2027-01-06')],{asOf:'2027-01-05'});
  assert.deepEqual(r.audit,{replayedTransfers:1,replayedBankRecords:1,futureTransfers:1,futureBankRecords:1});
  assert.equal(r.summary.matched,1);
  assert.throws(()=>bank([a,{...a,date:'2027-01-06'}],[b],{asOf:'2027-01-05'}),/conflicting/);
  assert.throws(()=>bank([a],[b,{...b,amount:11}]),/conflicting/);
});

test('exact arithmetic handles signed cancellation around safe bound; final overflow fails closed',()=>{
  const transfers=[tr('a',MAX,'A'),tr('b',1,'B'),tr('c',-MAX,'C')];
  const bankRecords=[br('a',MAX,'A'),br('b',1,'B'),br('c',-MAX,'C')];
  const result=bank(transfers,bankRecords);
  assert.equal(result.summary.transferNet,1);
  assert.equal(result.summary.matchedBankNet,1);
  assert.equal(result.summary.matchedVariance,0);
  assert.deepEqual(result.summary,bank([...transfers].reverse(),[...bankRecords].reverse()).summary);
  assert.throws(()=>bank(transfers.slice(0,2),bankRecords.slice(0,2)),/overflow/);
  assert.throws(()=>bank([tr('a',MAX,'A')],[br('b',-MAX,'A')]),/overflow/);
});

test('large repeated amount groups classify ambiguity without greedy or cartesian matching',()=>{
  const n=2000;
  const result=bank(Array.from({length:n},(_,i)=>tr('t'+i,100)),Array.from({length:n},(_,i)=>br('b'+i,100)));
  assert.equal(result.summary.ambiguous,n);
  assert.equal(result.summary.matched,0);
  assert.equal(result.rows[0].candidateCount,n);
  assert.equal(result.unmatchedBank.length,n);
  assert.ok(result.unmatchedBank.every(r=>r.status==='ambiguous'));
});

test('fee effective endpoints inclusive, exact half-up basis points and independent clamps',()=>{
  const rules=[
    fr('new','admin',5000,0,{valid_from:'2027-01-02'}),
    fr('old','admin',2500,0,{valid_from:'2026-01-01',valid_to:'2027-01-01'}),
    fr('service','service',0,5,{valid_from:'2026-01-01',max_fee:2}),
    fr('shipping','shipping',0,0,{valid_from:'2026-01-01',min_fee:1}),
    fr('other','other',0,0,{valid_from:'2026-01-01',max_fee:0})
  ];
  const result=fees([fo('old',10,'2027-01-01'),fo('new',11,'2027-01-02')],rules);
  assert.deepEqual(result.rows.map(r=>r.planned),[
    {admin:3,service:2,shipping:1,other:0},{admin:6,service:2,shipping:1,other:0}
  ]);
  assert.equal(result.summary.totalPlannedFees,15);
  assert.deepEqual(result.rows.map(r=>r.components[0].rule_id),['old','new']);
});

test('fee rule overlap, gaps, absent scope, inconsistent rule bounds and duplicate IDs rejected or flagged',()=>{
  const rules=zeros();
  assert.throws(()=>fees([], [...rules,fr('extra','admin',0,0,{valid_from:'2027-03-01'})]),/overlapping/);
  assert.throws(()=>fees([], [...rules,{...rules[0]}]),/duplicate/);
  assert.throws(()=>fees([], [fr('A','admin',0,0,{min_fee:10,max_fee:9})]),/bounds/);
  assert.throws(()=>fees([], [fr('A','admin',10001,0)]),/maximum/);
  assert.throws(()=>fees([], [fr('A','admin',0,0,{valid_to:'2026-01-01'})]),/reversed/);
  const r=fees([fo('missing',10),fo('scope',10,'2027-01-05',{shop:'OTHER'})],rules.slice(0,-1));
  assert.equal(r.summary.missingRule,2);
  assert.deepEqual(r.rows[0].missingComponents,['other']);
  assert.equal(r.rows[0].planned,null);
  assert.equal(r.rows[0].plannedFees,null);
  assert.equal(r.rows[1].components.length,0);
});

test('fee arithmetic at safe bounds and impossible fee exclusion',()=>{
  const rules=zeros().map((r,i)=>i===0?{...r,rate_bps:10000,fixed_amount:1,max_fee:MAX}:r);
  const r=fees([fo('MAX',MAX)],rules);
  assert.equal(r.rows[0].planned.admin,MAX);
  assert.equal(r.rows[0].netBeforeRefund,0);
  assert.throws(()=>fees([fo('MAX',MAX)],rules.map((v,i)=>i===0?{...v,max_fee:null}:v)),/overflow/);
  const excessive=fees([fo('x',10)],zeros().map((v,i)=>i===0?{...v,fixed_amount:11}:v));
  assert.equal(excessive.rows[0].status,'fee_exceeds_gross');
  assert.equal(excessive.rows[0].planned,null);
  assert.equal(excessive.rows[0].plannedFees,11);
  assert.equal(excessive.rows[0].netBeforeRefund,-1);
  assert.equal(excessive.summary.totalPlannedFees,0,'invalid proposal excluded from valid totals');
});

test('proposed fee plan can explicitly feed unchanged released reconciliation engine',()=>{
  const proposal=financeDemoData().fees;
  const plan=computeFeeSchedule(proposal).rows[0];
  const inputOrder={...plan.order,...plan.planned};
  const original=JSON.stringify(inputOrder);
  const report=reconcile({orders:[inputOrder],events:[{...plan.order,event_id:'P',kind:'payout',amount:95000,
    ...plan.planned,date:'2027-01-01'}]});
  assert.equal(report.summary.matched,1);
  assert.equal(report.summary.actual,95000);
  assert.equal(report.summary.unexplained,0);
  assert.equal(JSON.stringify(inputOrder),original);
});

test('settlement status due/upcoming/overdue, partial before and after, actual date cutoff',()=>{
  const r=track([sch('A',100,'2027-01-20'),sch('B',100,'2027-01-21'),sch('C',100,'2027-01-19'),
    sch('D',100,'2027-01-20'),sch('E',100,'2027-01-19')],[
    settle('future',100,'A','2027-01-21'),
    settle('partial',40,'D','2027-01-19'),
    settle('partialLate',20,'E','2027-01-20')
  ]);
  assert.deepEqual(r.rows.map(x=>x.status),['due','upcoming','overdue','partial','partial_overdue']);
  assert.deepEqual(r.rows.map(x=>x.outstandingAmount),[100,100,100,60,80]);
  assert.equal(r.summary.outstandingNet,440);
  assert.equal(r.audit.futureTransfers,1);
  assert.equal(r.rows[3].timing,'early');
  assert.equal(r.rows[4].timing,'late');
});

test('settlement sums only explicit links, tracks timing, signed debit and tolerance separately',()=>{
  const r=track([sch('A',100),sch('B',-100),sch('C',100),sch('D',100)],[
    settle('1',40,'A','2027-01-04'),settle('2',60,'A','2027-01-06'),
    settle('3',-99,'B'),settle('4',102,'C'),settle('5',100,'D','2027-01-05',{shop:'OTHER'}),
    settle('6',100,null)
  ],{tolerance:1});
  assert.deepEqual(r.rows.map(x=>x.status),['settled','settled','overpaid','overdue']);
  assert.equal(r.rows[0].timing,'late');
  assert.equal(r.rows[1].settledWithTolerance,true);
  assert.equal(r.summary.settledWithTolerance,1);
  assert.deepEqual(r.unassignedTransfers.map(x=>x.status),['unknown_schedule','unlinked']);
  assert.equal(r.summary.unassignedNet,200);
  assert.equal(r.rows[3].receivedAmount,0);
});

test('opposite settlement cash directions cannot be netted into successful status',()=>{
  const r=track([sch('A',100),sch('B',-100)],[settle('1',150,'A'),settle('2',-50,'A'),settle('3',-30,'B')]);
  assert.equal(r.rows[0].receivedAmount,100);
  assert.equal(r.rows[0].status,'direction_mismatch');
  assert.equal(r.rows[0].outstandingAmount,null);
  assert.equal(r.rows[1].status,'partial_overdue');
  assert.equal(r.rows[1].outstandingAmount,-70);
  assert.equal(r.summary.outstandingNet,-70);
  assert.equal(r.summary.directionMismatch,1);
});

test('settlement input replay, conflicting duplicate and money/date safety',()=>{
  const a=sch('A',100), t=settle('same',100,'A');
  const r=track([a,{...a}],[t,{...t}]);
  assert.equal(r.audit.replayedSchedules,1);
  assert.equal(r.audit.replayedTransfers,1);
  assert.equal(r.summary.receivedNet,100);
  assert.throws(()=>track([a,{...a,expected_amount:101}],[t]),/conflicting/);
  assert.throws(()=>track([a],[t,{...t,settlement_id:'B'}]),/conflicting/);
  assert.throws(()=>bank([tr('a',0)],[]),/nonzero/);
  assert.throws(()=>bank([tr('a',0.1)],[]),/integer/);
  assert.throws(()=>bank([tr('a',1,null,'0000-12-31')],[]),/date/);
  assert.throws(()=>bank([tr('a',1,null,'2027-01-01',{currency:'USD'})],[]),/IDR/);
  assert.throws(()=>bank([tr('a',1,null,'2027-01-01',{bank_account:undefined})],[]),/bank_account/);
  assert.throws(()=>bank(new Array(1),[]),/sparse/);
  assert.throws(()=>bank([],[],{maxLagDays:367}),/maximum/);
});

test('finance JSON rejects rounded fraction literals, unsafe integers and duplicate decoded keys',()=>{
  for(const text of ['{"amount":1.00000000000000001}','{"amount":9007199254740992}','{"amount":1e3}',
    '{"amount":1,"amou\\u006et":2}','{"outer":{"x":1,"x":2}}']) assert.throws(()=>parseFinanceJSON(text));
  assert.deepEqual(parseFinanceJSON('\uFEFF{"amount":9007199254740991,"amountString":"9007199254740991"}'),
    {amount:MAX,amountString:String(MAX)});
});

test('all marketplace adapter evidence remains synthetic, with no actual verification claim',()=>{
  const a=marketplaceAdapterEvidence();
  assert.equal(a.length,3);
  assert.ok(a.every(x=>!x.actualVerified && x.status==='synthetic_only'));
  a[0].actualVerified=true;
  assert.equal(marketplaceAdapterEvidence()[0].actualVerified,false);
});

test('same source can execute as browser-compatible concatenated script without module or Node runtime',()=>{
  const source=['engine.js','finance.js'].map(f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8')).join('\n')
    .replace(/^import .* from ['"].*['"];\s*$/gm,'').replace(/^export /gm,'');
  const r=runInNewContext(source+'\nJSON.stringify(bankReconcile(financeDemoData().bank).summary)');
  assert.equal(JSON.parse(r).matched,2);
});
