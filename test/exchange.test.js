import test from 'node:test';
import assert from 'node:assert/strict';
import { writeExcelReport, readExcelReport, readXLSXRows, mapERPJournal, resultsXLSX } from '../src/exchange.js';
import { orderFields, eventFields, reconcile } from '../src/engine.js';
import { demoData } from '../src/demo.js';
import { readFileSync } from 'node:fs';
test('native XLSX roundtrip, leading zeros, special characters, text-formula literals, exact big integers and original row evidence',async()=>{
  const rows=[{market:'Shopee',shop:'Demo & <test>',order_id:'0000000000000017',date:'2026-12-30',gross:Number.MAX_SAFE_INTEGER,admin:0,service:0,shipping:0,other:0}];
  const bytes=writeExcelReport(rows,orderFields);
  assert.equal(bytes[0],0x50);assert.equal(bytes[1],0x4b);
  assert.deepEqual((await readExcelReport(bytes,'orders')).map(({source,...r})=>r),rows);
  assert.equal((await readExcelReport(bytes,'orders'))[0].source,'report.xlsx [Report]#2');
  const vals=['=HYPERLINK("https://invalid.example")','+1-1','-1','@SUM(1,2)','_x003D_','literal <& \"'];
  assert.deepEqual((await readXLSXRows(writeExcelReport(vals.map(value=>({value})),['value']))).records.map(x=>x.value),vals);
});
test('roundtrip synthetic orders and events in Excel reproduces reconciliation and exports report',async()=>{
  const demo=demoData();
  const ordersSubset=demo.orders.slice(0,300), ids=new Set(ordersSubset.map(r=>r.order_id));
  const data={...demo,orders:ordersSubset,events:demo.events.filter(e=>ids.has(e.order_id))};
  const fields=(fs)=>[...fs,'currency'];
  const encode=(xs,fs)=>writeExcelReport(xs.map(r=>Object.fromEntries(fields(fs).map(f=>[f,f==='currency'?'IDR':r[f]??0]))),fields(fs));
  const orders=await readExcelReport(encode(data.orders,orderFields),'orders');
  const events=await readExcelReport(encode(data.events,eventFields),'events');
  const original=reconcile(data),current=reconcile({...data,orders,events});
  assert.deepEqual(current.summary,original.summary);
  const result=await readXLSXRows(resultsXLSX(current.rows));
  assert.equal(result.sheet,'Reconciliation');assert.equal(result.records.length,current.rows.length);
});
test('rejects numeric order ID, malformed ZIP and non-IDR',async()=>{
  const row={market:'Shopee',shop:'Demo',order_id:123,date:'2026-12-30',gross:10000};
  await assert.rejects(readExcelReport(writeExcelReport([row],Object.keys(row)),'orders'),/text/);
  assert.throws(()=>writeExcelReport([{x:1.1}],['x']),/whole/);
  const bytes=writeExcelReport([{x:'abc'}],['x']);bytes[65]^=1;
  await assert.rejects(readXLSXRows(bytes),/ZIP|CRC/);
  const wrong={...row,order_id:'001',currency:'USD'};
  await assert.rejects(readExcelReport(writeExcelReport([wrong],Object.keys(wrong)),'orders'),/IDR/);
});
test('explicit ERP mapping selects confirmed sales and preserves row numbers and IDs',()=>{
  const cfg={market:'Shopee',shop:'Demo',confirmedStatus:'Posted',map:{order_id:'Ref',date:'Day',gross:'Total',currency:'FX',status:'Status',admin:'Fee'}};
  const data='Ref,Day,Total,FX,Status,Fee\n0001,2026-12-30,10000,IDR,Draft,0\n0002,2026-12-30,12000,IDR,Posted,500\n0003,2026-12-31,3000,IDR,Posted,0';
  const rows=mapERPJournal(data,cfg,'fixture.csv');
  assert.equal(rows.length,2);assert.equal(rows[0].order_id,'0002');assert.equal(rows[0].source,'fixture.csv#3');assert.equal(rows[0].admin,500);
  assert.throws(()=>mapERPJournal(data.replace('IDR,Posted','USD,Posted'),cfg),/not IDR/);
  assert.throws(()=>mapERPJournal(data,{...cfg,map:{...cfg.map,currency:'Status'}}),/distinct/);
  assert.throws(()=>mapERPJournal(data,{...cfg,confirmedStatus:''}),/explicit/);
});
test('independently generated deflated OOXML fixture imports without third-party runtime dependency',async()=>{
  const bytes=readFileSync(new URL('./fixtures/exchange-independent.xlsx',import.meta.url));
  const result=await readExcelReport(bytes,'orders');
  assert.equal(result[0].order_id,'000004');assert.equal(result[0].gross,100000);
  assert.equal(result[0].source,'report.xlsx [Orders]#2');
});
test('independent formula and DTD fixtures are rejected; multi-sheet requires explicit selection',async()=>{
  const fixture=n=>readFileSync(new URL('./fixtures/'+n,import.meta.url));
  await assert.rejects(readXLSXRows(fixture('exchange-formula.xlsx')),/formula/);
  await assert.rejects(readXLSXRows(fixture('exchange-dtd.xlsx')),/DTD/);
  const multi=fixture('exchange-multisheet.xlsx');
  await assert.rejects(readXLSXRows(multi),/select one worksheet/);
  assert.equal((await readExcelReport(multi,'orders','standard','multi.xlsx',{sheet:'Orders'}))[0].order_id,'000004');
});
test('independently generated shared-string workbook retains text identifiers',async()=>{
  const bytes=readFileSync(new URL('./fixtures/exchange-shared.xlsx',import.meta.url));
  const [row]=await readExcelReport(bytes,'orders');
  assert.equal(row.order_id,'000004');assert.equal(row.gross,100000);
});
