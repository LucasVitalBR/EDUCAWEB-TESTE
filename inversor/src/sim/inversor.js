// Inversor didático (modo escalar V/f) + carga do triturador acoplada ao motor.
// Rampas (P0100/P0101): tempo de zero até a velocidade máxima P0134. Falhas F0070/F0072 com tempos acelerados (didático).
import { MOTOR_4KW, derivados, novoEstado, passoRK4, medidas } from './motor.js';
import { ControleVetorial } from './vetorial.js';
import { IO_FABRICA } from './ligacoes.js';

export class Simulador {
  constructor(motor = MOTOR_4KW, opcoes = {}) {
    this.m = motor;
    this.d = derivados(motor);
    this.x = novoEstado();
    this.t = 0;
    this.io = { ...IO_FABRICA };   // parâmetros de comando e E/S
    this.modo = 'escalar';    // escalar | vetorial
    this.vetor = new ControleVetorial(motor);
    this.vd = 0; this.vq = 0; this.wE = 0;
    this.tTravado = 0;
    this.ixt = 0;              // imagem térmica do motor, 0..1 (P0037)
    this.fMin = 3;             // P0133
    this.fMax = 66;            // P0134
    // parâmetros do inversor
    this.refHz = 60;          // referência de frequência
    this.tAcel = 5;           // s (0 → fNom)
    this.tDesac = 5;          // s
    this.boostPct = 3;        // % da tensão nominal em 0 Hz (boost manual)
    this.sentido = 1;         // +1 horário, -1 anti-horário
    this.sentidoNovo = null;  // inversão pendente
    this.jogHz = 5;           // P0122
    // curva V/f em 5 pontos (manual cap. 9), padrão 60 Hz; P0136 = boostPct
    this.curva = { p142: 100, p143: 66.7, p144: 33.3, p145: 60, p146: 40, p147: 20 };
    this.p137 = 0;             // boost de torque automático (I x R), %
    this.p138 = 0;             // compensação de escorregamento, %
    this.iAtiva = 0;           // corrente ativa filtrada, A rms
    // dados do motor para o VVW (P0399..P0409). Aqui: placa correta; fabricaVVW() carrega o padrão de fábrica
    this.placa = { p178: 100, p399: 87.5, p400: motor.vLinha, p401: motor.iNom, p402: motor.rpmNom, p403: motor.fNom, p404: 11, p407: 0.84, p409: motor.Rs };
    this.autoajuste = null;    // segundos decorridos durante o P0408
    this.cargaEst = 0;         // fração de torque estimada
    this.p135 = 1.5 * motor.iNom;   // corrente máxima de saída (limitação)
    this.p150 = 0;             // 0 = Hold Ud e desacelera LC; 2 = Hold Ud e Hold LC
    this.p151 = 800;           // nível de regulação do barramento CC (380-480 V)
    this.ud = motor.vLinha * 1.35;
    this.limCorrente = false;
    Object.assign(this, Simulador.FUNCOES);
    this.semMotor = false; this.falhaAtual = 0; this.ultimaFalha = 0;
    this.tFren = 0; this.faseFren = null; this.tFalha = 0; this.senha = 0; this.acesso = 0;
    // carga
    this.carga = 0.75;        // fração do torque nominal na velocidade nominal
    this.travado = false;
    this.choque = 0;           // torque extra das pedras (fração do nominal), decai com o tempo
    this.choqueMedio = 0;      // média lenta: a oscilação fica em torno da carga ajustada
    this.estado = 'pronto';   // pronto | operando | parando | falha
    this.alarme = null;       // texto do alarme/falha ativo
    this.iLimite = 1.8 * motor.iNom;   // A rms — acima disso por 0,3 s dispara falha de sobrecorrente
    this.tSobre = 0;
    this.fSaida = 0;          // Hz (módulo) na saída do inversor
    this.tqNom = this._torqueNominal();
    this.dtInterno = opcoes.dt ?? 0.0005;
  }

  // padrão de fábrica do manual (P0409 depende do modelo: usado o valor de motor WEG 3,7 kW / 380 V da tabela 10.1)
  fabricaVVW() { Object.assign(this.placa, { p399: 75, p402: 1710, p407: 0.8, p409: 1.47 }); }
  static DURACAO_AUTOAJUSTE = 8;
  // fábrica: 2ª rampa, rampa S, display, sobrecarga, frenagem CC, frequências evitadas, auto-reset
  static FUNCOES = { p102: 10, p103: 10, p104: 0, p105: 2, p156: 9.7, p157: 8.8, p158: 7.0, p205: 2, p206: 1, p207: 3,
    p299: 0, p300: 0, p301: 3, p302: 20, p303: 20, p304: 30, p306: 0, p340: 0, p349: 85 };
  static UD_SOBRETENSAO = 810;   // tabela 15.3, rede 380 a 480 V
  static C_BARRAMENTO = 820e-6;  // F, estimado

