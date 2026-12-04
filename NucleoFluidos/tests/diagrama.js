/* Diagrama trajeto-passo: inicia a simulação pelos comandos da interface (F9/F7), grava e confere os passos.
 * Uso: cd tests && node diagrama.js   (capturas em tests/saida/diagrama-*.png)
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
  for (const [html, ex, acao, seg] of [['../PneumaticaWEB/index.html', 'pnAutomatico', 'S1', 6], ['../HidraulicaWEB/index.html', 'duplaAcao', null, 4]]) {
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', html)).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    const r = await pg.evaluate(([ex, acao, seg]) => {
      FW.exemplos.abrir(ex);
      FW.diagrama.mostrar(true);
      FW.cmd.rodar('iniciar'); // o mesmo caminho do F9
      const ativo = FW.sim.ativo;
      const cs = FW.doc.atual.componentes;
      if (acao) { const c = cs.find((k) => k.des === acao); FW.sim.pressionar(c.id, -1000, true); }
      else { const v = cs.find((k) => k.tipo === 'valvula'); FW.sim.pressionar(v.id, -1000, true); }
      for (let i = 0; i < seg / 0.02; i++) {
        FW.sim.avancar(0.02);
        if (!acao && i === Math.round(2 / 0.02)) { const v = cs.find((k) => k.tipo === 'valvula'); FW.sim.pressionar(v.id, -1000, true); FW.sim.pressionar(v.id, 1000, true); }
      }
      return { ativo, painel: document.querySelector('.fw-diagrama.is-on') !== null, ...FW.diagrama.resumo() };
    }, [ex, acao, seg]);
    await pg.waitForTimeout(200);
    await pg.screenshot({ path: path.join(__dirname, 'saida', 'diagrama-' + ex + '-tempo.png') });
    await pg.click('.fw-dg-seg [data-modo="passos"]');
    await pg.waitForTimeout(150);
    await pg.screenshot({ path: path.join(__dirname, 'saida', 'diagrama-' + ex + '-passos.png'), clip: { x: 300, y: 560, width: 1140, height: 300 } });
    await pg.click('.fw-dg-seg [data-modo="tempo"]');
    console.log(ex, JSON.stringify(r));
    ok(r.ativo, ex + ': F9 inicia a simulação');
    ok(r.painel, ex + ': painel do diagrama aberto');
    ok(r.registros > seg / 0.02 * 0.9, ex + ': registros gravados (' + r.registros + ')');
    ok(acao ? r.passos === 3 && r.ciclo : r.passos >= 2, ex + ': passos detectados (' + r.passos + (r.ciclo ? ', ciclo fechado' : '') + ')');
    await pg.evaluate(() => FW.cmd.rodar('parar'));
  }
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
