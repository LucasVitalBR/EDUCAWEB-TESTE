/* Salvar e abrir: .fwp/.fwh (JSON) pelo download e pelo seletor de arquivos; abre de volta; arquivo vazio/inválido dá aviso.
 * Uso: cd tests && node salvar-abrir.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-arq-'));
  for (const [pasta, ext] of [['PneumaticaWEB', 'fwp'], ['HidraulicaWEB', 'fwh']]) {
    console.log('\n[' + pasta + ']');
    const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 800 } });
    const pg = await ctx.newPage();
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', pasta, 'index.html')).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    const esperados = await pg.evaluate(() => { FW.editor.inserir('valvula', 0, 0, {}); FW.editor.inserir('cilindroDA', 0, 0, {}); return FW.doc.atual.componentes.length; });
    const temPicker = await pg.evaluate(() => typeof window.showSaveFilePicker);
    console.log('  showSaveFilePicker:', temPicker);

    // 1) salvar pelo download (sem seletor de arquivos)
    await pg.evaluate(() => { window.showSaveFilePicker = undefined; });
    const dl = pg.waitForEvent('download', { timeout: 10000 });
    await pg.evaluate(() => FW.arquivos.salvar(true));
    const d = await dl;
    const arq = path.join(tmp, d.suggestedFilename());
    await d.saveAs(arq);
    const tam = fs.statSync(arq).size;
    ok(tam > 200, 'download gera ' + d.suggestedFilename() + ' com conteúdo (' + tam + ' bytes)');
    ok(new RegExp('\\.' + ext + '$').test(arq), 'extensão .' + ext);
    const obj = JSON.parse(fs.readFileSync(arq, 'utf8'));
    ok(obj.formato === 'fluidweb' && obj.componentes && obj.componentes.length === esperados, 'JSON válido com os ' + esperados + ' componentes do desenho');

    // 2) salvar pelo seletor de arquivos (simulado): confere que o conteúdo chega a ser gravado e fechado
    const gravado = await pg.evaluate(async () => {
      let escrito = null, fechou = false;
      window.showSaveFilePicker = async () => ({
        name: 'Teste.' + (FW.edicao === 'P' ? 'fwp' : 'fwh'),
        createWritable: async () => ({ write: async (t) => { escrito = t; }, close: async () => { fechou = true; } }),
      });
      FW.doc.atual.arquivo = null; FW.doc.arquivo = null;
      await FW.arquivos.salvar(true);
      return { len: escrito ? escrito.length : 0, fechou, alterado: FW.doc.alterado };
    });
    ok(gravado.len > 200 && gravado.fechou && gravado.alterado === false, 'seletor de arquivos: gravou ' + gravado.len + ' caracteres e fechou o arquivo');

    // 3) abrir o arquivo salvo
    await pg.evaluate(() => FW.abas.nova());
    const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.evaluate(() => FW.arquivos.abrir())]);
    await fc.setFiles(arq);
    await pg.waitForTimeout(500);
    const n = await pg.evaluate(() => FW.doc.atual.componentes.length);
    ok(n === esperados, 'Arquivo > Abrir carrega o desenho salvo (' + n + ' de ' + esperados + ' componentes)');

    // 4) arquivo vazio (0 KB) e .ct inválido: aviso claro em vez de nada
    const vazio = path.join(tmp, 'Vazio.' + ext); fs.writeFileSync(vazio, '');
    const [fc2] = await Promise.all([pg.waitForEvent('filechooser'), pg.evaluate(() => FW.arquivos.abrir())]);
    await fc2.setFiles(vazio);
    await pg.waitForTimeout(400);
    const avisos = await pg.$$eval('.fw-aviso, .fw-toast, [role="alert"]', (l) => l.map((e) => e.textContent));
    const aviso = avisos[avisos.length - 1] || null;
    ok(/está vazio/.test(aviso || ''), 'arquivo vazio (0 KB) mostra o aviso: ' + aviso);
    // 5) pasta sincronizada que deixa o arquivo com 0 KB: o programa percebe, baixa pelo navegador e avisa
    await pg.evaluate(() => {
      window.showSaveFilePicker = async () => ({
        name: 'Sincronizada.' + (FW.edicao === 'P' ? 'fwp' : 'fwh'),
        createWritable: async () => ({ write: async () => {}, close: async () => {} }),
        getFile: async () => ({ size: 0 }),
      });
      FW.doc.arquivo = null;
    });
    const dl2 = pg.waitForEvent('download', { timeout: 10000 }).then((x) => x, () => null);
    await pg.evaluate(() => FW.arquivos.salvar(true));
    const d2 = await dl2;
    ok(!!d2 && d2.suggestedFilename() === 'Sincronizada.' + ext, 'arquivo ficou com 0 KB: baixou pelo navegador (' + (d2 && d2.suggestedFilename()) + ')');
    const avisos2 = await pg.$$eval('.fw-aviso, .fw-toast, [role="alert"]', (l) => l.map((e) => e.textContent));
    ok(avisos2.some((x) => /Não deu para gravar direto/.test(x)), 'e avisa o motivo');
    ok(await pg.evaluate(() => FW.doc.arquivo === null), 'não guarda o arquivo que falhou (a próxima vez pergunta de novo)');
    ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }
  // painel do VS Code (Electron): o seletor deixa escolher a pasta mas nega a gravação (arquivo vazio) — vai direto ao download
  {
    console.log('\n[ambiente tipo VS Code]');
    const uaCode = (await b.newPage().then(async (x) => { const u = await x.evaluate(() => navigator.userAgent); await x.close(); return u; })) + ' Code/1.95.0 Electron/32.0.0';
    const ctx = await b.newContext({ acceptDownloads: true, userAgent: uaCode, viewport: { width: 1300, height: 800 } });
    const pg = await ctx.newPage();
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'PneumaticaWEB', 'index.html')).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    await pg.evaluate(() => {
      window.__chamadas = 0;
      window.showSaveFilePicker = async () => { window.__chamadas++; return { name: 'X.fwp', createWritable: async () => { const e = new Error('The request is not allowed by the user agent or the platform in the current context.'); e.name = 'NotAllowedError'; throw e; } }; };
    });
    const dl = pg.waitForEvent('download', { timeout: 10000 }).then((x) => x, () => null);
    await pg.evaluate(() => FW.arquivos.salvar(true));
    const d = await dl;
    const chamadas = await pg.evaluate(() => window.__chamadas);
    ok(chamadas === 0, 'no VS Code não abre o seletor (que deixaria um arquivo de 0 KB): ' + chamadas + ' chamadas');
    ok(!!d && d.suggestedFilename() === 'Desenho1.fwp', 'baixa direto: ' + (d && d.suggestedFilename()));
    ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }

  // navegador comum, mas a gravação é negada (NotAllowedError): baixa, avisa e não tenta o seletor de novo
  {
    console.log('\n[gravação negada em navegador comum]');
    const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 800 } });
    const pg = await ctx.newPage();
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'PneumaticaWEB', 'index.html')).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    await pg.evaluate(() => {
      window.__chamadas = 0;
      window.showSaveFilePicker = async () => { window.__chamadas++; return { name: 'Negado.fwp', createWritable: async () => { const e = new Error('negado'); e.name = 'NotAllowedError'; throw e; } }; };
    });
    const dl1 = pg.waitForEvent('download', { timeout: 10000 }).then((x) => x, () => null);
    await pg.evaluate(() => FW.arquivos.salvar(true));
    const d1 = await dl1;
    ok(!!d1 && d1.suggestedFilename() === 'Negado.fwp', 'gravação negada: baixou pelo navegador (' + (d1 && d1.suggestedFilename()) + ')');
    const avisos = await pg.$$eval('.fw-aviso, .fw-toast, [role="alert"]', (l) => l.map((e) => e.textContent));
    ok(avisos.some((x) => /não deixa gravar direto na pasta/.test(x)), 'avisa em português, sem o texto técnico do navegador');
    ok((await pg.evaluate(() => FW.doc.nome)) === 'Negado', 'o nome do desenho passa a ser o do arquivo baixado');
    const dl2 = pg.waitForEvent('download', { timeout: 10000 }).then((x) => x, () => null);
    await pg.evaluate(() => FW.arquivos.salvar(true));
    await dl2;
    ok((await pg.evaluate(() => window.__chamadas)) === 1, 'na segunda vez já vai direto ao download, sem o seletor (' + (await pg.evaluate(() => window.__chamadas)) + ' chamada)');
    await ctx.close();
  }

  // gravação com a API real de arquivos do Chrome (armazenamento privado, que só existe em http): mesmo createWritable/getFile do seletor
  const http = require('http');
  const raiz = path.resolve(__dirname, '..', '..');
  const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
  const srv = http.createServer((req, res) => {
    const f = path.join(raiz, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(0);
  const porta = srv.address().port;
  for (const [pasta, ext] of [['PneumaticaWEB', 'fwp'], ['HidraulicaWEB', 'fwh']]) {
    console.log('\n[' + pasta + ' por http — gravação real]');
    const pg = await (await b.newContext({ viewport: { width: 1300, height: 800 } })).newPage();
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await pg.goto('http://127.0.0.1:' + porta + '/' + pasta + '/index.html');
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    const esperados = await pg.evaluate(() => { FW.editor.inserir('valvula', 0, 0, {}); FW.editor.inserir('cilindroDA', 0, 0, {}); return FW.doc.atual.componentes.length; });
    const real = await pg.evaluate(async (ext) => {
      const dir = await navigator.storage.getDirectory();
      window.showSaveFilePicker = async () => dir.getFileHandle('Real.' + ext, { create: true });
      FW.doc.arquivo = null;
      await FW.arquivos.salvar(true);
      const f = await (await dir.getFileHandle('Real.' + ext)).getFile();
      let obj = null; try { obj = JSON.parse(await f.text()); } catch (e) { /* inválido */ }
      return { tam: f.size, formato: obj && obj.formato, comps: obj && obj.componentes && obj.componentes.length, guardou: !!FW.doc.arquivo, nome: FW.doc.nome };
    }, ext);
    ok(real.tam > 200 && real.formato === 'fluidweb' && real.comps === esperados, 'gravação real: ' + real.tam + ' bytes, formato ' + real.formato + ', ' + real.comps + ' componentes');
    ok(real.guardou && real.nome === 'Real', 'depois de salvar, o programa guarda o arquivo (nome "' + real.nome + '") para o próximo Ctrl+S');
    const re2 = await pg.evaluate(async (ext) => {
      FW.editor.inserir('valvula', 0, 0, {});
      await FW.arquivos.salvar(false); // Ctrl+S: reescreve o mesmo arquivo, sem abrir o seletor
      const dir = await navigator.storage.getDirectory();
      const f = await (await dir.getFileHandle('Real.' + ext)).getFile();
      return JSON.parse(await f.text()).componentes.length;
    }, ext);
    ok(re2 === esperados + 1, 'Ctrl+S reescreve o mesmo arquivo com a alteração (' + re2 + ' componentes)');
    ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
    await pg.context().close();
  }
  srv.close();
  await b.close();
  console.log(falhas ? '\n' + falhas + ' falha(s).' : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
