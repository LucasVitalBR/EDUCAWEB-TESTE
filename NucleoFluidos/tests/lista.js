/* Lista de componentes na folha e exportação CSV.
 * Uso: cd tests && node lista.js   (captura em tests/saida/lista.png)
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
  const r = await pg.evaluate(() => {
    FW.exemplos.abrir('pnAutomatico');
    const c = FW.editor.inserir('listaPecas', 60, 160);
    FW.editor.mudarComponente(c.id, (x) => { x.x = 25; x.y = 140; });
    const txt = document.querySelector(`.fw-comp[data-id="${c.id}"]`).textContent;
    const ls = FW.lista.linhas();
    // a lista acompanha o desenho: apagar a válvula 1V1 tira a linha
    const n0 = ls.length;
    const v = FW.doc.atual.componentes.find((k) => k.des === '1V1');
    FW.editor.sel = new Set([v.id]);
    FW.editor.apagar();
    const n1 = FW.lista.linhas().length;
    FW.doc.desfazer();
    return { txt, ls, n0, n1, csv: FW.lista.csv().split('\r\n') };
  });
  ok(r.txt.includes('1A1') && r.txt.includes('1V1') && r.txt.includes('Identificação'), 'tabela na folha com 1A1, 1V1…');
  ok(r.ls[0].des === '0Z1' || /^\d/.test(r.ls[0].des), 'ordem natural das identificações: ' + r.ls.map((l) => l.des || l.nome + '×' + l.qtd).join(', '));
  ok(r.n1 === r.n0 - 1, 'atualiza sozinha quando o circuito muda (' + r.n0 + ' → ' + r.n1 + ')');
  ok(r.csv[0] === '"Identificação";"Componente";"Qtd."' && r.csv.length === r.n0 + 1, 'CSV com cabeçalho e uma linha por item');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'lista.png') });
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
