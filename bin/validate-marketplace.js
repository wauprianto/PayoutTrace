#!/usr/bin/env node
// Local beta validation only. Never print input values, source paths, or raw engine errors.
import { parseArgs } from 'node:util';
import { readFile, lstat, writeFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, relative, isAbsolute, dirname, sep } from 'node:path';
import { components, orderFields, eventFields, kinds, profiles, validDate, parseCSV, readReport, reconcile } from '../src/index.js';

const PACKAGE_ROOT = await realpath(fileURLToPath(new URL('../',import.meta.url)));
const TOOL_VERSION = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
const MARKETS = Object.freeze({ shopee: 'Shopee', 'tiktok-shop': 'TikTok Shop', tokopedia: 'Tokopedia' });
const CLASSES = ['synthetic', 'authorized-anonymized'];
const MAX_BYTES = 16 * 1024 * 1024; // this is a reviewer sample harness, not a bulk importer
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
const MAX_FILES = 12;
const FLAGS = ['double_payout','excess_refund','early_event','excess_fee','unpaid','fee_review','short','over','net_review'];
const MONEY_FIELDS = ['gross','amount',...components];
const FINANCIAL = ['credits','debits','refunded','plannedFees','chargedFees','expected','actual','delta','residual'];
const SUMMARY = ['orders','matched','unpaid','feeReview','doublePayout','refunds','crossPeriod','replayedRows','orphanEvents',
  'gross','expected','actual','delta','refunded','outstanding','unexplained'];
const CONTROL_COUNTS = ['rawOrders','rawEvents','futureOrders','futureEvents','replayedOrders','replayedEvents'];
const REVIEW = ['onlyMappedAnonymizedFields','stablePseudonymousKeys','allOrderAndEventRowsAccounted',
  'grossAndNetDefinitionsReviewed','feeComponentsAndZeroDefaultsReviewed','refundAndDebitSemanticsReviewed',
  'statementPeriodAndCutoffReviewed','unsupportedBatchAndCurrencyCasesExcluded','expectedIndependentlyCalculated'];
const signedSummary = new Set(['expected','actual','delta']);
const signedFinancial = new Set(['chargedFees','expected','actual','delta','residual']);
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

class ValidationInputError extends Error {
  constructor(code) { super(code); this.code = code; }
}
function requireInput(ok, code) { if (!ok) throw new ValidationInputError(code); }
function exactKeys(value, keys, code) {
  requireInput(plain(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value,key)), code);
}
function safeInt(value, signed, code) {
  requireInput(Number.isSafeInteger(value) && (signed || value >= 0), code);
  return value === 0 ? 0 : value;
}
function safeSum(values) {
  let n = 0n;
  for (const value of values) n += BigInt(value);
  requireInput(n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= -BigInt(Number.MAX_SAFE_INTEGER), 'CONTROL_OVERFLOW');
  return Number(n);
}
const key = (record, field = 'order_id') => JSON.stringify([record.market,record.shop,record[field]]);
const same = (a,b) => Object.is(a,b) || a === b;
const sameArray = (a,b) => a.length === b.length && a.every((v,i) => same(v,b[i]));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Oracle/profile files are configuration data, not marketplace exports. Strict
// integers are sufficient here. Check lexical numeric tokens before rounding,
// and reject duplicate *decoded* object keys anywhere, even escaped aliases.
function strictConfigJSON(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new ValidationInputError('CONFIG_JSON_INVALID'); }
  const token = /"(?:[^"\\]|\\[\s\S])*"(?:\s*:)?|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  const stack = [];
  for (const [t] of text.matchAll(token)) {
    if (t === '{') stack.push(new Set());
    else if (t === '[') stack.push(null);
    else if (t === '}' || t === ']') stack.pop();
    else if (t.startsWith('"') && t.endsWith(':')) {
      const frame = stack.at(-1), k = JSON.parse(t.slice(0,-1).trimEnd());
      requireInput(frame && !frame.has(k),'CONFIG_JSON_DUPLICATE_KEY');
      frame.add(k);
    } else if (/^-?\d/.test(t)) {
      requireInput(/^-?\d+$/.test(t) && Number.isSafeInteger(Number(t)), 'CONFIG_JSON_NONINTEGER');
    }
  }
  return parsed;
}

