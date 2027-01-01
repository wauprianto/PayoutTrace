// Additional finance tools; independent of reconcile() and safe in offline browsers.
// No network, system clock, currency conversion, accounting postings or I/O.
import { amount, validDate, components } from './engine.js';

const financeSafeLimit = BigInt(Number.MAX_SAFE_INTEGER);
const financePlain = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const financeCompare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
function financeRequire(condition, message) {
  if (!condition) throw new Error(message);
}
function financeMoney(value, field, signed = false) {
  try { return amount(value, signed); }
  catch { throw new Error(field + ': expected safe whole IDR/integer'); }
}
function financeBig(value, field) {
  if (value > financeSafeLimit || value < -financeSafeLimit) throw new RangeError(field + ': IDR overflow');
  return Number(value);
}
function financeSum(values, field) {
  let total = 0n;
  for (const n of values) total += BigInt(n);
  return financeBig(total,field);
}
function financeDifference(a,b,field) { return financeBig(BigInt(a)-BigInt(b),field); }
function financeString(value, field, optional = false) {
  if (optional && (value === null || value === undefined || value === '')) return null;
  financeRequire(typeof value === 'string' && value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value),field + ': invalid identifier');
  const trimmed = value.trim();
  if (optional && !trimmed) return null;
  financeRequire(trimmed.length > 0,field + ': required identifier');
  return trimmed;
}
function financeDate(value, field) {
  financeRequire(typeof value === 'string' && validDate(value),field + ': required Gregorian ISO date YYYY-MM-DD');
  return value;
}
function financeCurrency(row) {
  financeRequire(row.currency === undefined || row.currency === 'IDR','currency: IDR only');
}
function financeRecord(row) { financeRequire(financePlain(row),'Expected plain input record'); }
function financeScope(row, bank = false) {
  financeRecord(row); financeCurrency(row);
  const scope = {market:financeString(row.market,'market'),shop:financeString(row.shop,'shop')};
  if (bank) scope.bank_account = financeString(row.bank_account,'bank_account');
  return scope;
}
function financeKey(row, bank, ...fields) {
  return JSON.stringify([row.market,row.shop,...(bank?[row.bank_account]:[]),...fields.map(f=>row[f])]);
}
function financeArray(input, label, normalize) {
  financeRequire(Array.isArray(input),label + ': input must be an array');
  const rows=[];
  for(let i=0;i<input.length;i++) {
    financeRequire(Object.hasOwn(input,i),label + ': sparse input row');
    rows.push(normalize(input[i]));
  }
  return rows;
}
function financeDedup(rows,key,label,forbidReplay=false) {
  const map=new Map(); let replays=0;
  for(const row of rows) {
    const k=key(row), prior=map.get(k);
    if(!prior) map.set(k,row);
    else {
      financeRequire(!forbidReplay && JSON.stringify(prior)===JSON.stringify(row),label + ': conflicting or duplicate scoped identifier');
      replays++;
    }
  }
  return {rows:[...map.values()],replays};
}
function financeGroup(rows,key) {
  const result=new Map();
  for(const row of rows) { const k=key(row), list=result.get(k)??[]; list.push(row); result.set(k,list); }
  return result;
}
function financeDay(date) { return Date.parse(date + 'T00:00:00Z') / 86400000; }
function financeLag(transfer,bankRecord) { return financeDay(bankRecord.date)-financeDay(transfer.date); }
function financeLimitDays(value,field) {
  const n=financeMoney(value,field);
  financeRequire(n<=366,field + ': maximum 366 days');
  return n;
}
function financeNonzero(value, field) {
  const n=financeMoney(value,field,true);
  financeRequire(n!==0,field + ': must be nonzero');
  return n;
}
function financeTransfer(row) {
  return {...financeScope(row,true),transfer_id:financeString(row.transfer_id,'transfer_id'),
    date:financeDate(row.date,'date'),amount:financeNonzero(row.amount,'amount'),
    reference:financeString(row.reference,'reference',true),
    settlement_id:financeString(row.settlement_id,'settlement_id',true)};
}
function financeBankRecord(row) {
  return {...financeScope(row,true),bank_id:financeString(row.bank_id,'bank_id'),
    date:financeDate(row.date,'date'),amount:financeNonzero(row.amount,'amount'),
    reference:financeString(row.reference,'reference',true)};
}
const financeTransferKey = row => financeKey(row,true,'transfer_id');
const financeBankKey = row => financeKey(row,true,'bank_id');
// Identity is deliberately narrower than reconciliation scope. Copying the
// same physical bank line to two shops, or one marketplace transfer to two
// accounts, would otherwise count real cash twice.
const financeTransferIdentity = row => financeKey(row,false,'transfer_id');
const financeBankIdentity = row => JSON.stringify([row.bank_account,row.bank_id]);
const financeReferenceKey = row => financeKey(row,true,'reference');
const financeAmountKey = row => financeKey(row,true,'amount');

