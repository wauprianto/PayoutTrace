// Browser-safe analytics extensions. These do not change or replace the native IDR engine.
// Every monetary result remains an integer; BigInt is used only for exact intermediate arithmetic.
import { reconcile, validDate, amount } from './engine.js';

const AN_MAX = BigInt(Number.MAX_SAFE_INTEGER);
const AN_DAY = 86400000;

function anObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function anArray(value, name) {
  if (!Array.isArray(value)) throw new TypeError(name + ': expected array');
  for (let i=0; i<value.length; i++) if (!Object.hasOwn(value,i)) throw new TypeError(name + ': sparse array');
  return value;
}
function anText(value, name) {
  if (typeof value !== 'string' || !value.trim() || value.length > 160 || /[\u0000-\u001f\u007f]/.test(value))
    throw new TypeError('Invalid ' + name);
  return value.trim();
}
function anSafe(value, name = 'analytics amount') {
  if (value > AN_MAX || value < -AN_MAX) throw new RangeError(name + ': integer overflow');
  return Number(value);
}
function anTotal(values, name) {
  let total = 0n;
  for (const x of values) total += BigInt(x);
  return anSafe(total, name);
}
function anDifference(a,b,name) { return anSafe(BigInt(a) - BigInt(b), name); }
function anBound(value,min,max,name) {
  if (!Number.isSafeInteger(value) || value<min || value>max) throw new RangeError(name + ': integer ' + min + '–' + max);
  return value;
}
function anDate(date,name) {
  if (!validDate(date)) throw new TypeError('Invalid ' + name + ': expected YYYY-MM-DD');
  return date;
}
function anAddDays(date,days) {
  const result = new Date(Date.parse(date + 'T00:00:00Z') + AN_DAY * days).toISOString().slice(0,10);
  if (!validDate(result)) throw new RangeError('Forecast date exceeds supported calendar');
  return result;
}
function anLag(start,end) { return (Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/AN_DAY; }
function anCmp(a,b) { return a < b ? -1 : a > b ? 1 : 0; }
function anIdentity(row) {
  if (!anObject(row)) throw new TypeError('Invalid analytics row');
  return {
    market: anText(row.market,'market'), shop: anText(row.shop,'shop'),
    order_id: anText(row.order_id,'order_id')
  };
}
function anOrderKey(row) { return JSON.stringify([row.market,row.shop,row.order_id]); }
function anShopKey(row) { return JSON.stringify([row.market,row.shop]); }
function anSkuKey(row) { return JSON.stringify([row.market,row.shop,row.sku]); }
function anReport(report) {
  if (!anObject(report) || report.version !== 1 || report.currency !== 'IDR')
    throw new TypeError('Expected original IDR reconciliation report v1');
  const asOf = anDate(report.asOf,'report.asOf');
  const seen = new Set();
  const rows = anArray(report.rows,'report.rows').map(row => {
    const id = anIdentity(row), k = anOrderKey(id);
    if (seen.has(k)) throw new TypeError('Duplicate report order ' + k);
    seen.add(k);
    const date = anDate(row.date,'order date');
    if (date > asOf) throw new RangeError('Report order exceeds cutoff');
    const expected = amount(row.expected,true), actual = amount(row.actual,true), gross = amount(row.gross);
    const refunded = amount(row.refunded);
    const flags = anArray(row.flags,'flags');
    if (flags.some(f=>typeof f!=='string')) throw new TypeError('Invalid report flags');
    const events = anArray(row.events,'events');
    return {...id,date,expected,actual,gross,refunded,flags,events};
  });
  return {asOf,rows};
}
function anMissing(value) { return value === undefined || value === null || (typeof value === 'string' && !value.trim()); }
function anMargin(profit,receipts) {
  return receipts > 0 ? profit / receipts * 100 : null;
}

// Allocate an order-level signed receipt total in proportion to item gross, conserving integer IDR.
// Stable ties use SKU; callers must collapse same-SKU lines within an order before import.
function anAllocate(total, lines, gross) {
  if (gross === 0) return lines.map(()=>0);
  const absolute = BigInt(total < 0 ? -total : total), sign = total < 0 ? -1n : 1n;
  const denominator = BigInt(gross);
  const chunks = lines.map((line,i)=>{
    const weighted = absolute * BigInt(line.gross);
    return {i,sku:line.sku,q:weighted/denominator,r:weighted%denominator};
  });
  let remaining = absolute - chunks.reduce((s,x)=>s+x.q,0n);
  const sorted = [...chunks].sort((a,b)=> a.r===b.r ? anCmp(a.sku,b.sku) : a.r>b.r ? -1 : 1);
  for (let i=0; remaining>0n; i++,remaining--) sorted[i].q++;
  return chunks.map(x=>anSafe(sign*x.q));
}

/**
 * Estimated order/product contribution after marketplace deductions and COGS.
 * Items are one row per order/SKU; gross must reconcile to the order exactly.
 * Missing cost/line allocation/resalable returns makes the aggregate unavailable.
 */
export function estimateProfitability({report,items}) {
  const {asOf,rows} = anReport(report);
  const byOrder = new Map(rows.map(row=>[anOrderKey(row),row]));
  const groups = new Map(), unlinkedItems = [], seen = new Set();
  for (const raw of anArray(items,'items')) {
    const id = anIdentity(raw);
    const sku = anText(raw.sku,'sku');
    const quantity = amount(raw.quantity);
    if (!quantity) throw new RangeError('quantity must be positive');
    const gross = amount(raw.gross);
    const unitCost = anMissing(raw.unit_cost) ? null : amount(raw.unit_cost);
    const returnedQuantity = anMissing(raw.returned_quantity) ? null : amount(raw.returned_quantity);
    if (returnedQuantity !== null && returnedQuantity > quantity) throw new RangeError('returned_quantity exceeds quantity');
    const line = {...id,sku,quantity,gross,unitCost,returnedQuantity};
    const k = anOrderKey(line), lk = JSON.stringify([k,sku]);
    if (seen.has(lk)) throw new TypeError('Duplicate item for order/SKU ' + lk);
    seen.add(lk);
    if (!byOrder.has(k)) {unlinkedItems.push({...id,sku});continue;}
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(line);
  }
  const blocked = [], covered = [], productGroups = new Map();
  for (const order of rows) {
    const k = anOrderKey(order), id = anIdentity(order);
    const lines = groups.get(k) || [];
    const reasons = [];
    if (!lines.length) reasons.push('missing_items');
    else {
      if (anTotal(lines.map(x=>x.gross),'item gross') !== order.gross) reasons.push('gross_mismatch');
      if (lines.some(x=>x.unitCost === null)) reasons.push('missing_cost');
      if (order.refunded > 0 && lines.some(x=>x.returnedQuantity === null)) reasons.push('missing_refund_returns');
      if (order.gross === 0 && (order.expected !== 0 || order.actual !== 0)) reasons.push('zero_gross_allocation');
    }
    if (reasons.length) {
      for (const reason of reasons) blocked.push({...id,reason});
      continue;
    }
    const expected = anAllocate(order.expected,lines,order.gross);
    const received = anAllocate(order.actual,lines,order.gross);
    const contributions = lines.map((line,index)=>{
      const returnedQuantity = line.returnedQuantity ?? 0;
      const cost = anSafe(BigInt(line.quantity-returnedQuantity)*BigInt(line.unitCost),'inventory cost');
      const netExpected = expected[index], netReceived = received[index];
      return {...line,returnedQuantity,cost,netExpected,netReceived,
        estimatedContribution:anDifference(netExpected,cost,'contribution')};
    });
    covered.push({order,contributions});
    for (const line of contributions) {
      const groupKey = anSkuKey(line);
      if (!productGroups.has(groupKey)) productGroups.set(groupKey,[]);
      productGroups.get(groupKey).push(line);
    }
  }
  const products = [...productGroups.values()].map(lines=>{
    const {market,shop,sku} = lines[0], product = {market,shop,sku};
    for (const field of ['quantity','returnedQuantity','gross','netExpected','netReceived','cost','estimatedContribution'])
      product[field] = anTotal(lines.map(x=>x[field]),field);
    product.contributionMargin = anMargin(product.estimatedContribution,product.netExpected);
    return product;
  }).sort((a,b)=>anCmp(anSkuKey(a),anSkuKey(b)));
  const coveredNetExpected = anTotal(covered.map(x=>x.order.expected),'covered expected');
  const coveredNetReceived = anTotal(covered.map(x=>x.order.actual),'covered received');
  const coveredCost = anTotal(products.map(x=>x.cost),'covered cost');
  const coveredEstimatedContribution = anDifference(coveredNetExpected,coveredCost,'covered contribution');
  const complete = covered.length === rows.length && unlinkedItems.length === 0 && rows.length > 0;
  const summary = {
    orders:rows.length, coveredOrders:covered.length, blockedOrders:rows.length-covered.length,
    coverageRate:rows.length ? covered.length/rows.length : 0,
    flaggedCoveredOrders:covered.filter(x=>x.order.flags.length>0).length,
    netExpected:complete ? coveredNetExpected : null, netReceived:complete ? coveredNetReceived : null,
    cost:complete ? coveredCost : null, estimatedContribution:complete ? coveredEstimatedContribution : null,
    contributionMargin:complete ? anMargin(coveredEstimatedContribution,coveredNetExpected) : null,
    coveredNetExpected,coveredNetReceived,coveredCost,coveredEstimatedContribution,
    coveredContributionMargin:anMargin(coveredEstimatedContribution,coveredNetExpected),
  };
  return {version:1,currency:'IDR',asOf,complete,productScope:'covered-orders-only',summary,products,blocked,unlinkedItems};
}
export const analyzeProfitability = estimateProfitability;

function anHistory(rows,asOf) {
  const history = [];
  for (const row of rows) {
    // Only settled, clean, fully matched, non-refunded orders: no unknown shortfall or refund lag.
    if (row.flags.length || row.refunded || row.expected <= 0 || row.actual !== row.expected) continue;
    let last = null, hasDebit = false, net = 0n;
    for (const event of row.events) {
      if (!anObject(event)) throw new TypeError('Invalid event in report');
      const date = anDate(event.date,'event date');
      if (date>asOf || date<row.date) throw new RangeError('Event outside valid report period');
      if (event.kind==='debit') hasDebit=true;
      if (event.kind==='payout') {
        const credit = amount(event.amount);
        net += BigInt(credit);
        if (credit>0 && (last===null || date>last)) last=date;
      }
    }
    if (hasDebit || !last || net!==BigInt(row.actual)) continue;
    history.push({...anIdentity(row),orderDate:row.date,settlementDate:last,delayDays:anLag(row.date,last)});
  }
  return history;
}
function anMedian(sorted) {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length/2);
  return sorted.length % 2 ? sorted[mid] : Math.ceil((sorted[mid-1]+sorted[mid])/2);
}
function anInsert(sorted,value) {
  let lo=0, hi=sorted.length;
  while(lo<hi) {
    const m=(lo+hi)>>>1;
    if(sorted[m]<=value) lo=m+1; else hi=m;
  }
  sorted.splice(lo,0,value);
}

