import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { buildManifest, fingerprint } from '../bin/audit.js';

const invoke = (...args) => spawnSync(process.execPath, ['bin/payouttrace.js', ...args], { encoding: 'utf8' });
const digest = x => createHash('sha256').update(x).digest('hex');
const json = p => JSON.parse(readFileSync(p, 'utf8'));

test('audit manifest records original-byte SHA-256, effective config, and output checksums; verify detects tampering', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-audit-'));
  try {
    const out = join(dir, 'run');
    const orders = 'examples/orders.csv';
    const events = 'examples/november.csv';
    const result = invoke('run', '--orders', orders, '--events', events, '--as-of', '2026-11-30',
      '--tolerance', '100', '--fee-tolerance', '50', '--out', out);
    assert.equal(result.status, 0, result.stderr);
    const m = json(join(out, 'manifest.json'));
    assert.equal(m.version, json('package.json').version);
    assert.deepEqual(m.config, {currency:'IDR',asOf:'2026-11-30',tolerance:100,feeTolerance:50,profile:'standard'});
    assert.equal(m.inputs[0].source, 'orders.csv');
    assert.equal(m.inputs[0].sha256, digest(readFileSync(orders)));
    assert.equal(m.inputs[1].sha256, digest(readFileSync(events)));
    assert.equal(m.outputs['report.json'].sha256, digest(readFileSync(join(out,'report.json'))));
    assert.equal(JSON.parse(invoke('verify','--dir',out).stdout).verified, 4);
    writeFileSync(join(out,'summary.json'),'{}');
    assert.equal(invoke('verify','--dir',out).status, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('audit labels different source files with the same basename without disclosing absolute paths', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-source-'));
  try {
    const a=join(dir,'a'), b=join(dir,'b'), out=join(dir,'out');
    mkdirSync(a); mkdirSync(b);
    const e1=join(a,'events.csv'),e2=join(b,'events.csv');
    copyFileSync('examples/november.csv',e1); copyFileSync('examples/december.csv',e2);
    const r=invoke('run','--orders','examples/orders.csv','--events',e1,'--events',e2,'--out',out);
    assert.equal(r.status,0,r.stderr);
    const m=json(join(out,'manifest.json'));
    assert.deepEqual(m.inputs.map(i=>i.source),['orders.csv','events.csv#1','events.csv#2']);
    assert.ok(!JSON.stringify(m).includes(dir));
    assert.notEqual(m.inputs[1].sha256,m.inputs[2].sha256);
    m.outputs['../orders.csv'] = m.outputs['report.json'];
    writeFileSync(join(out,'manifest.json'),JSON.stringify(m));
    assert.equal(invoke('verify','--dir',out).status,1);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('manifest byte hash is deterministic, invalid command rejected, and demo contains both inputs', () => {
  assert.deepEqual(fingerprint('é'),{bytes:2,sha256:digest(Buffer.from('é'))});
  assert.throws(()=>buildManifest({command:'__proto__',version:'x',inputs:[],config:{},files:{}}));
  const dir=mkdtempSync(join(tmpdir(),'pt-demo-'));
  try {
    const out=join(dir,'demo');
    const r=invoke('demo','--out',out);
    assert.equal(r.status,0,r.stderr);
    const m=json(join(out,'manifest.json'));
    assert.equal(m.command,'demo');
    assert.equal(m.inputs.length,2);
    assert.ok(m.inputs.every(x=>x.synthetic));
    assert.equal(JSON.parse(invoke('verify','--dir',out).stdout).verified,6);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
