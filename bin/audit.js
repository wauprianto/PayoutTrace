import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function fingerprint(data) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  return { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

const required = ['results.csv', 'orphans.csv', 'report.json', 'summary.json'];
const demoNames = ['orders.csv', 'events.csv', ...required];
const odooNames = ['orders.json'];
const expected = { run: required, demo: demoNames, odoo: odooNames };

export function buildManifest({ command, version, inputs, config, files }) {
  if (!Object.hasOwn(expected, command)) throw new Error('Unknown audit manifest command');
  const outputs = Object.fromEntries(Object.entries(files).map(([name, data]) => [name, fingerprint(data)]));
  return {
    schemaVersion: 1, tool: 'PayoutTrace', version, command,
    inputs, config, outputs
  };
}

async function checkedFile(folder, name) {
  const path = join(folder, name);
  const stats = await lstat(path);
  if (!stats.isFile() || stats.isSymbolicLink()) throw new Error('Not a regular audit file: ' + name);
  return readFile(path);
}

export async function verifyManifest(folder) {
  const raw = await checkedFile(folder, 'manifest.json');
  const manifest = JSON.parse(raw.toString('utf8'));
  if (!manifest || manifest.schemaVersion !== 1 || manifest.tool !== 'PayoutTrace' ||
      !Object.hasOwn(expected, manifest.command) || !manifest.outputs ||
      typeof manifest.outputs !== 'object' || Array.isArray(manifest.outputs)) {
    throw new Error('Invalid audit manifest');
  }
  const keys = Object.keys(manifest.outputs).sort();
  const wanted = [...expected[manifest.command]].sort();
  if (JSON.stringify(keys) !== JSON.stringify(wanted)) throw new Error('Unexpected or missing audit output entries');
  for (const name of wanted) {
    const stored = manifest.outputs[name];
    if (!stored || !Number.isSafeInteger(stored.bytes) || stored.bytes < 0 ||
        !/^[a-f0-9]{64}$/.test(stored.sha256)) throw new Error('Invalid checksum: ' + name);
    const calculated = fingerprint(await checkedFile(folder, name));
    if (calculated.sha256 !== stored.sha256 || calculated.bytes !== stored.bytes) {
      throw new Error('Audit output mismatch: ' + name);
    }
  }
  return { verified: wanted.length, version: manifest.version, command: manifest.command };
}
