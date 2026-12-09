// Ligações dos bornes de comando (netlist) e como elas comandam o inversor.
// Manual V1.8X: P0220–P0227, P0263–P0266 (entradas NPN, P0271 = 0), P0275 (relé DO1).

export const BORNES_INVERSOR = ['DI1', 'DI2', 'DI3', 'DI4', 'GND', '+24V', '+10V', 'AI1', 'GND2', 'R1-NA', 'R1-C', 'R1-NF', 'AO1', 'DO2', 'A(-)', 'B(+)'];
// numeração impressa no módulo (foto do equipamento)
export const NUMERO = { DI1: 1, AO1: 2, DI2: 3, GND: 4, DI3: 5, AI1: 6, DI4: 7, '+10V': 8, '+24V': 9, DO2: 10, 'R1-NA': 11, 'A(-)': 12, 'R1-C': 13, 'B(+)': 14, 'R1-NF': 15, GND2: 16 };
export const MAX_CONTATOS = 8;

// ligações comuns a todas as atividades: potenciômetro e sinaleiro
const COMUNS = [['+10V', 'R1:3'], ['AI1', 'R1:2'], ['GND2', 'R1:1'], ['+24V', 'R1-C'], ['R1-NA', 'H1:X1'], ['H1:X2', 'GND2']];
const monta = (ids, ref = 1) => [...ids.flatMap(([di, s]) => [[di, `${s}:13`], [`${s}:14`, 'GND']]), ...(ref === 1 ? COMUNS : COMUNS.slice(3))];

// contatos: [id, ação, tipo]; entradas: [DI, contato, rótulo]
export const ATIVIDADES = {
  dois: {
    nome: 'Partida a dois fios', io: { p263: 1, p264: 8, p265: 20 },
    contatos: [['S1', 'retencao', 'NA'], ['S2', 'retencao', 'NA'], ['S3', 'pulso', 'NA']],
    entradas: [['DI1', 'S1', 'Liga/desliga'], ['DI2', 'S2', 'Sentido de giro'], ['DI3', 'S3', 'Reset']],
    passos: ['Programe P0263 = 1, P0264 = 8 e P0265 = 20 (padrão de fábrica).', 'DI1: chave NA liga/desliga. DI2: chave NA de sentido. DI3: botão NA de reset.', 'REMOTO, Verificar, feche −S1 e ajuste −R1.'],
  },
  tres: {
    nome: 'Partida a três fios', io: { p263: 6, p264: 7, p265: 20 },
    contatos: [['S1', 'pulso', 'NF'], ['S2', 'pulso', 'NA'], ['S3', 'pulso', 'NA']],
    entradas: [['DI1', 'S2', 'Liga'], ['DI2', 'S1', 'Desliga'], ['DI3', 'S3', 'Reset']],
    passos: ['Programe P0263 = 6 (Start) e P0264 = 7 (Stop).', 'DI1: botão NA liga. DI2: botão NF desliga. DI3: botão NA de reset.', 'REMOTO, Verificar, pulse −S2 para ligar e −S1 para desligar.'],
  },
  reversao: {
    nome: 'Avanço / Retorno', io: { p263: 4, p264: 5, p265: 20 },
    contatos: [['S1', 'retencao', 'NA'], ['S2', 'retencao', 'NA'], ['S3', 'pulso', 'NA']],
    entradas: [['DI1', 'S1', 'Avanço'], ['DI2', 'S2', 'Retorno'], ['DI3', 'S3', 'Reset']],
    passos: ['Programe P0263 = 4 (Avanço) e P0264 = 5 (Retorno).', 'DI1: chave NA avanço. DI2: chave NA retorno. DI3: botão NA de reset.', 'REMOTO, Verificar, feche −S1 (horário) ou −S2 (anti-horário).'],
  },
  multi: {
    nome: 'Multispeed (8 velocidades)', ref: 8, io: { p263: 1, p264: 13, p265: 13, p266: 13 },
    contatos: [['S1', 'retencao', 'NA'], ['S2', 'retencao', 'NA'], ['S3', 'retencao', 'NA'], ['S4', 'retencao', 'NA']],
    entradas: [['DI1', 'S1', 'Liga/desliga'], ['DI2', 'S2', 'Velocidade · peso 4'], ['DI3', 'S3', 'Velocidade · peso 2'], ['DI4', 'S4', 'Velocidade · peso 1']],
    passos: ['Programe P0222 = 8 e P0264, P0265, P0266 = 13 (Multispeed).', 'DI1: chave liga/desliga. DI2, DI3 e DI4: chaves NA de seleção. O potenciômetro não é usado.', 'REMOTO, Verificar, feche −S1 e combine −S2, −S3, −S4: soma dos pesos 0 a 7 = P0124 a P0131.'],
  },
  ep: {
    nome: 'Acelera / Desacelera (E.P.)', ref: 7, io: { p263: 1, p264: 8, p265: 11, p266: 12 },
    contatos: [['S1', 'retencao', 'NA'], ['S2', 'retencao', 'NA'], ['S3', 'pulso', 'NA'], ['S4', 'pulso', 'NA']],
    entradas: [['DI1', 'S1', 'Liga/desliga'], ['DI2', 'S2', 'Sentido de giro'], ['DI3', 'S3', 'Acelera'], ['DI4', 'S4', 'Desacelera']],
    passos: ['Programe P0222 = 7, P0265 = 11 (Acelera) e P0266 = 12 (Desacelera).', 'DI1: chave liga/desliga. DI2: chave de sentido. DI3 e DI4: botões NA.', 'REMOTO, Verificar, feche −S1 e segure −S3 ou −S4. Zerar: motor parado, Shift+clique trava um botão e pressione o outro.'],
  },
  livre: { nome: 'Montagem livre', io: {}, contatos: [], entradas: [], passos: ['Adicione os contatos, ligue e programe as entradas como quiser.'] },
};
export const gabarito = (a) => monta(ATIVIDADES[a].entradas.map(([di, s]) => [di, s]), ATIVIDADES[a].ref);
export const GABARITO = gabarito('dois');

