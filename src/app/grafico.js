// Gráfico de tendência (canvas 2D), no estilo dos gráficos da bancada de nível:
// fundo escuro, grade discreta, referência tracejada e janela de tempo escolhida (30 s, 1 min ou 5 min).
// Zoom: roda do mouse = tempo (em torno do cursor); Shift + roda ou roda sobre o eixo = vertical;
// arrastar = navegar no histórico; duplo clique = restaurar. Passar o mouse mostra os valores do instante.
const Y_PADRAO = [0, 160];          // escala esquerda: Hz e % (a carga vai até 150 %, com folga)
const K_I = 5;                      // corrente desenhada ×5: eixo direito 0..30 A
const J_MIN = 5;                    // menor janela de tempo (s)

export class Grafico {
  constructor(canvas) {
    this.c = canvas;
    this.h = [];            // {t, r, f, i, c}
    this.janela = 60;
    this.guarda = 300;      // segundos mantidos no histórico (maior janela)
    this.pausado = false;
    this.atras = 0;         // segundos atrás do "agora" (0 = ao vivo)
    this.y = [...Y_PADRAO];
    this.cursor = null;     // x do mouse no canvas (px CSS)
    this.aoMudar = () => {};
    this.series = [
      { k: 'r', cor: '#FFFFFF', nome: 'Referência', un: 'Hz', traco: [6, 5] },
      { k: 'f', cor: '#2E8B7A', nome: 'Frequência', un: 'Hz', grossa: true },
      { k: 'i', cor: '#6FA8E8', nome: 'Corrente →', un: 'A', esc: K_I },
      { k: 'c', cor: '#EE7A10', nome: 'Carga', un: '%' },
    ];
    this.interacao();
  }
  add(p) {
    if (this.pausado) return;
    const ult = this.h[this.h.length - 1];
    if (ult && this.atras > 0) this.atras += p.t - ult.t;   // navegando no histórico: a vista fica parada
    this.h.push(p);
    while (this.h.length && p.t - this.h[0].t > this.guarda + 1) this.h.shift();
  }
  limpa() { this.h = []; this.atras = 0; }
  restaura() { this.atras = 0; this.y = [...Y_PADRAO]; this.aoMudar(); this.desenha(); }
  get zoomado() { return this.atras > 0 || this.y[0] !== Y_PADRAO[0] || this.y[1] !== Y_PADRAO[1]; }

  // área de plotagem (px CSS)
  area() {
    const w = this.c.clientWidth, h = this.c.clientHeight, L = 52, R = 52, T = 40, B = 46;
    return { w, h, L, R, T, B, pw: w - L - R, ph: h - T - B };
  }
  limites() {
    const tFim = this.h.length ? this.h[this.h.length - 1].t : 0;
    const t1 = tFim - this.atras;
    return { tFim, t0: t1 - this.janela, t1 };
  }
  maxAtras() { const tIni = this.h.length ? this.h[0].t : 0, { tFim } = this.limites(); return Math.max(0, tFim - tIni - this.janela); }

