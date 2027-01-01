// Deliberately serve one static file, never accept upload bodies, and never log input data.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const app = readFileSync(process.argv[2] ?? 'dist/PayoutTrace.html');
const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid server port');
// Match the build's module digest so the HTTP policy never weakens the offline meta policy.
const html = app.toString('utf8');
const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/);
const scriptPolicy = moduleScript ? "'sha256-" + createHash('sha256').update(moduleScript[1], 'utf8').digest('base64') + "'" : "'none'";
if (moduleScript && !html.includes('script-src ' + scriptPolicy)) throw Error('HTML CSP hash mismatch');
const headers = {
  'Content-Security-Policy': "default-src 'none'; connect-src 'none'; style-src 'unsafe-inline'; script-src " + scriptPolicy + "; script-src-attr 'none'; img-src data:; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options': 'DENY'
};
const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i;
const server = http.createServer({ maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
  const reply = (status, type, body, extra={}) => {
    res.writeHead(status, {...headers, 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), ...extra});
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (!localHost.test(req.headers.host ?? '')) return reply(403, 'text/plain; charset=utf-8', 'Localhost only.');
  if (!['GET','HEAD'].includes(req.method)) return reply(405, 'text/plain; charset=utf-8', 'Read only.', {Allow: 'GET, HEAD'});
  if (req.headers['transfer-encoding'] || (req.headers['content-length'] ?? '0') !== '0') return reply(400, 'text/plain; charset=utf-8', 'Request body not accepted.');
  if (req.url === '/health') return reply(200, 'text/plain; charset=utf-8', 'ok');
  if (!['/','/PayoutTrace.html'].includes(req.url)) return reply(404, 'text/plain; charset=utf-8', 'Not found.');
  reply(200, 'text/html; charset=utf-8', app);
});
server.listen(port, '0.0.0.0', () => console.log('PayoutTrace local static server ready.'));
