import { components, orderFields, eventFields, amount, kinds, validDate } from './engine.js';

// RFC-style delimited records. Quoted CRLF and escaped quotes are preserved.
export function parseCSV(text, delimiter = ',') {
  if (typeof text !== 'string') throw new Error('Expected UTF-8 report text');
  if (![',', ';', '\t', '|'].includes(delimiter)) throw new Error('Invalid delimiter');
  const rows = [];
  let cells = [], cell = '', quoted = false, closed = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === undefined) throw new Error('Unclosed quote / tanda kutip belum ditutup');
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter || ch === '\n' || ch === '\r' || ch === undefined) {
      cells.push(cell.trim());
      cell = '';
      closed = false;
      if (ch !== delimiter) {
        if (cells.length > 1 || cells[0]) rows.push(cells);
        cells = [];
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (ch === '"' && !cell && !closed) quoted = true;
    else if (ch === '"' || closed) throw new Error('Invalid quote / tanda kutip tidak valid');
    else cell += ch;
  }
  const headers = rows.shift();
  if (!headers?.length || headers.includes('') || new Set(headers).size !== headers.length) {
    throw new Error('Missing or duplicate header / periksa judul kolom');
  }
  const records = rows.map((row, i) => {
    if (row.length !== headers.length) throw new Error('#' + (i + 2) + ': jumlah kolom / column count');
    return Object.fromEntries(headers.map((h, j) => [h, row[j]]));
  });
  return { headers, records };
}

// For spreadsheet display. Raw identifiers remain available in JSON.
export function csv(records, fields) {
  const encode = value => {
    let s = String(value ?? '');
    if (typeof value === 'string' && (/^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(s) || /^[\t\r\n]/.test(s))) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [fields, ...records.map(row => fields.map(field => row[field]))]
    .map(row => row.map(encode).join(',')).join('\r\n') + '\r\n';
}

const commonID = { market: 'Kanal', shop: 'Toko', order_id: 'No Pesanan', date: 'Tanggal',
  admin: 'Admin', service: 'Layanan', shipping: 'Ongkir', other: 'Lainnya' };

// Versioned demonstration schemas: illustrative normalized interchange headers,
// not claimed to match proprietary marketplace exports. Keep these stable so
// a caller can retain the versioned profile with reconciliation evidence.
export const profiles = {
  standard: {},
  indonesia: {
    delimiter: ';', money: 'id', date: 'dmy',
    orders: { map: { ...commonID, gross: 'Bruto' } },
    events: { map: { ...commonID, event_id: 'No Mutasi', kind: 'Jenis', amount: 'Nominal' },
      kinds: { Cair: 'payout', Refund: 'refund', Debit: 'debit' } }
  },
  odoo: {
    orders: { date: 'datetime', money: 'fixed', map: { order_id: 'client_order_ref',
      date: 'date_order', gross: 'amount_total', currency: 'currency_id' } }
  },
  'shopee-example-v1': {
    defaults: { market: 'Shopee' },
    orders: { map: { shop: 'seller_code', order_id: 'order_number', date: 'order_day', gross: 'seller_gross_idr',
      admin: 'est_admin_idr', service: 'est_service_idr', shipping: 'est_shipping_idr', other: 'est_other_idr' } },
    events: { map: { shop: 'seller_code', order_id: 'order_number', date: 'statement_day', event_id: 'statement_line',
      kind: 'transaction_type', amount: 'net_idr', admin: 'admin_idr', service: 'service_idr', shipping: 'shipping_idr',
      other: 'other_idr' }, kinds: { Settlement: 'payout', Refund: 'refund', Clawback: 'debit' } }
  },
  'tiktok-shop-example-v1': {
    delimiter: ';', date: 'dmy', money: 'id', defaults: { market: 'TikTok Shop' },
    orders: { map: { shop: 'Toko', order_id: 'ID Pesanan', date: 'Tanggal Pesanan', gross: 'Hak Bruto',
      admin: 'Est Admin', service: 'Est Layanan', shipping: 'Est Kirim', other: 'Est Lain' } },
    events: { map: { shop: 'Toko', order_id: 'ID Pesanan', date: 'Tanggal Mutasi', event_id: 'ID Baris',
      kind: 'Tipe', amount: 'Dana Neto', admin: 'Admin', service: 'Layanan', shipping: 'Kirim', other: 'Lain' },
      kinds: { Pencairan: 'payout', Refund: 'refund', Tarik: 'debit' } }
  },
  'tokopedia-example-v1': {
    defaults: { market: 'Tokopedia' }, money: 'fixed', date: 'datetime',
    orders: { map: { shop: 'shop_code', order_id: 'invoice_ref', date: 'ordered_at', gross: 'gross_idr',
      admin: 'fee_admin_est', service: 'fee_service_est', shipping: 'fee_shipping_est', other: 'fee_other_est' } },
    events: { map: { shop: 'shop_code', order_id: 'invoice_ref', date: 'posted_at', event_id: 'ledger_ref',
      kind: 'entry_type', amount: 'amount_idr', admin: 'fee_admin', service: 'fee_service', shipping: 'fee_shipping',
      other: 'fee_other' }, kinds: { CREDIT: 'payout', REFUND: 'refund', DEBIT: 'debit' } }
  }
};

function parseMoney(value, mode, signed) {
  if (typeof value === 'string') {
    value = value.trim();
    if (mode === 'id') {
      value = value.replace(/^Rp\s*/i, '');
      if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,0{1,2})?$/.test(value)) throw new Error('Format IDR');
      value = value.replaceAll('.', '').split(',')[0];
    } else if (mode === 'fixed') value = value.replace(/\.0{1,2}$/, '');
  }
  return amount(value, signed);
}

