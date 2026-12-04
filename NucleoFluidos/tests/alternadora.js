/* Válvula OU (alternadora): na simulação a esfera vai para o lado da entrada de menor pressão e fecha aquela entrada.
 * Usa o exemplo pnOu (1S1 liga a entrada da esquerda, 1S2 a da direita). Capturas em tests/saida/alternadora-*.png
 * Uso: cd tests && node alternadora.js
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
  await pg.evaluate(() => { FW.sim.parar(); FW.exemplos.abrir('pnOu'); FW.editor.zoomFolha(); FW.sim.iniciar(); FW.sim.avancar(0.5); });
  const bolaX = () => pg.evaluate(() => {
    const c = FW.doc.atual.componentes.find((q) => q.tipo === 'alternadora');
    const g = document.querySelector(`.fw-comp[data-id="${c.id}"]`) || document.querySelector(`[data-comp="${c.id}"]`);
    const circ = [...(g ? g.querySelectorAll('circle') : [])].filter((e) => e.getAttribute('r') === '1.03');
    return circ.length ? +circ[0].getAttribute('cx') : null;
  });
  const lado = () => pg.evaluate(() => { const c = FW.doc.atual.componentes.find((q) => q.tipo === 'alternadora'); return FW.sim.estado[c.id] && FW.sim.estado[c.id].lado; });
  const clip = () => pg.evaluate(() => { const c = FW.doc.atual.componentes.find((q) => q.tipo === 'alternadora'); const g = document.querySelector(`.fw-comp[data-id="${c.id}"]`); const r = g && g.getBoundingClientRect(); return r ? { x: r.x - 20, y: r.y - 20, width: r.width + 40, height: r.height + 40 } : null; });

  ok((await lado()) === -1, 'parado: esfera à esquerda (lado ' + (await lado()) + ')');
  await pg.evaluate(() => { const c = FW.doc.atual.componentes.find((q) => q.des === '1S1'); FW.sim.pressionar(c.id, -1000, false); FW.sim.avancar(1); });
  ok((await lado()) === 1, '1S1 (entrada esquerda com pressão): esfera vai para a direita');
  const cx1 = await bolaX();
  const c1 = await clip();
  if (c1) await pg.screenshot({ path: path.join(__dirname, 'saida', 'alternadora-esq.png'), clip: c1 });
  await pg.evaluate(() => { FW.sim.soltar(); FW.sim.avancar(1); });
  ok((await lado()) === 1, 'solta o botão: esfera fica onde estava (sem pressão nas entradas)');
  await pg.evaluate(() => { const c = FW.doc.atual.componentes.find((q) => q.des === '1S2'); FW.sim.pressionar(c.id, -1000, false); FW.sim.avancar(1); });
  ok((await lado()) === -1, '1S2 (entrada direita com pressão): esfera vai para a esquerda');
  const cx2 = await bolaX();
  const c2 = await clip();
  if (c2) await pg.screenshot({ path: path.join(__dirname, 'saida', 'alternadora-dir.png'), clip: c2 });
  ok(cx1 !== null && cx2 !== null && cx1 > 0 && cx2 < 0, 'o desenho acompanha: esfera em x=' + cx1 + ' e depois x=' + cx2);

  // válvula E (pnE): o êmbolo vai para o lado da entrada sem pressão; com as duas entradas pressurizadas fica no centro
  await pg.evaluate(() => { FW.sim.parar(); FW.exemplos.abrir('pnE'); FW.editor.zoomFolha(); FW.sim.iniciar(); FW.sim.avancar(0.5); });
  const ladoE = () => pg.evaluate(() => { const c = FW.doc.atual.componentes.find((q) => q.tipo === 'duplaPressao'); return FW.sim.estado[c.id] && FW.sim.estado[c.id].lado; });
  const clipE = () => pg.evaluate(() => { const c = FW.doc.atual.componentes.find((q) => q.tipo === 'duplaPressao'); const r = document.querySelector(`.fw-comp[data-id="${c.id}"]`).getBoundingClientRect(); return { x: r.x - 20, y: r.y - 20, width: r.width + 40, height: r.height + 40 }; });
  const apertar = (d, trava) => pg.evaluate(([d, trava]) => { const c = FW.doc.atual.componentes.find((q) => q.des === d); FW.sim.pressionar(c.id, -1000, trava); FW.sim.avancar(1); }, [d, trava]);
  ok((await ladoE()) === 0, 'E parado: êmbolo no centro');
  await apertar('1S1', false);
  ok((await ladoE()) === 1, 'E: só a entrada esquerda com pressão, êmbolo vai para a direita');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'valvulaE-esq.png'), clip: await clipE() });
  await pg.evaluate(() => { FW.sim.soltar(); FW.sim.avancar(1); });
  await apertar('1S2', false);
  ok((await ladoE()) === -1, 'E: só a entrada direita com pressão, êmbolo vai para a esquerda');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'valvulaE-dir.png'), clip: await clipE() });
  await pg.evaluate(() => { FW.sim.soltar(); FW.sim.avancar(1); });
  await apertar('1S1', true); await apertar('1S2', true);
  ok((await ladoE()) === 0, 'E: as duas entradas com pressão, êmbolo no centro');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'valvulaE-ambas.png'), clip: await clipE() });
  await pg.evaluate(() => FW.sim.parar());
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