  // padrão de fábrica do manual (P0204 = 5: 60 Hz; 6: 50 Hz). A ligação física e P0296 não mudam.
  carregaFabrica(hz = 60) {
    if (this.estado !== 'pronto' || this.autoajuste !== null) return false;
    const f50 = hz === 50;
    Object.assign(this, { tAcel: 10, tDesac: 10, fMin: 3, fMax: f50 ? 55 : 66, refHz: 3, jogHz: 5, boostPct: 3, p137: 0, p138: 0,
      ...Simulador.FUNCOES, senha: 0, p135: 1.5 * this.m.iNom, p150: 0, p151: 800, sentido: 1, sentidoNovo: null, modo: 'escalar' });
    this.curva = { p142: 100, p143: 66.7, p144: 33.3, p145: f50 ? 50 : 60, p146: f50 ? 33.3 : 40, p147: f50 ? 16.7 : 20 };
    this.io = { ...IO_FABRICA };
    Object.assign(this.placa, { p178: 100, p400: 380, p401: this.m.iNom, p403: hz, p404: 11 });
    this.fabricaVVW();
    if (f50) this.placa.p402 = 1425;
    this.vetor.reset();
    return true;
  }
  iniciarAutoajuste() {
    if (this.modo !== 'vetorial' || this.estado !== 'pronto') return false;
    this.autoajuste = 0; return true;
  }

  // erro de velocidade [rad/s] causado por dados de placa errados (compensação de escorregamento imprecisa)
  _erroEscorregamento() {
    const p = this.placa, sinc = (f) => (120 * f) / this.m.polos;
    const k = (p.p399 / 100 * p.p407) / (0.875 * 0.84);
    const erroRpm = (sinc(p.p403) - p.p402) * k - (sinc(this.m.fNom) - this.m.rpmNom);
    return Math.max(-150, Math.min(150, erroRpm)) * this.cargaEst * (Math.PI / 30);
  }

  _torqueNominal() {
    return this.m.pNom / ((this.m.rpmNom * 2 * Math.PI) / 60);
  }

  // torque resistente refletido no eixo do motor: atrito seco + termo quadrático
  _tLoad(wm) {
    const wNom = (2 * Math.PI * this.m.fNom) / this.d.p * 0.985;
    const r = Math.abs(wm) / wNom;
    const suave = Math.tanh(Math.abs(wm) / 2);   // evita descontinuidade em ω=0
    // travado: material preso, torque resistente de 3,5 x o nominal em qualquer velocidade
    const t = suave * this.tqNom * (this.travado ? 3.5 : Math.max(0, this.carga * (0.3 + 0.7 * r * r) + this.choque - this.choqueMedio));
    return Math.sign(wm || this.sentido) * t;
  }

  // troca de modo só com o inversor desabilitado
  setModo(modo) {
    if (this.estado !== 'pronto') return false;
    if (this.autoajuste !== null) return false;
    this.modo = modo; this.vetor.reset();
    this.x = [0, 0, 0, 0, this.x[4], this.x[5]];
    return true;
  }

  // uma pedra entrando no triturador; tamanho 1 = pedra média
  impacto(tamanho) { this.choque = Math.min(3, this.choque + 0.12 * tamanho); }

  ligar() {
    if (this.estado === 'falha' || this.configErro || this.autoajuste !== null) return;
    if (this.estado === 'pronto' && this.p299 > 0) { this.faseFren = 'partida'; this.tFren = this.p299; }
    else if (this.faseFren === 'parada') this.faseFren = null;   // habilitar interrompe a frenagem
    this.estado = 'operando';
  }
  reset() { if (this.estado === 'falha') { this.estado = 'pronto'; this.alarme = null; this.falhaAtual = 0; this.tSobre = 0; this.ixt = Math.min(this.ixt, 0.7); } }
  // inversão com o motor em operação: a rampa vai a zero, o sentido troca e a rampa volta
  inverter(sentido) { this.sentidoNovo = sentido === this.sentido ? null : sentido; }
  parar() { if (this.autoajuste !== null) { this.autoajuste = null; return; } if (this.estado === 'operando') this.estado = 'parando'; }

