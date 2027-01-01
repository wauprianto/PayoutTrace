import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchOdooOrders } from '../src/odoo.js';

const config = { origin: 'https://odoo.example.invalid', database: 'merchant', apiKey: 'synthetic-key',
  company: 12, market: 'Marketplace', shop: 'North', prefix: 'SH-', from: '2026-12-01',
  until: '2026-12-31', pageSize: 2 };
const sale = { id: 4, client_order_ref: 'SH-001', date_order: '2026-12-31 17:00:00',
  amount_total: 135000, currency_id: [100, 'IDR'], company_id: [12, 'North Company'], state: 'sale' };
const ok = rows => ({ ok: true, json: async () => rows });

test('Odoo API pins allowed company, state, prefix, UTC date bounds and minimum fields', async () => {
  const requests = [];
  const result = await fetchOdooOrders(config, async (url, req) => {
    assert.equal(url, config.origin + '/json/2/sale.order/search_read');
    assert.equal(req.method, 'POST');
    assert.equal(req.redirect, 'error');
    assert.equal(req.headers.Authorization, 'bearer synthetic-key');
    assert.equal(req.headers['X-Odoo-Database'], 'merchant');
    assert.ok(req.signal instanceof AbortSignal);
    requests.push(JSON.parse(req.body));
    if (requests.length === 1) return ok([sale, {...sale, id: 7, client_order_ref: 'SH-002'}]);
    return ok([{...sale, id: 9, client_order_ref: 'SH-003', date_order: '2026-12-01 00:00:00'}]);
  });
  assert.deepEqual(requests[0].context, { allowed_company_ids: [12], lang: 'en_US', tz: 'UTC' });
  assert.deepEqual(requests[0].domain, [['id','>',0], ['state','=','sale'], ['company_id','=',12],
    ['client_order_ref','=like','SH-%'], ['date_order','>=','2026-12-01 00:00:00'],
    ['date_order','<=','2026-12-31 23:59:59']]);
  assert.equal(requests[0].order, 'id asc');
  assert.deepEqual(requests[0].fields, ['id','client_order_ref','date_order','amount_total','currency_id','company_id','state']);
  assert.deepEqual(requests[1].domain[0], ['id','>',7]);
  assert.deepEqual(result.map(o => [o.order_id, o.date, o.gross, o.source]), [
    ['SH-001','2027-01-01',135000,'sale.order#4'],
    ['SH-002','2027-01-01',135000,'sale.order#7'],
    ['SH-003','2026-12-01',135000,'sale.order#9']
  ]);
  assert.equal(Object.keys(result[0]).length, 6);
});

test('Odoo rejects out-of-scope rows instead of silently reconciling another company or state', async () => {
  for (const row of [
    {...sale, company_id: [13,'Other company']}, {...sale, company_id: false},
    {...sale, state: 'cancel'}, {...sale, state: 'draft'}, {...sale, client_order_ref: 'XX-001'},
    {...sale, date_order: '2027-01-01 00:00:00'}, {...sale, date_order: '2026-11-30 23:59:59'},
    {...sale, currency_id: [100,'USD']}, {...sale, currency_id: ['100','IDR']},
    {...sale, client_order_ref: 'SH-001 '}, {...sale, client_order_ref: 'SH-\n001'},
    {...sale, amount_total: -1}, {...sale, amount_total: 1.2}, {...sale, amount_total: Number.MAX_SAFE_INTEGER+1},
    {...sale, date_order: '2026-12-31 24:00:00'}, {...sale, date_order: '2026-12-31 23:60:00'}, null
  ]) await assert.rejects(fetchOdooOrders(config, async()=>ok([row])));
});

test('Odoo rejects duplicated references and non-monotonic rows across pages', async () => {
  let count=0;
  await assert.rejects(fetchOdooOrders({...config,pageSize:1}, async() => ok([
    count++ ? {...sale, id: 5} : sale
  ])), /Duplicate Odoo marketplace reference/);
  await assert.rejects(fetchOdooOrders(config, async()=>ok([sale,{...sale,client_order_ref:'SH-002',id:3}])), /cursor/);
});

test('Odoo bounds traversal and returns nothing if limits are exceeded', async () => {
  let calls=0;
  await assert.rejects(fetchOdooOrders({...config,pageSize:1,maxPages:2}, async()=>{
    calls++;return ok([{...sale,id:calls,client_order_ref:'SH-'+calls}]);
  }), /page limit exceeded/);
  assert.equal(calls,2);
  await assert.rejects(fetchOdooOrders({...config,maxRecords:1},async()=>ok([sale,
    {...sale,id:5,client_order_ref:'SH-002'}])), /record limit exceeded/);
  const result=await fetchOdooOrders({...config,maxRecords:1},async()=>ok([sale]));
  assert.equal(result.length,1);
});

test('Odoo rejects invalid options before making a request', async () => {
  for(const changes of [
    {origin:'http://odoo.example.invalid'}, {origin:'https://u:p@odoo.example.invalid'},
    {origin:'https://odoo.example.invalid/sale'}, {origin:'not a URL'}, {origin:'https://odoo.example.invalid/?x=1'},
    {apiKey:'abc\ndef'}, {apiKey:' abc'}, {database:'other\r\ndb'}, {company:-1}, {company:'12'},
    {prefix:'SH_%'}, {prefix:' SH-'}, {market:' '}, {shop:'North\nSouth'}, {pageSize:0},
    {maxRecords:0}, {maxRecords:1000001}, {maxPages:0}, {maxPages:10001}, {from:'0000-01-01'},
    {from:'2026-12-32'}, {from:'2027-01-01'}, {timeZone:'Invalid/Zone'}, {timeZone:''}
  ]) await assert.rejects(fetchOdooOrders({...config,...changes},async()=>assert.fail('network called')), /Expected|Invalid/);
});

test('Odoo transport and decoding failures withhold sensitive remote details', async () => {
  for (const transport of [
    async()=>{throw new Error('synthetic-key and private response');},
    async()=>({ok:false,status:'synthetic-key'}),
    async()=>({ok:true,json:async()=>{throw new Error('synthetic-key and private response');}})
  ]) {
    await assert.rejects(fetchOdooOrders(config,transport), err => !err.message.includes('synthetic-key') &&
      !err.message.includes('private response'));
  }
  await assert.rejects(fetchOdooOrders(config,async()=>({ok:false,status:403})),/Odoo HTTP 403/);
  await assert.rejects(fetchOdooOrders(config,async()=>ok({orders:[]})),/Invalid Odoo page/);
  await assert.rejects(fetchOdooOrders({...config,pageSize:1},async()=>ok([sale,sale])),/Invalid Odoo page/);
});

test('Odoo UTC and western reporting zones produce the correct local dates', async () => {
  const row={...sale,date_order:'2026-12-01 00:00:00'};
  assert.equal((await fetchOdooOrders({...config,timeZone:'UTC'},async()=>ok([row])))[0].date,'2026-12-01');
  assert.equal((await fetchOdooOrders({...config,timeZone:'America/New_York'},async()=>ok([row])))[0].date,'2026-11-30');
});
