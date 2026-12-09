import { comparar, T_CARGA, T_FIM } from '../sim/comparativo.js';

const $ = (id) => document.getElementById(id);
const CORES = { escalar: '#ffb020', vetorial: '#2fb8ff' };
const fmt = (v, d = 0) => v.toFixed(d).replace('.', ',');

function desenha(canvas, series) {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = 46, T = 8, B = 30, pw = w - L - 12, ph = h - T - B;
  const bruto = Math.max(1, ...series.flatMap((s) => s.v.map((p) => p[1]))) * 1.1;
  const base = 10 ** Math.floor(Math.log10(bruto / 5));
  const passo = [1, 2, 5, 10].map((m) => m * base).find((p) => p * 5 >= bruto);
  const ymax = passo * 5;
  const X = (t) => L + (t / T_FIM) * pw, Y = (v) => T + ph - (Math.max(0, v) / ymax) * ph;
  g.font = '11px Segoe UI, Arial'; g.fillStyle = '#cfe0ff'; g.strokeStyle = '#27508a';
  for (let k = 0; k <= 5; k++) { const v = k * passo; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + pw, Y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(+v.toFixed(1), L - 6, Y(v) + 4); }
  g.textAlign = 'center';
  for (let t = 0; t <= T_FIM; t += 2) g.fillText(t, X(t), T + ph + 15);
  g.fillText('Tempo (s)', L + pw / 2, h - 2);
  g.strokeStyle = '#8fa9d1'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(T_CARGA), T); g.lineTo(X(T_CARGA), T + ph); g.stroke();
  for (const s of series) {
    g.setLineDash(s.traco ? [7, 5] : []); g.strokeStyle = s.cor; g.lineWidth = 2; g.beginPath();
    s.v.forEach(([t, v], k) => (k ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v))));
    g.stroke();
  }
  g.setLineDash([]);
}

function rodar() {
  const lim = (id, min, max) => { const e = $(id); const v = Math.max(min, Math.min(max, Number(e.value) || 0)); e.value = v; return v; };
  const cfg = { ref: lim('cRef', 1, 60), carga: lim('cCarga', 0, 110) / 100, boost: lim('cBoost', 0, 15) };
  const r = comparar(cfg);
  const nRef = cfg.ref * 30;   // 4 polos
  const serie = (modo, c) => ({ cor: CORES[modo], v: r[modo].pts.map((p) => [p.t, Math.abs(p[c])]) });
  desenha($('cRpm'), [{ cor: '#ffffff', traco: true, v: r.escalar.pts.map((p) => [p.t, p.ref]) }, serie('escalar', 'rpm'), serie('vetorial', 'rpm')]);
  desenha($('cI'), [serie('escalar', 'i'), serie('vetorial', 'i')]);
  const frase = (nome, m) => `<b style="color:${CORES[nome.toLowerCase()]}">${nome}</b>: ${m.falha ? 'FALHA – ' + m.falha : `${fmt(m.rpm)} rpm (erro de ${fmt(nRef - m.rpm)} rpm), queda de até ${fmt(m.queda)} rpm na entrada da carga, ${fmt(m.i, 1)} A`}`;
  $('cResumo').innerHTML = `Referência de ${fmt(nRef)} rpm. ${frase('Escalar', r.escalar)}. ${frase('Vetorial', r.vetorial)}.`;

  const linhas = [3, 6, 30, 60].map((ref) => {
    const x = comparar({ ...cfg, ref });
    const cel = (m) => (m.falha ? `<td colspan="3">${m.falha}</td>` : `<td>${fmt(m.rpm)}</td><td>${fmt((100 * (ref * 30 - m.rpm)) / (ref * 30), 1)} %</td><td>${fmt(m.i, 1)} A</td>`);
    return `<tr><td>${ref} Hz (${ref * 30} rpm)</td>${cel(x.escalar)}${cel(x.vetorial)}</tr>`;
  });
  $('cTab').innerHTML = '<tr><th>Referência</th><th>Escalar rpm</th><th>erro</th><th>corrente</th><th>Vetorial rpm</th><th>erro</th><th>corrente</th></tr>' + linhas.join('');
}

export function iniciarComparativo() {
  $('bComp').onclick = () => { $('comp').classList.add('on'); setTimeout(rodar, 30); };
  $('cFechar').onclick = () => $('comp').classList.remove('on');
  $('cRodar').onclick = rodar;
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('comp').classList.remove('on'); });
}