  // pontos [Hz, %] P0..P4 da figura 9.2
  pontosVf() {
    const c = this.curva;
    return [[0, this.boostPct], [c.p147, c.p144], [c.p146, c.p143], [c.p145, c.p142], [Math.max(c.p145, this.fMax), 100]];
  }
  // manual: P0147 >= P0146, P0146 >= P0145 ou inclinação acima de 10 %/Hz levam ao estado CONFIG
  get configErro() {
    if (this.modo !== 'escalar') return false;
    const p = this.pontosVf(), c = this.curva;
    return c.p147 >= c.p146 || c.p146 >= c.p145 || [1, 2, 3].some((k) => Math.abs(p[k][1] - p[k - 1][1]) > 10 * (p[k][0] - p[k - 1][0]) + 1e-9);
  }
  tensaoVfPct(f) {
    const p = this.pontosVf();
    for (let k = 1; k < p.length; k++) {
      const [f0, v0] = p[k - 1], [f1, v1] = p[k];
      if (f <= f1 && f1 > f0) return v0 + (v1 - v0) * (f - f0) / (f1 - f0);
    }
    return p[p.length - 1][1];
  }
  _vfPico(f) {
    const auto = this.p137 * this.iAtiva / (2 * this.m.iNom);   // P0137: proporcional à corrente ativa
    // P0178: no V/f ajusta a tensão de saída depois da curva (nota do manual)
    return (Math.min(100, (this.tensaoVfPct(f) + auto) * this.placa.p178 / 100) / 100) * this.d.vFaseNomPico;
  }
  // P0138: acréscimo de frequência proporcional à corrente ativa
  get dfEscorregamento() { return this.fSaida > 0 ? (this.p138 / 100) * this.m.fNom * this.iAtiva / (0.84 * this.m.iNom) : 0; }

