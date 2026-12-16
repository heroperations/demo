// Serves dist/ under /demo/ like GitHub Pages: unknown paths get 404.html with status 404.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'dist');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const relative = path.startsWith('/demo/') ? normalize(path.slice('/demo/'.length) || 'index.html') : null;
  try {
    if (!relative || relative.startsWith('..')) throw new Error('outside site');
    const body = await readFile(join(root, relative === '.' ? 'index.html' : relative));
    response.writeHead(200, { 'content-type': types[extname(relative)] ?? 'text/html' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/html' });
    response.end(await readFile(join(root, '404.html')));
  }
}).listen(4173);