async function readLocal(path, budget) {
  let bytes;
  try {
    const stat = await lstat(path);
    requireInput(stat.isFile() && !stat.isSymbolicLink(), 'INPUT_NOT_REGULAR_FILE');
    requireInput(stat.size <= MAX_BYTES && budget.used + stat.size <= MAX_TOTAL_BYTES, 'INPUT_SIZE_LIMIT');
    bytes = await readFile(path);
    requireInput(bytes.length <= MAX_BYTES && budget.used + bytes.length <= MAX_TOTAL_BYTES, 'INPUT_SIZE_LIMIT');
    budget.used += bytes.length;
    return { bytes, text: new TextDecoder('utf-8',{fatal:true}).decode(bytes) };
  } catch (err) {
    if (err instanceof ValidationInputError) throw err;
    throw new ValidationInputError('INPUT_READ_OR_ENCODING');
  }
}

function effectiveProfile(profile,role,market) {
  // No implicit inherited options in a reviewer profile. Each role carries its
  // complete format contract so absence of a fee/currency mapping is visible.
  exactKeys(profile,['orders','events'],'PROFILE_INCOMPLETE');
  const p = profile[role];
  requireInput(plain(p) && Object.keys(p).every(k=>['map','defaults','delimiter','date','money','kinds'].includes(k)),
    'PROFILE_INCOMPLETE');
  requireInput(plain(p.map) && plain(p.defaults) && ['iso','dmy','datetime'].includes(p.date) &&
    ['integer','fixed','id'].includes(p.money) && [',',';','\t','|'].includes(p.delimiter), 'PROFILE_INCOMPLETE');
  if (role==='events') requireInput(plain(p.kinds) && Object.keys(p.kinds).length>0 &&
    Object.values(p.kinds).every(v=>kinds.includes(v)), 'PROFILE_INCOMPLETE');
  else requireInput(!Object.hasOwn(p,'kinds'), 'PROFILE_INCOMPLETE');
  const fields = [...(role==='orders'?orderFields:eventFields),'currency'];
  const headers = new Set();
  for (const f of fields) {
    const mapped = Object.hasOwn(p.map,f), fixed = Object.hasOwn(p.defaults,f);
    requireInput(mapped !== fixed, 'PROFILE_INCOMPLETE');
    if (mapped) {
      const h = p.map[f];
      requireInput(typeof h==='string' && h.trim()===h && h.length>0 && !headers.has(h), 'PROFILE_MAPPING_AMBIGUOUS');
      headers.add(h);
    } else {
      const value=p.defaults[f];
      // A fixed vendor and IDR are acceptable when independently confirmed.
      // All other identifiers, dates, event kind, gross and amounts must be
      // represented in source columns; only expressly absent fees default zero.
      requireInput((f==='market' && value===market) || (f==='currency' && value==='IDR') ||
        (components.includes(f) && (value===0 || value==='0')), 'PROFILE_UNSAFE_DEFAULT');
    }
  }
  requireInput([...Object.keys(p.map),...Object.keys(p.defaults)].every(f=>fields.includes(f)), 'PROFILE_INCOMPLETE');
  // readReport accepts optional defaults if a canonical same-named column
  // exists. Prevent a canonical header collision from silently overriding them.
  requireInput(Object.keys(p.defaults).every(f=>!headers.has(f)), 'PROFILE_MAPPING_AMBIGUOUS');
  return { headers,p };
}

