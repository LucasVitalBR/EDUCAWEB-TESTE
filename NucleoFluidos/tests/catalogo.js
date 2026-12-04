/* Catálogo visual: todos os itens da biblioteca das duas edições, ampliados, com o nome.
 * Para revisar os símbolos contra o resumo da norma. Uso: cd tests && node catalogo.js
 * Saída: tests/saida/catalogo-hidraulica.png e tests/saida/catalogo-pneumatica.png
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  for (const ed of ['hidraulica', 'pneumatica']) {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
    await p.goto(pathToFileURL(path.resolve(__dirname, '..', ed + '.html')).href);
    await p.waitForSelector('.fw-tile');
    const altura = await p.evaluate(() => {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;left:0;top:0;width:1600px;background:#fff;z-index:9999;display:flex;flex-wrap:wrap;gap:6px;padding:8px;color:#000';
      for (const it of FW.biblioteca.itens(FW.edicao)) {
        const w = document.createElement('div');
        w.style.cssText = 'width:190px;height:170px;border:1px solid #ccc;font:12px sans-serif;text-align:center;overflow:hidden';
        w.innerHTML = FW.biblioteca.miniatura(it.tipo, it.props) + '<div></div>';
        w.firstChild.style.cssText = 'width:185px;height:130px;color:#000';
        w.lastChild.textContent = it.nome();
        d.appendChild(w);
      }
      document.body.appendChild(d);
      return d.scrollHeight;
    });
    await p.setViewportSize({ width: 1600, height: Math.max(600, altura + 20) });
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(__dirname, 'saida', 'catalogo-' + ed + '.png'), fullPage: true });
    await p.close();
  }
  await b.close();
  console.log('ok: tests/saida/catalogo-hidraulica.png e catalogo-pneumatica.png');
})();
