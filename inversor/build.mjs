// Gera dist/simulador.html: HTML único, offline (Three.js embutido).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const r = await build({
  entryPoints: ['src/app/main.js'], bundle: true, minify: true, format: 'iife',
  write: false, target: 'es2020', legalComments: 'none', loader: { '.webp': 'dataurl' },
});
const js = r.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
const html = readFileSync('src/app/index.template.html', 'utf8');
const [a, b] = html.split('/*BUNDLE*/');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/simulador.html', a + js + b);
console.log('dist/simulador.html', (js.length / 1024).toFixed(0), 'KB de JS');