function inspectColumns(text,p,headers,role) {
  let raw;
  try {
    const input=text.replace(/^\uFEFF/,'');
    if (input.trimStart().startsWith('[')) {
      raw=JSON.parse(input.trimStart());
      requireInput(Array.isArray(raw),'INVALID_REPORT_ROWS');
      for (const record of raw) {
        requireInput(plain(record),'INVALID_REPORT_ROWS');
        requireInput(Object.keys(record).length===headers.size &&
          Object.keys(record).every(h=>headers.has(h)),'UNMAPPED_OR_MISSING_SOURCE_COLUMN');
      }
    } else {
      const parsed=parseCSV(input,p.delimiter);
      requireInput(parsed.headers.length===headers.size && parsed.headers.every(h=>headers.has(h)),
        'UNMAPPED_OR_MISSING_SOURCE_COLUMN');
      raw=parsed.records;
    }
    if(role==='events') {
      requireInput(raw.every(row=>typeof row[p.map.kind]==='string' && Object.hasOwn(p.kinds,row[p.map.kind])),
        'EVENT_KIND_NOT_MAPPED');
    }
    return raw.length;
  } catch(e) {
    if (e instanceof ValidationInputError) throw e;
    throw new ValidationInputError(role==='orders'?'ORDERS_FORMAT_INVALID':'EVENTS_FORMAT_INVALID');
  }
}

function validateCanonical(record,role,market) {
  const fields=role==='orders'?orderFields:eventFields;
  for(const f of fields) {
    const value=record[f];
    if (MONEY_FIELDS.includes(f)) {
      safeInt(value, role==='events' && components.includes(f),'ORACLE_AMOUNT_INVALID');
    } else {
      requireInput(typeof value==='string' && value.trim()===value && value.length>0 && value.length<=160 &&
        !/[\u0000-\u001f\u007f]/.test(value),'ORACLE_KEY_INVALID');
    }
  }
  requireInput(record.market===market && validDate(record.date),'ORACLE_SCOPE_INVALID');
  if(role==='events') {
    requireInput(kinds.includes(record.kind),'ORACLE_KIND_INVALID');
    requireInput(record.kind==='payout' || components.every(c=>record[c]===0),'ORACLE_AMOUNT_INVALID');
    requireInput(record.amount>0 || record.kind==='payout' && components.some(c=>record[c]!==0),'ORACLE_AMOUNT_INVALID');
  }
}

function uniqueIndex(rows, idField) {
  const map=new Map();
  for(const row of rows) {
    const k=key(row,idField);
    requireInput(!map.has(k),'ORACLE_DUPLICATE_KEY');
    map.set(k,row);
  }
  return map;
}

