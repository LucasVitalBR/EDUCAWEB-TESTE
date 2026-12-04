/* Abas arrastáveis (como no ComandoWEB) e velocidade da simulação, pelo mouse.
 * Uso: cd tests && node abas.js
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
  await pg.click('.fw-aba-nova');
  await pg.click('.fw-aba-nova');
  const nomes = () => pg.evaluate(() => FW.abas.nomes());
  const ini = await nomes();
  ok(ini.length === 3, 'três abas: ' + ini.join(', '));

  const caixa = async (i) => (await pg.$$('.fw-aba'))[i].boundingBox();
  // arrasta a primeira para depois da terceira
  let a = await caixa(0), c = await caixa(2);
  await pg.mouse.move(a.x + 20, a.y + a.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(a.x + 60, a.y + a.height / 2, { steps: 4 });
  await pg.mouse.move(c.x + c.width - 5, a.y + a.height / 2, { steps: 8 });
  await pg.mouse.up();
  await pg.waitForTimeout(100);
  let n = await nomes();
  ok(n.join() === [ini[1], ini[2], ini[0]].join(), 'arrastar a 1ª para o fim: ' + n.join(', '));
  const ativa = await pg.evaluate(() => document.querySelector('.fw-aba.is-on .fw-aba-nome').textContent);
  ok(ativa.startsWith(ini[0]), 'a aba arrastada continua ativa');

  // Esc cancela
  a = await caixa(2);
  c = await caixa(0);
  await pg.mouse.move(a.x + 20, a.y + a.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(c.x + 5, a.y + a.height / 2, { steps: 8 });
  await pg.keyboard.press('Escape');
  await pg.mouse.up();
  n = await nomes();
  ok(n.join() === [ini[1], ini[2], ini[0]].join(), 'Esc cancela o arraste');

  // tela dividida pelo botão ao lado das abas
  await pg.click('.fw-aba-dividir');
  let dv = await pg.evaluate(() => ({ on: document.querySelector('.fw-centro.is-dividido') !== null, lado: FW.abas.ladoIndice(), svg: document.querySelectorAll('.fw-lado-folha svg').length }));
  ok(dv.on && dv.lado >= 0 && dv.svg === 1, 'tela dividida: a outra aba aparece ao lado ' + JSON.stringify(dv));
  const antesNome = await pg.evaluate(() => document.querySelector('.fw-aba.is-on .fw-aba-nome').textContent);
  await pg.click('.fw-lado-folha');
  dv = await pg.evaluate(() => ({ ativa: document.querySelector('.fw-aba.is-on .fw-aba-nome').textContent, lado: document.querySelector('.fw-lado-nome').textContent }));
  ok(dv.lado === antesNome && dv.ativa !== antesNome, 'clique no lado leva a edição para lá e a outra vem para o lado ' + JSON.stringify(dv));
  await pg.click('.fw-lado .fw-aba-x');
  ok(await pg.$('.fw-centro.is-dividido') === null, 'fechar a tela dividida');
  // puxar a aba para a metade direita da folha
  const ab = (await pg.$$('.fw-aba'))[0];
  const bx = await ab.boundingBox(), ar = await (await pg.$('.fw-area')).boundingBox();
  await pg.mouse.move(bx.x + 20, bx.y + bx.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(bx.x + 30, bx.y + 60, { steps: 4 });
  await pg.mouse.move(ar.x + ar.width * 0.8, ar.y + ar.height / 2, { steps: 8 });
  const dicaVis = await pg.$('.fw-dica-dividir') !== null;
  await pg.mouse.up();
  dv = await pg.evaluate(() => ({ on: document.querySelector('.fw-centro.is-dividido') !== null, lado: (document.querySelector('.fw-lado-nome') || {}).textContent || '' }));
  ok(dicaVis && dv.on && dv.lado.startsWith(ini[1]), 'aba puxada para a direita da folha abre ao lado ' + JSON.stringify(dv));
  await pg.screenshot({ path: path.join(__dirname, 'saida', 'abas-dividida.png') });
  await pg.evaluate(() => FW.abas.juntar());

  // folhas ligadas: elétrica numa aba, pneumática na outra; S1 → Y1 (numa) → válvula Y1 (na outra) → cilindro avança
  const lig = await pg.evaluate(() => {
    const ELET = ['fonte24', 'fonte0', 'contato', 'bobina'];
    const so = (manter) => FW.doc.mudar((d) => { d.componentes = d.componentes.filter((c) => manter(c)); FW.editor.limparLinhasOrfas(d); });
    FW.abas.nova(); FW.exemplos.abrir('pnEletro'); so((c) => !ELET.includes(c.tipo)); // aba pneumática (no fim)
    const pneu = FW.abas.lista.length - 1;
    FW.exemplos.abrir('pnEletro'); so((c) => ELET.includes(c.tipo)); // aba elétrica (ativa)
    FW.abas.dividir(pneu);
    FW.abas.ligar(true);
    FW.cmd.rodar('iniciar');
    const s1 = FW.doc.atual.componentes.find((c) => c.des === 'S1');
    const cil = FW.abas.lista[FW.abas.ladoIndice()].atual.componentes.find((c) => c.tipo === 'cilindroDA');
    if (!cil) return { erro: FW.abas.ladoIndice() + ' ' + FW.abas.lista.map((a) => a.atual ? a.atual.componentes.map((c) => c.tipo).join(',') : '-').join(' | ') };
    FW.sim.pressionar(s1.id, 0, true);
    FW.sim.avancar(1.5);
    const r = { ligadas: FW.abas.ligadas(), pos: FW.sim.estado[cil.id] && FW.sim.estado[cil.id].pos, vivo: !!document.querySelector('.fw-lado.is-ligada') };
    FW.cmd.rodar('parar');
    FW.abas.juntar();
    return r;
  });
  ok(lig.ligadas && lig.vivo && lig.pos > 0.99, 'folhas ligadas: S1 numa aba avança o cilindro da outra (' + JSON.stringify(lig) + ')');

  // velocidade da simulação: 0,25× e 4×
  await pg.evaluate(() => FW.exemplos.abrir('pnSimples'));
  for (const [v, lo, hi] of [['0.25', 0.12, 0.4], ['4', 2.2, 4.6]]) {
    await pg.selectOption('.fw-vel', v);
    await pg.evaluate(() => FW.cmd.rodar('iniciar'));
    await pg.waitForTimeout(1000);
    const t = await pg.evaluate(() => { const t = FW.sim.t; FW.cmd.rodar('parar'); return t; });
    ok(t > lo && t < hi, `velocidade ${v}×: ${t.toFixed(2)} s de simulação em 1 s`);
  }
  const pref = await pg.evaluate(() => FW.sim.velocidade);
  ok(pref === 4, 'velocidade escolhida fica valendo (' + pref + ')');
  await pg.evaluate(() => FW.cmd.rodar('velocidade.1'));

  ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.');
  process.exit(falhas ? 1 : 0);
})();
