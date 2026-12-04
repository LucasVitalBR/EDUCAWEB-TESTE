/* Diagrama trajeto-passo (Simular > Diagrama trajeto-passo), painel embaixo da folha.
 *
 * Grava, durante a simulação, o estado dos componentes e desenha uma faixa por componente:
 *   cilindro / oscilador  curso (0 = recuado, 1 = avançado)
 *   válvula               posição (degraus: um nível por quadro)
 *   bobina / lâmpada       ligada / desligada
 *   manômetro             pressão (escala da simulação)
 * Duas vistas:
 *   tempo   eixo horizontal em segundos
 *   passos  VDI 3260 / ISO 1219-2: um passo novo cada vez que um cilindro termina um movimento (chega ao fim do curso);
 *           só os cilindros, ligados por retas de um passo ao outro
 * Nada aqui muda o desenho: os registros vivem só no painel e recomeçam a cada simulação.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;

  const AMOSTRA = 0.02; // s entre registros
  const MAX_REG = 30000;

  const G = (FW.diagrama = {
    visivel: false,
    modo: 'tempo',
    grupos: { cilindros: true, valvulas: true, eletrica: true, pressoes: false },
    reg: [], // [{t, v: {id: valor}}]
    faixas: [], // componentes acompanhados
  });

  let painel = null, svgBox = null, ativoAntes = false;

  /** Faixas: componentes do documento que entram no diagrama, na ordem dos grupos. */
  function montarFaixas() {
    const cs = FW.doc.atual ? FW.doc.atual.componentes : [];
    // sem identificação: pela ISO 1219-2 (1A, 2A… para atuadores; V1, V2… para válvulas)
    const nome = (c, k) => (c.des || '').trim() || (/^(cilindro|oscilador)/.test(c.tipo) ? (k + 1) + 'A' : c.tipo === 'manometro' ? 'P' + (k + 1) : c.tipo === 'valvula' ? 'V' + (k + 1) : FW.t('comp.' + c.tipo + '.nome').slice(0, 10) + ' ' + (k + 1));
    const f = [];
    const add = (lista, tipo) => lista.forEach((c, k) => f.push({ id: c.id, tipo, rotulo: nome(c, k), c }));
    if (G.grupos.cilindros) add(cs.filter((c) => /^cilindro|^oscilador$/.test(c.tipo)), 'curso');
    if (G.grupos.valvulas) {
      add(cs.filter((c) => c.tipo === 'valvula'), 'valvula');
      add(cs.filter((c) => c.tipo === 'sequenciador'), 'binario');
    }
    if (G.grupos.eletrica) add(cs.filter((c) => c.tipo === 'bobina' || c.tipo === 'lampada'), 'binario');
    if (G.grupos.pressoes) add(cs.filter((c) => c.tipo === 'manometro'), 'pressao');
    for (const x of f) if (x.tipo === 'valvula') { const g = FW.biblioteca.geoValvula(x.c); x.nPos = g.nPos; x.normal = g.normal; }
    G.faixas = f;
  }

  /** Valor de um componente no estado atual da simulação (0…1, ou null se não há estado). */
  function valor(fx) {
    const e = FW.sim.estado[fx.id];
    if (!e) return null;
    if (fx.tipo === 'curso') return e.pos !== undefined ? e.pos : e.ang !== undefined ? null : null;
    if (fx.tipo === 'valvula') return e.pos === undefined ? null : fx.nPos > 1 ? 1 - e.pos / (fx.nPos - 1) : 0;
    if (fx.tipo === 'binario') return e.ligado ? 1 : 0;
    if (fx.tipo === 'pressao') return e.p !== undefined ? Math.max(0, Math.min(1, e.p / (e.escala || 1))) : null;
    return null;
  }

  function gravar() {
    if (!FW.sim.ativo) return;
    const t = FW.sim.t;
    const ult = G.reg[G.reg.length - 1];
    if (ult && t - ult.t < AMOSTRA - 1e-9) return;
    if (!G.faixas.length) montarFaixas();
    const v = {};
    for (const fx of G.faixas) v[fx.id] = valor(fx);
    G.reg.push({ t, v });
    if (G.reg.length > MAX_REG) G.reg.splice(0, G.reg.length - MAX_REG);
    if (G.visivel) agendar();
  }

  /** Limites dos passos (VDI 3260): o início e cada instante em que um cilindro termina um movimento
   *  (para ou inverte). Mostra um ciclo: até as posições voltarem às do início (ou no máximo 16 passos). */
  function passos() {
    const cil = G.faixas.filter((f) => f.tipo === 'curso');
    const lim = [];
    let fecha = false;
    if (!G.reg.length) return { cil, lim, fecha };
    lim.push(0);
    const dir = {};
    const inicial = () => cil.map((f) => G.reg[0].v[f.id]);
    for (let i = 1; i < G.reg.length && lim.length < 17; i++) {
      const a = G.reg[i - 1], b = G.reg[i];
      let fim = false;
      for (const f of cil) {
        const va = a.v[f.id], vb = b.v[f.id];
        if (va === null || vb === null || va === undefined || vb === undefined) continue;
        const d = Math.abs(vb - va) > 1e-3 ? Math.sign(vb - va) : 0;
        if (dir[f.id] && d !== dir[f.id]) fim = true; // parou ou inverteu: o movimento terminou em a
        dir[f.id] = d;
      }
      if (fim && i - 1 !== lim[lim.length - 1]) {
        lim.push(i - 1);
        // voltou ao estado do início: fecha o ciclo
        const ini = inicial();
        if (lim.length > 2 && cil.every((f, k) => Math.abs((G.reg[i - 1].v[f.id] || 0) - (ini[k] || 0)) < 0.02)) { fecha = true; break; }
      }
    }
    return { cil, lim, fecha };
  }

  /* ---------------- desenho ---------------- */
  let quadro = 0;
  function agendar() { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; desenhar(); }); }

  /* Estilo único dos dois diagramas (e do diagrama de estado da folha): tabela com coluna da identificação e
   * coluna dos níveis 1/0, grade clara, uma cor forte por componente e linha grossa. */
  const CORES = ['#1f4fd8', '#d32f2f', '#1b8a2e', '#8e44ad', '#e67e22', '#0f8b8d'];
  G.CORES = CORES;
  const ROTL = 58, NIV = 26; // larguras (px): identificação e níveis
  const altura = (fx) => (fx.tipo === 'curso' || fx.tipo === 'pressao' ? 64 : fx.tipo === 'valvula' && fx.nPos > 2 ? 52 : 40);

  /** Período do ciclo (s) pelo primeiro cilindro: tempo entre as duas últimas chegadas ao fim do curso. */
  function periodo(R) {
    const f = G.faixas.find((x) => x.tipo === 'curso');
    if (!f) return 0;
    const subidas = [];
    for (let i = 1; i < R.length; i++) { const a = R[i - 1].v[f.id], b = R[i].v[f.id]; if (a != null && b != null && a < 0.5 && b >= 0.5) subidas.push(R[i].t); }
    return subidas.length >= 2 ? subidas[subidas.length - 1] - subidas[subidas.length - 2] : 0;
  }
  const bonito = (v) => { const p = 10 ** Math.floor(Math.log10(v)); for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p + 1e-12) return m * p; return 10 * p; };

  function desenhar() {
    if (!painel || !G.visivel) return;
    const W = Math.max(320, svgBox.clientWidth - 22);
    const modoPassos = G.modo === 'passos';
    const fxs = modoPassos ? G.faixas.filter((f) => f.tipo === 'curso') : G.faixas;
    if (!fxs.length) {
      svgBox.innerHTML = `<p class="fw-dg-vazio">${U.esc(FW.t(G.faixas.length ? 'diag.semCilindro' : 'diag.vazio'))}</p>`;
      return;
    }
    const topo = 30, M = 10; // cabeçalho e folga das curvas dentro da faixa
    let y = topo;
    const lay = fxs.map((fx, i) => { const h = altura(fx); const r = { fx, top: y, h, ya: y + M, yb: y + h - M, cor: CORES[i % CORES.length] }; y += h; return r; });
    const H = y + 1;
    const xL = 0.5, x0 = ROTL + NIV;
    const R = G.reg;
    // eixo horizontal: passos (colunas iguais) ou tempo (janela que mostra uns três ciclos)
    let X, linhasV = [], fimX;
    if (modoPassos) {
      var pas = passos();
      // colunas de largura fixa; a grade segue vazia até o fim do painel
      const n = Math.max(pas.lim.length, 2);
      const larg = Math.max(56, Math.min(90, (W - 40 - x0) / Math.max(n - 1, 1)));
      const nGrade = Math.max(n, Math.floor((W - 40 - x0) / larg) + 1);
      X = (k) => x0 + 18 + larg * k;
      for (let k = 0; k < nGrade; k++) linhasV.push({ x: X(k), rot: pas.fecha && k === pas.lim.length - 1 ? (k + 1) + ' = 1' : pas.fecha && k >= pas.lim.length ? '' : String(k + 1) });
      fimX = X(nGrade - 1) + 18;
    } else {
      const tFim = R.length ? R[R.length - 1].t : 0;
      const per = periodo(R);
      const dur = per > 0 ? Math.min(30, Math.max(1, per * 3)) : Math.max(2, Math.min(30, bonito(Math.max(tFim, 2))));
      var tIni = Math.max(0, tFim - dur);
      fimX = W - 12;
      X = (t) => x0 + 8 + ((fimX - x0 - 8) * (t - tIni)) / dur;
      const passo = bonito(dur / 10);
      for (let t = Math.ceil(tIni / passo - 1e-9) * passo; t <= tIni + dur + 1e-9; t += passo) {
        const x = X(t);
        linhasV.push({ x, rot: x - x0 < 16 || fimX - x < 14 ? '' : String(Number((Math.round(t / passo) * passo).toFixed(3))).replace('.', ',') });
      }
    }
    let s = `<svg class="fw-dg-svg" width="${W}" height="${H + 1}" viewBox="0 0 ${W} ${H + 1}" xmlns="http://www.w3.org/2000/svg">`;
    s += `<rect class="fw-dg-fundo" x="${xL}" y="${xL}" width="${fimX - xL}" height="${H - xL}"/>`;
    // grade clara: verticais em cada passo/tempo, horizontais nos níveis e no meio de cada faixa
    for (const v of linhasV) s += `<line class="fw-dg-grade" x1="${v.x}" y1="${topo}" x2="${v.x}" y2="${H}"/>`;
    for (const l of lay) for (const yy of [l.ya, (l.ya + l.yb) / 2, l.yb]) s += `<line class="fw-dg-grade" x1="${x0}" y1="${yy}" x2="${fimX}" y2="${yy}"/>`;
    // cabeçalho
    s += `<text class="fw-dg-eixo" x="${x0 / 2}" y="${topo / 2}" text-anchor="middle" dominant-baseline="central">${modoPassos ? U.esc(FW.t('diag.passo')) : 't (s)'}</text>`;
    for (const v of linhasV) s += `<text class="fw-dg-num" x="${v.x}" y="${topo - 9}" text-anchor="middle">${U.esc(v.rot)}</text>`;
    // faixas: identificação, níveis e curva
    lay.forEach((l) => {
      const fx = l.fx;
      const r = fx.rotulo.length > 6 ? fx.rotulo.slice(0, 6) + '…' : fx.rotulo;
      s += `<text class="fw-dg-rot" x="${ROTL / 2}" y="${l.top + l.h / 2}" text-anchor="middle" dominant-baseline="central" style="fill:${l.cor}"><title>${U.esc(fx.rotulo)}</title>${U.esc(r)}</text>`;
      const niv = fx.tipo === 'valvula' ? ['a', String.fromCharCode(96 + Math.max(2, fx.nPos || 2))] : ['1', '0'];
      s += `<text class="fw-dg-eixo" x="${x0 - 6}" y="${l.ya}" text-anchor="end" dominant-baseline="central">${niv[0]}</text>`;
      s += `<text class="fw-dg-eixo" x="${x0 - 6}" y="${l.yb}" text-anchor="end" dominant-baseline="central">${niv[1]}</text>`;
      s += `<line class="fw-dg-borda" x1="${xL}" y1="${l.top + l.h}" x2="${fimX}" y2="${l.top + l.h}"/>`;
      const Yv = (v) => l.yb - (l.yb - l.ya) * v;
      if (modoPassos) {
        const fimCurso = (v) => (v > 0.95 ? 1 : v < 0.05 ? 0 : v);
        const pts = pas.lim.map((i, k) => { const v = R[i].v[fx.id]; return v == null ? null : [X(k), Yv(fimCurso(v))]; }).filter(Boolean);
        if (pts.length) s += `<polyline class="fw-dg-curva" style="stroke:${l.cor}" points="${pts.map((p) => p.map((q) => q.toFixed(1)).join(',')).join(' ')}"/>`;
      } else {
        const degrau = fx.tipo !== 'curso' && fx.tipo !== 'pressao';
        let d = '', antes = null;
        for (const r of R) {
          if (r.t < tIni - 1e-9) continue;
          const v = r.v[fx.id];
          if (v == null) { antes = null; continue; }
          const px = X(r.t).toFixed(1), py = Yv(v).toFixed(1);
          if (antes === null) d += `M${px},${py}`;
          else if (degrau && antes !== py) d += `H${px}V${py}`;
          else d += `L${px},${py}`;
          antes = py;
        }
        if (d) s += `<path class="fw-dg-curva" style="stroke:${l.cor}" d="${d}"/>`;
      }
    });
    // moldura da tabela: borda, separação do cabeçalho e das colunas de texto
    s += `<line class="fw-dg-borda" x1="${xL}" y1="${topo}" x2="${fimX}" y2="${topo}"/>`;
    s += `<line class="fw-dg-borda" x1="${ROTL}" y1="${topo}" x2="${ROTL}" y2="${H}"/><line class="fw-dg-borda" x1="${x0}" y1="${xL}" x2="${x0}" y2="${H}"/>`;
    s += `<rect class="fw-dg-moldura" x="${xL}" y="${xL}" width="${fimX - xL}" height="${H - xL}"/>`;
    if (!modoPassos && FW.sim.ativo && R.length) { const xa = X(R[R.length - 1].t); s += `<line class="fw-dg-agora" x1="${xa}" y1="${topo}" x2="${xa}" y2="${H}"/>`; }
    s += '</svg>';
    svgBox.innerHTML = s;
  }

  /* ---------------- painel ---------------- */
  function montarPainel() {
    const centro = document.querySelector('.fw-centro');
    if (!centro) return;
    painel = U.el(`<div class="fw-diagrama" role="region">
      <div class="fw-dg-alca" title=""></div>
      <div class="fw-dg-topo">
        <strong class="fw-dg-titulo"></strong>
        <div class="fw-dg-seg" role="group"><button data-modo="tempo"></button><button data-modo="passos"></button></div>
        <div class="fw-dg-grupos"></div>
        <span class="fw-dg-esp"></span>
        <button class="fw-dg-bt" data-acao="limpar"></button>
        <button class="fw-dg-bt" data-acao="svg"></button>
        <button class="fw-dg-x" aria-label="">×</button>
      </div>
      <div class="fw-dg-corpo"></div>
    </div>`);
    painel.querySelector('.fw-dg-titulo').textContent = FW.t('diag.titulo');
    painel.querySelector('[data-modo="tempo"]').textContent = FW.t('diag.tempo');
    painel.querySelector('[data-modo="passos"]').textContent = FW.t('diag.passos');
    painel.querySelector('[data-acao="limpar"]').textContent = FW.t('diag.limpar');
    painel.querySelector('[data-acao="svg"]').textContent = FW.t('diag.exportar');
    painel.querySelector('.fw-dg-x').setAttribute('aria-label', FW.t('dlg.fechar'));
    painel.querySelector('.fw-dg-alca').title = FW.t('diag.alca');
    const grupos = painel.querySelector('.fw-dg-grupos');
    for (const g of Object.keys(G.grupos)) {
      const lab = U.el('<label class="fw-dg-chip"><input type="checkbox"><span></span></label>');
      lab.querySelector('span').textContent = FW.t('diag.g.' + g);
      const cb = lab.querySelector('input');
      cb.checked = G.grupos[g];
      cb.addEventListener('change', () => { G.grupos[g] = cb.checked; U.salvarPref('diagGrupos', G.grupos); refazerFaixas(); });
      grupos.appendChild(lab);
    }
    svgBox = painel.querySelector('.fw-dg-corpo');
    painel.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { G.modo = b.dataset.modo; U.salvarPref('diagModo', G.modo); marcarModo(); desenhar(); }));
    painel.querySelector('[data-acao="limpar"]').addEventListener('click', () => { G.reg = []; desenhar(); });
    painel.querySelector('[data-acao="svg"]').addEventListener('click', exportar);
    painel.querySelector('.fw-dg-x').addEventListener('click', () => G.mostrar(false));
    // alça: arrastar muda a altura do painel
    const alca = painel.querySelector('.fw-dg-alca');
    alca.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY, h0 = painel.offsetHeight;
      alca.setPointerCapture(e.pointerId);
      const mover = (ev) => { const h = Math.max(120, Math.min(innerHeight * 0.7, h0 - (ev.clientY - y0))); painel.style.height = h + 'px'; };
      const soltar = () => { alca.removeEventListener('pointermove', mover); U.salvarPref('diagAltura', painel.offsetHeight); FW.emit('redimensionar'); };
      alca.addEventListener('pointermove', mover);
      alca.addEventListener('pointerup', soltar, { once: true });
    });
    const h = U.pref('diagAltura', 0);
    if (h) painel.style.height = h + 'px';
    centro.appendChild(painel);
    marcarModo();
    new ResizeObserver(() => agendar()).observe(svgBox);
  }

  function marcarModo() {
    painel.querySelectorAll('[data-modo]').forEach((b) => b.classList.toggle('is-on', b.dataset.modo === G.modo));
  }

  /** Troca os componentes acompanhados: o que já foi gravado continua para os que ficaram. */
  function refazerFaixas() {
    montarFaixas();
    if (FW.sim.ativo) for (const r of G.reg) for (const f of G.faixas) if (!(f.id in r.v)) r.v[f.id] = null;
    desenhar();
  }

  function exportar() {
    const svg = svgBox.querySelector('svg');
    if (!svg) return;
    // cores fixas no arquivo (o painel usa as do tema)
    const estilo = '<style>.fw-dg-fundo{fill:#fff}.fw-dg-rot{font:700 18px Arial}.fw-dg-num{font:700 13px Arial;fill:#142032}.fw-dg-eixo{font:12px Arial;fill:#142032}.fw-dg-grade{stroke:#d5dae2;stroke-width:1}.fw-dg-borda{stroke:#142032;stroke-width:1}.fw-dg-moldura{fill:none;stroke:#142032;stroke-width:1.5}.fw-dg-curva{fill:none;stroke-width:3.5;stroke-linejoin:round;stroke-linecap:round}.fw-dg-agora{stroke:#d0281c;stroke-dasharray:3 3}</style>';
    const txt = svg.outerHTML.replace('>', '>' + estilo);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'image/svg+xml' }));
    a.download = (FW.doc.nome || 'circuito') + ' - diagrama.svg';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  G.mostrar = function (sim) {
    if (!painel) montarPainel();
    if (!painel) return;
    G.visivel = sim === undefined ? !G.visivel : !!sim;
    painel.classList.toggle('is-on', G.visivel);
    U.salvarPref('diagrama', G.visivel);
    if (G.visivel) { if (!G.faixas.length) montarFaixas(); desenhar(); }
    FW.emit('comandos');
    FW.emit('redimensionar');
  };

  /** Instantes gravados (para testes): passos detectados e número de registros. */
  G.resumo = function () {
    const { lim, fecha } = passos();
    return { registros: G.reg.length, passos: lim.length, ciclo: fecha, faixas: G.faixas.map((f) => f.rotulo) };
  };

  /** Passos da última simulação, para o diagrama funcional: {passos, ciclo, cilindros: [{rotulo, nome, valores}]}. */
  G.dadosPassos = function () {
    if (!G.faixas.length) montarFaixas();
    const { lim, fecha } = passos();
    const fim = (v) => (v === null || v === undefined ? null : v > 0.95 ? 1 : v < 0.05 ? 0 : v);
    return {
      passos: lim.length, ciclo: fecha,
      cilindros: G.faixas.filter((f) => f.tipo === 'curso').map((f) => ({ rotulo: f.rotulo, nome: f.c ? FW.t('comp.' + f.c.tipo + '.nome') : '', valores: lim.map((i) => fim(G.reg[i].v[f.id])) })),
    };
  };

  G.iniciar = function () {
    G.modo = U.pref('diagModo', 'tempo');
    Object.assign(G.grupos, U.pref('diagGrupos', {}));
    FW.on('simulacao', gravar);
    FW.on('modo', () => {
      // nova simulação: recomeça os registros com os componentes do desenho atual
      if (FW.sim.ativo && !ativoAntes) { G.reg = []; montarFaixas(); gravar(); if (G.visivel) desenhar(); }
      ativoAntes = FW.sim.ativo;
    });
    FW.on('documento', () => { if (!FW.sim.ativo) { G.faixas = []; if (G.visivel) { montarFaixas(); desenhar(); } } });
    if (U.pref('diagrama', false)) G.mostrar(true);
  };
})();
