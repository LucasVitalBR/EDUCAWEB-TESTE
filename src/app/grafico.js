// Gráfico de tendência (canvas 2D) com janela rolante de 60 s.
export class Grafico {
  constructor(canvas) {
    this.c = canvas;
    this.h = [];            // {t, f, i, c}
    this.janela = 60;
    this.series = [
      { k: 'f', cor: '#2fb8ff', nome: 'Frequência (Hz)' },
      { k: 'i', cor: '#ffd21a', nome: 'Corrente (A) →', max: 20 },
      { k: 'c', cor: '#6bff3a', nome: 'Carga (%)' },
    ];
  }
  add(p) {
    this.h.push(p);
    while (this.h.length && p.t - this.h[0].t > this.janela + 1) this.h.shift();
  }
  limpa() { this.h = []; }
  desenha() {
    const c = this.c, dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const L = 36, R = 150, T = 8, B = 28;
    const pw = w - L - R, ph = h - T - B;
    const ymax = 100;
    g.font = '11px Segoe UI, Arial'; g.fillStyle = '#cfe0ff'; g.strokeStyle = '#27508a'; g.lineWidth = 1;
    for (let v = 0; v <= ymax; v += 20) {
      const y = T + ph - (v / ymax) * ph;
      g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.globalAlpha = .45; g.stroke(); g.globalAlpha = 1;
      g.textAlign = 'right'; g.fillText(v, L - 5, y + 4);
      g.textAlign = 'left'; g.fillStyle = '#ffd21a'; g.fillText(v / 5, L + pw + 3, y + 4); g.fillStyle = '#cfe0ff';
    }
    const tFim = this.h.length ? this.h[this.h.length - 1].t : 0;
    const t0 = Math.max(0, tFim - this.janela);
    g.textAlign = 'center';
    for (let k = 0; k <= 6; k++) {
      const x = L + (k / 6) * pw;
      g.fillText((t0 + (k / 6) * this.janela).toFixed(0), x, T + ph + 14);
    }
    g.fillText('Tempo (s)', L + pw / 2, h - 2);
    for (const s of this.series) {
      g.beginPath(); g.strokeStyle = s.cor; g.lineWidth = 2;
      let ini = false;
      for (const p of this.h) {
        if (p.t < t0) continue;
        const x = L + ((p.t - t0) / this.janela) * pw;
        const y = T + ph - Math.min(1.05, Math.max(0, p[s.k] / (s.max || ymax))) * ph;
        if (!ini) { g.moveTo(x, y); ini = true; } else g.lineTo(x, y);
      }
      g.stroke();
    }
    let y = T + 20;
    g.textAlign = 'left';
    for (const s of this.series) {
      g.fillStyle = s.cor; g.fillRect(L + pw + 16, y - 8, 16, 4);
      g.fillStyle = '#e8f0ff'; g.fillText(s.nome, L + pw + 38, y - 3);
      y += 22;
    }
  }
}
