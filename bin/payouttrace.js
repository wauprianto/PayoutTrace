#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFile, writeFile, mkdir, rename, rm, mkdtemp } from 'node:fs/promises';
import { resolve, basename, dirname, join } from 'node:path';
import { reconcile, readReport, resultsCSV, csv, eventFields, orderFields, demoData } from '../src/index.js';
import { fetchOdooOrders } from '../src/odoo.js';
import { buildManifest, fingerprint, verifyManifest } from './audit.js';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

const help = `PayoutTrace ${version} — offline IDR reconciliation
  payouttrace --version
  payouttrace verify --dir OUTPUT_DIR
  payouttrace demo --out demo-output
  payouttrace run --orders orders.csv --events december.csv [--events january.csv]
    [--as-of YYYY-MM-DD] [--tolerance 0] [--fee-tolerance 0] [--out NEW_DIR]
    [--profile standard|indonesia|odoo|path.json] [--fail-on-findings]
  payouttrace odoo --market MARKET --shop SHOP --company 1 --prefix SP-
    --from YYYY-MM-DD --until YYYY-MM-DD [--zone Asia/Jakarta] --out NEW_DIR
Only odoo needs network access. Set ODOO_URL, ODOO_API_KEY and optionally ODOO_DB.
Input files are UTF-8 CSV or JSON arrays. See docs/guide.md for field definitions.`;

const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
async function output(folder, files) {
  const target = resolve(folder);
  await mkdir(dirname(target), { recursive: true });
  const stage = await mkdtemp(join(dirname(target), '.payouttrace-'));
  try {
    for (const [name, data] of Object.entries(files)) {
      await writeFile(join(stage, name), data, { flag: 'wx', mode: 0o600 });
    }
    // Reserve a fresh target. Never overwrite a previous run.
    await mkdir(target, { mode: 0o700 });
    for (const name of Object.keys(files)) await rename(join(stage, name), join(target, name));
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || ['help', '--help', '-h'].includes(command)) return console.log(help);
  if (command === '--version' && args.length === 0) return console.log(version);
  const string = { type: 'string' };
  const multi = { ...string, multiple: true };
  const options = { out: string, help: { type: 'boolean', short: 'h' } };
  if (command === 'run') Object.assign(options, {
    orders: multi, events: multi, profile: string, 'as-of': string, tolerance: string,
    'fee-tolerance': string, 'fail-on-findings': { type: 'boolean' }
  });
  else if (command === 'odoo') {
    for (const k of ['market', 'shop', 'company', 'prefix', 'from', 'until', 'zone']) options[k] = string;
  } else if (command === 'verify') options.dir = string;
  else if (command !== 'demo') throw new Error(help);
  const { values: v } = parseArgs({ args, options });
  if (v.help) return console.log(help);
  if (command === 'verify') {
    if (!v.dir) throw new Error('--dir OUTPUT_DIR required');
    return console.log(JSON.stringify(await verifyManifest(v.dir)));
  }
  if (command === 'odoo') {
    if (!v.out) throw new Error('--out NEW_DIR required');
    const orders = await fetchOdooOrders({
      ...v, company: Number(v.company), timeZone: v.zone, origin: process.env.ODOO_URL,
      database: process.env.ODOO_DB, apiKey: process.env.ODOO_API_KEY
    });
    reconcile({ orders, events: [] });
    const files = { 'orders.json': JSON.stringify(orders, null, 2) };
    const manifest = buildManifest({ command, version, inputs: [{ role: 'odoo', adapter: 'sale.order/search_read' }],
      config: { from: v.from, until: v.until, timeZone: v.zone ?? 'Asia/Jakarta' }, files });
    await output(v.out, { ...files, 'manifest.json': JSON.stringify(manifest, null, 2) });
    return console.log(JSON.stringify({ orders: orders.length }));
  }
  const extra = {};
  const inputs = [];
  let profileInfo = 'standard';
  let data;
  if (command === 'demo') {
    data = demoData();
    extra['orders.csv'] = csv(data.orders, orderFields);
    extra['events.csv'] = csv(data.events, eventFields);
    for (const [name, bytes] of Object.entries(extra)) inputs.push({ role: name.startsWith('orders') ? 'orders' : 'events', source: name, synthetic: true, ...fingerprint(bytes) });
  } else {
    if (!v.orders || !v.events) throw new Error('--orders and --events required');
    let profile = v.profile;
    if (v.profile?.endsWith('.json')) {
      const bytes = await readFile(v.profile);
      profile = JSON.parse(decode(bytes));
      profileInfo = { source: basename(v.profile), ...fingerprint(bytes) };
    } else profileInfo = profile ?? 'standard';
    const names = [...v.orders, ...v.events].map(path => basename(path));
    const seenNames = new Map();
    const load = async type => {
      const rows = [];
      for (const path of v[type]) {
        const bytes = await readFile(path);
        const name = basename(path);
        const index = (seenNames.get(name) ?? 0) + 1;
        seenNames.set(name, index);
        const source = names.filter(n => n === name).length > 1 ? name + '#' + index : name;
        inputs.push({ role: type, source, ...fingerprint(bytes) });
        for (const row of readReport(decode(bytes), type, profile, source)) rows.push(row);
      }
      return rows;
    };
    data = { orders: await load('orders'), events: await load('events'), asOf: v['as-of'],
      tolerance: v.tolerance, feeTolerance: v['fee-tolerance'] };
  }
  const report = reconcile(data);
  const s = report.summary;
  if (v.out) {
    const files = { ...extra, 'results.csv': resultsCSV(report.rows), 'orphans.csv': csv(report.orphans, [...eventFields, 'source']),
      'report.json': JSON.stringify(report), 'summary.json': JSON.stringify(s, null, 2) };
    const manifest = buildManifest({ command, version, inputs, config: { currency: report.currency,
      asOf: report.asOf, tolerance: report.tolerance, feeTolerance: report.feeTolerance, profile: profileInfo }, files });
    await output(v.out, { ...files, 'manifest.json': JSON.stringify(manifest, null, 2) });
  }
  console.log(JSON.stringify(s, null, 2));
  if (v['fail-on-findings'] && (s.orders !== s.matched || s.orphanEvents || s.replayedRows)) process.exitCode = 2;
}

main().catch(err => { console.error('PayoutTrace: ' + err.message); process.exitCode = 1; });