// In UI/file import use this instead of ordinary JSON.parse. JSON syntax is
// validated by the platform, then duplicate decoded keys and rounded numeric
// literals are rejected before any finance calculations. Monetary numbers are
// deliberately restricted to ordinary safe integer literals; digit strings
// can also be supplied for amounts through the programmatic APIs below.
export function parseFinanceJSON(text) {
  financeRequire(typeof text==='string','Finance input must be JSON text');
  text=text.replace(/^\uFEFF/,'');
  let parsed;
  try { parsed=JSON.parse(text); } catch { throw new Error('Finance input: invalid JSON'); }
  const token=/"(?:[^"\\]|\\[\s\S])*"(?:\s*:)?|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  const stack=[];
  for(const [t] of text.matchAll(token)) {
    if(t==='{') stack.push(new Set());
    else if(t==='[') stack.push(null);
    else if(t==='}' || t===']') stack.pop();
    else if(t.startsWith('"') && t.endsWith(':')) {
      const frame=stack.at(-1),k=JSON.parse(t.slice(0,-1).trimEnd());
      financeRequire(frame && !frame.has(k),'Finance input: duplicate JSON key');
      frame.add(k);
    } else if(/^-?\d/.test(t)) {
      financeRequire(/^-?\d+$/.test(t) && Number.isSafeInteger(Number(t)),'Finance input: noninteger or unsafe JSON number');
    }
  }
  return parsed;
}

// Amount-only candidates are never promoted to confirmed matches. Index by
// exact scoped amount and sorted date; interval bounds avoid an O(N*M)
// cartesian search when many payouts have identical rounded amounts.
function financeWindowIndex(rows) {
  const groups=financeGroup(rows,financeAmountKey);
  const index=new Map();
  for(const [k,list] of groups) {
    const all=list.map(record=>({record,day:financeDay(record.date)})).sort((a,b)=>a.day-b.day);
    index.set(k,{all,noRef:all.filter(x=>!x.record.reference)});
  }
  return index;
}
function financeRange(index,row,minDay,maxDay) {
  const group=index.get(financeAmountKey(row));
  const list=group?(row.reference?group.noRef:group.all):[];
  // Inclusive endpoints, binary search first day >= minimum and > maximum.
  const find=(value,upper)=>{
    let lo=0,hi=list.length;
    while(lo<hi) {
      const mid=(lo+hi)>>>1;
      if(list[mid].day<value || upper && list[mid].day===value) lo=mid+1;
      else hi=mid;
    }
    return lo;
  };
  const start=find(minDay,false),end=find(maxDay,true);
  return {count:end-start,record:end-start===1?list[start].record:null};
}
function financeBankRow(transfer,status,bankRecord=null,candidateCount=0) {
  return {transfer,status,bankRecord,candidateCount,
    amountDelta:bankRecord?financeDifference(bankRecord.amount,transfer.amount,'bank amount delta'):null,
    lagDays:bankRecord?financeLag(transfer,bankRecord):null};
}