/**
 * Settlement cash-flow scenario, not a sales forecast or guarantee.
 * Only clean, wholly unpaid positive entitlements enter the eligible pipeline.
 * Explicit due dates win. Otherwise historical median completion delay (same shop),
 * then an optional caller-supplied fallback; missing history remains unscheduled.
 */
export function forecastCashFlow({report,dueDates=[],horizonDays=30,fallbackDelayDays=null,minHistory=3}) {
  const {asOf,rows}=anReport(report);
  if(asOf==='9999-12-31')throw new RangeError('Forecast requires an explicit report cutoff date');
  anBound(horizonDays,1,365,'horizonDays');
  anBound(minHistory,1,10000,'minHistory');
  if (fallbackDelayDays!==null) anBound(fallbackDelayDays,0,3650,'fallbackDelayDays');
  const horizonEnd=anAddDays(asOf,horizonDays);
  const dates=new Map(), known=new Map(rows.map(r=>[anOrderKey(r),r]));
  for(const entry of anArray(dueDates,'dueDates')) {
    const id=anIdentity(entry), k=anOrderKey(id), due=anDate(entry.due_date,'due_date');
    if (!known.has(k)) throw new TypeError('Due date without report order ' + k);
    if (dates.has(k)) throw new TypeError('Duplicate due date ' + k);
    if (due<known.get(k).date) throw new RangeError('Due date is earlier than order date');
    dates.set(k,due);
  }
  const history=anHistory(rows,asOf);
  const delays=new Map();
  for(const row of history) {
    const k=anShopKey(row);
    if(!delays.has(k))delays.set(k,[]);
    delays.get(k).push(row.delayDays);
  }
  for(const list of delays.values())list.sort((a,b)=>a-b);
  const days=Array.from({length:horizonDays},(_,i)=>({date:anAddDays(asOf,i+1),scheduled:0,estimated:0,total:0,orders:0}));
  const daily=new Map(days.map(d=>[d.date,d]));
  const summary={
    eligibleOrders:0, scheduledOrders:0, estimatedOrders:0, overdueOrders:0,
    unscheduledOrders:0, beyondHorizonOrders:0, excludedOrders:0,
    eligibleBalance:0, scheduledBalance:0, estimatedBalance:0, overdueBalance:0,
    unscheduledBalance:0, beyondHorizonBalance:0, excludedBalance:0
  };
  const details=[], usedDates=new Set();
  for(const row of rows) {
    const outstanding=anDifference(row.expected,row.actual,'receivable');
    if(outstanding<=0)continue;
    const id=anIdentity(row), k=anOrderKey(row);
    const eligible=row.flags.length===1 && row.flags[0]==='unpaid' && row.actual===0 && row.expected>0;
    if(!eligible) {
      summary.excludedOrders++;
      summary.excludedBalance=anTotal([summary.excludedBalance,outstanding],'excluded balance');
      details.push({...id,amount:outstanding,date:null,method:null,status:'excluded',historicalCount:0});
      continue;
    }
    summary.eligibleOrders++;
    summary.eligibleBalance=anTotal([summary.eligibleBalance,outstanding],'eligible balance');
    const prior=delays.get(anShopKey(row)) || [];
    let due=null,method=null;
    if(dates.has(k)) {
      due=dates.get(k);method='explicit';usedDates.add(k);
    } else if(prior.length>=minHistory) {
      due=anAddDays(row.date,anMedian(prior));method='historical_median';
    } else if(fallbackDelayDays!==null) {
      due=anAddDays(row.date,fallbackDelayDays);method='fallback_assumption';
    }
    let status,bucket;
    if(due===null) {status='unscheduled';bucket='unscheduled';}
    else if(due<=asOf) {status='overdue';bucket='overdue';}
    else if(due>horizonEnd) {status='beyond_horizon';bucket='beyondHorizon';}
    else {
      bucket=method==='explicit'?'scheduled':'estimated';status=bucket;
      const day=daily.get(due);
      day[bucket]=anTotal([day[bucket],outstanding],'daily balance');
      day.total=anTotal([day.total,outstanding],'daily balance');day.orders++;
    }
    summary[bucket+'Orders']++;
    summary[bucket+'Balance']=anTotal([summary[bucket+'Balance'],outstanding],bucket+' balance');
    details.push({...id,amount:outstanding,date:due,method,status,historicalCount:prior.length});
  }
  return {version:1,currency:'IDR',asOf,horizonEnd,horizonDays,minHistory,fallbackDelayDays,
    historicalOrders:history.length,days,summary,details,unusedDueDates:dates.size-usedDates.size};
}