function validateOracle(oracle,vendor,classification,market) {
  exactKeys(oracle,['schemaVersion','vendor','dataClass','formatRevision','cutoff','currency','review','controls','orders','events','summary'],
    'ORACLE_SCHEMA_INVALID');
  requireInput(oracle.schemaVersion===1 && oracle.vendor===vendor && oracle.dataClass===classification &&
    oracle.currency==='IDR' && validDate(oracle.cutoff) && typeof oracle.formatRevision==='string' &&
    oracle.formatRevision.trim().length>0 && oracle.formatRevision.length<=100,'ORACLE_SCOPE_INVALID');
  exactKeys(oracle.review,[...REVIEW,'authorization'],'REVIEW_INCOMPLETE');
  requireInput(REVIEW.every(k=>oracle.review[k]===true) &&
    oracle.review.authorization===(classification==='synthetic'?'synthetic-only':'authorized-anonymized'),'REVIEW_INCOMPLETE');
  const controls=oracle.controls;
  exactKeys(controls,[...CONTROL_COUNTS,'statementPayout','statementRefund','statementDebit','statementFees'],'ORACLE_SCHEMA_INVALID');
  for(const f of [...CONTROL_COUNTS,'statementPayout','statementRefund','statementDebit']) safeInt(controls[f],false,'ORACLE_AMOUNT_INVALID');
  exactKeys(controls.statementFees,components,'ORACLE_SCHEMA_INVALID');
  for(const c of components) safeInt(controls.statementFees[c],true,'ORACLE_AMOUNT_INVALID');

  requireInput(Array.isArray(oracle.orders) && oracle.orders.length>0 &&
    Array.isArray(oracle.events) && oracle.events.length>0,'ORACLE_EMPTY');
  for(const row of oracle.orders) {
    exactKeys(row,[...orderFields,...FINANCIAL,'charged','flags','status','crossPeriod'],'ORACLE_SCHEMA_INVALID');
    validateCanonical(row,'orders',market);
    requireInput(row.date<=oracle.cutoff,'ORACLE_SCOPE_INVALID');
    for(const f of FINANCIAL) safeInt(row[f],signedFinancial.has(f),'ORACLE_AMOUNT_INVALID');
    exactKeys(row.charged,components,'ORACLE_SCHEMA_INVALID');
    for(const c of components) safeInt(row.charged[c],true,'ORACLE_AMOUNT_INVALID');
    requireInput(Array.isArray(row.flags) && new Set(row.flags).size===row.flags.length &&
      row.flags.every(f=>FLAGS.includes(f)) && row.status===(row.flags[0]??'matched') &&
      typeof row.crossPeriod==='boolean','ORACLE_FLAGS_INVALID');
    // Manual arithmetic checks do not rely on the production reconcile code.
    requireInput(row.plannedFees===safeSum(components.map(c=>row[c])) &&
      row.chargedFees===safeSum(components.map(c=>row.charged[c])) &&
      row.expected===safeSum([row.gross,-row.plannedFees,-row.refunded]) &&
      row.actual===safeSum([row.credits,-row.debits]) &&
      row.delta===safeSum([row.actual,-row.expected]),'ORACLE_INCONSISTENT');
  }
  for(const event of oracle.events) {
    exactKeys(event,eventFields,'ORACLE_SCHEMA_INVALID');
    validateCanonical(event,'events',market);
    requireInput(event.date<=oracle.cutoff,'ORACLE_SCOPE_INVALID');
  }
  exactKeys(oracle.summary,SUMMARY,'ORACLE_SCHEMA_INVALID');
  for(const f of SUMMARY) safeInt(oracle.summary[f],signedSummary.has(f),'ORACLE_AMOUNT_INVALID');
  const orders=uniqueIndex(oracle.orders,'order_id'), events=uniqueIndex(oracle.events,'event_id');
  requireInput(controls.rawOrders===safeSum([orders.size,controls.futureOrders,controls.replayedOrders]) &&
    controls.rawEvents===safeSum([events.size,controls.futureEvents,controls.replayedEvents]),'ORACLE_INCONSISTENT');

  // Validate manual totals independently against the reviewer's event inventory
  // (including reviewed orphan events) and the independent per-order oracle.
  const statement = ledgerControls(oracle.events);
  requireInput(statement.statementPayout===controls.statementPayout && statement.statementRefund===controls.statementRefund &&
    statement.statementDebit===controls.statementDebit && components.every(c=>statement.statementFees[c]===controls.statementFees[c]),
    'ORACLE_INCONSISTENT');
  const byOrder=groupEvents(oracle.events);
  for(const row of oracle.orders) {
    const linked=byOrder.get(key(row))??[];
    const sums=ledgerControls(linked);
    const payouts=linked.filter(e=>e.kind==='payout');
    const pending=payouts.length===0 && sums.statementDebit===0 && row.expected>0;
    const unexplained=pending?0:safeSum([row.delta,...(payouts.length?[row.chargedFees,-row.plannedFees]:[])]);
    const cross=linked.some(e=>e.kind==='refund' && e.date.slice(0,7)!==row.date.slice(0,7));
    requireInput(row.credits===sums.statementPayout && row.debits===sums.statementDebit &&
      row.refunded===sums.statementRefund && components.every(c=>row.charged[c]===sums.statementFees[c]) &&
      row.residual===unexplained && row.crossPeriod===cross && row.flags.includes('unpaid')===pending,
      'ORACLE_INCONSISTENT');
  }
  const unmatched=oracle.events.filter(e=>!orders.has(key(e)));
  const orderCounts={
    orders:orders.size,matched:oracle.orders.filter(r=>r.status==='matched').length,
    unpaid:oracle.orders.filter(r=>r.flags.includes('unpaid')).length,
    feeReview:oracle.orders.filter(r=>r.flags.includes('fee_review')).length,
    doublePayout:oracle.orders.filter(r=>r.flags.includes('double_payout')).length,
    refunds:oracle.orders.filter(r=>r.refunded>0).length,crossPeriod:oracle.orders.filter(r=>r.crossPeriod).length,
    replayedRows:safeSum([controls.replayedOrders,controls.replayedEvents]),orphanEvents:unmatched.length,
    gross:safeSum(oracle.orders.map(r=>r.gross)),expected:safeSum(oracle.orders.map(r=>r.expected)),
    actual:safeSum(oracle.orders.map(r=>r.actual)),delta:safeSum(oracle.orders.map(r=>r.delta)),
    refunded:safeSum(oracle.orders.map(r=>r.refunded)),
    outstanding:safeSum(oracle.orders.filter(r=>r.flags.includes('unpaid')).map(r=>r.expected)),
    unexplained:safeSum(oracle.orders.map(r=>Math.abs(r.residual)))
  };
  requireInput(SUMMARY.every(k=>oracle.summary[k]===orderCounts[k]),'ORACLE_INCONSISTENT');
  return {orders,events,unmatched};
}