const nome = (b) => (b === 'GND2' ? 'GND' : b);   // os dois GND são o mesmo ponto

export class Ligacoes {
  constructor() { this.fios = []; this.pot = 0.6; this.montar('dois'); }

  // coloca na bancada os contatos de uma atividade (sem fios)
  montar(atividade) {
    this.fios = []; this.ids = []; this.chaves = {}; this.tipo = {}; this.acao = {};
    for (const [id, acao, tipo] of ATIVIDADES[atividade].contatos) this._novo(id, acao, tipo);
  }
  _novo(id, acao, tipo) { this.ids.push(id); this.chaves[id] = false; this.tipo[id] = tipo; this.acao[id] = acao; }
  adicionarContato(acao, tipo = 'NA') {
    if (this.ids.length >= MAX_CONTATOS) return null;
    let n = 1; while (this.ids.includes('S' + n)) n++;
    this._novo('S' + n, acao, tipo); this.ids.sort((a, b) => a.slice(1) - b.slice(1));
    return 'S' + n;
  }
  removerContato(id) {
    this.ids = this.ids.filter((x) => x !== id);
    this.fios = this.fios.filter((f) => !f.some((p) => p.startsWith(id + ':')));
    delete this.chaves[id]; delete this.tipo[id]; delete this.acao[id];
  }

  // chaves[s] = acionada; o contato NF abre quando acionado
  fechado(s) { return this.tipo[s] === 'NF' ? !this.chaves[s] : this.chaves[s]; }

  tem(a, b) { return this.fios.some(([x, y]) => (x === a && y === b) || (x === b && y === a)); }
  ligar(a, b) { if (a === b || this.tem(a, b)) return false; this.fios.push([a, b]); return true; }
  remover(i) { this.fios.splice(i, 1); }
  limpar() { this.fios = []; }

