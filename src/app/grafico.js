// Gráfico de tendência (canvas 2D), no estilo dos gráficos da bancada de nível:
// fundo escuro, grade discreta, referência tracejada e janela de tempo escolhida (30 s, 1 min ou 5 min).
export class Grafico {
  constructor(canvas) {
    this.c = canvas;
    this.h = [];            // {t, r, f, i, c}
    this.janela = 60;
    this.guarda = 300;      // segundos mantidos no histórico (maior janela)
    this.pausado = false;
    this.series = [
      { k: 'r', cor: '#FFFFFF', nome: 'Referência (Hz)', traco: [6, 5] },
      { k: 'f', cor: '#2E8B7A', nome: 'Frequência (Hz)', grossa: true },
      { k: 'i', cor: '#6FA8E8', nome: 'Corrente (A) →', max: 20 },
      { k: 'c', cor: '#EE7A10', nome: 'Carga (%)' },
    ];
  }
  add(p) {
    if (this.pausado) return;
    this.h.push(p);
    while (this.h.length && p.t - this.h[0].t > this.guarda + 1) this.h.shift();
  }
  limpa() { this.h = []; }
  desenha() {
    const c = this.c, dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const L = 40, R = 46, T = 34, B = 30;
    const pw = w - L - R, ph = h - T - B;
    const ymax = 100;
    const fonte = '"IBM Plex Sans", "Segoe UI", Arial';
    // legenda em linha, no topo (como os checkboxes da bancada)
    g.font = `600 12px ${fonte}`; g.textAlign = 'left';
    let x = L;
    for (const s of this.series) {
      g.strokeStyle = s.cor; g.lineWidth = 2.5; g.setLineDash(s.traco || []);
      g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 18, 14); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#DCE6F2'; g.fillText(s.nome, x + 24, 18);
      x += 34 + g.measureText(s.nome).width;
    }
    // grade
    g.font = `11px ${fonte}`; g.lineWidth = 1;
    for (let v = 0; v <= ymax; v += 20) {
      const y = T + ph - (v / ymax) * ph;
      g.strokeStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke();
      g.fillStyle = 'rgba(220,230,242,.75)'; g.textAlign = 'right'; g.fillText(v, L - 6, y + 4);
      g.fillStyle = '#6FA8E8'; g.textAlign = 'left'; g.fillText(v / 5, L + pw + 6, y + 4);
    }
    const tFim = this.h.length ? this.h[this.h.length - 1].t : 0;
    const t0 = tFim - this.janela;
    g.fillStyle = 'rgba(220,230,242,.75)'; g.textAlign = 'center';
    for (let k = 0; k <= 6; k++) {
      const xx = L + (k / 6) * pw, s = Math.round((k / 6 - 1) * this.janela);
      g.fillText(k === 6 ? 'agora' : this.janela >= 120 ? `${(s / 60).toFixed(1).replace('.', ',')} min` : `${s} s`, xx, T + ph + 16);
    }
    g.save(); g.beginPath(); g.rect(L, T - 2, pw, ph + 4); g.clip();
    for (const s of this.series) {
      g.beginPath(); g.strokeStyle = s.cor; g.lineWidth = s.grossa ? 2.6 : 2; g.setLineDash(s.traco || []);
      let ini = false;
      for (const p of this.h) {
        if (p.t < t0 || p[s.k] === undefined) continue;
        const xx = L + ((p.t - t0) / this.janela) * pw;
        const y = T + ph - Math.min(1.05, Math.max(0, p[s.k] / (s.max || ymax))) * ph;
        if (!ini) { g.moveTo(xx, y); ini = true; } else g.lineTo(xx, y);
      }
      g.stroke(); g.setLineDash([]);
    }
    g.restore();
    if (this.pausado) { g.fillStyle = 'rgba(238,122,16,.9)'; g.textAlign = 'right'; g.font = `700 12px ${fonte}`; g.fillText('PAUSADO', L + pw, 18); }
  }
}
