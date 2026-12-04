/* Simulação pneumática (Fase 3): circuitos montados na hora
 * (bocal ISO 6358: C = 0,004013·QN l/(s·bar), b = 0,4; volume isotérmico; fonte com vazão máxima).
 * Uso: cd tests && node pneumatica.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const RAIZ = path.resolve(__dirname, '..');
const SAIDA = path.join(__dirname, 'saida');
fs.mkdirSync(SAIDA, { recursive: true });

let falhas = 0;
function ok(cond, msg) {
  console.log((cond ? '  ok   ' : '  FALHA ') + msg);
  if (!cond) falhas++;
}
const perto = (v, alvo, tol) => Math.abs(v - alvo) <= tol;

/** Monta um circuito numa folha limpa e simula. passos: [{acao (código com id e FW), seg, ler: {nome: [o, comp, porta]}}] */
async function circuito(page, { comps, linhas, passos }) {
  return page.evaluate(({ comps, linhas, passos }) => {
    FW.sim.parar();
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const id = {};
    let x = 40;
    for (const [nome, [tipo, props, rot]] of Object.entries(comps)) {
      const c = FW.editor.inserir(tipo, 0, 0, props || {});
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 100; k.rot = rot || 0; });
      id[nome] = c.id; x += 40;
    }
    FW.doc.mudar((d) => { for (const [a, pa, b, pb] of linhas) d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b], p: pb }, tipo: 'trabalho' }); });
    FW.sim.iniciar();
    const out = [];
    for (const ps of passos) {
      if (ps.acao) new Function('id', 'FW', ps.acao)(id, FW);
      // grava a curva do cilindro, se pedido
      const curva = [];
      const passo = 0.01;
      for (let t = 0; t < (ps.seg || 0) - 1e-9; t += passo) {
        FW.sim.avancar(passo);
        if (ps.curva) curva.push(FW.sim.estado[id[ps.curva]].pos);
      }
      const r = { curva };
      for (const [k, [o, nome, porta]] of Object.entries(ps.ler || {})) {
        r[k] = o === 'p' ? FW.sim.pressao(id[nome], porta) : o === 'x' ? FW.sim.estado[id[nome]].pos : FW.sim.vazao(id[nome]);
      }
      out.push(r);
    }
    FW.sim.parar();
    return out;
  }, { comps, linhas, passos });
}