export function bankReconcile({transfers,bankRecords,asOf,amountTolerance=0,maxLagDays=7,maxEarlyDays=0}={}) {
  asOf=financeDate(asOf,'asOf');
  amountTolerance=financeMoney(amountTolerance,'amountTolerance');
  maxLagDays=financeLimitDays(maxLagDays,'maxLagDays');
  maxEarlyDays=financeLimitDays(maxEarlyDays,'maxEarlyDays');
  const sourceTransfers=financeDedup(financeArray(transfers,'transfers',financeTransfer),financeTransferIdentity,'transfers');
  const sourceBank=financeDedup(financeArray(bankRecords,'bankRecords',financeBankRecord),financeBankIdentity,'bankRecords');
  const eligibleTransfers=sourceTransfers.rows.filter(r=>r.date<=asOf);
  const eligibleBank=sourceBank.rows.filter(r=>r.date<=asOf);
  const audit={replayedTransfers:sourceTransfers.replays,replayedBankRecords:sourceBank.replays,
    futureTransfers:sourceTransfers.rows.length-eligibleTransfers.length,futureBankRecords:sourceBank.rows.length-eligibleBank.length};
  const transferRefs=financeGroup(eligibleTransfers.filter(r=>r.reference),financeReferenceKey);
  const bankRefs=financeGroup(eligibleBank.filter(r=>r.reference),financeReferenceKey);
  const states=new Map(),bankStates=new Map(),strongBank=new Set();
  for(const [ref,group] of transferRefs) {
    const found=bankRefs.get(ref)??[];
    if(!found.length) continue;
    // Never use amount to disambiguate duplicate reference groups.
    for(const b of found) strongBank.add(financeBankKey(b));
    if(group.length!==1 || found.length!==1) {
      for(const t of group) states.set(financeTransferKey(t),financeBankRow(t,'ambiguous',null,found.length));
      for(const b of found) bankStates.set(financeBankKey(b),'ambiguous');
      continue;
    }
    const t=group[0], b=found[0], lag=financeLag(t,b);
    const diff=financeDifference(b.amount,t.amount,'bank amount delta');
    let status;
    if(Math.sign(t.amount)!==Math.sign(b.amount) || Math.abs(diff)>amountTolerance) status='amount_mismatch';
    else if(lag < -maxEarlyDays || lag > maxLagDays) status='date_mismatch';
    else status=diff===0?'matched':'matched_with_tolerance';
    states.set(financeTransferKey(t),financeBankRow(t,status,b,1));
    bankStates.set(financeBankKey(b),status);
  }
  const weakTransfers=eligibleTransfers.filter(t=>!states.has(financeTransferKey(t)));
  const weakBank=eligibleBank.filter(b=>!strongBank.has(financeBankKey(b)));
  const byAmountBank=financeWindowIndex(weakBank), byAmountTransfers=financeWindowIndex(weakTransfers);
  const reverse=b=>{
    const d=financeDay(b.date);
    return financeRange(byAmountTransfers,b,d-maxLagDays,d+maxEarlyDays);
  };
  for(const t of weakTransfers) {
    const d=financeDay(t.date);
    const hits=financeRange(byAmountBank,t,d-maxEarlyDays,d+maxLagDays);
    let state;
    if(hits.count===0) state=financeBankRow(t,'missing_bank');
    else if(hits.count>1 || reverse(hits.record).count!==1) state=financeBankRow(t,'ambiguous',null,hits.count);
    else {
      state=financeBankRow(t,'candidate',hits.record,1);
      bankStates.set(financeBankKey(hits.record),'candidate');
    }
    states.set(financeTransferKey(t),state);
  }
  for(const b of weakBank) if(!bankStates.has(financeBankKey(b))) {
    bankStates.set(financeBankKey(b),reverse(b).count>0?'ambiguous':'unmatched');
  }
  const rows=eligibleTransfers.map(t=>states.get(financeTransferKey(t)));
  const confirmed=r=>r.status==='matched' || r.status==='matched_with_tolerance';
  const matched=rows.filter(confirmed);
  const unmatchedBank=eligibleBank.filter(b=>!['matched','matched_with_tolerance'].includes(bankStates.get(financeBankKey(b))))
    .map(bankRecord=>({bankRecord,status:bankStates.get(financeBankKey(bankRecord))}));
  const count=status=>rows.filter(r=>r.status===status).length;
  const matchedTransferNet=financeSum(matched.map(r=>r.transfer.amount),'matchedTransferNet');
  const matchedBankNet=financeSum(matched.map(r=>r.bankRecord.amount),'matchedBankNet');
  const summary={
    transfers:rows.length,bankRecords:eligibleBank.length,matched:matched.length,
    matchedWithTolerance:count('matched_with_tolerance'),candidates:count('candidate'),ambiguous:count('ambiguous'),
    amountMismatch:count('amount_mismatch'),dateMismatch:count('date_mismatch'),missingBank:count('missing_bank'),
    unmatchedBank:unmatchedBank.length,
    transferNet:financeSum(eligibleTransfers.map(r=>r.amount),'transferNet'),
    bankNet:financeSum(eligibleBank.map(r=>r.amount),'bankNet'),matchedTransferNet,matchedBankNet,
    matchedVariance:financeDifference(matchedBankNet,matchedTransferNet,'matchedVariance'),
    unmatchedTransferNet:financeSum(rows.filter(r=>!confirmed(r)).map(r=>r.transfer.amount),'unmatchedTransferNet'),
    unallocatedBankNet:financeSum(unmatchedBank.map(r=>r.bankRecord.amount),'unallocatedBankNet')
  };
  return {version:1,currency:'IDR',asOf,amountTolerance,maxLagDays,maxEarlyDays,summary,rows,unmatchedBank,audit};
}

