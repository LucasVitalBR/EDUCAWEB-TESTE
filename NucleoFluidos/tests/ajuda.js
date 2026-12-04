/* Menu Ajuda e leitor de PDF em tela cheia (igual ao do ComandoWEB), nas duas edições.
 * Uso: cd tests && node ajuda.js   (capturas em tests/saida/ajuda-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const [pasta, nome] of [['HidraulicaWEB', 'Hidráulica'], ['PneumaticaWEB', 'Pneumática']]) {
    console.log('\n[' + nome + ']');
    const pg = await b.newPage({ viewport: { width: 1280, height: 860 } });
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', pasta, 'index.html')).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    await pg.click('[data-menu="ajuda"], .fw-menubar button:has-text("Ajuda")');
    await pg.waitForSelector('.fw-menu-item');
    const itens = await pg.$$eval('.fw-menu-item .fw-mi-txt', (l) => l.map((x) => x.textContent));
    const esperado = ['Guia rápido', pasta === 'HidraulicaWEB' ? 'Guia de simbologia (hidráulica)' : 'Guia de simbologia (pneumática)', 'Norma de simbologia (PDF)', 'Atalhos de teclado', 'Reportar um erro…'];
    ok(esperado.every((t, i) => itens[i] === t) && /^Sobre o .*…$/.test(itens[5]), 'itens da Ajuda na ordem do ComandoWEB: ' + itens.join(' | '));
    const icones = await pg.$$eval('.fw-menu-item', (l) => l.map((x) => (x.querySelector('.fw-mi-ic svg path') || {}).getAttribute && x.querySelector('.fw-mi-ic svg').innerHTML.length));
    ok(new Set(icones.slice(1, 3)).size === 2, 'guia de simbologia (livro) e norma em PDF (arquivo) têm ícones diferentes');
    const semIcone = await pg.$$eval('.fw-menu-item', (l) => l.filter((x) => !x.querySelector('.fw-mi-ic svg')).length);
    ok(semIcone === 0, 'todos os itens da Ajuda têm ícone');
    await pg.screenshot({ path: path.join(__dirname, 'saida', `ajuda-menu-${pasta}.png`), clip: { x: 0, y: 0, width: 700, height: 420 } });
    await pg.click('.fw-menu-item[data-cmd="normas"]');
    await pg.waitForSelector('#fw-pdfview .pv-pg canvas', { timeout: 30000 });
    ok(await pg.evaluate(() => document.querySelectorAll('.fw-modal').length === 0), 'o PDF abre fixo em tela cheia, sem janela solta');
    const pos = await pg.$eval('#fw-pdfview', (e) => { const s = getComputedStyle(e); return s.position + ' ' + e.getBoundingClientRect().width; });
    ok(pos.startsWith('fixed') && +pos.split(' ')[1] >= 1280, 'leitor ocupa a tela toda (' + pos + ')');
    const total = await pg.$eval('.pv-total', (e) => e.textContent);
    ok(/\/\s*\d+/.test(total) && !/…/.test(total), 'total de páginas mostrado (' + total + ')');
    await pg.screenshot({ path: path.join(__dirname, 'saida', `ajuda-pdf-${pasta}.png`) });
    await pg.click('[data-pv="zin"]');
    ok((await pg.$eval('.sg-zval', (e) => e.textContent.trim())) === '120%', 'zoom + vai a 120%');
    await pg.click('[data-pv="next"]');
    await pg.waitForTimeout(300);
    ok((await pg.$eval('.pv-page', (e) => e.value)) === '2', 'próxima página vai para a 2');
    const baixou = pg.waitForEvent('download', { timeout: 10000 }).then(() => true, () => false);
    await pg.click('[data-pv="dl"]');
    ok(await baixou, 'Baixar PDF baixa o arquivo');
    await pg.keyboard.press('Escape');
    ok(await pg.evaluate(() => !document.getElementById('fw-pdfview')), 'Esc fecha o leitor');
    ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
    await pg.close();
  }
  await b.close();
  console.log(falhas ? '\n' + falhas + ' falha(s).' : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