/** Tempo (s) até a curva passar de f (0…1); amostras de 10 ms. */
const tempoAte = (curva, f) => { const i = curva.findIndex((v) => v >= f); return i < 0 ? Infinity : (i + 1) * 0.01; };
const tempoAteVoltar = (curva, f) => { const i = curva.findIndex((v) => v <= f); return i < 0 ? Infinity : (i + 1) * 0.01; };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto(pathToFileURL(path.join(RAIZ, '../PneumaticaWEB/index.html')).href);
  await page.waitForSelector('.fw-tile');
  console.log('\n[Simulação pneumática]');

  // 1) fonte 6 bar → medidor → estranguladora 100 % (QN 100) → atmosfera: escoamento crítico (p2/p1 = 1/7 < b)
  //    ṁ = C·p1·ρ0 = 0,4013 l/(s·bar) × 7 bar × 1,1844 g/l = 3,33 g/s; o medidor mostra l/min normais (1,2928 g/l): 154,4 l/min
  let r = await circuito(page, {
    comps: { f: ['fonte'], m: ['medidorVazao'], e: ['estrangul'] },
    linhas: [['f', 'P', 'm', 'A'], ['m', 'B', 'e', 'A']],
    passos: [{ seg: 1, ler: { q: ['q', 'm'], pf: ['p', 'f', 'P'], pe: ['p', 'e', 'A'] } }],
  });
  const QN100 = (0.4012843912e-2 * 100 * 60 * (1e5 / (288 * 293.15))) / (101325 / (286.9 * 273.15)); // l/min normais por bar absoluto
  ok(perto(r[0].q, QN100 * (r[0].pe + 1), 2) && r[0].q > 150 && r[0].q < 156, `estranguladora QN 100 em escoamento crítico: ${r[0].q.toFixed(1)} l/min (calc. ${(QN100 * (r[0].pe + 1)).toFixed(1)} com ${r[0].pe.toFixed(2)} bar antes dela; 154,4 com 6 bar)`);
  ok(perto(r[0].pf, 6, 0.05), `fonte segura 6 bar abaixo da vazão máxima: ${r[0].pf.toFixed(2)} bar`);

  // 2) estranguladora 50 % → metade da vazão
  r = await circuito(page, {
    comps: { f: ['fonte'], m: ['medidorVazao'], e: ['estrangul', { abertura: 50 }] },
    linhas: [['f', 'P', 'm', 'A'], ['m', 'B', 'e', 'A']],
    passos: [{ seg: 1, ler: { q: ['q', 'm'], pe: ['p', 'e', 'A'] } }],
  });
  ok(perto(r[0].q, (QN100 / 2) * (r[0].pe + 1), 1), `estranguladora 50 %: ${r[0].q.toFixed(1)} l/min (calc. ${((QN100 / 2) * (r[0].pe + 1)).toFixed(1)})`);

  // 3) vazão máxima da fonte: 100 l/min com saída livre por bocal grande → pressão cai
  r = await circuito(page, {
    comps: { f: ['fonte', { vazaoMax: 100 }], m: ['medidorVazao'] },
    linhas: [['f', 'P', 'm', 'A']],
    passos: [{ seg: 1, ler: { q: ['q', 'm'], pf: ['p', 'f', 'P'] } }],
  });
  ok(r[0].pf < 6 && perto(r[0].q, 100, 1), `fonte de 100 l/min limitada: ${r[0].q.toFixed(1)} l/min a ${r[0].pf.toFixed(2)} bar`);

  // 4) 3/2 NF com botão → cilindro de simples ação Ø20 × 50 mm: avança com o botão, volta pela mola ao soltar
  r = await circuito(page, {
    comps: { f: ['fonte'], v: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }], c: ['cilindroSA', { curso: 50, diamPistao: 20, diamHaste: 8 }] },
    linhas: [['f', 'P', 'v', 'P'], ['v', 'A', 'c', 'A']],
    passos: [
      { seg: 0.5, ler: { x: ['x', 'c'], pa: ['p', 'c', 'A'] } },
      { acao: 'FW.sim.pressionar(id.v, -100, false)', seg: 1.5, curva: 'c', ler: { x: ['x', 'c'], pa: ['p', 'c', 'A'] } },
      { acao: 'FW.sim.soltar()', seg: 1.5, curva: 'c', ler: { x: ['x', 'c'], pa: ['p', 'c', 'A'] } },
    ],
  });
  ok(r[0].x === 0 && r[0].pa < 0.05, `simples ação parado em repouso (${r[0].x}, ${r[0].pa.toFixed(2)} bar)`);
  ok(r[1].x > 0.99 && perto(r[1].pa, 6, 0.1), `avança com o botão: ${(tempoAte(r[1].curva, 0.99) * 1000).toFixed(0)} ms, ${r[1].pa.toFixed(2)} bar no fim`);
  ok(r[2].x < 0.01 && r[2].pa < 0.1, `volta pela mola ao soltar: ${(tempoAteVoltar(r[2].curva, 0.01) * 1000).toFixed(0)} ms`);

  // 5) 5/2 com botão e mola → cilindro de dupla ação Ø20 × 100 mm; estranguladora com retenção no escape de B (controle da saída)
  const passos5 = [
    { seg: 1 }, // a câmara B enche pela posição normal da válvula
    { acao: 'FW.sim.pressionar(id.v, -100, true)', seg: 4, curva: 'c', ler: { x: ['x', 'c'], pa: ['p', 'c', 'A'], pb: ['p', 'c', 'B'] } },
    { acao: 'FW.sim.pressionar(id.v, -100, true)', seg: 4, curva: 'c', ler: { x: ['x', 'c'], pa: ['p', 'c', 'A'], pb: ['p', 'c', 'B'] } },
  ];
  const comps5 = (ab) => ({ f: ['fonte'], v: ['valvula', { vias: '5', posicoes: '2', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }], c: ['cilindroDA', { curso: 100, diamPistao: 20, diamHaste: 8 }], e: ['estrangRet', { abertura: ab }] });
  const linhas5 = [['f', 'P', 'v', 'P'], ['v', 'A', 'c', 'A'], ['v', 'B', 'e', 'A'], ['e', 'B', 'c', 'B']];
  const livre = await circuito(page, { comps: comps5(100), linhas: linhas5, passos: passos5 });
  const lento = await circuito(page, { comps: comps5(10), linhas: linhas5, passos: passos5 });
  const tl = tempoAte(livre[1].curva, 0.99), ts = tempoAte(lento[1].curva, 0.99);
  ok(livre[1].x > 0.99 && perto(livre[1].pa, 6, 0.1) && livre[1].pb < 0.05, `dupla ação avança: ${(tl * 1000).toFixed(0)} ms (A ${livre[1].pa.toFixed(2)} bar, B ${livre[1].pb.toFixed(2)} bar)`);
  ok(livre[2].x < 0.01, `dupla ação recua: ${(tempoAteVoltar(livre[2].curva, 0.01) * 1000).toFixed(0)} ms`);
  ok(ts > 2 * tl && lento[1].x > 0.99, `estranguladora 10 % no escape freia o avanço: ${(ts * 1000).toFixed(0)} ms contra ${(tl * 1000).toFixed(0)} ms`);
  ok(tempoAteVoltar(lento[2].curva, 0.01) < ts / 2, `o recuo passa pela retenção (livre): ${(tempoAteVoltar(lento[2].curva, 0.01) * 1000).toFixed(0)} ms`);

  // 6) temporizador NF (3 s) acionado em X: libera P → A só depois do atraso
  r = await circuito(page, {
    comps: { f: ['fonte'], t: ['temporizador', { atraso: 3 }], v: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }], mn: ['manometro'] },
    linhas: [['f', 'P', 't', 'P'], ['f', 'P', 'v', 'P'], ['v', 'A', 't', 'X'], ['t', 'A', 'mn', 'P']],
    passos: [
      { acao: 'FW.sim.pressionar(id.v, -100, true)', seg: 2.5, ler: { pa: ['p', 'mn', 'P'] } },
      { seg: 1, ler: { pa: ['p', 'mn', 'P'] } },
    ],
  });
  ok(r[0].pa < 0.1 && r[1].pa > 5.5, `temporizador 3 s: ${r[0].pa.toFixed(2)} bar em 2,5 s, ${r[1].pa.toFixed(2)} bar em 3,5 s`);

  // 7) válvula alternadora (OU) e de simultaneidade (E)
  const logica = async (tipo, a, b) => (await circuito(page, {
    comps: { f: ['fonte'], v1: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }],
      v2: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }], l: [tipo], mn: ['manometro'] },
    linhas: [['f', 'P', 'v1', 'P'], ['f', 'P', 'v2', 'P'], ['v1', 'A', 'l', 'X'], ['v2', 'A', 'l', 'Y'], ['l', 'A', 'mn', 'P']],
    passos: [{ acao: (a ? 'FW.sim.pressionar(id.v1, -100, true);' : '') + (b ? 'FW.sim.pressionar(id.v2, -100, true);' : ''), seg: 0.5, ler: { p: ['p', 'mn', 'P'] } }],
  }))[0].p;
  const ou = [await logica('alternadora', 0, 0), await logica('alternadora', 1, 0), await logica('alternadora', 0, 1)];
  const e = [await logica('duplaPressao', 1, 0), await logica('duplaPressao', 0, 1), await logica('duplaPressao', 1, 1)];
  ok(ou[0] < 0.1 && ou[1] > 5.5 && ou[2] > 5.5, `alternadora (OU): ${ou.map((v) => v.toFixed(1)).join(' / ')} bar`);
  ok(e[0] < 0.1 && e[1] < 0.1 && e[2] > 5.5, `simultaneidade (E): ${e.map((v) => v.toFixed(1)).join(' / ')} bar`);

  // 8) válvula 5/2 pilotada pelos dois lados (memória): impulso em 14 avança, em 12 recua
  r = await circuito(page, {
    comps: { f: ['fonte'], b1: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }],
      b2: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }],
      v: ['valvula', { vias: '5', posicoes: '2', esq: 'piloto', molaEsq: false, dir: 'piloto', molaDir: false }], c: ['cilindroDA', { curso: 100 }] },
    linhas: [['f', 'P', 'b1', 'P'], ['f', 'P', 'b2', 'P'], ['f', 'P', 'v', 'P'], ['b1', 'A', 'v', 'X'], ['b2', 'A', 'v', 'Y'], ['v', 'A', 'c', 'A'], ['v', 'B', 'c', 'B']],
    passos: [
      { acao: 'FW.sim.pressionar(id.b1, -100, false)', seg: 0.2 },
      { acao: 'FW.sim.soltar()', seg: 2, ler: { x: ['x', 'c'] } },
      { acao: 'FW.sim.pressionar(id.b2, -100, false)', seg: 0.2 },
      { acao: 'FW.sim.soltar()', seg: 2, ler: { x: ['x', 'c'] } },
    ],
  });
  ok(r[1].x > 0.99 && r[3].x < 0.01, `5/2 duplo piloto (memória): avança com 14 (${r[1].x.toFixed(2)}) e recua com 12 (${r[3].x.toFixed(2)})`);

  // 9) botão com trava (retentivo): um clique liga e fica; o segundo desliga (sem Shift)
  r = await circuito(page, {
    comps: { f: ['fonte'], v: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botaoTrava', molaEsq: false, dir: 'nenhum', molaDir: true }], c: ['cilindroSA', { curso: 50 }] },
    linhas: [['f', 'P', 'v', 'P'], ['v', 'A', 'c', 'A']],
    passos: [
      { acao: 'FW.sim.pressionar(id.v, -100, false); FW.sim.soltar()', seg: 1, ler: { x: ['x', 'c'] } },
      { acao: 'FW.sim.pressionar(id.v, -100, false); FW.sim.soltar()', seg: 1, ler: { x: ['x', 'c'] } },
    ],
  });
  ok(r[0].x > 0.99 && r[1].x < 0.01, `botão com trava: 1º clique avança e fica (${r[0].x.toFixed(2)}), 2º clique recua (${r[1].x.toFixed(2)})`);

  // 10) ejetor + ventosa: com 6 bar (7 abs) na entrada, pV = máx(0,15; −0,1455·7 + 1,168) = 0,15 bar abs → −0,85 bar na ventosa fechada
  r = await circuito(page, {
    comps: { f: ['fonte'], e: ['ejetor'], v: ['ventosa'] },
    linhas: [['f', 'P', 'e', 'P'], ['e', 'V', 'v', 'V']],
    passos: [
      { seg: 2, ler: { pv: ['p', 'v', 'V'] } },
      { acao: 'FW.sim.pressionar(id.v, 0)', seg: 1, ler: { pv: ['p', 'v', 'V'] } },
    ],
  });
  ok(perto(r[0].pv, -0.85, 0.02), `ejetor: vácuo na ventosa com peça ${r[0].pv.toFixed(3)} bar (calc. −0,85)`);
  ok(r[1].pv > -0.1, `ventosa sem peça (clique) perde o vácuo: ${r[1].pv.toFixed(3)} bar`);

  // 11) contador pré-selecionável (valor 3): a saída 2 só recebe ar no 3º sinal em 12; o clique zera
  const pulso = 'FW.sim.pressionar(id.b, -100, false); for (let i = 0; i < 30; i++) FW.sim.avancar(0.01); FW.sim.soltar()';
  r = await circuito(page, {
    comps: { f: ['fonte'], b: ['valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }], f2: ['fonte'], z: ['contador', { valor: 3 }], m: ['manometro'] },
    linhas: [['f', 'P', 'b', 'P'], ['b', 'A', 'z', 'X'], ['f2', 'P', 'z', 'P'], ['z', 'A', 'm', 'P']],
    passos: [
      { acao: pulso, seg: 0.5, ler: { a: ['p', 'z', 'A'] } },
      { acao: pulso, seg: 0.5, ler: { a: ['p', 'z', 'A'] } },
      { acao: pulso, seg: 0.5, ler: { a: ['p', 'z', 'A'] } },
      { acao: 'FW.sim.pressionar(id.z, 0)', seg: 0.5, ler: { a: ['p', 'z', 'A'] } },
    ],
  });
  ok(r[0].a < 0.05 && r[1].a < 0.05 && r[2].a > 5.9 && r[3].a < 0.05, `contador 3: saída ${r.map((k) => k.a.toFixed(2)).join(' → ')} bar (só no 3º sinal; clique zera)`);

  // 12) barreira de anel + amplificador: com peça, 2 = R2·p1/(R1 + R2) = 0,25·6/30 = 0,05 bar, que o amplificador leva a 6 bar
  r = await circuito(page, {
    comps: { f: ['fonte'], s: ['sensorAr', { forma: 'anel' }], f2: ['fonte'], a: ['amplificador'], m: ['manometro'] },
    linhas: [['f', 'P', 's', 'P'], ['s', 'A', 'a', 'X'], ['f2', 'P', 'a', 'P'], ['a', 'A', 'm', 'P']],
    passos: [
      { seg: 1, ler: { s: ['p', 's', 'A'], a: ['p', 'a', 'A'] } },
      { acao: 'FW.sim.pressionar(id.s, 0)', seg: 1, ler: { s: ['p', 's', 'A'], a: ['p', 'a', 'A'] } },
    ],
  });
  ok(r[0].s < 0.005 && r[0].a < 0.05, `barreira de anel livre: sinal ${r[0].s.toFixed(4)} bar, amplificador ${r[0].a.toFixed(2)} bar`);
  ok(perto(r[1].s, 0.05, 0.003) && r[1].a > 5.9, `barreira interrompida: sinal ${r[1].s.toFixed(4)} bar (calc. 0,05), amplificador ${r[1].a.toFixed(2)} bar`);

  // 13) válvula 6/2: em repouso reta (1 → 4), acionada cruzada (1 → 5); 8/3 de centro fechado segura
  r = await circuito(page, {
    comps: { f: ['fonte'], v: ['valvula', { vias: '6', posicoes: '2', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true }], m4: ['manometro'], m5: ['manometro'] },
    linhas: [['f', 'P', 'v', 'C1'], ['v', 'C4', 'm4', 'P'], ['v', 'C5', 'm5', 'P']],
    passos: [
      { seg: 0.5, ler: { a: ['p', 'm4', 'P'], b: ['p', 'm5', 'P'] } },
      { acao: 'FW.sim.pressionar(id.v, -100, false)', seg: 0.5, ler: { a: ['p', 'm4', 'P'], b: ['p', 'm5', 'P'] } },
    ],
  });
  ok(r[0].a > 5.9 && r[0].b < 0.05 && r[1].a < 0.05 && r[1].b > 5.9, `6/2: repouso 4 = ${r[0].a.toFixed(2)} / 5 = ${r[0].b.toFixed(2)} bar; acionada 4 = ${r[1].a.toFixed(2)} / 5 = ${r[1].b.toFixed(2)} bar`);
  r = await circuito(page, {
    comps: { f: ['fonte'], v: ['valvula', { vias: '8', posicoes: '3', centro: 'aberto', esq: 'botao', dir: 'botao', molaEsq: true, molaDir: true }], m: ['manometro'], m2: ['manometro'] },
    linhas: [['f', 'P', 'v', 'C1'], ['v', 'C2', 'm', 'P'], ['v', 'C8', 'm2', 'P']],
    passos: [
      { seg: 0.5, ler: { a: ['p', 'm', 'P'], b: ['p', 'm2', 'P'] } },
      { acao: 'FW.sim.pressionar(id.v, 100, false)', seg: 0.5, ler: { a: ['p', 'm', 'P'], b: ['p', 'm2', 'P'] } },
    ],
  });
  ok(r[0].a > 5.9 && r[0].b < 0.05 && r[1].a < 0.05, `8/3 centro aberto: 1 e 2 juntas em repouso (${r[0].a.toFixed(2)} bar), acionada separa (${r[1].a.toFixed(2)} bar)`);

  // 14) seqüenciador de 12 passos: começa no 12; AUTO e X1 com pressão → passo 1 (A1 com ar, A12 escapa);
  //     X2 sem sinal segura no 1; o botão manual (clique) leva ao 2; L com pressão volta ao 12
  r = await circuito(page, {
    comps: { f: ['fonte'], q: ['quickstepper'], m1: ['manometro'], m2: ['manometro'], m12: ['manometro'] },
    linhas: [['f', 'P', 'q', 'P'], ['f', 'P', 'q', 'AUTO'], ['f', 'P', 'q', 'X1'], ['q', 'A1', 'm1', 'P'], ['q', 'A2', 'm2', 'P'], ['q', 'A12', 'm12', 'P']],
    passos: [
      { seg: 0.02, ler: { a1: ['p', 'm1', 'P'], a12: ['p', 'm12', 'P'] } },
      { seg: 1, ler: { a1: ['p', 'm1', 'P'], a2: ['p', 'm2', 'P'], a12: ['p', 'm12', 'P'] } },
      { acao: 'FW.sim.pressionar(id.q, 0, false)', seg: 1, ler: { a1: ['p', 'm1', 'P'], a2: ['p', 'm2', 'P'] } },
      { acao: 'window.__passoQ = FW.sim.estado[id.q].passo', seg: 0 },
    ],
  });
  const passoQ = await page.evaluate(() => window.__passoQ);
  ok(r[1].a1 > 5.9 && r[1].a12 < 0.05 && r[1].a2 < 0.05, `seqüenciador: AUTO + X1 → passo 1 (A1 = ${r[1].a1.toFixed(2)}, A12 = ${r[1].a12.toFixed(2)} bar)`);
  ok(r[2].a2 > 5.9 && r[2].a1 < 0.05 && passoQ === 2, `seqüenciador: botão manual → passo ${passoQ} (A2 = ${r[2].a2.toFixed(2)}, A1 = ${r[2].a1.toFixed(2)} bar)`);
  r = await circuito(page, {
    comps: { f: ['fonte'], q: ['quickstepper'], m12: ['manometro'] },
    linhas: [['f', 'P', 'q', 'P'], ['f', 'P', 'q', 'AUTO'], ['f', 'P', 'q', 'X1'], ['f', 'P', 'q', 'L'], ['q', 'A12', 'm12', 'P']],
    passos: [{ seg: 1, ler: { a12: ['p', 'm12', 'P'] } }],
  });
  ok(r[0].a12 > 5.9, `seqüenciador: L com pressão segura no passo 12 (A12 = ${r[0].a12.toFixed(2)} bar)`);

  // 15) cilindro de múltiplas posições (MultiPositionCylinder): ar em 1 e em 3 → para no meio (o êmbolo 1 chega ao fim
  //     do seu curso e segura o 2 contra o 3); ar em 2 → fim; ar só em 3 → recuado
  const multi = async (lig) => (await circuito(page, {
    comps: { f: ['fonte'], c: ['cilindroDuplo'] },
    linhas: lig.map((pt) => ['f', 'P', 'c', pt]),
    passos: [{ seg: 2, ler: { x: ['x', 'c'] } }],
  }))[0].x;
  const xm = await multi(['C1', 'C3']), xf = await multi(['C2']), xr = await multi(['C3']), x13 = await multi(['C1']);
  ok(Math.abs(xm - 0.5) < 0.01, `múltiplas posições: 1 + 3 → meio do curso (${(xm * 200).toFixed(1)} de 200 mm)`);
  ok(xf > 0.99 && xr < 0.01, `múltiplas posições: 2 → fim (${(xf * 200).toFixed(1)} mm); só 3 → recuado (${(xr * 200).toFixed(1)} mm)`);
  ok(x13 > 0.49 && x13 < 0.51, `múltiplas posições: só 1 → êmbolo 1 empurra até o meio (${(x13 * 200).toFixed(1)} mm)`);

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
