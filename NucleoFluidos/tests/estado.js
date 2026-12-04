/* Diagrama de estado (trajeto-tempo), pelo mouse:
 * insere o objeto, arrasta o cilindro e a válvula para cima dele (voltam ao lugar e entram), dois cliques ajustam,
 * simula um ciclo e confere as curvas gravadas (curso até o fim, válvula comutando) e o CSV.
 * Uso: cd tests && node estado.js   (capturas em tests/saida/estado-*.png)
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
  await pg.evaluate(() => FW.exemplos.abrir('pnAutomatico'));

  const id = await pg.evaluate(() => {
    FW.editor.inserirNoMeio('diagramaEstado');
    const c = FW.doc.atual.componentes.find((k) => k.tipo === 'diagramaEstado');
    FW.editor.mudarComponente(c.id, (x) => { x.x = 15; x.y = 140; x.props.dados = Object.assign(FW.diagEstado.novo(), { largura: 165 }); });
    return c.id;
  });
  await pg.evaluate(() => FW.cmd.rodar('zoomTudo'));
  await pg.waitForTimeout(150);
  const centro = (sel) => pg.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  const arrastar = async (des) => {
    const cid = await pg.evaluate((des) => FW.doc.atual.componentes.find((k) => k.des === des).id, des);
    const a = await centro(`.fw-comp[data-id="${cid}"] .fw-hit`);
    const alvo = await centro(`.fw-comp[data-id="${id}"] .fw-hit`);
    const antes = await pg.evaluate((cid) => { const c = FW.doc.comp(cid); return [c.x, c.y]; }, cid);
    await pg.mouse.move(a.x, a.y);
    await pg.mouse.down();
    await pg.mouse.move((a.x + alvo.x) / 2, (a.y + alvo.y) / 2, { steps: 5 });
    await pg.mouse.move(alvo.x + 40, alvo.y, { steps: 5 });
    await pg.mouse.up();
    await pg.waitForTimeout(100);
    const depois = await pg.evaluate((cid) => { const c = FW.doc.comp(cid); return [c.x, c.y]; }, cid);
    return { cid, voltou: antes[0] === depois[0] && antes[1] === depois[1] };
  };
  const cil = await arrastar('1A1');
  const val = await arrastar('1V1');
  let d = await pg.evaluate((id) => FW.doc.comp(id).props.dados, id);
  ok(d.itens.length === 2 && d.itens[0].c === cil.cid && d.itens[0].g === 'curso' && d.itens[1].g === 'posicao', 'arrastar para cima do diagrama inclui cilindro (curso) e válvula (posição): ' + JSON.stringify(d.itens.map((i) => i.g)));
  ok(cil.voltou && val.voltou, 'os componentes voltam ao lugar');
  const arr2 = await arrastar('1A1');
  d = await pg.evaluate((id) => FW.doc.comp(id).props.dados, id);
  ok(d.itens.length === 3 && d.itens[2].g === 'velocidade', 'arrastar de novo o cilindro inclui a próxima grandeza (velocidade)');

  // dois cliques: janela; + Adicionar (força), linha grossa, últimos 5 s não — fica no automático
  const dc = await centro(`.fw-comp[data-id="${id}"] .fw-hit`);
  await pg.mouse.dblclick(dc.x - 150, dc.y);
  await pg.waitForSelector('.fw-janela-estado');
  await pg.click('.fw-de-mais');
  await pg.check('.fw-janela-estado [name="grossa"]');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'estado-janela.png') });
  await pg.click('.fw-janela-estado [data-ok]');
  d = await pg.evaluate((id) => FW.doc.comp(id).props.dados, id);
  ok(d.itens.length === 4 && d.itens[3].g === 'aceleracao' && d.grossa, '+ Adicionar e linha grossa pela janela (' + d.itens[3].g + ')');

  // um ciclo
  const r = await pg.evaluate((id) => {
    FW.cmd.rodar('iniciar');
    const s1 = FW.doc.atual.componentes.find((k) => k.des === 'S1');
    FW.sim.pressionar(s1.id, -1000, true);
    for (let i = 0; i < 300; i++) FW.sim.avancar(0.02);
    const reg = FW.diagEstado.registro[id];
    const max = (s) => Math.max(...s.filter((v) => v !== null));
    const min = (s) => Math.min(...s.filter((v) => v !== null));
    const res = { n: reg.t.length, curso: [min(reg.s[0]), max(reg.s[0])], valv: [min(reg.s[1]), max(reg.s[1])], vel: max(reg.s[2]), fim: reg.s[0][reg.s[0].length - 1] };
    FW.cmd.rodar('parar');
    res.csv = FW.diagEstado.csv(FW.doc.comp(id)).split('\r\n').slice(0, 2);
    res.texto = document.querySelector(`.fw-comp[data-id="${id}"]`).textContent;
    return res;
  }, id);
  console.log(JSON.stringify(r));
  ok(r.n > 250, 'gravou ' + r.n + ' amostras');
  ok(r.curso[0] < 1 && r.curso[1] > 99, `curso de 0 a 100 mm e volta (${r.curso.map((v) => v.toFixed(1))})`);
  ok(r.valv[0] === 0 && r.valv[1] === 1, 'válvula comuta entre as posições');
  ok(r.vel > 0.05, 'velocidade gravada (' + r.vel.toFixed(2) + ' m/s)');
  ok(r.csv[0].startsWith('t (s);1A1 Curso (mm)') && r.csv[1].split(';').length === 5, 'CSV com o cabeçalho e as colunas: ' + r.csv[0]);
  ok(r.texto.includes('Curso (mm)') && r.texto.includes('t (s)'), 'curvas ficam na folha depois de parar');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'estado-folha.png') });

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
