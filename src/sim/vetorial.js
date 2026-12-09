// Controle vetorial DIDÁTICO (orientação indireta pelo fluxo rotórico).
// Simplificação: a velocidade "sensorless" é considerada estimada sem erro (usa a velocidade do modelo).
import { derivados } from './motor.js';

export class ControleVetorial {
  constructor(m) {
    this.m = m;
    this.d = derivados(m);
    this.sLs = this.d.Ls - (m.Lm * m.Lm) / this.d.Lr;           // indutância de dispersão total
    this.psiNom = 0.90 * (this.d.vFaseNomPico / this.d.wNomE);  // Wb
    this.idRef = this.psiNom / m.Lm;
    this.iMax = 1.5 * m.iNom * Math.SQRT2;                      // limite de corrente (pico)
    this.iqMax = Math.sqrt(this.iMax ** 2 - this.idRef ** 2);
    this.reset();
  }
  // fluxo: fração do nominal; corrente: fração do limite padrão
  ajustar(fluxo, corrente) {
    this.idRef = (this.psiNom / this.m.Lm) * fluxo;
    const iMax = this.iMax * Math.max(0.3, Math.min(1.3, corrente));
    this.iqMax = Math.sqrt(Math.max(0, iMax ** 2 - this.idRef ** 2));
  }
  reset() { this.psi = 0; this.intW = 0; this.intD = 0; this.intQ = 0; this.limitando = false; this.fw = 1; }
  get magnetizado() { return this.psi > 0.85 * this.psiNom; }

  // x: estado do motor; wRef: velocidade mecânica de referência [rad/s]
  passo(x, wRef, h) {
    const { m, d } = this;
    const id = (d.Lr * x[0] - m.Lm * x[2]) / d.D;
    const iq = (d.Lr * x[1] - m.Lm * x[3]) / d.D;
    const wm = x[4];
    this.psi += h * (m.Rr / d.Lr) * (m.Lm * id - this.psi);    // modelo de corrente do fluxo

    // malha de velocidade (PI) -> referência de iq, com limite e anti-windup
    const erro = (this.magnetizado ? wRef : 0) - wm;
    let iqRef = 1.6 * erro + this.intW;
    this.limitando = Math.abs(iqRef) >= this.iqMax;
    if (!this.limitando) this.intW += h * 32 * erro;
    iqRef = this.magnetizado ? Math.max(-this.iqMax, Math.min(this.iqMax, iqRef)) : 0;

    // escorregamento e frequência do referencial
    const ws = (m.Lm * m.Rr / d.Lr) * iq / Math.max(this.psi, 0.3 * this.psiNom);
    const wE = d.p * wm + ws;

    // malhas de corrente (PI) com desacoplamento
    const kp = this.sLs * 600, ki = (m.Rs + m.Rr) * 600;
    const eD = this.idRef * this.fw - id, eQ = iqRef - iq;
    let vd = kp * eD + this.intD - wE * this.sLs * iq;
    let vq = kp * eQ + this.intQ + wE * (this.sLs * id + (m.Lm / d.Lr) * this.psi);
    const v = Math.hypot(vd, vq), vMax = d.vFaseNomPico * 1.02;
    // enfraquecimento de campo: reduz o fluxo quando a tensão chega ao limite
    this.fw = Math.max(0.55, Math.min(1, this.fw + h * 15 * (0.96 - v / vMax)));
    if (v > vMax) { vd *= vMax / v; vq *= vMax / v; }
    else { this.intD += h * ki * eD; this.intQ += h * ki * eQ; }
    return { vd, vq, wE };
  }
}
