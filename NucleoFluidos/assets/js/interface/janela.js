/* Janela flutuante de configuração, aberta com dois cliques no componente.
 * Prévia do símbolo com a identificação das conexões, abas Configuração (escolha por figuras),
 * Parâmetros e Descrição. Tudo é feito num rascunho; OK aplica de uma vez (um passo de desfazer).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const D = FW.doc;
  const E = FW.editor;
  const S = FW.sym;

  /* ---------- unidades: guarda em bar, mostra na unidade escolhida ---------- */
  const FATOR_PRESSAO = { bar: 1, MPa: 0.1, psi: 14.5038 };
  FW.unidades = {
    pressao: U.pref('unidadePressao', 'bar'),
    mostrar: (v, un) => (un === 'bar' ? v * FATOR_PRESSAO[FW.unidades.pressao] : v),
    guardar: (v, un) => (un === 'bar' ? v / FATOR_PRESSAO[FW.unidades.pressao] : v),
    rotulo: (un) => (un === 'bar' ? FW.unidades.pressao : un),
  };

  const temTexto = (k) => FW.idiomas[FW.idioma][k] !== undefined;
  const n = (v) => Math.round(v * 1000) / 1000;

  /** SVG com viewBox ajustado a uma caixa [x, y, w, h] (mm). */
  function svgCaixa(conteudo, caixa, margem, cls) {
    const [x, y, w, h] = caixa;
    const m = margem === undefined ? 1.5 : margem;
    return `<svg class="${cls || 'fw-fig'}" viewBox="${n(x - m)} ${n(y - m)} ${n(w + 2 * m)} ${n(h + 2 * m)}" aria-hidden="true"><g class="fw-sym">${conteudo}</g></svg>`;
  }

  /** Rótulos das conexões em coordenadas locais (prévia sem girar), com o mesmo posicionador do desenho. */
  function rotulosLocais(def, c) {
    let s = '';
    const ls = FW.rotulos.colocar(Object.assign({}, c, { x: 0, y: 0, rot: 0, espH: false, espV: false }));
    for (const l of ls) s += `<text class="fw-rotporta" x="${n(l.x)}" y="${n(l.y)}" font-size="${l.fs}" text-anchor="middle">${U.esc(l.rotulo)}</text>`;
    for (const p of def.portas(c)) if (p.rotulo) s += `<circle class="fw-porta" cx="${p.x}" cy="${p.y}" r="0.6"/>`;
    return s;
  }

  /* =============================================================
   * Janela base (arrastável)
   * ============================================================= */
  function janela(op) {
    const fundo = U.el('<div class="fw-janela-fundo"></div>');
    const j = U.el(`<div class="fw-janela" role="dialog" aria-modal="true">
      <div class="fw-janela-cab"><span class="fw-janela-tit"></span><button class="fw-iconbtn" data-fechar>${FW.icone('fechar')}</button></div>
      <div class="fw-janela-corpo"></div>
      <div class="fw-janela-pe"><button class="fw-btn" data-cancelar></button><button class="fw-btn fw-btn-primario" data-ok></button></div></div>`);
    j.querySelector('.fw-janela-tit').textContent = op.titulo;
    j.querySelector('[data-cancelar]').textContent = FW.t('dlg.cancelar');
    j.querySelector('[data-ok]').textContent = FW.t('dlg.ok');
    j.querySelector('[data-fechar]').title = FW.t('dlg.fechar');
    j.querySelector('.fw-janela-corpo').appendChild(op.corpo);
    fundo.appendChild(j);
    document.body.appendChild(fundo);

    // centraliza e deixa arrastar pelo título
    const r = j.getBoundingClientRect();
    j.style.left = Math.max(8, (innerWidth - r.width) / 2) + 'px';
    j.style.top = Math.max(8, (innerHeight - r.height) / 2.4) + 'px';
    const cab = j.querySelector('.fw-janela-cab');
    cab.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const x0 = e.clientX - j.offsetLeft, y0 = e.clientY - j.offsetTop;
      cab.setPointerCapture(e.pointerId);
      const mover = (ev) => {
        j.style.left = Math.min(innerWidth - 60, Math.max(-j.offsetWidth + 80, ev.clientX - x0)) + 'px';
        j.style.top = Math.min(innerHeight - 40, Math.max(0, ev.clientY - y0)) + 'px';
      };
      const soltar = () => { cab.removeEventListener('pointermove', mover); cab.removeEventListener('pointerup', soltar); };
      cab.addEventListener('pointermove', mover);
      cab.addEventListener('pointerup', soltar);
    });

    const fechar = (aplicar) => {
      if (aplicar && op.aoAplicar && op.aoAplicar() === false) return;
      document.removeEventListener('keydown', tecla, true);
      fundo.remove();
      if (E.svg) E.svg.focus({ preventScroll: true });
    };
    function tecla(e) {
      if (op.tecla && op.tecla(e)) { e.stopPropagation(); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(false); }
      else if (e.key === 'Enter' && e.target.tagName !== 'SELECT' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.stopPropagation(); fechar(true); }
      else e.stopPropagation(); // atalhos do editor (R, Del…) não valem com a janela aberta
    }
    document.addEventListener('keydown', tecla, true);
    j.querySelector('[data-fechar]').addEventListener('click', () => fechar(false));
    j.querySelector('[data-cancelar]').addEventListener('click', () => fechar(false));
    j.querySelector('[data-ok]').addEventListener('click', () => fechar(true));
    return j;
  }

  /* =============================================================
   * Janela do componente
   * ============================================================= */
  FW.janela = {
    /** Janela flutuante genérica: {titulo, corpo, aoAplicar, tecla(e) → true se tratou}. */
    criar: (op) => janela(op),

    /** op.aba: aba que abre primeiro (config, param, marcas, descricao). */
    componente(id, op) {
      const orig = D.comp(id);
      if (!orig) return;
      const r = U.clonar(orig); // rascunho
      r.props = Object.assign(FW.biblioteca.propsPadrao(r.tipo), r.props || {});
      const def0 = FW.biblioteca.def(r.tipo);
      const corpo = U.el(`<div class="fw-jc">
        <div class="fw-jc-abas" role="tablist"></div>
        <div class="fw-jc-topo"><div class="fw-previa"></div>
          <div class="fw-jc-id"><div class="fw-jc-nome"></div><label class="fw-campo"><span></span><input type="text" maxlength="32"></label></div></div>
        <div class="fw-jc-pagina"></div></div>`);
      const previa = corpo.querySelector('.fw-previa');
      const nome = corpo.querySelector('.fw-jc-nome');
      const abasEl = corpo.querySelector('.fw-jc-abas');
      const pagina = corpo.querySelector('.fw-jc-pagina');
      const inpDes = corpo.querySelector('.fw-jc-id input');
      corpo.querySelector('.fw-jc-id span').textContent = FW.t('props.designacao');
      inpDes.value = r.des || '';
      inpDes.placeholder = FW.t('props.designacao.dica');
      inpDes.addEventListener('input', () => { r.des = inpDes.value.trim(); });
      if (r.tipo === 'juncao') corpo.querySelector('.fw-jc-id .fw-campo').remove();

      const def = () => FW.biblioteca.def(r.tipo);
      const abas = [];
      if (def0.config) abas.push('config');
      if (def0.props.some((p) => (p.unidade !== undefined || p.texto) && p.chave !== 'marcas')) abas.push('param');
      if (def0.props.some((p) => p.chave === 'marcas')) abas.push('marcas');
      abas.push('descricao');
      let aba = op && abas.includes(op.aba) ? op.aba : abas[0];

      function desenharPrevia() {
        const d = def();
        previa.innerHTML = svgCaixa(d.desenhar(r) + '</g><g>' + rotulosLocais(d, r), d.caixa(r), 4, 'fw-previa-svg');
      }

      function desenharTudo() {
        const d = def();
        nome.textContent = d.nome(r);
        if (jan) jan.querySelector('.fw-janela-tit').textContent = d.nome(r);
        desenharPrevia();
        abasEl.innerHTML = '';
        for (const a of abas) {
          const b = U.el(`<button class="fw-jc-aba${a === aba ? ' is-on' : ''}" role="tab"></button>`);
          b.textContent = FW.t('janela.aba.' + a);
          b.dataset.aba = a;
          b.addEventListener('click', () => { aba = a; desenharTudo(); });
          abasEl.appendChild(b);
        }
        pagina.innerHTML = '';
        if (aba === 'config') pagina.appendChild(paginaConfig());
        else if (aba === 'param') pagina.appendChild(paginaParametros());
        else if (aba === 'marcas') pagina.appendChild(paginaMarcas());
        else pagina.appendChild(paginaDescricao());
      }

      function paginaConfig() {
        const box = U.el('<div class="fw-cfg"></div>');
        let ultimo = null;
        for (const g of def().config) {
          if (g.quando && !g.quando(r)) continue;
          if (g.bool) {
            const lab = U.el('<label class="fw-check"><input type="checkbox"><span></span></label>');
            lab.querySelector('span').textContent = FW.t('prop.' + g.chave);
            const cb = lab.querySelector('input');
            cb.checked = FW.biblioteca.prop(r, g.chave) === true;
            cb.addEventListener('change', () => { r.props[g.chave] = cb.checked; desenharTudo(); });
            (ultimo || box).appendChild(lab);
            continue;
          }
          const sec = U.el(`<fieldset class="fw-cfg-grupo${g.largo ? ' fw-cfg-largo' : ''}"><legend></legend><div class="fw-cfg-ops"></div></fieldset>`);
          sec.querySelector('legend').textContent = FW.t('cfg.' + g.chave);
          const ops = sec.querySelector('.fw-cfg-ops');
          const atual = g.atual(r);
          for (const o of g.opcoes) {
            const fig = o.figura(r);
            const rot = temTexto('cfg.' + g.chave + '.' + o.id) ? FW.t('cfg.' + g.chave + '.' + o.id) : o.id;
            const b = U.el(`<button class="fw-cfg-op${o.id === atual ? ' is-on' : ''}" data-op="${U.esc(o.id)}">${svgCaixa(fig.svg, fig.caixa, 1.2)}<span></span></button>`);
            b.querySelector('span').textContent = rot;
            b.title = rot;
            b.addEventListener('click', () => {
              o.aplicar(r);
              r.props = Object.assign(FW.biblioteca.propsPadrao(r.tipo), r.props);
              desenharTudo();
            });
            ops.appendChild(b);
          }
          box.appendChild(sec);
          ultimo = sec;
        }
        return box;
      }

      function paginaParametros() {
        const box = U.el('<div class="fw-params"></div>');
        for (const p of def().props) {
          if (p.quando && !p.quando(r)) continue;
          if (p.texto) {
            // parâmetro de texto (ex.: marca do solenoide Y1 que comanda a válvula)
            const lt = U.el(`<label class="fw-campo fw-campo-linha${p.largo ? ' fw-campo-largo' : ''}"><span></span><span class="fw-num"><input type="text" maxlength="${p.largo ? 200 : 24}"></span></label>`);
            lt.querySelector('span').textContent = FW.t('prop.' + p.chave);
            const it = lt.querySelector('input');
            it.value = FW.biblioteca.prop(r, p.chave) || '';
            it.dataset.chave = p.chave;
            it.addEventListener('input', () => { r.props[p.chave] = it.value.trim(); });
            box.appendChild(lt);
            continue;
          }
          if (p.unidade === undefined) continue;
          const lab = U.el('<label class="fw-campo fw-campo-linha"><span></span><span class="fw-num"><input type="number" step="any"><em></em></span></label>');
          lab.querySelector('span').textContent = FW.t('prop.' + p.chave);
          lab.querySelector('em').textContent = FW.unidades.rotulo(p.unidade);
          const inp = lab.querySelector('input');
          const v = FW.unidades.mostrar(Number(FW.biblioteca.prop(r, p.chave)), p.unidade);
          inp.value = Math.round(v * 10000) / 10000;
          inp.dataset.chave = p.chave;
          if (p.min !== undefined) inp.min = FW.unidades.mostrar(p.min, p.unidade);
          if (p.max !== undefined) inp.max = FW.unidades.mostrar(p.max, p.unidade);
          inp.addEventListener('input', () => {
            let x = Number(String(inp.value).replace(',', '.'));
            if (inp.value === '' || !isFinite(x)) return;
            x = FW.unidades.guardar(x, p.unidade);
            if (p.min !== undefined) x = Math.max(p.min, x);
            if (p.max !== undefined) x = Math.min(p.max, x);
            r.props[p.chave] = x;
          });
          box.appendChild(lab);
        }
        return box;
      }

      /** Marcas de acionamento:
       *  uma linha por marca — nome (o mesmo do fim de curso, sensor ou rolete), início e fim (mm) e o acionador na régua. */
      function paginaMarcas() {
        const B = FW.biblioteca;
        const box = U.el(`<div class="fw-marcas"><p class="fw-marcas-ajuda"></p><table><thead><tr><th></th><th></th><th></th><th></th><th></th></tr></thead><tbody></tbody></table>
          <button type="button" class="fw-btn fw-marcas-mais"></button></div>`);
        box.querySelector('.fw-marcas-ajuda').textContent = FW.t('marcas.ajuda', { curso: B.prop(r, 'curso') });
        const ths = box.querySelectorAll('th');
        ['marcas.marca', 'marcas.inicio', 'marcas.fim', 'marcas.acionador', ''].forEach((k, i) => { ths[i].textContent = k ? FW.t(k) : ''; });
        const corpoT = box.querySelector('tbody');
        const lista = B.lerMarcas(B.prop(r, 'marcas'));
        const vazia = () => ({ rotulo: '', mm: '', fim: '', tipo: 'rolete' });
        const gravar = () => { r.props.marcas = B.escreverMarcas(lista); desenharPrevia(); };
        const numero = (inp) => { const v = Number(String(inp.value).replace(',', '.')); return inp.value === '' || !isFinite(v) ? null : v; };
        function linhas() {
          while (lista.length < 2) lista.push(vazia()); // pelo menos duas linhas prontas, em branco
          corpoT.innerHTML = '';
          lista.forEach((mk, i) => {
            const tr = U.el(`<tr><td><input type="text" maxlength="12"></td><td><input type="number" step="any"></td>
              <td><input type="number" step="any"></td><td><select></select></td><td><button type="button" class="fw-iconbtn">${FW.icone('fechar')}</button></td></tr>`);
            const [iR, iI, iF] = tr.querySelectorAll('input');
            const sel = tr.querySelector('select');
            for (const t of B.ACIONADORES_MARCA) {
              const o = document.createElement('option');
              o.value = t;
              o.textContent = FW.t('marcas.tipo.' + t);
              sel.appendChild(o);
            }
            iR.value = mk.rotulo; iI.value = mk.mm; iF.value = mk.fim; sel.value = mk.tipo;
            iR.addEventListener('input', () => { mk.rotulo = iR.value.trim().replace(/[^A-Za-z0-9._-]/g, ''); gravar(); });
            iI.addEventListener('input', () => {
              const v = numero(iI);
              if (v === null) return;
              if (mk.fim === mk.mm) { mk.fim = v; iF.value = v; } // sem faixa: o fim acompanha o início
              mk.mm = v;
              gravar();
            });
            iF.addEventListener('input', () => { const v = numero(iF); if (v !== null) { mk.fim = v; gravar(); } });
            sel.addEventListener('change', () => { mk.tipo = sel.value; gravar(); });
            const btn = tr.querySelector('button');
            btn.title = FW.t('marcas.remover');
            btn.addEventListener('click', () => { lista.splice(i, 1); gravar(); linhas(); });
            corpoT.appendChild(tr);
          });
        }
        linhas();
        const mais = box.querySelector('.fw-marcas-mais');
        mais.textContent = FW.t('marcas.adicionar');
        mais.addEventListener('click', () => {
          lista.push(vazia());
          gravar();
          linhas();
          const ult = corpoT.querySelector('tr:last-child input');
          if (ult) { ult.focus(); ult.select(); }
        });
        return box;
      }

      function paginaDescricao() {
        const box = U.el('<div class="fw-descr"></div>');
        const rot = { funciona: 'props.comoFunciona', ligar: 'props.ondeLigar', simulacao: 'props.naSimulacao' };
        for (const k of ['funciona', 'ligar', 'simulacao']) {
          const chave = 'comp.' + r.tipo + '.' + k;
          if (!temTexto(chave)) continue;
          const sec = U.el('<section><h4></h4><p></p></section>');
          sec.querySelector('h4').textContent = FW.t(rot[k]);
          sec.querySelector('p').textContent = FW.t(chave);
          box.appendChild(sec);
        }
        return box;
      }

      let jan = null;
      desenharTudo();
      const j = (jan = janela({
        titulo: def0.nome(orig),
        corpo,
        aoAplicar() {
          E.mudarComponente(id, (x) => {
            x.tipo = r.tipo;
            x.des = r.des;
            x.props = r.props;
          });
        },
      }));
      j.classList.add('fw-janela-comp');
      return j;
    },

    /** Linha: só o tipo (trabalho, pilotagem, dreno). */
    linha(id) {
      const l = D.atual.linhas.find((x) => x.id === id);
      if (!l) return;
      let tipo = l.tipo || 'trabalho';
      const corpo = U.el(`<div class="fw-linha-tipos"></div>`);
      for (const t of ['trabalho', 'pilotagem', 'dreno']) {
        const b = U.el(`<label class="fw-radio"><input type="radio" name="fw-tipolinha"><svg viewBox="0 0 40 6"><line class="fw-linha fw-linha-${t}" x1="2" y1="3" x2="38" y2="3"/></svg><span></span></label>`);
        b.querySelector('span').textContent = FW.t('props.linha.' + t);
        const inp = b.querySelector('input');
        inp.checked = t === tipo;
        inp.addEventListener('change', () => { tipo = t; });
        corpo.appendChild(b);
      }
      // traçado arrastado à mão: opção de voltar ao automático
      let automatico = false;
      if (l.pontos && l.pontos.length) {
        const cb = U.el('<label class="fw-check"><input type="checkbox"><span></span></label>');
        cb.querySelector('span').textContent = FW.t('props.linha.automatico');
        cb.querySelector('input').addEventListener('change', (e) => { automatico = e.target.checked; });
        corpo.appendChild(cb);
      }
      janela({ titulo: FW.t('props.linha'), corpo, aoAplicar: () => E.mudarLinha(id, (x) => { x.tipo = tipo; if (automatico) delete x.pontos; }) });
    },

    /** Conexão livre: aberta (escape na pneumática), tampada (bujão) ou com silenciador. */
    conexao(idComp, idPorta) {
      const c = D.comp(idComp);
      if (!c) return;
      const def = FW.biblioteca.def(c.tipo);
      const porta = def && def.portas(c).find((p) => p.id === idPorta);
      if (!porta) return;
      const pneu = D.atual.edicao === 'P';
      const tem = (lista) => !!(c[lista] && c[lista].includes(idPorta));
      let fecho = tem('tampas') ? 'tampa' : tem('silenciadores') ? 'silenciador' : 'aberta';
      const ops = pneu ? ['aberta', 'tampa', 'silenciador'] : ['aberta', 'tampa'];
      const corpo = U.el('<div class="fw-conexao"><p class="fw-conexao-nome"></p><div class="fw-cfg-ops"></div></div>');
      corpo.querySelector('.fw-conexao-nome').textContent = FW.t('conexao.nome', { porta: porta.rotulo || porta.id, comp: c.des || def.nome(c) });
      const figs = corpo.querySelector(".fw-cfg-ops");
      for (const f of ops) {
        // figura: toco de conexão vindo de cima e o fecho na ponta
        let d = S.linha(0, -4, 0, 0);
        if (f === 'tampa') d += S.tampa(0, 0, 0, 1);
        else if (f === 'silenciador') d += S.silenciador(0, 0, 0, 1);
        else if (pneu) d += S.escape(0, 0, 0, 1);
        else d += `<circle class="fw-porta" cx="0" cy="0" r="0.6"/>`;
        const b = U.el(`<button type="button" class="fw-cfg-op" data-op="${f}">${svgCaixa(d, [-4, -4, 8, 12], 1)}<span></span></button>`);
        b.querySelector('span').textContent = FW.t('conexao.' + f);
        b.classList.toggle("is-on", f === fecho);
        b.addEventListener('click', () => { fecho = f; figs.querySelectorAll(".fw-cfg-op").forEach((x) => x.classList.toggle("is-on", x === b)); });
        b.addEventListener('dblclick', () => j.querySelector('[data-ok]').click());
        figs.appendChild(b);
      }
      const ajuda = U.el('<p class="fw-conexao-ajuda"></p>');
      ajuda.textContent = FW.t(pneu ? 'conexao.ajudaP' : 'conexao.ajudaH');
      corpo.appendChild(ajuda);
      const j = janela({
        titulo: FW.t('conexao.titulo'),
        corpo,
        aoAplicar: () => E.mudarComponente(idComp, (x) => {
          for (const lista of ['tampas', 'silenciadores']) {
            const resto = (x[lista] || []).filter((q) => q !== idPorta);
            if ((lista === 'tampas' && fecho === 'tampa') || (lista === 'silenciadores' && fecho === 'silenciador')) resto.push(idPorta);
            if (resto.length) x[lista] = resto; else delete x[lista];
          }
        }),
      });
      j.classList.add('fw-janela-conexao');
      return j;
    },

    /** Abre a janela certa para um id (componente ou linha). */
    abrir(id, op) {
      const c = D.comp(id);
      if (c) {
        const def = FW.biblioteca.def(c.tipo);
        if (def && def.abrirInterno && !(op && op.propriedades)) return def.abrirInterno(c);
        return def && def.abrir ? def.abrir(c) : FW.janela.componente(id, op);
      }
      return FW.janela.linha(id);
    },
  };

  S.svgCaixa = svgCaixa;
})();
