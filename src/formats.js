import { components, orderFields, eventFields, amount } from './engine.js';

// RFC-style delimited records. Quoted CRLF and escaped quotes are preserved.
export function parseCSV(text, delimiter = ',') {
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
    if (typeof value === 'string' && /^[\s\uFEFF]*[=+@\-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [fields, ...records.map(row => fields.map(field => row[field]))]
    .map(row => row.map(encode).join(',')).join('\r\n') + '\r\n';
}

const commonID = { market: 'Kanal', shop: 'Toko', order_id: 'No Pesanan', date: 'Tanggal',
  admin: 'Admin', service: 'Layanan', shipping: 'Ongkir', other: 'Lainnya' };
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
  if (mode === 'dmy' && typeof value === 'string') return value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
  if (mode === 'datetime' && typeof value === 'string') return value.replace(/ [0-2]\d:[0-5]\d:[0-5]\d$/, '');
  return value;
}

export function readReport(text, type, profile = 'standard', filename = type) {
  if (!['orders', 'events'].includes(type)) throw new Error('orders | events');
  if (typeof profile === 'string') profile = Object.hasOwn(profiles, profile) ? profiles[profile] : null;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('Invalid profile');
  const opts = { ...profile, ...profile[type] };
  const fields = type === 'orders' ? orderFields : eventFields;
  const { map = {}, defaults = {}, kinds = {}, money = 'integer', date = 'iso' } = opts;
  if (!['integer', 'id', 'fixed'].includes(money) || !['iso', 'dmy', 'datetime'].includes(date)) {
    throw new Error('Invalid date/money profile');
  }
  try {
    let records, headers;
    if (text.trimStart().startsWith('[')) {
      records = JSON.parse(text.trimStart());
    } else {
      ({ records, headers } = parseCSV(text, opts.delimiter ?? ','));
    }
    for (const name of [...Object.keys(map), ...Object.keys(defaults)]) {
      if (!fields.includes(name) && name !== 'currency') throw new Error('Unknown mapping: ' + name);
    }
    const column = f => Object.hasOwn(map, f) ? map[f] : f;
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
