/* Leituras da simulação (x bar, l/min, rpm, ar armazenado): nenhuma pode cobrir traço do desenho, linha, número de conexão,
 * identificação nem outra leitura. A medida é feita no desenho real (caixa do texto × pontos de todos os traços da folha),
 * sem usar o posicionador. Cenário do print do Lucas (reservatório + manômetro lado a lado) e todos os exemplos em simulação.
 * Uso: cd tests && node leituras.js   (captura em tests/saida/leituras.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };

/** Roda dentro da página: devolve as leituras que encostam em algo. */
const medir = () => {
  const svg = document.querySelector('.fw-svg');
  const sel = '.fw-comps path,.fw-comps line,.fw-comps polyline,.fw-comps polygon,.fw-comps circle,.fw-comps rect,.fw-comps ellipse,.fw-linhas .fw-linha';
  const pontos = [];
  for (const el of svg.querySelectorAll(sel)) {
    const cls = el.getAttribute('class') || '';
    if (/fw-hit|fw-acion|fw-realce|fw-linha-hit|fw-porta/.test(cls) || el.closest('.fw-linha-hit')) continue;
    const m = el.getScreenCTM();
    if (!m) continue;
    let L = 0;
    try { L = el.getTotalLength(); } catch (e) { continue; }
    const passos = Math.min(500, Math.max(2, Math.ceil(L / 0.4)));
    for (let i = 0; i <= passos; i++) { const q = el.getPointAtLength((L * i) / passos); pontos.push([m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f, el]); }
  }
  const textos = [...svg.querySelectorAll('.fw-leitura')].map((t) => ({ t, r: t.getBoundingClientRect() }));
  const outros = [...svg.querySelectorAll('.fw-rotporta,.fw-des')].map((t) => t.getBoundingClientRect());
  const ruins = [];
  textos.forEach(({ t, r }, i) => {
    // encolhe 8% de cada lado: o retângulo do texto inclui um respiro em volta das letras
    const mx = r.width * 0.04, my = r.height * 0.12;
    const b = [r.left + mx, r.top + my, r.right - mx, r.bottom - my];
    const dentro = pontos.filter(([x, y]) => x > b[0] && x < b[2] && y > b[1] && y < b[3]).length;
    const cruza = (o) => b[0] < o.right && o.left < b[2] && b[1] < o.bottom && o.top < b[3];
    const comOutra = textos.some((o, j) => j !== i && b[0] < o.r.right && o.r.left < b[2] && b[1] < o.r.bottom && o.r.top < b[3]);
    const comNumero = outros.some(cruza);
    if (dentro || comOutra || comNumero) ruins.push(`"${t.textContent}" (traços: ${dentro}${comOutra ? ', outra leitura' : ''}${comNumero ? ', número/identificação' : ''})`);
  });
  return { total: textos.length, ruins };
};

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const pg = await b.newPage({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 });
  const erros = [];
  pg.on('pageerror', (e) => erros.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', 'PneumaticaWEB', 'index.html')).href);
  await pg.waitForSelector('.fw-tile');
  await pg.click('.fw-tile');
  await pg.waitForSelector('.fw-svg');

  // cenário do print: reservatório (leitura com o ar armazenado) e manômetro na mesma linha, perto um do outro
  await pg.evaluate(() => {
    FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
    const ins = (t, p, x, y) => { const c = FW.editor.inserir(t, 0, 0, p); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c.id; };
    const f = ins('fonte', { pressao: 6 }, 40, 110), u = ins('conservacao', { pressao: 4.43 }, 90, 110), j1 = ins('juncao', {}, 130, 110);
    const rs = ins('acumulador', { volume: 5 }, 130, 85), j2 = ins('juncao', {}, 130, 100), m = ins('manometro', {}, 150, 100), j3 = ins('juncao', {}, 150, 110);
    const lig = (a, pa, b2, pb) => FW.doc.mudar((d) => d.linhas.push({ id: FW.util.novoId('l'), a: { c: a, p: pa }, b: { c: b2, p: pb }, tipo: 'trabalho' }));
    lig(f, 'P', u, 'P'); lig(u, 'A', j1, 'J'); lig(j1, 'J', j2, 'J'); lig(j2, 'J', rs, 'P'); lig(j1, 'J', j3, 'J'); lig(j3, 'J', m, 'P');
    FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
    FW.sim.iniciar(); FW.sim.avancar(4);
  });
  await pg.waitForTimeout(300);
  const r0 = await pg.evaluate(medir);
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'leituras.png') });
  ok(r0.total >= 3, `o cenário do print tem ${r0.total} leituras`);
  ok(r0.ruins.length === 0, 'reservatório + manômetro + unidade: nenhuma leitura encosta em nada' + (r0.ruins.length ? ': ' + r0.ruins.join(' | ') : ''));
  await pg.evaluate(() => FW.sim.parar());

  // todos os exemplos das duas edições, em simulação
  for (const [pasta] of [['PneumaticaWEB'], ['HidraulicaWEB']]) {
    const pe = await b.newPage({ viewport: { width: 1500, height: 950 } });
    pe.on('pageerror', (e) => erros.push(e.message));
    await pe.goto(pathToFileURL(path.resolve(__dirname, '..', '..', pasta, 'index.html')).href);
    await pe.waitForSelector('.fw-tile');
    await pe.click('.fw-tile');
    await pe.waitForSelector('.fw-svg');
    const ids = await pe.evaluate(() => FW.exemplos.lista(FW.edicao).map((e) => e.id));
    let total = 0;
    const todas = [];
    for (const id of ids) {
      await pe.evaluate((id) => { FW.sim.parar(); FW.exemplos.abrir(id); FW.editor.zoomFolha(); FW.sim.iniciar(); FW.sim.avancar(1.5); }, id);
      await pe.waitForTimeout(120);
      const r = await pe.evaluate(medir);
      total += r.total;
      for (const x of r.ruins) todas.push(id + ': ' + x);
    }
    await pe.evaluate(() => FW.sim.parar());
    console.log(`\n[${pasta}] ${ids.length} exemplos, ${total} leituras conferidas`);
    for (const x of todas.slice(0, 20)) console.log('    com colisão: ' + x);
    ok(todas.length === 0, 'nos exemplos em simulação, nenhuma leitura encosta em nada (' + todas.length + ' casos)');
    await pe.close();
  }
  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? '\n' + falhas + ' falha(s).' : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
