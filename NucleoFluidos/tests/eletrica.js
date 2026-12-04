/* Parte elétrica como rede resistiva: valores calculados à mão.
 *   lâmpada 100 Ω em 24 V → 0,24 A · relé 100 Ω em série com lâmpada → 0,12 A (arma: ≥ 0,1 A) ·
 *   dois solenoides 128 Ω em série → 0,094 A (não arma: < 0,17 A) · motor CC em vazio → 75 rpm ·
 *   limitador de partida segura a corrente do motor em 2 A por 50 ms · botão ligando +24 V ao 0 V → curto-circuito ·
 *   relé com retardo de 0,5 s · desenho ladder simula igual.
 * Uso: cd tests && node eletrica.js   (capturas em tests/saida/eletrica-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
const perto = (v, alvo, tol) => typeof v === 'number' && Math.abs(v - alvo) <= tol;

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

  /** Monta o circuito (comps: nome → [tipo, props]; fios: [a, porta, b, porta]), simula e devolve o estado elétrico. */
  const rodar = (comps, fios, op = {}) => pg.evaluate(({ comps, fios, op }) => {
    FW.sim.parar();
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const id = {};
    let x = 30;
    for (const [nome, [tipo, props]] of Object.entries(comps)) {
      const c = FW.editor.inserir(tipo, 0, 0, props || {});
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 80; k.des = props && props._des || k.des; });
      id[nome] = c.id; x += 25;
    }
    FW.doc.mudar((d) => { for (const [a, pa, b2, pb] of fios) d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b2], p: pb }, tipo: 'eletrica' }); });
    FW.sim.iniciar();
    if (op.apertar) FW.sim.pressionar(id[op.apertar], 0, false);
    const serie = [];
    for (let t = 0; t < (op.segundos || 0.2); t += 0.005) {
      FW.sim.avancar(0.005);
      if (op.serie) serie.push([Math.round((t + 0.005) * 1000) / 1000, FW.eletrica.estado[id[op.serie]] && FW.eletrica.estado[id[op.serie]][op.campo]]);
    }
    const est = {};
    for (const [nome, i] of Object.entries(id)) est[nome] = FW.eletrica.estado[i] || {};
    const r = { est, curto: FW.eletrica.curto, serie };
    if (op.captura) FW.render && FW.editor.desenhar && FW.editor.desenhar();
    if (!op.manter) FW.sim.parar();
    return r;
  }, { comps, fios, op });

  // 1) +24 → amperímetro → lâmpada → 0 V, voltímetro na lâmpada
  let r = await rodar({ m: ['fonte24'], a: ['amperimetro'], h: ['lampada'], v: ['voltimetro'], z: ['fonte0'] },
    [['m', 'A', 'a', 'A'], ['a', 'B', 'h', 'A'], ['h', 'B', 'z', 'A'], ['v', 'A', 'h', 'A'], ['v', 'B', 'h', 'B']]);
  ok(perto(r.est.a.i, 0.24, 0.001), 'amperímetro em série com a lâmpada: ' + r.est.a.i + ' A (24 V / 100 Ω = 0,24 A)');
  ok(perto(r.est.v.v, 24, 0.01), 'voltímetro na lâmpada: ' + r.est.v.v + ' V');
  ok(r.est.h.ligado, 'lâmpada acesa');

  // 2) relé em série com a lâmpada: 24 / 200 = 0,12 A ≥ 0,1 A → arma
  r = await rodar({ m: ['fonte24'], k: ['bobina', { funcao: 'rele', _des: 'K1' }], h: ['lampada'], z: ['fonte0'] },
    [['m', 'A', 'k', 'A1'], ['k', 'A2', 'h', 'A'], ['h', 'B', 'z', 'A']]);
  ok(r.est.k.ligado && perto(r.est.k.i, 0.12, 0.001), 'relé em série com lâmpada arma com 0,12 A (' + r.est.k.i + ')');

  // 3) dois solenoides em série: 24 / 256 = 0,094 A < 0,17 A → não armam
  r = await rodar({ m: ['fonte24'], y1: ['bobina', { funcao: 'solenoide' }], y2: ['bobina', { funcao: 'solenoide' }], z: ['fonte0'] },
    [['m', 'A', 'y1', 'A1'], ['y1', 'A2', 'y2', 'A1'], ['y2', 'A2', 'z', 'A']]);
  ok(!r.est.y1.ligado && perto(r.est.y1.i, 0.09375, 0.001), 'dois solenoides em série não armam (' + r.est.y1.i + ' A < 0,17 A)');

  // 4) motor CC em vazio: 75 rpm
  r = await rodar({ m: ['fonte24'], mo: ['motorCC'], z: ['fonte0'] }, [['m', 'A', 'mo', 'A'], ['mo', 'B', 'z', 'A']], { segundos: 3 });
  ok(perto(r.est.mo.rpm, 75, 1), 'motor CC em vazio: ' + (r.est.mo.rpm || 0).toFixed(1) + ' rpm (75)');
  ok(perto(r.est.mo.i, 0.5625, 0.02), 'corrente do motor em vazio: ' + (r.est.mo.i || 0).toFixed(3) + ' A (M0/k1 = 0,5625 A)');

  // 5) limitador de partida com o motor: 2 A nos primeiros 50 ms
  r = await rodar({ m: ['fonte24'], l: ['limitadorPartida'], s: ['contato', { funcao: 'NA', acionamento: 'trava' }], a: ['amperimetro'], mo: ['motorCC'], z: ['fonte0'] },
    [['m', 'A', 'l', 'V24'], ['m', 'A', 's', 'A'], ['s', 'B', 'l', 'IN'], ['l', 'ZERO', 'z', 'A'], ['l', 'OUT', 'a', 'A'], ['a', 'B', 'mo', 'A'], ['mo', 'B', 'z', 'A']],
    { apertar: 's', segundos: 0.3, serie: 'mo', campo: 'i' });
  const ini = r.serie.filter(([t]) => t > 0.012 && t < 0.055).map(([, i]) => i);
  const max = Math.max(...r.serie.filter(([t]) => t <= 0.05).map(([, i]) => i || 0));
  const fim = r.serie[r.serie.length - 1][1];
  ok(ini.length && ini.every((i) => perto(i, 2, 0.05)), 'limitador segura 2 A no início (' + ini.slice(0, 3).map((x) => x && x.toFixed(2)).join(', ') + '…)');
  ok(max <= 2.05, 'durante os 50 ms a corrente não passa de 2 A (máx. ' + max.toFixed(2) + ' A)');
  ok(perto(fim, 0.5625, 0.1), 'depois, a corrente cai à de vazio (' + fim.toFixed(2) + ' A)');

  // 6) curto-circuito: chave ligando +24 V direto ao 0 V
  r = await rodar({ m: ['fonte24'], s: ['contato', { funcao: 'NA', acionamento: 'trava' }], z: ['fonte0'] }, [['m', 'A', 's', 'A'], ['s', 'B', 'z', 'A']], { apertar: 's' });
  ok(r.curto === true, 'curto-circuito detectado');

  // 7) relé com retardo na ligação de 0,5 s e contato com o desenho de retardo
  r = await rodar({ m: ['fonte24'], k: ['bobina', { funcao: 'retardoLiga', tempo: 0.5, _des: 'K2' }], c: ['contato', { funcao: 'NA', acionamento: 'rele', _des: 'K2' }], h: ['lampada'], z: ['fonte0'] },
    [['m', 'A', 'k', 'A1'], ['k', 'A2', 'z', 'A'], ['m', 'A', 'c', 'A'], ['c', 'B', 'h', 'A'], ['h', 'B', 'z', 'A']], { segundos: 0.8, serie: 'h', campo: 'ligado' });
  const liga = r.serie.find(([, v]) => v);
  ok(liga && perto(liga[0], 0.5, 0.011), 'lâmpada acende 0,5 s depois (em ' + (liga && liga[0]) + ' s)');

  // 8) ladder: mesma coisa com o desenho americano
  r = await rodar({ m: ['fonte24', { desenho: 'ladder' }], s: ['contato', { funcao: 'NA', acionamento: 'botao', desenho: 'ladder' }], k: ['bobina', { funcao: 'rele', desenho: 'ladder', _des: 'K3' }], z: ['fonte0', { desenho: 'ladder' }] },
    [['m', 'A', 's', 'A'], ['s', 'B', 'k', 'A1'], ['k', 'A2', 'z', 'A']], { apertar: 's', manter: true });
  ok(r.est.k.ligado, 'ladder: botão liga a bobina');
  await pg.evaluate(() => FW.editor.zoomTudo && FW.editor.zoomTudo());
  await pg.waitForTimeout(100);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'eletrica-ladder.png') });
  await pg.evaluate(() => { FW.sim.soltar(); FW.sim.parar(); });

  // 9) folha com os símbolos novos (captura para conferência)
  await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const tipos = [['buzina'], ['motorCC'], ['solenoideTracao'], ['voltimetro'], ['amperimetro'], ['limitadorPartida'], ['contato', { funcao: 'duplo', acionamento: 'botao' }],
      ['contato', { desenho: 'ladder', funcao: 'NF' }], ['contato', { desenho: 'ladder', funcao: 'duplo' }], ['bobina', { desenho: 'ladder', funcao: 'retardoLiga' }], ['fonte24', { desenho: 'ladder' }]];
    let x = 30;
    for (const [t, p] of tipos) { const c = FW.editor.inserir(t, 0, 0, p || {}); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 60; }); x += 22; }
    if (FW.editor.zoomTudo) FW.editor.zoomTudo();
  });
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'eletrica-simbolos.png') });

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