function financeFeeOrder(row) {
  return {...financeScope(row),order_id:financeString(row.order_id,'order_id'),
    date:financeDate(row.date,'date'),gross:financeMoney(row.gross,'gross')};
}
function financeFeeRule(row) {
  const scope=financeScope(row);
  const component=financeString(row.component,'component');
  financeRequire(components.includes(component),'component: unsupported fee component');
  const valid_from=financeDate(row.valid_from,'valid_from');
  const valid_to=row.valid_to===null || row.valid_to===undefined || row.valid_to===''?null:financeDate(row.valid_to,'valid_to');
  financeRequire(valid_to===null || valid_to>=valid_from,'valid_to: reversed interval');
  const rate_bps=financeMoney(row.rate_bps,'rate_bps');
  financeRequire(rate_bps<=10000,'rate_bps: maximum 10000');
  const fixed_amount=financeMoney(row.fixed_amount,'fixed_amount');
  const min_fee=row.min_fee===null || row.min_fee===undefined || row.min_fee===''?null:financeMoney(row.min_fee,'min_fee');
  const max_fee=row.max_fee===null || row.max_fee===undefined || row.max_fee===''?null:financeMoney(row.max_fee,'max_fee');
  financeRequire(min_fee===null || max_fee===null || min_fee<=max_fee,'fee bounds: reversed minimum/maximum');
  return {...scope,rule_id:financeString(row.rule_id,'rule_id'),component,valid_from,valid_to,
    rate_bps,fixed_amount,min_fee,max_fee};
}
function financeRuleAt(rules,date) {
  let low=0,high=rules.length;
  while(low<high) {
    const mid=(low+high)>>>1;
    if(rules[mid].valid_from<=date) low=mid+1;
    else high=mid;
  }
  const rule=rules[low-1];
  return rule && (rule.valid_to===null || date<=rule.valid_to)?rule:null;
}
function financeRuleFee(order,rule) {
  // Integer basis points, round-half-up to whole IDR before applying fixed
  // charge and inclusive bounds. BigInt protects even gross*10000.
  let fee=(BigInt(order.gross)*BigInt(rule.rate_bps)+5000n)/10000n + BigInt(rule.fixed_amount);
  if(rule.min_fee!==null && fee<BigInt(rule.min_fee)) fee=BigInt(rule.min_fee);
  if(rule.max_fee!==null && fee>BigInt(rule.max_fee)) fee=BigInt(rule.max_fee);
  return {component:rule.component,rule_id:rule.rule_id,rate_bps:rule.rate_bps,
    fixed_amount:rule.fixed_amount,fee:financeBig(fee,'fee')};
}
export function computeFeeSchedule({orders,rules,asOf='9999-12-31'}={}) {
  asOf=financeDate(asOf,'asOf');
  const normalizedOrders=financeDedup(financeArray(orders,'orders',financeFeeOrder),r=>financeKey(r,false,'order_id'),'orders');
  const normalizedRules=financeDedup(financeArray(rules,'rules',financeFeeRule),r=>financeKey(r,false,'rule_id'),'rules',true);
  const group=financeGroup(normalizedRules.rows,r=>financeKey(r,false,'component'));
  for(const list of group.values()) {
    list.sort((a,b)=>financeCompare(a.valid_from,b.valid_from));
    for(let i=1;i<list.length;i++) {
      financeRequire(list[i-1].valid_to!==null && list[i-1].valid_to < list[i].valid_from,
        'rules: overlapping inclusive effective periods');
    }
  }
  const eligible=normalizedOrders.rows.filter(o=>o.date<=asOf);
  const rows=eligible.map(order=>{
    const parts=[],missingComponents=[];
    for(const component of components) {
      const rule=financeRuleAt(group.get(financeKey({...order,component},false,'component'))??[],order.date);
      if(!rule) missingComponents.push(component);
      else parts.push(financeRuleFee(order,rule));
    }
    if(missingComponents.length) return {order,status:'missing_rule',components:parts,missingComponents,
      planned:null,plannedFees:null,netBeforeRefund:null};
    const plannedFees=financeSum(parts.map(p=>p.fee),'planned fees');
    const netBeforeRefund=financeDifference(order.gross,plannedFees,'net before refund');
    if(netBeforeRefund<0) return {order,status:'fee_exceeds_gross',components:parts,missingComponents,
      planned:null,plannedFees,netBeforeRefund};
    return {order,status:'calculated',components:parts,missingComponents,
      planned:Object.fromEntries(parts.map(p=>[p.component,p.fee])),plannedFees,netBeforeRefund};
  });
  const calculated=rows.filter(r=>r.status==='calculated');
  const summary={orders:rows.length,calculated:calculated.length,missingRule:rows.filter(r=>r.status==='missing_rule').length,
    feeExceedsGross:rows.filter(r=>r.status==='fee_exceeds_gross').length,
    totalPlannedFees:financeSum(calculated.map(r=>r.plannedFees),'totalPlannedFees'),
    totalNetBeforeRefund:financeSum(calculated.map(r=>r.netBeforeRefund),'totalNetBeforeRefund')};
  const audit={replayedOrders:normalizedOrders.replays,futureOrders:normalizedOrders.rows.length-eligible.length,
    rules:normalizedRules.rows.length};
  return {version:1,currency:'IDR',asOf,summary,rows,audit};
}

