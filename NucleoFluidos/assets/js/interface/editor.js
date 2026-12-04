/* Editor: área de desenho interativa.
 * Selecionar, mover, girar, espelhar, ligar de porta a porta, junção T sobre uma linha,
 * apagar, copiar/colar, zoom e deslocamento da vista. Toda mudança passa por FW.doc.mudar.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const D = FW.doc;
  const G = FW.GRADE;

  const E = (FW.editor = {
    sel: new Set(),
    vista: { zoom: 3, x: 0, y: 0 },
    grade: U.pref('grade', true),
    divisao: U.pref('divisao', true),
    nomesConexoes: U.pref('rotulosConexoes', true), // identificação das conexões (ISO): ligada por padrão
    area: null,
    svg: null,
    mundo: null,
    acao: null, // arrasto em curso
    espaco: false,
    cursor: null, // última posição do mouse (mm)
  });

  let areaTransferencia = null;
  let ultimoClique = null; // para reconhecer os dois cliques

  /* ================= montagem ================= */

  E.montar = function (area) {
    E.area = area;
    area.innerHTML =
      '<svg class="fw-svg" tabindex="0">' +
      '<defs><pattern id="fw-grade" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="0.22" class="fw-grade-ponto"/><circle cx="5" cy="0" r="0.22" class="fw-grade-ponto"/><circle cx="0" cy="5" r="0.22" class="fw-grade-ponto"/><circle cx="5" cy="5" r="0.22" class="fw-grade-ponto"/></pattern></defs>' +
      '<g class="fw-mundo"><g class="fw-folha"></g><g class="fw-circ"></g><g class="fw-sobre"></g></g></svg>';
    E.svg = area.querySelector('svg');
    E.mundo = area.querySelector('.fw-mundo');
    E.camFolha = area.querySelector('.fw-folha');
    E.camCirc = area.querySelector('.fw-circ');
    E.camSobre = area.querySelector('.fw-sobre');

    E.svg.addEventListener('pointerdown', aoPressionar);
    E.svg.addEventListener('pointermove', aoMover);
    E.svg.addEventListener('pointerup', aoSoltar);
    E.svg.addEventListener('pointercancel', aoSoltar);
    // vínculo reconhecido: o círculo verde só aparece enquanto o mouse está sobre o sensor (nos dois lados do vínculo)
    const mostrarPar = (m) => {
      for (const r of E.camCirc.querySelectorAll('.fw-realce.is-feito, .fw-acion[data-marca]')) r.classList.toggle('is-par', !!m && r.getAttribute('data-marca') === m && (r.classList.contains('fw-acion') ? !!E.camCirc.querySelector(`.fw-realce.is-feito[data-marca="${m}"]`) : true));
    };
    E.svg.addEventListener('pointerover', (e) => { const a = e.target.closest && e.target.closest('.fw-acion[data-marca]'); mostrarPar(a ? a.getAttribute('data-marca') : null); });
    E.svg.addEventListener('pointerleave', () => mostrarPar(null));
    E.svg.addEventListener('wheel', aoRolar, { passive: false });
    E.svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const alvo = alvoDe(e);
      if (alvo && !E.sel.has(alvo.id)) { E.sel = new Set([alvo.id]); E.desenhar(); FW.emit('selecao'); }
      FW.emit('menuContexto', { x: e.clientX, y: e.clientY });
    });
    // soltar componente arrastado da biblioteca
    area.addEventListener('dragover', (e) => {
      if ([...e.dataTransfer.types].includes('text/fluidweb-item')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
    });
    area.addEventListener('drop', (e) => {
      const dado = e.dataTransfer.getData('text/fluidweb-item');
      if (!dado) return;
      e.preventDefault();
      const it = JSON.parse(dado);
      const [x, y] = E.paraMundo(e.clientX, e.clientY);
      E.inserir(it.tipo, x, y, it.props);
      E.svg.focus();
    });
    new ResizeObserver(() => E.desenharVista()).observe(area);
    FW.on('simulacao', () => E.desenhar());
    FW.on('documento', () => {
      // seleção só com o que ainda existe
      const ids = new Set([...D.atual.componentes.map((c) => c.id), ...D.atual.linhas.map((l) => l.id)]);
      for (const id of [...E.sel]) if (!ids.has(id)) E.sel.delete(id);
      E.desenhar();
    });
  };

  /* ================= vista ================= */

  E.paraMundo = function (cx, cy) {
    const r = E.svg.getBoundingClientRect();
    return [(cx - r.left - E.vista.x) / E.vista.zoom, (cy - r.top - E.vista.y) / E.vista.zoom];
  };

  E.desenharVista = function () {
    if (!E.mundo) return;
    E.mundo.setAttribute('transform', `translate(${E.vista.x} ${E.vista.y}) scale(${E.vista.zoom})`);
    E.svg.classList.toggle('fw-zoom-baixo', E.vista.zoom < 1.6);
    FW.emit('vista');
  };

  E.zoomEm = function (fator, cx, cy) {
    const r = E.svg.getBoundingClientRect();
    if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const z0 = E.vista.zoom;
    const z = Math.max(0.6, Math.min(40, z0 * fator));
    const px = cx - r.left, py = cy - r.top;
    E.vista.x = px - ((px - E.vista.x) * z) / z0;
    E.vista.y = py - ((py - E.vista.y) * z) / z0;
    E.vista.zoom = z;
    E.ajustado = false;
    E.desenharVista();
  };

  E.zoomFolha = function () {
    const r = E.svg.getBoundingClientRect();
    if (!r.width) return;
    const [W, H] = D.tamanhoFolha();
    // prancha inteira e centralizada, com folga de 2,5% da folha em cada lado (como no ComandoWEB)
    const z = Math.min(r.width / (W * 1.05), r.height / (H * 1.05));
    E.vista.zoom = Math.max(0.6, z);
    E.vista.x = (r.width - W * E.vista.zoom) / 2;
    E.vista.y = (r.height - H * E.vista.zoom) / 2;
    E.desenharVista();
    E.ajustado = true;
  };
  // janela mudou de tamanho: se a prancha estava enquadrada (sem zoom manual), enquadra de novo
  window.addEventListener('resize', () => { if (E.ajustado && E.svg) requestAnimationFrame(() => E.zoomFolha()); });

  /** 100% = tamanho real na tela (96 px por polegada). */
  E.zoom100 = function () {
    const r = E.svg.getBoundingClientRect();
    E.zoomEm(96 / 25.4 / E.vista.zoom, r.left + r.width / 2, r.top + r.height / 2);
  };

  /* ================= desenho ================= */

  E.desenhar = function () {
    if (!E.mundo || !D.atual) return;
    const [W, H] = D.tamanhoFolha();
    E.camFolha.innerHTML = FW.render.folha(D.atual) + (E.grade ? `<rect class="fw-grade" x="0" y="0" width="${W}" height="${H}" fill="url(#fw-grade)"/>` : '') + (E.divisao && FW.folha ? FW.folha.divisao(D.atual) : '');
    const sim = FW.sim && FW.sim.ativo;
    E.camCirc.innerHTML = FW.render.circuito(D.atual, {
      sel: sim ? new Set() : E.sel, nomesConexoes: E.nomesConexoes, vinc: sim ? null : E.vinculados(), vincFixo: sim ? null : E.vinculosFeitos(),
      estado: sim ? FW.sim.estado : null, linhas: sim ? FW.sim.linhas : null,
    }) + (sim ? '' : portasAbertas());
    marcarVinculos(sim);
    desenharSobre();
  };

  /** Clique no realce de um sensor já ligado (rolete da válvula ou marca da régua): abre a aba Sensores do cilindro
   *  dessa marca (nome, início, fim e acionador), com a linha da marca em foco. Devolve false se não há vínculo. */
  E.abrirSensor = function (a) {
    const c = D.comp(a.id);
    if (!c) return false;
    let nome = a.marca;
    if (!nome && a.lado) nome = FW.norm(FW.biblioteca.prop(c, a.lado === 'dir' ? 'marcaDir' : 'marcaEsq') || '');
    if (!nome) return false;
    const cil = /cilindro|motor/i.test(c.tipo) ? c : D.atual.componentes.find((k) => /cilindro|motor/i.test(k.tipo) && E.nomesVinculo(k).has(nome));
    if (!cil || !E.nomesVinculo(cil).has(nome)) return false;
    E.sel = new Set([cil.id]); E.desenhar(); FW.emit('selecao');
    FW.janela.abrir(cil.id, { aba: 'marcas' });
    requestAnimationFrame(() => {
      for (const inp of document.querySelectorAll('.fw-marcas tbody input')) {
        if (FW.norm(inp.value) === nome) { inp.focus(); inp.select && inp.select(); inp.closest('tr') && inp.closest('tr').classList.add('is-foco'); break; }
      }
    });
    return true;
  };

  /** Janela do nome do sensor (rolete/came: fim de curso) ou da marca do solenoide (Y1…), aberta com dois cliques no círculo. */
  E.nomearMarca = function (id, lado, chaveProp) {
    const c = D.comp(id);
    if (!c) return Promise.resolve();
    // chaveProp: componentes proporcionais (marca / marcaDir); nas válvulas direcionais vem do lado
    const chave = chaveProp || (lado === 'dir' ? 'marcaDir' : 'marcaEsq');
    const sol = chaveProp ? true : FW.biblioteca.ehEletrico(FW.biblioteca.tipoLado(c, lado === 'dir' ? 'dir' : 'esq'));
    const corpo = document.createElement('div');
    corpo.className = 'fw-nomear-corpo';
    corpo.innerHTML = '<label><span></span><input type="text" autocomplete="off" spellcheck="false"></label>';
    corpo.querySelector('span').textContent = FW.t(sol ? 'dlg.nomeMarcaSolenoide' : 'dlg.nomeSensor');
    const inp = corpo.querySelector('input');
    inp.value = (c.props && c.props[chave]) || '';
    inp.placeholder = FW.t(sol ? 'dica.nomearSolenoide.ex' : 'dica.nomearMarca.ex');
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const b = document.querySelector('.fw-modal-pe .fw-btn-primario'); if (b) b.click(); } });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    return FW.ui.dialogo({
      titulo: FW.t(sol ? 'dlg.tituloMarcaSolenoide' : 'dlg.tituloNomeSensor'),
      corpo,
      botoes: [{ rotulo: FW.t('dlg.cancelar'), valor: false }, { rotulo: FW.t('dlg.ok'), valor: true, primario: true }],
    }).then((ok) => {
      if (!ok) return;
      const v = inp.value.trim();
      if (v !== ((c.props && c.props[chave]) || '')) FW.doc.mudar(() => { c.props = c.props || {}; c.props[chave] = v; });
    });
  };

  /** Nomes que ligam um componente a outros (marca do cilindro ↔ rolete/fim de curso/sensor,
   *  bobina ↔ contatos e solenoide da válvula), já sem diferença de maiúsculas. */
  E.nomesVinculo = function (c) {
    const P = (k) => FW.biblioteca.prop(c, k), n = new Set(), add = (v) => { const s = FW.norm(v); if (s) n.add(s); };
    if (/cilindro|motor/i.test(c.tipo) && P('marcas')) for (const mk of FW.biblioteca.lerMarcas(P('marcas'))) add(mk.rotulo);
    if (c.props && 'marcaEsq' in c.props) add(c.props.marcaEsq);
    if (c.props && 'marcaDir' in c.props) add(c.props.marcaDir);
    if (c.tipo === 'contato' || c.tipo === 'bobina' || c.tipo === 'sensorAr' || /sensor/i.test(c.tipo)) add(c.des);
    if (c.props && c.props.marca) add(c.props.marca);
    return n;
  };
  /** Componentes ligados por nome aos selecionados (ganham um realce no desenho). */
  E.vinculados = function () {
    const out = new Set();
    if (!E.sel || !E.sel.size || !D.atual) return out;
    const nomes = new Set();
    for (const c of D.atual.componentes) if (E.sel.has(c.id)) for (const x of E.nomesVinculo(c)) nomes.add(x);
    if (!nomes.size) return out;
    for (const c of D.atual.componentes) {
      if (E.sel.has(c.id)) continue;
      for (const x of E.nomesVinculo(c)) if (nomes.has(x)) { out.add(c.id); break; }
    }
    if (out.size) for (const c of D.atual.componentes) if (E.sel.has(c.id)) out.add(c.id);
    return out;
  };

  /** Vínculos já feitos pelas marcas do cilindro (régua ↔ rolete/fim de curso/sensor): realce fixo, sempre visível. */
  E.vinculosFeitos = function () {
    const out = new Set();
    if (!D.atual) return out;
    const cil = [], outros = [];
    for (const c of D.atual.componentes) {
      const ns = E.nomesVinculo(c);
      if (!ns.size) continue;
      (/cilindro|motor/i.test(c.tipo) ? cil : outros).push([c, ns]);
    }
    const marcasCil = new Set();
    for (const [, ns] of cil) for (const x of ns) marcasCil.add(x);
    const feitos = new Set();
    for (const [, ns] of outros) for (const x of ns) if (marcasCil.has(x)) feitos.add(x);
    for (const [c, ns] of cil.concat(outros)) for (const x of ns) if (feitos.has(x)) { out.add(c.id); break; }
    return out;
  };

  /** Realce só nos sensores/fins de curso ligados (régua do cilindro e rolete da válvula). */
  function marcarVinculos(sim) {
    const rs = E.camCirc.querySelectorAll('.fw-realce');
    if (!rs.length) return;
    const feitos = new Set(), sel = new Set();
    if (!sim) {
      // um nome está vinculado quando aparece em pelo menos dois tipos de componente: cilindro (marca da régua), válvula
      // (rolete, came, solenoide) e elétrico (bobina, contato, sensor): marca do cilindro ↔ rolete e solenoide Y1 ↔ bobina Y1
      const tipos = new Map();
      for (const c of D.atual.componentes) {
        const tipo = /cilindro|motor/i.test(c.tipo) ? 'cil' : /^(bobina|contato|pressostato)$|sensor/i.test(c.tipo) ? 'ele' : 'val';
        for (const x of E.nomesVinculo(c)) { if (!tipos.has(x)) tipos.set(x, new Set()); tipos.get(x).add(tipo); }
      }
      for (const [x, ts] of tipos) if (ts.size >= 2) feitos.add(x);
      if (E.sel && E.sel.size) for (const c of D.atual.componentes) if (E.sel.has(c.id)) for (const x of E.nomesVinculo(c)) if (feitos.has(x)) sel.add(x);
    }
    for (const r of rs) {
      const m = r.getAttribute('data-marca');
      r.classList.toggle('is-feito', feitos.has(m));
      r.classList.toggle('is-sel', sel.has(m));
    }
  }

  /** Bolinhas nas conexões ainda sem linha. */
  function portasAbertas() {
    const usadas = portasUsadas();
    let s = '<g class="fw-portas">';
    for (const c of D.atual.componentes) {
      if (c.tipo === 'juncao') continue;
      for (const p of FW.geo.portas(c)) {
        if (usadas.has(c.id + ':' + p.id)) continue;
        s += `<circle class="fw-porta${p.tipo === 'piloto' ? ' fw-porta-piloto' : ''}" cx="${p.x}" cy="${p.y}" r="0.75"/>`;
      }
    }
    return s + '</g>';
  }

  function portasUsadas() {
    const u = new Set();
    for (const l of D.atual.linhas) { u.add(l.a.c + ':' + l.a.p); u.add(l.b.c + ':' + l.b.p); }
    return u;
  }
  E.portasUsadas = portasUsadas;

  /** Camada por cima: porta sob o mouse, fio sendo puxado, retângulo de seleção. */
  function desenharSobre() {
    let s = '';
    const a = E.acao;
    if (E.portaSob && (!a || a.tipo === 'ligar')) s += `<circle class="fw-porta-sob" cx="${E.portaSob.x}" cy="${E.portaSob.y}" r="1.6"/>`;
    if (a && a.tipo === 'ligar' && a.fim) {
      const alvo = a.alvo || { x: a.fim[0], y: a.fim[1], dx: 0, dy: 0 };
      const pts = FW.geo.rota(a.porta, alvo);
      s += `<polyline class="fw-fio-novo" points="${pts.map((p) => p.join(',')).join(' ')}"/>`;
      if (a.sobreLinha) s += `<circle class="fw-porta-sob" cx="${a.sobreLinha.x}" cy="${a.sobreLinha.y}" r="1.2"/>`;
    }
    const rd = alcaRedim();
    if (rd) s += `<rect class="fw-alca-redim" x="${rd.x - rd.r}" y="${rd.y - rd.r}" width="${2 * rd.r}" height="${2 * rd.r}"/>`;
    if (a && a.tipo === 'caixa' && a.fim) {
      const [x1, y1] = a.ini, [x2, y2] = a.fim;
      s += `<rect class="fw-laco" x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.abs(x2 - x1)}" height="${Math.abs(y2 - y1)}"/>`;
    }
    E.camSobre.innerHTML = s;
  }

  /** Alça no canto do objeto de desenho selecionado (texto, imagem, formas, diagramas que aceitam). */
  function alcaRedim() {
    if (FW.modo === 'simulacao' || E.sel.size !== 1) return null;
    const c = D.comp([...E.sel][0]);
    const def = c && FW.biblioteca.def(c.tipo);
    if (!def || !def.redimensionar) return null;
    const [bx, by, bw, bh] = def.caixa(c);
    const [x, y] = FW.geo.paraFolha(c, bx + bw, by + bh);
    return { c, x, y, r: Math.max(0.8, 5 / E.vista.zoom) };
  }

  /* ================= busca sob o mouse ================= */

  function tolerancia() {
    return Math.max(1.3, 7 / E.vista.zoom);
  }

  /** Porta mais próxima do ponto (dentro da tolerância). */
  function portaEm(x, y, ignorar) {
    let melhor = null, dmin = tolerancia();
    for (const c of D.atual.componentes) {
      for (const p of FW.geo.portas(c)) {
        if (ignorar && ignorar.c === c.id && ignorar.p === p.id) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < dmin) { dmin = d; melhor = Object.assign({ c: c.id, juncao: c.tipo === 'juncao' }, p); }
      }
    }
    return melhor;
  }

  /** Linha sob o ponto: devolve a linha e o ponto da junção (na grade, sobre o trecho). */
  function linhaEm(x, y) {
    const tol = tolerancia();
    for (const l of D.atual.linhas) {
      const pts = FW.geo.pontosLinha(l);
      if (!pts) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        if (ax === bx) {
          const [y1, y2] = ay < by ? [ay, by] : [by, ay];
          if (Math.abs(x - ax) < tol && y > y1 + 0.5 && y < y2 - 0.5) return { l, x: ax, y: Math.min(y2 - 1, Math.max(y1 + 1, U.grade(y, G))) };
        } else if (ay === by) {
          const [x1, x2] = ax < bx ? [ax, bx] : [bx, ax];
          if (Math.abs(y - ay) < tol && x > x1 + 0.5 && x < x2 - 0.5) return { l, x: Math.min(x2 - 1, Math.max(x1 + 1, U.grade(x, G))), y: ay };
        }
      }
    }
    return null;
  }

  /** Trecho de uma linha sob o ponto: {i, pts} (pts = traçado atual inteiro). */
  function trechoEm(l, x, y) {
    const pts = FW.geo.pontosLinha(l);
    if (!pts) return null;
    const tol = tolerancia();
    let melhor = null, dmin = tol;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      let d = Infinity;
      if (ax === bx && y >= Math.min(ay, by) - tol && y <= Math.max(ay, by) + tol) d = Math.abs(x - ax);
      else if (ay === by && x >= Math.min(ax, bx) - tol && x <= Math.max(ax, bx) + tol) d = Math.abs(y - ay);
      if (d < dmin) { dmin = d; melhor = i; }
    }
    return melhor === null ? null : { i: melhor, pts: pts.map((p) => p.slice()) };
  }

  /** Novo traçado com o trecho i deslocado de d (na perpendicular); as pontas presas às conexões não saem do lugar. */
  function deslocarTrecho(pts0, i0, d) {
    const pts = pts0.map((p) => p.slice());
    let i = i0;
    const vertical = pts[i][0] === pts[i + 1][0];
    // trecho colado numa conexão: a linha continua saindo reta dela por um trecho curto (5 mm, como o traçado
    // automático) e ganha a dobra ali — um ponto fixo no fim do trecho curto e outro que anda junto com o trecho
    const curto = (de, para) => {
      const L = Math.hypot(para[0] - de[0], para[1] - de[1]);
      const s = Math.min(5, L / 2) / (L || 1);
      return [de[0] + (para[0] - de[0]) * s, de[1] + (para[1] - de[1]) * s];
    };
    if (i === 0) { const q = curto(pts[0], pts[1]); pts.splice(1, 0, q, q.slice()); i = 2; }
    if (i + 1 === pts.length - 1) { const n = pts.length; const q = curto(pts[n - 1], pts[n - 2]); pts.splice(n - 1, 0, q.slice(), q); }
    const k = vertical ? 0 : 1;
    pts[i][k] += d;
    pts[i + 1][k] += d;
    return FW.util.limparPontos(pts);
  }

  function alvoDe(e) {
    // com o ponteiro capturado o alvo do evento é o próprio SVG: procura pelo ponto da tela
    const el = e.target === E.svg && e.clientX !== undefined ? document.elementFromPoint(e.clientX, e.clientY) : e.target;
    const g = el && el.closest && el.closest('[data-id]');
    if (!g) return null;
    return { id: g.dataset.id, tipo: g.classList.contains('fw-comp') ? 'comp' : 'linha' };
  }

  /* ================= mouse ================= */

  function aoPressionar(e) {
    E.svg.focus({ preventScroll: true });
    const [x, y] = E.paraMundo(e.clientX, e.clientY);
    if (e.button === 1 || (e.button === 0 && E.espaco)) {
      e.preventDefault();
      E.acao = { tipo: 'pan', cx: e.clientX, cy: e.clientY, vx: E.vista.x, vy: E.vista.y };
      E.svg.setPointerCapture(e.pointerId);
      E.svg.classList.add('fw-pan');
      return;
    }
    if (e.button !== 0) return;
    if (FW.modo === 'simulacao') {
      // na simulação o clique aciona (segurar) ou trava (Shift) a válvula sob o mouse
      const alvo = alvoDe(e);
      const c = alvo && alvo.tipo === 'comp' && D.comp(alvo.id);
      if (c) {
        E.svg.setPointerCapture(e.pointerId);
        E.acao = { tipo: 'simular' };
        const [lx] = FW.geo.paraLocal(c, x, y);
        FW.sim.pressionar(c.id, lx, e.shiftKey);
      }
      return;
    }
    E.svg.setPointerCapture(e.pointerId);

    // 0) alça de redimensionar do objeto selecionado
    const rd = alcaRedim();
    if (rd && Math.abs(x - rd.x) <= rd.r * 1.4 && Math.abs(y - rd.y) <= rd.r * 1.4) {
      E.acao = { tipo: 'redim', c: rd.c, orig: U.clonar(rd.c), props0: U.clonar(rd.c.props), mudou: false };
      return;
    }

    // 1) começa uma ligação numa conexão livre (ou numa junção)
    const p = portaEm(x, y);
    if (p && (p.juncao || !portasUsadas().has(p.c + ':' + p.id))) {
      // dois cliques numa conexão livre: janela da conexão (aberta, bujão ou silenciador)
      const t = performance.now(), chaveP = p.c + ':' + p.id;
      if (!p.juncao && ultimoClique && ultimoClique.id === chaveP && t - ultimoClique.t < 450) {
        ultimoClique = null;
        E.svg.releasePointerCapture(e.pointerId);
        FW.janela.conexao(p.c, p.id);
        return;
      }
      ultimoClique = p.juncao ? null : { id: chaveP, t, x: e.clientX, y: e.clientY };
      E.acao = { tipo: 'ligar', porta: p, fim: null };
      return;
    }
    // 2) componente ou linha (dois cliques no mesmo objeto abrem a janela de configuração)
    const alvo = alvoDe(e);
    const agora = performance.now();
    if (alvo && ultimoClique && ultimoClique.id === alvo.id && agora - ultimoClique.t < 450 &&
        Math.hypot(e.clientX - ultimoClique.x, e.clientY - ultimoClique.y) < 6) {
      ultimoClique = null;
      E.svg.releasePointerCapture(e.pointerId);
      E.sel = new Set([alvo.id]);
      E.desenhar();
      FW.emit('selecao');
      // dois cliques no círculo do sensor/solenoide da válvula: janela do nome; na régua do cilindro (sensor já ligado): aba Sensores
      const rs = e.target.closest && (e.target.closest('.fw-acion') || e.target.closest('.fw-realce.is-feito'));
      if (rs && !(FW.sim && FW.sim.ativo)) {
        if (rs.dataset.chave) { E.nomearMarca(alvo.id, null, rs.dataset.chave); return; }
        if (rs.dataset.lado) { E.nomearMarca(alvo.id, rs.dataset.lado); return; }
        if (rs.dataset.sensores) { if (!E.abrirSensor({ id: alvo.id, marca: rs.dataset.marca })) FW.emit('abrirPropriedades', { id: alvo.id, aba: 'marcas' }); return; }
        if (E.abrirSensor({ id: alvo.id, lado: rs.dataset.lado, marca: rs.dataset.marca })) return;
      }
      // dois cliques na régua dos sensores (acima do cilindro) abrem direto na aba Sensores
      const cA = D.comp(alvo.id);
      let aba;
      if (cA && FW.biblioteca.lerMarcas(FW.biblioteca.prop(cA, 'marcas')).length && FW.geo.paraLocal(cA, x, y)[1] < -1) aba = 'marcas';
      FW.emit('abrirPropriedades', { id: alvo.id, aba });
      return;
    }
    ultimoClique = alvo ? { id: alvo.id, t: agora, x: e.clientX, y: e.clientY } : null;
    if (alvo) {
      if (e.shiftKey || e.ctrlKey) {
        E.sel.has(alvo.id) ? E.sel.delete(alvo.id) : E.sel.add(alvo.id);
      } else if (!E.sel.has(alvo.id)) {
        E.sel = new Set([alvo.id]);
      }
      completarGrupos();
      FW.emit('selecao');
      E.desenhar();
      if (alvo.tipo === 'comp' && E.sel.has(alvo.id)) {
        const comps = D.atual.componentes.filter((c) => E.sel.has(c.id));
        E.acao = { tipo: 'mover', ini: [x, y], orig: comps.map((c) => [c, c.x, c.y]), dx: 0, dy: 0 };
      } else if (alvo.tipo === 'linha') {
        // arrastar um trecho da linha (mesmo já ligada): o trecho anda na perpendicular e os vizinhos esticam
        const l = D.atual.linhas.find((q) => q.id === alvo.id);
        const t = l && trechoEm(l, x, y);
        if (t) E.acao = { tipo: 'trecho', l, i: t.i, pts: t.pts, ini: [x, y], antes: l.pontos, d: 0 };
      }
      return;
    }
    // 3) espaço vazio: retângulo de seleção
    if (!e.shiftKey && E.sel.size) { E.sel.clear(); FW.emit('selecao'); E.desenhar(); }
    E.acao = { tipo: 'caixa', ini: [x, y], fim: null, base: new Set(E.sel) };
  }

  function aoMover(e) {
    const [x, y] = E.paraMundo(e.clientX, e.clientY);
    E.cursor = [x, y];
    FW.emit('cursor', E.cursor);
    const a = E.acao;
    if (!a) {
      if (FW.modo === 'simulacao') return;
      const p = portaEm(x, y);
      const livre = p && (p.juncao || !portasUsadas().has(p.c + ':' + p.id));
      const antes = E.portaSob;
      E.portaSob = livre ? p : null;
      E.svg.classList.toggle('fw-sobre-porta', !!livre);
      if (antes !== E.portaSob) desenharSobre();
      return;
    }
    if (a.tipo === 'pan') {
      E.vista.x = a.vx + e.clientX - a.cx; E.ajustado = false;
      E.vista.y = a.vy + e.clientY - a.cy;
      E.desenharVista();
    } else if (a.tipo === 'redim') {
      const def = FW.biblioteca.def(a.c.tipo);
      const [bx, by] = def.caixa(a.orig);
      const [lx, ly] = FW.geo.paraLocal(a.orig, x, y);
      const novo = def.redimensionar(a.c, lx - bx, ly - by, a.orig);
      a.c.props = Object.assign({}, a.props0, novo);
      a.mudou = true;
      E.desenhar();
    } else if (a.tipo === 'mover') {
      const dx = U.grade(x - a.ini[0], G), dy = U.grade(y - a.ini[1], G);
      if (dx === a.dx && dy === a.dy) return;
      a.dx = dx; a.dy = dy;
      // prévia: mexe direto e devolve no fim; a mudança definitiva passa por FW.doc.mudar
      for (const [c, ox, oy] of a.orig) { c.x = ox + dx; c.y = oy + dy; }
      E.desenhar();
    } else if (a.tipo === 'trecho') {
      const vertical = a.pts[a.i][0] === a.pts[a.i + 1][0];
      const d = U.grade(vertical ? x - a.ini[0] : y - a.ini[1], G);
      if (d === a.d) return;
      a.d = d;
      // prévia: mexe direto e devolve no fim; a mudança definitiva passa por FW.doc.mudar
      const novo = deslocarTrecho(a.pts, a.i, d);
      a.l.pontos = d ? novo.slice(1, -1) : a.antes;
      E.desenhar();
    } else if (a.tipo === 'ligar') {
      a.fim = [x, y];
      const p = portaEm(x, y, { c: a.porta.c, p: a.porta.id });
      // elétrica só liga com elétrica, digital com digital (a junção serve para todos)
      const compativel = (q) => q.juncao || a.porta.juncao || classeConexao(q.tipo) === classeConexao(a.porta.tipo);
      a.alvo = p && (p.juncao || !portasUsadas().has(p.c + ':' + p.id)) && compativel(p) ? p : null;
      const sob = a.alvo ? null : linhaEm(x, y);
      a.sobreLinha = sob && (a.porta.juncao || classeConexao(sob.l.tipo) === classeConexao(a.porta.tipo)) ? sob : null;
      E.portaSob = a.alvo;
      desenharSobre();
    } else if (a.tipo === 'caixa') {
      a.fim = [x, y];
      const [x1, x2] = [Math.min(a.ini[0], x), Math.max(a.ini[0], x)];
      const [y1, y2] = [Math.min(a.ini[1], y), Math.max(a.ini[1], y)];
      E.sel = new Set(a.base);
      for (const c of D.atual.componentes) {
        const [b1, b2, b3, b4] = FW.geo.caixa(c);
        if (b1 >= x1 && b3 <= x2 && b2 >= y1 && b4 <= y2) E.sel.add(c.id);
      }
      completarGrupos();
      for (const l of D.atual.linhas) if (E.sel.has(l.a.c) && E.sel.has(l.b.c)) E.sel.add(l.id);
      E.desenhar();
    }
  }

  /** Grupos: quem tem um membro selecionado leva o grupo inteiro. */
  function completarGrupos() {
    const grupos = new Set(D.atual.componentes.filter((c) => c.grupo && E.sel.has(c.id)).map((c) => c.grupo));
    if (!grupos.size) return;
    for (const c of D.atual.componentes) if (c.grupo && grupos.has(c.grupo)) E.sel.add(c.id);
  }

  E.agrupar = function () {
    const ids = E.compsSel().map((c) => c.id);
    if (ids.length < 2) return;
    const g = U.novoId('g');
    D.mudar((doc) => { for (const c of doc.componentes) if (ids.includes(c.id)) c.grupo = g; });
    FW.emit('dica', FW.t('grupo.feito', { n: ids.length }));
  };
  E.desagrupar = function () {
    const ids = E.compsSel().filter((c) => c.grupo).map((c) => c.id);
    if (!ids.length) return;
    D.mudar((doc) => { for (const c of doc.componentes) if (ids.includes(c.id)) delete c.grupo; });
  };

  function aoSoltar(e) {
    const a = E.acao;
    E.acao = null;
    E.svg.classList.remove('fw-pan');
    if (!a) return;
    if (a.tipo === 'simular') { FW.sim.soltar(); return; }
    if (a.tipo === 'redim') {
      const final = a.c.props;
      a.c.props = a.props0;
      if (a.mudou) { const id = a.c.id; D.mudar((doc) => { const c = doc.componentes.find((q) => q.id === id); if (c) c.props = final; }); }
      else E.desenhar();
      return;
    }
    if (a.tipo === 'mover') {
      if (a.dx || a.dy) {
        for (const [c, ox, oy] of a.orig) { c.x = ox; c.y = oy; }
        //: componente solto em cima do diagrama de estado entra nele e volta ao lugar
        if (a.orig.length === 1 && FW.diagEstado && FW.diagEstado.soltar(a.orig[0][0], E.cursor)) { E.desenhar(); return; }
        const ids = a.orig.map((o) => o[0].id);
        D.mudar((doc) => {
          for (const c of doc.componentes) if (ids.includes(c.id)) { c.x += a.dx; c.y += a.dy; }
        });
      }
    } else if (a.tipo === 'trecho') {
      const final = a.l.pontos;
      a.l.pontos = a.antes;
      if (a.d) {
        const id = a.l.id;
        D.mudar((doc) => { const l = doc.linhas.find((q) => q.id === id); if (l) l.pontos = final; });
      } else E.desenhar();
    } else if (a.tipo === 'ligar') {
      E.portaSob = null;
      if (a.alvo) ligar(a.porta, a.alvo);
      else if (a.sobreLinha) ligarNaLinha(a.porta, a.sobreLinha);
      else if (a.fim) FW.emit('dica', FW.t('ligar.cancelada'));
      desenharSobre();
    } else if (a.tipo === 'caixa') {
      FW.emit('selecao');
      desenharSobre();
    }
  }

  function aoRolar(e) {
    e.preventDefault();
    if (e.ctrlKey || !e.shiftKey) E.zoomEm(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
    else { E.vista.x -= e.deltaY; E.desenharVista(); }
  }

  /* ================= ligações ================= */

  /** Classe da conexão ou da linha: elétrica, digital e GRAFCET são redes à parte; o resto é fluido. */
  function classeConexao(t) { return ['eletrica', 'digital', 'grafcet'].includes(t) ? t : 'fluido'; }

  function tipoDeLinha(pa, pb) {
    for (const t of ['eletrica', 'digital', 'grafcet']) if (pa.tipo === t || pb.tipo === t) return t;
    return pa.tipo === 'piloto' || pb.tipo === 'piloto' ? 'pilotagem' : 'trabalho';
  }

  function ligar(pa, pb) {
    if (pa.c === pb.c && pa.id === pb.id) return;
    const id = U.novoId('l');
    D.mudar((doc) => {
      doc.linhas.push({ id, a: { c: pa.c, p: pa.id }, b: { c: pb.c, p: pb.id }, tipo: tipoDeLinha(pa, pb) });
    });
    E.sel = new Set([id]);
    FW.emit('selecao');
    E.desenhar();
  }

  /** Solta o fio sobre uma linha: cria uma junção T e divide a linha em duas. */
  function ligarNaLinha(pa, alvo) {
    const jid = U.novoId('j');
    D.mudar((doc) => {
      const l = doc.linhas.find((x) => x.id === alvo.l.id);
      doc.componentes.push({ id: jid, tipo: 'juncao', x: alvo.x, y: alvo.y, rot: 0, espH: false, espV: false, des: '', props: {} });
      const fim = l.b;
      l.b = { c: jid, p: 'J' };
      doc.linhas.push({ id: U.novoId('l'), a: { c: jid, p: 'J' }, b: fim, tipo: l.tipo });
      doc.linhas.push({ id: U.novoId('l'), a: { c: pa.c, p: pa.id }, b: { c: jid, p: 'J' }, tipo: pa.tipo === 'piloto' ? 'pilotagem' : l.tipo });
    });
  }

  /** Junções que ficaram com 0 linhas somem; com 2, viram uma linha só. */
  function limparJuncoes(doc) {
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const j of doc.componentes.filter((c) => c.tipo === 'juncao')) {
        const ls = doc.linhas.filter((l) => l.a.c === j.id || l.b.c === j.id);
        if (ls.length === 0) { doc.componentes = doc.componentes.filter((c) => c !== j); mudou = true; }
        else if (ls.length === 2) {
          const ponta = (l) => (l.a.c === j.id ? l.b : l.a);
          const nova = { id: ls[0].id, a: ponta(ls[0]), b: ponta(ls[1]), tipo: ls[0].tipo };
          doc.linhas = doc.linhas.filter((l) => !ls.includes(l));
          if (!(nova.a.c === nova.b.c && nova.a.p === nova.b.p)) doc.linhas.push(nova);
          doc.componentes = doc.componentes.filter((c) => c !== j);
          mudou = true;
        }
      }
    }
  }

  /** Tira linhas cujas portas deixaram de existir (ex.: válvula mudou de 4 para 3 vias). */
  E.limparLinhasOrfas = function (doc) {
    doc.linhas = doc.linhas.filter((l) => {
      const ca = doc.componentes.find((c) => c.id === l.a.c);
      const cb = doc.componentes.find((c) => c.id === l.b.c);
      if (!ca || !cb) return false;
      const ok = (c, p) => FW.biblioteca.def(c.tipo).portas(c).some((x) => x.id === p);
      return ok(ca, l.a.p) && ok(cb, l.b.p);
    });
    limparJuncoes(doc);
  };

  /* ================= ações (menus e teclado) ================= */

  E.inserir = function (tipo, x, y, props) {
    const def = FW.biblioteca.def(tipo);
    if (!def) return;
    const tmp = { tipo, x: 0, y: 0, rot: 0, props: Object.assign(FW.biblioteca.propsPadrao(tipo), props || {}) };
    const [bx, by, bw, bh] = def.caixa(tmp);
    const c = {
      id: U.novoId('c'), tipo,
      x: U.grade(x - (bx + bw / 2), G), y: U.grade(y - (by + bh / 2), G),
      rot: 0, espH: false, espV: false,
      des: D.proximaDesignacao(typeof def.prefixo === 'function' ? def.prefixo(tmp) : def.prefixo),
      props: tmp.props,
    };
    D.mudar((doc) => doc.componentes.push(c));
    E.sel = new Set([c.id]);
    FW.emit('selecao');
    E.desenhar();
    return c;
  };

  /** Insere no meio da vista (clique na biblioteca). */
  E.inserirNoMeio = function (tipo, props) {
    const r = E.svg.getBoundingClientRect();
    const [x, y] = E.paraMundo(r.left + r.width / 2, r.top + r.height / 2);
    return E.inserir(tipo, x, y, props);
  };

  /** Ordem de desenho: 1 = traz os selecionados para a frente, -1 = manda para trás. */
  E.ordem = function (sentido) {
    const ids = new Set(E.compsSel().map((c) => c.id));
    if (!ids.size) return;
    D.mudar((doc) => {
      const sel = doc.componentes.filter((c) => ids.has(c.id)), resto = doc.componentes.filter((c) => !ids.has(c.id));
      doc.componentes = sentido > 0 ? resto.concat(sel) : sel.concat(resto);
    });
  };

  E.compsSel = () => D.atual.componentes.filter((c) => E.sel.has(c.id));

  E.apagar = function () {
    if (!E.sel.size) return;
    const ids = new Set(E.sel);
    D.mudar((doc) => {
      doc.componentes = doc.componentes.filter((c) => !ids.has(c.id));
      doc.linhas = doc.linhas.filter((l) => !ids.has(l.id) && !ids.has(l.a.c) && !ids.has(l.b.c));
      limparJuncoes(doc);
    });
    E.sel.clear();
    FW.emit('selecao');
  };

  function centroSel(comps) {
    const cx = comps.map((c) => FW.geo.caixa(c));
    const x = (Math.min(...cx.map((b) => b[0])) + Math.max(...cx.map((b) => b[2]))) / 2;
    const y = (Math.min(...cx.map((b) => b[1])) + Math.max(...cx.map((b) => b[3]))) / 2;
    return [U.grade(x, G), U.grade(y, G)];
  }

  /** Gira 90° no sentido horário, em torno do centro da seleção. */
  E.girar = function () {
    const sel = E.compsSel();
    if (!sel.length) return;
    const [cx, cy] = sel.length > 1 ? centroSel(sel) : [sel[0].x, sel[0].y];
    const ids = sel.map((c) => c.id);
    D.mudar((doc) => {
      for (const c of doc.componentes) {
        if (!ids.includes(c.id)) continue;
        const dx = c.x - cx, dy = c.y - cy;
        c.x = cx - dy; c.y = cy + dx;
        c.rot = ((c.rot || 0) + 90) % 360;
      }
    });
  };

  /** Espelha na horizontal ('H') ou na vertical ('V') em relação à folha. */
  E.espelhar = function (eixo) {
    const sel = E.compsSel();
    if (!sel.length) return;
    const [cx, cy] = sel.length > 1 ? centroSel(sel) : [sel[0].x, sel[0].y];
    const ids = sel.map((c) => c.id);
    D.mudar((doc) => {
      for (const c of doc.componentes) {
        if (!ids.includes(c.id)) continue;
        c.rot = (360 - (c.rot || 0)) % 360;
        if (eixo === 'H') { c.espH = !c.espH; c.x = 2 * cx - c.x; }
        else { c.espV = !c.espV; c.y = 2 * cy - c.y; }
      }
    });
  };

  E.mover = function (dx, dy) {
    const ids = E.compsSel().map((c) => c.id);
    if (!ids.length) return;
    D.mudar((doc) => {
      for (const c of doc.componentes) if (ids.includes(c.id)) { c.x += dx; c.y += dy; }
    });
  };

  E.selecionarTudo = function () {
    E.sel = new Set([...D.atual.componentes.map((c) => c.id), ...D.atual.linhas.map((l) => l.id)]);
    FW.emit('selecao');
    E.desenhar();
  };

  E.limparSelecao = function () {
    if (!E.sel.size) return;
    E.sel.clear();
    FW.emit('selecao');
    E.desenhar();
  };

  E.copiar = function () {
    const comps = E.compsSel();
    if (!comps.length) return false;
    const ids = new Set(comps.map((c) => c.id));
    areaTransferencia = {
      edicao: D.atual.edicao,
      componentes: U.clonar(comps),
      linhas: U.clonar(D.atual.linhas.filter((l) => ids.has(l.a.c) && ids.has(l.b.c))),
    };
    return true;
  };

  E.recortar = function () {
    if (E.copiar()) E.apagar();
  };

  E.podeColar = () => !!areaTransferencia && areaTransferencia.edicao === D.atual.edicao;

  E.colar = function (desloc) {
    if (!E.podeColar()) return;
    const d = desloc === undefined ? 10 : desloc;
    const novo = {};
    const comps = U.clonar(areaTransferencia.componentes);
    const linhas = U.clonar(areaTransferencia.linhas);
    D.mudar((doc) => {
      const usados = new Set(doc.componentes.map((c) => c.des));
      const grupos = {}; // a cópia de um grupo é outro grupo
      for (const c of comps) {
        if (c.grupo) c.grupo = grupos[c.grupo] || (grupos[c.grupo] = U.novoId('g'));
        novo[c.id] = U.novoId(c.tipo === 'juncao' ? 'j' : 'c');
        c.id = novo[c.id];
        c.x += d; c.y += d;
        // contatos repetem de propósito a marca da bobina (K1): só os outros ganham identificação nova
        if (c.des && usados.has(c.des) && c.tipo !== 'contato') {
          const pre = (FW.biblioteca.def(c.tipo) || {}).prefixo;
          c.des = D.proximaDesignacao(typeof pre === 'function' ? pre(c) : pre);
        }
        usados.add(c.des);
        doc.componentes.push(c);
      }
      for (const l of linhas) {
        l.id = U.novoId('l');
        l.a.c = novo[l.a.c]; l.b.c = novo[l.b.c];
        doc.linhas.push(l);
      }
    });
    E.sel = new Set([...comps.map((c) => c.id), ...linhas.map((l) => l.id)]);
    areaTransferencia.componentes.forEach((c) => { c.x += d; c.y += d; }); // colar de novo vai em escada
    FW.emit('selecao');
    E.desenhar();
  };

  E.duplicar = function () {
    if (E.copiar()) E.colar();
  };

  /** Muda propriedades de um componente (painel). */
  E.mudarComponente = function (id, fn) {
    D.mudar((doc) => {
      const c = doc.componentes.find((x) => x.id === id);
      if (c) fn(c);
      E.limparLinhasOrfas(doc);
    });
  };

  E.mudarLinha = function (id, fn) {
    D.mudar((doc) => {
      const l = doc.linhas.find((x) => x.id === id);
      if (l) fn(l);
    });
  };
})();
