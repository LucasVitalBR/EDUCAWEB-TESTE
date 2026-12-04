/* Objetos de desenho pelo mouse: texto (janela, várias linhas), imagem (arquivo solto na folha e colada),
 * alça de redimensionar mantendo a proporção, retângulo e linha com seta; desfazer.
 * Uso: cd tests && node desenhos.js   (capturas em tests/saida/desenhos-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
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
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');
  ok(await pg.$('.fw-pasta[data-fam="desenho"]') !== null, 'pasta Desenho na biblioteca');

  // texto pelo menu Editar > Inserir texto: a janela abre, duas linhas, negrito
  await pg.evaluate(() => FW.cmd.rodar('inserirTexto'));
  await pg.waitForSelector('.fw-janela-desenho textarea');
  await pg.fill('.fw-janela-desenho textarea', 'Bancada 1');
  await pg.focus('.fw-janela-desenho textarea');
  await pg.keyboard.press('End');
  await pg.keyboard.press('Enter');
  await pg.keyboard.type('Turma A');
  await pg.check('.fw-janela-desenho [name="negrito"]');
  ok(await pg.$('.fw-janela-desenho') !== null, 'Enter no texto quebra a linha (janela continua aberta)');
  await pg.click('.fw-janela-desenho [data-ok]');
  let t = await pg.evaluate(() => FW.doc.atual.componentes.find((c) => c.tipo === 'texto'));
  ok(t && t.props.texto === 'Bancada 1\nTurma A' && t.props.negrito, 'texto com duas linhas e negrito: ' + JSON.stringify(t && t.props.texto));

  // imagem: arquivo PNG solto na folha
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEIGAEACwYB/0p3hHMAAAAASUVORK5CYII=', 'base64');
  const area = await pg.$('.fw-area');
  const box = await area.boundingBox();
  const dt = await pg.evaluateHandle((b64) => {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const d = new DataTransfer();
    d.items.add(new File([u], 'foto.png', { type: 'image/png' }));
    return d;
  }, png.toString('base64'));
  await pg.dispatchEvent('.fw-area', 'drop', { dataTransfer: dt, clientX: box.x + 300, clientY: box.y + 250 });
  await pg.waitForFunction(() => FW.doc.atual.componentes.some((c) => c.tipo === 'imagem'));
  let im = await pg.evaluate(() => FW.doc.atual.componentes.find((c) => c.tipo === 'imagem'));
  ok(im.props.src.startsWith('data:image/png') && Math.abs(im.props.razao - 0.5) < 1e-9, 'imagem solta na folha entra com a proporção do arquivo (' + im.props.larg + ' × ' + im.props.alt + ' mm)');

  // alça de redimensionar: aumenta mantendo a proporção 2:1
  await pg.waitForTimeout(100);
  const alca = await pg.$('.fw-alca-redim');
  ok(!!alca, 'alça no canto da imagem selecionada');
  const ab = await alca.boundingBox();
  await pg.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(ab.x + 120, ab.y + 10, { steps: 6 });
  await pg.mouse.up();
  const im2 = await pg.evaluate((id) => FW.doc.comp(id).props, im.id);
  ok(im2.larg > im.props.larg + 10 && Math.abs(im2.alt - im2.larg * 0.5) < 0.2, `alça aumenta para ${im2.larg} × ${im2.alt} mm (mantém 2:1)`);
  await pg.evaluate(() => FW.doc.desfazer());
  const im3 = await pg.evaluate((id) => FW.doc.comp(id).props, im.id);
  ok(im3.larg === im.props.larg, 'desfazer volta o tamanho');

  // retângulo e linha com seta pela biblioteca, janela pelos dois cliques
  const ret = await pg.evaluate(() => FW.editor.inserirNoMeio('retangulo', { tracejado: true }).id);
  await pg.evaluate((id) => FW.janela.abrir(id), ret);
  await pg.waitForSelector('.fw-janela-desenho');
  await pg.fill('.fw-janela-desenho [name="larg"]', '120');
  await pg.check('.fw-janela-desenho [name="preencher"]');
  await pg.click('.fw-janela-desenho [data-ok]');
  const rp = await pg.evaluate((id) => FW.doc.comp(id).props, ret);
  ok(rp.larg === 120 && rp.preencher && rp.tracejado, 'retângulo 120 mm, tracejado e preenchido');
  const lin = await pg.evaluate(() => FW.editor.inserirNoMeio('linhaDesenho', { setaFim: true }).id);
  ok(await pg.evaluate((id) => document.querySelector(`.fw-comp[data-id="${id}"] polygon`) !== null, lin), 'linha de desenho com seta');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'desenhos-folha.png') });

  // ordem de desenho: o texto (escondido pelo retângulo preenchido) vem para a frente
  await pg.evaluate((id) => { FW.editor.sel = new Set([id]); FW.cmd.rodar('frente'); }, t.id);
  const ultimo = await pg.evaluate(() => { const cs = FW.doc.atual.componentes; return cs[cs.length - 1].tipo; });
  ok(ultimo === 'texto', 'Trazer para a frente põe o texto por cima');
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'desenhos-folha.png') });
  // agrupar (Ctrl+G): um clique seleciona o grupo todo; copiar/colar cria outro grupo; Ctrl+Shift+G desfaz
  const g = await pg.evaluate(([a, b2]) => {
    const E = FW.editor;
    E.sel = new Set([a, b2]); FW.cmd.rodar('agrupar');
    const grp = FW.doc.comp(a).grupo;
    return { grp, igual: grp && FW.doc.comp(b2).grupo === grp };
  }, [ret, lin]);
  ok(g.igual, 'retângulo e linha agrupados (' + g.grp + ')');
  await pg.evaluate(() => { FW.editor.sel = new Set(); FW.editor.desenhar(); });
  const cx = await pg.evaluate((id) => { const r = document.querySelector(`.fw-comp[data-id="${id}"] .fw-hit`).getBoundingClientRect(); return { x: r.x + r.width - 6, y: r.y + r.height - 6 }; }, ret);
  await pg.mouse.click(cx.x, cx.y);
  const selG = await pg.evaluate(([a, b2]) => FW.editor.sel.has(a) && FW.editor.sel.has(b2), [ret, lin]);
  ok(selG, 'um clique no retângulo seleciona o grupo todo');
  const cop = await pg.evaluate(() => { FW.cmd.rodar('copiar'); FW.cmd.rodar('colar'); return [...FW.editor.sel].map((id) => FW.doc.comp(id)).filter(Boolean).map((c) => c.grupo); });
  ok(cop.length === 2 && cop[0] === cop[1] && cop[0] !== g.grp, 'colar o grupo cria um grupo novo');
  await pg.evaluate(() => FW.cmd.rodar('desagrupar'));
  ok(await pg.evaluate(() => [...FW.editor.sel].every((id) => !FW.doc.comp(id) || !FW.doc.comp(id).grupo)), 'desagrupar');

  // salvar/abrir mantém a imagem
  const ida = await pg.evaluate(() => JSON.parse(JSON.stringify(FW.doc.atual)).componentes.filter((c) => ['texto', 'imagem', 'retangulo', 'linhaDesenho'].includes(c.tipo)).length);
  ok(ida === 6, 'os objetos (4 + a cópia do grupo) vão no arquivo');
  // simulação ignora os desenhos
  await pg.evaluate(() => { FW.cmd.rodar('iniciar'); FW.sim.avancar(0.1); FW.cmd.rodar('parar'); });

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
