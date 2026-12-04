/* Entrada/saída externa (sem o equipamento), distribuidor multipolar, lista de bornes e textos do .ct.
 *  1) entrada externa: clique no bit 2 → 24 V na conexão B2 → lâmpada acende; saída externa lê o bit;
 *  2) distribuidor: dois X1 sem fio entre eles levam o +24 V até a lâmpada;
 *  3) lista de bornes numera as conexões dos componentes de campo;
 * Uso: cd tests && node comunicacao.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '../HidraulicaWEB/index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');

  const r = await pg.evaluate(() => {
    const id = {};
    const ins = (n, tipo, props, x, y, des) => { const c = FW.editor.inserir(tipo, 0, 0, props || {}); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; if (des) k.des = des; }); id[n] = c.id; };
    const L = (a, pa, b2, pb) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b2], p: pb }, tipo: 'eletrica' }));
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    ins('ein', 'easyport', { sentido: 'entrada' }, 30, 30); ins('eout', 'easyport', { sentido: 'saida' }, 30, 80);
    ins('h', 'lampada', {}, 110, 60, 'H1'); ins('z', 'fonte0', {}, 110, 90);
    ins('m', 'fonte24', {}, 160, 20); ins('x1', 'distribuidor', {}, 160, 40, 'X1'); ins('x2', 'distribuidor', {}, 200, 40, 'X1'); ins('h2', 'lampada', {}, 200, 60, 'H2');
    ins('y', 'bobina', { funcao: 'solenoide' }, 240, 60, 'Y1'); ins('lb', 'listaBornes', {}, 30, 120);
    L('ein', 'B2', 'h', 'A'); L('h', 'B', 'z', 'A'); L('ein', 'B2', 'eout', 'B2');
    L('m', 'A', 'x1', 'A'); L('x2', 'A', 'h2', 'A'); L('h2', 'B', 'z', 'A');
    FW.sim.iniciar(); FW.sim.avancar(0.05);
    const antes = !!FW.eletrica.estado[id.h].ligado;
    FW.sim.pressionar(id.ein, 15, false); FW.sim.soltar(); FW.sim.avancar(0.05);
    const depois = !!FW.eletrica.estado[id.h].ligado, bitOut = FW.eletrica.estado[id.eout].bits[2], h2 = !!FW.eletrica.estado[id.h2].ligado;
    FW.sim.parar();
    return { antes, depois, bitOut, h2, bornes: FW.bornes.bornes().map((x) => x.borne + ' ' + x.des + ' ' + x.conexao) };
  });
  ok(!r.antes && r.depois, 'Entrada externa: bit 2 clicado põe 24 V e acende H1');
  ok(r.bitOut === true, 'Saída externa lê o bit 2 (acima de 10 V)');
  ok(r.h2, 'distribuidor X1 liga o +24 V à H2 sem fio');
  ok(r.bornes.length === 6 && r.bornes[0].startsWith('X1:1 H1'), 'lista de bornes: ' + r.bornes.join(' | '));
  await pg.evaluate(() => FW.editor.zoomTudo && FW.editor.zoomTudo());
  await pg.waitForTimeout(100);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'comunicacao.png') });

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
