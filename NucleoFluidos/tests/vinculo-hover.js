/* Vínculo sensor ↔ válvula: o círculo verde só aparece com o mouse sobre o sensor (nos dois lados); o nome do sensor tem retângulo.
 * Uso: cd tests && node vinculo-hover.js   (capturas em tests/saida/vinculo-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'PneumaticaWEB', 'index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const ins = (t, props, x, y) => { const c = FW.editor.inserir(t, 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); };
    ins('valvula', { vias: '3', posicoes: '2', esq: 'rolete', dir: 'mola', marcaEsq: '1S1' }, 70, 120);
    ins('valvula', { vias: '3', posicoes: '2', esq: 'rolete', dir: 'mola', marcaEsq: '1S2' }, 170, 120);
    ins('cilindroDA', { marcas: '1S1=20;1S2=90' }, 110, 50);
    FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
  });
  await pg.mouse.move(5, 5);
  await pg.waitForTimeout(300);
  const verdes = () => pg.$$eval('.fw-comps .fw-realce.is-feito', (l) => l.map((e) => getComputedStyle(e).fill));
  const antes = await verdes();
  ok(antes.length === 4 && antes.every((f) => !/rgb\(31, 208, 31\)/.test(f)), 'sem o mouse em cima, nenhum círculo verde (' + antes.length + ' realces ligados)');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'vinculo-sem-mouse.png') });
  const el = (await pg.$$('.fw-comps .fw-acion[data-sensores]'))[0];
  const bx = await el.boundingBox();
  await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
  await pg.waitForTimeout(200);
  const sobre = await pg.$$eval('.fw-comps .fw-realce.is-par', (l) => l.map((e) => [e.getAttribute('data-marca'), getComputedStyle(e).fill]));
  ok(sobre.length === 2 && sobre.every(([m, f]) => m === sobre[0][0] && /rgb\(31, 208, 31\)/.test(f)), 'com o mouse no sensor do cilindro, verde nos dois lados do vínculo: ' + JSON.stringify(sobre));
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'vinculo-com-mouse.png') });
  await pg.mouse.move(5, 5);
  await pg.waitForTimeout(200);
  ok((await pg.$$('.fw-comps .fw-realce.is-par')).length === 0, 'tira o mouse e o verde some');
  const caixas = await pg.$$eval('.fw-comps .fw-comp[data-tipo^="cilindro"] rect', (l) => l.length);
  ok(caixas >= 4, 'cilindro com retângulos em volta dos nomes dos sensores (' + caixas + ' retângulos no cilindro)');
  // solenoide da válvula ↔ bobina com o mesmo nome (Y1 / y1): o círculo do solenoide fica verde ao passar o mouse
  for (const [rotulo, comBobina] of [['com a bobina y1 no desenho', true], ['sem a bobina (nome sem vínculo)', false]]) {
    await pg.evaluate((comBobina) => {
      FW.sim.parar();
      FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
      const ins = (t, props, x, y) => { const c = FW.editor.inserir(t, 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c; };
      ins('valvula', { vias: '3', posicoes: '2', esq: 'solenoide', dir: 'mola', marcaEsq: 'Y1' }, 110, 110);
      if (comBobina) { const bo = ins('bobina', { funcao: 'solenoide' }, 40, 100); FW.doc.mudar((d) => { d.componentes.find((q) => q.id === bo.id).des = 'y1'; }); }
      FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
    }, comBobina);
    await pg.mouse.move(5, 5);
    await pg.waitForTimeout(250);
    const feito = await pg.$$eval('.fw-comps .fw-realce.is-feito', (l) => l.length);
    ok(feito === (comBobina ? 1 : 0), `solenoide ${rotulo}: vínculo ${comBobina ? 'reconhecido' : 'não reconhecido'} (${feito} realce)`);
    const circ = (await pg.$$('.fw-comps .fw-acion[data-lado]'))[0];
    const bb = await circ.boundingBox();
    await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await pg.waitForTimeout(200);
    const verde = await pg.$$eval('.fw-comps .fw-realce.is-par', (l) => l.map((e) => getComputedStyle(e).fill));
    ok(comBobina ? verde.length === 1 && /rgb\(31, 208, 31\)/.test(verde[0]) : verde.length === 0, comBobina ? 'passando o mouse no círculo do solenoide ele fica verde' : 'sem vínculo, o círculo não fica verde');
    if (comBobina) {
      const cobre = await pg.$eval('.fw-comps .fw-acion[data-lado]', (e) => getComputedStyle(e).fill);
      ok(/rgba\(0, 0, 0, 0\)|transparent/.test(cobre), 'o círculo cinza do clique não cobre o verde (' + cobre + ')');
      await pg.screenshot({ path: path.join(__dirname, 'saida', 'vinculo-solenoide.png'), clip: { x: Math.max(0, bb.x - 120), y: Math.max(0, bb.y - 60), width: 360, height: 160 } });
    }
    await pg.mouse.move(5, 5);
  }
  // o nome do solenoide fica na frente dele (mesmo padrão do rolete): à esquerda, na altura do círculo
  const pos = await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const ins = (t, props, x, y) => { const c = FW.editor.inserir(t, 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c; };
    const v = ins('valvula', { vias: '3', posicoes: '2', esq: 'solenoide', dir: 'mola', marcaEsq: 'Y1' }, 60, 60);
    const r = ins('valvula', { vias: '3', posicoes: '2', esq: 'rolete', dir: 'mola', marcaEsq: '1S1' }, 150, 60);
    const g = (c) => {
      const e = document.querySelector(`.fw-comp[data-id="${c.id}"]`);
      const ci = e.querySelector('.fw-acion');
      const cb = ci && ci.getBoundingClientRect();
      return { circ: cb && [cb.x + cb.width / 2, cb.y + cb.height / 2], textos: [...e.querySelectorAll('text.tx')].map((t) => { const b = t.getBoundingClientRect(); return [t.textContent, b.x + b.width / 2, b.y + b.height / 2]; }) };
    };
    return { sol: g(v), rol: g(r) };
  });
  const nomeSol = pos.sol.textos.find((x) => x[0] === 'Y1'), nomeRol = pos.rol.textos.find((x) => x[0] === '1S1');
  ok(nomeSol && pos.sol.circ && nomeSol[1] < pos.sol.circ[0] && Math.abs(nomeSol[2] - pos.sol.circ[1]) < 8, 'nome do solenoide na frente dele (à esquerda, na altura do círculo)');
  ok(nomeRol && pos.rol.circ && nomeRol[1] < pos.rol.circ[0], 'nome do rolete segue na frente dele (mesmo padrão)');
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
