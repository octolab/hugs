#!/usr/bin/env node
// Serves a build as GitHub Pages would, on loopback and a free port, for a look before a release.
//
//   node hub/serve.mjs [--port 0] [--dir dist] [--no-build]

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { known } from './shell.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
known(args, { '--port': 1, '--dir': 1, '--no-build': 0 }, '--port <number>, --dir <folder>, --no-build');
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const dir = resolve(value('--dir', join(repo, 'dist')));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

if (!args.includes('--no-build')) await build({ out: dir });

const server = createServer(async (request, reply) => {
  try {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    let file = join(dir, path);
    if (!file.startsWith(dir)) throw new Error('outside');
    const info = await stat(file).catch(() => null);
    if (info?.isDirectory()) {
      if (!path.endsWith('/')) { reply.writeHead(301, { location: `${path}/` }); reply.end(); return; }
      file = join(file, 'index.html');
    }
    const body = await readFile(file);
    reply.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    reply.end(body);
  } catch {
    reply.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    reply.end('Not found\n');
  }
});
server.listen(Number(value('--port', 0)), '127.0.0.1', () => {
  const { port } = server.address();
  console.log(`http://127.0.0.1:${port}/`);
  console.log(`http://127.0.0.1:${port}/preview/install/  brew/  go/  skills/`);
});
