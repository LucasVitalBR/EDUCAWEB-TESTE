/* Teste de fumaça da Fase 0 (Playwright, usando o Chrome instalado no PC).
 * Nas duas edições: inserir, ligar, junção T, girar, espelhar, desfazer, salvar e reabrir — sem erro no console.
 * Uso: cd tests && npm install && node fumaca.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const RAIZ = path.resolve(__dirname, '..');
const SAIDA = path.join(__dirname, 'saida');
fs.mkdirSync(SAIDA, { recursive: true });
const url = (rel) => pathToFileURL(path.join(RAIZ, rel)).href;

let falhas = 0;
function ok(cond, msg) {
  console.log((cond ? '  ok   ' : '  FALHA ') + msg);
  if (!cond) falhas++;
}

async function abrirPagina(browser, endereco) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') erros.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  // sem a janela nativa de "Salvar como": o app cai no download comum, que o teste captura
  await page.addInitScript(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; });
  await page.goto(endereco);
  // os testes calculam com curso de 200 mm (padrão do programa é 100 mm desde a v0.63)
  await page.evaluate(() => { if (typeof FW !== 'undefined' && FW.biblioteca) { const B = FW.biblioteca; for (const e of ['H', 'P']) for (const f of B.FAMILIAS) for (const d of B.lista(e, f)) (d.props || []).forEach(p => { if (p.chave === 'curso' && p.padrao === 100) p.padrao = 200; }); } });
  return { ctx, page, erros };
}

/** Posição na tela de uma conexão (componente pelo índice, porta pelo id). */
async function telaDaPorta(page, idx, porta) {
  return page.evaluate(([i, p]) => {
    const c = FW.doc.atual.componentes[i];
    const q = FW.geo.porta(c, p);
    const r = FW.editor.svg.getBoundingClientRect();
    return [r.left + FW.editor.vista.x + q.x * FW.editor.vista.zoom, r.top + FW.editor.vista.y + q.y * FW.editor.vista.zoom];
  }, [idx, porta]);
}

async function puxarFio(page, de, para) {
  await page.mouse.move(de[0], de[1]);
  await page.mouse.down();
  await page.mouse.move((de[0] + para[0]) / 2, (de[1] + para[1]) / 2, { steps: 4 });
  await page.mouse.move(para[0], para[1], { steps: 4 });
  await page.mouse.up();
}

async function testarEdicao(browser, ed) {
  const arquivo = ed === 'H' ? '../HidraulicaWEB/index.html' : '../PneumaticaWEB/index.html';
  console.log(`\n[${ed === 'H' ? 'Hidráulica' : 'Pneumática'}] ${arquivo}`);
  const { ctx, page, erros } = await abrirPagina(browser, url(arquivo));
  await page.waitForSelector('.fw-tile');
  ok(await page.locator('.fw-versao').first().textContent() === 'v' + (await page.evaluate(() => FW.HISTORICO[0][0])) + ' Beta', 'versão na barra superior');

  // 1) inserir: arrastar da biblioteca (válvula) e clicar (cilindro, alimentação)
  await page.locator('.fw-tile[data-item="valvula"]').dragTo(page.locator('.fw-area'), { targetPosition: { x: 520, y: 330 } });
  await page.locator('.fw-tile[data-item="cilindroDA"]').click();
  await page.keyboard.press('Escape');
  const fonte = ed === 'H' ? 'unidade' : 'fonte';
  await page.locator(`.fw-tile[data-item="${fonte}"]`).click();
  let n = await page.evaluate(() => FW.doc.atual.componentes.length);
  ok(n === 3, 'três componentes inseridos (arrastar e clicar)');

  // arruma as posições pelo próprio editor (mover com as setas usa FW.doc.mudar)
  await page.evaluate(() => {
    const [v, cil, ali] = FW.doc.atual.componentes;
    FW.doc.mudar((d) => {
      d.componentes[0].x = 130; d.componentes[0].y = 100;
      d.componentes[1].x = 105; d.componentes[1].y = 50;
      d.componentes[2].x = 130; d.componentes[2].y = 140;
    });
    FW.editor.limparSelecao();
  });

  // 2) ligar arrastando de porta a porta
  const vias = await page.evaluate(() => FW.biblioteca.prop(FW.doc.atual.componentes[0], 'vias'));
  ok(vias === (ed === 'H' ? '4' : '3'), `válvula padrão com ${vias} vias`);
  await puxarFio(page, await telaDaPorta(page, 0, 'A'), await telaDaPorta(page, 1, 'A'));
  await puxarFio(page, await telaDaPorta(page, 2, 'P'), await telaDaPorta(page, 0, 'P'));
  if (ed === 'H') {
    await puxarFio(page, await telaDaPorta(page, 0, 'B'), await telaDaPorta(page, 1, 'B'));
    await puxarFio(page, await telaDaPorta(page, 0, 'T'), await telaDaPorta(page, 2, 'T'));
  }
  let linhas = await page.evaluate(() => FW.doc.atual.linhas.length);
  ok(linhas === (ed === 'H' ? 4 : 2), `${linhas} linhas ligadas por arraste`);

  // 3) junção T: manômetro solto sobre a linha da alimentação
  await page.locator('.fw-tile[data-item="manometro"]').click();
  await page.evaluate(() => FW.doc.mudar((d) => { const m = d.componentes[d.componentes.length - 1]; m.x = 105; m.y = 135; }));
  const meio = await page.evaluate(() => {
    const l = FW.doc.atual.linhas.find((x) => x.a.p === 'P' && x.b.p === 'P');
    const pts = FW.geo.pontosLinha(l);
    // ponto no meio do trecho mais comprido
    let best = null, len = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (L > len) { len = L; best = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; }
    }
    const r = FW.editor.svg.getBoundingClientRect();
    return [r.left + FW.editor.vista.x + best[0] * FW.editor.vista.zoom, r.top + FW.editor.vista.y + best[1] * FW.editor.vista.zoom];
  });
  const iMan = await page.evaluate(() => FW.doc.atual.componentes.length - 1);
  await puxarFio(page, await telaDaPorta(page, iMan, 'P'), meio);
  const temJuncao = await page.evaluate(() => FW.doc.atual.componentes.some((c) => c.tipo === 'juncao'));
  ok(temJuncao, 'junção T criada ao soltar o fio sobre uma linha');
  if (!temJuncao) { await page.screenshot({ path: path.join(SAIDA, 'falha-juncao.png') }); console.log(await page.evaluate(() => [document.activeElement.className, !!document.querySelector('.fw-janela, .fw-modal'), FW.doc.atual.componentes.map(c=>c.tipo+'@'+c.x+','+c.y).join(' ')])); }
  linhas = await page.evaluate(() => FW.doc.atual.linhas.length);

  // 4) selecionar, girar, espelhar, desfazer e refazer
  const cil = await telaDaPorta(page, 1, 'A');
  await page.mouse.click(cil[0] + 60, cil[1] - 15);
  ok(await page.evaluate(() => FW.editor.sel.size === 1), 'clique seleciona o cilindro');
  await page.keyboard.press('r');
  ok(await page.evaluate(() => FW.doc.atual.componentes[1].rot === 90), 'R gira 90°');
  await page.keyboard.press('h');
  ok(await page.evaluate(() => FW.doc.atual.componentes[1].espH === true), 'H espelha');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  ok(await page.evaluate(() => FW.doc.atual.componentes[1].rot === 0 && !FW.doc.atual.componentes[1].espH), 'Ctrl+Z desfaz');
  await page.keyboard.press('Control+y');
  ok(await page.evaluate(() => FW.doc.atual.componentes[1].rot === 90), 'Ctrl+Y refaz');
  await page.keyboard.press('Control+z');

  // 5) janela flutuante (dois cliques): configuração por figuras, identificação e OK
  ok(await page.locator('.fw-rotporta').count() > 0, 'identificação das conexões visível na folha');
  const v = await telaDaPorta(page, 0, 'A');
  await page.mouse.dblclick(v[0] + 4, v[1] + 18);
  await page.waitForSelector('.fw-janela-comp');
  ok(true, 'dois cliques abrem a janela da válvula');
  const corpo = ed === 'P' ? '5/2' : '4/3tandem';
  await page.locator(`.fw-cfg-op[data-op="${corpo}"]`).click();
  await page.locator('.fw-cfg-grupo:has(legend:text-is("Acionamento à direita"))').locator('.fw-cfg-op[data-op="solenoide"]').click();
  await page.locator('.fw-jc-id input').fill('1V9');
  await page.screenshot({ path: path.join(SAIDA, `janela-${ed}.png`) });
  await page.locator('.fw-janela [data-ok]').click();
  const vc = await page.evaluate(() => { const c = FW.doc.atual.componentes[0]; return [c.des, c.props.vias, c.props.centro, c.props.dir]; });
  ok(vc[0] === '1V9', 'identificação editada na janela (1V9)');
  ok(ed === 'P' ? vc[1] === '5' : vc[2] === 'tandem', 'corpo da válvula escolhido pela figura (' + corpo + ')');
  ok(vc[3] === 'solenoide', 'acionamento à direita escolhido pela figura');
  // cilindro: dupla para simples ação e desfazer
  const ci = await telaDaPorta(page, 1, 'A');
  await page.mouse.dblclick(ci[0] + 60, ci[1] - 15);
  await page.waitForSelector('.fw-janela-comp');
  await page.locator('.fw-cfg-op[data-op="simples"]').first().click();
  await page.locator('.fw-janela [data-ok]').click();
  ok(await page.evaluate(() => FW.doc.atual.componentes[1].tipo === 'cilindroSA'), 'cilindro passa para simples ação na janela');
  await page.keyboard.press('Control+z');
  ok(await page.evaluate(() => FW.doc.atual.componentes[1].tipo === 'cilindroDA'), 'desfazer volta o cilindro');
  await page.mouse.click(300, 820);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: path.join(SAIDA, `editor-${ed}.png`) });

  // norma de simbologia em Ajuda
  ok(await page.evaluate(() => !!(FW.documentos && FW.documentos.simbologia && FW.documentos.simbologia.base64.length > 1000)), 'PDF da norma incluído');

  // 6) verificar (F6)
  await page.locator('.fw-area .fw-svg').focus();
  await page.keyboard.press('F6');
  await page.waitForSelector('.fw-modal');
  ok(true, 'F6 abre a verificação');
  await page.keyboard.press('Escape');

  // 7) salvar (download) e reabrir numa aba nova
  const antes = await page.evaluate(() => FW.doc.serializar());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const destino = path.join(SAIDA, dl.suggestedFilename());
  await dl.saveAs(destino);
  ok(dl.suggestedFilename().endsWith(ed === 'H' ? '.fwh' : '.fwp'), 'arquivo salvo como ' + dl.suggestedFilename());
  const salvo = JSON.parse(fs.readFileSync(destino, 'utf8'));
  ok(salvo.formato === 'fluidweb' && salvo.versaoFormato === 1 && salvo.edicao === ed, 'JSON com formato, versaoFormato e edição');

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.fw-tb-btn[data-cmd="abrir"]').click()]);
  await chooser.setFiles(destino);
  await page.waitForFunction(() => FW.abas.lista.length === 2);
  const depois = await page.evaluate(() => FW.doc.serializar());
  ok(JSON.stringify(JSON.parse(depois).componentes) === JSON.stringify(JSON.parse(antes).componentes) &&
     JSON.stringify(JSON.parse(depois).linhas) === JSON.stringify(JSON.parse(antes).linhas), 'reaberto em aba nova, igual ao salvo');
  ok(await page.locator('.fw-aba').count() === 2, 'duas abas de documento');
  await page.screenshot({ path: path.join(SAIDA, `reaberto-${ed}.png`) });

  // exportar SVG não pode falhar
  const [svg] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => FW.arquivos.exportarSvg())]);
  ok(svg.suggestedFilename().endsWith('.svg'), 'exporta SVG');

  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarSimulacao(browser) {
  console.log('\n[Simulação hidráulica] unidade + 4/3 alavanca + cilindro');
  const { ctx, page, erros } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  const ids = await page.evaluate(() => {
    const ins = (tipo, x, y, props) => { const c = FW.editor.inserir(tipo, 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c.id; };
    const v = ins('valvula', 130, 100, { vias: '4', posicoes: '3', centro: 'fechado', esq: 'alavanca', molaEsq: true, dir: 'nenhum', molaDir: true });
    const cil = ins('cilindroDA', 105, 50);
    const u = ins('unidade', 130, 150);
    const lig = (a, pa, b, pb) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b, p: pb }, tipo: 'trabalho' }));
    lig(u, 'P', v, 'P'); lig(v, 'T', u, 'T'); lig(v, 'A', cil, 'A'); lig(v, 'B', cil, 'B');
    FW.editor.limparSelecao(); FW.editor.zoomFolha();
    return { v, cil, u };
  });
  const antes = await page.evaluate(() => FW.doc.serializar());
  await page.locator('.fw-area .fw-svg').focus();
  await page.keyboard.press('F9');
  ok(await page.evaluate(() => FW.modo === 'simulacao' && document.documentElement.classList.contains('fw-simulando')), 'F9 inicia a simulação');
  // segura o mouse sobre a alavanca (lado esquerdo da válvula)
  const alav = await page.evaluate((id) => {
    const c = FW.doc.comp(id); const [x, y] = FW.geo.paraFolha(c, -12, 7.5);
    const r = FW.editor.svg.getBoundingClientRect();
    return [r.left + FW.editor.vista.x + x * FW.editor.vista.zoom, r.top + FW.editor.vista.y + y * FW.editor.vista.zoom];
  }, ids.v);
  await page.mouse.move(alav[0], alav[1]);
  await page.mouse.down();
  await page.waitForTimeout(1600);
  const meio = await page.evaluate((i) => ({ pos: FW.sim.estado[i.cil].pos, p: FW.sim.pressao(i.u, 'P'), cor: !!document.querySelector('.fw-linha[style]') }), ids);
  ok(meio.pos > 0.95, 'cilindro avança com a alavanca segurada (pos ' + meio.pos.toFixed(2) + ')');
  ok(meio.p > 59 && meio.p < 63, 'no fim do curso a pressão vai à máxima da unidade (' + meio.p.toFixed(1) + ' bar)');
  ok(meio.cor, 'linhas com pressão mudam de cor');
  await page.screenshot({ path: path.join(SAIDA, 'simulacao-H.png') });
  await page.mouse.up();
  await page.waitForTimeout(200);
  ok(await page.evaluate((id) => FW.sim.estado[id].pos === 1, ids.v), 'ao soltar, as molas voltam a válvula ao centro');
  await page.keyboard.press('F5');
  ok(await page.evaluate(() => FW.modo === 'edicao'), 'F5 para a simulação');
  ok(await page.evaluate(() => FW.doc.serializar()) === antes, 'o desenho não muda com a simulação');
  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

