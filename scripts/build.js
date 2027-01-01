import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const load = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const modules = ['src/engine.js', 'src/formats.js', 'src/demo.js', 'src/finance.js', 'src/analytics.js', 'src/exchange.js', 'web/app.js', 'web/finance-ui.js'];
const metadata = JSON.parse(await load('package.json'));
const bundle = ('const APP_VERSION = '+JSON.stringify(metadata.version)+';\n'+(await Promise.all(modules.map(load))).join('\n'))
  .replace(/\r\n?/g,'\n')
  .replace(/^import .* from ['"].*['"];\s*$/gm, '')
  .replace(/^export /gm, '');
if (/<\/script/i.test(bundle)) throw new Error('Invalid script closing tag');
const result = (await load('web/template.html'))
  .replace('APP_SCRIPT_SHA256',createHash('sha256').update(bundle,'utf8').digest('base64'))
  .replace('/* BUNDLE_STYLE */', (await load('web/app.css'))+'\n'+(await load('web/finance-ui.css')))
  .replace('/* BUNDLE_SCRIPT */', () => bundle);
await mkdir(new URL('../dist', import.meta.url), {recursive: true});
await writeFile(new URL('../dist/PayoutTrace.html', import.meta.url), result);
console.log('dist/PayoutTrace.html');
