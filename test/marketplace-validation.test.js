import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const script=resolve(root,'bin/validate-marketplace.js');
const samples={
  profile:resolve(root,'examples/validation/shopee/profile.json'),
  expected:resolve(root,'examples/validation/shopee/expected.json'),
  orders:resolve(root,'examples/marketplaces/shopee-example-v1-orders.csv'),
  events:resolve(root,'examples/marketplaces/shopee-example-v1-events.csv')
};
const fixtures=Object.fromEntries(Object.entries(samples).map(([k,p])=>[k,readFileSync(p,'utf8')]));
const json=(text)=>JSON.parse(text);
const output=(args)=>{
  const r=spawnSync(process.execPath,[script,...args],{encoding:'utf8',timeout:20000});
  assert.ifError(r.error);
  assert.equal(r.stderr,'','no stderr or raw errors');
  return {code:r.status,text:r.stdout,data:JSON.parse(r.stdout)};
};
function withTemp(fn) {
  const dir=mkdtempSync(join(tmpdir(),'payouttrace-validation-'));
  try {
    const paths=Object.fromEntries(Object.entries(fixtures).map(([k,text])=>{
      const p=join(dir,'PRIVATE_FILENAME_'+k+(k==='orders'||k==='events'?'.csv':'.json'));
      writeFileSync(p,text); return [k,p];
    }));
    const run=(extra=[],classification='synthetic')=>output([
      '--vendor','shopee','--data-class',classification,'--profile',paths.profile,'--expected',paths.expected,
      '--orders',paths.orders,'--events',paths.events,...extra
    ]);
    const patch=(which,fn)=>writeFileSync(paths[which],fn(fixtures[which]));
    return fn({dir,paths,patch,run});
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
function invalid(result,code) {
  assert.equal(result.code,1);
  assert.equal(result.data.status,'input-invalid');
  assert.equal(result.data.code,code);
  assert.doesNotMatch(result.text,/PRIVATE_FILENAME_|Demo01|0004|E01|seller_code|95000/);
}

test('CLI self-test is deterministic and classifies all three vendors as synthetic only',()=>{
  const first=output(['--self-test']), second=output(['--self-test']);
  assert.equal(first.code,0);
  assert.deepEqual(first,second);
  assert.equal(first.data.status,'all-synthetic-checks-passed');
  assert.deepEqual(first.data.vendors.map(x=>x.vendor),['shopee','tiktok-shop','tokopedia']);
  assert.equal(first.data.actualGate.eligible,false);
  for(const report of first.data.vendors) {
    assert.deepEqual(report.assertions,{evaluated:170,passed:170,failed:0,mismatches:{}});
    assert.equal(report.actualGate.eligible,false);
  }
  assert.doesNotMatch(first.text,/PRIVATE_FILENAME_|Demo01|0004|E01|seller_code|95000|49000|100000|2027-01-07/);
});

test('direct local CLI emits only aggregate checks; report is deterministic and never overwritten',()=>withTemp(({dir,run})=>{
  const target=join(dir,'result.json');
  const first=run(['--out',target]);
  assert.equal(first.code,0);
  assert.equal(first.data.status,'synthetic-checks-passed');
  assert.equal(readFileSync(target,'utf8'),first.text);
  assert.doesNotMatch(first.text,/PRIVATE_FILENAME_|Demo01|0004|E01|seller_code|95000|49000|2027-01-07/);
  const second=run();
  assert.equal(second.text,first.text);
  invalid(run(['--out',target]),'OUTPUT_MUST_BE_NEW_FILE');
  assert.equal(readFileSync(target,'utf8'),first.text);
}));

test('incomplete and ambiguous mapping, fabricated gross or nonzero default fees are rejected',()=>withTemp(({patch,run})=>{
  patch('profile',s=>{const p=json(s);delete p.orders.map.gross;return JSON.stringify(p);});
  invalid(run(),'PROFILE_INCOMPLETE');
  patch('profile',s=>{const p=json(s);p.orders.map.gross=p.orders.map.order_id;return JSON.stringify(p);});
  invalid(run(),'PROFILE_MAPPING_AMBIGUOUS');
  patch('profile',s=>{const p=json(s);delete p.orders.map.gross;p.orders.defaults.gross=100000;return JSON.stringify(p);});
  invalid(run(),'PROFILE_UNSAFE_DEFAULT');
  patch('profile',s=>{const p=json(s);delete p.orders.map.admin;p.orders.defaults.admin=8000;return JSON.stringify(p);});
  invalid(run(),'PROFILE_UNSAFE_DEFAULT');
}));

test('unknown, missing or private columns and unmapped event vocabulary fail closed',()=>withTemp(({patch,run})=>{
  patch('orders',s=>s.trimEnd().split('\n').map((r,i)=>r+','+(i?'PRIVATE_ROW_DATA':'private_contact')).join('\n'));
  invalid(run(),'UNMAPPED_OR_MISSING_SOURCE_COLUMN');
  patch('orders',s=>s.trimEnd().split('\n').map(r=>r.split(',').slice(0,-1).join(',')).join('\n'));
  invalid(run(),'UNMAPPED_OR_MISSING_SOURCE_COLUMN');
  patch('orders',()=>fixtures.orders);
  patch('events',s=>s.replace(',Settlement,',',payout,'));
  invalid(run(),'EVENT_KIND_NOT_MAPPED');
}));

test('independent manual oracle must be consistent; malformed JSON and unsafe number literals fail',()=>withTemp(({patch,run})=>{
  patch('expected',s=>{const o=json(s);o.orders[0].expected++;return JSON.stringify(o);});
  invalid(run(),'ORACLE_INCONSISTENT');
  patch('expected',s=>s.replace('"schemaVersion": 1','"schemaVersion": 1,"schema\\u0056ersion":1'));
  invalid(run(),'CONFIG_JSON_DUPLICATE_KEY');
  patch('expected',s=>s.replace('"gross": 100000','"gross": 100000.00000000001'));
  invalid(run(),'CONFIG_JSON_NONINTEGER');
  patch('expected',s=>{const o=json(s);o.review.expectedIndependentlyCalculated=false;return JSON.stringify(o);});
  invalid(run(),'REVIEW_INCOMPLETE');
  patch('expected',s=>{const o=json(s);o.events.push(o.events[0]);return JSON.stringify(o);});
  invalid(run(),'ORACLE_DUPLICATE_KEY');
}));

test('real discrepancy against an internally consistent oracle is reported as mismatch, not leaked',()=>withTemp(({patch,run})=>{
  patch('orders',s=>s.replace(',100000,',',100100,'));
  const r=run();
  assert.equal(r.code,2);
  assert.equal(r.data.status,'assertion-mismatch');
  assert.ok(r.data.assertions.failed>0);
  assert.ok(r.data.assertions.mismatches.ORDER_FIELDS>0);
  assert.ok(r.data.assertions.mismatches.ORDER_FINANCIAL>0);
  assert.doesNotMatch(r.text,/PRIVATE_FILENAME_|Demo01|0004|E01|100100|100000/);
}));

test('conflicting scoped event IDs and unsafe currency fail without exposing source values',()=>withTemp(({patch,run})=>{
  // Only one of the identical replayed event IDs is altered.
  patch('events',s=>s.replace('E03,Clawback,18000','E03,Clawback,18001'));
  invalid(run(),'ENGINE_INPUT_INVALID_OR_CONFLICT');
  patch('events',()=>fixtures.events);
  patch('profile',s=>{const p=json(s);p.orders.defaults.currency='USD';return JSON.stringify(p);});
  invalid(run(),'PROFILE_UNSAFE_DEFAULT');
}));

test('missing and extra replay rows remain distinct from financial discrepancies',()=>withTemp(({patch,run})=>{
  const rows=fixtures.events.trimEnd().split('\n');
  patch('events',()=>rows.filter((_,i)=>i!==4).join('\n'));
  const r=run();
  assert.equal(r.code,2);
  assert.equal(r.data.status,'assertion-mismatch');
  assert.ok(r.data.assertions.mismatches.RAW_AND_CUTOFF_COUNTS>0);
  assert.ok(r.data.assertions.mismatches.SUMMARY>0);
  assert.equal(r.data.assertions.mismatches.ORDER_FINANCIAL,undefined);
}));

test('real classification cannot be achieved by copying or reformatting bundled synthetic data',()=>withTemp(({patch,run})=>{
  invalid(run([],'authorized-anonymized'),'ORACLE_SCOPE_INVALID');
  patch('expected',s=>{const o=json(s);o.dataClass='authorized-anonymized';o.review.authorization='authorized-anonymized';
    o.formatRevision='Attempted reclassification';return JSON.stringify(o);});
  invalid(run([],'authorized-anonymized'),'SYNTHETIC_NOT_REAL');
  patch('orders',s=>s.replaceAll('\n','\r\n'));
  patch('events',s=>s.replaceAll('\n','\r\n'));
  invalid(run([],'authorized-anonymized'),'SYNTHETIC_NOT_REAL');
}));

test('an altered, still tiny synthetic sample is insufficient even if falsely self-attested as actual',()=>withTemp(({patch,run})=>{
  // Adversarial test: these data remain synthetic. Do NOT treat this as proof
  // of actual provenance. The gate must fail even with fake review flags.
  patch('expected',s=>{const o=json(s);o.dataClass='authorized-anonymized';o.review.authorization='authorized-anonymized';
    o.formatRevision='Attempted reclassification';for(const row of [...o.orders,...o.events])row.shop='ChangedDemo';
    return JSON.stringify(o);});
  patch('orders',s=>s.replaceAll('Demo01','ChangedDemo'));
  patch('events',s=>s.replaceAll('Demo01','ChangedDemo'));
  const r=run([],'authorized-anonymized');
  assert.equal(r.code,2);
  assert.equal(r.data.status,'actual-sample-incomplete');
  assert.equal(r.data.actualGate.eligible,false);
  assert.equal(r.data.actualGate.checks.enoughOrders,false);
  assert.equal(r.data.actualGate.checks.matchedSettlements,false);
  assert.equal(r.data.assertions.failed,0);
  assert.doesNotMatch(r.text,/ChangedDemo|Demo01|PRIVATE_FILENAME_/);
}));

test('actual-review files in the public checkout are prohibited',()=>{
  const r=output(['--vendor','shopee','--data-class','authorized-anonymized',
    '--profile',samples.profile,'--expected',samples.expected,'--orders',samples.orders,'--events',samples.events]);
  invalid(r,'PRIVATE_FILES_OUTSIDE_REPOSITORY_REQUIRED');
});