  zoomTempo(fator, fx = 1) {
    const { t0 } = this.limites(), tc = t0 + fx * this.janela;
    const nova = Math.min(this.guarda, Math.max(J_MIN, this.janela * fator));
    const { tFim } = this.limites();
    this.janela = nova;
    this.atras = Math.min(this.maxAtras(), Math.max(0, tFim - (tc + (1 - fx) * nova)));
    this.aoMudar(); this.desenha();
  }
  zoomY(fator, fy = .5) {
    const [a, b] = this.y, vc = a + fy * (b - a);
    let na = vc - (vc - a) * fator, nb = vc + (b - vc) * fator;
    if (nb - na < 5) return;
    if (nb - na > 200) { na = Y_PADRAO[0] - 10; nb = Y_PADRAO[1] + 40; }
    this.y = [Math.max(-20, na), Math.min(200, nb)];
    this.aoMudar(); this.desenha();
  }
  interacao() {
    const c = this.c;
    c.style.touchAction = 'none'; c.style.cursor = 'crosshair';
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const a = this.area(), r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const fator = e.deltaY > 0 ? 1.18 : 1 / 1.18;
      if (e.shiftKey || x < a.L || x > a.L + a.pw) this.zoomY(fator, 1 - Math.min(1, Math.max(0, (y - a.T) / a.ph)));
      else this.zoomTempo(fator, Math.min(1, Math.max(0, (x - a.L) / a.pw)));
    }, { passive: false });
    let arr = null;
    c.addEventListener('pointerdown', (e) => { arr = { x: e.clientX, atras: this.atras }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(); this.cursor = e.clientX - r.left;
      if (arr) { const a = this.area(); this.atras = Math.min(this.maxAtras(), Math.max(0, arr.atras + (e.clientX - arr.x) / a.pw * this.janela)); this.aoMudar(); }
      this.desenha();
    });
    const solta = () => { arr = null; c.style.cursor = 'crosshair'; };
    c.addEventListener('pointerup', solta); c.addEventListener('pointercancel', solta);
    c.addEventListener('pointerleave', () => { this.cursor = null; this.desenha(); });
    c.addEventListener('dblclick', () => this.restaura());
  }

  desenha() {
    const c = this.c, dpr = window.devicePixelRatio || 1;
    const { w, h, L, R, T, B, pw, ph } = this.area();
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const [y0, y1] = this.y, Y = (v) => T + ph - ((v - y0) / (y1 - y0)) * ph;
    const fonte = '"IBM Plex Sans", "Segoe UI", Arial';
    // legenda em linha, no topo
    g.font = `600 14px ${fonte}`; g.textAlign = 'left';
    let x = L;
    for (const s of this.series) {
      g.strokeStyle = s.cor; g.lineWidth = 3; g.setLineDash(s.traco || []);
      g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 22, 16); g.stroke(); g.setLineDash([]);
      const txt = `${s.nome} (${s.un})`;
      g.fillStyle = '#DCE6F2'; g.fillText(txt, x + 28, 21);
      x += 44 + g.measureText(txt).width;
    }
    // grade horizontal com passo "redondo"
    const passo = [2, 5, 10, 25, 50].find((p) => (y1 - y0) / p <= 8) || 50;
    g.font = `13px ${fonte}`; g.lineWidth = 1;
    for (let v = Math.ceil(y0 / passo) * passo; v <= y1 + 1e-6; v += passo) {
      const y = Y(v);
      g.strokeStyle = v === 100 ? 'rgba(238,122,16,.35)' : 'rgba(255,255,255,.09)';
      g.setLineDash(v === 100 ? [4, 4] : []); g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(220,230,242,.85)'; g.textAlign = 'right'; g.fillText(v, L - 8, y + 4);
      g.fillStyle = '#6FA8E8'; g.textAlign = 'left'; g.fillText(+(v / K_I).toFixed(1), L + pw + 8, y + 4);
    }
    g.save(); g.translate(14, T + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillStyle = 'rgba(220,230,242,.6)'; g.font = `12px ${fonte}`; g.fillText('Hz  ·  %', 0, 0); g.restore();
    g.save(); g.translate(w - 10, T + ph / 2); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillStyle = 'rgba(111,168,232,.8)'; g.font = `12px ${fonte}`; g.fillText('A', 0, 0); g.restore();
    // eixo do tempo
    const { t0, t1 } = this.limites();
    g.fillStyle = 'rgba(220,230,242,.85)'; g.textAlign = 'center'; g.font = `13px ${fonte}`;
    for (let k = 0; k <= 6; k++) {
      const xx = L + (k / 6) * pw, s = (k / 6 - 1) * this.janela - this.atras;
      const txt = k === 6 && !this.atras ? 'agora' : Math.abs(s) >= 120 ? `${(s / 60).toFixed(1).replace('.', ',')} min` : `${Math.round(s)} s`;
      g.fillText(txt, xx, T + ph + 18);
    }
    g.fillStyle = 'rgba(220,230,242,.45)'; g.font = `12px ${fonte}`;
    g.fillText('roda: zoom no tempo  ·  Shift + roda (ou roda sobre o eixo): zoom vertical  ·  arrastar: navegar  ·  duplo clique: restaurar', L + pw / 2, h - 6);
    // séries
    g.save(); g.beginPath(); g.rect(L, T - 2, pw, ph + 4); g.clip();
    for (const s of this.series) {
      g.beginPath(); g.strokeStyle = s.cor; g.lineWidth = s.grossa ? 3 : 2.2; g.setLineDash(s.traco || []);
      let ini = false;
      for (const p of this.h) {
        if (p.t < t0 - 1 || p.t > t1 + 1 || p[s.k] === undefined) continue;
        const xx = L + ((p.t - t0) / this.janela) * pw, y = Y(p[s.k] * (s.esc || 1));
        if (!ini) { g.moveTo(xx, y); ini = true; } else g.lineTo(xx, y);
      }
      g.stroke(); g.setLineDash([]);
    }
    // leitura no cursor
    if (this.cursor !== null && this.cursor >= L && this.cursor <= L + pw && this.h.length) {
      const tc = t0 + (this.cursor - L) / pw * this.janela;
      let p = null, dmin = Infinity;
      for (const q of this.h) { const d = Math.abs(q.t - tc); if (d < dmin) { dmin = d; p = q; } }
      if (p && dmin < this.janela / 20) {
        const xx = L + ((p.t - t0) / this.janela) * pw;
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, T + ph); g.stroke();
        for (const s of this.series) if (p[s.k] !== undefined) { g.fillStyle = s.cor; g.beginPath(); g.arc(xx, Y(p[s.k] * (s.esc || 1)), 4, 0, Math.PI * 2); g.fill(); }
        const linhas = this.series.filter((s) => p[s.k] !== undefined).map((s) => [s, `${s.nome.replace(' →', '')}: ${p[s.k].toFixed(s.k === 'i' ? 2 : 1).replace('.', ',')} ${s.un}`]);
        const ds = (p.t - this.limites().tFim);
        g.font = `600 13px ${fonte}`;
        const bw = Math.max(...linhas.map(([, t]) => g.measureText(t).width), 90) + 34, bh = 26 + linhas.length * 19;
        const bx = xx + 14 + bw > L + pw ? xx - 14 - bw : xx + 14, by = T + 8;
        g.fillStyle = 'rgba(10,18,28,.92)'; g.strokeStyle = 'rgba(255,255,255,.2)';
        g.beginPath(); g.roundRect(bx, by, bw, bh, 8); g.fill(); g.stroke();
        g.textAlign = 'left'; g.fillStyle = 'rgba(220,230,242,.7)'; g.fillText(ds > -0.5 ? 'agora' : `${ds.toFixed(1).replace('.', ',')} s`, bx + 12, by + 18);
        linhas.forEach(([s, t], k) => { g.fillStyle = s.cor; g.fillRect(bx + 12, by + 30 + k * 19, 10, 3); g.fillStyle = '#EEF3F8'; g.fillText(t, bx + 28, by + 36 + k * 19); });
      }
    }
    g.restore();
    g.textAlign = 'right'; g.font = `700 13px ${fonte}`;
    if (this.pausado) { g.fillStyle = 'rgba(238,122,16,.95)'; g.fillText('PAUSADO', L + pw, T - 8); }
    else if (this.atras > 0) { g.fillStyle = 'rgba(111,168,232,.95)'; g.fillText('HISTÓRICO — duplo clique volta ao vivo', L + pw, T - 8); }
  }
}
