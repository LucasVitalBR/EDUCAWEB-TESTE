/* GRAFCET (IEC 60848): condições, evolução e GRAFCET-I/O.
 *  1) condições: "a * NOT b", "c + NOT d", "C > 3", "RE a";
 *  2) montado à mão: etapa inicial 1 → (a) → etapa 2 com A → (2s/X2) → 1; a vem da chave S1 pelo GRAFCET-I/O, A acende H1;
 * Uso: cd tests && node grafcet.js   (capturas em tests/saida/grafcet-*.png)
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

  // 1) condições
  const conds = await pg.evaluate(() => {
    const t = [];
    const av = (txt, vars, ant) => {
      const f = FW.grafcet.compilar(txt, true, t);
      const ctx = { valor: (n) => vars[n] || 0, tempo: () => false, parcial: '' };
      ctx.anterior = { valor: (n) => (ant || {})[n] || 0, tempo: () => false };
      return f(ctx);
    };
    return [av('a * NOT b', { a: 1 }), av('a * NOT b', { a: 1, b: 1 }), av('c + NOT d', { d: 1 }), av('c + NOT d', {}), av('C > 3', { C: 4 }), av('C > 3', { C: 3 }), av('RE a', { a: 1 }, {}), av('RE a', { a: 1 }, { a: 1 })];
  });
  ok(JSON.stringify(conds) === JSON.stringify([1, 0, 0, 1, 1, 0, 1, 0]), 'condições: ' + JSON.stringify(conds));

  // 2) montado à mão
  const r = await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const id = {};
    const ins = (n, tipo, props, x, y, des) => { const c = FW.editor.inserir(tipo, 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; if (des) k.des = des; }); id[n] = c.id; };
    ins('e1', 'etapa', { nome: '1', tipo: 'inicial' }, 40, 30);
    ins('t1', 'transicao', { condicao: 'a' }, 40, 45);
    ins('e2', 'etapa', { nome: '2' }, 40, 60);
    ins('a2', 'acao', { tipo: 'continua', variavel: 'A' }, 55, 60);
    ins('t2', 'transicao', { condicao: '2s/X2' }, 40, 75, '');
    ins('io', 'grafcetIO', { in1: 'a', out1: 'A' }, 130, 40);
    ins('m', 'fonte24', {}, 110, 15); ins('s', 'contato', { funcao: 'NA', acionamento: 'trava' }, 110, 30, 'S1');
    ins('h', 'lampada', {}, 175, 50, 'H1'); ins('z', 'fonte0', {}, 175, 80);
    const L = (a, pa, b2, pb, t) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b2], p: pb }, tipo: t }));
    L('e1', 'S', 't1', 'E', 'grafcet'); L('t1', 'S', 'e2', 'E', 'grafcet'); L('e2', 'A', 'a2', 'E', 'grafcet'); L('e2', 'S', 't2', 'E', 'grafcet'); L('t2', 'S', 'e1', 'E', 'grafcet');
    L('m', 'A', 's', 'A', 'eletrica'); L('s', 'B', 'io', 'IN1', 'eletrica'); L('io', 'OUT1', 'h', 'A', 'eletrica'); L('h', 'B', 'z', 'A', 'eletrica');
    const E = () => FW.eletrica.estado;
    FW.sim.iniciar(); FW.sim.avancar(0.1);
    const out = { ini: [E()[id.e1].ativa, E()[id.e2].ativa] };
    FW.sim.pressionar(id.s, 0, false); FW.sim.soltar(); FW.sim.avancar(0.05);
    out.depoisA = [E()[id.e1].ativa, E()[id.e2].ativa, E()[id.h].ligado];
    FW.sim.pressionar(id.s, 0, false); FW.sim.soltar(); // solta a chave: a = 0
    let volta = null;
    for (let t = 0; t < 3; t += 0.01) { FW.sim.avancar(0.01); if (volta === null && E()[id.e1].ativa) volta = Math.round((t + 0.06) * 100) / 100; }
    out.volta = volta; out.fim = [E()[id.e1].ativa, E()[id.e2].ativa, E()[id.h].ligado];
    window.__id = id;
    return out;
  });
  ok(r.ini[0] && !r.ini[1], 'situação inicial: etapa 1 ativa');
  ok(r.depoisA[1] && !r.depoisA[0] && r.depoisA[2], 'chave S1 (a = 1): etapa 2 ativa e a lâmpada (A pelo GRAFCET-I/O) acende');
  ok(r.volta && Math.abs(r.volta - 2.05) < 0.06 && r.fim[0] && !r.fim[2], 'volta à etapa 1 depois de 2 s em X2 (' + r.volta + ' s) e a lâmpada apaga');
  await pg.evaluate(() => FW.editor.zoomTudo && FW.editor.zoomTudo());
  await pg.waitForTimeout(100);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'grafcet-mao.png') });
  await pg.evaluate(() => FW.sim.parar());

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
