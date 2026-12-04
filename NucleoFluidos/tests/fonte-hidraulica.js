/* Fonte hidráulica (triângulo cheio): desenho e simulação num circuito fonte → válvula 4/2 → cilindro, com retorno ao tanque.
 * Uso: cd tests && node fonte-hidraulica.js   (captura em tests/saida/fonte-hidraulica.png)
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
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'HidraulicaWEB', 'index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  const r = await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const ins = (t, p, x, y) => { const c = FW.editor.inserir(t, 0, 0, p); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c.id; };
    const f = ins('fonteH', {}, 100, 190), v = ins('valvula', { vias: '4', posicoes: '2', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }, 100, 140);
    const c = ins('cilindroDA', {}, 100, 60), tk = ins('tanque', {}, 160, 190);
    const lig = (a, pa, b2, pb) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b2, p: pb }, tipo: 'trabalho' }));
    lig(f, 'P', v, 'P'); lig(v, 'T', tk, 'T'); lig(v, 'A', c, 'A'); lig(v, 'B', c, 'B');
    FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
    const def = FW.biblioteca.def('fonteH');
    return { v, c, svg: def.desenhar({ tipo: 'fonteH', props: {} }), ed: def.edicoes };
  });
  ok(/class="f"/.test(r.svg) && /<polygon|<path/.test(r.svg), 'desenho com o triângulo cheio (classe f): ' + r.svg.slice(0, 120));
  ok(r.ed.length === 1 && r.ed[0] === 'H', 'só na Hidráulica');
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'fonte-hidraulica.png') });
  const res = await pg.evaluate(([vid, cid]) => {
    FW.sim.iniciar(); FW.sim.avancar(1);
    const pos0 = FW.sim.estado[cid].pos;
    FW.sim.pressionar(vid, -1000, false); FW.sim.avancar(5);
    const pos1 = FW.sim.estado[cid].pos;
    FW.sim.soltar(); FW.sim.avancar(5);
    const pos2 = FW.sim.estado[cid].pos;
    FW.sim.parar();
    return [pos0, pos1, pos2];
  }, [r.v, r.c]);
  ok(Math.abs(res[0] - res[1]) > 0.9, 'a fonte alimenta o circuito: o cilindro vai de ' + res[0].toFixed(2) + ' a ' + res[1].toFixed(2));
  ok(Math.abs(res[2] - res[0]) < 0.1, 'solto o botão, a mola devolve o cilindro (' + res[2].toFixed(2) + ')');
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