function parseDate(value, mode) {
  if (mode === 'dmy' && typeof value === 'string') value = value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
  if (mode === 'datetime' && typeof value === 'string') value = value.replace(/ (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/, '');
  if (!validDate(value)) throw new Error('date: invalid / tanggal tidak valid');
  return value;
}

function plainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype;
}

function validateProfile(profile, type, fields) {
  if (!plainObject(profile) || (profile[type] !== undefined && !plainObject(profile[type]))) {
    throw new Error('Invalid profile');
  }
  const opts = { ...profile, ...profile[type] };
  const { map = {}, defaults = {}, kinds: kindMap = {}, money = 'integer', date = 'iso' } = opts;
  if (!['integer', 'id', 'fixed'].includes(money) || !['iso', 'dmy', 'datetime'].includes(date)) {
    throw new Error('Invalid date/money profile');
  }
  if (opts.delimiter !== undefined && ![',', ';', '\t', '|'].includes(opts.delimiter)) throw new Error('Invalid delimiter');
  for (const part of [map, defaults, kindMap]) if (!plainObject(part)) throw new Error('Invalid profile mapping');
  for (const name of [...Object.keys(map), ...Object.keys(defaults)]) {
    if (!fields.includes(name) && name !== 'currency') throw new Error('Unknown mapping: ' + name);
  }
  const mappedColumns = new Set();
  for (const field of [...fields, 'currency']) {
    if (Object.hasOwn(map,field) && (typeof map[field] !== 'string' || !map[field].trim())) {
      throw new Error('Invalid mapping column: ' + field);
    }
    const column = Object.hasOwn(map, field) ? map[field] : field;
    if (mappedColumns.has(column)) throw new Error('Duplicate mapping column: ' + column);
    mappedColumns.add(column);
  }
  // IDs and financial amounts cannot be inferred from a configured constant.
  // Optional fees can be explicitly zero, as when the entire component is absent.
  for (const field of Object.keys(defaults)) {
    if (['order_id', 'event_id', 'gross', 'amount'].includes(field) ||
        (components.includes(field) && ![0, '0'].includes(defaults[field]))) {
      throw new Error('Unsafe default: ' + field);
    }
    if (typeof defaults[field] !== 'string' && typeof defaults[field] !== 'number') {
      throw new Error('Invalid default: ' + field);
    }
  }
  if (Object.values(kindMap).some(k => !kinds.includes(k))) throw new Error('Invalid kind mapping');
  return opts;
}

