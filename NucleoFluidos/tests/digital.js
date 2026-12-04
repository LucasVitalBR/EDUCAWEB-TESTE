/* Parte digital (módulo digital / blocos lógicos).
 *  1) entradas clicadas → AND → saída digital → lâmpada (24 V);
 *  2) módulo digital: botão S1 em I1, Q1 na lâmpada; dentro: I1 → TON 1 s → Q1 (acende 1 s depois); sem 24 V no módulo não liga;
 *  3) relé de impulso (cada subida inverte), auto-retenção RS, contador até 3, AND com borda (um ciclo);
 *  4) dois cliques no módulo abrem o circuito interno numa aba; a mudança volta para o módulo.
 * Uso: cd tests && node digital.js   (capturas em tests/saida/digital-*.png)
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
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '../HidraulicaWEB/index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');

  // monta: comps nome → [tipo, props, des, x, y]; fios [a, porta, b, porta, tipo]
  const montar = (comps, fios) => pg.evaluate(({ comps, fios }) => {
    FW.sim.parar();
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const id = {};
    for (const [nome, [tipo, props, des, x, y]] of Object.entries(comps)) {
      const c = FW.editor.inserir(tipo, 0, 0, props || {});
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; if (des !== undefined) k.des = des; });
      id[nome] = c.id;
    }
    FW.doc.mudar((d) => { for (const [a, pa, b2, pb, t] of fios) d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b2], p: pb }, tipo: t || 'eletrica' }); });
    window.__id = id;
    return id;
  }, { comps, fios });
  const est = (nome) => pg.evaluate((n) => FW.eletrica.estado[window.__id[n]] || {}, nome);

  // 1) AND de duas entradas clicadas
  await montar({
    a: ['entradaDigital', {}, 'I1', 30, 40], b2: ['entradaDigital', {}, 'I2', 30, 60], e: ['blocoDigital', { funcao: 'E' }, '', 60, 50],
    q: ['saidaDigital', {}, 'Q1', 90, 50], h: ['lampada', {}, 'H1', 120, 60], z: ['fonte0', {}, '', 120, 90],
  }, [['a', 'Q', 'e', 'I1', 'digital'], ['b2', 'Q', 'e', 'I2', 'digital'], ['e', 'Q', 'q', 'I', 'digital'], ['q', 'A', 'h', 'A'], ['h', 'B', 'z', 'A']]);
  await pg.evaluate(() => { FW.sim.iniciar(); FW.sim.pressionar(window.__id.a, 0, false); FW.sim.soltar(); FW.sim.avancar(0.05); });
  ok(!(await est('h')).ligado, 'AND com uma entrada: lâmpada apagada');
  await pg.evaluate(() => { FW.sim.pressionar(window.__id.b2, 0, false); FW.sim.soltar(); FW.sim.avancar(0.05); });
  ok((await est('h')).ligado, 'AND com as duas entradas: lâmpada acesa (saída digital põe 24 V)');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'digital-and.png') });
  await pg.evaluate(() => FW.sim.parar());

  // 2) módulo digital com TON de 1 s por dentro
  await montar({
    m: ['fonte24', {}, '', 20, 10], s: ['contato', { funcao: 'NA', acionamento: 'trava' }, 'S1', 40, 30], md: ['moduloDigital', {}, 'A1', 60, 60],
    h: ['lampada', {}, 'H1', 70, 110], z: ['fonte0', {}, '', 50, 140],
  }, [['m', 'A', 's', 'A'], ['s', 'B', 'md', 'I1'], ['m', 'A', 'md', 'V24'], ['md', 'ZERO', 'z', 'A'], ['md', 'Q1', 'h', 'A'], ['h', 'B', 'z', 'A']]);
  await pg.evaluate(() => {
    FW.doc.mudar((d) => {
      const md = d.componentes.find((q) => q.id === window.__id.md);
      const circ = FW.biblioteca.circuitoModulo(8);
      const i1 = circ.componentes.find((q) => q.des === 'I1'), q1 = circ.componentes.find((q) => q.des === 'Q1');
      circ.componentes.push({ id: 'ton1', tipo: 'blocoDigital', x: 90, y: 15, rot: 0, espH: false, espV: false, des: '', props: { funcao: 'ton', tempo: 1 } });
      circ.linhas.push({ id: 'd1', a: { c: i1.id, p: 'Q' }, b: { c: 'ton1', p: 'Trg' }, tipo: 'digital' }, { id: 'd2', a: { c: 'ton1', p: 'Q' }, b: { c: q1.id, p: 'I' }, tipo: 'digital' });
      md.props.circuito = circ;
    });
  });
  const serie = await pg.evaluate(() => {
    FW.sim.iniciar();
    FW.sim.pressionar(window.__id.s, 0, false); FW.sim.soltar();
    const r = [];
    for (let t = 0.005; t < 1.6; t += 0.005) { FW.sim.avancar(0.005); r.push([Math.round(t * 1000) / 1000, !!(FW.eletrica.estado[window.__id.h] || {}).ligado]); }
    return r;
  });
  const liga = serie.find(([, v]) => v);
  ok(liga && Math.abs(liga[0] - 1) < 0.02, 'módulo: lâmpada em Q1 acende 1 s depois de I1 (em ' + (liga && liga[0]) + ' s)');
  ok((await est('md')).e && (await est('md')).e[0] && (await est('md')).s[0], 'módulo mostra I1 e Q1 em 1');
  await pg.evaluate(() => FW.editor.zoomTudo && FW.editor.zoomTudo());
  await pg.waitForTimeout(100);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'digital-modulo.png') });
  // sem alimentação do módulo: nada liga
  await pg.evaluate(() => { FW.sim.parar(); FW.doc.mudar((d) => { d.linhas = d.linhas.filter((l) => !(l.b.p === 'V24' || l.a.p === 'V24')); }); FW.sim.iniciar(); FW.sim.pressionar(window.__id.s, 0, false); FW.sim.soltar(); FW.sim.avancar(1.5); });
  ok(!(await est('h')).ligado, 'módulo sem 24 V: saída não liga');
  await pg.evaluate(() => FW.sim.parar());

  // 3) funções especiais: relé de impulso, RS, contador, AND com borda
  await montar({
    a: ['entradaDigital', {}, 'I1', 30, 40], r: ['entradaDigital', {}, 'I2', 30, 70],
    t: ['blocoDigital', { funcao: 'releImpulso' }, '', 60, 30], rs: ['blocoDigital', { funcao: 'autoRetencao' }, '', 60, 55],
    c: ['blocoDigital', { funcao: 'ctud', valor: 3 }, '', 60, 80], eb: ['blocoDigital', { funcao: 'Eborda' }, '', 60, 105],
  }, [['a', 'Q', 't', 'Trg', 'digital'], ['a', 'Q', 'rs', 'S', 'digital'], ['r', 'Q', 'rs', 'R', 'digital'], ['a', 'Q', 'c', 'Cnt', 'digital'], ['r', 'Q', 'c', 'R', 'digital'], ['a', 'Q', 'eb', 'I1', 'digital']]);
  const r3 = await pg.evaluate(() => {
    const id = window.__id, E = () => FW.eletrica.estado;
    const clique = () => { FW.sim.pressionar(id.a, 0, false); FW.sim.soltar(); FW.sim.avancar(0.01); };
    FW.sim.iniciar(); FW.sim.avancar(0.01);
    const out = { t: [], rs: [], c: [], eb: [] };
    for (let k = 0; k < 6; k++) { clique(); out.t.push(E()[id.t].q); out.rs.push(E()[id.rs].q); out.c.push(E()[id.c].contagem); out.eb.push(E()[id.eb].q); }
    FW.sim.pressionar(id.r, 0, false); FW.sim.soltar(); FW.sim.avancar(0.01);
    out.rsDepoisR = E()[id.rs].q; out.cDepoisR = E()[id.c].contagem;
    FW.sim.parar();
    return out;
  });
  // cada clique alterna a entrada a (liga, desliga, liga…): subidas nos cliques 1, 3 e 5
  ok(JSON.stringify(r3.t) === JSON.stringify([true, true, false, false, true, true]), 'relé de impulso inverte a cada subida: ' + JSON.stringify(r3.t));
  ok(r3.rs.every(Boolean) && r3.rsDepoisR === false, 'RS: S liga e segura, R desliga');
  ok(JSON.stringify(r3.c) === JSON.stringify([1, 1, 2, 2, 3, 3]) && r3.cDepoisR === 0, 'contador conta as subidas e R zera: ' + JSON.stringify(r3.c));
  ok(r3.eb.every((v) => v === false), 'AND com borda fica em 1 só um ciclo (lido depois: 0)');

  // 4) dois cliques no módulo abrem o circuito interno
  await montar({ md: ['moduloDigital', {}, 'A1', 60, 60] }, []);
  await pg.evaluate(() => FW.editor.zoomTudo && FW.editor.zoomTudo());
  await pg.waitForTimeout(100);
  const box = await pg.$eval(`.fw-comps [data-id="${await pg.evaluate(() => window.__id.md)}"]`, (g) => { const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await pg.mouse.dblclick(box.x, box.y);
  await pg.waitForTimeout(200);
  const aberto = await pg.evaluate(() => ({ abas: FW.abas.lista.length, n: FW.doc.atual.componentes.length, temPai: !!FW.abas.abaAtiva().moduloPai }));
  ok(aberto.abas === 2 && aberto.n === 16 && aberto.temPai, 'dois cliques abrem o interior numa aba (16 entradas/saídas)');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'digital-interior.png') });
  const volta = await pg.evaluate(() => {
    const c = FW.editor.inserir('blocoDigital', 80, 40, { funcao: 'OU' });
    const pai = FW.abas.lista[0];
    const md = pai.atual.componentes.find((q) => q.tipo === 'moduloDigital');
    return md.props.circuito.componentes.some((q) => q.id === c.id);
  });
  ok(volta, 'bloco inserido no interior aparece no módulo da aba de origem');

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
