/* Diagrama funcional (trajeto-passo à mão), tudo pelo mouse:
 * insere o objeto, dois cliques abrem o editor, traça uma curva, põe um elemento de sinal e uma linha de sinal,
 * insere linha, muda as propriedades, OK grava no desenho (um desfazer volta), e "Preencher pelo circuito" usa a simulação.
 * Uso: cd tests && node funcional.js   (capturas em tests/saida/funcional-*.png)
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

  // um ciclo do exemplo automático (para o "Preencher pelo circuito")
  await pg.evaluate(() => {
    FW.exemplos.abrir('pnAutomatico');
    FW.cmd.rodar('iniciar');
    const s1 = FW.doc.atual.componentes.find((k) => k.des === 'S1');
    FW.sim.pressionar(s1.id, -1000, true);
    for (let i = 0; i < 300; i++) FW.sim.avancar(0.02);
    FW.cmd.rodar('parar');
  });

  // a biblioteca tem a pasta Diagramas com o diagrama funcional
  ok(await pg.$('.fw-pasta[data-fam="diagramas"]') !== null, 'pasta Diagramas na biblioteca');
  const id = await pg.evaluate(() => {
    FW.editor.inserirNoMeio('diagramaFuncional');
    return FW.doc.atual.componentes.find((c) => c.tipo === 'diagramaFuncional').id;
  });
  ok(!!id, 'diagrama funcional inserido na folha');
  await pg.waitForTimeout(100);
  const caixa = await pg.evaluate((id) => { const r = document.querySelector(`.fw-comp[data-id="${id}"] .fw-hit`).getBoundingClientRect(); return { x: r.x + r.width * 0.6, y: r.y + r.height * 0.7 }; }, id);
  await pg.mouse.dblclick(caixa.x, caixa.y);
  await pg.waitForSelector('.fw-janela-funcional');
  ok(true, 'dois cliques abrem o editor');

  // tela de um ponto da grade (coluna, linha em unidades da grade), com a geometria atual do editor
  const tela = (col, lin, d) => pg.evaluate(([col, lin, d]) => {
    const svg = document.querySelector('.fw-fd-svg');
    const g = FW.funcional.geo(FW.funcional.normalizar(d));
    const p = svg.createSVGPoint();
    p.x = g.X(col); p.y = g.Y(lin);
    const q = p.matrixTransform(svg.getScreenCTM());
    return { x: q.x, y: q.y };
  }, [col, lin, d]);
  const d0 = await pg.evaluate(() => FW.funcional.novo());
  const clicar = async (col, lin) => { const p = await tela(col, lin, d0); await pg.mouse.click(p.x, p.y); };

  // curva na linha 1: recuado (0,8) → avançado (0,2) e volta
  await pg.click('[data-ferr="curva"]');
  await clicar(0, 0.8); await clicar(1, 0.2); await clicar(3, 0.2);
  const fim = await tela(4, 0.8, d0);
  await pg.mouse.dblclick(fim.x, fim.y);

  // elemento de sinal fim de curso 1S2 no passo 2
  await pg.click('[data-ferr="elemento"]');
  await pg.selectOption('.fw-fd-tipo', 'fimCurso');
  await clicar(1, 0.2);
  await pg.waitForSelector('.fw-fd-form');
  await pg.fill('.fw-fd-form input[name="txt"]', '1S2');
  await pg.click('.fw-fd-form [type=submit]');

  // linha de sinal com seta
  await pg.click('[data-ferr="sinal"]');
  await clicar(1, 0.2); await clicar(1.5, 0.2);
  const s2 = await tela(3, 0.2, d0);
  await pg.mouse.dblclick(s2.x, s2.y);

  // ligação OU e texto
  await pg.click('[data-ferr="noOu"]');
  await clicar(1.5, 0.2);
  await pg.click('[data-ferr="texto"]');
  await clicar(6, 0.5);
  await pg.waitForSelector('.fw-fd-form');
  await pg.fill('.fw-fd-form input[name="txt"]', 'Ciclo');
  await pg.click('.fw-fd-form [type=submit]');

  // + linha e dois cliques na linha nova para editar
  await pg.click('[data-acao="inserirLinha"]');
  await pg.click('[data-ferr="selecionar"]');
  const l2 = await tela(-1, 1.5, d0);
  await pg.mouse.dblclick(l2.x, l2.y);
  await pg.waitForSelector('.fw-fd-form');
  await pg.fill('.fw-fd-form input[name="t1"]', '2A1');
  await pg.fill('.fw-fd-form input[name="t2"]', 'Cilindro de fixação');
  await pg.click('.fw-fd-form [type=submit]');

  // propriedades: 10 colunas, último passo fecha o ciclo
  await pg.click('[data-acao="propriedades"]');
  await pg.waitForSelector('.fw-fd-form');
  await pg.fill('.fw-fd-form input[name="colunas"]', '10');
  await pg.check('.fw-fd-form input[name="fechaCiclo"]');
  await pg.click('.fw-fd-form [type=submit]');
  await pg.waitForTimeout(100);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'funcional-editor.png') });

  // desfazer local volta as colunas; refazer de novo
  await pg.click('[data-acao="desfazer"]');
  await pg.click('[data-acao="refazer"]');

  await pg.click('.fw-janela-funcional [data-ok]');
  await pg.waitForTimeout(150);
  let d = await pg.evaluate((id) => FW.doc.comp(id).props.dados, id);
  ok(d.curvas.length === 1 && JSON.stringify(d.curvas[0].p) === '[[0,0],[1,1],[3,1],[4,0]]', 'curva traçada pelos nós da grade (' + JSON.stringify(d.curvas[0] && d.curvas[0].p) + ')');
  ok(d.elementos.length === 1 && d.elementos[0].tipo === 'fimCurso' && d.elementos[0].txt === '1S2', 'elemento de sinal 1S2 (fim de curso)');
  ok(d.sinais.length === 1 && d.sinais[0].p.length === 3, 'linha de sinal com 3 pontos');
  ok(d.nos.length === 1 && d.nos[0].tipo === 'ou', 'ligação OU');
  ok(d.textos.length === 1 && d.textos[0].txt === 'Ciclo', 'caixa de texto');
  ok(d.linhas.length === 2 && d.linhas[1].t1 === '2A1' && d.linhas[1].t2 === 'Cilindro de fixação', 'linha nova editada por dois cliques');
  ok(d.colunas === 10 && d.fechaCiclo, 'propriedades: 10 colunas, fecha o ciclo (desfazer/refazer no editor)');
  const naFolha = await pg.evaluate((id) => document.querySelector(`.fw-comp[data-id="${id}"]`).textContent, id);
  ok(naFolha.includes('11=1') && naFolha.includes('1S2') && naFolha.includes('2A1'), 'desenho na folha atualizado (11=1, 1S2, 2A1)');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'funcional-folha.png') });

  await pg.evaluate(() => FW.doc.desfazer());
  d = await pg.evaluate((id) => FW.doc.comp(id).props.dados, id);
  ok(d.curvas.length === 0 && d.linhas.length === 1, 'um desfazer no desenho volta o diagrama inteiro');

  // Preencher pelo circuito: linhas e curvas da última simulação
  await pg.mouse.dblclick(caixa.x, caixa.y);
  await pg.waitForSelector('.fw-janela-funcional');
  await pg.click('[data-acao="preencher"]');
  await pg.click('.fw-janela-funcional [data-ok]');
  await pg.waitForTimeout(100);
  d = await pg.evaluate((id) => FW.doc.comp(id).props.dados, id);
  const esperado = await pg.evaluate(() => FW.diagrama.dadosPassos());
  ok(d.linhas.length === esperado.cilindros.length && d.curvas.length === d.linhas.length && d.colunas === esperado.passos - 1,
    `preencher pelo circuito: ${d.linhas.length} linha(s), ${d.colunas} coluna(s), curva ${JSON.stringify(d.curvas[0] && d.curvas[0].p)}`);
  ok(d.fechaCiclo === !!esperado.ciclo, 'ciclo fechado vem da simulação');

  // salvar/abrir: o diagrama vai no arquivo
  const ida = await pg.evaluate(() => { const t = JSON.stringify(FW.doc.atual); return JSON.parse(t).componentes.some((c) => c.tipo === 'diagramaFuncional' && c.props.dados.curvas.length); });
  ok(ida, 'diagrama gravado no arquivo (JSON)');

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