  // devolve uma função "estão no mesmo ponto elétrico?"; releFechado = contato C–NA fechado
  _redes(releFechado) {
    const pai = new Map();
    const raiz = (k) => { while (pai.has(k)) k = pai.get(k); return k; };
    const unir = (a, b) => { const x = raiz(nome(a)), y = raiz(nome(b)); if (x !== y) pai.set(x, y); };
    this.fios.forEach(([a, b]) => unir(a, b));
    for (const s of this.ids) if (this.fechado(s)) unir(`${s}:13`, `${s}:14`);
    unir('R1-C', releFechado ? 'R1-NA' : 'R1-NF');
    return (a, b) => raiz(nome(a)) === raiz(nome(b));
  }

  avaliar(releFechado = false) {
    const c = this._redes(releFechado);
    const curto = c('+24V', 'GND') || c('+10V', 'GND') || c('+24V', '+10V');
    const di = [1, 2, 3, 4].map((i) => !curto && c(`DI${i}`, 'GND'));
    let volts = 0;
    if (!curto && c('AI1', 'R1:2')) {
      if (c('R1:3', '+10V') && c('R1:1', 'GND')) volts = 10 * this.pot;
      else if (c('R1:1', '+10V') && c('R1:3', 'GND')) volts = 10 * (1 - this.pot);
    }
    const lampada = !curto && ((c('H1:X1', '+24V') && c('H1:X2', 'GND')) || (c('H1:X2', '+24V') && c('H1:X1', 'GND')));
    return { curto, di, volts, lampada };
  }
}

// parâmetros de fábrica
export const IO_FABRICA = { p220: 2, p221: 0, p222: 1, p224: 0, p226: 4, p227: 1, p263: 1, p264: 8, p265: 20, p266: 10, p275: 13, p120: 1,
  // P0124 a P0131: referências do Multispeed (Hz)
  p124: 3, p125: 10, p126: 20, p127: 30, p128: 40, p129: 50, p130: 60, p131: 66 };

export const emRemoto = (io, teclaRem) => io.p220 === 1 || ((io.p220 === 2 || io.p220 === 3) && teclaRem);

// Aplica o estado dos bornes ao simulador. Chamar a cada passo. mem guarda o que precisa lembrar entre passos.
export function comandar(sim, lig, remoto, mem, dt = 0.005) {
  const io = sim.io;
  const rele = io.p275 === 13 ? sim.estado !== 'falha' : io.p275 === 11 ? sim.estado === 'operando' || sim.estado === 'parando' : false;
  const e = lig.avaliar(rele);
  const funcoes = [io.p263, io.p264, io.p265, io.p266];
  const ativa = (f) => funcoes.some((v, i) => v === f && e.di[i]);
  const fonteRef = remoto ? io.p222 : io.p221;
  const porDI = (remoto ? io.p227 : io.p224) === 1;
  const fonteGiro = remoto ? io.p226 : null;   // em LOCAL o giro segue a tecla do teclado

  // Multispeed: DI1/DI2 peso 4, DI3 peso 2, DI4 peso 1 (manual, Tabela 7.3)
  const velocidade = funcoes.reduce((n, f, i) => n + (f === 13 && e.di[i] ? [4, 4, 2, 1][i] : 0), 0);
  if (fonteRef === 1 || fonteRef === 8) {
    if (mem.refHMI === undefined) mem.refHMI = sim.refHz;
    const hz = fonteRef === 8 ? io['p' + (124 + velocidade)] : (e.volts / 10) * sim.fMax;
    sim.refHz = Math.round(Math.max(sim.fMin, Math.min(sim.fMax, hz)) * 10) / 10;
  } else if (fonteRef !== 7 && mem.refHMI !== undefined) { sim.refHz = mem.refHMI; mem.refHMI = undefined; }

  const reset = ativa(20);
  if (reset && !mem.reset) sim.reset();
  mem.reset = reset;

  // três formas de comando por entrada digital (manual 12.1): Start/Stop, Avanço/Retorno ou Gira/Para
  const usa = (f) => funcoes.includes(f);
  let gira, sentido = fonteGiro === 4 ? (ativa(8) ? -1 : 1) : fonteGiro === 1 ? -1 : fonteGiro === 0 ? 1 : sim.sentido;
  if (porDI && usa(6)) {
    if (!ativa(7) || sim.estado === 'falha') mem.selo = false; else if (ativa(6)) mem.selo = true;
    gira = !!mem.selo;
  } else if (porDI && (usa(4) || usa(5))) {
    const av = ativa(4), ret = ativa(5);
    gira = av !== ret;
    sentido = gira ? (ret ? -1 : 1) : sim.sentido;
  } else gira = ativa(1);
  if (!porDI || !usa(6)) mem.selo = false;

  // Potenciômetro eletrônico: só varia com o inversor habilitado; parado, as duas entradas zeram
  if (fonteRef === 7) {
    if (mem.refHMI === undefined) mem.refHMI = sim.refHz;
    if (mem.ep === undefined) mem.ep = sim.fMin;
    const sobe = ativa(11), desce = ativa(12);
    if (!(porDI ? gira : sim.estado === 'operando')) {
      if ((sobe && desce) || io.p120 === 0) mem.ep = sim.fMin;
      else if (io.p120 === 2) mem.ep = mem.refHMI;
    } else if (sobe !== desce) mem.ep += (sobe ? sim.fMax / sim.tAcel : -sim.fMax / sim.tDesac) * dt;
    mem.ep = Math.max(sim.fMin, Math.min(sim.fMax, mem.ep));
    sim.refHz = mem.ep;
  }
  const inverter = sentido !== sim.sentido;
  if (inverter && sim.estado === 'pronto' && Math.abs(sim.x[4]) < 3) sim.sentido = sentido;

  if (porDI) {
    if (!gira || sentido !== sim.sentido) sim.parar();   // inversão: desacelera, troca o sentido, acelera
    else sim.ligar();
  } else if (mem.porDI) sim.parar();
  mem.porDI = porDI;

  return { ...e, velocidade, rele, fonteRef, porDI, fonteGiro };
}

