/* Diagrama funcional (trajeto-passo montado à mão).
 *
 * É um objeto da folha (biblioteca > Diagramas). Dois cliques abrem o editor:
 *   linhas      uma por componente: identificação (texto 1), descrição (texto 2), número de estados, rótulos, estado base, cor
 *   colunas     os passos (VDI 3260); numeração com coluna inicial, número inicial e passo; "=1" no fim do ciclo
 *   curvas      traçadas por cliques nos nós da grade (coluna × estado) de uma linha
 *   elementos   de sinal (botão, fim de curso, sensor, pressostato, temporizador, partida) com a marca
 *   linhas de sinal com seta, ligações E / OU (ramificação) e caixas de texto
 * Coordenadas guardadas na grade: x em colunas, y em linhas (0 = topo da primeira linha), para a figura acompanhar
 * as larguras. Tudo fica em c.props.dados e só vai para o desenho no OK (um passo de desfazer).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const S = FW.sym;
  const B = FW.biblioteca;

  const CAB = 6; // mm: faixa dos números dos passos
  const CORES = ['#1d4f91', '#c0392b', '#1e8449', '#7d3c98', '#b9770e', '#111111'];
  const TIPOS_SINAL = ['botao', 'fimCurso', 'sensor', 'pressostato', 'tempo', 'partida'];
  const FERRAMENTAS = ['selecionar', 'curva', 'elemento', 'texto', 'sinal', 'noE', 'noOu'];
  const r2 = (v) => Math.round(v * 100) / 100;
  const copia = (o) => JSON.parse(JSON.stringify(o));

  function novo() {
    return {
      larg1: 15, larg2: 30, texto2: true, colunas: 8, largCol: 15, altLinha: 15,
      inicio: 0, numero: 1, passo: 1, fechaCiclo: false, grade: true, setas: true,
      linhas: [{ t1: '1A1', t2: '', estados: 2, rotulos: '1,0', base: 0, cor: CORES[0] }],
      curvas: [], sinais: [], nos: [], elementos: [], textos: [],
    };
  }

  /** Completa um diagrama vindo do arquivo (campos que faltam ficam no padrão). */
  function normalizar(d) {
    const p = novo();
    for (const k of Object.keys(p)) if (d[k] === undefined) d[k] = k === 'linhas' ? [] : p[k];
    for (const l of d.linhas) {
      l.estados = Math.max(1, Math.min(6, Math.round(l.estados || 2)));
      if (l.base === undefined) l.base = 0;
      if (!l.cor) l.cor = CORES[0];
      if (l.rotulos === undefined) l.rotulos = l.estados === 2 ? '1,0' : '';
    }
    return d;
  }

  const dadosDe = (c) => normalizar((c.props && c.props.dados) || novo());
  const nEst = (l) => (l ? l.estados : 2);
  /** y (em linhas) do estado k (0 = embaixo) da linha r. */
  const yNivel = (d, r, k) => { const n = nEst(d.linhas[r]); return r + 0.2 + 0.6 * (n > 1 ? 1 - k / (n - 1) : 0.5); };
  const rotulosLinha = (l) => { const a = String(l.rotulos || '').split(',').map((s) => s.trim()); return Array.from({ length: l.estados }, (_, k) => a[l.estados - 1 - k] || ''); };

  function geo(d) {
    const xt = d.larg1 + (d.texto2 ? d.larg2 : 0);
    const W = xt + d.colunas * d.largCol + 5;
    const H = CAB + Math.max(1, d.linhas.length) * d.altLinha;
    return { xt, W, H, X: (c) => xt + c * d.largCol, Y: (r) => CAB + r * d.altLinha };
  }

  /* ---------------- símbolos dos elementos de sinal (IEC 60617, pequenos) ---------------- */
  function simbSinal(tipo, x, y) {
    const L = (a, b, c2, d2, cls) => S.linha(x + a, y + b, x + c2, y + d2, cls);
    switch (tipo) {
      case 'botao': // botão: haste com o cabo em "E" virado
        return L(-1.6, 0, 1.2, 0) + L(-1.6, -1, -1.6, 1) + S.circ(x + 1.8, y, 0.6, 'b');
      case 'fimCurso': // fim de curso: rolete na ponta de um braço
        return L(-1.8, 1.2, 0.6, -0.4) + S.circ(x + 1.2, y - 0.8, 0.8, 'b');
      case 'sensor': // sensor de proximidade: losango
        return S.poli([[x, y - 1.6], [x + 1.6, y], [x, y + 1.6], [x - 1.6, y]], true, 'b') + L(-0.8, 0, 0.8, 0);
      case 'pressostato': // pressostato: quadro com "p"
        return S.ret(x - 1.5, y - 1.5, 3, 3, 'b') + S.texto(x, y, 'p', 2.2);
      case 'tempo': // temporizador: círculo com "t"
        return S.circ(x, y, 1.6, 'b') + S.texto(x, y, 't', 2.2);
      case 'partida': // partida (start): círculo com triângulo
        return S.circ(x, y, 1.6, 'b') + S.poli([[x - 0.5, y - 0.8], [x + 0.8, y], [x - 0.5, y + 0.8]], true, 'f');
      default:
        return S.circ(x, y, 1.2, 'b');
    }
  }

  function seta(x1, y1, x2, y2) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, c = 1.6, w = 0.6;
    return S.poli([[x2, y2], [x2 - ux * c - uy * w, y2 - uy * c + ux * w], [x2 - ux * c + uy * w, y2 - uy * c - ux * w]], true, 'f');
  }

  /** SVG do diagrama em mm (origem no canto de cima, à esquerda).
   *  op.editor: marca cada objeto com data-k e acrescenta áreas de clique; op.sel: objeto selecionado. */
  function svg(d, op) {
    op = op || {};
    const g = geo(d);
    const { xt, W, H, X, Y } = g;
    const fino = ' stroke="#9aa3ae" stroke-width="0.12"';
    let s = S.ret(0, 0, W, H, 'b');
    // grade: linhas dos passos e níveis dos estados
    if (d.grade) {
      for (let c = 0; c <= d.colunas; c++) s += `<line x1="${r2(X(c))}" y1="${CAB}" x2="${r2(X(c))}" y2="${r2(H)}"${fino}/>`;
    }
    d.linhas.forEach((l, r) => {
      const rot = rotulosLinha(l);
      for (let k = 0; k < l.estados; k++) {
        const y = Y(yNivel(d, r, k));
        if (d.grade || k === l.base) s += `<line x1="${r2(xt)}" y1="${r2(y)}" x2="${r2(X(d.colunas))}" y2="${r2(y)}"${k === l.base ? ' stroke="#5b6779" stroke-width="0.2"' : fino}/>`;
        if (rot[k]) s += S.texto(xt - 0.8, y, rot[k], 2, 'end');
      }
      const ym = Y(r + 0.5);
      if (l.t1) s += S.texto(1.2, ym, l.t1, 2.6, 'start');
      if (d.texto2 && l.t2) s += S.texto(d.larg1 + 1.2, ym, l.t2, 2.3, 'start');
      if (r) s += S.linha(0, Y(r), W, Y(r));
    });
    // moldura, cabeçalho, colunas de texto
    s += S.linha(0, CAB, W, CAB) + S.linha(d.larg1, 0, d.larg1, H) + (d.texto2 ? S.linha(xt, 0, xt, H) : '');
    s += S.ret(0, 0, W, H);
    for (let c = Math.max(0, d.inicio); c <= d.colunas; c++) {
      const num = d.numero + (c - d.inicio) * d.passo;
      const txt = d.fechaCiclo && c === d.colunas && c > d.inicio ? num + '=' + d.numero : String(num);
      s += c === 0 ? S.texto(X(c) + 0.8, CAB / 2, txt, 2.5, 'start') : S.texto(X(c), CAB / 2, txt, 2.5);
    }
    const marca = (k, conteudo, hit) => (op.editor ? `<g data-k="${k}"${op.sel === k ? ' class="fd-sel"' : ''}>${hit || ''}${conteudo}</g>` : conteudo);
    const hitPoli = (pts) => `<polyline class="fd-hit" points="${pts.map((p) => r2(p[0]) + ',' + r2(p[1])).join(' ')}"/>`;
    const alcas = (k, pts) => (op.editor && op.sel === k ? pts.map((p, i) => `<rect class="fd-alca" data-v="${i}" x="${r2(p[0] - 0.9)}" y="${r2(p[1] - 0.9)}" width="1.8" height="1.8"/>`).join('') : '');
    // curvas
    d.curvas.forEach((cv, i) => {
      if (cv.l >= d.linhas.length) return;
      const pts = cv.p.map(([c, k]) => [X(c), Y(yNivel(d, cv.l, k))]);
      const cor = (d.linhas[cv.l] || {}).cor || CORES[0];
      const linha = `<polyline points="${pts.map((p) => r2(p[0]) + ',' + r2(p[1])).join(' ')}" stroke="${cor}" stroke-width="0.6" fill="none" stroke-linecap="round"/>`;
      s += marca('curva:' + i, linha + alcas('curva:' + i, pts), op.editor ? hitPoli(pts) : '');
    });
    // linhas de sinal
    d.sinais.forEach((sg, i) => {
      const pts = sg.p.map(([c, y]) => [X(c), Y(y)]);
      if (pts.length < 2) return;
      let t = `<polyline points="${pts.map((p) => r2(p[0]) + ',' + r2(p[1])).join(' ')}" stroke-width="0.25"/>`;
      const n = pts.length;
      if (d.setas && sg.fim !== false) t += seta(pts[n - 2][0], pts[n - 2][1], pts[n - 1][0], pts[n - 1][1]);
      if (d.setas && sg.ini) t += seta(pts[1][0], pts[1][1], pts[0][0], pts[0][1]);
      s += marca('sinal:' + i, t + alcas('sinal:' + i, pts), op.editor ? hitPoli(pts) : '');
    });
    // ligações E / OU
    d.nos.forEach((no, i) => {
      const x = X(no.x), y = Y(no.y);
      const t = no.tipo === 'e' ? S.linha(x - 1.1, y + 1.1, x + 1.1, y - 1.1) + S.linha(x - 0.7, y + 1.5, x + 1.5, y - 0.7) : S.circ(x, y, 0.7, 'f');
      s += marca('no:' + i, t, op.editor ? `<circle class="fd-hit" cx="${r2(x)}" cy="${r2(y)}" r="2"/>` : '');
    });
    // elementos de sinal
    d.elementos.forEach((el, i) => {
      const x = X(el.x), y = Y(el.y);
      const t = simbSinal(el.tipo, x, y) + (el.txt ? S.texto(x + 2.3, y - 2.2, el.txt, 2.2, 'start') : '');
      s += marca('elemento:' + i, t, op.editor ? `<circle class="fd-hit" cx="${r2(x)}" cy="${r2(y)}" r="2.4"/>` : '');
    });
    // textos
    d.textos.forEach((tx, i) => {
      const x = X(tx.x), y = Y(tx.y), tam = tx.tam || 2.6;
      const w = String(tx.txt).length * tam * 0.55 + 1.6, h = tam + 1.2;
      const t = (tx.moldura ? S.ret(x - w / 2, y - h / 2, w, h, 'b') : '') + S.texto(x, y, tx.txt, tam);
      s += marca('texto:' + i, t, op.editor ? `<rect class="fd-hit" x="${r2(x - w / 2)}" y="${r2(y - h / 2)}" width="${r2(w)}" height="${r2(h)}"/>` : '');
    });
    return s;
  }

  /* ================= editor ================= */

  function abrirEditor(id) {
    const c0 = FW.doc.comp(id);
    if (!c0) return;
    let d = copia(dadosDe(c0));
    const hist = [], refeitos = [];
    let ferramenta = 'selecionar', tipoSinal = 'fimCurso', sel = null, zoom = 4;
    let desenho = null; // {lista, i}: curva ou linha de sinal sendo traçada
    let fantasma = null; // ponto sob o mouse (prévia)
    let arrasto = null;

    const corpo = U.el(`<div class="fw-fd">
      <div class="fw-fd-barra"><div class="fw-fd-ferr" role="group"></div><select class="fw-fd-tipo"></select><span class="fw-fd-sep"></span><div class="fw-fd-acoes"></div></div>
      <div class="fw-fd-area"><svg class="fw-fd-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="fw-fd-pop" hidden></div>
      <p class="fw-fd-dica"></p></div>`);
    const svgEl = corpo.querySelector('.fw-fd-svg');
    const area = corpo.querySelector('.fw-fd-area');
    const pop = corpo.querySelector('.fw-fd-pop');
    const dica = corpo.querySelector('.fw-fd-dica');
    const selTipo = corpo.querySelector('.fw-fd-tipo');

    for (const f of FERRAMENTAS) {
      const b = U.el(`<button type="button" class="fw-fd-bt" data-ferr="${f}"></button>`);
      b.textContent = FW.t('fd.f.' + f);
      b.title = FW.t('fd.dica.' + f);
      b.addEventListener('click', () => { terminar(); ferramenta = f; sel = null; atualizar(); });
      corpo.querySelector('.fw-fd-ferr').appendChild(b);
    }
    for (const t of TIPOS_SINAL) { const o = document.createElement('option'); o.value = t; o.textContent = FW.t('fd.sinal.' + t); selTipo.appendChild(o); }
    selTipo.value = tipoSinal;
    selTipo.addEventListener('change', () => { tipoSinal = selTipo.value; if (sel && sel.startsWith('elemento:')) { const el = obj(sel); mexer(() => { el.tipo = tipoSinal; }); } });
    const ACOES = {
      inserirLinha: () => inserirLinha(), apagarLinha: () => apagarLinha(), desfazer: () => desfazer(), refazer: () => refazer(),
      propriedades: () => propriedades(), preencher: () => preencher(),
      zoomMenos: () => { zoom = Math.max(2, zoom / 1.25); desenhar(); }, zoomMais: () => { zoom = Math.min(12, zoom * 1.25); desenhar(); },
    };
    for (const a of Object.keys(ACOES)) {
      const b = U.el(`<button type="button" class="fw-fd-bt" data-acao="${a}"></button>`);
      b.textContent = FW.t('fd.a.' + a);
      b.addEventListener('click', () => { terminar(); ACOES[a](); });
      corpo.querySelector('.fw-fd-acoes').appendChild(b);
    }

    /* ---- estado e desfazer ---- */
    function guardar() { hist.push(JSON.stringify(d)); if (hist.length > 200) hist.shift(); refeitos.length = 0; }
    function mexer(fn) { guardar(); fn(); desenhar(); }
    function desfazer() { if (!hist.length) return; refeitos.push(JSON.stringify(d)); d = JSON.parse(hist.pop()); sel = null; desenho = null; desenhar(); }
    function refazer() { if (!refeitos.length) return; hist.push(JSON.stringify(d)); d = JSON.parse(refeitos.pop()); sel = null; desenhar(); }
    const LISTA = { curva: 'curvas', sinal: 'sinais', no: 'nos', elemento: 'elementos', texto: 'textos' };
    const obj = (k) => { if (!k) return null; const [t, i] = k.split(':'); return d[LISTA[t]][+i]; };

    /* ---- coordenadas ---- */
    function mm(e) {
      const pt = svgEl.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      const q = pt.matrixTransform(svgEl.getScreenCTM().inverse());
      return { x: q.x, y: q.y };
    }
    function grade(e) {
      const g = geo(d), p = mm(e);
      return { col: (p.x - g.xt) / d.largCol, lin: (p.y - CAB) / d.altLinha, x: p.x, y: p.y };
    }
    const lim = (v, a, b) => Math.max(a, Math.min(b, v));
    const arred = (v, q) => Math.round(v / q) * q;
    /** Nó da curva: coluna em meio passo e o estado mais perto, dentro da linha r (ou da linha sob o mouse). */
    function noCurva(e, r) {
      const p = grade(e);
      if (r === undefined) r = lim(Math.floor(p.lin), 0, d.linhas.length - 1);
      const n = nEst(d.linhas[r]);
      let k = 0, melhor = Infinity;
      for (let j = 0; j < n; j++) { const dd = Math.abs(yNivel(d, r, j) - p.lin); if (dd < melhor) { melhor = dd; k = j; } }
      return { r, col: lim(arred(p.col, 0.5), 0, d.colunas), k };
    }
    /** Ponto livre: coluna em quarto de passo; y em décimos de linha, puxado para o nível de estado mais perto. */
    function pontoLivre(e, dentro) {
      const p = grade(e);
      let col = arred(p.col, 0.25);
      if (dentro) col = lim(col, 0, d.colunas);
      let y = lim(arred(p.lin, 0.1), -CAB / d.altLinha + 0.1, Math.max(1, d.linhas.length));
      const r = Math.floor(p.lin);
      if (r >= 0 && r < d.linhas.length) for (let k = 0; k < nEst(d.linhas[r]); k++) { const yk = yNivel(d, r, k); if (Math.abs(yk - p.lin) < 0.08) y = yk; }
      return { col: r2(col), y: Math.round(y * 1000) / 1000 };
    }

    /* ---- desenho ---- */
    function desenhar() {
      const g = geo(d);
      const m = 3;
      svgEl.setAttribute('viewBox', `${-m} ${-m} ${g.W + 2 * m} ${g.H + 2 * m}`);
      svgEl.setAttribute('width', Math.round((g.W + 2 * m) * zoom));
      svgEl.setAttribute('height', Math.round((g.H + 2 * m) * zoom));
      let extra = '';
      if (fantasma) {
        const { X, Y } = g;
        extra += `<circle class="fd-fant" cx="${r2(X(fantasma.col))}" cy="${r2(Y(fantasma.y))}" r="0.8"/>`;
        if (desenho) {
          const o = d[desenho.lista][desenho.i];
          const u = o.p[o.p.length - 1];
          const uy = desenho.lista === 'curvas' ? yNivel(d, o.l, u[1]) : u[1];
          extra += `<line class="fd-fant-l" x1="${r2(X(u[0]))}" y1="${r2(Y(uy))}" x2="${r2(X(fantasma.col))}" y2="${r2(Y(fantasma.y))}"/>`;
        }
      }
      svgEl.innerHTML = `<g class="fw-sym">${svg(d, { editor: true, sel })}</g>${extra}`;
      corpo.querySelectorAll('[data-ferr]').forEach((b) => b.classList.toggle('is-on', b.dataset.ferr === ferramenta));
      corpo.querySelector('[data-acao="desfazer"]').disabled = !hist.length;
      corpo.querySelector('[data-acao="refazer"]').disabled = !refeitos.length;
      selTipo.hidden = !(ferramenta === 'elemento' || (sel && sel.startsWith('elemento:')));
      if (sel && sel.startsWith('elemento:')) selTipo.value = obj(sel).tipo;
      else selTipo.value = tipoSinal;
    }
    function atualizar() { fantasma = null; dica.textContent = FW.t('fd.dica.' + ferramenta); desenhar(); }

    /** Termina a curva ou linha de sinal em andamento (descarta se tem um ponto só). */
    function terminar() {
      if (!desenho) return;
      const o = d[desenho.lista][desenho.i];
      if (!o || o.p.length < 2) d[desenho.lista].splice(desenho.i, 1);
      desenho = null; fantasma = null;
      desenhar();
    }

    /* ---- mouse ---- */
    // dois cliques medidos aqui: o desenho é refeito a cada clique e o dblclick do navegador se perde
    let ultimo = null;
    svgEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const t = performance.now();
      const duplo = ultimo && t - ultimo.t < 450 && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 6;
      ultimo = duplo ? null : { t, x: e.clientX, y: e.clientY };
      if (duplo) { duploClique(e); return; }
      fecharPop();
      if (ferramenta === 'curva') {
        const n = noCurva(e, desenho ? d.curvas[desenho.i].l : undefined);
        if (!d.linhas.length) return;
        if (!desenho) { guardar(); d.curvas.push({ l: n.r, p: [[n.col, n.k]] }); desenho = { lista: 'curvas', i: d.curvas.length - 1 }; }
        else { const o = d.curvas[desenho.i], u = o.p[o.p.length - 1]; if (u[0] !== n.col || u[1] !== n.k) o.p.push([n.col, n.k]); }
        desenhar();
        return;
      }
      if (ferramenta === 'sinal') {
        const p = pontoLivre(e, true);
        if (!desenho) { guardar(); d.sinais.push({ p: [[p.col, p.y]] }); desenho = { lista: 'sinais', i: d.sinais.length - 1 }; }
        else { const o = d.sinais[desenho.i], u = o.p[o.p.length - 1]; if (u[0] !== p.col || u[1] !== p.y) o.p.push([p.col, p.y]); }
        desenhar();
        return;
      }
      if (ferramenta === 'elemento') {
        const p = pontoLivre(e, true);
        mexer(() => { d.elementos.push({ tipo: tipoSinal, x: p.col, y: p.y, txt: '' }); sel = 'elemento:' + (d.elementos.length - 1); });
        editarElemento(sel);
        return;
      }
      if (ferramenta === 'noE' || ferramenta === 'noOu') {
        const p = pontoLivre(e, true);
        mexer(() => d.nos.push({ tipo: ferramenta === 'noE' ? 'e' : 'ou', x: p.col, y: p.y }));
        return;
      }
      if (ferramenta === 'texto') {
        const p = pontoLivre(e, false);
        formulario(FW.t('fd.texto'), [{ chave: 'txt', tipo: 'texto', valor: '' }, { chave: 'moldura', tipo: 'check', valor: false }], (v) => {
          if (!v.txt.trim()) return;
          mexer(() => { d.textos.push({ x: p.col, y: p.y, txt: v.txt.trim(), moldura: v.moldura }); sel = 'texto:' + (d.textos.length - 1); });
        });
        return;
      }
      // selecionar
      const alca = e.target.closest('[data-v]');
      const alvo = e.target.closest('[data-k]');
      if (alca && sel) {
        arrasto = { tipo: 'vertice', k: sel, v: +alca.dataset.v, guardado: false };
      } else if (alvo) {
        sel = alvo.dataset.k;
        arrasto = { tipo: 'objeto', k: sel, ini: grade(e), orig: copia(obj(sel)), guardado: false };
      } else sel = null;
      svgEl.setPointerCapture(e.pointerId);
      desenhar();
    });

    svgEl.addEventListener('pointermove', (e) => {
      if (arrasto) { arrastar(e); return; }
      if (ferramenta === 'curva') { const n = noCurva(e, desenho ? d.curvas[desenho.i].l : undefined); fantasma = d.linhas.length ? { col: n.col, y: yNivel(d, n.r, n.k) } : null; desenhar(); }
      else if (['sinal', 'elemento', 'noE', 'noOu', 'texto'].includes(ferramenta)) { const p = pontoLivre(e, ferramenta !== 'texto'); fantasma = { col: p.col, y: p.y }; desenhar(); }
    });
    svgEl.addEventListener('pointerleave', () => { if (fantasma && !desenho) { fantasma = null; desenhar(); } });
    svgEl.addEventListener('pointerup', () => { arrasto = null; });

    function arrastar(e) {
      const a = arrasto, o = obj(a.k);
      if (!o) return;
      const tipo = a.k.split(':')[0];
      const toque = () => { if (!a.guardado) { guardar(); a.guardado = true; } };
      if (a.tipo === 'vertice') {
        if (tipo === 'curva') { const n = noCurva(e, o.l); if (o.p[a.v][0] === n.col && o.p[a.v][1] === n.k) return; toque(); o.p[a.v] = [n.col, n.k]; }
        else if (tipo === 'sinal') { const p = pontoLivre(e, true); toque(); o.p[a.v] = [p.col, p.y]; }
        desenhar();
        return;
      }
      const p = grade(e);
      const passoX = tipo === 'curva' ? 0.5 : 0.25;
      const dc = arred(p.col - a.ini.col, passoX), dl = tipo === 'curva' ? 0 : arred(p.lin - a.ini.lin, 0.1);
      if (!dc && !dl && !a.guardado) return;
      toque();
      const or = a.orig;
      if (or.p) o.p = or.p.map(([x, y]) => [r2(x + dc), tipo === 'curva' ? y : Math.round((y + dl) * 1000) / 1000]);
      else { o.x = r2(or.x + dc); o.y = Math.round((or.y + dl) * 1000) / 1000; }
      desenhar();
    }

    function duploClique(e) {
      if (ferramenta === 'curva' || ferramenta === 'sinal') { terminar(); return; }
      if (ferramenta !== 'selecionar') return;
      const alvo = e.target.closest('[data-k]');
      if (alvo) {
        const k = alvo.dataset.k;
        if (k.startsWith('elemento:')) editarElemento(k);
        else if (k.startsWith('texto:')) editarTexto(k);
        else if (k.startsWith('sinal:')) editarSinal(k);
        else if (k.startsWith('curva:')) editarLinha(obj(k).l);
        return;
      }
      const p = grade(e);
      if (p.y < CAB) { propriedades(); return; }
      const r = Math.floor(p.lin);
      if (r >= 0 && r < d.linhas.length) editarLinha(r);
    }
    svgEl.addEventListener('contextmenu', (e) => { if (desenho) { e.preventDefault(); terminar(); } });

    /* ---- formulários (dentro do editor) ---- */
    function fecharPop() { pop.hidden = true; pop.innerHTML = ''; }
    /** campos: [{chave, tipo: texto|numero|check|select|cor, valor, min, max, passo, opcoes: [[valor, rótulo]]}] */
    function formulario(titulo, campos, aoOk) {
      pop.innerHTML = '';
      const f = U.el('<form class="fw-fd-form"><strong></strong><div class="fw-fd-campos"></div><div class="fw-fd-pe"><button type="button" class="fw-btn" data-x></button><button type="submit" class="fw-btn fw-btn-primario"></button></div></form>');
      f.querySelector('strong').textContent = titulo;
      f.querySelector('[data-x]').textContent = FW.t('dlg.cancelar');
      f.querySelector('[type=submit]').textContent = FW.t('dlg.ok');
      const box = f.querySelector('.fw-fd-campos');
      const ins = {};
      for (const c of campos) {
        const lab = U.el(`<label class="fw-fd-campo${c.tipo === 'check' ? ' is-check' : ''}"><span></span></label>`);
        lab.querySelector('span').textContent = FW.t(c.rotulo || 'fd.c.' + c.chave);
        let inp;
        if (c.tipo === 'select') {
          inp = document.createElement('select');
          for (const [v, t] of c.opcoes) { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.appendChild(o); }
          inp.value = String(c.valor);
        } else {
          inp = document.createElement('input');
          inp.type = { texto: 'text', numero: 'number', check: 'checkbox', cor: 'color' }[c.tipo];
          if (c.tipo === 'check') inp.checked = !!c.valor; else inp.value = c.valor;
          if (c.tipo === 'numero') { if (c.min !== undefined) inp.min = c.min; if (c.max !== undefined) inp.max = c.max; inp.step = c.passo || 1; }
        }
        inp.name = c.chave;
        if (c.tipo === 'check') lab.prepend(inp); else lab.appendChild(inp);
        ins[c.chave] = { inp, c };
        box.appendChild(lab);
      }
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = {};
        for (const [k, { inp, c }] of Object.entries(ins)) {
          if (c.tipo === 'check') v[k] = inp.checked;
          else if (c.tipo === 'numero') { let x = parseFloat(String(inp.value).replace(',', '.')); if (!isFinite(x)) x = c.valor; if (c.min !== undefined) x = Math.max(c.min, x); if (c.max !== undefined) x = Math.min(c.max, x); v[k] = x; }
          else v[k] = inp.value;
        }
        fecharPop();
        aoOk(v);
      });
      f.querySelector('[data-x]').addEventListener('click', fecharPop);
      pop.appendChild(f);
      pop.hidden = false;
      const primeiro = f.querySelector('input:not([type=checkbox]), select');
      if (primeiro) { primeiro.focus(); if (primeiro.select) primeiro.select(); }
    }

    function editarLinha(r) {
      const l = d.linhas[r];
      if (!l) return;
      const niveis = rotulosLinha(l).map((t, k) => [k, t || String(k)]);
      formulario(FW.t('fd.linha', { n: r + 1 }), [
        { chave: 't1', tipo: 'texto', valor: l.t1 || '' },
        { chave: 't2', tipo: 'texto', valor: l.t2 || '' },
        { chave: 'estados', tipo: 'numero', valor: l.estados, min: 1, max: 6 },
        { chave: 'rotulos', tipo: 'texto', valor: l.rotulos || '' },
        { chave: 'base', tipo: 'select', valor: l.base, opcoes: niveis },
        { chave: 'cor', tipo: 'cor', valor: l.cor },
      ], (v) => mexer(() => {
        l.t1 = v.t1; l.t2 = v.t2; l.rotulos = v.rotulos; l.cor = v.cor;
        l.estados = Math.round(v.estados);
        l.base = Math.min(+v.base, l.estados - 1);
        for (const cv of d.curvas) if (cv.l === r) cv.p.forEach((p) => { p[1] = Math.min(p[1], l.estados - 1); });
      }));
    }

    function editarElemento(k) {
      const el = obj(k);
      formulario(FW.t('fd.elemento'), [
        { chave: 'tipo', tipo: 'select', valor: el.tipo, opcoes: TIPOS_SINAL.map((t) => [t, FW.t('fd.sinal.' + t)]) },
        { chave: 'txt', tipo: 'texto', valor: el.txt || '' },
      ], (v) => mexer(() => { el.tipo = v.tipo; el.txt = v.txt.trim(); tipoSinal = v.tipo; }));
    }

    function editarTexto(k) {
      const t = obj(k);
      formulario(FW.t('fd.texto'), [{ chave: 'txt', tipo: 'texto', valor: t.txt }, { chave: 'moldura', tipo: 'check', valor: !!t.moldura }],
        (v) => mexer(() => { if (v.txt.trim()) t.txt = v.txt.trim(); t.moldura = v.moldura; }));
    }

    function editarSinal(k) {
      const sg = obj(k);
      formulario(FW.t('fd.sinal'), [{ chave: 'ini', tipo: 'check', valor: !!sg.ini }, { chave: 'fim', tipo: 'check', valor: sg.fim !== false }],
        (v) => mexer(() => { sg.ini = v.ini; sg.fim = v.fim; }));
    }

    function propriedades() {
      formulario(FW.t('fd.props'), [
        { chave: 'larg1', tipo: 'numero', valor: d.larg1, min: 5, max: 80 },
        { chave: 'texto2', tipo: 'check', valor: d.texto2 },
        { chave: 'larg2', tipo: 'numero', valor: d.larg2, min: 5, max: 120 },
        { chave: 'colunas', tipo: 'numero', valor: d.colunas, min: 1, max: 40 },
        { chave: 'largCol', tipo: 'numero', valor: d.largCol, min: 5, max: 40 },
        { chave: 'altLinha', tipo: 'numero', valor: d.altLinha, min: 6, max: 40 },
        { chave: 'inicio', tipo: 'numero', valor: d.inicio, min: 0, max: 40 },
        { chave: 'numero', tipo: 'numero', valor: d.numero, min: 0, max: 999 },
        { chave: 'passo', tipo: 'numero', valor: d.passo, min: 1, max: 99 },
        { chave: 'fechaCiclo', tipo: 'check', valor: d.fechaCiclo },
        { chave: 'grade', tipo: 'check', valor: d.grade },
        { chave: 'setas', tipo: 'check', valor: d.setas },
      ], (v) => mexer(() => {
        Object.assign(d, v);
        d.colunas = Math.round(d.colunas);
        const corta = (x) => Math.min(x, d.colunas);
        for (const cv of d.curvas) cv.p.forEach((p) => { p[0] = corta(p[0]); });
        for (const sg of d.sinais) sg.p.forEach((p) => { p[0] = corta(p[0]); });
        for (const o of [...d.nos, ...d.elementos]) o.x = corta(o.x);
      }));
    }

    /** Desloca o que está abaixo da linha r (inclusive) por dy linhas. */
    function deslocar(r, dy) {
      for (const cv of d.curvas) if (cv.l >= r) cv.l += dy;
      for (const sg of d.sinais) sg.p.forEach((p) => { if (p[1] >= r) p[1] += dy; });
      for (const o of [...d.nos, ...d.elementos, ...d.textos]) if (o.y >= r) o.y += dy;
    }
    /** Linha onde inserir/apagar: a da curva selecionada, senão a última. */
    function linhaAtual() {
      const o = sel && obj(sel);
      if (o && o.l !== undefined) return o.l;
      if (o && o.y !== undefined) return lim(Math.floor(o.y), 0, d.linhas.length - 1);
      return d.linhas.length - 1;
    }
    function inserirLinha() {
      const r = d.linhas.length ? linhaAtual() + 1 : 0;
      mexer(() => {
        deslocar(r, 1);
        const usados = new Set(d.linhas.map((l) => l.t1));
        let n = 1; while (usados.has(n + 'A1')) n++;
        d.linhas.splice(r, 0, { t1: n + 'A1', t2: '', estados: 2, rotulos: '1,0', base: 0, cor: CORES[d.linhas.length % CORES.length] });
        sel = null;
      });
    }
    function apagarLinha() {
      if (!d.linhas.length) return;
      const r = linhaAtual();
      mexer(() => {
        d.curvas = d.curvas.filter((cv) => cv.l !== r);
        d.linhas.splice(r, 1);
        deslocar(r + 1, -1);
        sel = null;
      });
    }

    /** Linhas dos cilindros do circuito; com uma simulação gravada, também as curvas dos passos. */
    function preencher() {
      const dp = FW.diagrama && FW.diagrama.dadosPassos ? FW.diagrama.dadosPassos() : null;
      const cils = FW.doc.atual.componentes.filter((c) => /^cilindro|^oscilador$/.test(c.tipo));
      if (!cils.length && !(dp && dp.cilindros.length)) { dica.textContent = FW.t('fd.semCilindro'); return; }
      mexer(() => {
        d.curvas = []; d.linhas = [];
        const temSim = dp && dp.passos > 1 && dp.cilindros.length;
        const lista = temSim ? dp.cilindros : cils.map((c, k) => ({ rotulo: (c.des || '').trim() || (k + 1) + 'A', nome: FW.t('comp.' + c.tipo + '.nome'), valores: [] }));
        lista.forEach((cl, r) => {
          d.linhas.push({ t1: cl.rotulo, t2: cl.nome || '', estados: 2, rotulos: '1,0', base: 0, cor: CORES[r % CORES.length] });
          const pts = cl.valores.map((v, k) => (v === null ? null : [k, r2(v)])).filter(Boolean);
          if (pts.length > 1) d.curvas.push({ l: r, p: pts });
        });
        if (temSim) { d.colunas = Math.max(1, dp.passos - 1); d.fechaCiclo = !!dp.ciclo; d.inicio = 0; d.numero = 1; d.passo = 1; }
        sel = null;
      });
      dica.textContent = FW.t(dp && dp.passos > 1 ? 'fd.preenchido' : 'fd.preenchidoSemSim');
    }

    function tecla(e) {
      const digitando = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
      if (!pop.hidden) {
        if (e.key === 'Escape') { e.preventDefault(); fecharPop(); return true; }
        if (e.key === 'Enter') return true; // o formulário trata
        return false;
      }
      if (e.key === 'Escape' && desenho) { e.preventDefault(); terminar(); return true; }
      if (e.key === 'Enter' && desenho) { e.preventDefault(); terminar(); return true; }
      if (digitando) return false;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault();
        const [t, i] = sel.split(':');
        mexer(() => { d[LISTA[t]].splice(+i, 1); sel = null; });
        return true;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); desfazer(); return true; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); refazer(); return true; }
      return false;
    }

    const j = FW.janela.criar({
      titulo: FW.t('fd.titulo'),
      corpo,
      tecla,
      aoAplicar: () => {
        terminar();
        FW.editor.mudarComponente(id, (x) => { x.props = x.props || {}; x.props.dados = copia(d); });
      },
    });
    j.classList.add('fw-janela-funcional');
    j.style.left = Math.max(8, (innerWidth - j.offsetWidth) / 2) + 'px';
    j.style.top = Math.max(8, (innerHeight - j.offsetHeight) / 2.4) + 'px';
    const g0 = geo(d);
    zoom = Math.max(3, Math.min(8, (area.clientWidth - 40) / (g0.W + 6)));
    atualizar();
    return j;
  }

  /* ================= componente da biblioteca ================= */
  B.registrar({
    id: 'diagramaFuncional', familia: 'diagramas', prefixo: '',
    caixa: (c) => { const g = geo(dadosDe(c)); return [0, 0, g.W, g.H]; },
    portas: () => [],
    desenhar: (c) => svg(dadosDe(c)),
    props: [{ chave: 'dados', padrao: () => novo() }],
    abrir: (c) => abrirEditor(c.id),
    // miniatura da paleta: diagrama pequeno com dois cilindros
    miniatura: () => {
      const d = novo();
      Object.assign(d, { larg1: 8, texto2: false, colunas: 4, largCol: 8, altLinha: 10 });
      d.linhas = [{ t1: '1A', estados: 2, rotulos: '', base: 0, cor: CORES[0] }, { t1: '2A', estados: 2, rotulos: '', base: 0, cor: CORES[1] }];
      d.curvas = [{ l: 0, p: [[0, 0], [1, 1], [3, 1], [4, 0]] }, { l: 1, p: [[0, 0], [1, 0], [2, 1], [3, 0], [4, 0]] }];
      const g = geo(d);
      return { svg: svg(d), caixa: [0, 0, g.W, g.H] };
    },
  });

  FW.funcional = { novo, normalizar, svg, geo, abrir: abrirEditor };
})();
