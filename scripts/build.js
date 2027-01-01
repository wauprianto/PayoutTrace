import { readFile, writeFile, mkdir } from 'node:fs/promises';
const load = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const modules = ['src/engine.js', 'src/formats.js', 'src/demo.js', 'web/app.js'];
const bundle = (await Promise.all(modules.map(load))).join('\n')
  .replace(/^import .* from ['"].*['"];\s*$/gm, '')
  .replace(/^export /gm, '');
if (/<\/script/i.test(bundle)) throw new Error('Invalid script closing tag');
const result = (await load('web/template.html'))
  .replace('/* BUNDLE_STYLE */', await load('web/app.css'))
  .replace('/* BUNDLE_SCRIPT */', () => bundle);
await mkdir(new URL('../dist', import.meta.url), {recursive: true});
await writeFile(new URL('../dist/PayoutTrace.html', import.meta.url), result);
console.log('dist/PayoutTrace.html');
