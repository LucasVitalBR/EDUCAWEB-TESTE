/* Analógico e proporcional.
 *  1) gerador constante +5 V → solenoide proporcional Y1 → válvula proporcional Y1: o cilindro avança; −5 V: recua; 0 V: para;
 *  2) malha fechada de posição: W = 5 V (gerador), X = transdutor de posição (0…10 V no curso), PID KP = 1 → Y1:
 *     o cilindro para no meio do curso (x/curso ≈ 0,5);
 *  3) limitadora proporcional: 5 V entre 0 e 100 bar → abre em 50 bar;
 * Uso: cd tests && node proporcional.js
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

  /** Monta: comps nome → [tipo, props, des]; fios [a, porta, b, porta, tipo]; devolve leitura depois de t segundos. */
  const rodar = (comps, fios, t, ler) => pg.evaluate(({ comps, fios, t, ler }) => {
    FW.sim.parar();
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const id = {};
    let x = 30;
    for (const [nome, [tipo, props, des]] of Object.entries(comps)) {
      const c = FW.editor.inserir(tipo, 0, 0, props || {});
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 60; if (des !== undefined) k.des = des; });
      id[nome] = c.id; x += 30;
    }
    FW.doc.mudar((d) => { for (const [a, pa, b2, pb, tp] of fios) d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b2], p: pb }, tipo: tp || 'trabalho' }); });
    FW.sim.iniciar();
    FW.sim.avancar(t);
    const r = new Function('id', 'FW', ler)(id, FW);
    FW.sim.parar();
    return r;
  }, { comps, fios, t, ler });

  const hid = {
    u: ['unidade', { pressaoMax: 60, vazao: 2 }], v: ['valvulaProporcional', { marca: 'Y1', resistencia: 0.14 }], cil: ['cilindroDA', { curso: 200 }, '1A1'],
    m: ['fonte24'], z: ['fonte0'], y1: ['solenoideProporcional', {}, 'Y1'],
  };
  const fiosHid = [['u', 'P', 'v', 'P'], ['u', 'T', 'v', 'T'], ['v', 'A', 'cil', 'A'], ['v', 'B', 'cil', 'B'],
    ['m', 'A', 'y1', 'V24', 'eletrica'], ['y1', 'ZERO', 'z', 'A', 'eletrica']];

  // 1) comando por tensão
  for (const [v, sinal] of [[5, 1], [-5, -1], [0, 0]]) {
    const r = await rodar(Object.assign({ g: ['geradorFuncoes', { funcao: 'constante', amplitude: 0, offset: v }] }, hid, { cil: ['cilindroDA', { curso: 200, posInicial: 100 }, '1A1'] }),
      fiosHid.concat([['g', 'S', 'y1', 'C', 'eletrica']]), 2,
      'return { x: FW.sim.estado[id.cil].pos, y: (FW.sim.estado[id.v] || {}).y, s: FW.eletrica.sinais.Y1 };');
    const certo = sinal > 0 ? r.x > 0.6 : sinal < 0 ? r.x < 0.4 : Math.abs(r.x - 0.5) < 0.02;
    ok(certo, `U = ${v} V: carretel ${r.y && r.y.toFixed(2)}, cilindro em ${(r.x * 100).toFixed(0)} % do curso`);
  }

  // 2) malha fechada: W = 5 V, X = transdutor, PID → Y1
  const malha = await rodar(Object.assign({
    w: ['geradorFuncoes', { funcao: 'constante', amplitude: 0, offset: 5 }], tr: ['transdutorPosicao', { marca: '1A1', vMin: 0, vMax: 10 }],
    pid: ['controladorPID', { kp: 2, ki: 0, kd: 0, saida: 'simetrica' }],
  }, hid), fiosHid.concat([['w', 'S', 'pid', 'W', 'eletrica'], ['tr', 'S', 'pid', 'X', 'eletrica'], ['pid', 'Y', 'y1', 'C', 'eletrica'],
    ['m', 'A', 'tr', 'V24', 'eletrica'], ['tr', 'ZERO', 'z', 'A', 'eletrica'], ['m', 'A', 'pid', 'V24', 'eletrica'], ['pid', 'ZERO', 'z', 'A', 'eletrica']]), 8,
  'return { x: FW.sim.estado[id.cil].pos, xV: FW.eletrica.estado[id.tr].v, yV: FW.eletrica.estado[id.pid].v };');
  ok(Math.abs(malha.x - 0.5) < 0.03, `malha fechada de posição: cilindro em ${(malha.x * 100).toFixed(1)} % (W = 5 V → 50 %), X = ${malha.xV.toFixed(2)} V, Y = ${malha.yV.toFixed(2)} V`);

  // 3) limitadora proporcional: 5 V → 50 bar
  const lp = await rodar({
    u: ['bomba', { rotacao: 1000, cilindrada: 2, pressaoMax: 200 }], t: ['tanque'], l: ['limitadoraProporcional', { marca: 'Y2', pMin: 0, pMax: 100 }], tq: ['tanque'], mn: ['manometro'],
    g: ['geradorFuncoes', { funcao: 'constante', amplitude: 0, offset: 5 }], m: ['fonte24'], z: ['fonte0'], a: ['amplificadorProporcional', { canais: '1' }, 'Y2'],
  }, [['u', 'T', 't', 'T'], ['u', 'P', 'l', 'P'], ['l', 'T', 'tq', 'T'], ['u', 'P', 'mn', 'P'], ['g', 'S', 'a', 'U', 'eletrica'], ['m', 'A', 'a', 'V24', 'eletrica'], ['a', 'ZERO', 'z', 'A', 'eletrica']], 2,
  'return FW.sim.pressao(id.mn, "P");');
  ok(lp > 49 && lp < 53, 'limitadora proporcional com 5 V (0…100 bar): ' + lp.toFixed(1) + ' bar');

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
