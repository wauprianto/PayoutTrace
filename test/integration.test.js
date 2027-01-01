import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchOdooOrders } from '../src/odoo.js';
import { reconcile } from '../src/index.js';

const config={origin:'https://erp.example.invalid',database:'merchant',apiKey:'test-only',
  market:'Pasar',shop:'A',company:3,from:'2026-12-01',until:'2026-12-31',prefix:'SP-',pageSize:1};
const sale={id:10,client_order_ref:'SP-004',date_order:'2026-12-31 18:00:00',currency_id:[1,'IDR'],company_id:[3,'Merchant'],state:'sale',amount_total:50000};
const ok=rows=>({ok:true,json:async()=>rows});
test('Odoo adapter builds constrained read-only requests, paginates, converts UTC',async()=>{
  let calls=0;
  const orders=await fetchOdooOrders(config,async(url,request)=>{
    assert.equal(url,config.origin+'/json/2/sale.order/search_read');
    assert.equal(request.headers.Authorization,'bearer test-only');
    assert.equal(request.headers['X-Odoo-Database'],'merchant');
    assert.equal(request.redirect,'error');
    const body=JSON.parse(request.body);
    assert.deepEqual(body.domain[0],['id','>',calls?10:0]);
    assert.deepEqual(body.domain[2],['company_id','=',3]);
    assert.deepEqual(body.domain[3],['client_order_ref','=like','SP-%']);
    return ok(calls++ ? []:[sale]);
  });
  assert.equal(calls,2);assert.equal(orders[0].date,'2027-01-01');
  assert.equal(orders[0].order_id,'SP-004');
  assert.equal(reconcile({orders,events:[]}).summary.gross,50000);
});
test('Odoo rejects redirects, bad data, bad cursor and ambiguous credentials',async()=>{
  for (const options of [{origin:'http://example.org'},{origin:'https://user:pass@example.org'},
    {prefix:'%'},{company:0},{apiKey:''},{from:'bad'}]){
    await assert.rejects(fetchOdooOrders({...config,...options},()=>assert.fail('unexpected network')),/Invalid|Expected/);
  }
  await assert.rejects(fetchOdooOrders(config,async()=>({ok:false,status:403})),/403/);
  for(const change of [{currency_id:[2,'USD']},{amount_total:0.3},{client_order_ref:'NX-3'},{id:0},{}]) {
    await assert.rejects(fetchOdooOrders(config,async()=>ok([{...sale,...change}])));
  }
});
const run=(...args)=>spawnSync(process.execPath,['bin/payouttrace.js',...args],{encoding:'utf8'});
test('CLI supports several periods, writes detailed results, preserves older output',()=>{
  const folder=mkdtempSync(join(tmpdir(),'payouttrace-test-'));
  try {
    const out=join(folder,'run');
    const args=['run','--orders','examples/orders.csv','--events','examples/november.csv','--events',
      'examples/december.csv','--fail-on-findings','--out',out];
    const result=run(...args);
    assert.equal(result.status,2,result.stderr);
    const report=JSON.parse(readFileSync(join(out,'report.json'),'utf8'));
    assert.deepEqual(report.summary,JSON.parse(result.stdout));
    assert.equal(report.audit.replays.length,1);
    assert.equal(report.orphans.length,1);
    assert.equal(run(...args).status,1);
    assert.equal(run('run','--orders','examples/odoo.csv','--events','examples/mutasi.csv',
      '--profile','examples/profile.json','--fail-on-findings').status,0);
    assert.equal(run('run','--events','examples/november.csv').status,1);
  } finally { rmSync(folder,{recursive:true,force:true}); }
});