function groupEvents(events) {
  const groups=new Map();
  for(const event of events) {
    const k=key(event), list=groups.get(k)??[];
    list.push(event); groups.set(k,list);
  }
  return groups;
}

function ledgerControls(events) {
  return {
    statementPayout:safeSum(events.filter(e=>e.kind==='payout').map(e=>e.amount)),
    statementRefund:safeSum(events.filter(e=>e.kind==='refund').map(e=>e.amount)),
    statementDebit:safeSum(events.filter(e=>e.kind==='debit').map(e=>e.amount)),
    statementFees:Object.fromEntries(components.map(c=>[c,safeSum(events.filter(e=>e.kind==='payout').map(e=>e[c]))]))
  };
}

function assertions() {
  let evaluated=0, passed=0;
  const mismatches=Object.create(null);
  return {
    check(ok,category) { evaluated++; if(ok) passed++; else mismatches[category]=(mismatches[category]??0)+1; },
    result() { return {evaluated,passed,failed:evaluated-passed,mismatches}; }
  };
}

function checkResults(report,oracle,index,counts) {
  const a=assertions();
  for(const f of CONTROL_COUNTS) a.check(counts[f]===oracle.controls[f],'RAW_AND_CUTOFF_COUNTS');
  for(const f of SUMMARY) a.check(report.summary[f]===oracle.summary[f],'SUMMARY');
  const actualOrders=new Map(report.rows.map(r=>[key(r),r]));
  a.check(actualOrders.size===index.orders.size,'ORDER_MEMBERSHIP');
  for(const [k,expected] of index.orders) {
    const actual=actualOrders.get(k);
    a.check(Boolean(actual),'ORDER_MEMBERSHIP');
    if(!actual) continue;
    for(const f of orderFields) a.check(same(actual[f],expected[f]),'ORDER_FIELDS');
    for(const f of FINANCIAL) a.check(same(actual[f],expected[f]),'ORDER_FINANCIAL');
    for(const c of components) {
      const fee=actual.fees.find(f=>f.name===c);
      a.check(fee && same(fee.expected,expected[c]) && same(fee.charged,expected.charged[c]) &&
        same(fee.delta,safeSum([expected.charged[c],-expected[c]])),'ORDER_FEE_COMPONENT');
    }
    a.check(sameArray(actual.flags,expected.flags),'ORDER_FLAGS');
    a.check(actual.status===expected.status,'ORDER_STATUS');
    a.check(actual.crossPeriod===expected.crossPeriod,'CROSS_PERIOD');
  }
  const actualEvents=report.rows.flatMap(r=>r.events).concat(report.orphans);
  const actualById=new Map(actualEvents.map(e=>[key(e,'event_id'),e]));
  a.check(actualById.size===index.events.size && actualById.size===actualEvents.length,'EVENT_MEMBERSHIP');
  for(const [k,expected] of index.events) {
    const actual=actualById.get(k);
    a.check(Boolean(actual),'EVENT_MEMBERSHIP');
    if(actual) for(const f of eventFields) a.check(same(actual[f],expected[f]),'EVENT_FIELDS');
  }
  const actualOrphans=new Set(report.orphans.map(e=>key(e,'event_id')));
  a.check(actualOrphans.size===index.unmatched.length &&
    index.unmatched.every(e=>actualOrphans.has(key(e,'event_id'))),'ORPHAN_MEMBERSHIP');
  const cash=ledgerControls(actualEvents);
  for(const f of ['statementPayout','statementRefund','statementDebit']) a.check(cash[f]===oracle.controls[f],'STATEMENT_CONTROL');
  for(const c of components) a.check(cash.statementFees[c]===oracle.controls.statementFees[c],'STATEMENT_CONTROL');
  return {assertions:a.result(), actualEvents};
}

