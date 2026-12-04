/* Números das conexões: varre TODOS os componentes (e as variantes da janela de configuração, os prontos da biblioteca e as
 * combinações de corpo × acionamento das válvulas), nas quatro rotações e espelhados, e confere que nenhum número encosta no
 * desenho, nas linhas das conexões, nos círculos das conexões ou em outro número.
 * Uso: cd tests && node rotulos.js [--todas]   (--todas lista também os casos que passam; capturas em tests/saida/rotulos-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const [pasta, ed] of [['HidraulicaWEB', 'H'], ['PneumaticaWEB', 'P']]) {
    console.log('\n[' + pasta + ']');
    const pg = await b.newPage({ viewport: { width: 1400, height: 900 } });
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', pasta, 'index.html')).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    const r = await pg.evaluate((ed) => {
      const B = FW.biblioteca;
      const variantes = [];
      const add = (tipo, props, nome) => variantes.push({ tipo, props: Object.assign(B.propsPadrao(tipo), props || {}), nome });
      for (const d of B.lista(ed)) {
        add(d.id, {}, d.id);
        for (const g of d.config || []) {
          for (const o of g.opcoes || []) {
            if (!o.aplicar) continue;
            const rr = { tipo: d.id, props: B.propsPadrao(d.id) };
            try { o.aplicar(rr); add(d.id, rr.props, d.id + ':' + (g.chave || '') + '=' + o.id); } catch (e) { /* opção que depende do componente */ }
          }
        }
      }
      for (const it of B.itens(ed)) if (it.props) add(it.tipo, it.props, 'pronto:' + it.chave);
      // válvulas: corpos × acionamentos (os dois lados) × segundo acionamento
      const aci = ['nenhum', 'botao', 'alavanca', 'rolete', 'gatilho', 'solenoide', 'solenoideProporcional', 'piloto', 'servopiloto', 'motorEletrico', 'came', 'pedal'];
      const corpos = [];
      for (const vias of ['2', '3', '4', '5', '6', '8']) for (const pos of Number(vias) >= 3 ? ['2', '3'] : ['2']) for (const centro of pos === '3' ? ['fechado', 'tandem', 'aberto', 'flutuante', 'exaustao', 'pressao'] : ['fechado']) for (const normal of Number(vias) <= 3 ? ['NF', 'NA'] : ['NF']) corpos.push({ vias, posicoes: pos, centro, normal });
      for (const c of corpos) for (const e of aci) for (const dd of ['nenhum', 'solenoide', 'piloto', 'rolete']) add('valvula', Object.assign({}, c, { esq: e, dir: dd, molaEsq: e === 'nenhum', molaDir: dd === 'nenhum' }), `valvula ${c.vias}/${c.posicoes}${c.posicoes === '3' ? c.centro : c.normal} esq=${e} dir=${dd}`);
      for (const c of corpos.filter((x, i) => i % 3 === 0)) for (const e of ['solenoide', 'rolete']) for (const e2 of ['piloto', 'solenoide', 'botao']) add('valvula', Object.assign({}, c, { esq: e, esq2: e2, dir: 'piloto', dir2: 'piloto' }), `valvula ${c.vias}/${c.posicoes} esq=${e}+${e2} dir=piloto+piloto`);
      const orientacoes = [[0, false, false], [90, false, false], [180, false, false], [270, false, false], [0, true, false], [0, false, true], [90, true, false]];
      const falhas = [];
      let total = 0;
      let i = 0;
      for (const v of variantes) {
        for (const [rot, eh, ev] of orientacoes) {
          const c = { id: 'v' + i++, tipo: v.tipo, props: v.props, x: 0, y: 0, rot, espH: eh, espV: ev };
          let ls = [];
          try { ls = FW.rotulos.colocar(c); } catch (e) { falhas.push({ nome: v.nome, rot, eh, ev, erro: String(e) }); continue; }
          total++;
          const ruins = ls.filter((l) => l.colisoes > 0);
          if (ruins.length) falhas.push({ nome: v.nome, rot, eh, ev, ruins: ruins.map((l) => l.id + '(' + l.rotulo + ')') });
        }
      }
      return { variantes: variantes.length, total, falhas };
    }, ed);
    console.log(`  ${r.variantes} variantes × orientações = ${r.total} desenhos conferidos`);
    const porNome = {};
    for (const f of r.falhas) (porNome[f.nome] = porNome[f.nome] || []).push(f);
    const nomes = Object.keys(porNome);
    for (const nome of nomes.slice(0, 40)) {
      const f = porNome[nome][0];
      console.log('    com colisão: ' + nome + (f.erro ? ' ERRO ' + f.erro : ' → ' + f.ruins.join(', ')) + `  (${porNome[nome].length} orientações; ex.: rot ${f.rot}${f.eh ? ' espH' : ''}${f.ev ? ' espV' : ''})`);
    }
    if (nomes.length > 40) console.log('    … e mais ' + (nomes.length - 40));
    // circuitos dos exemplos prontos: agora com as linhas desenhadas (as ligadas às conexões e as que passam por perto)
    const ex = await pg.evaluate((ed) => {
      const ruins = [];
      let total = 0;
      for (const e of FW.exemplos.lista(ed)) {
        FW.sim.parar();
        FW.exemplos.abrir(e.id);
        const doc = FW.doc.atual;
        for (const c of doc.componentes) {
          if (c.tipo === 'juncao') continue;
          const ls = FW.rotulos.colocar(c, doc);
          total += ls.length;
          for (const l of ls) if (l.colisoes > 0) ruins.push(e.id + ' · ' + (c.des || c.tipo) + ' · conexão ' + l.id + ' (' + l.rotulo + ')');
        }
      }
      return { total, ruins };
    }, ed);
    console.log(`  ${ex.total} números conferidos nos circuitos dos exemplos`);
    for (const x of ex.ruins.slice(0, 25)) console.log('    com colisão: ' + x);
    if (ex.ruins.length > 25) console.log('    … e mais ' + (ex.ruins.length - 25));
    ok(ex.ruins.length === 0, `nos exemplos, nenhum número encosta em linha nem em símbolo (${ex.ruins.length} casos)`);
    ok(r.falhas.length === 0, `nenhum número encosta em nada (${r.falhas.length} casos com colisão em ${nomes.length} variantes)`);
    ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
    await pg.close();
  }
  await b.close();
  console.log(falhas ? '\n' + falhas + ' falha(s).' : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
