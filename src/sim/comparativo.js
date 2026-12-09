// Ensaio comparativo: mesmo motor, mesma rampa e mesma carga nos dois modos.
import { Simulador } from './inversor.js';

export const T_CARGA = 8, T_FIM = 14;     // s

export function ensaio(modo, { ref, carga, boost }) {
  const s = new Simulador();
  s.setModo(modo); s.refHz = ref; s.boostPct = boost; s.carga = Math.min(0.25, carga);
  s.ligar();
  const pts = [];
  const dt = 0.005;
  for (let k = 1; k <= T_FIM / dt; k++) {
    if (k * dt >= T_CARGA) s.carga = carga;
    s.step(dt);
    if (k % 10 === 0) {
      const l = s.leitura();
      pts.push({ t: k * dt, rpm: l.rpm, ref: l.rpmRef, i: l.corrente });
    }
  }
  // médias do último segundo
  const fim = pts.filter((p) => p.t > T_FIM - 1);
  const media = (c) => fim.reduce((a, p) => a + p[c], 0) / fim.length;
  const antes = pts.filter((p) => p.t > T_CARGA - 1 && p.t < T_CARGA);
  const rpmAntes = antes.reduce((a, p) => a + p.rpm, 0) / antes.length;
  const minimo = Math.min(...pts.filter((p) => p.t >= T_CARGA).map((p) => p.rpm));
  return { pts, rpm: media('rpm'), i: media('i'), queda: rpmAntes - minimo, falha: s.alarme };
}

export const comparar = (cfg) => ({ escalar: ensaio('escalar', cfg), vetorial: ensaio('vetorial', cfg) });