// conferência da atividade: devolve lista de pendências (vazia = correta)
export function verificar(lig, io, remoto, atividade = 'dois') {
  const a = ATIVIDADES[atividade], m = [];
  const direto = (x, y) => lig.fios.some(([p, q]) => (nome(p) === nome(x) && nome(q) === nome(y)) || (nome(p) === nome(y) && nome(q) === nome(x)));
  const entre = (s, x, y) => (direto(x, `${s}:13`) && direto(`${s}:14`, y)) || (direto(x, `${s}:14`) && direto(`${s}:13`, y));
  if (lig.avaliar().curto) m.push('Há curto-circuito na fonte.');
  if (atividade === 'livre') return m;
  for (const [di, ref, rotulo] of a.entradas) {
    const [, acao, tipo] = a.contatos.find(([id]) => id === ref);
    if (!lig.ids.some((s) => lig.acao[s] === acao && lig.tipo[s] === tipo && entre(s, di, 'GND'))) {
      m.push(`${rotulo}: ligue ${acao === 'pulso' ? 'um botão pulsador' : 'uma chave com retenção'} ${tipo} entre ${di} e GND.`);
    }
  }
  const ref = a.ref ?? 1;
  if (ref === 1 && (!direto('R1:2', 'AI1') || !direto('R1:3', '+10V') || !direto('R1:1', 'GND'))) m.push('Potenciômetro: 1 no GND, 2 (cursor) na AI1 e 3 no +10V.');
  if (!(direto('+24V', 'R1-C') && ((direto('R1-NA', 'H1:X1') && direto('H1:X2', 'GND')) || (direto('R1-NA', 'H1:X2') && direto('H1:X1', 'GND'))))) m.push('Sinaleiro: +24V → R1-C; R1-NA → H1 → GND.');
  if (!remoto) m.push('Coloque o inversor em REMOTO (tecla LOC/REM).');
  if (io.p222 !== ref) m.push(`P0222 deve ser ${ref} (referência remota ${{ 1: 'pela AI1', 7: 'por E.P.', 8: 'por Multispeed' }[ref]}).`);
  if (io.p227 !== 1) m.push('P0227 deve ser 1 (gira/para remoto por DIx).');
  if (io.p226 !== 4) m.push('P0226 deve ser 4 (sentido remoto por DIx).');
  for (const [p, v] of Object.entries(a.io)) if (io[p] !== v) m.push(`P0${p.slice(1)} deve ser ${v} (está ${io[p]}).`);
  return m;
}