// JSON.parse accepts duplicate keys and may round a decimal into an integer.
// Inspect the original tokens only after syntax validation. Match full strings
// (including escaped quotes) so punctuation inside a value is never structure.
function validateJsonTokens(text, numericColumns) {
  const token = /"(?:[^"\\]|\\[\s\S])*"(?:\s*:)?|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g;
  const stack = [];
  for (const match of text.matchAll(token)) {
    const t = match[0];
    if (t === '{') stack.push({ keys: new Set(), column: null });
    else if (t === '[') stack.push(null);
    else if (t === '}' || t === ']') stack.pop();
    else if (t.startsWith('"') && t.endsWith(':')) {
      const frame = stack.at(-1);
      const key = JSON.parse(t.slice(0, -1).trimEnd());
      if (frame.keys.has(key)) throw new Error('Duplicate JSON key: ' + key);
      frame.keys.add(key);
      frame.column = key;
    } else if (/^-?\d/.test(t) && stack.length === 2 && stack[0] === null &&
        numericColumns.has(stack[1]?.column)) {
      const m = /^-?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(t);
      const fraction = m[2] ?? '';
      const digits = m[1] + fraction;
      const decimalPlaces = fraction.length - Number(m[3] ?? 0);
      // A nonzero digit to the right of the effective decimal point means
      // this lexical amount was fractional even if binary64 rounded it.
      const fractional = /[1-9]/.test(digits) && (decimalPlaces > digits.length ||
        (decimalPlaces > 0 && /[1-9]/.test(digits.slice(-decimalPlaces))));
      if (fractional || !Number.isSafeInteger(Number(t))) {
        throw new Error(stack[1].column + ': invalid exact IDR / nominal tidak valid');
      }
    }
  }
}

export function readReport(text, type, profile = 'standard', filename = type) {
  if (!['orders', 'events'].includes(type)) throw new Error('orders | events');
  if (typeof profile === 'string') profile = Object.hasOwn(profiles, profile) ? profiles[profile] : null;
  const fields = type === 'orders' ? orderFields : eventFields;
  try {
    const opts = validateProfile(profile, type, fields);
    const { map = {}, defaults = {}, kinds = {}, money = 'integer', date = 'iso' } = opts;
    if (typeof text !== 'string') throw new Error('Expected UTF-8 report text');
    text = text.replace(/^\uFEFF/, '');
    const column = f => Object.hasOwn(map, f) ? map[f] : f;
    let records, headers;
    if (text.trimStart().startsWith('[')) {
      records = JSON.parse(text.trimStart());
      validateJsonTokens(text, new Set([...components, type === 'orders' ? 'gross' : 'amount'].map(column)));
    } else {
      ({ records, headers } = parseCSV(text, opts.delimiter ?? ','));
    }
    const check = names => {
      for (const f of [...fields, 'currency']) {
        const optional = components.includes(f) || f === 'currency';
        if ((!optional || Object.hasOwn(map, f)) && !names.includes(column(f)) && !Object.hasOwn(defaults, f)) {
          throw new Error('Missing column / kolom wajib: ' + column(f));
        }
      }
    };
    if (headers) check(headers);
    return records.map((record, i) => {
      const index = i + (headers ? 2 : 1);
      try {
        if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Invalid record');
        if (!headers) check(Object.keys(record));
        const row = {};
        for (const f of [...fields, 'currency']) {
          const name = column(f);
          let value = Object.hasOwn(record, name) ? record[name] : defaults[f];
          if (value === undefined) continue;
          if (components.includes(f) || f === 'amount' || f === 'gross') {
            try { value = parseMoney(value, money, type === 'events' && components.includes(f)); }
            catch { throw new Error(name + ': invalid IDR / nominal tidak valid'); }
          }
          if (f === 'date') value = parseDate(value, date);
          if (f === 'kind' && Object.hasOwn(kinds, value)) value = kinds[value];
          row[f] = value;
        }
        return { ...row, source: filename + '#' + index };
      } catch (err) { throw new Error('#' + index + ': ' + err.message); }
    });
  } catch (error) { throw new Error(filename + ': ' + error.message); }
}

// Programmatic adapters can ingest arbitrary formats. Keep untrusted input as data.
export function createRegistry() {
  const parsers = new Map(Object.entries(profiles).map(([name, profile]) =>
    [name, (text, type, file) => readReport(text, type, profile, file)]));
  return {
    register(name, parser) {
      if (!name || parsers.has(name) || typeof parser !== 'function') throw new Error('Invalid or duplicate plugin');
      parsers.set(name, parser);
      return this;
    },
    read(name, text, type, file = type) {
      if (!parsers.has(name)) throw new Error('Unknown plugin / plugin tidak dikenal');
      const records = parsers.get(name)(text, type, file);
      if (!Array.isArray(records)) throw new Error('Plugin must return an array');
      return records;
    }
  };
}

export function resultsCSV(rows) {
  return csv(rows.map(r => {
    const record = { ...r, flags: r.flags.join('|') };
    for (const fee of r.fees) record['charged_' + fee.name] = fee.charged;
    return record;
  }), [...orderFields, ...components.map(c => 'charged_' + c), 'refunded', 'credits', 'debits',
    'expected', 'actual', 'delta', 'residual', 'status', 'flags', 'crossPeriod', 'source']);
}
