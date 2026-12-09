// Motor de indução trifásico — modelo dq (referencial síncrono com a tensão aplicada).
// Modelo DIDÁTICO: não reproduz o firmware WEG. Grandezas de fase em valor de pico.
// Estados: fluxos de estator/rotor (d,q), velocidade mecânica ωm [rad/s], ângulo.

// Dados de placa do asset 3D: 4 kW, 220/380 V, 15,2/8,8 A, 1760 rpm, rend. 87,5 %, cos φ 0,84.
// Resistências e indutâncias são ESTIMADAS e calibradas para reproduzir a placa.
export const MOTOR_4KW = {
  nome: 'WEG 4 kW / 4 polos / 380 V / 60 Hz',
  pNom: 4000,       // W
  rpmNom: 1760,
  iNom: 8.8,        // A rms em 380 V
  polos: 4,
  vLinha: 380,      // V (rms, linha)
  fNom: 60,         // Hz
  Rs: 1.6,          // Ω  estator (por fase, estrela)
  Rr: 0.63,         // Ω  rotor referido ao estator
  Lls: 0.0055,      // H  dispersão estator
  Llr: 0.0055,      // H  dispersão rotor
  Lm: 0.117,        // H  magnetização
  J: 0.04,          // kg·m² (motor + carga refletida no eixo do motor)
  B: 0.001,         // N·m·s atrito viscoso
};

export function derivados(m) {
  const Ls = m.Lm + m.Lls, Lr = m.Lm + m.Llr;
  const D = Ls * Lr - m.Lm * m.Lm;
  const p = m.polos / 2;
  return { Ls, Lr, D, p, wNomE: 2 * Math.PI * m.fNom, vFaseNomPico: (m.vLinha / Math.sqrt(3)) * Math.SQRT2 };
}

// x = [psds, psqs, psdr, psqr, wm, theta]
export function novoEstado() { return [0, 0, 0, 0, 0, 0]; }

function correntes(m, d, x) {
  const [psds, psqs, psdr, psqr] = x;
  return {
    ids: (d.Lr * psds - m.Lm * psdr) / d.D,
    iqs: (d.Lr * psqs - m.Lm * psqr) / d.D,
    idr: (d.Ls * psdr - m.Lm * psds) / d.D,
    iqr: (d.Ls * psqr - m.Lm * psqs) / d.D,
  };
}

export function torqueEletrico(m, d, x) {
  const i = correntes(m, d, x);
  return 1.5 * d.p * (x[0] * i.iqs - x[1] * i.ids);
}

function derivadas(m, d, x, vds, vqs, wE, tLoad) {
  const i = correntes(m, d, x);
  const wr = d.p * x[4];
  const Te = 1.5 * d.p * (x[0] * i.iqs - x[1] * i.ids);
  return [
    vds - m.Rs * i.ids + wE * x[1],
    vqs - m.Rs * i.iqs - wE * x[0],
    -m.Rr * i.idr + (wE - wr) * x[3],
    -m.Rr * i.iqr - (wE - wr) * x[2],
    (Te - tLoad - m.B * x[4]) / m.J,
    x[4],
  ];
}

// Avança dt [s] com RK4. tLoadFn(wm) devolve o torque resistente [N·m].
export function passoRK4(m, x, vdPico, wE, tLoadFn, dt, vqPico = 0) {
  const d = derivados(m);
  const f = (s) => derivadas(m, d, s, vdPico, vqPico, wE, tLoadFn(s[4]));
  const add = (a, b, h) => a.map((v, k) => v + h * b[k]);
  const k1 = f(x);
  const k2 = f(add(x, k1, dt / 2));
  const k3 = f(add(x, k2, dt / 2));
  const k4 = f(add(x, k3, dt));
  return x.map((v, k) => v + (dt / 6) * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]));
}

// Grandezas de saída (rms) para o monitoramento.
export function medidas(m, x, vdPico, wE, vqPico = 0) {
  const d = derivados(m);
  const i = correntes(m, d, x);
  const iPico = Math.hypot(i.ids, i.iqs);
  const Te = 1.5 * d.p * (x[0] * i.iqs - x[1] * i.ids);
  const wm = x[4];
  return {
    corrente: iPico / Math.SQRT2,                         // A rms
    tensaoLinha: (Math.hypot(vdPico, vqPico) / Math.SQRT2) * Math.sqrt(3),    // V rms
    frequenciaE: wE / (2 * Math.PI),                      // Hz (aplicada)
    rpm: (wm * 60) / (2 * Math.PI),
    torque: Te,                                           // N·m
    potenciaEletrica: 1.5 * (vdPico * i.ids + vqPico * i.iqs),             // W
    potenciaMecanica: Te * wm,                            // W
  };
}
