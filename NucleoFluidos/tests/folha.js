/* Configurar folha (tamanho do desenho + moldura/zonas/carimbo) e impressão em páginas, pelo mouse.
 * Uso: cd tests && node folha.js   (capturas em tests/saida/folha-*.png)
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
  // a impressão não abre o diálogo do navegador no teste: guarda o que iria para o papel
  await pg.evaluate(() => { window.print = () => { window.__imp = { pags: document.querySelectorAll('#fw-impressao .fw-imp-pag').length, svgs: document.querySelectorAll('#fw-impressao svg').length, pagina: document.getElementById('fw-pagina').textContent }; }; });

  // botão "Configurar folha" da barra de cima
  await pg.evaluate(() => FW.cmd.rodar('configFolha'));
  await pg.waitForSelector('.fw-janela-folha');
  await pg.selectOption('.fw-janela-folha [name=formato]', 'A2');
  await pg.check('.fw-janela-folha [name=referencias]');
  await pg.selectOption('.fw-janela-folha [name=papel]', 'A4');
  await pg.check('.fw-janela-folha [name=impressao][value=dividir]');
  const resumo = await pg.textContent('.fw-fl-previa p');
  ok(/4 páginas \(2 × 2\)/.test(resumo), 'prévia: ' + resumo);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'folha-janela.png') });
  await pg.click('.fw-janela-folha [data-ok]');
  await pg.waitForTimeout(150);
  let r = await pg.evaluate(() => ({ f: FW.doc.atual.folha, tam: FW.doc.tamanhoFolha(), div: document.querySelectorAll('.fw-divisao line').length, ref: document.querySelectorAll('.fw-referencias text').length }));
  ok(r.f.formato === 'A2' && r.tam.join() === '594,420', 'folha A2 paisagem: ' + r.tam.join(' × '));
  ok(r.div === 2, 'linhas da divisão em páginas na tela (' + r.div + ')');
  ok(r.ref > 20, 'zonas de referência na moldura (' + r.ref + ' rótulos)');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'folha-a2.png') });

  await pg.evaluate(() => FW.cmd.rodar('imprimir'));
  let imp = await pg.evaluate(() => window.__imp);
  ok(imp.pags === 4 && imp.svgs === 4 && /297mm 210mm/.test(imp.pagina), 'imprimir divide em 4 páginas A4: ' + JSON.stringify(imp));

  // ajustar numa página
  await pg.evaluate(() => FW.cmd.rodar('configFolha'));
  await pg.check('.fw-janela-folha [name=impressao][value=ajustar]');
  await pg.click('.fw-janela-folha [data-ok]');
  await pg.evaluate(() => FW.cmd.rodar('imprimir'));
  imp = await pg.evaluate(() => window.__imp);
  ok(imp.pags === 1 && /297mm 210mm/.test(imp.pagina), 'ajustar: uma página A4 (' + imp.pagina + ')');

  // personalizado, sem moldura e sem carimbo
  await pg.evaluate(() => FW.cmd.rodar('configFolha'));
  await pg.selectOption('.fw-janela-folha [name=formato]', 'personalizado');
  await pg.fill('.fw-janela-folha [name=largura]', '500');
  await pg.fill('.fw-janela-folha [name=altura]', '300');
  await pg.uncheck('.fw-janela-folha [name=moldura]');
  await pg.uncheck('.fw-janela-folha [name=carimbo]');
  await pg.uncheck('.fw-janela-folha [name=referencias]');
  await pg.click('.fw-janela-folha [data-ok]');
  r = await pg.evaluate(() => ({ tam: FW.doc.tamanhoFolha(), mold: document.querySelectorAll('.fw-svg .fw-moldura').length, carimbo: document.querySelectorAll('.fw-svg .fw-carimbo').length }));
  ok(r.tam.join() === '500,300' && !r.mold && !r.carimbo, 'personalizado 500 × 300 sem moldura e sem carimbo ' + JSON.stringify(r));
  await pg.evaluate(() => FW.doc.desfazer());
  r = await pg.evaluate(() => FW.doc.tamanhoFolha());
  ok(r.join() === '594,420', 'desfazer volta à A2');

  // arquivo antigo (só formato/orientação) continua abrindo igual
  r = await pg.evaluate(() => { const o = JSON.parse(FW.doc.serializar()); o.folha = { formato: 'A3', orientacao: 'retrato' }; FW.doc.carregar(o, 'velho'); FW.editor.desenhar(); return { tam: FW.doc.tamanhoFolha(), mold: document.querySelectorAll('.fw-svg .fw-moldura').length, carimbo: document.querySelectorAll('.fw-svg .fw-carimbo').length }; });
  ok(r.tam.join() === '297,420' && r.mold === 1 && r.carimbo === 1, 'arquivo antigo: A3 retrato com moldura e carimbo ' + JSON.stringify(r));

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
