import { amount, validDate } from './engine.js';

// Optional read-only Odoo 19 connector. Never imported by the browser build.
export async function fetchOdooOrders({ origin, database, apiKey, market, shop, from, until,
  company, prefix, timeZone = 'Asia/Jakarta', pageSize = 200 }, request = globalThis.fetch) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash) throw new Error('Expected Odoo HTTPS origin without credentials');
  if (![apiKey, market, shop, prefix].every(v => typeof v === 'string' && v.trim()) ||
      /[%_\\]/.test(prefix) || !validDate(from) || !validDate(until) || from > until ||
      !Number.isSafeInteger(company) || company < 1 || !Number.isSafeInteger(pageSize) ||
      pageSize < 1 || pageSize > 1000) throw new Error('Invalid company, dates, prefix, key or store');
  const headers = { Authorization: 'bearer ' + apiKey, 'Content-Type': 'application/json' };
  if (database) headers['X-Odoo-Database'] = database;
  const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const orders = [];
  let last = 0;
  for (;;) {
    const body = {
      domain: [['id', '>', last], ['state', '=', 'sale'], ['company_id', '=', company],
        ['client_order_ref', '=like', prefix + '%'], ['date_order', '>=', from + ' 00:00:00'],
        ['date_order', '<=', until + ' 23:59:59']],
      fields: ['id', 'client_order_ref', 'date_order', 'amount_total', 'currency_id'],
      order: 'id asc', limit: pageSize
    };
    const response = await request(url.origin + '/json/2/sale.order/search_read', {
      method: 'POST', redirect: 'error', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw new Error('Odoo HTTP ' + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length > pageSize) throw new Error('Invalid Odoo page');
    for (const row of rows) {
      if (!Number.isSafeInteger(row.id) || row.id <= last || typeof row.client_order_ref !== 'string' ||
          !row.client_order_ref.startsWith(prefix) || !Array.isArray(row.currency_id) ||
          row.currency_id[1] !== 'IDR' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(row.date_order) ||
          !validDate(row.date_order.slice(0, 10))) throw new Error('Unexpected Odoo row, currency or cursor');
      const stamp = new Date(row.date_order.replace(' ', 'T') + 'Z');
      const parts = Object.fromEntries(dateFmt.formatToParts(stamp).map(p => [p.type, p.value]));
      orders.push({ market, shop, order_id: row.client_order_ref.trim(),
        date: [parts.year, parts.month, parts.day].join('-'), gross: amount(row.amount_total),
        source: 'sale.order#' + row.id });
      last = row.id;
    }
    if (rows.length < pageSize) break;
  }
  return orders;
}