  step(dt) {
    const vet = this.modo === 'vetorial';
    // rampa de frequência (no vetorial, espera a magnetização antes de acelerar)
    if (this.estado === 'falha' && this.p340 > 0) { this.tFalha += dt; if (this.tFalha >= this.p340) this.reset(); } else this.tFalha = 0;
    const frenando = this.faseFren !== null && (this.estado === 'operando' || this.estado === 'parando');
    if (!frenando) this.faseFren = null;
    const alvo = this.estado === 'operando' && !this.sentidoNovo && !frenando ? this._evita(Math.max(this.fMin, Math.min(this.fMax, this.refHz))) : 0;
    const taxa = this.fMax / (   // manual: rampa de zero até P0134
      alvo > this.fSaida ? (this.p105 === 1 ? this.p102 : this.tAcel) : (this.p105 === 1 ? this.p103 : this.tDesac)) * this._fatorS(alvo);
    const dif = alvo - this.fSaida;
    const habil = this.estado === 'operando' || this.estado === 'parando';
    this.limCorrente = habil && this.fSaida > 0 && medidas(this.m, this.x, this.vd, this.wE, this.vq).corrente > this.p135;
    const seguraUd = habil && dif < 0 && this.ud > this.p151;   // hold de rampa na desaceleração
    if (this.limCorrente && this.p150 === 2) { /* hold de rampa */ }
    else if (this.limCorrente) this.fSaida = Math.max(Math.min(this.fSaida, 1), this.fSaida - (this.fMax / this.tDesac) * dt);
    else if (!seguraUd && !frenando && (!vet || this.vetor.magnetizado || this.estado !== 'operando')) this.fSaida += Math.sign(dif) * Math.min(Math.abs(dif), taxa * dt);
    if (this.sentidoNovo && (this.estado !== 'operando' ? this.estado !== 'parando' : this.fSaida <= 1e-9 && (!vet || Math.abs(this.x[4]) < 2))) { this.sentido = this.sentidoNovo; this.sentidoNovo = null; }
    if (this.estado === 'parando' && this.faseFren === null && this.p300 > 0 && this.fSaida <= this.p301) { this.faseFren = 'parada'; this.tFren = this.p300; this.fSaida = 0; }
    if (this.faseFren) {
      this.tFren -= dt;
      if (this.tFren <= 0) { if (this.faseFren === 'parada') { this.estado = 'pronto'; this.vetor.reset(); } this.faseFren = null; }
    } else if (this.estado === 'parando' && this.fSaida <= 1e-9 && (!vet || Math.abs(this.x[4]) < 2)) { this.estado = 'pronto'; this.vetor.reset(); }

    const habilitado = this.estado === 'operando' || this.estado === 'parando';
    let vd = 0, vq = 0, wE = 0;
    if (habilitado && !vet) {
      vd = this._vfPico(this.fSaida);
      wE = this.sentido * 2 * Math.PI * Math.max(0, this.fSaida + this.dfEscorregamento);
    }
    let wRef = (this.sentido * 2 * Math.PI * this.fSaida) / this.d.p;
    if (vet && habilitado) {
      const p = this.placa;
      const frac = Math.max(-2, Math.min(2, medidas(this.m, this.x, this.vd, this.wE, this.vq).torque / this.tqNom * this.sentido));
      this.cargaEst += (1 - Math.exp(-dt / 0.3)) * (frac - this.cargaEst);
      if (this.fSaida > 0) wRef += this.sentido * this._erroEscorregamento();
      // fluxo (P0178, P0400), limite de corrente (P0401) e torque em baixa rotação (P0409)
      const baixa = this.fSaida < 5 ? 1 - Math.min(0.6, Math.abs(p.p409 - this.m.Rs) / this.m.Rs) : 1;
      this.vetor.ajustar((p.p178 / 100) * Math.min(1.15, p.p400 / this.m.vLinha), (p.p401 / this.m.iNom) * baixa);
    } else this.cargaEst = 0;

    if (this.autoajuste !== null) {   // P0408: corrente contínua no motor parado para medir a resistência
      this.autoajuste += dt;
      vd = this.m.Rs * 0.5 * this.m.iNom * Math.SQRT2;
      if (this.semMotor && this.autoajuste > 2) { this.autoajuste = null; vd = 0; this.placa.p409 = 1.47; this._falha('F0033 Resistência do estator'); }
      else if (this.autoajuste >= Simulador.DURACAO_AUTOAJUSTE) { this.autoajuste = null; this.placa.p409 = Math.round(this.m.Rs * 100) / 100; vd = 0; this.x = [0, 0, 0, 0, this.x[4], this.x[5]]; }
    }

    const injeta = habilitado && this.faseFren !== null;   // frenagem CC: tensão contínua (P0302), sem frequência
    if (injeta) { vd = (this.p302 / 100) * 2 * this.m.Rs * this.m.iNom * Math.SQRT2; vq = 0; wE = 0; }

    // integração interna em passos menores
    let restante = dt;
    while (restante > 1e-12) {
      const h = Math.min(this.dtInterno, restante);
      if (habilitado && vet && !injeta) ({ vd, vq, wE } = this.vetor.passo(this.x, wRef, h));
      this.x = passoRK4(this.m, this.x, vd, wE, (w) => this._tLoad(w), h, vq);
      restante -= h;
    }
    this.vd = vd; this.vq = vq; this.wE = wE;
    this._barramento(habilitado ? medidas(this.m, this.x, vd, wE, vq).potenciaEletrica : 0, dt);
    const ativa = vd > 5 && !vet && habilitado ? Math.max(0, medidas(this.m, this.x, vd, wE, vq).potenciaEletrica) / (1.5 * vd) / Math.SQRT2 : 0;
    this.iAtiva += (1 - Math.exp(-dt / 0.3)) * (Math.min(2 * this.m.iNom, ativa) - this.iAtiva);
    this.t += dt;
    // média rápida quando o material começa a chegar (evita sobrecarga artificial), lenta em regime
    this.tChoque = this.choque > 0.005 || this.choqueMedio > 0.005 ? (this.tChoque ?? 0) + dt : 0;
    this.choqueMedio += (1 - Math.exp(-dt / Math.max(0.2, Math.min(4, this.tChoque / 2)))) * (this.choque - this.choqueMedio);
    this.choque *= Math.exp(-dt / 0.4);

    this._sobrecarga(habilitado ? medidas(this.m, this.x, vd, wE, vq).corrente : 0, dt);
    if (habilitado && this.estado !== 'falha') {
      const i = medidas(this.m, this.x, vd, wE, vq).corrente;
      this.tSobre = i > this.iLimite ? this.tSobre + dt : 0;
      const travou = vet && this.vetor.limitando && Math.abs(this.x[4]) < 0.3 * Math.abs(wRef);
      this.tTravado = travou ? this.tTravado + dt : 0;
      if (this.tSobre > 0.3) this._falha('F0070 Sobrecorrente');
      else if (this.tTravado > 3) this._falha('F0072 Sobrecarga no motor');
    }
  }

