/* Reservatório de ar e unidades de pressão: na simulação mostram a pressão (e o reservatório, o ar armazenado).
 * Circuito: fonte 6 bar → unidade de conservação (ajuste 4 bar) → reservatório de 5 l (+ manômetro na linha).
 * Uso: cd tests && node reservatorio.js   (captura em tests/saida/reservatorio.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'PneumaticaWEB', 'index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  for (const forma of ['detalhada', 'simplificada']) {
    console.log('\n[unidade ' + forma + ']');
    const r = await pg.evaluate((forma) => {
      FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
      const ins = (t, p, x, y) => { const c = FW.editor.inserir(t, 0, 0, p); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c.id; };
      const f = ins('fonte', { pressao: 6 }, 40, 100), u = ins('conservacao', { forma, pressao: 4 }, 100, 100), j = ins('juncao', {}, 150, 100);
      const rs = ins('acumulador', { volume: 5 }, 150, 80), m = ins('manometro', {}, 190, 100);
      const lig = (a, pa, b2, pb) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b2, p: pb }, tipo: 'trabalho' }));
      lig(f, 'P', u, 'P'); lig(u, 'A', j, 'J'); lig(j, 'J', rs, 'P'); lig(j, 'J', m, 'P');
      FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
      FW.sim.iniciar(); FW.sim.avancar(4);
      const e = (id) => FW.sim.estado[id] || {};
      return { unidade: e(u), reservatorio: e(rs), manometro: e(m), textos: [...document.querySelectorAll('.fw-leitura')].map((t) => t.textContent), dentro: [...document.querySelectorAll('.fw-comps .fw-comp .tx')].map((t) => t.textContent) };
    }, forma);
    ok(Math.abs(r.unidade.bar - 4) < 0.3, 'a unidade mostra a pressão regulada na linha: ' + (r.unidade.bar && r.unidade.bar.toFixed(2)) + ' bar');
    ok(Math.abs(r.reservatorio.bar - 4) < 0.3, 'o reservatório está a ' + (r.reservatorio.bar && r.reservatorio.bar.toFixed(2)) + ' bar');
    const esperado = 5 * (1 + r.reservatorio.bar / 1.01325);
    ok(Math.abs(r.reservatorio.ar - esperado) < 0.01 && r.reservatorio.ar > 20, 'quantidade de ar armazenado = V·(1 + p) = ' + (r.reservatorio.ar && r.reservatorio.ar.toFixed(1)) + ' l (5 l a ' + r.reservatorio.bar.toFixed(2) + ' bar)');
    ok(r.textos.some((t) => /l de ar/.test(t)), 'o desenho escreve o ar armazenado: ' + r.textos.join(' | '));
    ok(r.dentro.some((t) => /^4([.,]\d+)?$/.test(t)), 'a pressão aparece dentro do reservatório: ' + r.dentro.join(' | '));
    if (forma === 'detalhada') await pg.screenshot({ path: path.join(__dirname, 'saida', 'reservatorio.png') });
    await pg.evaluate(() => FW.sim.parar());
  }
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? '\n' + falhas + ' falha(s).' : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
