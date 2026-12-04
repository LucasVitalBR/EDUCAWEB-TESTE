/* Rolete escamoteável: "só na ida", "só na volta" e "nos dois sentidos" ficam na lista de acionamentos da válvula (sem grupo separado).
 * Uso: cd tests && node rolete-sentido.js   (captura em tests/saida/rolete-sentido.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'PneumaticaWEB', 'index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  const id = await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const c = FW.editor.inserir('valvula', 0, 0, { vias: '3', posicoes: '2', esq: 'gatilho', sentidoEsq: 'ida', dir: 'mola', marcaEsq: '1S1' });
    FW.janela.componente(c.id);
    return c.id;
  });
  await pg.waitForSelector('.fw-cfg-grupo');
  const grupos = await pg.$$eval('.fw-cfg-grupo legend', (l) => l.map((x) => x.textContent));
  ok(!grupos.some((g) => /rolete escamote/i.test(g)), 'sem grupo separado de sentido do rolete: ' + grupos.join(' | '));
  const ops = await pg.$$eval('.fw-cfg-grupo:has(legend:text-is("Acionamento à esquerda")) .fw-cfg-op', (l) => l.map((x) => x.dataset.op));
  ok(['gatilho:ida', 'gatilho:volta', 'gatilho:ambos'].every((o) => ops.includes(o)) && !ops.includes('gatilho'), 'as três opções do rolete na lista de acionamentos: ' + ops.filter((o) => /gatilho/.test(o)).join(', '));
  const marcada = await pg.$eval('.fw-cfg-grupo:has(legend:text-is("Acionamento à esquerda")) .fw-cfg-op.is-on, .fw-cfg-grupo:has(legend:text-is("Acionamento à esquerda")) .fw-cfg-op.is-sel', (e) => e.dataset.op).catch(() => null);
  ok(marcada === 'gatilho:ida', 'o sentido atual (ida) aparece marcado (' + marcada + ')');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'rolete-sentido.png') });
  // as escolhas valem ao confirmar no OK da janela
  const escolher = async (op) => {
    if (!(await pg.$('.fw-cfg-grupo'))) await pg.evaluate((id) => FW.janela.componente(id), id);
    await pg.waitForSelector('.fw-cfg-grupo');
    await pg.locator('.fw-cfg-grupo:has(legend:text-is("Acionamento à esquerda")) .fw-cfg-op[data-op="' + op + '"]').click();
    await pg.locator('.fw-janela [data-ok]').click();
    await pg.waitForTimeout(150);
    return pg.evaluate((id) => { const c = FW.doc.atual.componentes.find((q) => q.id === id); return [c.props.esq, c.props.sentidoEsq]; }, id);
  };
  let p = await escolher('gatilho:volta');
  ok(p[0] === 'gatilho' && p[1] === 'volta', 'escolher "só na volta" grava gatilho + volta: ' + p.join(' / '));
  p = await escolher('gatilho:ambos');
  ok(p[0] === 'gatilho' && p[1] === 'ambos', 'escolher "nos dois sentidos" grava gatilho + ambos: ' + p.join(' / '));
  p = await escolher('botao');
  ok(p[0] === 'botao', 'trocar para outro acionamento continua funcionando: ' + p.join(' / '));
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