/**
 * Retrospective rolling-origin evaluation on completed clean orders only.
 * Training records must already settle strictly before each test order date.
 * Baseline constant delay is evaluated on the exact same eligible test cases.
 */
export function evaluateCashFlowForecast({report,baselineDelayDays=7,minHistory=3}) {
  const {asOf,rows}=anReport(report);
  if(asOf==='9999-12-31')throw new RangeError('Forecast evaluation requires an explicit report cutoff date');
  anBound(baselineDelayDays,0,3650,'baselineDelayDays');
  anBound(minHistory,1,10000,'minHistory');
  const history=anHistory(rows,asOf), groups=new Map(), predictions=[];
  for(const row of history) {
    const k=anShopKey(row);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(row);
  }
  for(const group of groups.values()) {
    const bySettlement=[...group].sort((a,b)=>anCmp(a.settlementDate,b.settlementDate)||anCmp(a.order_id,b.order_id));
    const byOrder=[...group].sort((a,b)=>anCmp(a.orderDate,b.orderDate)||anCmp(a.order_id,b.order_id));
    let cursor=0;const observed=[];
    for(const row of byOrder) {
      while(cursor<bySettlement.length && bySettlement[cursor].settlementDate<row.orderDate) {
        anInsert(observed,bySettlement[cursor].delayDays);cursor++;
      }
      if(observed.length<minHistory)continue;
      predictions.push({...anIdentity(row),orderDate:row.orderDate,actualDelayDays:row.delayDays,
        trainingCount:observed.length,predictedDelayDays:anMedian(observed),baselineDelayDays});
    }
  }
  const count=predictions.length;
  let absolute=0,baselineAbsolute=0,bias=0,baselineBias=0,modelWins=0,baselineWins=0,ties=0;
  for(const p of predictions) {
    const m=p.predictedDelayDays-p.actualDelayDays,b=p.baselineDelayDays-p.actualDelayDays;
    absolute+=Math.abs(m);baselineAbsolute+=Math.abs(b);bias+=m;baselineBias+=b;
    if(Math.abs(m)<Math.abs(b))modelWins++;
    else if(Math.abs(m)>Math.abs(b))baselineWins++;
    else ties++;
  }
  return {version:1,asOf,eligibleHistory:history.length,evaluatedOrders:count,
    skippedInsufficientHistory:history.length-count,baselineDelayDays,minHistory,
    metrics:{meanAbsoluteErrorDays:count?absolute/count:null,
      baselineMeanAbsoluteErrorDays:count?baselineAbsolute/count:null,
      meanErrorDays:count?bias/count:null,baselineMeanErrorDays:count?baselineBias/count:null,
      modelWins,baselineWins,ties},
    predictions,scope:'completed-orders-only; past-settled-data-only'};
}

