import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
createServer((q, r) => { r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(readFileSync(q.url.includes('prototipo') ? 'dist/prototipo-ligacoes.html' : 'dist/simulador.html')); }).listen(5173, () => console.log('http://localhost:5173'));
