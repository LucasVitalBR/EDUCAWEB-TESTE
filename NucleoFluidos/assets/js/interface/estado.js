/* Diagrama de estado (trajeto-tempo).
 *
 * É um objeto da folha (biblioteca > Diagramas). Para acompanhar um componente, arraste-o para cima do diagrama
 * (ele volta ao lugar e entra numa linha nova) ou escolha na janela (dois cliques). Cada linha mostra uma grandeza:
 *   cilindro   curso (mm), velocidade (m/s), aceleração (m/s²), força (N)
 *   motor      rotação (rpm)          oscilador  ângulo (°)
 *   válvula    posição (a, b, c…)     manômetro  pressão (bar)
 *   medidor    vazão (l/min), volume total (l)
 *   elétricos, pressostato, sensores…  estado (0/1)
 * Na janela: intervalo mostrado (ajuste automático, últimos N s, fixo de… a…), colunas de texto (identificação,
 * componente, grandeza), cor e área preenchida, linha fina ou grossa, e salvar os valores gravados (CSV, o
 * "arquivo de protocolo" ). A gravação vive só na memória e recomeça a cada simulação.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const S = FW.sym;
  const B = FW.biblioteca;

  // mesmas cores e mesmo traço do painel trajeto-passo (FW.diagrama.CORES)
  const CORES = ['#1f4fd8', '#d32f2f', '#1b8a2e', '#8e44ad', '#e67e22', '#0f8b8d', '#111111'];
  const AMOSTRA = 0.01; // s
  const MAX = 60000;
  const CAB = 6; // mm: faixa dos tempos
  const COL = { des: 12, nome: 26, grandeza: 22 };
  const EIXO = 9; // mm: números da escala de cada linha
  const r2 = (v) => Math.round(v * 100) / 100;
  const copia = (o) => JSON.parse(JSON.stringify(o));

  const REG = {}; // id do diagrama → {t: [], s: [[...] por item], aux: []}

  function novo() {
    return { intervalo: 'auto', ultimos: 10, ini: 0, fim: 10, colDes: true, colNome: true, colGrandeza: true, preencher: false, grossa: false, largura: 200, altLinha: 14, itens: [] };
  }
  function normalizar(d) {
    const p = novo();
    for (const k of Object.keys(p)) if (d[k] === undefined) d[k] = p[k];
    return d;
  }
  const dadosDe = (c) => normalizar((c.props && c.props.dados) || novo());

  /* ---------------- grandezas ---------------- */
  function grandezas(c) {
    if (!c) return [];
    const t = c.tipo;
    if (/^cilindro/.test(t)) return ['curso', 'velocidade', 'aceleracao', 'forca'];
    if (t === 'oscilador') return ['angulo'];
    if (t === 'motor') return ['rotacao'];
    if (t === 'valvula') return ['posicao'];
    if (t === 'manometro' || t === 'manometroDif') return ['pressao'];
    if (t === 'medidorVazao') return ['vazao', 'volume'];
    const def = B.def(t);
    if (def && (def.familia === 'eletrica' || ['pressostato', 'indicadorPressao', 'contador', 'sensorAr', 'ventosa', 'sequenciador'].includes(t))) {
      return t === 'juncaoEletrica' || /^fonte/.test(t) ? [] : ['estado'];
    }
    return [];
  }
  const UNID = { curso: 'mm', velocidade: 'm/s', aceleracao: 'm/s²', forca: 'N', angulo: '°', rotacao: 'rpm', posicao: '', pressao: 'bar', vazao: 'l/min', volume: 'l', estado: '' };
  const degrau = (g) => g === 'posicao' || g === 'estado';

  /** Valor bruto da grandeza no estado da simulação (null quando não há). */
  function ler(c, g, e) {
    if (!e) return null;
    switch (g) {
      case 'curso': return e.mm !== undefined ? e.mm : e.pos !== undefined ? e.pos * (Number(B.prop(c, 'curso')) || 100) : null;
      case 'velocidade': return e.v !== undefined ? e.v : null;
      case 'forca': return e.F !== undefined ? e.F : null;
      case 'angulo': return e.pos !== undefined ? e.pos * (Number(B.prop(c, 'anguloGiro')) || 180) : null;
      case 'rotacao': return e.rpm !== undefined ? e.rpm : null;
      case 'posicao': return e.pos !== undefined ? e.pos : null;
      case 'pressao': return e.bar !== undefined ? e.bar : null;
      case 'vazao': return e.lmin !== undefined ? e.lmin : null;
      case 'estado': {
        for (const k of ['ligado', 'acionado', 'aceso', 'peca', 'saida']) if (e[k] !== undefined) return e[k] ? 1 : 0;
        if (e.fechado !== undefined) return e.fechado ? 0 : 1;
        return null;
      }
      default: return null;
    }
  }

  /* ---------------- gravação ---------------- */
  const diagramas = () => (FW.doc.atual ? FW.doc.atual.componentes.filter((c) => c.tipo === 'diagramaEstado') : []);

  function recomecar() {
    for (const k of Object.keys(REG)) delete REG[k];
  }

  function gravar() {
    if (!FW.sim.ativo) return;
    const t = FW.sim.t;
    for (const dg of diagramas()) {
      const d = dadosDe(dg);
      let r = REG[dg.id];
      if (!r) r = REG[dg.id] = { t: [], s: [], aux: [], chave: '' };
      const chave = d.itens.map((it) => it.c + '.' + it.g).join('|');
      if (r.chave !== chave) { r.t = []; r.s = d.itens.map(() => []); r.aux = d.itens.map(() => ({})); r.chave = chave; }
      const ult = r.t.length ? r.t[r.t.length - 1] : -1;
      if (t - ult < AMOSTRA - 1e-9) continue;
      const dt = ult < 0 ? 0 : t - ult;
      r.t.push(t);
      d.itens.forEach((it, i) => {
        const c = FW.doc.comp(it.c);
        const e = c && FW.sim.estado[c.id];
        const a = r.aux[i];
        let v;
        if (it.g === 'aceleracao') {
          const vel = e && e.v !== undefined ? e.v : null;
          v = vel === null || a.v === undefined || dt <= 0 ? (vel === null ? null : 0) : (vel - a.v) / dt;
          if (vel !== null) a.v = vel;
          if (v !== null && a.f !== undefined) v = 0.5 * v + 0.5 * a.f; // suaviza o ruído do passo
          a.f = v;
        } else if (it.g === 'volume') {
          const q = ler(c, 'vazao', e);
          a.vol = (a.vol || 0) + (q === null ? 0 : (Math.abs(q) * dt) / 60);
          v = q === null ? null : a.vol;
        } else v = c ? ler(c, it.g, e) : null;
        r.s[i].push(v);
      });
      if (r.t.length > MAX) { const n = r.t.length - MAX; r.t.splice(0, n); r.s.forEach((s) => s.splice(0, n)); }
    }
  }

  /* ---------------- desenho ---------------- */
  function bonito(v) {
    if (!(v > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p + 1e-12) return m * p;
    return 10 * p;
  }
  const fmt = (v) => { const a = Math.abs(v); return a >= 100 || v === 0 ? String(Math.round(v)) : a >= 10 ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v * 100) / 100).replace('.', ','); };

  /** Faixa [mín, máx] da linha e rótulos da escala. */
  function escala(c, it, serie) {
    if (it.g === 'estado') return { min: 0, max: 1, rot: ['1', '0'] };
    if (it.g === 'posicao') {
      const n = c && c.tipo === 'valvula' ? FW.biblioteca.geoValvula(c).nPos : 2;
      return { min: 0, max: Math.max(1, n - 1), inv: true, rot: ['a', String.fromCharCode(96 + Math.max(2, n))] };
    }
    if (it.g === 'curso') { const m = Number(B.prop(c, 'curso')) || 100; return { min: 0, max: m, rot: [fmt(m), '0'] }; }
    if (it.g === 'angulo') { const m = Number(B.prop(c, 'anguloGiro')) || 180; return { min: 0, max: m, rot: [fmt(m), '0'] }; }
    let lo = 0, hi = 0;
    for (const v of serie || []) if (v !== null) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const pad = { pressao: 1, vazao: 1, volume: 0.1, velocidade: 0.05, aceleracao: 0.5, forca: 10, rotacao: 10 }[it.g] || 1;
    hi = hi > 0 ? bonito(hi) : lo < 0 ? 0 : pad;
    lo = lo < 0 ? -bonito(-lo) : 0;
    return { min: lo, max: hi, rot: [fmt(hi), fmt(lo)] };
  }

  function geo(d) {
    const xt = (d.colDes ? COL.des : 0) + (d.colNome ? COL.nome : 0) + (d.colGrandeza ? COL.grandeza : 0);
    const x0 = xt + EIXO;
    const W = Math.max(x0 + 40, d.largura);
    const H = CAB + Math.max(1, d.itens.length) * d.altLinha;
    return { xt, x0, x1: W - 4, W, H };
  }

  /** Janela de tempo [t0, t1] conforme o intervalo escolhido. */
  function janelaTempo(d, r) {
    const tFim = r && r.t.length ? r.t[r.t.length - 1] : 0;
    if (d.intervalo === 'fixo') return [Math.min(d.ini, d.fim - 0.1), Math.max(d.fim, d.ini + 0.1)];
    if (d.intervalo === 'ultimos') { const n = Math.max(0.5, d.ultimos); return [Math.max(0, tFim - n), Math.max(n, tFim)]; }
    // automático: até o ciclo se repetir, a escala cresce com o tempo; depois mostra uns três ciclos e rola
    const per = r ? periodo(r) : 0;
    if (per > 0) { const n = Math.min(30, Math.max(1, per * 3)); if (tFim > n) return [tFim - n, tFim]; }
    return [0, Math.max(1, bonito(Math.max(tFim, 1e-3)))];
  }

  /** Período do ciclo (s): tempo entre as duas últimas vezes que a primeira linha passa do meio para cima. */
  function periodo(r) {
    const s = r.s[0];
    if (!s) return 0;
    let lo = Infinity, hi = -Infinity;
    for (const v of s) if (v !== null) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!(hi > lo)) return 0;
    const meio = (lo + hi) / 2, sub = [];
    for (let k = 1; k < s.length; k++) if (s[k - 1] !== null && s[k] !== null && s[k - 1] < meio && s[k] >= meio) sub.push(r.t[k]);
    return sub.length >= 2 ? sub[sub.length - 1] - sub[sub.length - 2] : 0;
  }

  function nomeComp(c) { return c ? FW.biblioteca.def(c.tipo).nome(c) : '?'; }

  function svg(c) {
    const d = dadosDe(c);
    const g = geo(d);
    const r = REG[c.id];
    const vale = r && r.chave === d.itens.map((it) => it.c + '.' + it.g).join('|');
    const [t0, t1] = janelaTempo(d, vale ? r : null);
    const X = (t) => g.x0 + ((g.x1 - g.x0) * (t - t0)) / (t1 - t0);
    const fino = ' stroke="#c9ced6" stroke-width="0.15"';
    let s = S.ret(0, 0, g.W, g.H, 'b');
    // eixo do tempo
    const nTicks = Math.max(4, Math.round((g.x1 - g.x0) / 14)), passo = bonito((t1 - t0) / nTicks);
    for (let t = Math.ceil(t0 / passo - 1e-9) * passo; t <= t1 + 1e-9; t += passo) {
      const x = X(t);
      s += `<line x1="${r2(x)}" y1="${CAB}" x2="${r2(x)}" y2="${r2(g.H)}"${fino}/>`;
      const rt = fmt(Math.round(t / passo) * passo);
      s += x < g.x0 + 1 ? `<g font-weight="700">${S.texto(x + 0.6, CAB / 2, rt, 2.4, 'start')}</g>` : `<g font-weight="700">${S.texto(x, CAB / 2, rt, 2.4)}</g>`;
    }
    s += S.texto(g.x0 - 0.8, CAB / 2, 't (s)', 2.2, 'end');
    // linhas
    const espessura = d.grossa ? 0.9 : 0.6;
    if (!d.itens.length) s += S.texto((g.x0 + g.x1) / 2, CAB + d.altLinha / 2, FW.t('de.vazio'), 2.4);
    d.itens.forEach((it, i) => {
      const comp = FW.doc.comp(it.c);
      const yA = CAB + i * d.altLinha, ya = yA + 2, yb = yA + d.altLinha - 2;
      const serie = vale ? r.s[i] : null;
      const esc = escala(comp, it, serie);
      const Y = (v) => { let f = (v - esc.min) / (esc.max - esc.min || 1); if (esc.inv) f = 1 - f; return yb - (yb - ya) * Math.max(0, Math.min(1, f)); };
      if (i) s += S.linha(0, yA, g.W, yA);
      s += `<line x1="${r2(g.x0)}" y1="${r2(ya)}" x2="${r2(g.x1)}" y2="${r2(ya)}"${fino}/><line x1="${r2(g.x0)}" y1="${r2((ya + yb) / 2)}" x2="${r2(g.x1)}" y2="${r2((ya + yb) / 2)}"${fino}/><line x1="${r2(g.x0)}" y1="${r2(yb)}" x2="${r2(g.x1)}" y2="${r2(yb)}"${fino}/>`;
      if (esc.min < 0 && esc.max > 0) s += `<line x1="${r2(g.x0)}" y1="${r2(Y(0))}" x2="${r2(g.x1)}" y2="${r2(Y(0))}"${fino}/>`;
      s += S.texto(g.x0 - 0.8, ya, esc.rot[0], 2, 'end') + S.texto(g.x0 - 0.8, yb, esc.rot[1], 2, 'end');
      const ym = yA + d.altLinha / 2;
      let x = 1;
      const corL = it.cor || CORES[i % CORES.length];
      if (d.colDes) { s += `<g font-weight="700">${S.texto(x + 0.5, ym, comp ? comp.des || '' : '', 3.2, 'start').replace('class="tx"', `class="tx" style="fill:${corL}"`)}</g>`; x += COL.des; }
      if (d.colNome) { const n = nomeComp(comp); s += S.texto(x, ym, n.length > 20 ? n.slice(0, 19) + '…' : n, 2.1, 'start'); x += COL.nome; }
      if (d.colGrandeza) s += S.texto(x, ym, FW.t('de.g.' + it.g) + (UNID[it.g] ? ' (' + UNID[it.g] + ')' : ''), 2.1, 'start');
      // curva
      if (serie && serie.length) {
        const pts = [];
        let ant = null;
        const n = r.t.length, salto = Math.max(1, Math.floor(n / 1500));
        for (let k = 0; k < n; k++) {
          const t = r.t[k];
          if (t < t0 - 1e-9 || t > t1 + 1e-9) continue;
          if (k % salto && k !== n - 1 && !degrau(it.g)) continue;
          const v = serie[k];
          if (v === null) { ant = null; continue; }
          const px = r2(X(t)), py = r2(Y(v));
          if (degrau(it.g) && ant !== null && ant !== py) pts.push([px, ant]);
          if (!(degrau(it.g) && ant === py && k !== n - 1)) pts.push([px, py]);
          ant = py;
        }
        if (pts.length > 1) {
          const cor = it.cor || CORES[i % CORES.length];
          const lista = pts.map((p) => p[0] + ',' + p[1]).join(' ');
          if (d.preencher) s += `<polygon points="${pts[0][0]},${r2(yb)} ${lista} ${pts[pts.length - 1][0]},${r2(yb)}" fill="${cor}" fill-opacity="0.22" stroke="none"/>`;
          s += `<polyline points="${lista}" stroke="${cor}" stroke-width="${espessura}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
        }
      }
    });
    if (vale && FW.sim.ativo && r.t.length) { const tA = r.t[r.t.length - 1]; if (tA >= t0 && tA <= t1) s += `<line x1="${r2(X(tA))}" y1="${CAB}" x2="${r2(X(tA))}" y2="${r2(g.H)}" stroke="#d0281c" stroke-width="0.15"/>`; }
    s += S.linha(0, CAB, g.W, CAB) + S.linha(g.xt, 0, g.xt, g.H) + S.ret(0, 0, g.W, g.H);
    return s;
  }

  /* ---------------- arrastar um componente para cima do diagrama ---------------- */
  /** Chamado pelo editor no fim de um arraste: true se o componente caiu num diagrama de estado (e entrou nele). */
  function soltar(c, ponto) {
    if (!c || c.tipo === 'diagramaEstado' || !ponto) return false;
    const gs = grandezas(c);
    const alvo = diagramas().find((dg) => { const [a, b, x2, y2] = FW.geo.caixa(dg); return ponto[0] >= a && ponto[0] <= x2 && ponto[1] >= b && ponto[1] <= y2; });
    if (!alvo) return false;
    if (!gs.length) { FW.emit('dica', FW.t('de.semGrandeza', { comp: c.des || nomeComp(c) })); return true; }
    const d = dadosDe(alvo);
    const usadas = d.itens.filter((it) => it.c === c.id).map((it) => it.g);
    const g = gs.find((x) => !usadas.includes(x));
    if (!g) { FW.emit('dica', FW.t('de.jaEsta', { comp: c.des || nomeComp(c) })); return true; }
    FW.editor.mudarComponente(alvo.id, (x) => {
      const dd = normalizar(copia(dadosDe(x)));
      dd.itens.push({ c: c.id, g, cor: CORES[dd.itens.length % CORES.length] });
      x.props = x.props || {};
      x.props.dados = dd;
    });
    FW.emit('dica', FW.t('de.adicionado', { comp: c.des || nomeComp(c), g: FW.t('de.g.' + g) }));
    return true;
  }

  /* ---------------- janela ---------------- */
  function csv(c) {
    const d = dadosDe(c), r = REG[c.id];
    if (!r || !r.t.length) return null;
    const cab = ['t (s)'].concat(d.itens.map((it) => { const k = FW.doc.comp(it.c); return ((k && k.des) || nomeComp(k)) + ' ' + FW.t('de.g.' + it.g) + (UNID[it.g] ? ' (' + UNID[it.g] + ')' : ''); }));
    const linhas = [cab.join(';')];
    const num = (v) => (v === null || v === undefined ? '' : String(Math.round(v * 1e5) / 1e5).replace('.', ','));
    for (let k = 0; k < r.t.length; k++) linhas.push([num(r.t[k])].concat(r.s.map((s) => num(s[k]))).join(';'));
    return linhas.join('\r\n');
  }

  function abrirJanela(id) {
    const c0 = FW.doc.comp(id);
    if (!c0) return;
    const d = copia(dadosDe(c0));
    const cands = FW.doc.atual.componentes.filter((k) => k.id !== id && grandezas(k).length);
    const rotulo = (k) => (k.des ? k.des + ' — ' : '') + nomeComp(k);
    const corpo = U.el(`<div class="fw-de">
      <section><h4 class="fw-de-tit"></h4><div class="fw-de-itens"></div><button type="button" class="fw-btn fw-de-mais"></button><p class="fw-de-dica"></p></section>
      <section class="fw-de-grade">
        <fieldset><legend data-t="de.intervalo"></legend>
          <label><input type="radio" name="intervalo" value="auto"><span data-t="de.auto"></span></label>
          <label><input type="radio" name="intervalo" value="ultimos"><span data-t="de.ultimos"></span> <input type="number" name="ultimos" min="0.5" step="0.5"> s</label>
          <label><input type="radio" name="intervalo" value="fixo"><span data-t="de.fixo"></span> <input type="number" name="ini" min="0" step="0.5"> <span data-t="de.ate"></span> <input type="number" name="fim" min="0.1" step="0.5"> s</label>
        </fieldset>
        <fieldset><legend data-t="de.colunas"></legend>
          <label><input type="checkbox" name="colDes"><span data-t="de.colDes"></span></label>
          <label><input type="checkbox" name="colNome"><span data-t="de.colNome"></span></label>
          <label><input type="checkbox" name="colGrandeza"><span data-t="de.colGrandeza"></span></label>
        </fieldset>
        <fieldset><legend data-t="de.aparencia"></legend>
          <label><input type="checkbox" name="preencher"><span data-t="de.preencher"></span></label>
          <label><input type="checkbox" name="grossa"><span data-t="de.grossa"></span></label>
          <label><span data-t="de.largura"></span> <input type="number" name="largura" min="80" max="400" step="5"> mm</label>
          <label><span data-t="de.altLinha"></span> <input type="number" name="altLinha" min="8" max="40" step="1"> mm</label>
        </fieldset>
      </section>
      <button type="button" class="fw-btn fw-de-csv"></button>
    </div>`);
    corpo.querySelectorAll('[data-t]').forEach((el) => { el.textContent = FW.t(el.dataset.t); });
    corpo.querySelector('.fw-de-tit').textContent = FW.t('de.itens');
    corpo.querySelector('.fw-de-mais').textContent = FW.t('de.adicionar');
    corpo.querySelector('.fw-de-dica').textContent = FW.t('de.dicaArrastar');
    const csvBt = corpo.querySelector('.fw-de-csv');
    csvBt.textContent = FW.t('de.csv');
    csvBt.disabled = !csv(c0);
    const campo = (n) => corpo.querySelector(`[name="${n}"]`);
    corpo.querySelectorAll('[name="intervalo"]').forEach((r) => { r.checked = r.value === d.intervalo; });
    for (const k of ['ultimos', 'ini', 'fim', 'largura', 'altLinha']) campo(k).value = d[k];
    for (const k of ['colDes', 'colNome', 'colGrandeza', 'preencher', 'grossa']) campo(k).checked = !!d[k];

    const lista = corpo.querySelector('.fw-de-itens');
    function itens() {
      lista.innerHTML = '';
      if (!d.itens.length) { const p = U.el('<p class="fw-de-vazio"></p>'); p.textContent = FW.t('de.semItens'); lista.appendChild(p); }
      d.itens.forEach((it, i) => {
        const linha = U.el('<div class="fw-de-item"><select data-c></select><select data-g></select><input type="color" data-cor><button type="button" class="fw-iconbtn" data-x></button></div>');
        const sc = linha.querySelector('[data-c]'), sg = linha.querySelector('[data-g]');
        for (const k of cands) { const o = document.createElement('option'); o.value = k.id; o.textContent = rotulo(k); sc.appendChild(o); }
        sc.value = it.c;
        const gs = () => { sg.innerHTML = ''; for (const g of grandezas(FW.doc.comp(it.c))) { const o = document.createElement('option'); o.value = g; o.textContent = FW.t('de.g.' + g) + (UNID[g] ? ' (' + UNID[g] + ')' : ''); sg.appendChild(o); } sg.value = it.g; };
        gs();
        sc.addEventListener('change', () => { it.c = sc.value; const g = grandezas(FW.doc.comp(it.c)); if (!g.includes(it.g)) it.g = g[0]; gs(); });
        sg.addEventListener('change', () => { it.g = sg.value; });
        const cor = linha.querySelector('[data-cor]');
        cor.value = it.cor || CORES[i % CORES.length];
        cor.addEventListener('input', () => { it.cor = cor.value; });
        const x = linha.querySelector('[data-x]');
        x.innerHTML = FW.icone('apagar');
        x.title = FW.t('de.remover');
        x.addEventListener('click', () => { d.itens.splice(i, 1); itens(); });
        lista.appendChild(linha);
      });
    }
    itens();
    const mais = corpo.querySelector('.fw-de-mais');
    mais.disabled = !cands.length;
    mais.addEventListener('click', () => {
      // primeiro componente/grandeza que ainda não está no diagrama
      for (const k of cands) for (const g of grandezas(k)) if (!d.itens.some((it) => it.c === k.id && it.g === g)) { d.itens.push({ c: k.id, g, cor: CORES[d.itens.length % CORES.length] }); itens(); return; }
    });
    csvBt.addEventListener('click', () => {
      const txt = csv(FW.doc.comp(id));
      if (!txt) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv' }));
      a.download = (FW.doc.nome || 'circuito') + ' - diagrama de estado.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });

    const j = FW.janela.criar({
      titulo: FW.t('de.titulo'),
      corpo,
      aoAplicar: () => {
        const num = (k, lo, hi) => { const v = parseFloat(String(campo(k).value).replace(',', '.')); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d[k]; };
        d.intervalo = corpo.querySelector('[name="intervalo"]:checked').value;
        d.ultimos = num('ultimos', 0.5, 3600); d.ini = num('ini', 0, 3600); d.fim = num('fim', 0.1, 3600);
        d.largura = num('largura', 80, 400); d.altLinha = num('altLinha', 8, 40);
        for (const k of ['colDes', 'colNome', 'colGrandeza', 'preencher', 'grossa']) d[k] = campo(k).checked;
        FW.editor.mudarComponente(id, (x) => { x.props = x.props || {}; x.props.dados = copia(d); });
      },
    });
    j.classList.add('fw-janela-estado');
    return j;
  }

  /* ---------------- componente ---------------- */
  B.registrar({
    id: 'diagramaEstado', familia: 'diagramas', prefixo: '',
    caixa: (c) => { const g = geo(dadosDe(c)); return [0, 0, g.W, g.H]; },
    portas: () => [],
    desenhar: (c) => svg(c),
    props: [{ chave: 'dados', padrao: () => novo() }],
    abrir: (c) => abrirJanela(c.id),
    miniatura: () => {
      // eixos com uma curva de curso subindo e descendo
      const s = S.ret(0, 0, 40, 24, 'b') + S.linha(0, 5, 40, 5) + S.linha(8, 0, 8, 24) +
        `<polyline points="9,21 15,8 25,8 31,21 39,21" stroke="${CORES[0]}" stroke-width="0.8" fill="none"/>` + S.ret(0, 0, 40, 24);
      return { svg: s, caixa: [0, 0, 40, 24] };
    },
  });

  FW.on('simulacao', gravar);
  let ativoAntes = false;
  FW.on('modo', () => {
    if (FW.sim.ativo && !ativoAntes) { recomecar(); gravar(); }
    ativoAntes = FW.sim.ativo;
  });

  FW.diagEstado = { novo, grandezas, soltar, abrir: abrirJanela, registro: REG, csv };
})();