/** Monta um circuito numa folha limpa, simula e devolve as leituras pedidas.
 *  comps: {nome: [tipo, props]}; linhas: [[a, pa, b, pb]]; ler: {rotulo: ['p', nome, porta] | ['q', nome]};
 *  acao(nomes): código opcional (string) rodado depois de 'antes' segundos. */
async function circuito(page, { comps, linhas, ler, segundos = 3, antes = 0, acao = null }) {
  return page.evaluate(({ comps, linhas, ler, segundos, antes, acao }) => {
    FW.sim.parar();
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const id = {};
    let x = 40;
    for (const [nome, [tipo, props, rot]] of Object.entries(comps)) {
      // os circuitos de teste foram calculados com curso de 200 mm (o padrão passou a 100 mm na v0.62)
      const pr = Object.assign(/^cilindro/.test(tipo) && !(props && 'curso' in props) ? { curso: 200 } : {}, props || {});
      const c = FW.editor.inserir(tipo, 0, 0, pr);
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 100; k.rot = rot || 0; });
      id[nome] = c.id; x += 30;
    }
    FW.doc.mudar((d) => { for (const [a, pa, b, pb] of linhas) d.linhas.push({ id: FW.util.novoId('l'), a: { c: id[a], p: pa }, b: { c: id[b], p: pb }, tipo: 'trabalho' }); });
    FW.sim.iniciar();
    const leitura = () => {
      const r = {};
      for (const [k, [o, nome, porta]] of Object.entries(ler)) r[k] = o === 'p' ? FW.sim.pressao(id[nome], porta) : o === 'x' ? FW.sim.estado[id[nome]].pos : o === 'n' ? FW.sim.rotacao(id[nome]) : FW.sim.vazao(id[nome]);
      return r;
    };
    let r0 = null;
    if (acao) { FW.sim.avancar(antes); r0 = leitura(); new Function('id', 'FW', acao)(id, FW); }
    FW.sim.avancar(segundos);
    const r = leitura();
    FW.sim.parar();
    return { antes: r0, depois: r };
  }, { comps, linhas, ler, segundos, antes, acao });
}

const perto = (v, alvo, tol) => Math.abs(v - alvo) <= tol;
const f2 = (v) => v.toFixed(2);

