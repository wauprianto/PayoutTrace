import { amount, validDate } from './engine.js';

const validText = value => typeof value === 'string' && value.trim().length > 0 &&
  value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value);
const integerBetween = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const validOdooDate = value => validDate(value) && !value.startsWith('0000-');
const utcStamp = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value) ||
      !validOdooDate(value.slice(0, 10))) throw new Error('Invalid Odoo UTC timestamp');
  const stamp = new Date(value.replace(' ', 'T') + 'Z');
  if (!Number.isFinite(stamp.getTime()) || stamp.toISOString().slice(0, 19).replace('T', ' ') !== value) {
    throw new Error('Invalid Odoo UTC timestamp');
  }
  return stamp;
};

// Optional read-only Odoo 19 connector. Never imported by the browser build.
// The user-supplied origin is a trusted instance. Never expose this helper as an
// unrestricted server proxy, and never share the API key with browser clients.
export async function fetchOdooOrders({ origin, database, apiKey, market, shop, from, until,
  company, prefix, timeZone = 'Asia/Jakarta', pageSize = 200, maxRecords = 100000,
  maxPages = 1000 }, request = globalThis.fetch) {
  let url;
  try { url = new URL(origin); }
  catch { throw new Error('Expected Odoo HTTPS origin without credentials'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash) throw new Error('Expected Odoo HTTPS origin without credentials');
  if (typeof apiKey !== 'string' || !/^[!-~]{1,4096}$/.test(apiKey) ||
      (database !== undefined && database !== '' && (typeof database !== 'string' ||
       !/^[A-Za-z0-9_.-]{1,160}$/.test(database))) ||
      ![market, shop, prefix].every(validText) || prefix !== prefix.trim() ||
      /[%_\\]/.test(prefix) || !validOdooDate(from) || !validOdooDate(until) || from > until ||
      !integerBetween(company, 1, Number.MAX_SAFE_INTEGER) || !integerBetween(pageSize, 1, 1000) ||
      !integerBetween(maxRecords, 1, 1000000) || !integerBetween(maxPages, 1, 10000) ||
      typeof request !== 'function' || typeof timeZone !== 'string' || !timeZone.trim()) {
    throw new Error('Invalid company, dates, prefix, key, database, store or paging limits');
  }
  let dateFmt;
  try {
    dateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', era: 'short', calendar: 'gregory'
    });
  } catch { throw new Error('Invalid Odoo reporting time zone'); }

  const headers = { Authorization: 'bearer ' + apiKey, 'Content-Type': 'application/json' };
  if (database) headers['X-Odoo-Database'] = database;
  const orders = [], refs = new Set();
  let last = 0;
  for (let page = 0; page < maxPages; page++) {
    const body = {
      // A dedicated, least-privilege user's Odoo access rights and record rules
      // remain authoritative. Explicit company context avoids UI multi-company drift.
      context: { allowed_company_ids: [company], lang: 'en_US', tz: 'UTC' },
      domain: [['id', '>', last], ['state', '=', 'sale'], ['company_id', '=', company],
        ['client_order_ref', '=like', prefix + '%'], ['date_order', '>=', from + ' 00:00:00'],
        ['date_order', '<=', until + ' 23:59:59']],
      fields: ['id', 'client_order_ref', 'date_order', 'amount_total', 'currency_id', 'company_id', 'state'],
      order: 'id asc', limit: pageSize
    };
    let response;
    try {
      response = await request(url.origin + '/json/2/sale.order/search_read', {
        method: 'POST', redirect: 'error', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000)
      });
    } catch {
      // A custom transport or remote error could expose the key/body. Do not echo it.
      throw new Error('Odoo request failed (network, timeout or blocked redirect)');
    }
    if (!response || response.ok !== true) {
      const status = response?.status;
      throw new Error(integerBetween(status, 100, 599) ? 'Odoo HTTP ' + status : 'Invalid Odoo response');
    }
    let rows;
    try { rows = await response.json(); }
    catch { throw new Error('Invalid Odoo JSON response'); }
    if (!Array.isArray(rows) || rows.length > pageSize) throw new Error('Invalid Odoo page');
    if (orders.length + rows.length > maxRecords) throw new Error('Odoo record limit exceeded; narrow the UTC date window');

    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row) ||
          !Number.isSafeInteger(row.id) || row.id <= last ||
          !validText(row.client_order_ref) || row.client_order_ref !== row.client_order_ref.trim() ||
          !row.client_order_ref.startsWith(prefix) ||
          row.state !== 'sale' || !Array.isArray(row.company_id) || row.company_id[0] !== company ||
          !Array.isArray(row.currency_id) || !integerBetween(row.currency_id[0], 1, Number.MAX_SAFE_INTEGER) ||
          row.currency_id[1] !== 'IDR') throw new Error('Unexpected Odoo row, scope, currency or cursor');
      const utc = utcStamp(row.date_order);
      if (row.date_order.slice(0, 10) < from || row.date_order.slice(0, 10) > until) {
        throw new Error('Unexpected Odoo row outside UTC date window');
      }
      if (refs.has(row.client_order_ref)) throw new Error('Duplicate Odoo marketplace reference; review source orders');
      refs.add(row.client_order_ref);
      const parts = Object.fromEntries(dateFmt.formatToParts(utc).map(p => [p.type, p.value]));
      const date = [parts.year.padStart(4, '0'), parts.month, parts.day].join('-');
      if (parts.era !== 'AD' || !validOdooDate(date)) throw new Error('Odoo date outside supported reporting calendar');
      orders.push({ market: market.trim(), shop: shop.trim(), order_id: row.client_order_ref,
        date, gross: amount(row.amount_total), source: 'sale.order#' + row.id });
      last = row.id;
    }
    // No partial data is returned when a limit, scope or integrity check fails.
    if (rows.length < pageSize) return orders;
  }
  throw new Error('Odoo page limit exceeded; narrow the UTC date window');
}