function anCurrency(code) {
  if(typeof code!=='string' || !/^[A-Z]{3}$/.test(code))throw new TypeError('Explicit uppercase three-letter currency required');
  return code;
}
function anScale(value,name) {return anBound(value,0,6,name);}
function anConfigMap(value,name) {
  if(!anObject(value))throw new TypeError(name+': expected object');
  return value;
}
function anFxRound(n,d) {
  // Round-half-away-from-zero, preserving signed integer minor amounts.
  const sign=n<0n?-1n:1n, absolute=n<0n?-n:n;
  let q=absolute/d;
  if((absolute%d)*2n>=d)q++;
  return anSafe(sign*q,'translated amount');
}

/**
 * Explicit currency ledgers. Numeric inputs are minor units, not major-unit decimals.
 * The existing integer reconciliation arithmetic is reused separately for each currency;
 * no total combines different currencies. Optional FX is a per-ledger translation scenario.
 */
export function reconcileCurrencies({orders,events,currencyScales={IDR:0},asOf='9999-12-31',
    toleranceByCurrency={},feeToleranceByCurrency={},fx=null}) {
  anDate(asOf,'asOf');
  const scales=anConfigMap(currencyScales,'currencyScales');
  const tolerances=anConfigMap(toleranceByCurrency,'toleranceByCurrency');
  const feeTolerances=anConfigMap(feeToleranceByCurrency,'feeToleranceByCurrency');
  const scaleMap=new Map([['IDR',0]]);
  for(const [code,value] of Object.entries(scales)) {
    anCurrency(code);const scale=anScale(value,code+' scale');
    if(code==='IDR'&&scale!==0)throw new RangeError('IDR scale must remain zero (whole rupiah)');
    scaleMap.set(code,scale);
  }
  for(const config of [tolerances,feeTolerances])for(const [code,value] of Object.entries(config)) {
    anCurrency(code);amount(value);
    if(!scaleMap.has(code))throw new TypeError('Scale not provided for '+code);
  }
  const groups=new Map();
  function insert(raw,index,role) {
    if(!anObject(raw))throw new TypeError('Invalid currency ledger row');
    const code=anCurrency(raw.currency);
    if(!scaleMap.has(code))throw new TypeError('Scale not provided for '+code);
    if(!groups.has(code))groups.set(code,{orders:[],events:[]});
    // All fields except currency are validated by the unchanged integer core.
    // Explicit source numbering is preserved across the split.
    const canonical={...raw,currency:'IDR',source:typeof raw.source==='string'&&raw.source.trim()?raw.source:role+'#'+(index+1)};
    groups.get(code)[role].push(canonical);
  }
  anArray(orders,'orders').forEach((r,i)=>insert(r,i,'orders'));
  anArray(events,'events').forEach((r,i)=>insert(r,i,'events'));
  const ledgers=[];
  for(const [code,group] of [...groups.entries()].sort((a,b)=>anCmp(a[0],b[0]))) {
    const result=reconcile({...group,asOf,tolerance:Object.hasOwn(tolerances,code)?tolerances[code]:0,
      feeTolerance:Object.hasOwn(feeTolerances,code)?feeTolerances[code]:0});
    ledgers.push({currency:code,scale:scaleMap.get(code),report:{...result,currency:code}});
  }
  const scopes=new Map();
  for(const ledger of ledgers)for(const row of ledger.report.rows) {
    const k=anOrderKey(row);
    if(!scopes.has(k))scopes.set(k,new Set());
    scopes.get(k).add(ledger.currency);
  }
  const currencyConflicts=[];
  for(const ledger of ledgers)for(const event of ledger.report.orphans) {
    const other=scopes.get(anOrderKey(event));
    if(other)currencyConflicts.push({...anIdentity(event),event_id:event.event_id,eventCurrency:ledger.currency,
      orderCurrencies:[...other].sort()});
  }
  let fxView=null;
  if(fx!==null) {
    if(asOf==='9999-12-31')throw new RangeError('FX scenario requires an explicit reconciliation cutoff date');
    if(!anObject(fx))throw new TypeError('Invalid FX assumptions');
    const baseCurrency=anCurrency(fx.baseCurrency), baseScale=anScale(fx.baseScale,'baseScale');
    if(scaleMap.has(baseCurrency)&&scaleMap.get(baseCurrency)!==baseScale)
      throw new RangeError('FX baseScale conflicts with currencyScales');
    const rates=anConfigMap(fx.rates,'fx.rates');
    if(Object.hasOwn(rates,baseCurrency))throw new TypeError('Base currency uses identity translation; omit its rate');
    const fxRows=[];
    for(const ledger of ledgers) {
      let numerator=1,denominator=1,date=null,source='identity';
      if(ledger.currency!==baseCurrency) {
        const rate=Object.hasOwn(rates,ledger.currency)?rates[ledger.currency]:null;
        if(!anObject(rate))throw new TypeError('Explicit FX rate required for '+ledger.currency);
        numerator=amount(rate.numerator);denominator=amount(rate.denominator);
        if(!numerator||!denominator)throw new RangeError('FX numerator/denominator must be positive');
        date=anDate(rate.date,'FX date');source=anText(rate.source,'FX source');
        if(date>asOf)throw new RangeError('FX rate date exceeds reconciliation cutoff');
      }
      const n=BigInt(numerator)*10n**BigInt(baseScale);
      const d=BigInt(denominator)*10n**BigInt(ledger.scale);
      const converted={};
      for(const field of ['gross','expected','actual','delta','refunded','outstanding','unexplained']) {
        converted[field]=anFxRound(BigInt(ledger.report.summary[field])*n,d);
      }
      fxRows.push({currency:ledger.currency,scale:ledger.scale,rate:{numerator,denominator},date,source,converted});
    }
    fxView={baseCurrency,baseScale,rounding:'half-away-from-zero; each ledger total separately',rows:fxRows};
  }
  return {version:1,asOf,units:'explicit-minor-units',ledgers,currencyConflicts,fxView};
}