  // Ixt do manual (seção 15.1): integra a corrente acima de P0156/P0157/P0158 (1,1 / 1,0 / 0,8 x In).
  // Tempo acelerado ~10x para aula: a 150 % do nível atua em ~6 s (no manual, 60 s).
  _sobrecarga(i, dt) {
    const v = this.fSaida / this.m.fNom, nivel = Math.max(0.1, v > 0.5 ? this.p156 : v > 0.05 ? this.p157 : this.p158);
    const r = Math.min(1.8, i / nivel);   // limita a atuação mais rápida a ~3 s
    this.ixt = Math.max(0, Math.min(1, this.ixt + (r > 1 ? (r * r - 1) * dt / 7 : -dt / 60)));
    if (this.ixt >= 1 && (this.estado === 'operando' || this.estado === 'parando')) this._falha('F0072 Sobrecarga no motor');
  }
  get alarmeIxt() { return this.estado !== 'falha' && this.ixt > this.p349 / 100 && this.p349 < 100; }   // A0046 (P0349 = 85 %)

  // barramento CC: o motor regenerando carrega o capacitor; o retificador só impede que caia abaixo do nominal
  _barramento(potencia, dt) {
    const nominal = this.m.vLinha * 1.35, perdas = 200;   // W dissipados no próprio inversor
    const liquida = -potencia - (this.ud > nominal + 1 ? perdas : 0);
    this.ud = Math.sqrt(Math.max(nominal * nominal, this.ud * this.ud + (2 * liquida * dt) / Simulador.C_BARRAMENTO));
    this.ud = Math.min(this.ud, 900);
    if (this.ud >= Simulador.UD_SOBRETENSAO && (this.estado === 'operando' || this.estado === 'parando')) this._falha('F0022 Sobretensão no barramento CC');
  }
  // alimentação perdida com o motor habilitado
  subtensao() { if (this.estado === 'operando' || this.estado === 'parando') this._falha('F0021 Subtensão no barramento CC'); }

  _evita(ref) {   // P0303/P0304 ± P0306: a saída passa pela faixa por rampa, sem permanecer nela
    for (const f of [this.p303, this.p304]) if (this.p306 > 0 && Math.abs(ref - f) < this.p306) return ref < f ? f - this.p306 : f + this.p306;
    return ref;
  }
  _fatorS(alvo) {   // P0104: perfil em S (suave no início e no fim), mesmo tempo total aproximado
    const dif = Math.abs(alvo - this.fSaida);
    if (!this.p104 || dif < 1e-6) { this.sDe = null; return 1; }
    if (this.sDe == null || this.sAlvo !== alvo) { this.sDe = this.fSaida; this.sAlvo = alvo; }
    const p = Math.min(1, Math.abs(this.fSaida - this.sDe) / Math.max(1e-6, Math.abs(alvo - this.sDe)));
    return 0.3 + 1.1 * Math.sin(Math.PI * p);
  }
  // P0006: 0 pronto, 1 run, 2 subtensão, 3 falha, 4 autoajuste, 5 configuração, 6 frenagem CC
  get p006() {
    if (this.estado === 'falha') return this.falhaAtual === 21 ? 2 : 3;
    if (this.autoajuste !== null) return 4;
    if (this.configErro) return 5;
    if (this.faseFren) return 6;
    return this.estado === 'pronto' ? 0 : 1;
  }

  _falha(nome) {
    this.falhaAtual = +nome.slice(1, 5); this.ultimaFalha = this.falhaAtual; this.faseFren = null; this.estado = 'falha'; this.alarme = nome; this.fSaida = 0; this.vetor.reset(); this.tSobre = 0; this.tTravado = 0; }

  run(segundos, dt = 0.005) {
    const n = Math.round(segundos / dt);
    for (let k = 0; k < n; k++) this.step(dt);
  }

  leitura() {
    const me = medidas(this.m, this.x, this.vd, this.wE, this.vq);
    const ligado = this.estado === 'operando' || this.estado === 'parando';
    return {
      ...me,
      cargaPct: (Math.abs(me.torque) / this.tqNom) * 100,
      estado: this.estado,
      fSaida: ligado ? Math.abs(this.wE) / (2 * Math.PI) : this.fSaida,
      rampaHz: this.fSaida,
      rpmRef: this.sentido * this.fSaida * (120 / this.m.polos),
    };
  }
}
