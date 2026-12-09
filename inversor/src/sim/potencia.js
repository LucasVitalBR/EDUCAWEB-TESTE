// Ligação de potência: rede → Q1 → inversor (R,S,T,PE) e inversor (U,V,W,PE) → motor (U1,V1,W1,PE).
export const REDE = ['L1', 'L2', 'L3', 'PE'], ENTRADA = ['R', 'S', 'T', 'PEe'], SAIDA = ['U', 'V', 'W', 'PEs'], MOTOR = ['U1', 'V1', 'W1', 'PEm'];
export const GABARITO_POTENCIA = [['L1', 'R'], ['L2', 'S'], ['L3', 'T'], ['PE', 'PEe'], ['U', 'U1'], ['V', 'V1'], ['W', 'W1'], ['PEs', 'PEm']];

export class Potencia {
  constructor() { this.fios = GABARITO_POTENCIA.map((f) => [...f]); this.q1 = true; }   // a bancada começa montada
  ligar(a, b) {
    if (this.q1 || a === b || this.fios.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return false;
    this.fios.push([a, b]); return true;
  }
  remover(i) { if (!this.q1) this.fios.splice(i, 1); }
  limpar() { this.q1 = false; this.fios = []; }
  gabarito() { this.q1 = false; this.fios = GABARITO_POTENCIA.map((f) => [...f]); }

  avaliar() {
    const pai = new Map();
    const raiz = (k) => { while (pai.has(k)) k = pai.get(k); return k; };
    // os dois bornes PE do inversor são o mesmo ponto (carcaça)
    for (const [a, b] of [...this.fios, ['PEe', 'PEs']]) { const x = raiz(a), y = raiz(b); if (x !== y) pai.set(x, y); }
    const c = (a, b) => raiz(a) === raiz(b);
    const algum = (xs, ys) => xs.some((x) => ys.some((y) => x !== y && c(x, y)));
    const fases = ['L1', 'L2', 'L3'];
    const curto = algum(REDE, REDE);
    const dano = algum(fases, ['U', 'V', 'W']);
    const curtoSaida = algum(['U', 'V', 'W'], ['U', 'V', 'W']) || algum(['U', 'V', 'W'], ['PEs']);
    const um = (t, lista) => { const l = lista.filter((x) => c(t, x)); return l.length === 1 ? lista.indexOf(l[0]) : -1; };
    const ent = ['R', 'S', 'T'].map((t) => um(t, fases)), sai = ['U1', 'V1', 'W1'].map((t) => um(t, ['U', 'V', 'W']));
    const completo = (v) => v.every((k) => k >= 0) && new Set(v).size === 3;
    // trocar duas fases na saída inverte o giro; na entrada não muda nada (há retificação)
    const rotacoes = ['012', '120', '201'];
    const sequencia = completo(sai) && !rotacoes.includes(sai.join('')) ? -1 : 1;
    const erro = curto ? 'Curto-circuito na rede: o disjuntor desarma.'
      : dano ? 'Rede ligada em U, V ou W: isso danificaria o inversor.'
      : curtoSaida ? 'Curto-circuito na saída do inversor (U, V, W).' : null;
    const alimentado = completo(ent), motorOk = completo(sai), terra = c('PE', 'PEe') && c('PEm', 'PEs');
    const energizado = this.q1 && !erro && alimentado;
    return { erro, alimentado, motorOk, terra, sequencia, energizado, pronto: energizado && motorOk };
  }
  // fecha ou abre o disjuntor; com erro de ligação ele não permanece fechado
  alternarQ1() {
    if (this.q1) { this.q1 = false; return null; }
    this.q1 = true;
    const { erro } = this.avaliar();
    if (erro) this.q1 = false;
    return erro;
  }
  verificar() {
    const e = this.avaliar(), m = [];
    if (e.erro) m.push(e.erro);
    if (!e.alimentado) m.push('Alimentação: leve L1, L2 e L3 aos bornes R, S e T.');
    if (!e.motorOk) m.push('Motor: leve U, V e W a U1, V1 e W1.');
    if (!e.terra) m.push('Aterramento: ligue o PE da rede ao inversor e o PE do inversor ao motor.');
    if (e.motorOk && e.sequencia < 0) m.push('Duas fases do motor estão trocadas: o giro sai invertido.');
    return m;
  }
}
