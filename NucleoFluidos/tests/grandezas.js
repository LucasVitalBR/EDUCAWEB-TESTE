/* Ver > Grandezas de estado: pressão nas conexões, velocidade/força do cilindro, teclas P/V/F/O.
 * Uso: cd tests && node grandezas.js   (captura em tests/saida/grandezas.png)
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
  await pg.evaluate(() => { FW.util.salvarPref('grandezas', {}); Object.assign(FW.grandezas.cfg, { p: false, v: false, F: false, O: false, unidades: true }); FW.exemplos.abrir('pnSimples'); });
  // janela pelo menu Simular
  await pg.click('.fw-menu-btn >> text=Simular');
  await pg.click('.fw-menu-pop >> text=Grandezas de estado…');
  await pg.waitForSelector('.fw-janela-gr');
  await pg.check('.fw-janela-gr [name="gr-p"][value="1"]');
  await pg.check('.fw-janela-gr [name="gr-v"][value="1"]');
  await pg.check('.fw-janela-gr [name="gr-F"][value="1"]');
  await pg.click('.fw-janela-gr [data-ok]');
  ok(await pg.$$eval('.fw-grandeza', (x) => x.length) === 0, 'parado: nada aparece');
  const r = await pg.evaluate(() => {
    FW.cmd.rodar('iniciar');
    const v = FW.doc.atual.componentes.find((c) => c.tipo === 'valvula');
    FW.sim.pressionar(v.id, -1000, true);
    FW.sim.avancar(0.3);
    FW.editor.desenhar();
    const t = [...document.querySelectorAll('.fw-grandeza')].map((x) => x.textContent);
    return t;
  });
  ok(r.some((t) => /^6([.,]\d+)? bar$/.test(t)), 'pressão de 6 bar nas conexões: ' + r.filter((t) => /bar/.test(t)).slice(0, 4).join(' | '));
  ok(r.some((t) => /^v = /.test(t)) && r.some((t) => /^F = \d+ N$/.test(t)), 'velocidade e força do cilindro: ' + r.filter((t) => /=/.test(t)).join(' | '));
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'grandezas.png') });
  // tecla P desliga a pressão na hora
  await pg.focus('.fw-svg');
  await pg.keyboard.press('p');
  const r2 = await pg.evaluate(() => [...document.querySelectorAll('.fw-grandeza')].map((x) => x.textContent));
  ok(!r2.some((t) => /bar/.test(t)) && r2.some((t) => /^v = /.test(t)), 'tecla P desliga a pressão, v e F continuam');
  await pg.evaluate(() => { FW.cmd.rodar('parar'); FW.util.salvarPref('grandezas', {}); });
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
