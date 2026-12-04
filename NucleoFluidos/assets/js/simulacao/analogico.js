/* Simulação analógica (sinais −10…+10 V, controladores e comando proporcional), extensão de FW.eletrica.
 *
 * Modelos:
 *  - GeneratorV: quadrada / senoidal / triangular / constante: v = offset + amplitude·f(t), limitada a ±10 V;
 *  - SetPointGenerator: alimentação ≥ 21,5 V; W1…Wn; rampas (s/V): R1 subindo acima de 0, R2 descendo acima de 0,
 *    R3 descendo abaixo de 0, R4 subindo abaixo de 0; troca a cada "tempo", direto ao chegar ou pelas entradas
 *    I1–I3 (> 14,9 V; número = 1 + I1 + 2·I2 + 4·I3);
 *  - PositionSensor: alimentação ≥ 13 V; vMín + (vMáx − vMín)·x/curso; PressureSensor: alimentação ≥ 13 V; 0…10 V pela faixa;
 *  - ComparatorCard: alimentação ≥ 20 V; liga com U ≥ ajuste + h/2, desliga com U < ajuste − h/2 (aciona contatos pela marca);
 *  - ControllerPID / ControllerS: alimentação ≥ 21,6 V; saída limitada a ±10 V (ou 0…10 V); integrador com antissaturação;
 *  - ValveContSolenoid: alimentação ≥ 20 V; sinal da válvula = tensão em C;
 *  - PropAmplifier1Ch/2Ch: alimentação ≥ 14 V; saída = salto + (10 − salto)/10 · U (U ≥ 0; 2 canais: A para U > 0, B para U < 0).
 * O sinal de cada marca fica em FW.eletrica.sinais (lido pelas válvulas, limitadoras, redutoras e bombas proporcionais).
 * Cada alimentação puxa 100 Ω.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const B = FW.biblioteca;
  const TERRA = '__terra0V';
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const TIPOS = ['geradorFuncoes', 'cartaoValores', 'transdutorPosicao', 'sensorAnalogico', 'comparador', 'controladorPID', 'controladorEstado', 'solenoideProporcional', 'amplificadorProporcional'];
  FW.eletrica.sinais = {};
  FW.eletrica.analogicos = {}; // sensores (parte fluida): marca → 0…10 V
  FW.eletrica.posicoes = {}; // cilindros: marca → {x, curso}

  FW.eletrica.extensoes.push({
    montar(r, doc) {
      const A = (r.an = { itens: [], t: 0 });
      for (const c of doc.componentes) {
        if (!TIPOS.includes(c.tipo)) continue;
        const P = (k) => B.prop(c, k), N = (k) => Number(P(k)) || 0;
        const it = { id: c.id, tipo: c.tipo, des: (c.des || '').trim(), v: 0, ligado: false, pinos: {} };
        for (const p of B.def(c.tipo).portas(c)) it.pinos[p.id] = r.no(c, p.id);
        Object.assign(it, {
          funcao: P('funcao'), f: N('frequencia'), amp: N('amplitude'), off: N('offset'),
          modo: P('modo'), n: Math.max(1, Math.min(8, N('quantidade') || 1)), T: N('tempo') || 1, w: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => N('w' + i)), R: [1, 2, 3, 4].map((i) => N('r' + i)),
          marca: String(P('marca') || it.des).trim(), vMin: N('vMin'), vMax: P('vMax') === undefined ? 10 : N('vMax'), grandeza: P('grandeza'),
          ajuste: N('ajuste'), hist: N('histerese'),
          kp: N('kp'), ki: N('ki'), kd: N('kd'), kx: N('kx'), kv: N('kv'), ka: N('ka'), ganho: P('ganho') === undefined ? 1 : N('ganho'), saida: P('saida'),
          canais: P('canais'), salto: N('salto'),
          // estados
          wAtual: 0, wNo: 0, proxTroca: N('tempo') || 1, ei: 0, eAnt: null, d1: 0, d2: 0, xAnt: null, vdAnt: null,
        });
        A.itens.push(it);
      }
      A.ativo = A.itens.length > 0;
    },
    fontes(r) {
      if (!r.an || !r.an.ativo) return [];
      const f = [[TERRA, 0]];
      for (const it of r.an.itens) {
        const SAIDA = { geradorFuncoes: 'S', cartaoValores: 'W', transdutorPosicao: 'S', sensorAnalogico: 'S', controladorPID: 'Y', controladorEstado: 'Y' };
        if (SAIDA[it.tipo] && it.pinos[SAIDA[it.tipo]]) f.push([it.pinos[SAIDA[it.tipo]], it.v]);
      }
      return f;
    },
    elementos(r) {
      if (!r.an || !r.an.ativo) return [];
      const els = [];
      for (const it of r.an.itens) {
        if (it.pinos.V24 && it.pinos.ZERO) els.push([it.pinos.V24, it.pinos.ZERO, 1 / 100, 0, null]);
        if (it.tipo === 'cartaoValores') for (const k of ['I1', 'I2', 'I3']) els.push([it.pinos[k], TERRA, 1 / 1000, 0, null]);
      }
      return els;
    },
    depois(r, dt) {
      const A = r.an;
      if (!A || !A.ativo || !r.tensao) return false;
      A.t += dt;
      const V = (n) => { const v = n ? r.tensao(n) : null; return v === null ? 0 : v; };
      const alim = (it) => V(it.pinos.V24) - V(it.pinos.ZERO);
      const sinais = {};
      let mudou = false;
      for (const it of A.itens) {
        const antes = it.v, ligAntes = it.ligado;
        switch (it.tipo) {
          case 'geradorFuncoes': {
            const fase = (A.t * it.f) % 1;
            const f = it.funcao === 'quadrada' ? (fase < 0.5 ? 1 : -1) : it.funcao === 'triangular' ? (fase < 0.5 ? 4 * fase - 1 : 3 - 4 * fase)
              : it.funcao === 'constante' ? 1 : Math.sin(2 * Math.PI * fase);
            it.v = lim(it.off + it.amp * f, -10, 10);
            break;
          }
          case 'cartaoValores': {
            if (alim(it) < 21.5) { it.v = 0; it.wAtual = 0; break; }
            if (it.modo === 'externo') it.wNo = (V(it.pinos.I1) > 14.9 ? 1 : 0) + (V(it.pinos.I2) > 14.9 ? 2 : 0) + (V(it.pinos.I3) > 14.9 ? 4 : 0);
            else if (it.modo === 'tempo' && A.t >= it.proxTroca - 1e-9) { it.wNo = (it.wNo + 1) % it.n; it.proxTroca += it.T; }
            const alvo = it.w[Math.min(it.wNo, 7)];
            if (dt > 0 && Math.abs(it.wAtual - alvo) > 1e-9) {
              const sobe = alvo > it.wAtual, pos = it.wAtual > 0 || (it.wAtual === 0 && alvo > 0);
              const rampa = sobe ? (pos ? it.R[0] : it.R[3]) : pos ? it.R[1] : it.R[2]; // s/V
              const passo = rampa <= 1e-6 ? Infinity : dt / rampa;
              it.wAtual = sobe ? Math.min(alvo, it.wAtual + passo) : Math.max(alvo, it.wAtual - passo);
            }
            if (it.modo === 'direto' && Math.abs(it.wAtual - alvo) < 1e-9 && dt > 0) it.wNo = (it.wNo + 1) % it.n;
            it.v = it.wAtual;
            break;
          }
          case 'transdutorPosicao': {
            const ps = FW.eletrica.posicoes[it.marca];
            it.v = alim(it) >= 13 && ps ? it.vMin + (it.vMax - it.vMin) * lim(ps.x / (ps.curso || 1), 0, 1) : 0;
            break;
          }
          case 'sensorAnalogico':
            it.v = alim(it) >= 13 ? Number(FW.eletrica.analogicos[it.des]) || 0 : 0;
            break;
          case 'comparador': {
            const u = alim(it) >= 20 ? V(it.pinos.U) : 0;
            if (!it.ligado && u >= it.ajuste + it.hist / 2) it.ligado = true;
            else if (it.ligado && u < it.ajuste - it.hist / 2) it.ligado = false;
            break;
          }
          case 'controladorPID':
          case 'controladorEstado': {
            if (alim(it) < 21.6) { it.v = 0; it.ei = 0; break; }
            const w = lim(V(it.pinos.W), -10, 10), x = lim(V(it.pinos.X), -10, 10);
            let out;
            if (it.tipo === 'controladorPID') {
              const e = lim(w - x, -10, 10);
              if (dt > 0 && !((it.ki * it.ei >= 10 && e > 0) || (it.ki * it.ei <= -10 && e < 0))) it.ei += e * dt;
              const ed = dt > 0 && it.eAnt !== null ? (e - it.eAnt) / dt : 0;
              if (dt > 0) it.eAnt = e;
              out = it.off + lim(it.kp * e, -10, 10) + lim(it.ki * it.ei, -10, 10) + lim(1e-3 * it.kd * ed, -10, 10);
            } else {
              // regulador de estado: posição, velocidade (derivada de x) e aceleração (derivada da velocidade)
              const vd = dt > 0 && it.xAnt !== null ? (x - it.xAnt) / dt : it.d1;
              const vdd = dt > 0 && it.vdAnt !== null ? (vd - it.vdAnt) / dt : it.d2;
              if (dt > 0) { it.xAnt = x; it.vdAnt = vd; it.d1 = vd; it.d2 = vdd; }
              out = it.off + it.ganho * (lim(it.kx * (w - x), -10, 10) - lim(1e-3 * it.kv * vd, -10, 10) - lim(1e-3 * it.ka * vdd, -10, 10));
            }
            it.v = it.saida === 'positiva' ? lim(out, 0, 10) : lim(out, -10, 10);
            break;
          }
          case 'solenoideProporcional':
            it.ligado = alim(it) >= 20;
            if (it.des) sinais[it.des] = it.ligado ? lim(V(it.pinos.C), -10, 10) : 0;
            break;
          case 'amplificadorProporcional': {
            it.ligado = alim(it) >= 14;
            const u = V(it.pinos.U), salto = 0.1 * it.salto, m = (10 - salto) / 10;
            let s = 0;
            if (it.ligado) {
              if (it.canais === '2') s = u > 1e-5 ? salto + m * lim(u, 0, 10) : u < -1e-5 ? -(salto + m * lim(-u, 0, 10)) : 0;
              else s = u < 1e-5 ? 0 : salto + m * lim(u, 0, 10);
            }
            it.v = s;
            if (it.des) sinais[it.des] = s;
            break;
          }
        }
        if (Math.abs(it.v - antes) > 1e-4 || it.ligado !== ligAntes) mudou = true;
      }
      FW.eletrica.sinais = sinais;
      return mudou;
    },
    saidas(r, s) {
      if (!r.an || !r.an.ativo) return;
      for (const it of r.an.itens) if (it.tipo === 'comparador' && it.ligado && it.des) s[it.des] = true;
    },
    estado(r, est) {
      if (!r.an || !r.an.ativo) return;
      for (const it of r.an.itens) est[it.id] = { v: it.v, ligado: it.ligado };
    },
    parar() { FW.eletrica.sinais = {}; },
  });
})();
