/* Ver > Grandezas de estado: durante a simulação mostra
 *   p  pressão em cada conexão dos componentes          tecla P
 *   v  velocidade dos cilindros                         tecla V
 *   F  força dos cilindros (soma das pressões × áreas)  tecla F
 *   O  abertura das estranguladoras (%)                 tecla O
 * cada uma em "nenhuma" ou "todas", com ou sem as unidades. A tecla liga/desliga na hora (só simulando).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const n2 = (v) => Math.round(v * 100) / 100;

  const ITENS = [
    { id: 'p', tecla: 'P' },
    { id: 'v', tecla: 'V' },
    { id: 'F', tecla: 'F' },
    { id: 'O', tecla: 'O' },
  ];
  const G = (FW.grandezas = {
    cfg: Object.assign({ p: false, v: false, F: false, O: false, unidades: true }, U.pref('grandezas', {})),
    ITENS,
  });
  const salvar = () => U.salvarPref('grandezas', G.cfg);
  const algum = () => ITENS.some((i) => G.cfg[i.id]);

  /** Textos das grandezas de um componente (camada de textos da folha, só na simulação). */
  G.svg = function (c, op) {
    if (!op || !op.estado || !algum() || !FW.sim.ativo) return '';
    const def = FW.biblioteca.def(c.tipo);
    if (!def || c.tipo === 'juncao' || def.familia === 'eletrica' || def.familia === 'diagramas' || def.familia === 'desenho') return '';
    const un = G.cfg.unidades;
    let s = '';
    const txt = (x, y, t, anc) => `<text class="fw-grandeza" x="${n2(x)}" y="${n2(y)}" font-size="2.1"${anc ? ` text-anchor="${anc}"` : ''}>${U.esc(t)}</text>`;
    if (G.cfg.p) {
      for (const p of FW.geo.portas(c)) {
        if (p.tipo === 'eletrica') continue;
        const bar = FW.sim.pressao(c.id, p.id);
        const v = FW.unidades.mostrar(bar, 'bar');
        const t = U.num(Math.abs(v) < 0.005 ? 0 : v, Math.abs(v) < 10 ? 2 : 1) + (un ? ' ' + FW.unidades.rotulo('bar') : '');
        // ao lado da ponta da conexão, do lado de fora
        const d = p.dir || 's';
        const dx = d === 'l' ? 1.2 : d === 'o' ? -1.2 : 0.9, dy = d === 'n' ? -1.4 : d === 's' ? 3 : -0.9;
        s += txt(p.x + dx, p.y + dy, t, d === 'o' ? 'end' : 'start');
      }
    }
    const e = op.estado[c.id];
    const [x1, , x2, y2] = FW.geo.caixa(c);
    let y = y2 + 3.2;
    if (/^cilindro/.test(c.tipo) && e) {
      if (G.cfg.v && e.v !== undefined) { s += txt((x1 + x2) / 2, y, 'v = ' + U.num(Math.abs(e.v) < 5e-4 ? 0 : e.v, 2) + (un ? ' m/s' : ''), 'middle'); y += 2.8; }
      if (G.cfg.F && e.F !== undefined) s += txt((x1 + x2) / 2, y, 'F = ' + U.num(Math.abs(e.F) < 0.5 ? 0 : e.F, 0) + (un ? ' N' : ''), 'middle');
    }
    if (G.cfg.O && /estrang|reguladora/.test(c.tipo)) {
      const a = Number(FW.biblioteca.prop(c, 'abertura'));
      if (isFinite(a)) s += txt((x1 + x2) / 2, y, U.num(a, 0) + (un ? ' %' : ''), 'middle');
    }
    return s;
  };

  /** Tecla na simulação: liga/desliga a grandeza dela. true se tratou. */
  G.tecla = function (k) {
    const it = ITENS.find((i) => i.tecla === String(k).toUpperCase());
    if (!it) return false;
    G.cfg[it.id] = !G.cfg[it.id];
    salvar();
    FW.emit('dica', FW.t('gr.' + it.id) + ': ' + FW.t(G.cfg[it.id] ? 'gr.todas' : 'gr.nenhuma'));
    if (FW.editor) FW.editor.desenhar();
    return true;
  };

  /** Janela Ver > Grandezas de estado. */
  G.janela = function () {
    const rascunho = Object.assign({}, G.cfg);
    const corpo = U.el(`<div class="fw-gr"><table><thead><tr><th></th><th></th><th></th><th></th></tr></thead><tbody></tbody></table>
      <label class="fw-gr-un"><input type="checkbox"><span></span></label></div>`);
    const ths = corpo.querySelectorAll('th');
    ['', 'gr.nenhuma', 'gr.todas', 'gr.tecla'].forEach((k, i) => { ths[i].textContent = k ? FW.t(k) : ''; });
    const tb = corpo.querySelector('tbody');
    for (const it of ITENS) {
      const tr = U.el(`<tr><td></td><td><input type="radio" name="gr-${it.id}" value="0"></td><td><input type="radio" name="gr-${it.id}" value="1"></td><td class="fw-gr-tecla"></td></tr>`);
      tr.querySelector('td').textContent = FW.t('gr.' + it.id);
      tr.querySelector('.fw-gr-tecla').textContent = it.tecla;
      const [r0, r1] = tr.querySelectorAll('input');
      (rascunho[it.id] ? r1 : r0).checked = true;
      r0.addEventListener('change', () => { rascunho[it.id] = false; });
      r1.addEventListener('change', () => { rascunho[it.id] = true; });
      tb.appendChild(tr);
    }
    const un = corpo.querySelector('.fw-gr-un input');
    corpo.querySelector('.fw-gr-un span').textContent = FW.t('gr.unidades');
    un.checked = rascunho.unidades;
    un.addEventListener('change', () => { rascunho.unidades = un.checked; });
    const j = FW.janela.criar({
      titulo: FW.t('gr.titulo'),
      corpo,
      aoAplicar: () => { Object.assign(G.cfg, rascunho); salvar(); if (FW.editor) FW.editor.desenhar(); },
    });
    j.classList.add('fw-janela-gr');
    return j;
  };
})();