function realCoverage(report,events) {
  const statementPeriods=new Set(events.filter(e=>e.kind==='payout' || e.kind==='debit').map(e=>e.date.slice(0,7))).size;
  const matchedWithPayout=report.rows.filter(r=>r.status==='matched' && r.credits>0).length;
  const crossMonthRefunds=report.rows.filter(r=>r.crossPeriod && r.refunded>0).length;
  const matchedCrossMonthRefunds=report.rows.filter(r=>r.status==='matched' && r.crossPeriod && r.refunded>0).length;
  const matchedWithRefundAndDebit=report.rows.filter(r=>r.status==='matched' && r.refunded>0 && r.debits>0).length;
  return {
    uniqueOrders:report.rows.length,uniqueEvents:events.length,statementPeriods,matchedWithPayout,crossMonthRefunds,matchedCrossMonthRefunds,
    matchedWithRefundAndDebit,
    multiplePayoutOrders:report.rows.filter(r=>r.events.filter(e=>e.kind==='payout').length>1).length,
    feeReviewOrders:report.summary.feeReview,unpaidOrders:report.summary.unpaid,
    reviewedReplayRows:report.summary.replayedRows, reviewedOrphanEvents:report.summary.orphanEvents
  };
}

function canonicalFingerprint(rows,role) {
  const fields=role==='orders'?orderFields:eventFields;
  const values=rows.map(row=>JSON.stringify(fields.map(f=>typeof row[f]==='string'?row[f].trim():row[f]??0))).sort();
  return sha(Buffer.from(JSON.stringify(values),'utf8'));
}
async function knownFixtureHashes() {
  const rawHashes=new Set(), canonical={orders:new Set(),events:new Set()};
  // Bundled input fixtures are explicitly synthetic. Byte-for-byte copies and
  // equivalent normalized whole fixtures cannot be re-labelled as real.
  for(const name of Object.keys(MARKETS)) for(const role of ['orders','events']) {
    try {
      const profile=name+'-example-v1';
      const raw=await readFile(new URL('../examples/marketplaces/'+profile+'-'+role+'.csv',import.meta.url));
      rawHashes.add(sha(raw));
      canonical[role].add(canonicalFingerprint(readReport(raw.toString('utf8'),role,profiles[profile]),role));
    } catch { throw new ValidationInputError('BUNDLED_FIXTURE_MISSING'); }
  }
  return {rawHashes,canonical};
}

function outsidePackage(path) {
  const r=relative(PACKAGE_ROOT,path);
  return r==='..' || r.startsWith('..'+sep) || isAbsolute(r);
}
async function requireOutsidePackage(path,output=false) {
  try {
    const actual=await realpath(output?dirname(resolve(path)):path);
    requireInput(outsidePackage(actual),'PRIVATE_FILES_OUTSIDE_REPOSITORY_REQUIRED');
  } catch(e) {
    if(e instanceof ValidationInputError) throw e;
    throw new ValidationInputError('INPUT_READ_OR_ENCODING');
  }
}