function financeSchedule(row) {
  return {...financeScope(row,true),settlement_id:financeString(row.settlement_id,'settlement_id'),
    expected_date:financeDate(row.expected_date,'expected_date'),
    expected_amount:financeNonzero(row.expected_amount,'expected_amount')};
}
const financeSettlementKey = row=>financeKey(row,true,'settlement_id');
const financeSettlementIdentity = row=>financeKey(row,false,'settlement_id');
export function trackSettlement({schedules,transfers,asOf,tolerance=0}={}) {
  asOf=financeDate(asOf,'asOf');
  tolerance=financeMoney(tolerance,'tolerance');
  const normalizedSchedules=financeDedup(financeArray(schedules,'schedules',financeSchedule),financeSettlementIdentity,'schedules');
  const normalizedTransfers=financeDedup(financeArray(transfers,'transfers',financeTransfer),financeTransferIdentity,'transfers');
  const eligible=normalizedTransfers.rows.filter(t=>t.date<=asOf);
  const scheduleKeys=new Set(normalizedSchedules.rows.map(financeSettlementKey));
  const assigned=financeGroup(eligible.filter(t=>t.settlement_id && scheduleKeys.has(financeSettlementKey(t))),financeSettlementKey);
  const unassignedTransfers=eligible.filter(t=>!t.settlement_id || !scheduleKeys.has(financeSettlementKey(t)))
    .map(transfer=>({transfer,status:transfer.settlement_id?'unknown_schedule':'unlinked'}));
  const rows=normalizedSchedules.rows.map(schedule=>{
    const related=(assigned.get(financeSettlementKey(schedule))??[]).sort((a,b)=>financeCompare(a.date,b.date)||financeCompare(a.transfer_id,b.transfer_id));
    const receivedAmount=financeSum(related.map(t=>t.amount),'received settlement amount');
    const lastTransferDate=related.at(-1)?.date??null;
    const timing=lastTransferDate===null?null:lastTransferDate<schedule.expected_date?'early':
      lastTransferDate===schedule.expected_date?'on_time':'late';
    let status,outstandingAmount;
    if(!related.length) {
      status=schedule.expected_date>asOf?'upcoming':schedule.expected_date===asOf?'due':'overdue';
      outstandingAmount=schedule.expected_amount;
    } else if(related.some(t=>Math.sign(t.amount)!==Math.sign(schedule.expected_amount))) {
      // Do not offset opposite cash directions and imply settlement.
      status='direction_mismatch'; outstandingAmount=null;
    } else {
      const target=BigInt(Math.abs(schedule.expected_amount)),received=BigInt(Math.abs(receivedAmount));
      const gap=target-received;
      if(gap>BigInt(tolerance)) {
        status=schedule.expected_date<asOf?'partial_overdue':'partial';
        outstandingAmount=financeDifference(schedule.expected_amount,receivedAmount,'outstanding settlement amount');
      } else if(gap < -BigInt(tolerance)) {
        status='overpaid'; outstandingAmount=0;
      } else { status='settled'; outstandingAmount=0; }
    }
    return {schedule,status,transfers:related,receivedAmount,outstandingAmount,lastTransferDate,timing,
      settledWithTolerance:status==='settled' && receivedAmount!==schedule.expected_amount};
  });
  const count=status=>rows.filter(r=>r.status===status).length;
  const summary={schedules:rows.length,upcoming:count('upcoming'),due:count('due'),overdue:count('overdue'),
    partial:count('partial'),partialOverdue:count('partial_overdue'),settled:count('settled'),
    settledWithTolerance:rows.filter(r=>r.settledWithTolerance).length,overpaid:count('overpaid'),
    directionMismatch:count('direction_mismatch'),unassignedTransfers:unassignedTransfers.length,
    expectedNet:financeSum(rows.map(r=>r.schedule.expected_amount),'expectedNet'),
    receivedNet:financeSum(rows.map(r=>r.receivedAmount),'receivedNet'),
    outstandingNet:financeSum(rows.filter(r=>r.outstandingAmount!==null).map(r=>r.outstandingAmount),'outstandingNet'),
    unassignedNet:financeSum(unassignedTransfers.map(r=>r.transfer.amount),'unassignedNet')};
  const audit={replayedSchedules:normalizedSchedules.replays,replayedTransfers:normalizedTransfers.replays,
    futureTransfers:normalizedTransfers.rows.length-eligible.length};
  return {version:1,currency:'IDR',asOf,tolerance,summary,rows,unassignedTransfers,audit};
}

