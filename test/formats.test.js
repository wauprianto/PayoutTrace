import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCSV, readReport, reconcile, csv, resultsCSV, createRegistry } from '../src/index.js';
const sample=name=>readFileSync(new URL('../examples/'+name,import.meta.url),'utf8');
const load=(name,type,profile)=>readReport(sample(name),type,profile,name);
test('BOM, escaped quotes, delimiter and CRLF in fields',()=>{
  const text='\ufeffA,B\r\n"line 1\r\n2","01,""X"""\r\n';
  assert.deepEqual(parseCSV(text).records,[{A:'line 1\r\n2',B:'01,"X"'}]);
});
test('rejects duplicate columns, malformed quoting, ragged and missing fields',()=>{
  for(const raw of ['a,a\n1,2','a,b\n1','a\n"x','a\na"b','a\n"b"c']) assert.throws(()=>parseCSV(raw));
  assert.throws(()=>readReport('date,gross\n2026-09-12,1','orders'),/Missing column/);
  assert.throws(()=>readReport(sample('orders.csv').replace('105000','1.001'),'orders'));
  assert.throws(()=>readReport(sample('pesanan.csv').replace('105.000','1.05'),'orders','indonesia'));
});
test('standard reports retain source numbers and orphan evidence',()=>{
  const data=reconcile({orders:load('orders.csv','orders'),events:[...load('november.csv','events'),...load('december.csv','events')]});
  assert.equal(data.summary.unexplained,210000);
  assert.equal(data.audit.replays[0].original,'december.csv#9');
  assert.equal(data.orphans[0].order_id,'N-999');
  assert.equal(parseCSV(resultsCSV(data.rows)).records.length,6);
});
test('Indonesian profile, custom JSON and Odoo CSV agree',()=>{
  const custom=JSON.parse(sample('profile.json'));
  for(const [name,profile,events,ep] of [['pesanan.csv','indonesia','mutasi.csv','indonesia'],
      ['odoo.csv',custom,'mutasi.csv',custom],['odoo.csv','odoo','november.csv','odoo']]) {
    const data=reconcile({orders:load(name,'orders',profile),events:load(events,'events',ep)});
    assert.equal(data.summary.matched,1);
    assert.equal(data.summary.gross,105000);
  }
});
test('spreadsheet export guards formula identifiers while preserving numbers',()=>{
  const row=parseCSV(csv([{id:'=CMD()',other:' @fake',amount:-50}],['id','other','amount'])).records[0];
  assert.deepEqual(row,{id:"'=CMD()",other:"' @fake",amount:'-50'});
});
test('registry is isolated, explicit, JSON arrays supported',()=>{
  const registry=createRegistry().register('lines',text=>text.split('\n').map(x=>JSON.parse(x)));
  const orders=load('orders.csv','orders');
  const input=orders.map(x=>JSON.stringify(x)).join('\n');
  assert.deepEqual(registry.read('lines',input,'orders'),orders);
  assert.equal(registry.read('standard',JSON.stringify(orders),'orders').length,6);
  assert.throws(()=>registry.register('lines',()=>[]));
  assert.throws(()=>createRegistry().read('lines',input,'orders'));
  assert.throws(()=>readReport('[]','orders','unknown'));
});