export async function validateMarketplace({vendor,dataClass,profilePath,expectedPath,ordersPaths,eventsPaths}) {
  requireInput(Object.hasOwn(MARKETS,vendor) && CLASSES.includes(dataClass),'USAGE_INVALID');
  requireInput(Array.isArray(ordersPaths) && Array.isArray(eventsPaths) && ordersPaths.length>0 && eventsPaths.length>0 &&
    ordersPaths.length+eventsPaths.length<=MAX_FILES && typeof profilePath==='string' &&
    typeof expectedPath==='string','USAGE_INVALID');
  const market=MARKETS[vendor], budget={used:0};
  if(dataClass==='authorized-anonymized') {
    for(const path of [profilePath,expectedPath,...ordersPaths,...eventsPaths]) await requireOutsidePackage(path);
  }
  const profile=strictConfigJSON((await readLocal(profilePath,budget)).text);
  const oracle=strictConfigJSON((await readLocal(expectedPath,budget)).text);
  const profileValidation=Object.fromEntries(['orders','events'].map(role=>[role,effectiveProfile(profile,role,market)]));
  const expectedIndex=validateOracle(oracle,vendor,dataClass,market);
  const fixtures=dataClass==='authorized-anonymized'?await knownFixtureHashes():null;
  // An illustrative example profile itself cannot be attested as real evidence.
  requireInput(dataClass==='synthetic' || !/synthetic|example|demo/i.test(oracle.formatRevision),'SYNTHETIC_NOT_REAL');
  const input={orders:[],events:[]};
  for(const [role,paths] of [['orders',ordersPaths],['events',eventsPaths]]) {
    const {headers,p}=profileValidation[role];
    for(const path of paths) {
      const {bytes,text}=await readLocal(path,budget);
      requireInput(!fixtures?.rawHashes.has(sha(bytes)),'SYNTHETIC_NOT_REAL');
      const rawCount=inspectColumns(text,p,headers,role);
      let rows;
      try { rows=readReport(text,role,profile,role); }
      catch { throw new ValidationInputError(role==='orders'?'ORDERS_FORMAT_INVALID':'EVENTS_FORMAT_INVALID'); }
      requireInput(rows.length===rawCount,'FORMAT_ROW_LOSS');
      requireInput(!fixtures?.canonical[role].has(canonicalFingerprint(rows,role)),'SYNTHETIC_NOT_REAL');
      requireInput(rows.every(row=>row.market===market),'SOURCE_SCOPE_INVALID');
      for (const row of rows) input[role].push(row);
    }
  }
  requireInput(input.orders.length>0 && input.events.length>0,'INPUT_EMPTY');
  for(const role of ['orders','events']) requireInput(!fixtures?.canonical[role].has(canonicalFingerprint(input[role],role)),'SYNTHETIC_NOT_REAL');
  let report;
  try { report=reconcile({...input,asOf:oracle.cutoff,tolerance:0,feeTolerance:0}); }
  catch { throw new ValidationInputError('ENGINE_INPUT_INVALID_OR_CONFLICT'); }
  const counts={rawOrders:input.orders.length,rawEvents:input.events.length,
    futureOrders:report.audit.futureOrders,futureEvents:report.audit.futureEvents,
    replayedOrders:report.audit.replays.filter(r=>r.type==='order').length,
    replayedEvents:report.audit.replays.filter(r=>r.type==='event').length};
  const checked=checkResults(report,oracle,expectedIndex,counts);
  const coverage=realCoverage(report,checked.actualEvents);
  // A sample gate is intentionally stricter than the synthetic self-test.
  // It is a minimum evidence threshold, not a statement that all vendor
  // formats/versions are supported or that a professional accounting audit occurred.
  const gate={
    enoughOrders:coverage.uniqueOrders>=30, enoughStatementPeriods:coverage.statementPeriods>=2,
    matchedSettlements:coverage.matchedWithPayout>=5, crossMonthRefund:coverage.matchedCrossMonthRefunds>=1,
    refundAndDebitSettlement:coverage.matchedWithRefundAndDebit>=1
  };
  const pass=checked.assertions.failed===0;
  const gatePassed=Object.values(gate).every(Boolean);
  const status=!pass?'assertion-mismatch':dataClass==='synthetic'?'synthetic-checks-passed':
    gatePassed?'actual-sample-checks-passed-review-required':'actual-sample-incomplete';
  return {
    report:{schemaVersion:1,toolVersion:TOOL_VERSION,vendor,dataClass,status,assertions:checked.assertions,
      coverage,actualGate:dataClass==='synthetic'?{eligible:false,reason:'synthetic-not-real'}:
        {eligible:pass && gatePassed,checks:gate,independentHumanSignoffStillRequired:true}},
    exitCode:!pass || dataClass!=='synthetic' && !gatePassed?2:0
  };
}