// The only built-in evidence is synthetic. The independent validation harness
// has a real sample gate, but cannot itself verify human data authorization.
export function marketplaceAdapterEvidence() {
  return ['shopee','tiktok-shop','tokopedia'].map(vendor=>({
    vendor,profile:vendor+'-example-v1',status:'synthetic_only',actualVerified:false
  }));
}

export function financeDemoData() {
  const scope={market:'Shopee',shop:'Demo01',bank_account:'BANK-DEMO'};
  const transfer=(transfer_id,date,amount,reference=null,settlement_id=null)=>({...scope,transfer_id,date,amount,reference,settlement_id});
  const bankRecord=(bank_id,date,amount,reference=null)=>({...scope,bank_id,date,amount,reference});
  const bank={
    asOf:'2027-01-15',amountTolerance:0,maxLagDays:7,maxEarlyDays:0,
    transfers:[
      transfer('T1','2027-01-03',95000,'REF1'),transfer('T2','2027-01-04',50000),
      transfer('T3','2027-01-05',20000,'REF3'),transfer('T4','2027-01-06',30000,'REF4'),
      transfer('T5','2027-01-08',40000,'REF5'),transfer('T6','2027-01-09',-18000,'REF6')
    ],
    bankRecords:[
      bankRecord('B1','2027-01-04',95000,'REF1'),bankRecord('B2','2027-01-05',50000),
      bankRecord('B3','2027-01-06',19000,'REF3'),bankRecord('B4a','2027-01-07',30000,'REF4'),
      bankRecord('B4b','2027-01-07',30000,'REF4'),bankRecord('B6','2027-01-10',-18000,'REF6')
    ]
  };
  const feeScope={market:scope.market,shop:scope.shop};
  const order=(order_id,date,gross,shop=feeScope.shop)=>({...feeScope,shop,order_id,date,gross});
  const rule=(rule_id,component,valid_from,valid_to,rate_bps,fixed_amount)=>({...feeScope,rule_id,component,valid_from,valid_to,rate_bps,fixed_amount});
  const fees={
    asOf:'2027-01-15',
    orders:[order('O1','2026-12-31',100000),order('O2','2027-01-01',100000),
      order('O3','2027-01-02',100000,'Demo02'),order('O4','2027-01-03',100)],
    rules:[rule('ADMIN-OLD','admin','2026-01-01','2026-12-31',300,0),
      rule('ADMIN-NEW','admin','2027-01-01',null,400,0),
      rule('SERVICE','service','2026-01-01',null,0,2000),
      rule('SHIPPING','shipping','2026-01-01',null,0,0),
      rule('OTHER','other','2026-01-01',null,0,0)]
  };
  const schedule=(settlement_id,expected_date,expected_amount)=>({...scope,settlement_id,expected_date,expected_amount});
  const settlements={
    asOf:'2027-01-15',tolerance:0,
    schedules:[schedule('S1','2027-01-04',95000),schedule('S2','2027-01-10',50000),
      schedule('S3','2027-01-12',40000),schedule('S4','2027-01-15',30000),
      schedule('S5','2027-01-18',20000),schedule('S6','2027-01-09',10000),
      schedule('S7','2027-01-08',-18000)],
    transfers:[transfer('ST1','2027-01-04',95000,'SREF1','S1'),
      transfer('ST2','2027-01-11',20000,'SREF2','S2'),
      transfer('ST3','2027-01-10',12000,'SREF3','S6'),
      transfer('ST4','2027-01-09',-18000,'SREF4','S7'),
      transfer('UNLINKED','2027-01-14',5000)]
  };
  return {bank,fees,settlements};
}
