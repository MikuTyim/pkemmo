import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const html = readFileSync('/tmp/q1/repro/dist-single/index.html');
const server = createServer((req, res) => {
  const url = req.url ?? '/';
  if (url.startsWith('/__ping')) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(html);
});
server.listen(5199, '127.0.0.1', () => console.log('listening 5199'));
