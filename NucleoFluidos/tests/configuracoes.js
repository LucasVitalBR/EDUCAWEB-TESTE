/* Arquivo > Configurações… (abas Aparência, Editor, Simulação), pelo mouse.
 * Uso: cd tests && node configuracoes.js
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
  await pg.waitForSelector('.fw-svg');
  // pelo menu Arquivo
  await pg.click('.fw-menu-btn >> text=Arquivo');
  await pg.click('.fw-menu-pop >> text=Configurações…');
  await pg.waitForSelector('.fw-janela-cfg');
  await pg.click('.fw-janela-cfg [data-aba="aparencia"]');
  const sels = await pg.$$('.fw-janela-cfg select');
  await sels[0].selectOption('escuro');
  await sels[1].selectOption('120');
  let r = await pg.evaluate(() => ({ tema: document.documentElement.dataset.theme, fonte: document.documentElement.style.fontSize }));
  ok(r.tema === 'dark' && r.fonte === '120%', 'tema escuro e interface em 120 % na hora ' + JSON.stringify(r));
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'configuracoes.png') });
  await pg.click('.fw-janela-cfg [data-aba="editor"]');
  const grade0 = await pg.evaluate(() => FW.editor.grade);
  await pg.click('.fw-janela-cfg .fw-cfg-linha.is-check >> nth=0');
  ok(await pg.evaluate(() => FW.editor.grade) === !grade0, 'Editor: grade liga/desliga');
  await pg.click('.fw-janela-cfg [data-aba="simulacao"]');
  await pg.selectOption('.fw-janela-cfg select >> nth=0', '0.5');
  await pg.selectOption('.fw-janela-cfg select >> nth=1', 'MPa');
  r = await pg.evaluate(() => ({ v: FW.sim.velocidade, u: FW.unidades.pressao }));
  ok(r.v === 0.5 && r.u === 'MPa', 'Simulação: velocidade 0,5× e pressão em MPa ' + JSON.stringify(r));
  await pg.click('.fw-janela-cfg [data-ok]');
  // volta ao padrão (as preferências ficam no navegador do teste)
  await pg.evaluate(() => { FW.util.salvarPref('tema', null); FW.util.salvarPref('escalaInterface', 100); FW.cmd.rodar('velocidade.1'); FW.cmd.rodar('unidade.bar'); FW.cmd.rodar('grade'); });
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
