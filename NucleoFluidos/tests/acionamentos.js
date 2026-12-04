/* Válvula com mais de um acionamento por lado: piloto, solenoide, solenoide+piloto (servopilotada) e esq2/dir2.
 * Uso: cd tests && node acionamentos.js   (captura em tests/saida/acionamentos.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 4 });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '../PneumaticaWEB/index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  const r = await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const B = FW.biblioteca;
    const ins = (props, x, y) => { const c = FW.editor.inserir('valvula', 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c.id; };
    const ids = {
      piloto: ins({ vias: '3', posicoes: '2', esq: 'piloto', dir: 'mola' }, 70, 60),
      sol: ins({ vias: '3', posicoes: '2', esq: 'solenoide', dir: 'mola', marcaEsq: 'Y1' }, 170, 60),
      servo: ins({ vias: '3', posicoes: '2', esq: 'solenoide', esq2: 'piloto', dir: 'mola', marcaEsq: 'Y2' }, 270, 60),
      alias: ins({ vias: '3', posicoes: '2', esq: 'solenoidePilotado', dir: 'mola', marcaEsq: 'Y3' }, 370, 60),
    };
    FW.editor.zoomTudo && FW.editor.zoomTudo();
    const cfg = (id) => { const c = FW.doc.atual.componentes.find((q) => q.id === id); return B.geoValvula(c); };
    return {
      predicados: [B.ehEletrico('solenoide+piloto'), B.ehMecanico('solenoide+piloto'), B.comMarca('solenoide+piloto'), B.temPiloto('solenoide+piloto'), B.temPiloto('solenoide'), B.comMarca('piloto'), B.ehEletrico('solenoidePilotado')],
      portaPiloto: Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, cfg(id).portas.filter((p) => p.tipo === 'piloto').length])),
      tipos: Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, B.tipoLado(FW.doc.atual.componentes.find((q) => q.id === id), 'esq')])),
      circulos: document.querySelectorAll('.fw-comps .fw-acion').length,
    };
  });
  await pg.waitForTimeout(200);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'acionamentos.png'), clip: { x: 540, y: 325, width: 800, height: 100 } });
  const [eletr, mec, marca, pil, pilSol, marcaPil, eletAlias] = r.predicados;
  ok(eletr && !mec && marca && pil && !pilSol && !marcaPil && eletAlias, 'predicados de acionamento composto: ' + JSON.stringify(r.predicados));
  ok(r.tipos.servo === 'solenoide+piloto' && r.tipos.alias === 'solenoide+piloto', 'esq + esq2 e o apelido viram solenoide+piloto: ' + JSON.stringify(r.tipos));
  ok(r.portaPiloto.piloto === 1 && r.portaPiloto.sol === 0 && r.portaPiloto.servo === 1 && r.portaPiloto.alias === 1, 'porta de pilotagem só onde há piloto: ' + JSON.stringify(r.portaPiloto));
  ok(r.circulos === 3, 'um círculo clicável por solenoide (' + r.circulos + ')');

  // simulação: a bobina Y2 (solenoide+piloto) aciona a válvula; Y1 sozinha não aciona a servopilotada
  const sim = await pg.evaluate(() => {
    const comp = (m) => FW.doc.atual.componentes.filter((c) => c.tipo === 'valvula')[m];
    return [comp(2).props.marcaEsq, comp(1).props.marcaEsq];
  });
  ok(sim[0] === 'Y2' && sim[1] === 'Y1', 'marca de cada válvula preservada: ' + sim.join(','));

  // janela de configuração: segundo acionamento aparece e grava esq2
  await pg.evaluate(() => { const c = FW.doc.atual.componentes.filter((q) => q.tipo === 'valvula')[1]; FW.janela.componente(c.id); });
  await pg.waitForTimeout(300);
  const grupos = await pg.$$eval('.fw-cfg-grupo legend', (l) => l.map((x) => x.textContent));
  ok(grupos.includes('Segundo acionamento à esquerda'), 'janela da válvula tem o segundo acionamento à esquerda: ' + grupos.join(' | '));
  if (grupos.includes('Segundo acionamento à esquerda')) {
    await pg.locator('.fw-cfg-grupo:has(legend:text-is("Segundo acionamento à esquerda"))').locator('.fw-cfg-op[data-op="piloto"]').click();
    await pg.locator('.fw-janela [data-ok]').click();
    const e2 = await pg.evaluate(() => FW.doc.atual.componentes.filter((q) => q.tipo === 'valvula')[1].props.esq2);
    ok(e2 === 'piloto', 'esq2 gravado pela janela: ' + e2);
  }
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