const HELP = `PayoutTrace local marketplace validation (private sample, no network)
  node bin/validate-marketplace.js --self-test
  node bin/validate-marketplace.js --vendor shopee|tiktok-shop|tokopedia
    --data-class synthetic|authorized-anonymized --profile REVIEW_PROFILE.json
    --orders ORDERS.csv [--orders MORE.csv] --events EVENTS.csv [--events MORE.csv]
    --expected INDEPENDENT_ORACLE.json [--out NEW_AGGREGATE_REPORT.json]
Report excludes row data, IDs, money amounts and input paths. Run only authorized,
anonymized extracts on a trusted machine; see docs/marketplace-validation.md.`;

async function main() {
  try {
    const parsed=parseArgs({args:process.argv.slice(2), options:{
      'self-test':{type:'boolean'},help:{type:'boolean'},vendor:{type:'string'},
      'data-class':{type:'string'},profile:{type:'string'},expected:{type:'string'},
      orders:{type:'string',multiple:true},events:{type:'string',multiple:true},out:{type:'string'}
    }});
    const v=parsed.values;
    if(v.help) { console.log(HELP); return; }
    let result;
    if(v['self-test']) {
      requireInput(Object.keys(v).every(k=>['self-test','out'].includes(k)),'USAGE_INVALID');
      const checks=[];
      for(const vendor of Object.keys(MARKETS)) {
        const base='../examples/validation/'+vendor+'/';
        const r=await validateMarketplace({vendor,dataClass:'synthetic',
          profilePath:fileURLToPath(new URL(base+'profile.json',import.meta.url)),
          expectedPath:fileURLToPath(new URL(base+'expected.json',import.meta.url)),
          ordersPaths:[fileURLToPath(new URL('../examples/marketplaces/'+vendor+'-example-v1-orders.csv',import.meta.url))],
          eventsPaths:[fileURLToPath(new URL('../examples/marketplaces/'+vendor+'-example-v1-events.csv',import.meta.url))]});
        checks.push(r);
      }
      result={report:{schemaVersion:1,toolVersion:TOOL_VERSION,dataClass:'synthetic',status:checks.every(x=>x.exitCode===0)?
        'all-synthetic-checks-passed':'synthetic-checks-failed',vendors:checks.map(x=>x.report),
        actualGate:{eligible:false,reason:'synthetic-not-real'}},exitCode:checks.some(x=>x.exitCode!==0)?2:0};
    } else {
      result=await validateMarketplace({vendor:v.vendor,dataClass:v['data-class'],profilePath:v.profile,
        expectedPath:v.expected,ordersPaths:v.orders,eventsPaths:v.events});
    }
    const json=JSON.stringify(result.report,null,2)+'\n';
    if(v.out) {
      if(v['data-class']==='authorized-anonymized') await requireOutsidePackage(v.out,true);
      try { await writeFile(v.out,json,{mode:0o600,flag:'wx'}); }
      catch { throw new ValidationInputError('OUTPUT_MUST_BE_NEW_FILE'); }
    }
    process.stdout.write(json);
    process.exitCode=result.exitCode;
  } catch (error) {
    // Do not leak underlying parser/engine messages: duplicate IDs and
    // filenames are included in some of those diagnostic messages.
    const code=error instanceof ValidationInputError?error.code:
      error?.code?.startsWith?.('ERR_PARSE_ARGS')?'USAGE_INVALID':'VALIDATION_INPUT_INVALID';
    process.stdout.write(JSON.stringify({schemaVersion:1,toolVersion:TOOL_VERSION,status:'input-invalid',code})+'\n');
    process.exitCode=1;
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) await main();