async function testarComponentesH(browser) {
  console.log('\n[Simulação hidráulica] componentes da Fase 1');
  const { ctx, page, erros } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');

  // 1) estranguladora 100 % (R = 0,045 MPa·min²/l²) com 2,4 l/min: Δp = 0,045·2,4² = 0,259 MPa ≈ 2,6 bar
  let r = await circuito(page, {
    comps: { u: ['unidade'], m: ['medidorVazao'], e: ['estrangul'] },
    linhas: [['u', 'P', 'm', 'A'], ['m', 'B', 'e', 'A'], ['e', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'], q: ['q', 'm'] },
  });
  ok(perto(r.depois.q, 2.4, 0.02), `medidor de vazão: toda a vazão da unidade passa (${f2(r.depois.q)} l/min)`);
  ok(perto(r.depois.p, 2.6, 0.15), `Δp na estranguladora pela resistência quadrática (${f2(r.depois.p)} bar, esperado 2,6)`);

  // 2) reguladora de vazão 1 l/min: o resto volta pela limitadora da unidade (60 bar)
  r = await circuito(page, {
    comps: { u: ['unidade'], g: ['reguladora', { vazao: 1 }], m: ['medidorVazao'] },
    linhas: [['u', 'P', 'g', 'A'], ['g', 'B', 'm', 'A'], ['m', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'], q: ['q', 'm'] },
  });
  ok(perto(r.depois.q, 1, 0.02), `reguladora segura a vazão ajustada (${f2(r.depois.q)} l/min)`);
  ok(r.depois.p > 59, `com a reguladora limitando, a unidade vai à pressão máxima (${f2(r.depois.p)} bar)`);

  // 3) redutora 20 bar com a saída fechada (só manômetro)
  r = await circuito(page, {
    comps: { u: ['unidade'], v: ['redutora', { pressao: 20 }], g: ['manometro'] },
    linhas: [['u', 'P', 'v', 'P'], ['v', 'A', 'g', 'P']],
    ler: { pe: ['p', 'u', 'P'], ps: ['p', 'v', 'A'] },
  });
  ok(perto(r.depois.ps, 20, 0.5), `redutora segura a saída em 20 bar (${f2(r.depois.ps)} bar)`);
  ok(r.depois.pe > 59, `entrada da redutora na pressão da unidade (${f2(r.depois.pe)} bar)`);

  // 4) redutora com consumo: 20 bar ajustados, estranguladora para o tanque (deixa passar ~1,8 l/min a 15 bar)
  r = await circuito(page, {
    comps: { u: ['unidade'], v: ['redutora', { pressao: 20 }], e: ['estrangul', { abertura: 30 }], m: ['medidorVazao'] },
    linhas: [['u', 'P', 'v', 'P'], ['v', 'A', 'm', 'A'], ['m', 'B', 'e', 'A'], ['e', 'B', 'u', 'T']],
    ler: { ps: ['p', 'v', 'A'], q: ['q', 'm'] },
  });
  ok(r.depois.ps < 20.5 && r.depois.ps > 17, `redutora com consumo fica perto do ajuste (${f2(r.depois.ps)} bar, ${f2(r.depois.q)} l/min)`);

  // 5) retenção com mola de 5 bar antes da estranguladora: p = 5 + 0,6 (retenção, R 0,01) + 2,6 (estranguladora)
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['retencao', { mola: 'com', pressaoAbertura: 5 }], e: ['estrangul'] },
    linhas: [['u', 'P', 'c', 'A'], ['c', 'B', 'e', 'A'], ['e', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  ok(perto(r.depois.p, 8.15, 0.2), `retenção com mola soma a pressão de abertura (${f2(r.depois.p)} bar, esperado ≈ 8,15)`);

  // 6) retenção no sentido contrário bloqueia; pilotada com X na pressão destrava
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['retPilotada'] },
    linhas: [['u', 'P', 'c', 'B'], ['c', 'A', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  ok(r.depois.p > 59, `retenção pilotada sem pilotagem bloqueia B→A (${f2(r.depois.p)} bar)`);
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['retPilotada'], j: ['juncao'] },
    linhas: [['u', 'P', 'j', 'J'], ['j', 'J', 'c', 'B'], ['j', 'J', 'c', 'X'], ['c', 'A', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  ok(r.depois.p < 2, `com pressão em X a retenção destrava e a pressão cai (${f2(r.depois.p)} bar)`);

  // 7) registro: aberto não segura pressão; um clique fecha
  r = await circuito(page, {
    comps: { u: ['unidade'], k: ['registro'] },
    linhas: [['u', 'P', 'k', 'A'], ['k', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
    antes: 2, acao: "FW.sim.pressionar(id.k, 0, false); FW.sim.soltar();",
  });
  ok(r.antes.p < 1, `registro aberto (${f2(r.antes.p)} bar)`);
  ok(r.depois.p > 59, `clique fecha o registro e a pressão sobe (${f2(r.depois.p)} bar)`);

  // 8) limitadora 30 bar com a vazão toda: abre aos poucos (≈ 4,9 bar acima do ajuste com 2,3 l/min); passam 2,4 − 0,04·3,5 MPa (vazamento da unidade) ≈ 2,26 l/min
  r = await circuito(page, {
    comps: { u: ['unidade'], a: ['alivio', { pressao: 30 }], m: ['medidorVazao'] },
    linhas: [['u', 'P', 'a', 'P'], ['a', 'T', 'm', 'A'], ['m', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'], q: ['q', 'm'] },
  });
  ok(r.depois.p > 33.5 && r.depois.p < 36.5 && perto(r.depois.q, 2.26, 0.04), `limitadora abre a partir de 30 bar passando a vazão toda (${f2(r.depois.p)} bar, ${f2(r.depois.q)} l/min)`);

  // 9) sequência (pilotagem externa): X ligado num trecho sem pressão → fica fechada; X na pressão → abre
  r = await circuito(page, {
    comps: { u: ['unidade'], a: ['alivio', { piloto: 'externo', pressao: 30 }], m: ['medidorVazao'], g: ['manometro'] },
    linhas: [['u', 'P', 'a', 'P'], ['a', 'T', 'm', 'A'], ['m', 'B', 'u', 'T'], ['a', 'X', 'g', 'P']],
    ler: { p: ['p', 'u', 'P'], q: ['q', 'm'] },
  });
  ok(r.depois.p > 59 && Math.abs(r.depois.q) < 0.05, `sequência sem pressão em X fica fechada (${f2(r.depois.p)} bar, ${f2(r.depois.q)} l/min)`);
  r = await circuito(page, {
    comps: { u: ['unidade'], a: ['alivio', { piloto: 'externo', pressao: 30 }], m: ['medidorVazao'], j: ['juncao'] },
    linhas: [['u', 'P', 'j', 'J'], ['j', 'J', 'a', 'P'], ['j', 'J', 'a', 'X'], ['a', 'T', 'm', 'A'], ['m', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'], q: ['q', 'm'] },
  });
  ok(r.depois.p > 33.5 && r.depois.p < 36.5 && perto(r.depois.q, 2.26, 0.04), `sequência abre com X acima do ajuste (${f2(r.depois.p)} bar, ${f2(r.depois.q)} l/min)`);

  // 10) cilindro de pé (haste para cima), Ø16: 50 kg pedem 490 N / 2,01 cm² = 24,4 bar; 200 kg pedem 97,6 bar (> 60)
  const rotCima = await page.evaluate(() => [0, 90, 180, 270].find((rot) => {
    const c = { x: 0, y: 0, rot, espH: false, espV: false };
    return FW.geo.paraFolha(c, 10, 5)[1] < FW.geo.paraFolha(c, 0, 5)[1] - 5;
  }));
  const pe = (massa) => ({
    comps: { u: ['unidade'], c: ['cilindroDA', { massa }, rotCima] },
    linhas: [['u', 'P', 'c', 'A'], ['c', 'B', 'u', 'T']],
    ler: { pa: ['p', 'c', 'A'], x: ['x', 'c'] },
    antes: 0.5, acao: ' ', segundos: 3,
  });
  r = await circuito(page, pe(50));
  ok(r.antes.pa > 23.5 && r.antes.pa < 27.5 && r.antes.x > 0.05 && r.depois.x > 0.99, `50 kg de pé: sobe com ≈ 24 bar (${f2(r.antes.pa)} bar no meio do curso, curso final ${f2(r.depois.x)})`);
  r = await circuito(page, pe(200));
  ok(r.depois.x < 0.01 && r.depois.pa > 59, `200 kg de pé: 60 bar não levantam (${f2(r.depois.pa)} bar, curso ${f2(r.depois.x)})`);

  // 11) motor 8,2 cm³: 2,4 l/min → ≈ 292 rpm; torque de 5 N·m pede 5·2π/8,2 cm³ = 38,3 bar a mais; 10 N·m (76,6 bar) é mais que a unidade dá: a carga gira o motor ao contrário
  const motor = (torque) => circuito(page, {
    comps: { u: ['unidade'], o: ['motor', { torque }] },
    linhas: [['u', 'P', 'o', 'A'], ['o', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'], n: ['n', 'o'] },
  });
  r = await motor(0);
  ok(perto(r.depois.n, 291, 3) && r.depois.p < 5, `motor livre: ${r.depois.n.toFixed(0)} rpm com ${f2(r.depois.p)} bar (esperado ≈ 291 rpm, ≈ 3 bar do atrito)`);
  r = await motor(5);
  ok(r.depois.p > 40 && r.depois.p < 43.5 && r.depois.n > 260, `motor com 5 N·m: ${f2(r.depois.p)} bar, ${r.depois.n.toFixed(0)} rpm (esperado ≈ 41 bar)`);
  r = await motor(10);
  ok(r.depois.n < -100 && r.depois.p > 59, `torque de 10 N·m vence os 60 bar: a carga arrasta o motor para trás (${r.depois.n.toFixed(0)} rpm, ${f2(r.depois.p)} bar)`);

  // 12) atrito: 100 kg deitado, μe 0,5 e μd 0,3 → prende até 490 N (24,4 bar em Ø16) e anda com 294 N (14,6 bar)
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['cilindroDA', { massa: 100, atritoEstatico: 0.5, atritoDinamico: 0.3 }] },
    linhas: [['u', 'P', 'c', 'A'], ['c', 'B', 'u', 'T']],
    ler: { pa: ['p', 'c', 'A'], x: ['x', 'c'] },
    antes: 0.5, acao: ' ', segundos: 2,
  });
  ok(r.antes.pa > 14 && r.antes.pa < 19 && r.antes.x > 0.1 && r.depois.x > 0.99, `atrito dinâmico: anda com ${f2(r.antes.pa)} bar (esperado ≈ 15), curso final ${f2(r.depois.x)}`);
  r = await circuito(page, {
    comps: { u: ['unidade', { pressaoMax: 20 }], c: ['cilindroDA', { massa: 100, atritoEstatico: 0.5, atritoDinamico: 0.3 }] },
    linhas: [['u', 'P', 'c', 'A'], ['c', 'B', 'u', 'T']],
    ler: { pa: ['p', 'c', 'A'], x: ['x', 'c'] },
  });
  ok(r.depois.x < 0.001, `atrito estático: 20 bar não vencem os 24,4 bar do arranque (curso ${r.depois.x.toFixed(3)})`);

  // 13) OU e E na hidráulica: uma entrada na unidade (60 bar), a outra no tanque
  const logica = (tipo) => circuito(page, {
    comps: { u: ['unidade'], v: [tipo], g: ['manometro'], t: ['tanque'] },
    linhas: [['u', 'P', 'v', 'X'], ['v', 'Y', 't', 'T'], ['v', 'A', 'g', 'P']],
    ler: { a: ['p', 'v', 'A'] },
  });
  r = await logica('alternadora');
  ok(r.depois.a > 59, `alternadora (OU): a saída recebe a entrada com pressão (${f2(r.depois.a)} bar)`);
  r = await logica('duplaPressao');
  ok(r.depois.a < 1, `simultaneidade (E): com uma entrada só, a saída fica sem pressão (${f2(r.depois.a)} bar)`);

  // 14) retenção bloqueável: sem X passa A → B; com X na pressão, fecha
  const bloq = (comX) => circuito(page, {
    comps: { u: ['unidade'], k: ['retBloqueavel'], j: ['juncao'] },
    linhas: comX ? [['u', 'P', 'j', 'J'], ['j', 'J', 'k', 'A'], ['j', 'J', 'k', 'X'], ['k', 'B', 'u', 'T']] : [['u', 'P', 'k', 'A'], ['k', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  r = await bloq(false);
  ok(r.depois.p < 2, `retenção bloqueável sem pilotagem deixa passar (${f2(r.depois.p)} bar)`);
  r = await bloq(true);
  ok(r.depois.p > 59, `retenção bloqueável com pressão em X fecha (${f2(r.depois.p)} bar)`);

  // 15) contrabalanço 30 bar: de A para B segura até 30 bar; de B para A passa livre
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['contrabalanco', { pressao: 30 }] },
    linhas: [['u', 'P', 'c', 'A'], ['c', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  ok(r.depois.p > 30 && r.depois.p < 32.5, `contrabalanço segura 30 bar de A para B (${f2(r.depois.p)} bar)`);
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['contrabalanco', { pressao: 30 }] },
    linhas: [['u', 'P', 'c', 'B'], ['c', 'A', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  ok(r.depois.p < 2, `contrabalanço passa livre de B para A pela retenção (${f2(r.depois.p)} bar)`);

  // 16) orifício R = 0,01 com 2,4 l/min: Δp = 0,01·2,4² = 0,058 MPa ≈ 0,58 bar; indicador de pressão acende acima de 30 bar
  r = await circuito(page, {
    comps: { u: ['unidade'], o: ['orificio'] },
    linhas: [['u', 'P', 'o', 'A'], ['o', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  ok(perto(r.depois.p, 0.58, 0.1), `orifício: Δp pela resistência quadrática (${f2(r.depois.p)} bar, esperado 0,58)`);
  const ind = await page.evaluate(() => {
    FW.sim.parar(); FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const u = FW.editor.inserir('unidade', 0, 0), i = FW.editor.inserir('indicadorPressao', 0, 0);
    FW.doc.mudar((d) => d.linhas.push({ id: 'l1', a: { c: u.id, p: 'P' }, b: { c: i.id, p: 'P' }, tipo: 'trabalho' }));
    FW.sim.iniciar(); const antes = !!FW.sim.estado[i.id].aceso; FW.sim.avancar(2); const depois = !!FW.sim.estado[i.id].aceso;
    FW.sim.parar(); return [antes, depois];
  });
  ok(!ind[0] && ind[1], 'indicador de pressão acende quando a pressão passa da comutação');

  // 17) acumulador 0,32 l com pré-carga 10 bar: enche e segura a pressão depois de fechar o registro
  r = await circuito(page, {
    comps: { u: ['unidade'], k: ['registro'], a: ['acumulador', { volume: 0.32, preCarga: 10 }] },
    linhas: [['u', 'P', 'k', 'A'], ['k', 'B', 'a', 'P']],
    ler: { pa: ['p', 'a', 'P'] },
    antes: 4, acao: 'FW.sim.pressionar(id.k, 0, false); FW.sim.soltar();', segundos: 2,
  });
  ok(r.antes.pa > 55 && r.depois.pa > 55, `acumulador carrega até a pressão da unidade e mantém (${f2(r.antes.pa)} → ${f2(r.depois.pa)} bar)`);

  // 18) bomba de 1,6 cm³ a 1320 rpm: 2,11 l/min; tacômetro (motor 8,2 cm³) mede a mesma vazão
  r = await circuito(page, {
    comps: { b: ['bomba'], m: ['medidorVazao'], t: ['medidorVazao', { forma: 'motor' }], k: ['tanque'], k2: ['tanque'] },
    linhas: [['k', 'T', 'b', 'T'], ['b', 'P', 'm', 'A'], ['m', 'B', 't', 'A'], ['t', 'B', 'k2', 'T']],
    ler: { q: ['q', 'm'], qt: ['q', 't'], n: ['n', 't'] },
  });
  ok(perto(r.depois.q, 2.11, 0.03) && perto(r.depois.qt, 2.11, 0.05), `bomba 1320 rpm × 1,6 cm³ = ${f2(r.depois.q)} l/min; tacômetro mede ${f2(r.depois.qt)} l/min`);

  // 19) engate desconectado bloqueia; conectado deixa passar
  const engate = (estado) => circuito(page, { comps: { u: ['unidade'], e: ['engate', { estado }] }, linhas: [['u', 'P', 'e', 'A'], ['e', 'B', 'u', 'T']], ler: { p: ['p', 'u', 'P'] } });
  r = await engate('desconectado');
  const r2 = await engate('conectado');
  ok(r.depois.p > 59 && r2.depois.p < 1, `engate: desconectado bloqueia (${f2(r.depois.p)} bar), conectado passa (${f2(r2.depois.p)} bar)`);

  // 20) redutora de 3 vias 20 bar: segura A em 20 bar; empurrando A de fora (outra unidade a 40 bar por uma estranguladora), alivia para T
  r = await circuito(page, {
    comps: { u: ['unidade'], v: ['redutora3', { pressao: 20 }], g: ['manometro'] },
    linhas: [['u', 'P', 'v', 'P'], ['v', 'T', 'u', 'T'], ['v', 'A', 'g', 'P']],
    ler: { a: ['p', 'v', 'A'] },
  });
  ok(perto(r.depois.a, 20, 0.7), `redutora de 3 vias segura A em ${f2(r.depois.a)} bar`);
  r = await circuito(page, {
    comps: { u: ['unidade'], v: ['redutora3', { pressao: 20 }], u2: ['unidade', { pressaoMax: 40 }], e: ['estrangul', { abertura: 50 }] },
    linhas: [['u', 'P', 'v', 'P'], ['v', 'T', 'u', 'T'], ['u2', 'P', 'e', 'A'], ['e', 'B', 'v', 'A'], ['u2', 'T', 'u', 'T']],
    ler: { a: ['p', 'v', 'A'] },
  });
  ok(r.depois.a > 19 && r.depois.a < 22.5, `redutora de 3 vias alivia para T quando empurram A (${f2(r.depois.a)} bar)`);

  // 21) reguladora de 3 vias 1 l/min: B recebe 1 l/min; a unidade NÃO vai à pressão máxima (a sobra sai por T a ≈ 5 bar)
  r = await circuito(page, {
    comps: { u: ['unidade'], g: ['reguladora3', { vazao: 1 }], m: ['medidorVazao'] },
    linhas: [['u', 'P', 'g', 'A'], ['g', 'B', 'm', 'A'], ['m', 'B', 'u', 'T'], ['g', 'T', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'], q: ['q', 'm'] },
  });
  ok(perto(r.depois.q, 1, 0.05) && r.depois.p < 10, `reguladora de 3 vias: ${f2(r.depois.q)} l/min em B e a bomba a só ${f2(r.depois.p)} bar`);

  // 22) divisor de vazão com cargas diferentes: um lado direto ao tanque, o outro por uma estranguladora
  r = await circuito(page, {
    comps: { u: ['unidade'], d: ['divisor'], ma: ['medidorVazao'], mb: ['medidorVazao'], e: ['estrangul', { abertura: 40 }] },
    linhas: [['u', 'P', 'd', 'P'], ['d', 'A', 'ma', 'A'], ['ma', 'B', 'u', 'T'], ['d', 'B', 'mb', 'A'], ['mb', 'B', 'e', 'A'], ['e', 'B', 'u', 'T']],
    ler: { qa: ['q', 'ma'], qb: ['q', 'mb'] },
  });
  ok(perto(r.depois.qa, r.depois.qb, 0.15) && r.depois.qa > 0.9, `divisor de vazão: ${f2(r.depois.qa)} e ${f2(r.depois.qb)} l/min com cargas diferentes`);

  // 23) compensadora que fecha como reguladora de pressão: X na saída B, Y no tanque → B fica no ajuste (10 bar)
  r = await circuito(page, {
    comps: { u: ['unidade'], c: ['compensadora', { forma: 'fecha', pressao: 10 }], j2: ['juncao'], e: ['estrangul', { abertura: 30 }] },
    linhas: [['u', 'P', 'c', 'A'], ['c', 'B', 'j2', 'J'], ['j2', 'J', 'c', 'X'], ['c', 'Y', 'u', 'T'], ['j2', 'J', 'e', 'A'], ['e', 'B', 'u', 'T']],
    ler: { b: ['p', 'c', 'B'] },
  });
  ok(r.depois.b > 9.5 && r.depois.b < 11.5, `compensadora que fecha segura a saída perto do ajuste (${f2(r.depois.b)} bar, ajuste 10)`);

  // 24) cartucho que abre: sem pressão em X abre com a pressão de A; com X ligado a A, fica fechado (área X maior)
  const cart = (xEmA) => circuito(page, {
    comps: { u: ['unidade'], c: ['cartucho'], j: ['juncao'] },
    linhas: xEmA ? [['u', 'P', 'j', 'J'], ['j', 'J', 'c', 'A'], ['j', 'J', 'c', 'X'], ['c', 'B', 'u', 'T']] : [['u', 'P', 'c', 'A'], ['c', 'B', 'u', 'T']],
    ler: { p: ['p', 'u', 'P'] },
  });
  r = await cart(false);
  const rc = await cart(true);
  ok(r.depois.p < 3 && rc.depois.p > 59, `cartucho: abre sozinho (${f2(r.depois.p)} bar) e fica fechado com X ligado a A (${f2(rc.depois.p)} bar)`);

  // 25) oscilador 180°, 100 cm³: com 2,4 l/min leva ≈ 1,25 s para girar 180°
  r = await circuito(page, {
    comps: { u: ['unidade'], o: ['oscilador'] },
    linhas: [['u', 'P', 'o', 'A'], ['o', 'B', 'u', 'T']],
    ler: { x: ['x', 'o'] },
    antes: 0.6, acao: ' ', segundos: 1.5,
  });
  ok(r.antes.x > 0.35 && r.antes.x < 0.6 && r.depois.x > 0.99, `oscilador gira com a vazão (${f2(r.antes.x)} em 0,6 s; fim ${f2(r.depois.x)})`);

  // 26) amortecimento: o cilindro chega mais devagar ao fim do curso
  const tempo = (amortecimento) => page.evaluate((am) => {
    FW.sim.parar(); FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const u = FW.editor.inserir('unidade', 0, 0), c = FW.editor.inserir('cilindroDA', 0, 0, { amortecimento: am });
    FW.doc.mudar((d) => { d.linhas.push({ id: 'l1', a: { c: u.id, p: 'P' }, b: { c: c.id, p: 'A' }, tipo: 'trabalho' }); d.linhas.push({ id: 'l2', a: { c: c.id, p: 'B' }, b: { c: u.id, p: 'T' }, tipo: 'trabalho' }); });
    FW.sim.iniciar(); let t = 0; while (FW.sim.estado[c.id].pos < 0.999 && t < 10) { FW.sim.avancar(0.02); t += 0.02; }
    FW.sim.parar(); return t;
  }, amortecimento);
  const t0 = await tempo('nenhum'), t1 = await tempo('fixo');
  ok(t1 > t0 + 0.05, `amortecimento de fim de curso deixa o fim mais lento (${t0.toFixed(2)} s → ${t1.toFixed(2)} s)`);

  // leitura na folha durante a simulação
  await page.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const u = FW.editor.inserir('unidade', 0, 0); const m = FW.editor.inserir('medidorVazao', 0, 0);
    FW.doc.mudar((d) => {
      d.componentes[0].x = 80; d.componentes[0].y = 120; d.componentes[1].x = 120; d.componentes[1].y = 80;
      d.linhas.push({ id: FW.util.novoId('l'), a: { c: u.id, p: 'P' }, b: { c: m.id, p: 'A' }, tipo: 'trabalho' });
      d.linhas.push({ id: FW.util.novoId('l'), a: { c: m.id, p: 'B' }, b: { c: u.id, p: 'T' }, tipo: 'trabalho' });
    });
    FW.editor.zoomFolha(); FW.sim.iniciar(); FW.sim.avancar(1);
  });
  await page.waitForTimeout(150);
  const txt = await page.locator('.fw-leitura').allTextContents();
  ok(txt.some((t) => t.includes('l/min')), 'medidor mostra a vazão na folha (' + txt.join(', ') + ')');
  await page.evaluate(() => FW.sim.parar());

  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

/** Todos os itens da biblioteca das duas edições: desenham sem erro, têm nome no idioma e conexões na grade. */
async function testarBiblioteca(browser) {
  console.log('\n[Biblioteca] todos os componentes e prontos');
  for (const arq of ['../HidraulicaWEB/index.html', '../PneumaticaWEB/index.html']) {
    const { ctx, page, erros } = await abrirPagina(browser, url(arq));
    await page.waitForSelector('.fw-tile');
    const r = await page.evaluate(() => {
      const ruins = [];
      const itens = FW.biblioteca.itens(FW.edicao);
      for (const it of itens) {
        const c = { id: 'x', tipo: it.tipo, x: 0, y: 0, rot: 0, props: Object.assign(FW.biblioteca.propsPadrao(it.tipo), it.props || {}) };
        const d = FW.biblioteca.def(it.tipo);
        try {
          const svg = d.desenhar(c);
          const nome = it.nome();
          if (!svg || svg.length < 20) ruins.push(it.chave + ': sem desenho');
          if (!nome || /^(comp|pronto)\./.test(nome)) ruins.push(it.chave + ': sem nome no idioma');
          for (const p of d.portas(c)) {
            const fora = (v) => Math.abs(v / 2.5 - Math.round(v / 2.5)) > 1e-6;
            if (fora(p.x) || fora(p.y)) ruins.push(`${it.chave}: conexão ${p.id} fora da grade (${p.x}, ${p.y})`);
          }
        } catch (e) { ruins.push(it.chave + ': ' + e.message); }
      }
      return { n: itens.length, ruins };
    });
    ok(r.ruins.length === 0, `${arq}: ${r.n} itens desenham, têm nome e conexões na grade` + (r.ruins.length ? ' — ' + r.ruins.join(' | ') : ''));
    ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
    await ctx.close();
  }
  // válvula 4/2 "invertida": em repouso P→A; acionada, P→B
  const { ctx, page } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  const r = await circuito(page, {
    comps: { u: ['unidade'], v: ['valvula', { vias: '4', posicoes: '2', esq: 'alavanca', molaEsq: false, dir: 'nenhum', molaDir: true, invertida: true }], ga: ['manometro'], gb: ['manometro'] },
    linhas: [['u', 'P', 'v', 'P'], ['v', 'T', 'u', 'T'], ['v', 'A', 'ga', 'P'], ['v', 'B', 'gb', 'P']],
    ler: { a: ['p', 'v', 'A'], b: ['p', 'v', 'B'] },
    antes: 1, acao: "FW.sim.pressionar(id.v, -100, true);", segundos: 1,
  });
  ok(r.antes.a > 59 && r.antes.b < 1 && r.depois.b > 59 && r.depois.a < 1, `4/2 com laterais trocadas: repouso P→A (${f2(r.antes.a)} bar), acionada P→B (${f2(r.depois.b)} bar)`);
  await ctx.close();
}

/** Arrastar um trecho de uma linha já ligada (pedido do Lucas): o trecho anda, as pontas ficam nas conexões. */
async function testarArrasteLinha(browser) {
  console.log('\n[Edição] arrastar trecho de linha ligada');
  const { ctx, page, erros } = await abrirPagina(browser, url('../PneumaticaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  const info = await page.evaluate(() => {
    const f = FW.editor.inserir('fonte', 0, 0), v = FW.editor.inserir('valvula', 0, 0, { vias: '3', esq: 'gatilho', molaEsq: false, molaDir: true });
    FW.doc.mudar((d) => {
      const cf = d.componentes.find((c) => c.id === f.id), cv = d.componentes.find((c) => c.id === v.id);
      cf.x = 110; cf.y = 140; cv.x = 130; cv.y = 90;
      d.linhas.push({ id: 'l-teste', a: { c: f.id, p: 'P' }, b: { c: v.id, p: 'P' }, tipo: 'trabalho' });
    });
    FW.editor.limparSelecao(); FW.editor.zoomFolha();
    const pts = FW.geo.pontosLinha(FW.doc.atual.linhas[0]);
    // trecho do meio (nem o primeiro nem o último)
    const i = Math.floor((pts.length - 1) / 2);
    const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
    const vertical = pts[i][0] === pts[i + 1][0];
    const r = FW.editor.svg.getBoundingClientRect(), z = FW.editor.vista.zoom;
    return { pts, i, vertical, tela: [r.left + FW.editor.vista.x + m[0] * z, r.top + FW.editor.vista.y + m[1] * z], z, ids: [f.id, v.id] };
  });
  const [sx, sy] = info.tela;
  const passo = 10 * info.z; // 10 mm na tela
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(info.vertical ? sx - passo / 2 : sx, info.vertical ? sy : sy - passo / 2, { steps: 3 });
  await page.mouse.move(info.vertical ? sx - passo : sx, info.vertical ? sy : sy - passo, { steps: 3 });
  await page.mouse.up();
  const depois = await page.evaluate((ids) => {
    const l = FW.doc.atual.linhas[0];
    const pts = FW.geo.pontosLinha(l);
    const pf = FW.geo.porta(FW.doc.comp(ids[0]), 'P'), pv = FW.geo.porta(FW.doc.comp(ids[1]), 'P');
    const orto = pts.every((p, k) => k === 0 || p[0] === pts[k - 1][0] || p[1] === pts[k - 1][1]);
    return { pts, temPontos: !!(l.pontos && l.pontos.length), pontas: pts[0][0] === pf.x && pts[0][1] === pf.y && pts[pts.length - 1][0] === pv.x && pts[pts.length - 1][1] === pv.y, orto };
  }, info.ids);
  const andou = JSON.stringify(depois.pts) !== JSON.stringify(info.pts);
  ok(depois.temPontos && andou, 'arrastar o trecho do meio muda o traçado da linha');
  ok(depois.pontas && depois.orto, 'as pontas continuam nas conexões e a linha segue em ângulo reto');
  // mover o componente depois: a linha continua presa e ortogonal
  const movido = await page.evaluate((ids) => {
    FW.doc.mudar((d) => { const c = d.componentes.find((q) => q.id === ids[1]); c.x += 15; c.y -= 10; });
    const pts = FW.geo.pontosLinha(FW.doc.atual.linhas[0]);
    const pv = FW.geo.porta(FW.doc.comp(ids[1]), 'P');
    return pts[pts.length - 1][0] === pv.x && pts[pts.length - 1][1] === pv.y && pts.every((p, k) => k === 0 || p[0] === pts[k - 1][0] || p[1] === pts[k - 1][1]);
  }, info.ids);
  ok(movido, 'depois de mover a válvula, a linha arrastada continua presa e em ângulo reto');
  await page.locator('.fw-area .fw-svg').focus();
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  ok(await page.evaluate(() => !(FW.doc.atual.linhas[0].pontos && FW.doc.atual.linhas[0].pontos.length)), 'Ctrl+Z desfaz o arraste do trecho');
  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

/** Parte elétrica (Fase 2): comando direto do solenoide e selo com relé. */
async function testarEletrica(browser) {
  console.log('\n[Eletro-hidráulica] comando direto e selo com relé');
  const { ctx, page, erros } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  const r = await page.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    let x = 40;
    const ins = (tipo, props, des) => {
      const c = FW.editor.inserir(tipo, 0, 0, props);
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 100; if (des !== undefined) k.des = des; });
      x += 20;
      return c.id;
    };
    const lig = (a, pa, b, pb, tipo) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b, p: pb }, tipo: tipo || 'eletrica' }));
    // hidráulica: unidade, 4/2 com solenoide Y1 à esquerda e mola, cilindro
    const u = ins('unidade'), v = ins('valvula', { vias: '4', posicoes: '2', esq: 'solenoide', molaEsq: false, dir: 'nenhum', molaDir: true, marcaEsq: 'Y1' }), cil = ins('cilindroDA');
    lig(u, 'P', v, 'P', 'trabalho'); lig(v, 'T', u, 'T', 'trabalho'); lig(v, 'A', cil, 'A', 'trabalho'); lig(v, 'B', cil, 'B', 'trabalho');
    // elétrica: +24 → S1 (NA) → K1 ; K1 (NA) em paralelo com S1 ; S2 (NF) em série → selo ; K1 (NA) → Y1 → 0 V
    const p24 = ins('fonte24'), p0 = ins('fonte0');
    const s2 = ins('contato', { funcao: 'NF', acionamento: 'botao' }, 'S2');
    const s1 = ins('contato', { funcao: 'NA', acionamento: 'botao' }, 'S1');
    const k1s = ins('contato', { funcao: 'NA', acionamento: 'rele' }, 'K1');
    const k1 = ins('bobina', { funcao: 'rele' }, 'K1');
    const k1y = ins('contato', { funcao: 'NA', acionamento: 'rele' }, 'K1');
    const y1 = ins('bobina', { funcao: 'solenoide' }, 'Y1');
    const j1 = ins('juncao'), j2 = ins('juncao'), j0 = ins('juncao'), j24 = ins('juncao');
    lig(p24, 'A', j24, 'J'); lig(j24, 'J', s2, 'A'); lig(s2, 'B', j1, 'J'); lig(j1, 'J', s1, 'A'); lig(j1, 'J', k1s, 'A');
    lig(s1, 'B', j2, 'J'); lig(k1s, 'B', j2, 'J'); lig(j2, 'J', k1, 'A1'); lig(k1, 'A2', j0, 'J'); lig(j0, 'J', p0, 'A');
    lig(j24, 'J', k1y, 'A'); lig(k1y, 'B', y1, 'A1'); lig(y1, 'A2', j0, 'J');
    FW.sim.iniciar(); FW.sim.avancar(1);
    const pos = () => FW.sim.estado[cil].pos;
    const r = { repouso: pos(), k1Repouso: !!FW.sim.estado[k1].ligado };
    FW.sim.pressionar(s1, 0, false); FW.sim.avancar(0.2); FW.sim.soltar(); // pulso em S1
    FW.sim.avancar(2);
    r.k1Selado = !!FW.sim.estado[k1].ligado; r.avancou = pos(); r.contatoK1 = !!FW.sim.estado[k1s].acionado;
    FW.sim.pressionar(s2, 0, false); FW.sim.avancar(0.2); FW.sim.soltar(); // pulso em S2 (NF) desliga
    FW.sim.avancar(2);
    r.k1Desligado = !FW.sim.estado[k1].ligado; r.recuou = pos();
    FW.sim.parar();
    return r;
  });
  ok(!r.k1Repouso && r.repouso < 0.01, 'em repouso: K1 desligado e cilindro recuado');
  ok(r.k1Selado && r.contatoK1, 'pulso em S1 liga K1 e o contato K1 em paralelo mantém o selo');
  ok(r.avancou > 0.99, `K1 → Y1 → a válvula comuta e o cilindro avança (${f2(r.avancou)})`);
  ok(r.k1Desligado && r.recuou < 0.01, `pulso em S2 (NF) desfaz o selo: K1 desliga e o cilindro recua (${f2(r.recuou)})`);
  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

/** Marcas de acionamento do cilindro: fins de curso elétricos e rolete escamoteável só na ida / só na volta. */
async function testarMarcas(browser) {
  console.log('\n[Eletro-hidráulica] marcas do cilindro, fins de curso e rolete escamoteável');
  const { ctx, page, erros } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  const r = await page.evaluate(() => {
    const novo = () => { FW.sim.parar(); FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; }); };
    let x = 40;
    const ins = (tipo, props, des) => {
      const c = FW.editor.inserir(tipo, 0, 0, props);
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 100; if (des !== undefined) k.des = des; });
      x += 20;
      return c.id;
    };
    const lig = (a, pa, b, pb, tipo) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b, p: pb }, tipo: tipo || 'eletrica' }));
    const res = {};
    // 1) vai e vem: 4/2 de duplo solenoide; S1 (marca em 0) liga Y1, S2 (marca em 200) liga Y2
    novo();
    const u = ins('unidade'), v = ins('valvula', { vias: '4', posicoes: '2', esq: 'solenoide', molaEsq: false, dir: 'solenoide', molaDir: false, marcaEsq: 'Y1', marcaDir: 'Y2' });
    const cil = ins('cilindroDA', { marcas: 'S1=0; S2=200' });
    lig(u, 'P', v, 'P', 'trabalho'); lig(v, 'T', u, 'T', 'trabalho'); lig(v, 'A', cil, 'A', 'trabalho'); lig(v, 'B', cil, 'B', 'trabalho');
    const p24 = ins('fonte24'), p0 = ins('fonte0'), j24 = ins('juncao'), j0 = ins('juncao');
    const s1 = ins('contato', { funcao: 'NA', acionamento: 'fimCurso' }, 'S1'), s2 = ins('contato', { funcao: 'NA', acionamento: 'fimCurso' }, 'S2');
    const y1 = ins('bobina', { funcao: 'solenoide' }, 'Y1'), y2 = ins('bobina', { funcao: 'solenoide' }, 'Y2');
    lig(p24, 'A', j24, 'J'); lig(j24, 'J', s1, 'A'); lig(j24, 'J', s2, 'A'); lig(s1, 'B', y1, 'A1'); lig(s2, 'B', y2, 'A1');
    lig(y1, 'A2', j0, 'J'); lig(y2, 'A2', j0, 'J'); lig(j0, 'J', p0, 'A');
    FW.sim.iniciar();
    let idas = 0, ultimo = 0;
    for (let t = 0; t < 6; t += 0.05) {
      FW.sim.avancar(0.05);
      const pos = FW.sim.estado[cil].pos;
      if (ultimo < 0.95 && pos >= 0.95) idas++;
      ultimo = pos;
    }
    res.idas = idas;
    // 2) rolete escamoteável com a marca no fim do curso: "só na ida" aciona ao chegar avançando; "só na volta", não
    const rolete = (sentido) => {
      novo();
      const un = ins('unidade'), cmd = ins('valvula', { vias: '4', posicoes: '2', esq: 'alavanca', molaEsq: false, dir: 'nenhum', molaDir: true });
      const ci = ins('cilindroDA', { marcas: '1S2=200' });
      const vr = ins('valvula', { vias: '3', posicoes: '2', normal: 'NF', esq: 'gatilho', molaEsq: false, dir: 'nenhum', molaDir: true, marcaEsq: '1S2', sentidoEsq: sentido });
      const g = ins('manometro');
      lig(un, 'P', cmd, 'P', 'trabalho'); lig(cmd, 'T', un, 'T', 'trabalho'); lig(cmd, 'A', ci, 'A', 'trabalho'); lig(cmd, 'B', ci, 'B', 'trabalho');
      const j = ins('juncao'); lig(un, 'P', j, 'J', 'trabalho'); lig(j, 'J', vr, 'P', 'trabalho'); lig(vr, 'A', g, 'P', 'trabalho'); lig(vr, 'T', un, 'T', 'trabalho');
      FW.sim.iniciar(); FW.sim.avancar(0.5);
      const antes = FW.sim.pressao(g, 'P');
      FW.sim.pressionar(cmd, -100, true); FW.sim.avancar(3); // avança até o fim (passa a marca no sentido de ida)
      return { antes, noFim: FW.sim.pressao(g, 'P'), pos: FW.sim.estado[ci].pos };
    };
    res.ida = rolete('ida');
    res.volta = rolete('volta');
    FW.sim.parar();
    return res;
  });
  ok(r.idas >= 2, `fins de curso S1/S2 nas marcas do cilindro fazem o vai e vem automático (${r.idas} avanços em 6 s)`);
  ok(r.ida.antes < 1 && r.ida.noFim > 50 && r.ida.pos > 0.99, `rolete escamoteável "só na ida": aciona quando o cilindro chega avançando (${f2(r.ida.noFim)} bar)`);
  ok(r.volta.noFim < 1, `rolete escamoteável "só na volta": não aciona na ida (${f2(r.volta.noFim)} bar)`);
  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

/** Relés temporizados, contador, pressostato e sensor de proximidade. */
async function testarTemporizacao(browser) {
  console.log('\n[Eletro-hidráulica] relés temporizados, contador, pressostato e sensor');
  const { ctx, page, erros } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  const r = await page.evaluate(() => {
    let x = 40;
    const novo = () => { FW.sim.parar(); FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; }); x = 40; };
    const ins = (tipo, props, des) => {
      const c = FW.editor.inserir(tipo, 0, 0, props);
      FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = 100; if (des !== undefined) k.des = des; });
      x += 20;
      return c.id;
    };
    const lig = (a, pa, b, pb, tipo) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b, p: pb }, tipo: tipo || 'eletrica' }));
    /** +24 → contato de comando → bobina (carga) → 0 V; + contato da bobina → lâmpada */
    const basico = (contatoCmd, bobina, contatoSaida) => {
      const p24 = ins('fonte24'), p0 = ins('fonte0'), j24 = ins('juncao'), j0 = ins('juncao');
      const cmd = ins('contato', contatoCmd[0], contatoCmd[1]);
      const k = bobina ? ins('bobina', bobina[0], bobina[1]) : null;
      const ks = ins('contato', contatoSaida[0], contatoSaida[1]), h = ins('lampada');
      lig(p24, 'A', j24, 'J'); lig(j24, 'J', cmd, 'A');
      if (k) { lig(cmd, 'B', k, 'A1'); lig(k, 'A2', j0, 'J'); lig(j24, 'J', ks, 'A'); } else lig(cmd, 'B', ks, 'A');
      lig(ks, 'B', h, 'A'); lig(h, 'B', j0, 'J'); lig(j0, 'J', p0, 'A');
      return { cmd, k, h };
    };
    const res = {};
    // retardo na ligação de 2 s
    novo();
    let c = basico([{ funcao: 'NA', acionamento: 'trava' }, 'S1'], [{ funcao: 'retardoLiga', tempo: 2 }, 'K1'], [{ funcao: 'NA', acionamento: 'rele' }, 'K1']);
    FW.sim.iniciar(); FW.sim.pressionar(c.cmd, 0, false);
    FW.sim.avancar(1); res.liga1 = FW.sim.estado[c.h].ligado;
    FW.sim.avancar(1.5); res.liga25 = FW.sim.estado[c.h].ligado;
    // retardo no desligamento de 1 s
    novo();
    c = basico([{ funcao: 'NA', acionamento: 'trava' }, 'S1'], [{ funcao: 'retardoDesliga', tempo: 1 }, 'K1'], [{ funcao: 'NA', acionamento: 'rele' }, 'K1']);
    FW.sim.iniciar(); FW.sim.pressionar(c.cmd, 0, false); FW.sim.avancar(0.3); res.desl0 = FW.sim.estado[c.h].ligado;
    FW.sim.pressionar(c.cmd, 0, false); FW.sim.avancar(0.5); res.desl05 = FW.sim.estado[c.h].ligado;
    FW.sim.avancar(1); res.desl15 = FW.sim.estado[c.h].ligado;
    // contador de 3 pulsos
    novo();
    c = basico([{ funcao: 'NA', acionamento: 'botao' }, 'S1'], [{ funcao: 'contador', valor: 3 }, 'K1'], [{ funcao: 'NA', acionamento: 'rele' }, 'K1']);
    FW.sim.iniciar();
    const pulso = () => { FW.sim.pressionar(c.cmd, 0, false); FW.sim.avancar(0.1); FW.sim.soltar(); FW.sim.avancar(0.1); };
    pulso(); pulso(); res.cont2 = FW.sim.estado[c.h].ligado; pulso(); res.cont3 = FW.sim.estado[c.h].ligado;
    // pressostato B1 30 bar na linha da unidade (60 bar)
    novo();
    const u = ins('unidade'), b1 = ins('pressostato', { pressao: 30 }, 'B1');
    lig(u, 'P', b1, 'P', 'trabalho');
    const p24 = ins('fonte24'), p0 = ins('fonte0'), kb = ins('contato', { funcao: 'NA', acionamento: 'pressostato' }, 'B1'), h = ins('lampada');
    lig(p24, 'A', kb, 'A'); lig(kb, 'B', h, 'A'); lig(h, 'B', p0, 'A');
    FW.sim.iniciar(); res.pres0 = FW.sim.estado[h].ligado; FW.sim.avancar(1); res.pres1 = FW.sim.estado[h].ligado;
    // sensor indutivo B2 na marca do fim do curso
    novo();
    const u2 = ins('unidade'), v = ins('valvula', { vias: '4', posicoes: '2', esq: 'alavanca', molaEsq: false, dir: 'nenhum', molaDir: true }), cil = ins('cilindroDA', { marcas: 'B2=200' });
    lig(u2, 'P', v, 'P', 'trabalho'); lig(v, 'T', u2, 'T', 'trabalho'); lig(v, 'A', cil, 'A', 'trabalho'); lig(v, 'B', cil, 'B', 'trabalho');
    const q24 = ins('fonte24'), q0 = ins('fonte0'), sb = ins('contato', { funcao: 'NA', acionamento: 'indutivo' }, 'B2'), h2 = ins('lampada');
    lig(q24, 'A', sb, 'A'); lig(sb, 'B', h2, 'A'); lig(h2, 'B', q0, 'A');
    FW.sim.iniciar(); FW.sim.avancar(0.5); res.sens0 = FW.sim.estado[h2].ligado;
    FW.sim.pressionar(v, -100, true); FW.sim.avancar(3); res.sens1 = FW.sim.estado[h2].ligado;
    FW.sim.parar();
    return res;
  });
  ok(!r.liga1 && r.liga25, 'retardo na ligação de 2 s: apagada em 1 s, acesa em 2,5 s');
  ok(r.desl0 && r.desl05 && !r.desl15, 'retardo no desligamento de 1 s: continua 0,5 s depois de desligar e apaga depois de 1,5 s');
  ok(!r.cont2 && r.cont3, 'contador de 3: liga no terceiro pulso');
  ok(!r.pres0 && r.pres1, 'pressostato de 30 bar liga quando a unidade chega a 60 bar');
  ok(!r.sens0 && r.sens1, 'sensor indutivo liga com o cilindro na marca B2');
  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarExemplos(browser) {
  console.log('\n[Exemplos] Arquivo > Exemplos, abrir e simular');
  const { ctx, page, erros } = await abrirPagina(browser, url('../HidraulicaWEB/index.html'));
  await page.waitForSelector('.fw-tile');
  await page.locator('.fw-menu-btn, .fw-menubar button').filter({ hasText: 'Arquivo' }).first().click();
  await page.locator('[data-cmd="exemplos"]').first().click();
  await page.waitForSelector('.fw-exemplo');
  const n = await page.locator('.fw-exemplo').count();
  ok(n >= 7, `${n} exemplos na lista`);
  await page.locator('.fw-exemplo[data-exemplo="duplaAcao"]').click();
  ok(await page.evaluate(() => !document.querySelector('.fw-modal') && FW.doc.atual.componentes.some((c) => c.tipo === 'cilindroDA')), 'clique abre o exemplo numa aba');
  await page.screenshot({ path: path.join(SAIDA, 'exemplo-duplaAcao.png') });

  // cada exemplo: monta, simula com a alavanca travada para o avanço e conta o que andou
  const id = (ex, nome) => `c-${ex}-${nome}`;
  const rodar = (ex, passos) => page.evaluate(({ ex, passos }) => {
    FW.sim.parar();
    FW.exemplos.abrir(ex);
    FW.sim.iniciar();
    const r = [];
    for (const [comando, alvo, t] of passos) {
      if (comando === 'trava') FW.sim.pressionar(alvo, -100, true);
      if (comando === 'travaDir') FW.sim.pressionar(alvo, 100, true);
      if (comando === 'solta') { const e = FW.sim.estado; FW.sim.pressionar(alvo, -100, true); void e; }
      FW.sim.avancar(t);
      r.push(Object.fromEntries(Object.entries(FW.sim.estado).filter(([, v]) => v.pos !== undefined).map(([k, v]) => [k.split('-').pop(), v.pos])));
    }
    FW.sim.parar();
    return r;
  }, { ex, passos });

  let r = await rodar('simplesAcao', [['trava', id('simplesAcao', 'v'), 2], ['solta', id('simplesAcao', 'v'), 3]]);
  ok(r[0].c > 0.99 && r[1].c < 0.01, `simples ação: avança com a alavanca e a mola recolhe (${f2(r[0].c)} → ${f2(r[1].c)})`);
  r = await rodar('duplaAcao', [['trava', id('duplaAcao', 'v'), 2], ['solta', id('duplaAcao', 'v'), 0.5], ['travaDir', id('duplaAcao', 'v'), 3]]);
  ok(r[0].c > 0.99 && r[2].c < 0.01, `dupla ação: avança e recua pela 4/3 (${f2(r[0].c)} → ${f2(r[2].c)})`);
  r = await rodar('velocidade', [['trava', id('velocidade', 'v'), 1]]);
  ok(r[0].c > 0.05 && r[0].c < 0.9, `velocidade: a estranguladora deixa o avanço lento (${f2(r[0].c)} do curso em 1 s; livre seria 1 s para o curso todo)`);
  r = await rodar('cargaSuspensa', [['trava', id('cargaSuspensa', 'v'), 2.5], ['solta', id('cargaSuspensa', 'v'), 2], ['travaDir', id('cargaSuspensa', 'v'), 3]]);
  ok(r[0].c > 0.99, `carga suspensa: 50 kg sobem (${f2(r[0].c)})`);
  ok(r[1].c > 0.98, `carga suspensa: no centro a retenção segura a carga (${f2(r[1].c)})`);
  ok(r[2].c < 0.05, `carga suspensa: com pressão em B a retenção destrava e a carga desce (${f2(r[2].c)})`);
  r = await rodar('sequencia', [['trava', id('sequencia', 'v'), 0.9], ['', '', 3]]);
  ok(r[0].c1 > 0.75 && r[0].c2 < 0.05, `sequência: 1A1 avança primeiro (${f2(r[0].c1)}) e 2A1 espera (${f2(r[0].c2)})`);
  ok(r[1].c1 > 0.99 && r[1].c2 > 0.99, `sequência: depois dos 30 bar, 2A1 avança (${f2(r[1].c2)})`);
  const rpm = await page.evaluate(() => {
    FW.sim.parar(); FW.exemplos.abrir('motor'); FW.sim.iniciar();
    FW.sim.pressionar('c-motor-v', -100, true); FW.sim.avancar(2); const a = FW.sim.rotacao('c-motor-o');
    FW.sim.pressionar('c-motor-v', -100, true); FW.sim.pressionar('c-motor-v', 100, true); FW.sim.avancar(2); const b = FW.sim.rotacao('c-motor-o');
    FW.sim.parar(); return [a, b];
  });
  ok(rpm[0] > 250 && rpm[1] < -250, `motor reversível: ${rpm[0].toFixed(0)} rpm para um lado, ${rpm[1].toFixed(0)} rpm para o outro`);
  const pRed = await page.evaluate(() => {
    FW.sim.parar(); FW.exemplos.abrir('redutora'); FW.sim.iniciar();
    FW.sim.pressionar('c-redutora-v', -100, true); FW.sim.avancar(3);
    const r = [FW.sim.pressao('c-redutora-c', 'A'), FW.sim.pressao('c-redutora-u', 'P')];
    FW.sim.parar(); return r;
  });
  ok(perto(pRed[0], 20, 0.6) && pRed[1] > 59, `redutora: cilindro a ${f2(pRed[0])} bar com a bomba a ${f2(pRed[1])} bar`);

  ok(erros.length === 0, 'console sem erros' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarInicio(browser, endereco, rotulo) {
  console.log(`\n[Tela inicial] ${rotulo}`);
  const { ctx, page, erros } = await abrirPagina(browser, endereco);
  if (rotulo === 'index.html') {
    await page.waitForSelector('.painel');
    ok(await page.locator('.painel').count() === 3, 'painéis ComandoWEB, Hidráulica e Pneumática');
    await page.screenshot({ path: path.join(SAIDA, 'inicio.png') });
    // primeiro clique abre o painel (expande), segundo clique navega para o link
    await page.evaluate(() => { const p = document.querySelectorAll('.painel')[2]; p.click(); p.click(); });
    await page.waitForSelector('.fw-tile');
    ok(await page.evaluate(() => FW.edicao === 'P'), 'painel abre a edição Pneumática');
  } else {
    await page.waitForSelector('.fw-cartao-H');
    ok(await page.locator('.fw-cartao').count() === 3, 'cartões Hidráulica, Pneumática e ComandoWEB');
    await page.screenshot({ path: path.join(SAIDA, 'inicio-dist.png') });
    await page.locator('.fw-cartao-P').click();
    await page.waitForSelector('.fw-tile');
    ok(await page.evaluate(() => FW.edicao === 'P'), 'cartão abre a edição Pneumática');
  }
  const errosCriticos = erros.filter(e => !e.includes('fonts.googleapis.com') && !e.includes('ERR_NAME_NOT_RESOLVED') && !e.includes('ERR_TUNNEL_CONNECTION_FAILED'));
  ok(errosCriticos.length === 0, 'console sem erros' + (errosCriticos.length ? ': ' + errosCriticos.join(' | ') : ''));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await testarInicio(browser, url('../index.html'), 'index.html');
    await testarEdicao(browser, 'H');
    await testarEdicao(browser, 'P');
    await testarSimulacao(browser);
    await testarComponentesH(browser);
    await testarBiblioteca(browser);
    await testarArrasteLinha(browser);
    await testarEletrica(browser);
    await testarMarcas(browser);
    await testarTemporizacao(browser);
    await testarExemplos(browser);
    if (fs.existsSync(path.join(RAIZ, 'dist', 'EducaWEB-Fluidos.html'))) await testarInicio(browser, url('dist/EducaWEB-Fluidos.html'), 'dist/EducaWEB-Fluidos.html');
  } finally {
    await browser.close();
  }
  console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
