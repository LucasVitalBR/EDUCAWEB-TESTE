/* Círculo verde do vínculo em TODOS os acionamentos (rolete, came, rolete escamoteável, rolete servopilotado, solenoide,
 * proporcional e pilotado), nas duas edições, passando o mouse no círculo da válvula e no do cilindro/bobina.
 * Uso: cd tests && node vinculo-todos.js   (capturas em tests/saida/vinculo-todos-*.png)
 */
const { chromium } = require('playwright-core');
const path = require('path');
const { pathToFileURL } = require('url');
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FALHA ') + m); if (!c) falhas++; };
const VERDE = /rgb\(31, 208, 31\)/;
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  for (const pasta of ['PneumaticaWEB', 'HidraulicaWEB']) {
    console.log('\n[' + pasta + ']');
    const pg = await b.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
    const erros = [];
    pg.on('pageerror', (e) => erros.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await pg.goto(pathToFileURL(path.resolve(__dirname, '..', '..', pasta, 'index.html')).href);
    await pg.waitForSelector('.fw-tile');
    await pg.click('.fw-tile');
    await pg.waitForSelector('.fw-svg');
    const casos = [
      ['rolete', 'mec'], ['came', 'mec'], ['gatilho', 'mec'], ['roleteServo', 'mec'],
      ['solenoide', 'sol'], ['solenoideProporcional', 'sol'], ['solenoidePilotado', 'sol'],
    ];
    for (const lado of ['esq', 'dir']) {
      for (const [acion, tipo] of casos) {
        await pg.evaluate(([acion, tipo, lado]) => {
          FW.sim.parar();
          FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
          const ins = (t, props, x, y) => { const c = FW.editor.inserir(t, 0, 0, props); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c; };
          const props = { vias: '3', posicoes: '2', normal: 'NF', [lado]: acion, [lado === 'esq' ? 'molaDir' : 'molaEsq']: true, [lado === 'esq' ? 'marcaEsq' : 'marcaDir']: tipo === 'mec' ? '1S1' : 'Y1' };
          ins('valvula', props, 110, 110);
          if (tipo === 'mec') ins('cilindroDA', { marcas: '1S1=20' }, 110, 50);
          else { const bo = ins('bobina', { funcao: 'solenoide' }, 40, 100); FW.doc.mudar((d) => { d.componentes.find((q) => q.id === bo.id).des = 'Y1'; }); }
          FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
        }, [acion, tipo, lado]);
        await pg.mouse.move(5, 5);
        await pg.waitForTimeout(150);
        const nome = `${acion} (${lado})`;
        const feitos = await pg.$$eval('.fw-comps .fw-realce.is-feito', (l) => l.length);
        const esperadoFeitos = tipo === 'mec' ? 2 : 1;
        if (feitos !== esperadoFeitos) { ok(false, `${nome}: vínculo reconhecido em ${feitos} círculo(s), esperado ${esperadoFeitos}`); continue; }
        // círculo da válvula
        const cv = (await pg.$$('.fw-comps .fw-comp[data-tipo="valvula"] .fw-acion'))[0];
        if (!cv) { ok(false, `${nome}: a válvula não tem círculo clicável`); continue; }
        const bv = await cv.boundingBox();
        await pg.mouse.move(bv.x + bv.width / 2, bv.y + bv.height / 2);
        await pg.waitForTimeout(120);
        const v1 = await pg.$$eval('.fw-comps .fw-realce.is-par', (l) => l.map((e) => getComputedStyle(e).fill));
        const cinza = await cv.evaluate((e) => getComputedStyle(e).fill);
        ok(v1.length === esperadoFeitos && v1.every((f) => VERDE.test(f)) && /rgba\(0, 0, 0, 0\)|transparent/.test(cinza), `${nome}: mouse no círculo da válvula → verde em ${v1.length}/${esperadoFeitos} (cinza do clique: ${cinza})`);
        if (acion === 'rolete' && lado === 'esq') await pg.screenshot({ path: path.join(__dirname, 'saida', `vinculo-todos-${pasta}.png`), clip: { x: Math.max(0, bv.x - 160), y: Math.max(0, bv.y - 200), width: 420, height: 320 } });
        await pg.mouse.move(5, 5);
        await pg.waitForTimeout(100);
        // círculo do cilindro (só nos mecânicos)
        if (tipo === 'mec') {
          const cc = (await pg.$$('.fw-comps .fw-acion[data-sensores]'))[0];
          const bc = await cc.boundingBox();
          await pg.mouse.move(bc.x + bc.width / 2, bc.y + bc.height / 2);
          await pg.waitForTimeout(120);
          const v2 = await pg.$$eval('.fw-comps .fw-realce.is-par', (l) => l.map((e) => getComputedStyle(e).fill));
          ok(v2.length === 2 && v2.every((f) => VERDE.test(f)), `${nome}: mouse no círculo do cilindro → verde em ${v2.length}/2`);
          await pg.mouse.move(5, 5);
        }
      }
    }
    // demais válvulas com solenoide (proporcionais): mesmo padrão — nome em retângulo, círculo verde no mouse, vínculo com a bobina
    const prop = [['valvulaProporcional', { solenoides: '1' }], ['valvulaProporcional', { solenoides: '2', marcaDir: 'Y2' }], ['estrangulProporcional', {}], ['limitadoraProporcional', {}], ['redutoraProporcional', {}], ['bombaProporcional', {}]];
    for (const [tipoComp, props] of prop) {
      const existe = await pg.evaluate((t) => { const d = FW.biblioteca.def(t); return !!d && d.edicoes.includes(FW.edicao); }, tipoComp);
      if (!existe) continue;
      const nome = tipoComp + (props.solenoides === '2' ? ' (2 solenoides)' : '');
      const n = await pg.evaluate(([tipoComp, props]) => {
        FW.sim.parar();
        FW.doc.mudar((d) => { d.componentes = []; d.linhas = []; });
        const ins = (t, p, x, y) => { const c = FW.editor.inserir(t, 0, 0, p); FW.doc.mudar((d) => { const k = d.componentes.find((q) => q.id === c.id); k.x = x; k.y = y; }); return c; };
        ins(tipoComp, Object.assign({ marca: 'Y1' }, props), 110, 100);
        const bo = ins('bobina', { funcao: 'solenoide' }, 40, 100);
        FW.doc.mudar((d) => { d.componentes.find((q) => q.id === bo.id).des = 'Y1'; });
        if (props.solenoides === '2') { const b2 = ins('bobina', { funcao: 'solenoide' }, 40, 140); FW.doc.mudar((d) => { d.componentes.find((q) => q.id === b2.id).des = 'Y2'; }); }
        FW.editor.zoomTudo && FW.editor.zoomTudo(); FW.editor.limparSelecao && FW.editor.limparSelecao();
        return document.querySelectorAll('.fw-comps .fw-realce').length;
      }, [tipoComp, props]);
      await pg.mouse.move(5, 5);
      await pg.waitForTimeout(150);
      const esperado = props.solenoides === '2' ? 2 : 1;
      const feitos = await pg.$$eval('.fw-comps .fw-realce.is-feito', (l) => l.length);
      const retangulos = await pg.$$eval('.fw-comps .fw-comp[data-tipo="' + tipoComp + '"] rect', (l) => l.length);
      ok(n === esperado && feitos === esperado, `${nome}: ${n} círculo(s) de vínculo, ${feitos} reconhecido(s) com a bobina (esperado ${esperado})`);
      ok(retangulos >= 1 + esperado, `${nome}: nome do solenoide em retângulo (${retangulos} retângulos)`);
      const cs = await pg.$$('.fw-comps .fw-comp[data-tipo="' + tipoComp + '"] .fw-acion');
      for (let i = 0; i < cs.length; i++) {
        const bb = await cs[i].boundingBox();
        await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await pg.waitForTimeout(100);
        const verde = await pg.$$eval('.fw-comps .fw-realce.is-par', (l) => l.map((e) => getComputedStyle(e).fill));
        ok(verde.length === 1 && VERDE.test(verde[0]), `${nome}: mouse no círculo ${i + 1} → verde`);
        await pg.mouse.move(5, 5);
        await pg.waitForTimeout(80);
      }
    }
    ok(!erros.length, 'console sem erros' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
    await pg.close();
  }
  await b.close();
  console.log(falhas ? '\n' + falhas + ' falha(s).' : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
