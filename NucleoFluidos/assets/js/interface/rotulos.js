/* Números das conexões (1, 2, 14, 12…): escolhe a posição de cada um sem encostar no desenho, nas linhas que saem das
 * conexões, nos círculos das conexões nem nos outros números do mesmo componente.
 * O desenho do símbolo é medido de verdade (traços e textos) numa folha SVG escondida; o resultado fica em cache.
 * FW.rotulos.colocar(c) → [{ id, rotulo, x, y, fs, colisoes }] em coordenadas da folha (x, y = linha de base, texto centrado).
 */
(function () {
  'use strict';
  const FW = window.FW;

  const NS = 'http://www.w3.org/2000/svg';
  const FONTES = [2.4, 2.1, 1.8]; // tamanhos tentados, do preferido para o menor
  const MARGEM = 0.2; // folga mínima entre o número e qualquer traço (mm)
  const pontosCache = new Map();
  const posCache = new Map();
  let medidor = null;

  const r3 = (v) => Math.round(v * 1000) / 1000;

  /** Pontos que o desenho do símbolo ocupa (coordenadas locais do componente, sem girar): amostras ao longo dos traços,
   *  e dentro dos elementos cheios e dos textos. */
  function pontosDoSimbolo(c) {
    const def = FW.biblioteca.def(c.tipo);
    const chave = c.tipo + '|' + JSON.stringify(c.props || {});
    if (pontosCache.has(chave)) return pontosCache.get(chave);
    if (!medidor) {
      medidor = document.createElementNS(NS, 'svg');
      medidor.setAttribute('width', '10');
      medidor.setAttribute('height', '10');
      medidor.setAttribute('class', 'fw-medidor');
      medidor.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;overflow:visible;pointer-events:none';
      document.body.appendChild(medidor);
    }
    let svg = '';
    try { svg = def.desenhar(Object.assign({}, c, { x: 0, y: 0, rot: 0, espH: false, espV: false }), undefined) || ''; } catch (e) { svg = ''; }
    medidor.innerHTML = `<g class="fw-sym">${svg}</g>`;
    const pts = [];
    for (const el of medidor.querySelectorAll('line,polyline,polygon,path,circle,rect,ellipse,text')) {
      const cls = el.getAttribute('class') || '';
      if (/fw-acion|fw-realce|fw-hit/.test(cls)) continue; // círculos de clique, invisíveis
      const m = el.getCTM();
      if (!m) continue;
      const poe = (x, y) => pts.push([m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
      const cheio = el.tagName === 'text' || /(^|\s)f(\s|$)/.test(cls);
      if (cheio) { // dentro do elemento (ponto cheio, triângulo cheio, texto)
        const b = el.getBBox();
        for (let x = b.x; x <= b.x + b.width + 1e-6; x += 0.4) for (let y = b.y; y <= b.y + b.height + 1e-6; y += 0.4) poe(x, y);
        poe(b.x + b.width, b.y + b.height);
        continue;
      }
      let L = 0;
      try { L = el.getTotalLength(); } catch (e) { L = 0; }
      const passos = Math.min(600, Math.max(2, Math.ceil(L / 0.35)));
      for (let i = 0; i <= passos; i++) { const q = el.getPointAtLength((L * i) / passos); poe(q.x, q.y); }
    }
    medidor.innerHTML = '';
    if (pontosCache.size > 400) pontosCache.clear();
    pontosCache.set(chave, pts);
    return pts;
  }

  /** Candidatos de posição para o número de uma conexão: [{ cx, cy, pref }] (centro do texto; pref = preferência, menor é melhor). */
  function candidatos(p, w, h) {
    const out = [];
    const ws = w / 2, hs = h / 2;
    if (p.dy !== 0) { // conexão vertical: o número fica ao lado da linha, perto da ponta
      let i = 0;
      for (const a of [0.2, 1.4, 2.6, 3.8, -1.2]) {
        for (const xo of [0.9, 1.7]) {
          for (const s of [1, -1]) out.push({ cx: p.x + s * (xo + ws), cy: p.y + p.dy * a + (a <= 0.2 ? p.dy * -hs * 0.2 : 0), pref: i++ * 0.15 + Math.abs(a) * 0.3 + xo * 0.5 + (s < 0 ? 0.1 : 0) });
        }
      }
    } else if (p.dx !== 0) { // conexão horizontal: o número fica acima ou abaixo da linha
      let i = 0;
      for (const b of [0.9, 1.9, 3.0, 4.1, -2.0]) {
        for (const v of [-1, 1]) {
          for (const extra of [0.55, 1.4]) out.push({ cx: p.x + p.dx * (b + ws), cy: p.y + v * (hs + extra), pref: i++ * 0.15 + Math.abs(b) * 0.3 + extra * 0.5 + (v > 0 ? 0.15 : 0) });
        }
      }
    }
    return out;
  }

  const dentro = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  const cruzam = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

  function calcular(c0, extras) {
    const todas = FW.geo.portas(c0);
    const rot = todas.filter((p) => p.rotulo);
    if (!rot.length) return [];
    // obstáculos: desenho do símbolo, linha que sai de cada conexão e círculo de cada conexão
    const obs = pontosDoSimbolo(c0).map(([x, y]) => FW.geo.paraFolha(c0, x, y));
    for (const p of todas) {
      if (p.dx || p.dy) for (let t = 0; t <= 6; t += 0.4) obs.push([p.x + p.dx * t, p.y + p.dy * t]);
      for (let a = 0; a < 6.3; a += 0.8) obs.push([p.x + 0.85 * Math.cos(a), p.y + 0.85 * Math.sin(a)]);
    }
    for (const q of extras || []) obs.push(q);
    const colocados = [];
    const res = [];
    for (const p of rot) {
      const txt = String(p.rotulo);
      let melhor = null;
      FONTES.forEach((fs, fi) => {
        const w = txt.length * fs * 0.62, h = fs * 0.78;
        for (const cd of candidatos(p, w, h)) {
          const caixa = [cd.cx - w / 2 - MARGEM, cd.cy - h / 2 - MARGEM, cd.cx + w / 2 + MARGEM, cd.cy + h / 2 + MARGEM];
          let col = 0;
          for (const [x, y] of obs) if (dentro(caixa, x, y)) col++;
          const sobre = colocados.some((b) => cruzam(caixa, b));
          const custo = col * 20 + (sobre ? 400 : 0) + fi * 6 + cd.pref;
          if (!melhor || custo < melhor.custo) melhor = { custo, cx: cd.cx, cy: cd.cy, fs, col: col + (sobre ? 100 : 0), caixa };
        }
      });
      if (!melhor) continue;
      colocados.push(melhor.caixa);
      res.push({ id: p.id, rotulo: txt, x: r3(melhor.cx), y: r3(melhor.cy + 0.36 * melhor.fs), fs: melhor.fs, colisoes: melhor.col });
    }
    return res;
  }

  /** Pontos das linhas do circuito que passam perto do componente (relativos à origem dele), amostrados a cada ~0,6 mm. */
  function pontosDeLinhas(c, doc) {
    const caixa = FW.geo.caixa(c);
    const m = 12;
    const x0 = caixa[0] - m, y0 = caixa[1] - m, x1 = caixa[2] + m, y1 = caixa[3] + m;
    const out = [];
    for (const l of doc.linhas || []) {
      let pts = null;
      try { pts = FW.geo.pontosLinha(l, doc); } catch (e) { pts = null; }
      if (!pts || pts.length < 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue;
        const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 0.6));
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) out.push([r3(x - c.x), r3(y - c.y)]);
        }
      }
    }
    return out;
  }

  /* ---------------- leituras da simulação (valor lido ao lado do componente) ---------------- */

  const leitCache = { chave: '', obs: [], caixas: [], pos: new Map() };

  /** Tudo o que uma leitura não pode cobrir: desenho de todos os componentes, linhas, números das conexões e identificações.
   *  Recalcula só quando o desenho muda (a simulação redesenha várias vezes por segundo). */
  function prepararLeituras(doc) {
    const chave = doc.componentes.map((c) => [c.id, c.tipo, c.x, c.y, c.rot || 0, c.espH ? 1 : 0, c.espV ? 1 : 0, JSON.stringify(c.props || {})].join(',')).join(';') +
      '#' + (doc.linhas || []).map((l) => l.a.c + l.a.p + l.b.c + l.b.p).join(';');
    if (leitCache.chave === chave) return leitCache;
    const obs = [];
    const caixas = [];
    for (const c of doc.componentes) {
      const def = FW.biblioteca.def(c.tipo);
      if (!def) continue;
      for (const [x, y] of pontosDoSimbolo(c)) obs.push(FW.geo.paraFolha(c, x, y));
      for (const l of FW.rotulos.colocar(c, doc)) {
        const w = String(l.rotulo).length * l.fs * 0.62, h = l.fs * 0.78;
        caixas.push([l.x - w / 2 - 0.2, l.y - 0.36 * l.fs - h / 2 - 0.2, l.x + w / 2 + 0.2, l.y - 0.36 * l.fs + h / 2 + 0.2]);
      }
      if (c.des) { // identificação, à esquerda do componente
        const [x1, y1, , y2] = FW.geo.caixa(c);
        const w = String(c.des).length * 2.8 * 0.66, ym = (y1 + y2) / 2;
        caixas.push([x1 - 1 - w, ym - 1.6, x1 - 1, ym + 1.6]);
        caixas.push([x1 - 1 - w, y1 - 3.6, x1 - 1, y1 - 0.4]); // ou no canto de cima, quando a conexão da esquerda ocupa o meio
      }
    }
    for (const l of doc.linhas || []) {
      let pts = null;
      try { pts = FW.geo.pontosLinha(l, doc); } catch (e) { pts = null; }
      if (!pts || pts.length < 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 0.6));
        for (let k = 0; k <= n; k++) obs.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
      }
    }
    leitCache.chave = chave;
    leitCache.obs = obs;
    leitCache.caixas = caixas;
    leitCache.pos = new Map();
    return leitCache;
  }

  FW.rotulos = {
    /** Lugar da leitura `texto` do componente c: em cima (manômetro, unidade condicionadora) ou ao lado, sem cobrir o desenho,
     *  as linhas, os números das conexões, as identificações nem outras leituras já colocadas (ctx.colocados).
     *  Devolve { x, y, fs } (texto centrado; y = linha de base). */
    colocarLeitura(c, texto, doc, ctx) {
      const cache = prepararLeituras(doc);
      const fs = 2.6, w = String(texto).length * fs * 0.62, h = fs * 0.8;
      const chave = c.id + '|' + String(texto).length;
      let sel = cache.pos.get(chave);
      if (!sel) {
        const [x1, y1, x2, y2] = FW.geo.caixa(c);
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        const acima = c.tipo === 'manometro' || c.tipo === 'conservacao';
        const cand = [];
        const noAlto = () => { for (const d of [0.8, 2.0, 3.4]) cand.push({ cx, cy: y1 - d - h / 2 }); };
        const aDireita = () => { for (const d of [1, 2.2]) for (const v of [y1 + 6, cy, y1 + 2.5, y2 - 2, y1 - 1, y2 + 2]) cand.push({ cx: x2 + d + w / 2, cy: v }); };
        const aEsquerda = () => { for (const d of [1, 2.2]) for (const v of [y1 + 6, cy, y1 + 2.5, y2 - 2, y1 - 1, y2 + 2]) cand.push({ cx: x1 - d - w / 2, cy: v }); };
        const embaixo = () => { for (const d of [0.8, 2.0, 3.4]) cand.push({ cx, cy: y2 + d + h / 2 }); };
        if (acima) { noAlto(); aDireita(); aEsquerda(); embaixo(); } else { aDireita(); noAlto(); aEsquerda(); embaixo(); }
        const reg = [x1 - 40 - w, y1 - 40, x2 + 40 + w, y2 + 40];
        const perto = cache.obs.filter(([x, y]) => x >= reg[0] && x <= reg[2] && y >= reg[1] && y <= reg[3]);
        let melhor = null;
        cand.forEach((cd, i) => {
          const caixa = [cd.cx - w / 2 - 0.3, cd.cy - h / 2 - 0.3, cd.cx + w / 2 + 0.3, cd.cy + h / 2 + 0.3];
          let col = 0;
          for (const [x, y] of perto) if (dentro(caixa, x, y)) col++;
          const sobre = cache.caixas.some((b) => cruzam(caixa, b)) || (ctx && ctx.colocados.some((b) => cruzam(caixa, b)));
          const custo = col * 20 + (sobre ? 400 : 0) + i * 0.4;
          if (!melhor || custo < melhor.custo) melhor = { custo, cx: cd.cx, cy: cd.cy };
        });
        sel = { x: r3(melhor.cx), y: r3(melhor.cy + 0.36 * fs), fs };
        cache.pos.set(chave, sel);
      }
      if (ctx) ctx.colocados.push([sel.x - w / 2 - 0.2, sel.y - 0.36 * fs - h / 2 - 0.2, sel.x + w / 2 + 0.2, sel.y - 0.36 * fs + h / 2 + 0.2]);
      return sel;
    },

    /** Posições dos números das conexões do componente c (coordenadas da folha). Com `doc`, as linhas desenhadas perto do
     *  componente (inclusive as ligadas às suas conexões) também contam como obstáculos. */
    colocar(c, doc) {
      const def = FW.biblioteca.def(c.tipo);
      if (!def) return [];
      // a posição do componente não importa: calcula na origem e desloca; as portas entram na chave (a pilotagem se mexe na simulação)
      const c0 = { tipo: c.tipo, props: c.props, rot: c.rot || 0, espH: !!c.espH, espV: !!c.espV, x: 0, y: 0, id: c.id };
      const extras = doc ? pontosDeLinhas(c, doc) : [];
      let chave;
      try { chave = c.tipo + '|' + JSON.stringify(c.props || {}) + '|' + c0.rot + c0.espH + c0.espV + '|' + JSON.stringify(FW.geo.portas(c0).map((p) => [p.id, p.x, p.y, p.rotulo])) + '|' + extras.map((q) => q[0] + ',' + q[1]).join(';'); } catch (e) { return []; }
      let r = posCache.get(chave);
      if (!r) {
        r = calcular(c0, extras);
        if (posCache.size > 600) posCache.clear();
        posCache.set(chave, r);
      }
      return r.map((l) => Object.assign({}, l, { x: r3(l.x + c.x), y: r3(l.y + c.y) }));
    },
  };
})();
