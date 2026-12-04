/* Marcas de acionamento: dois cliques no cilindro → aba Marcas (tabela: marca, início, fim, acionador na régua).
 * Confere a gravação, o desenho na régua e o acionamento por faixa na simulação.
 * Uso: cd tests && node marcas.js   (capturas em tests/saida/marcas-*.png)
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
  await pg.waitForTimeout(150);
  const cil = await pg.evaluate(() => FW.doc.atual.componentes.find((c) => c.des === '1A1').id);
  ok(await pg.$$eval('.fw-comps [data-id="' + cil + '"] circle', (l) => l.length) >= 2, 'roletes desenhados na régua do cilindro');

  // dois cliques no corpo do cilindro
  const box = await pg.$eval(`.fw-comps [data-id="${cil}"]`, (g) => { const r = g.getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height * 0.75 }; });
  await pg.mouse.dblclick(box.x, box.y);
  await pg.waitForSelector('.fw-janela-comp');
  ok(await pg.$eval('.fw-jc-aba.is-on', (b) => b.dataset.aba) === 'config', 'dois cliques no corpo: abre em Configuração');
  await pg.click('.fw-janela-comp [data-cancelar]');
  // dois cliques na régua (acima do cilindro): abre direto na aba Sensores
  const regua = await pg.$eval(`.fw-comps [data-id="${cil}"]`, (g) => { const r = g.getBoundingClientRect(); return { x: r.x + r.width * 0.8, y: r.y + r.height * 0.12 }; });
  await pg.waitForTimeout(500);
  await pg.mouse.dblclick(regua.x, regua.y);
  await pg.waitForSelector('.fw-janela-comp');
  ok(await pg.$eval('.fw-jc-aba.is-on', (b) => b.dataset.aba) === 'marcas', 'dois cliques na régua: abre em Sensores');
  const linhas = await pg.$$eval('.fw-marcas tbody tr', (l) => l.length);
  ok(linhas === 2, 'aba Sensores com as 2 marcas do exemplo (' + linhas + ')');
  ok(await pg.$eval('.fw-jc', (j) => j.firstElementChild.classList.contains('fw-jc-abas')), 'abas no topo da janela');
  await pg.click('.fw-marcas-mais');
  await pg.keyboard.type('1S3');
  const nova = '.fw-marcas tbody tr:last-child';
  await pg.fill(nova + ' td:nth-child(2) input', '40');
  await pg.fill(nova + ' td:nth-child(3) input', '60');
  await pg.selectOption(nova + ' select', 'sensor');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'marcas-janela.png') });
  await pg.click('.fw-janela-comp [data-ok]');
  const txt = await pg.evaluate((id) => FW.doc.comp(id).props.marcas, cil);
  ok(txt === '1S1=0:rolete; 1S2=100:rolete; 1S3=40..60:sensor', 'gravado: ' + txt);

  // simulação: a faixa 40–60 mm aciona enquanto a haste passa por ela
  const r = await pg.evaluate((id) => {
    FW.sim.iniciar();
    const s1 = FW.doc.atual.componentes.find((c) => c.des === 'S1').id;
    FW.sim.pressionar(s1, -1000, false); FW.sim.soltar();
    const vistos = [];
    for (let i = 0; i < 300; i++) {
      FW.sim.avancar(0.005);
      const x = FW.sim.estado[id].pos * 100;
      vistos.push([x, '1S3' in FW.sim.marcas]);
    }
    FW.sim.parar();
    const dentro = vistos.filter(([x]) => x > 43 && x < 57);
    const fora = vistos.filter(([x]) => x < 30 || x > 70); // a marca vale também no passo (5 ms) em que a haste cruza a faixa
    console.log(JSON.stringify(vistos.filter(([x, a]) => a && (x < 30 || x > 70)).slice(0, 8))); return { amostra: JSON.stringify(vistos.filter(([x, a]) => a && (x < 35 || x > 65)).slice(0, 6)), dentro: dentro.length, dentroOk: dentro.every(([, a]) => a), foraOk: fora.every(([, a]) => !a), fora: fora.length };
  }, cil);
  ok(r.dentro > 0 && r.dentroOk, `1S3 acionada dentro da faixa 40–60 mm (${r.dentro} amostras)`);
  ok(r.foraOk, `1S3 solta fora da faixa (${r.fora} amostras) ${r.foraOk ? '' : r.amostra}`);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'marcas-folha.png') });

  // cilindro sem marcas: a aba já abre com duas linhas em branco
  const vazio = await pg.evaluate(() => {
    const c = FW.doc.atual.componentes.find((k) => k.tipo === 'cilindroDA' || k.tipo === 'cilindroSA');
    FW.doc.mudar(() => { c.props.marcas = ''; });
    FW.janela.componente(c.id);
    document.querySelector('.fw-jc-aba[data-aba="marcas"]').click();
    const ins = [...document.querySelectorAll('.fw-marcas tbody tr')].map((tr) => [...tr.querySelectorAll('input')].map((i) => i.value).join('|'));
    const sv = c.id;
    return { ins, sv };
  });
  ok(vazio.ins.length === 2 && vazio.ins.every((v) => v === '||'), 'sem sensores: duas linhas em branco (' + JSON.stringify(vazio.ins) + ')');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'marcas-vazia.png') });
  await pg.click('.fw-janela-comp [data-ok]');
  ok(await pg.evaluate((id) => FW.doc.comp(id).props.marcas, vazio.sv) === '', 'linhas em branco não gravam nada');

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
