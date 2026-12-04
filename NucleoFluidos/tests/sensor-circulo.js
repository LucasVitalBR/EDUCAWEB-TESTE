/* Círculo do sensor/solenoide na válvula: duplo clique abre a janela do nome e grava a marca.
 * Uso: cd tests && node sensor-circulo.js   (captura em tests/saida/sensor-circulo.png)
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
  await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const ins = (props, x, y) => { const c = FW.editor.inserir('valvula', 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); };
    ins({ vias: '3', posicoes: '2', esq: 'solenoide', dir: 'mola' }, 70, 60);
    ins({ vias: '3', posicoes: '2', esq: 'gatilho', dir: 'mola', marcaEsq: 'S1' }, 170, 60);
    const ci = FW.editor.inserir('cilindroDA', 0, 0, { marcas: 'S1=50' }); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === ci.id); k.x = 90; k.y = 130; });
    FW.editor.zoomTudo && FW.editor.zoomTudo();
  });
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'sensor-circulo.png') });
  const n = await pg.$$eval('.fw-comps .fw-acion', (l) => l.length);
  ok(n === 3, 'um círculo clicável por acionamento e um por cilindro (' + n + ')');
  const el = (await pg.$$('.fw-comps .fw-acion'))[0];
  const bx = await el.boundingBox();
  console.log('box', JSON.stringify(bx), await pg.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e.tagName+'.'+(e.getAttribute('class')||'')},[bx.x+bx.width/2,bx.y+bx.height/2])); await pg.mouse.dblclick(bx.x + bx.width / 2, bx.y + bx.height / 2);
  await pg.waitForSelector('.fw-modal');
  ok(await pg.$eval('.fw-modal h2', (h) => h.textContent) === 'Marca do solenoide', 'duplo clique no solenoide abre a janela da marca');
  await pg.fill('.fw-modal input', 'Y1');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(200);
  const m = await pg.evaluate(() => FW.doc.atual.componentes[0].props.marcaEsq);
  ok(m === 'Y1', 'marca gravada: ' + m);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'sensor-circulo.png') });
  const cc = (await pg.$$('.fw-comps .fw-acion'))[2];
  const bc = await cc.boundingBox();
  await pg.mouse.dblclick(bc.x + bc.width / 2, bc.y + bc.height / 2);
  await pg.waitForSelector('.fw-janela-comp');
  ok(await pg.$eval('.fw-jc-aba.is-on', (b) => b.dataset.aba) === 'marcas', 'duplo clique no círculo do cilindro abre a aba Sensores');
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
