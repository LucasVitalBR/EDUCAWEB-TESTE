/* Janela da conexão: dois cliques no escape livre da válvula → bujão / silenciador (pelo mouse).
 * Com bujão o ar fica preso e o cilindro de simples ação não volta; com silenciador volta.
 * Uso: cd tests && node conexao.js   (captura em tests/saida/conexao-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '../PneumaticaWEB/index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  await pg.evaluate(() => FW.exemplos.abrir('pnSimples'));
  await pg.waitForTimeout(150);

  // posição na tela da conexão de escape (bolinha da conexão livre)
  const alvo = await pg.evaluate(() => {
    const v = FW.doc.atual.componentes.find((c) => c.des === '1V1');
    const esc = FW.biblioteca.def(v.tipo).portas(v).find((p) => p.escape);
    const p = FW.geo.porta(v, esc.id);
    const bola = [...document.querySelectorAll('.fw-portas circle')].find((k) => Math.abs(k.cx.baseVal.value - p.x) < 0.01 && Math.abs(k.cy.baseVal.value - p.y) < 0.01);
    const r = bola.getBoundingClientRect();
    return { id: v.id, porta: esc.id, x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });

  async function escolher(op) {
    await pg.mouse.dblclick(alvo.x, alvo.y);
    await pg.waitForSelector('.fw-janela-conexao');
    await pg.click(`.fw-janela-conexao [data-op="${op}"]`);
    await pg.screenshot({ path: path.join(__dirname, 'saida', 'conexao-' + op + '.png') });
    await pg.click('.fw-janela-conexao [data-ok]');
    await pg.waitForTimeout(100);
  }

  // avança, solta e mede o recuo depois de 2 s
  const ciclo = () => pg.evaluate((id) => {
    FW.sim.iniciar();
    FW.sim.pressionar(id, -1000);
    FW.sim.avancar(2);
    const cil = FW.doc.atual.componentes.find((c) => c.des === '1A1').id;
    const ida = FW.sim.estado[cil].pos;
    FW.sim.soltar();
    FW.sim.avancar(2);
    const volta = FW.sim.estado[cil].pos;
    FW.sim.parar();
    return { ida, volta };
  }, alvo.id);

  await escolher('tampa');
  let c = await pg.evaluate((id) => FW.doc.comp(id), alvo.id);
  ok(c.tampas && c.tampas.includes(alvo.porta), 'dois cliques + bujão grava c.tampas (' + JSON.stringify(c.tampas) + ')');
  ok(await pg.$('.fw-escapes line') !== null, 'bujão desenhado');
  let r = await ciclo();
  ok(r.ida > 0.99 && r.volta > 0.9, `com bujão o cilindro avança (${r.ida.toFixed(2)}) e não volta (${r.volta.toFixed(2)})`);

  await escolher('silenciador');
  c = await pg.evaluate((id) => FW.doc.comp(id), alvo.id);
  ok(!c.tampas && c.silenciadores && c.silenciadores.includes(alvo.porta), 'silenciador troca o bujão (' + JSON.stringify(c.silenciadores) + ')');
  r = await ciclo();
  ok(r.ida > 0.99 && r.volta < 0.01, `com silenciador o cilindro volta (${r.volta.toFixed(2)})`);

  await pg.evaluate(() => FW.doc.desfazer ? FW.doc.desfazer() : FW.cmd.rodar('desfazer'));
  c = await pg.evaluate((id) => FW.doc.comp(id), alvo.id);
  ok(c.tampas && !c.silenciadores, 'desfazer volta ao bujão');

  await escolher('aberta');
  c = await pg.evaluate((id) => FW.doc.comp(id), alvo.id);
  ok(!c.tampas && !c.silenciadores, 'aberta limpa os dois');

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
