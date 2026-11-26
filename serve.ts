// Dev server for game/ so the entry can be played locally: node serve.ts
// listens on http://localhost:8080 and serves only files inside game/.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

createServer((req, res) => {
  const path = normalize(join(root, decodeURIComponent((req.url || '/').split('?')[0])));
  const file = path.startsWith(root) && existsSync(path) && statSync(path).isFile()
    ? path
    : join(root, 'index.html');
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(8080, () => console.log('Island Wings at http://localhost:8080'));
