/* Abrir circuitos .ct (conversão com relatório).
 *
 * Formato do arquivo:
 *   cabeçalho: linhas CRLF cifradas por substituição (tabela = tamanho da linha % 8, FW.ctTabelas);
 *   corpo depois de COMPRESS: XOR 0x9A + compressão LZ do .ct;
 *   objetos "Tipo Oid x1 y1 x2 y2 …" (1/2048 de unidade de desenho), parâmetros " S nome tipo valor",
 *   conexões (HConnection…) logo depois do componente e fios "L" com as caixas dos segmentos.
 * A conversão usa só o que se sabe do comportamento: tipo, parâmetros, posição e quem liga com quem.
 * O traçado das linhas é refeito pelo FluidWEB.
 */
(function () {
  'use strict';
  const FW = window.FW;

  /* =============================================================
   * Leitura
   * ============================================================= */
  const latin1 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; };

  /** Descompressão LZ do .ct (x já com o XOR). */
  function lz(x) {
    const u16 = (i) => x[i] | (x[i + 1] << 8);
    let inicio, N, F, BITS, longa;
    if (u16(0) === 1 && u16(2) === 0) { inicio = u16(4); N = u16(6); F = u16(8); BITS = u16(10); longa = true; } else {
      inicio = 6; N = u16(2); F = u16(4); BITS = { 128: 8, 1024: 10, 2048: 11, 4096: 12 }[N] || 9; longa = false;
    }
    const jan = new Uint8Array(Math.max(4096, 2 * N));
    jan.set([80, 82, 69, 86, 73, 69, 87]); // 'PREVIEW'
    let W = 7, i = inicio;
    const out = [];
    while (i < x.length) {
      const c = x[i];
      if (c & 0x80) {
        const n = c & 0x7f;
        let dados = x.subarray(i + 1, i + 1 + n);
        for (const b of dados) out.push(b);
        while (W + dados.length >= N) {
          const k = N - W - 1;
          if (k > 0) jan.set(dados.subarray(0, k), W);
          dados = dados.subarray(Math.max(k, 0));
          W = 0;
        }
        jan.set(dados, W);
        W += dados.length;
        i += 1 + n;
        continue;
      }
      if (i + 1 >= x.length) break;
      const v = (c << 8) | x[i + 1];
      let L = (v >> BITS) + 1;
      const p = v & (N - 1);
      if (L === 1) { // repetição
        if (i + 2 >= x.length) break;
        const b = x[i + 2];
        for (let k = 0; k < p; k++) out.push(b);
        if (p <= F && W + p < N) { jan.fill(b, W, W + p); W += p; }
        i += 3;
        continue;
      }
      if (L === 2 && longa) { L = x[i + 2]; i += 3; } else i += 2;
      const trecho = jan.slice(p, p + L);
      for (const b of trecho) out.push(b);
      if (W + L + 1 >= N) W = 0;
      jan.set(trecho, W);
      W += L;
    }
    return Uint8Array.from(out);
  }

  /** Lê o arquivo: {cabecalho: [linhas], objetos: [{tipo, id, caixa, params, conexoes: [{tipo, centro, fios}]}]} */
  function ler(buffer) {
    const u8 = new Uint8Array(buffer);
    const cabecalho = [];
    let i = 0, corpo = null;
    while (i < u8.length) {
      let j = i;
      while (j < u8.length - 1 && !(u8[j] === 13 && u8[j + 1] === 10)) j++;
      const linha = u8.subarray(i, j);
      const tab = FW.ctTabelas[linha.length % 8];
      const claro = latin1(linha.map((b) => tab[b]));
      cabecalho.push(claro);
      i = j + 2;
      if (claro === 'COMPRESS') { corpo = u8.slice(i); break; }
    }
    if (!corpo || !/^FluidSIM/.test(cabecalho[0] || '')) throw new Error('nao-ct');
    for (let k = 0; k < corpo.length; k++) corpo[k] ^= 0x9a;
    const texto = latin1(lz(corpo));
    const objetos = [];
    let comp = null, con = null;
    for (const l of texto.split('\n')) {
      const m = /^(?:\S*END(?:PREVIEW)?)?(\S+) O(\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+)/.exec(l);
      if (m) {
        const caixa = [m[3], m[4], m[5], m[6]].map(Number);
        if (/Connection$/.test(m[1])) {
          con = { tipo: m[1], id: Number(m[2]), centro: [(caixa[0] + caixa[2]) / 2, (caixa[1] + caixa[3]) / 2], fios: [], params: {} };
          if (comp) comp.conexoes.push(con);
        } else {
          comp = { tipo: m[1], id: Number(m[2]), caixa, extra: [m[7], m[8], m[9]].map(Number), params: {}, conexoes: [] };
          con = null;
          objetos.push(comp);
        }
        continue;
      }
      const dp = /^ D (\d+)\s*$/.exec(l);
      if (dp && comp && !con) { comp.pai = Number(dp[1]); continue; }
      const f = /^L (-?\d+) (-?\d+) (-?\d+) (-?\d+)/.exec(l);
      if (f && con) { con.fios.push(f.slice(1).map(Number)); continue; }
      const s = /^ S (\S+) (\S) (.*)$/.exec(l);
      if (s) {
        const alvo = con || comp;
        if (alvo) {
          const v = s[2] === 'F' || s[2] === 'I' ? Number(s[3]) : s[2] === 'B' ? s[3] === 'T' : s[3];
          if (!(s[1] in alvo.params)) alvo.params[s[1]] = v;
        }
      }
    }
    // a régua (R2 / R_SCHALT) não tem conexões: uma conexão de fluido logo depois dela no arquivo é uma conexão avulsa
    // da folha; vira um ponto de ligação próprio
    const avulsas = [];
    for (const o of objetos) {
      if (o.tipo === 'R_SCHALT' || o.tipo === 'R2') { o.conexoes = o.conexoes.filter((k) => (FLUIDO_LER.test(k.tipo) ? (avulsas.push(k), false) : true)); continue; }
      // componente elétrico (só conexões E) com uma conexão de fluido no fim: também é avulsa
      const el = o.conexoes.filter((k) => k.tipo === 'EConnection').length;
      if (el) o.conexoes = o.conexoes.filter((k, i) => (/^(H|P)Connection$/.test(k.tipo) && i >= el ? (avulsas.push(k), false) : true));
    }
    for (const k of avulsas) objetos.push({ tipo: 'ConexaoAvulsa', id: k.id, caixa: [k.centro[0] - 5120, k.centro[1] - 5120, k.centro[0] + 5120, k.centro[1] + 5120], extra: [0, 0, 0], params: {}, conexoes: [k] });
    return { cabecalho, objetos, texto };
  }
  const FLUIDO_LER = /^(H|P|E|D|G)Connection$/;

  /* =============================================================
   * Equivalência .ct → FluidWEB
   * ============================================================= */
  // números dos acionamentos, pela descrição das válvulas nos 537 exemplos (v0.24; sufixo F = com trava, B = só num sentido):
  // MA1 Drucktaster, MA2F Wahlschalter, MA3 genérico, MA4F pedal, MA5 Handhebel, MA6F Handhebel com trava, MA7 genérico;
  // ME1 Stößel (apalpador), ME2 Rollenhebel, ME3 Kipprolle (rolete escamoteável), ME4/ME5 magnético (pelo êmbolo)
  const ACION = { MA1: 'botao', MA2: 'botaoTrava', MA3: 'muscular', MA4: 'pedal', MA5: 'alavanca', MA6: 'alavancaTrava', MA7: 'muscular', ME1: 'came', ME2: 'rolete', ME3: 'gatilho', ME4: 'came', ME5: 'came', PE1: 'solenoide', PE2: 'piloto', PE3: 'piloto' };
  const CENTRO = { B: 'fechado', RB: 'tandem', T34: 'flutuante', T44: 'aberto', T3: 'flutuante', T4: 'aberto', T: 'flutuante' };

  /** Código da válvula configurável (ex.: "1NNN0_MA5NN14C4P") → props da válvula do FluidWEB. */
  function valvulaDeCodigo(codigo, edicao, pv) {
    // um algarismo por acionamento: o algarismo seguinte já é a mola do outro lado ou o índice da posição normal
    const bloco = /^([01])((?:N|_[A-Z]{2}\d[FB]?){3})/;
    const lerBloco = (s) => {
      const m = bloco.exec(s);
      if (!m) return null;
      const brutos = m[2].match(/N|_[A-Z]{2}\d[FB]?/g).filter((a) => a !== 'N');
      const acs = brutos.map((a) => a.replace(/^_|[FB]$/g, ''));
      // elétrico tem prioridade (o muscular junto é o comando manual auxiliar)
      const principal = acs.find((a) => a.startsWith('PE')) || acs[0];
      return { mola: m[1] === '1', ac: principal ? ACION[principal] || 'muscular' : 'nenhum', resto: s.slice(m[0].length), cod: acs, umSentido: brutos.some((a) => /B$/.test(a)) };
    };
    let e = lerBloco(codigo);
    let d = e && lerBloco(e.resto);
    if (!e || !d) return null;
    let normal = Number(d.resto[0]);
    let corpos = d.resto.slice(1).match(/\d_\d+|\d[A-Z]+(?:\d\d)?(?:-[A-Z]+)?/g) || [];
    // o código pode vir da direita para a esquerda; VALUECLASS ("(1\tC4P) (2\tC4C)") numera as posições da esquerda para a direita
    const vc = pv && typeof pv.VALUECLASS === 'string' ? [...pv.VALUECLASS.matchAll(/\((\d+)\s*C(\d)([A-Z0-9_-]*)\)/g)].sort((a, b) => a[1] - b[1]).map((m) => m[2] + m[3]) : [];
    if (vc.length >= 2) {
      const s = d.resto.slice(1), fwd = vc.join(''), rev = vc.slice().reverse().join('');
      let inverso = s !== fwd && s === rev;
      if (s === fwd && s === rev) {
        // simétrica: decide pela mola da esquerda
        const molaE = String(pv.SPRING_L).toUpperCase() === 'TRUE';
        inverso = e.mola !== molaE && d.mola === molaE;
      }
      if (inverso) { [e, d] = [d, e]; normal = vc.length + 1 - normal; }
      corpos = vc;
      const reset = /^\((\d+)/.exec(String(pv.POS_RESET || ''));
      if (reset) normal = Number(reset[1]);
    }
    if (!corpos.length) return null;
    const vias = Number(corpos[0][0]);
    if (vias === 6 || vias === 8) {
      // corpos do .ct com 6/8 conexões ("6_9"/"8_9" = vias retas; "6_8"/"8_11" = cruzadas): a posição normal fica à direita
      const p68 = { vias: String(vias), posicoes: String(corpos.length >= 3 ? 3 : 2), molaEsq: e.mola, molaDir: d.mola, esq: e.ac, dir: d.ac };
      const nCorpo = corpos[(corpos.length >= 3 ? 2 : normal) - 1] || corpos[corpos.length - 1];
      p68.invertida = corpos.length < 3 && !/_9$/.test(nCorpo);
      if (corpos.length >= 3) p68.centro = 'fechado';
      if (edicao === 'P') for (const k of ['esq', 'dir']) if (p68[k] === 'solenoide') p68[k] = 'solenoidePilotado';
      return { props: p68, espH: false, avisos: [] };
    }
    const tipo = (q) => (q ? q.slice(1) : '');
    const letra = (q) => tipo(q)[0] || ''; // 5 vias: 5PCB / 5CPB — vale a primeira letra (P paralela, C cruzada)
    const props = { vias: String(Math.min(5, Math.max(2, vias))), posicoes: String(corpos.length >= 3 ? 3 : 2), molaEsq: e.mola, molaDir: d.mola, esq: e.ac, dir: d.ac, invertida: false };
    let espH = false;
    if (corpos.length >= 3) {
      props.centro = CENTRO[tipo(corpos[1]).replace(/-R$/, '')] || 'fechado';
      // 4 vias: "P" (paralela) é P→A no nosso desenho; 5 vias: o "P" do .ct (5PCB) é o nosso 1→2 (P→B)
      props.invertida = letra(corpos[0]) === (vias === 5 ? 'P' : 'C');
    } else {
      // na nossa válvula a posição normal é a da direita; se ela é a da esquerda, espelha
      let nPos = tipo(corpos[normal - 1] || corpos[1]);
      if (!e.mola && !d.mola) {
        // impulso (sem molas): o desenho não muda; a posição do arquivo é só onde a válvula começa
        if (normal === 1) props.iniciaEsq = true;
        nPos = tipo(corpos[1]);
      } else if (normal === 1) { espH = true; Object.assign(props, { esq: d.ac, dir: e.ac, molaEsq: d.mola, molaDir: e.mola }); }
      if (vias === 2) props.normal = /^B/.test(nPos) ? 'NF' : 'NA';
      else if (vias === 3) props.normal = nPos[0] === 'C' ? 'NF' : 'NA';
      else props.invertida = nPos[0] === (vias === 5 ? 'C' : 'P');
    }
    if (edicao === 'P') for (const k of ['esq', 'dir']) if (props[k] === 'solenoide') props[k] = 'solenoidePilotado';
    // rolete escamoteável que aciona num só sentido (ME3B): DIR "L->R" = na ida, "R->L" = na volta (haste avançando para a direita)
    if (e.umSentido || d.umSentido) {
      const dir = [pv && pv.DIR, pv && pv.DIR2].find((x) => /->/.test(String(x)));
      const sentido = dir === 'R->L' ? 'volta' : dir === 'L->R' ? 'ida' : 'ambos';
      for (const k of ['esq', 'dir']) if (props[k] === 'gatilho') props[k === 'esq' ? 'sentidoEsq' : 'sentidoDir'] = sentido;
    } else for (const k of ['esq', 'dir']) if (props[k] === 'gatilho') props[k === 'esq' ? 'sentidoEsq' : 'sentidoDir'] = 'ambos'; // ME3 comum: nos dois sentidos
    return { props, espH, avisos: vias > 5 ? ['valvula6ou8'] : [] };
  }

  const num = (o, k, padrao) => (typeof o.params[k] === 'number' ? o.params[k] : padrao);

  /** Válvula sem código pronto: monta o código pelos parâmetros
   *  (molas SPRING_L/R, acionamentos ACTUATION_<lado>_EL_PN/ME/MA = "AL_PE2"/"ALN", corpos VALUECLASS, posição POS_RESET). */
  function codigoDeParametros(pv) {
    if (!pv || typeof pv.VALUECLASS !== 'string') return null;
    const corpos = [...pv.VALUECLASS.matchAll(/\((\d+)\s*C(\d[A-Z0-9_-]*)\)/g)].sort((a, b) => a[1] - b[1]).map((m) => m[2]);
    if (!corpos.length) return null;
    const lado = (L) => {
      const mola = [pv['SPRING_' + L], pv['PNEU_SPRING_' + L]].some((x) => String(x).toUpperCase() === 'TRUE') ? '1' : '0';
      const acs = ['EL_PN', 'ME', 'MA'].map((k) => { const m = /^A[LR]_([A-Z]{2}\d[FB]?)$/.exec(String(pv['ACTUATION_' + L + '_' + k] || '')); return m ? '_' + m[1] : 'N'; });
      return mola + acs.join('');
    };
    const reset = /^\((\d+)/.exec(String(pv.POS_RESET || ''));
    return lado('L') + lado('R') + (reset ? reset[1] : String(corpos.length)) + corpos.join('');
  }

  /** Tempo (s) da válvula temporizadora do .ct: estranguladora C = 0,004013·QN·abertura enchendo VOL de 0 a 2,5 bar,
   *  alimentada com 6 bar (bocal ISO 6358, b = 0,4); direto = usa DELAY_TIME quando existe. */
  function atrasoTemporizador(o, direto) {
    if (direto || typeof o.params.DELAY_TIME === 'number') return num(o, 'DELAY_TIME', 3);
    const C = 0.4012843912e-2 * num(o, 'NN_FLOW', 15) * (num(o, 'LEVEL', 100) / 100) * 1e-8; // m³/(s·Pa)
    const V = num(o, 'VOL', 0.01) * 1e-3, RT = 288 * 293.15, rho0 = 1e5 / RT, p1 = 7e5, b = 0.4;
    if (C <= 0) return 100;
    let p = 1e5, t = 0;
    const dt = 1e-3;
    while (p < 3.5e5 && t < 100) {
      const r = p / p1;
      const m = r < b ? C * p1 * rho0 : C * p1 * rho0 * Math.sqrt(Math.max(0, 1 - ((r - b) / (1 - b)) ** 2));
      p += (m * RT / V) * dt;
      t += dt;
    }
    return Math.round(t * 10) / 10;
  }
  const diam = (area) => Math.round(Math.sqrt((4 * area) / Math.PI) * 10 * 10) / 10; // cm² → mm

  /** Cada tipo do .ct: [tipo FluidWEB, props(objeto lido)]. */
  const V = (vias, pos, extra) => ['valvula', () => Object.assign({ vias, posicoes: pos }, extra)];
  const A43 = { esq: 'alavanca', dir: 'alavanca', molaEsq: true, molaDir: true };
  const S43 = { esq: 'solenoide', dir: 'solenoide', molaEsq: true, molaDir: true };
  const MAPA = {
    Ag1: ['unidade', (o) => ({ pressaoMax: num(o, 'P_LIM', 60), vazao: num(o, 'FLOW', 2) })],
    Ag2: ['unidade', (o) => ({ pressaoMax: num(o, 'P_LIM', 60), vazao: num(o, 'FLOW', 2) })],
    tank1: ['tanque'],
    man1: ['manometro'],
    dbv: ['alivio', (o) => ({ pressao: num(o, 'P_SOLL', 50) })],
    dbvvor: ['alivio', (o) => ({ pressao: num(o, 'P_SOLL', 50), forma: 'preOperada' })],
    drv: ['redutora3', (o) => ({ pressao: num(o, 'P_SOLL', 10) })], // a DRV antiga tem dreno para T
    PressureReducingValveAdjustableH: ['redutora', (o) => ({ pressao: num(o, 'PNOM', 10) })],
    rsvfed: ['retencao', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1) })],
    rsve: ['retPilotada', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1) })],
    CheckValveH: ['retencao'],
    CheckValvePilotOperatedH: ['retPilotada', (o) => ({ relacaoAreas: num(o, 'M', 5) })],
    CheckValvePilotOperatedSpringLoadedH: ['retPilotada', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1), relacaoAreas: num(o, 'M', 5) })],
    // NN_FLOW/10 = resistência da via aberta em MPa·min²/l² (mesma relação da limitadora: 0,1 → 0,01)
    absperr: ['registro', (o) => ({ abertura: num(o, 'LEVEL', 100), resistencia: num(o, 'NN_FLOW', 0.01) / 10 })],
    drossel: ['estrangul', (o) => ({ abertura: num(o, 'LEVEL', 100) })],
    drorueck: ['estrangRet', (o) => ({ abertura: num(o, 'LEVEL', 100) })],
    srv: ['reguladora', (o) => ({ vazao: num(o, 'FLOW_SOLL', 1) })],
    V17: ['divisor'],
    V16: ['contrabalanco', (o) => ({ pressao: num(o, 'P_V', 50) })],
    schl: ['engate', () => ({ estado: 'conectado' })],
    speicher: ['acumuladorBloco', (o) => ({ pressao: num(o, 'P_SOLL', 60), volume: num(o, 'VOL', 0.32) })], // tem P e o retorno T (bloco de segurança)
    AccumulatorH: ['acumulador', (o) => ({ volume: num(o, 'VOL', 0.32), preCarga: num(o, 'PNOM', 10) })],
    Accumulator2H: ['acumulador', (o) => ({ volume: num(o, 'VOL', 0.32), preCarga: num(o, 'PNOM', 10), conexoes: '2' })],
    FILTER: ['filtro'],
    HeaterH: ['trocador', () => ({ forma: 'aquecedor' })],
    CoolerH: ['trocador', () => ({ forma: 'resfriador' })],
    motor: ['motor', (o) => ({ cilindrada: num(o, 'V_S', 0.0082) * 1000, torque: num(o, 'M_EXT', 0) })],
    duflu: ['medidorVazao', (o) => ({ forma: 'motor', cilindrada: num(o, 'V_S', 0.0082) * 1000, atrito: num(o, 'FF', 0.1), inercia: num(o, 'MOI', 0.0001), torque: num(o, 'M_EXT', 0) })],
    FlowmeterH: ['medidorVazao'],
    PressureCompensatorCloserH: ['compensadora', (o) => ({ forma: 'fecha', pressao: num(o, 'PNOM', 10) })],
    PressureCompensatorOpenerH: ['compensadora', (o) => ({ forma: 'abre', pressao: num(o, 'PNOM', 10) })],
    CartridgeValveOpenerH: ['cartucho', (o) => ({ forma: 'abre', pressao: num(o, 'p0', 1) })],
    CartridgeValveCloserH: ['cartucho', (o) => ({ forma: 'fecha', pressao: num(o, 'p0', 1) })],
    DisplacementPumpFixedH: ['bomba', (o) => ({ rotacao: num(o, 'RPM', 1320), cilindrada: num(o, 'DISPLACEMENT', 0.0016) * 1000, pressaoMax: num(o, 'PMAX', 60) })],
    DisplacementPumpVariableH: ['bombaVariavel', (o) => ({ rotacao: num(o, 'RPM', 1320), cilindrada: num(o, 'DISPLACEMENT', 0.0016) * 1000, pressaoMax: num(o, 'PMAX', 60) })],
    PVS1H: ['alternadora'],
    HTriconnection: ['juncao'],
    // pneumática
    PTriconnection: ['juncao'],
    PPE1: ['fonte', (o) => ({ pressao: num(o, 'P_LIM', 6), vazaoMax: num(o, 'FLOW', 1000) })],
    PPE2: ['conservacao', () => ({ forma: 'simplificada' })],
    PRV: ['conservacao', () => ({ forma: 'detalhada' })],
    '152841': ['manometro'],
    PVS1: ['alternadora'],
    PVS2: ['escapeRapido'],
    PVS3: ['duplaPressao'],
    PVS4: ['estrangRet', (o) => ({ abertura: num(o, 'LEVEL', 100) })],
    PVS5: ['retPilotada'],
    CheckValvePilotOperatedP: ['retPilotada', (o) => ({ relacaoAreas: num(o, 'M', 5) })],
    DV_P1: ['estrangul', (o) => ({ abertura: num(o, 'LEVEL', 100) })],
    PVP1: ['redutora', (o) => ({ pressao: num(o, 'P_SOLL', 4) })],
    PVG1: ['sequenciaP', (o) => ({ pressao: num(o, 'P_SOLL', 1) })],
    PVG1V: ['vacuostato', (o) => ({ pressao: num(o, 'P_SOLL', -0.25) })],
    // válvula temporizadora: o tempo sai da estranguladora (LEVEL %, NN_FLOW) enchendo o reservatório (VOL) até 2,5 bar
    PVG2: ['temporizador', (o) => ({ forma: 'NF', atraso: atrasoTemporizador(o), vazaoNominal: num(o, 'NN_FLOW_WV', 50) })],
    PVG3: ['temporizador', (o) => ({ forma: 'NA', atraso: atrasoTemporizador(o), vazaoNominal: num(o, 'NN_FLOW_WV', 50) })],
    // temporizador pneumático (tempo direto), comandado pela própria alimentação 1
    TimerClosedP: ['temporizador', (o) => ({ forma: 'NF', atraso: num(o, 'DELAY_TIME', 3), comando: 'interno' })],
    TimerOpenP: ['temporizador', (o) => ({ forma: 'NA', atraso: atrasoTemporizador(o, true), comando: 'interno' })],
    PG1: ['sequenciador', () => ({ forma: 'TAA' })],
    PG2: ['sequenciador', () => ({ forma: 'TAB' })],
    QuickStepper: ['quickstepper', () => ({})],
    PAZ1: ['contador', (o) => ({ valor: num(o, 'N', 3) })],
    AccPneu: ['acumulador', (o) => ({ volume: num(o, 'VOL', 1) })],
    AccPneu2: ['acumulador', (o) => ({ volume: num(o, 'VOL', 1), conexoes: '2' })],
    PAV1: ['ejetor'],
    PAV1S: ['ventosa'],
    PAR2: ['motor'],
    PAR1b: ['oscilador'],
    PSG2: ['sensorAr', () => ({ forma: 'anel' })],
    PSG1: ['sensorAr', () => ({ forma: 'proximidade' })],
    // parte elétrica (comando em 24 V): a identificação vem do parâmetro "label"
    pol2: ['fonte24'], pol1: ['fonte0'], ETriconnection: ['juncao'],
    magnet: ['bobina', () => ({ funcao: 'solenoide' })], E_Y001: ['bobina', () => ({ funcao: 'solenoide' })],
    magnet2: ['bobina', () => ({ funcao: 'rele' })], E_K001: ['bobina', () => ({ funcao: 'rele' })],
    // relés temporizados (anzugverzögert / abfallverzögert) e contador (zähl: N, bobina A1–A2 + reposição R1–R2).
    // DELAY_TIME elétrico/digital é em décimos de segundo: a biblioteca traz 50 no relé (ajuda: 5 s), 30 no retardo digital (3 s)
    magnet3: ['bobina', (o) => ({ funcao: 'retardoLiga', tempo: num(o, 'DELAY_TIME', 50) / 10 })],
    magnet4: ['bobina', (o) => ({ funcao: 'retardoDesliga', tempo: num(o, 'DELAY_TIME', 50) / 10 })],
    magnet5: ['bobina', (o) => ({ funcao: 'contador', valor: num(o, 'N', 3) })],
    // mesmos relés na pneumática (biblioteca: re2 relé, re4 E_K008 anzugverzögert, re3 E_K007 abfallverzögert, re1 E_P010 contador)
    E_K008: ['bobina', (o) => ({ funcao: 'retardoLiga', tempo: num(o, 'DELAY_TIME', 50) / 10 })],
    E_K007: ['bobina', (o) => ({ funcao: 'retardoDesliga', tempo: num(o, 'DELAY_TIME', 50) / 10 })],
    E_P010: ['bobina', (o) => ({ funcao: 'contador', valor: num(o, 'N', 3) })],
    lampe: ['lampada'], E_H001: ['lampada'],
    schliesser: ['contato', () => ({ funcao: 'NA', acionamento: 'botao' })], E_S011: ['contato', () => ({ funcao: 'NA', acionamento: 'botao' })],
    oeffner: ['contato', () => ({ funcao: 'NF', acionamento: 'botao' })], E_S012: ['contato', () => ({ funcao: 'NF', acionamento: 'botao' })],
    wechsler: ['contato', () => ({ funcao: 'comutador', acionamento: 'botao' })], E_S013: ['contato', () => ({ funcao: 'comutador', acionamento: 'botao' })],
    schalter_schliesser: ['contato', () => ({ funcao: 'NA', acionamento: 'trava' })], E_S031: ['contato', () => ({ funcao: 'NA', acionamento: 'trava' })],
    schalter_oeffner: ['contato', () => ({ funcao: 'NF', acionamento: 'trava' })], E_S032: ['contato', () => ({ funcao: 'NF', acionamento: 'trava' })],
    schalter_wechsler: ['contato', () => ({ funcao: 'comutador', acionamento: 'trava' })], E_S033: ['contato', () => ({ funcao: 'comutador', acionamento: 'trava' })],
    // contato com marca (relé, fim de curso ou pressostato): o acionamento sai da marca, depois de ler tudo
    rschliesser: ['contato', () => ({ funcao: 'NA', acionamento: '?' })], E_S001: ['contato', () => ({ funcao: 'NA', acionamento: '?' })],
    roeffner: ['contato', () => ({ funcao: 'NF', acionamento: '?' })], E_S002: ['contato', () => ({ funcao: 'NF', acionamento: '?' })],
    rwechsler: ['contato', () => ({ funcao: 'comutador', acionamento: '?' })], E_S003: ['contato', () => ({ funcao: 'comutador', acionamento: '?' })],
    // sensores de 3 fios (+24 V em cima, 0 V embaixo, saída à direita): viram contato NA entre o +24 V e a saída
    E_B001: ['contato', () => ({ funcao: 'NA', acionamento: 'reed' })], E_B002: ['contato', () => ({ funcao: 'NA', acionamento: 'indutivo' })],
    E_B003: ['contato', () => ({ funcao: 'NA', acionamento: 'capacitivo' })], E_B008: ['contato', () => ({ funcao: 'NA', acionamento: 'optico' })],
    sensor_ind: ['contato', () => ({ funcao: 'NA', acionamento: 'indutivo' })], sensor_kap: ['contato', () => ({ funcao: 'NA', acionamento: 'capacitivo' })],
    sensor_opt: ['contato', () => ({ funcao: 'NA', acionamento: 'optico' })],
    drucksch: ['pressostato', (o) => ({ pressao: num(o, 'P_SOLL', 30) })],
    // pressostato pneumático (parte fluida) e o contato dele, de 3 fios (BN +24 V, BU 0 V, BK saída)
    PSW1: ['pressostato', (o) => ({ pressao: num(o, 'P_SOLL', 3) })],
    PressureSwitchE: ['contato', () => ({ funcao: 'NA', acionamento: 'pressostato' })],
    // nomes novos de componentes que já existem aqui
    SemiRotaryMotorH: ['oscilador', (o) => ({ anguloGiro: num(o, 'ALPHA', 180), cilindrada: num(o, 'V_S', 0.1) * 1000, torque: num(o, 'M_EXT', 0) })],
    DiffManometer_h: ['manometroDif'], DiffManometer_p: ['manometroDif'],
    PressureIndicatorH: ['indicadorPressao'], PressureIndicatorP: ['indicadorPressao'],
    PressureCompensatorOpenerAdjustableH: ['compensadora', (o) => ({ forma: 'abre', ajuste: 'ajustavel', pressao: num(o, 'PNOM', 10) })],
    PressureCompensatorCloserAdjustableH: ['compensadora', (o) => ({ forma: 'fecha', ajuste: 'ajustavel', pressao: num(o, 'PNOM', 10) })],
    PressureCompensatorOpenerP: ['compensadora', (o) => ({ forma: 'abre', pressao: num(o, 'PNOM', 4) })],
    PressureCompensatorCloserP: ['compensadora', (o) => ({ forma: 'fecha', pressao: num(o, 'PNOM', 4) })],
    PressureCompensatorOpenerAdjustableP: ['compensadora', (o) => ({ forma: 'abre', ajuste: 'ajustavel', pressao: num(o, 'PNOM', 4) })],
    PressureCompensatorCloserAdjustableP: ['compensadora', (o) => ({ forma: 'fecha', ajuste: 'ajustavel', pressao: num(o, 'PNOM', 4) })],
    PressureReducingValveH: ['redutora', (o) => ({ ajuste: 'fixa', pressao: num(o, 'PNOM', 10) })],
    PressureReducingValveP: ['redutora', (o) => ({ ajuste: 'fixa', pressao: num(o, 'PNOM', 4) })],
    PressureReducingValveAdjustableP: ['redutora', (o) => ({ ajuste: 'ajustavel', pressao: num(o, 'PNOM', 4) })],
    PressureReducingValve3WaysP: ['redutora3', (o) => ({ forma: 'fixa', pressao: num(o, 'PNOM', 4) })],
    PressureReducingValve3WaysAdjustableP: ['redutora3', (o) => ({ forma: 'ajustavel', pressao: num(o, 'PNOM', 4) })],
    PressureReliefValvePilotOperatedH: ['alivio', (o) => ({ forma: 'preOperada', pressao: num(o, 'PNOM', 50) })],
    FlowControlValve3WaysH: ['reguladora3', (o) => ({ vazao: num(o, 'FLOW_SOLL', 1) })],
    OrificeH: ['orificio', () => ({ forma: 'orificio' })], OrificeP: ['orificio', () => ({ forma: 'orificio' })],
    OrificeVariableH: ['orificio', (o) => ({ forma: 'orificioAjustavel', abertura: num(o, 'LEVEL', 100) })],
    OrificeVariableP: ['orificio', (o) => ({ forma: 'orificioAjustavel', abertura: num(o, 'LEVEL', 100) })],
    NozzleH: ['orificio', () => ({ forma: 'bocal' })], NozzleP: ['orificio', () => ({ forma: 'bocal' })],
    PVS3H: ['duplaPressao'],
    CheckValvePilotToCloseH: ['retBloqueavel', (o) => ({ relacaoAreas: num(o, 'M', 5) })],
    CheckValvePilotToCloseSpringLoadedH: ['retBloqueavel', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1), relacaoAreas: num(o, 'M', 5) })],
    CheckValvePilotToCloseP: ['retBloqueavel', (o) => ({ relacaoAreas: num(o, 'M', 5) })],
    CheckValvePilotToCloseSpringLoadedP: ['retBloqueavel', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1), relacaoAreas: num(o, 'M', 5) })],
    CheckValveP: ['retencao'],
    CheckValveSpringLoadedP: ['retencao', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1) })],
    CheckValvePilotOperatedSpringLoadedP: ['retPilotada', (o) => ({ mola: 'com', pressaoAbertura: num(o, 'P_V', 1), relacaoAreas: num(o, 'M', 5) })],
    AccPneu1: ['acumulador', (o) => ({ volume: num(o, 'VOL', 1) })],
    CompressorFixedP: ['compressor', (o) => ({ ajustavel: false, pressao: num(o, 'P_LIM', 6), vazaoMax: num(o, 'FLOW', 1000) })],
    CompressorVariableP: ['compressor', (o) => ({ ajustavel: true, pressao: num(o, 'P_LIM', 6), vazaoMax: num(o, 'FLOW', 1000) })],
    FilterP: ['filtro', () => ({ forma: 'simples' })],
    Filter2P: ['filtro', () => ({ forma: 'drenoManual' })],
    Filter3P: ['filtro', () => ({ forma: 'drenoAuto' })],
    DrainP: ['filtro', () => ({ forma: 'separador' })],
    Drain2P: ['filtro', () => ({ forma: 'separadorAuto' })],
    LubricatorP: ['lubrificador'], AdDryerP: ['secador'], CoolerP: ['trocador', () => ({ forma: 'resfriador' })],
    FlowmeterP: ['medidorVazao'],
    PEW: ['pressostato', (o) => ({ pressao: num(o, 'P_SOLL', 3) })],
    // elétrica: sinalização, motor, medidores e limitador de partida
    hupe: ['buzina'], Hubmagnet: ['solenoideTracao'],
    EMotor: ['motorCC', (o) => ({ rotacao: num(o, 'N_NOLOAD', 75), torque: num(o, 'M', 0) })],
    VMeter: ['voltimetro'], AMeter: ['amperimetro'],
    StartingCurrentLimiter: ['limitadorPartida', (o) => ({ duracao: num(o, 'TIME', 0.05) * 1000, correnteMax: num(o, 'I_MAX', 2) })],
    ELW: ['contato', () => ({ funcao: 'comutador', acionamento: '?' })], // contato do conversor pneumático-elétrico (pela marca)
    // norma americana (ladder): mesmos componentes, desenho ladder
    'LPol+': ['fonte24', () => ({ desenho: 'ladder' })], LPol0: ['fonte0', () => ({ desenho: 'ladder' })],
    LSchliesser: ['contato', () => ({ funcao: 'NA', acionamento: 'botao', desenho: 'ladder' })],
    LOeffner: ['contato', () => ({ funcao: 'NF', acionamento: 'botao', desenho: 'ladder' })],
    LWechsler: ['contato', () => ({ funcao: 'duplo', acionamento: 'botao', desenho: 'ladder' })],
    LRelaisSchliesser: ['contato', () => ({ funcao: 'NA', acionamento: '?', desenho: 'ladder' })],
    LRelaisOeffner: ['contato', () => ({ funcao: 'NF', acionamento: '?', desenho: 'ladder' })],
    LSpule: ['bobina', () => ({ funcao: 'solenoide', desenho: 'ladder' })],
    LRelaismagnet: ['bobina', () => ({ funcao: 'rele', desenho: 'ladder' })],
    LRelaismagnet_anzver: ['bobina', (o) => ({ funcao: 'retardoLiga', tempo: num(o, 'DELAY_TIME', 50) / 10, desenho: 'ladder' })],
    LRelaismagnet_abfver: ['bobina', (o) => ({ funcao: 'retardoDesliga', tempo: num(o, 'DELAY_TIME', 50) / 10, desenho: 'ladder' })],
    // digital: DELAY_TIME, TH e TL em décimos de segundo
    DTriconnection: ['juncao'], GTriconnection: ['juncao'], ConexaoAvulsa: ['juncao'],
    GRAPHIO: ['grafcetIO', (o) => { const r = {}; for (let i = 1; i <= 8; i++) { r['in' + i] = String(o.params['IN' + i] || '').trim(); r['out' + i] = String(o.params['OUT' + i] || '').trim(); } return r; }],
    SwitchD: ['entradaDigital'], OutputQD1: ['saidaDigital'],
    BufferD: ['marcador', (o) => ({ inicial: String(o.params.INIT).toLowerCase() === 'true' })],
    SourceTrueD: ['nivelDigital', () => ({ nivel: 'alto' })], SourceFalseD: ['nivelDigital', () => ({ nivel: 'baixo' })],
    AndD1: ['blocoDigital', () => ({ funcao: 'E' })], NandD1: ['blocoDigital', () => ({ funcao: 'NE' })],
    AndRampD1: ['blocoDigital', () => ({ funcao: 'Eborda' })], NandRampD1: ['blocoDigital', () => ({ funcao: 'NEborda' })],
    OrD1: ['blocoDigital', () => ({ funcao: 'OU' })], NorD1: ['blocoDigital', () => ({ funcao: 'NOU' })],
    XorD1: ['blocoDigital', () => ({ funcao: 'XOU' })], NotD1: ['blocoDigital', () => ({ funcao: 'NAO' })],
    SwitchOnDelayD1: ['blocoDigital', (o) => ({ funcao: 'ton', tempo: num(o, 'DELAY_TIME', 30) / 10 })],
    SwitchOffDelayD1: ['blocoDigital', (o) => ({ funcao: 'tof', tempo: num(o, 'DELAY_TIME', 30) / 10 })],
    SwitchOnAndOffDelayD1: ['blocoDigital', (o) => ({ funcao: 'tonof', tempoLiga: num(o, 'TH', 30) / 10, tempoDesliga: num(o, 'TL', 60) / 10 })],
    SwitchSaveOnDelayD1: ['blocoDigital', (o) => ({ funcao: 'tonr', tempo: num(o, 'DELAY_TIME', 30) / 10 })],
    SelfMaintainingRelayD1: ['blocoDigital', () => ({ funcao: 'autoRetencao' })],
    ImpulseRelayD1: ['blocoDigital', () => ({ funcao: 'releImpulso' })],
    WipingRelayD1: ['blocoDigital', (o) => ({ funcao: 'relePulso', tempo: num(o, 'DELAY_TIME', 30) / 10 })],
    EdgeWipingRelayD1: ['blocoDigital', (o) => ({ funcao: 'relePulsoBorda', tempo: num(o, 'DELAY_TIME', 30) / 10 })],
    TimeSwitchD: ['blocoDigital', (o) => {
      const m = num(o, 'BITMASK', 7);
      return { funcao: 'relogio', tempoLiga: num(o, 'TH', 100) / 10, tempoDesliga: num(o, 'TL', 300) / 10, repeticao: num(o, 'DELAY_TIME', 600) / 10, liga: !!(m & 1), desliga: !!(m & 2), repetir: !!(m & 4) };
    }],
    ForAndBackCounterD1: ['blocoDigital', (o) => ({ funcao: 'ctud', valor: num(o, 'N', 5) })],
    ImpulseGeneratorD1: ['blocoDigital', (o) => ({ funcao: 'geradorClock', tempo: num(o, 'DELAY_TIME', 5) / 10 })],
    AsynchronousImpulseGeneratorD1: ['blocoDigital', (o) => ({ funcao: 'geradorPulsos', tempoPulso: num(o, 'TH', 30) / 10, tempoPausa: num(o, 'TL', 10) / 10 })],
    FrequencySwitchD1: ['blocoDigital', (o) => ({ funcao: 'limiarFrequencia', janela: num(o, 'DELAY_TIME', 50) / 10, fLiga: num(o, 'TH', 6), fDesliga: num(o, 'TL', 2) })],
    LogoBox: ['moduloDigital', () => ({ entradas: '8' })], LogoBox2: ['moduloDigital', () => ({ entradas: '16' })],
    // analógico e controle
    Generator: ['geradorFuncoes', (o) => ({ funcao: ['quadrada', 'senoidal', 'triangular', 'constante'][num(o, 'FUNCTION', 1)] || 'senoidal', frequencia: num(o, 'FREQ', 1), amplitude: num(o, 'AMP', 5), offset: num(o, 'YOFFSET', 0) })],
    SetpointCard: ['cartaoValores', (o) => {
      const r = { modo: ['tempo', 'tempo', 'direto', 'externo'][num(o, 'FUNCTION', 1)] || 'tempo', quantidade: num(o, 'WMAX', 1), tempo: num(o, 'T', 1) };
      for (let i = 1; i <= 8; i++) r['w' + i] = num(o, 'W' + i, 0);
      for (let i = 1; i <= 4; i++) r['r' + i] = num(o, 'R' + i, 0);
      return r;
    }],
    DispEncProp: ['transdutorPosicao', (o) => ({ vMin: num(o, 'POT_MIN', 0), vMax: num(o, 'POT_MAX', 10), marca: String(o.params.label || '').trim() })],
    ESenseProp: ['sensorAnalogico', () => ({ grandeza: 'pressao' })], ESensePropQ: ['sensorAnalogico', () => ({ grandeza: 'vazao' })],
    Comparator: ['comparador', (o) => ({ ajuste: num(o, 'VS', 5), histerese: num(o, 'HYST', 1) })],
    LoopControllerPID: ['controladorPID', (o) => ({ kp: num(o, 'KP', 1), ki: num(o, 'KI', 0), kd: num(o, 'KD', 0), offset: num(o, 'KO', 0), saida: num(o, 'OUTPUT_MODE', 0) === 1 ? 'positiva' : 'simetrica' })],
    LoopController: ['controladorEstado', (o) => ({ kx: num(o, 'K1', 1), kv: num(o, 'K2', 0), ka: num(o, 'K3', 0), ganho: num(o, 'KG', 1), offset: num(o, 'KO', 0), saida: num(o, 'OUTPUT_MODE', 0) === 1 ? 'positiva' : 'simetrica' })],
    VSolProp: ['solenoideProporcional'],
    PropAmplifier1Ch: ['amplificadorProporcional', (o) => ({ canais: '1', salto: num(o, 'I_JUMP', 0) })],
    PropAmplifier2Ch: ['amplificadorProporcional', (o) => ({ canais: '2', salto: num(o, 'I_JUMP', 0) })],
    PropValveH: ['valvulaProporcional', (o) => ({ vias: '4', solenoides: '1', resistencia: num(o, 'NN_FLOW', 1.4) / 10, vazamento: num(o, 'GLEAK', 0), sobreposicao: num(o, 'LAP', 0), entalhe: num(o, 'NOTCH_TYPE', 1) === 2 ? 'V' : 'linear' })],
    PropValve3H: ['valvulaProporcional', (o) => ({ vias: '4', solenoides: '2', resistencia: num(o, 'NN_FLOW', 3.2) / 10, vazamento: num(o, 'GLEAK', 0), sobreposicao: num(o, 'LAP', 0), entalhe: num(o, 'NOTCH_TYPE', 1) === 2 ? 'V' : 'linear' })],
    PropValve: ['valvulaProporcional', (o) => ({ vias: '5', solenoides: '1', vazaoNominal: num(o, 'NN_FLOW', 773) })],
    PropValve2H: ['estrangulProporcional', (o) => ({ resistencia: num(o, 'NN_FLOW', 0.1) / 10, vazamento: num(o, 'GLEAK', 0) })],
    PressureReliefValvePropH: ['limitadoraProporcional', (o) => ({ forma: 'direta', pMin: num(o, 'PNOM_MIN', 0), pMax: num(o, 'PNOM_MAX', 100) })],
    PressureReliefValvePropPilotOperatedH: ['limitadoraProporcional', (o) => ({ forma: 'preOperada', pMin: num(o, 'PNOM_MIN', 0), pMax: num(o, 'PNOM_MAX', 100) })],
    PressureReducingValvePropPilotOperatedH: ['redutoraProporcional', (o) => ({ pMin: num(o, 'PNOM_MIN', 0), pMax: num(o, 'PNOM_MAX', 100) })],
    DisplacementPumpPropH: ['bombaProporcional', (o) => ({ rotacao: num(o, 'RPM', 1320), cilindrada: num(o, 'DISPLACEMENT', 0.0016) * 1000, pressaoMax: num(o, 'PMAX', 60) })],
    PressSensePropH: ['sensorPressaoAnalog', (o) => ({ pMin: num(o, 'PMIN', 0), pMax: num(o, 'PMAX', 100) })],
    PressSenseProp: ['sensorPressaoAnalog', (o) => ({ pMin: num(o, 'PMIN', 0), pMax: num(o, 'PMAX', 10) })],
    FlowSensePropH: ['sensorVazaoAnalog', (o) => ({ qMin: num(o, 'QMIN', 0), qMax: num(o, 'QMAX', 10) })],
    FlowSenseProp: ['sensorVazaoAnalog', (o) => ({ qMin: num(o, 'QMIN', 0), qMax: num(o, 'QMAX', 1000) })],
    // entradas e saídas externas (sem o equipamento: bits na tela) e distribuidor multipolar
    DDEInput: ['easyport', (o) => ({ sentido: 'entrada', porta: String(o.params.OPC_ITEM || o.params.user_name || '').trim() })],
    DDEOutput: ['easyport', (o) => ({ sentido: 'saida', porta: String(o.params.OPC_ITEM || o.params.user_name || '').trim() })],
    Multi_IO: ['universalIO'], MultiPin: ['distribuidor'],
    // válvulas prontas da biblioteca antiga antiga
    V15: V('2', '2', { normal: 'NF', esq: 'came', molaDir: true, molaEsq: false }),
    V22: V('2', '2', { normal: 'NA', esq: 'came', molaDir: true, molaEsq: false }),
    V14: V('3', '2', { normal: 'NF', esq: 'alavanca', molaDir: true, molaEsq: false }),
    V12: V('4', '2', { esq: 'alavanca', molaDir: true, molaEsq: false }),
    V13: V('4', '2', { esq: 'alavanca', molaDir: true, molaEsq: false, invertida: true }),
    V19: V('4', '3', Object.assign({ centro: 'flutuante' }, A43)),
    V10: V('4', '3', Object.assign({ centro: 'flutuante', invertida: true }, A43)),
    V20: V('4', '3', Object.assign({ centro: 'tandem' }, A43)),
    V11: V('4', '3', Object.assign({ centro: 'tandem', invertida: true }, A43)),
    V9: V('4', '3', Object.assign({ centro: 'fechado' }, A43)),
    V21: V('4', '3', Object.assign({ centro: 'fechado', invertida: true }, A43)),
    V18: V('4', '2', { esq: 'solenoide', molaDir: true, molaEsq: false }),
    V5: V('4', '2', { esq: 'solenoide', molaDir: true, molaEsq: false, invertida: true }),
    V6: V('4', '3', Object.assign({ centro: 'flutuante' }, S43)),
    V7: V('4', '3', Object.assign({ centro: 'flutuante', invertida: true }, S43)),
    V1: V('4', '3', Object.assign({ centro: 'tandem' }, S43)),
    V2: V('4', '3', Object.assign({ centro: 'tandem', invertida: true }, S43)),
    V3: V('4', '3', Object.assign({ centro: 'fechado' }, S43)),
    V4: V('4', '3', Object.assign({ centro: 'fechado', invertida: true }, S43)),
  };

  /** Elemento GRAFCET (GRAPHRECT, graph_type 1 etapa, 2 ação, 3 transição; mod_flag em bits). */
  function grafcetDe(o) {
    const g = num(o, 'graph_type', 0), f = num(o, 'mod_flag', 0), t = (k) => (typeof o.params[k] === 'string' ? o.params[k].trim() : '');
    if (g === 1) {
      // 1 inicial, 16 envolvente, 32 macroetapa, 256 entrada e 512 saída de macroetapa
      const tipo = f & 16 ? (f & 1 ? 'envolventeInicial' : 'envolvente') : f & 256 ? 'entradaMacro' : f & 512 ? 'saidaMacro' : f & 32 ? 'macro' : f & 1 ? 'inicial' : 'normal';
      return ['etapa', { nome: t('NAME'), tipo, envolvidas: t('ENCLOSED_STEPS') }];
    }
    if (g === 3) return ['transicao', { condicao: t('COND') || '1', nome: t('NAME'), descricao: t('COND_DESCR'), mostrarDescricao: !!(f & 4096), destino: t('LINK') }];
    if (g === 2) {
      // 1 forçamento, 2 na ativação, 4 na desativação, 8 no evento, 16 no disparo; senão contínua (2048, +64 com condição)
      const tipo = f & 1 ? 'forcamento' : f & 2 ? 'ativacao' : f & 4 ? 'desativacao' : f & 8 ? 'evento' : f & 16 ? 'disparo' : 'continua';
      return ['acao', { tipo, variavel: t('VAR'), atribuicao: t('ACTION'), condicao: t('COND'), parcial: t('ACTION_SUB_GRAPH'), etapas: t('ACTION_STEPS') }];
    }
    return null;
  }

  /** Cilindro do .ct (CylH3, zyl1 …): áreas em cm², curso em mm. */
  function cilindro(o) {
    const sa = /SA|Single|einfach/i.test(String(o.params.MoName || o.params.description || ''));
    const Ak = num(o, 'A_K', 2.01062), Ar = num(o, 'A_R', 1.22522);
    const props = { curso: num(o, 'HUB', 200), posInicial: num(o, 'S', 0), diamPistao: diam(Ak), diamHaste: diam(Math.max(0, Ak - Ar)), massa: num(o, 'MASS', 0), carga: num(o, 'F', 0) };
    if (o.params.DAMPING_L || o.params.DAMPING_R) props.amortecimento = o.params.DAMPING_ADJ_L || o.params.DAMPING_ADJ_R ? 'ajustavel' : 'fixo';
    return [sa ? 'cilindroSA' : 'cilindroDA', props];
  }

  /* =============================================================
   * Conversão
   * ============================================================= */
  const ESCALA = 10 / 24576; // mm por unidade
  const FLUIDO = /^(H|P|E|D|G)Connection$/; // conexões ligadas por fios: H hidráulica, P pneumática, E elétrica, D digital, G GRAFCET

  /** Ordem das conexões de fluido da válvula configurável (a mesma disposição da nossa). */
  const ORDEM_VALVULA = { 2: ['A', 'P', 'X', 'Y'], 3: ['A', 'P', 'T', 'X', 'Y'], 4: ['A', 'B', 'P', 'T', 'X', 'Y'], 5: ['A', 'B', 'S', 'P', 'R', 'X', 'Y'] }; // 5 vias: 4, 2 em cima; 5, 1, 3 embaixo; 14 e 12

  /** Ordem das conexões de fluido de outros tipos do .ct: o 1º é a entrada. */
  const ORDEM_TIPO = {
    magnet5: ['A1', 'A2', 'R1', 'R2'], // contador: bobina de contagem à esquerda, reposição à direita
    StartingCurrentLimiter: ['V24', 'OUT', 'IN', 'ZERO'], // descrições das conexões: 24V, OUT, IN, 0V
    SwitchD: ['E', 'Q', 'V24', 'ZERO'], OutputQD1: ['I', 'Q', 'A', 'V24', 'ZERO'], BufferD: ['I', 'Q'], SourceTrueD: ['Q'], SourceFalseD: ['Q'],
    AndD1: ['I1', 'I2', 'I3', 'Q'], NandD1: ['I1', 'I2', 'I3', 'Q'], AndRampD1: ['I1', 'I2', 'I3', 'Q'], NandRampD1: ['I1', 'I2', 'I3', 'Q'],
    OrD1: ['I1', 'I2', 'I3', 'Q'], NorD1: ['I1', 'I2', 'I3', 'Q'], XorD1: ['I1', 'I2', 'Q'], NotD1: ['I1', 'Q'],
    SwitchOnDelayD1: ['Trg', 'Q'], SwitchOffDelayD1: ['Trg', 'R', 'Q'], SwitchOnAndOffDelayD1: ['Trg', 'Q'], SwitchSaveOnDelayD1: ['Trg', 'R', 'Q'],
    SelfMaintainingRelayD1: ['S', 'R', 'Q'], ImpulseRelayD1: ['Trg', 'R', 'Q'], WipingRelayD1: ['Trg', 'Q'], EdgeWipingRelayD1: ['Trg', 'Q'],
    TimeSwitchD: ['Q'], ForAndBackCounterD1: ['R', 'Cnt', 'Dir', 'Q'], ImpulseGeneratorD1: ['En', 'Q'], AsynchronousImpulseGeneratorD1: ['En', 'Inv', 'Q'],
    FrequencySwitchD1: ['Fre', 'Q'],
    Generator: ['S'], SetpointCard: ['I1', 'I2', 'I3', 'W', 'V24', 'ZERO'], DispEncProp: ['V24', 'ZERO', 'S'], ESenseProp: ['V24', 'ZERO', 'S'], ESensePropQ: ['V24', 'ZERO', 'S'],
    Comparator: ['V24', 'ZERO', 'U'], LoopController: ['V24', 'ZERO', 'W', 'X', 'Y'], LoopControllerPID: ['V24', 'ZERO', 'W', 'X', 'Y'], VSolProp: ['V24', 'ZERO', 'C'],
    PropAmplifier1Ch: ['V24', 'ZERO', 'U'], PropAmplifier2Ch: ['V24', 'ZERO', 'U'],
    PropValveH: ['A', 'B', 'P', 'T'], PropValve3H: ['A', 'B', 'P', 'T'], PropValve: ['A', 'B', 'S', 'P', 'R'], PropValve2H: ['A', 'B'],
    PressureReliefValvePropH: ['P', 'T'], PressureReliefValvePropPilotOperatedH: ['P', 'T', 'Y'], PressureReducingValvePropPilotOperatedH: ['A', 'P', 'Y'],
    DisplacementPumpPropH: ['P', 'T'], FlowSensePropH: ['A', 'B'], FlowSenseProp: ['A', 'B'],
    DDEInput: ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'], DDEOutput: ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'], Multi_IO: ['A'], MultiPin: ['A'],
    GRAPHRECT_1: ['E', 'S', 'A', 'E', 'S', 'A', 'A'], GRAPHRECT_3: ['E', 'S', 'S'], // conexões a mais (etapa com 7, transição com 3) vão para o lado mais próximo do mesmo tipo
    GRAPHRECT_2: ['E', 'E', 'S', 'E'], // ação: embaixo, em cima, direita, esquerda
    GRAPHIO: ['IN1', 'IN2', 'IN3', 'IN4', 'IN5', 'IN6', 'IN7', 'IN8', 'OUT1', 'OUT2', 'OUT3', 'OUT4', 'OUT5', 'OUT6', 'OUT7', 'OUT8'],
    LWechsler: ['A', 'B', 'A2', 'B2'], // botoeira ladder: NA em cima, NF embaixo
    LSchliesser: ['A', 'B'], LOeffner: ['A', 'B'], LRelaisSchliesser: ['A', 'B'], LRelaisOeffner: ['A', 'B'],
    LSpule: ['A1', 'A2'], LRelaismagnet: ['A1', 'A2'], LRelaismagnet_anzver: ['A1', 'A2'], LRelaismagnet_abfver: ['A1', 'A2'],
    E_P010: ['A1', 'A2', 'R1', 'R2'],
    // módulos sequenciadores: C1 A, C2/C3 Yn/Yn+1, C4/C5 P, C6/C7 Zn/Zn+1, C8/C9 L, C10 X
    // seqüenciador de 12 passos: 0–11 A1–A12 em cima, 12–23 X1–X12 embaixo, 24–27 P, MAN, AUTO, L à esquerda
    QuickStepper: [...Array.from({ length: 12 }, (_, i) => 'A' + (i + 1)), ...Array.from({ length: 12 }, (_, i) => 'X' + (i + 1)), 'P', 'MAN', 'AUTO', 'L'],
    PG1: ['A', 'Y', 'Y2', 'P', 'P2', 'Z', 'Z2', 'L', 'L2', 'X'], PG2: ['A', 'Y', 'Y2', 'P', 'P2', 'Z', 'Z2', 'L', 'L2', 'X'],
    dbv: ['P', 'T'], dbvvor: ['P', 'T'], drv: ['A', 'P', 'T'], PressureReducingValveAdjustableH: ['P', 'A'],
    rsvfed: ['B', 'A'], CheckValveH: ['B', 'A'], rsve: ['B', 'A', 'X'], // retenção: a 1ª conexão é a saída
    CheckValvePilotOperatedH: ['B', 'A', 'X'], CheckValvePilotOperatedSpringLoadedH: ['B', 'A', 'X'],
    srv: ['A', 'B'], drorueck: ['A', 'B'], absperr: ['A', 'B'], drossel: ['A', 'B'], FILTER: ['A', 'B'],
    duflu: ['A', 'B'], FlowmeterH: ['A', 'B'], motor: ['A', 'B'], Ag1: ['P', 'T'], Ag2: ['P', 'T', 'T'], // Ag2: o 2º retorno vai ao mesmo T
    PVS4: ['A', 'B'], DV_P1: ['A', 'B'], PVP1: ['P', 'A'], speicher: ['P', 'T'],
  };

  /** O par de cada conexão vem da ordem; giro (e espelhamento, se não vier dado) são os que melhor casam as posições. */
  function encaixarPorOrdem(tipo, props, conexoesFS, ordem, espH) {
    const c0 = { id: 'tmp', tipo, x: 0, y: 0, rot: 0, espH: false, espV: false, props: Object.assign(FW.biblioteca.propsPadrao(tipo), props) };
    let melhor = null;
    const giros = [0, 90, 180, 270].flatMap((rot) => (espH === null ? [{ rot, espH: false }, { rot, espH: true }] : [{ rot, espH }]));
    for (const { rot, espH: eh } of giros) {
      const c = Object.assign({}, c0, { rot, espH: eh });
      const portas = FW.geo.portas(c);
      const pares = [];
      conexoesFS.forEach((k, i) => { const p = portas.find((q) => q.id === ordem[i]); if (p) pares.push([k, p]); });
      if (!pares.length) continue;
      const mf = [0, 1].map((e) => pares.reduce((s, [k]) => s + k.centro[e] * ESCALA, 0) / pares.length);
      const mn = [0, 1].map((e) => pares.reduce((s, [, p]) => s + (e ? p.y : p.x), 0) / pares.length);
      const custo = pares.reduce((s, [k, p]) => s + Math.hypot(k.centro[0] * ESCALA - mf[0] - (p.x - mn[0]), k.centro[1] * ESCALA - mf[1] - (p.y - mn[1])), 0);
      if (!melhor || custo < melhor.custo - 1e-6) {
        const cx = FW.geo.caixa(c);
        melhor = { custo, t: { rot, espH: eh }, par: conexoesFS.map((k, i) => (portas.some((q) => q.id === ordem[i]) ? ordem[i] : null)), meio: [(cx[0] + cx[2]) / 2, (cx[1] + cx[3]) / 2] };
      }
    }
    return melhor;
  }

  /** Escolhe giro e espelhamento que casam as conexões do .ct com as nossas; devolve também o par de cada uma. */
  function encaixar(tipo, props, conexoesFS, centroFS, transfBase, tipoFS) {
    if (tipo === 'valvula' && ORDEM_VALVULA[Number(props.vias)] && transfBase) {
      const r = encaixarPorOrdem(tipo, props, conexoesFS, ORDEM_VALVULA[Number(props.vias)], transfBase.espH);
      if (r) return r;
    }
    const ordem = ORDEM_TIPO[tipoFS] || (/^(CylH\d*|zyl1|Cyl\w*|Zylinder\w*)$/.test(tipoFS || '') ? ['A', 'B'] : null);
    if (ordem && tipo !== 'valvula') {
      const r = encaixarPorOrdem(tipo, props, conexoesFS, ordem, null);
      if (r) return r;
    }
    const c0 = { id: 'tmp', tipo, x: 0, y: 0, rot: 0, espH: false, espV: false, props: Object.assign(FW.biblioteca.propsPadrao(tipo), props) };
    const normal = (lista) => {
      const m = Math.max(1e-9, ...lista.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
      return lista.map((p) => [p[0] / m, p[1] / m]);
    };
    const fs = normal(conexoesFS.map((k) => [k.centro[0] - centroFS[0], k.centro[1] - centroFS[1]]));
    let melhor = null;
    // válvula: o espelhamento vem do código; o giro (e, nos outros, o espelhamento) é o que melhor casa as conexões
    const giros = [0, 90, 180, 270].flatMap((rot) => (transfBase ? [{ rot, espH: transfBase.espH }] : [{ rot, espH: false }, { rot, espH: true }]));
    for (const t of giros) {
      const c = Object.assign({}, c0, t);
      const portas = FW.geo.portas(c);
      const cx = FW.geo.caixa(c);
      const meio = [(cx[0] + cx[2]) / 2, (cx[1] + cx[3]) / 2];
      const nossas = normal(portas.map((p) => [p.x - meio[0], p.y - meio[1]]));
      const usadas = new Set();
      let custo = 0;
      const par = [];
      fs.forEach((f, i) => {
        let bi = -1, bd = Infinity;
        nossas.forEach((q, j) => {
          if (usadas.has(j)) return;
          const dd = Math.hypot(q[0] - f[0], q[1] - f[1]);
          if (dd < bd) { bd = dd; bi = j; }
        });
        if (bi >= 0) { usadas.add(bi); par[i] = portas[bi].id; custo += bd; } else { par[i] = null; custo += 2; }
      });
      if (!melhor || custo < melhor.custo - 1e-6) melhor = { custo, t, par, meio };
    }
    return melhor;
  }

  /** Converte o circuito lido num documento do FluidWEB. */
  function converter(lido, edicao, nome) {
    const ignorados = {};
    const avisos = [];
    const comps = [];
    const portaDe = new Map(); // conexão do .ct → {c, p}
    const ign = (t) => { ignorados[t] = (ignorados[t] || 0) + 1; };
    const codigos = {}; // OBJ HWV_4 <código> do cabeçalho, pela ordem
    for (const l of lido.cabecalho) {
      const m = /^OBJ ((?:H|P)?WV_\d) (\S+)/.exec(l);
      if (m) (codigos[m[1]] = codigos[m[1]] || []).push(m[2]);
    }
    const usosCodigo = {};
    let id = 0;
    const reguas = []; // R2 (regra de distância): marcas do cilindro mais próximo
    const cilindros = []; // [componente, centro]
    const juncoesE = new Set();
    const juncoesD = new Set();
    const juncoesG = new Set();
    const sem0V = new Set(); // fio de 0 V dos sensores de 3 fios: o sensor vira contato NA, esse fio fica de fora de propósito
    for (const o of lido.objetos) {
      if (o.tipo === 'R2' || o.tipo === 'R_SCHALT') { reguas.push(o); continue; }
      const fluidas = o.conexoes.filter((k) => FLUIDO.test(k.tipo));
      let grafo = null, tipoFS = o.tipo;
      if (o.tipo === 'GRAPHRECT') {
        const g = num(o, 'graph_type', 0);
        const w = (o.caixa[2] - o.caixa[0]) * ESCALA, h = (o.caixa[3] - o.caixa[1]) * ESCALA;
        const cen = [((o.caixa[0] + o.caixa[2]) / 2) * ESCALA, ((o.caixa[1] + o.caixa[3]) / 2) * ESCALA];
        if (g === 5) {
          const larg = Math.max(20, Math.round(w / 2.5) * 2.5), alt = Math.max(20, Math.round(h / 2.5) * 2.5);
          comps.push({ id: 'c-ct' + (id++), tipo: 'grafcetParcial', rot: 0, espH: false, espV: false, des: '', props: { nome: String(o.params.NAME || '').trim(), largura: larg, altura: alt },
            x: 0, y: 0, _centro: cen, _meio: [larg / 2, alt / 2], _oid: o.id, _pai: o.pai });
          continue;
        }
        if (g === 4) {
          // barra: um ponto a cada 5 mm; cada conexão do .ct vai para o ponto mais próximo
          const ramos = Math.max(2, Math.min(12, Math.round(w / 10)));
          const c = { id: 'c-ct' + (id++), tipo: 'sincronizacao', rot: 0, espH: false, espV: false, des: '', props: { ramos },
            x: 0, y: 0, _centro: cen, _meio: [(10 * (ramos - 1) + 10) / 2, 0], _oid: o.id, _pai: o.pai };
          comps.push(c);
          const esq = o.caixa[0];
          fluidas.forEach((k) => {
            const i = Math.max(0, Math.min(2 * ramos - 2, Math.round(((k.centro[0] - esq) * ESCALA - 5) / 5)));
            portaDe.set(k, { c: c.id, p: 'P' + (i + 1) });
          });
          continue;
        }
        grafo = grafcetDe(o);
        if (!grafo) continue;
        tipoFS = 'GRAPHRECT_' + g;
      }
      if (!fluidas.length && ['text', 'CAD_RECT', 'CAD_ELLIPSE', 'BITMAP', 'PART_LIST', 'TERM_DIAG', 'MultiPin'].includes(o.tipo) || (o.tipo === 'GRAPHRECT' && !num(o, 'graph_type', 0))) {
        const w = Math.max(2, (o.caixa[2] - o.caixa[0]) * ESCALA), h = Math.max(2, (o.caixa[3] - o.caixa[1]) * ESCALA);
        const cen = [((o.caixa[0] + o.caixa[2]) / 2) * ESCALA, ((o.caixa[1] + o.caixa[3]) / 2) * ESCALA];
        let t = null, pr = {};
        if (o.tipo === 'text') {
          const txt = typeof o.params.text === 'string' ? o.params.text : '';
          if (!txt.trim()) continue;
          const cor = Number(o.params.color) || 0; // COLORREF (0x00BBGGRR)
          const hex = '#' + [cor & 255, (cor >> 8) & 255, (cor >> 16) & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
          t = 'texto'; pr = { texto: txt.replace(/\\n/g, '\n'), tam: Math.max(1.5, Math.round((Number(o.params.height) || 16) * 0.18 * 2) / 2), negrito: !!((Number(o.params.style) || 0) & 2), cor: hex };
        } else if (o.tipo === 'CAD_ELLIPSE') { t = 'elipse'; pr = { larg: Math.round(w), alt: Math.round(h) }; }
        else if (o.tipo === 'BITMAP') { t = 'imagem'; pr = { larg: Math.round(w), alt: Math.round(h), borda: true }; }
        else if (o.tipo === 'PART_LIST') t = 'listaPecas';
        else if (o.tipo === 'TERM_DIAG') t = 'listaBornes';
        else { t = 'retangulo'; pr = { larg: Math.round(w), alt: Math.round(h) }; }
        if (!FW.biblioteca.def(t)) { ign(o.tipo); continue; }
        const c = { id: 'c-ct' + (id++), tipo: t, rot: 0, espH: false, espV: false, des: '', props: Object.assign(FW.biblioteca.propsPadrao(t), pr), x: 0, y: 0, _centro: cen, _oid: o.id, _pai: o.pai, _textoDe: o.tipo === 'text' ? o : undefined };
        const cx = FW.biblioteca.def(t).caixa(c);
        c._meio = [cx[0] + cx[2] / 2, cx[1] + cx[3] / 2];
        comps.push(c);
        continue;
      }
      if (!fluidas.length && o.tipo !== 'HTriconnection') { if (!/^(text|group|GRAPHRECT|DIAGRAM|CAD_RECT|DXF|PART_LIST|TERM_DIAG)$/.test(o.tipo)) ign(o.tipo); continue; }
      let tipo, props = {}, espH = null;
      const wv = /^(?:H|P)?WV_(\d)$/.exec(o.tipo) || (/^PVW(M|PV)_DXF$/.test(o.tipo) && (typeof o.params.CV_ID === 'string' || typeof o.params.VALUECLASS === 'string') ? [o.tipo] : null);
      if (wv) {
        // cada objeto usa um código do cabeçalho; objetos iguais repetem o código na mesma ordem
        const lista = codigos[o.tipo] || [];
        const k = usosCodigo[o.tipo] || 0;
        usosCodigo[o.tipo] = k + 1;
        // o código da própria válvula (CV_ID) vale mais; o cabeçalho só lista os códigos diferentes
        const cod = typeof o.params.CV_ID === 'string' && o.params.CV_ID && o.params.CV_ID !== 'X' ? o.params.CV_ID : lista.length ? lista[Math.min(k, lista.length - 1)] : null;
        let v = cod && valvulaDeCodigo(cod, edicao, o.params);
        if (!v) { const c2 = codigoDeParametros(o.params); v = c2 && valvulaDeCodigo(c2, edicao, o.params); }
        if (!v) { ign(o.tipo); continue; }
        tipo = 'valvula'; props = v.props; espH = v.espH;
        if (v.avisos.length) avisos.push(o.tipo);
      } else if (/^(CylH\d*|zyl1|PAL[123]|Cyl\w*|Zylinder\w*)$/.test(o.tipo)) {
        [tipo, props] = cilindro(o);
      } else if (grafo) {
        [tipo, props] = grafo;
      } else if (MAPA[o.tipo]) {
        tipo = MAPA[o.tipo][0];
        props = MAPA[o.tipo][1] ? MAPA[o.tipo][1](o) : {};
      } else { ign(o.tipo); continue; }
      if (!FW.biblioteca.def(tipo) || !FW.biblioteca.def(tipo).edicoes.includes(edicao)) { ign(o.tipo); continue; }
      // vazão nominal normal (pneumática): NN_FLOW em l/min, quando o componente tem esse parâmetro
      if (typeof o.params.NN_FLOW === 'number' && FW.biblioteca.def(tipo).props.some((q) => q.chave === 'vazaoNominal')) props = Object.assign({}, props, { vazaoNominal: o.params.NN_FLOW });
      const centro = [(o.caixa[0] + o.caixa[2]) / 2, (o.caixa[1] + o.caixa[3]) / 2];
      // módulo digital: as conexões vêm com rótulo (I0…I15, Q0…Q15, LB+24Vx, LB0Vx)
      if (tipo === 'moduloDigital') {
        const par = fluidas.map((k) => {
          const lb = String(k.params.label || '');
          let m = /^([IQ])(\d+)$/.exec(lb);
          if (m) return m[1] + (Number(m[2]) + 1);
          return /24V/.test(lb) ? 'V24' : /0V/.test(lb) ? 'ZERO' : null;
        });
        const c = { id: 'c-ct' + (id++), tipo, rot: 0, espH: false, espV: false, des: '', props: Object.assign(FW.biblioteca.propsPadrao(tipo), props, { circuito: { componentes: [], linhas: [] } }),
          x: 0, y: 0, _centro: [centro[0] * ESCALA, centro[1] * ESCALA], _meio: [(o.params.LogoBox2 ? 85 : 45) / 2 - 2.5, 15], _oid: o.id, _pai: o.pai };
        const cx = FW.geo.caixa(Object.assign({}, c, { x: 0, y: 0 }));
        c._meio = [(cx[0] + cx[2]) / 2, (cx[1] + cx[3]) / 2];
        comps.push(c);
        fluidas.forEach((k, i) => { if (par[i]) portaDe.set(k, { c: c.id, p: par[i] }); });
        continue;
      }
      if (tipo === 'entradaDigital' || tipo === 'saidaDigital') {
        const lb = (fluidas.find((k) => /^[IQ]\d+$/.test(String(k.params.label || ''))) || {}).params;
        if (lb) { const m = /^([IQ])(\d+)$/.exec(lb.label); props = Object.assign({}, props, { _des: m[1] + (Number(m[2]) + 1) }); }
      }
      const sensor3 = /^(E_B00\d|sensor_(ind|kap|opt)|PressureSwitchE)$/.test(o.tipo) && fluidas.length === 3;
      const conexoes = tipo === 'juncao' ? fluidas.slice(0, 1) : sensor3 ? [fluidas[0], fluidas[2]] : fluidas;
      if (sensor3) sem0V.add(fluidas[1]);
      const enc = sensor3
        ? { t: { rot: 0, espH: false }, par: ['A', 'B'], meio: [0, 5] }
        : encaixar(tipo, props, conexoes, centro, espH === null ? null : { rot: 0, espH }, tipoFS);
      const c = {
        id: 'c-ct' + (id++), tipo, rot: enc.t.rot, espH: enc.t.espH, espV: false, des: '',
        props: Object.assign(FW.biblioteca.propsPadrao(tipo), props),
        x: 0, y: 0, _centro: [centro[0] * ESCALA, centro[1] * ESCALA], _meio: enc.meio, _o: o.id, _oid: o.id, _pai: o.pai,
      };
      if (c.props._des) { c.des = c.props._des; delete c.props._des; }
      if (typeof o.params.label === 'string' && o.params.label !== 'NA' && (['eletrica', 'analogico'].includes(FW.biblioteca.def(tipo).familia) || ['pressostato', 'sensorPressaoAnalog', 'sensorVazaoAnalog'].includes(tipo))) c.des = o.params.label;
      // componentes proporcionais: a marca vem da conexão do solenoide proporcional (UPA/UPE), à esquerda e à direita
      if (['valvulaProporcional', 'estrangulProporcional', 'limitadoraProporcional', 'redutoraProporcional', 'bombaProporcional'].includes(tipo)) {
        const ups = o.conexoes.filter((k) => /^UP[AE]Connection$/.test(k.tipo) && typeof k.params.label === 'string' && k.params.label.trim()).sort((a, b) => a.centro[0] - b.centro[0]);
        if (ups[0]) c.props.marca = ups[0].params.label.trim();
        if (ups[1]) c.props.marcaDir = ups[1].params.label.trim();
      }
      if (tipo === 'valvula') {
        // marca do solenoide (UE) e do acionamento mecânico (UM): o lado vem da posição da conexão
        for (const k of o.conexoes) {
          if (!/^U(E|M)Connection$/.test(k.tipo) || typeof k.params.label !== 'string') continue;
          if (!k.params.label.trim()) continue;
          // espelhada: esq/dir das props trocados
          let lado = (k.centro[0] < centro[0]) !== !!espH ? 'esq' : 'dir';
          const outro = lado === 'esq' ? 'dir' : 'esq';
          const eletr = (l) => /solenoide/.test(c.props[l] || '');
          if (k.tipo === 'UEConnection' && !eletr(lado) && eletr(outro)) lado = outro;
          c.props[lado === 'esq' ? 'marcaEsq' : 'marcaDir'] = k.params.label;
        }
      }
      if (/^cilindro/.test(tipo)) cilindros.push([c, centro]);
      if (o.tipo === 'ETriconnection') juncoesE.add(c.id);
      if (o.tipo === 'DTriconnection') juncoesD.add(c.id);
      if (o.tipo === 'GTriconnection') juncoesG.add(c.id);
      comps.push(c);
      if (tipo === 'juncao') fluidas.forEach((k) => portaDe.set(k, { c: c.id, p: 'J' }));
      else conexoes.forEach((k, i) => { if (enc.par[i]) portaDe.set(k, { c: c.id, p: enc.par[i] }); });
    }
    // régua de marcas (R2): "1S1=0; 1S2=200" no cilindro mais próximo
    for (const r of reguas) {
      const cr = [(r.caixa[0] + r.caixa[2]) / 2, (r.caixa[1] + r.caixa[3]) / 2];
      let alvo = null, dm = Infinity;
      for (const [c, ce] of cilindros) { const d = Math.hypot(ce[0] - cr[0], ce[1] - cr[1]); if (d < dm) { dm = d; alvo = c; } }
      if (!alvo) continue;
      const marcas = [];
      // até 10 linhas, com buracos (Grafcet18: label0 e label2); pos_l/pos_r = início e fim da faixa
      for (let i = 0; i < 10; i++) {
        const rot = r.params['label' + i], pos = r.params['pos' + i];
        if (typeof rot !== 'string' || !rot.trim() || typeof pos !== 'number') continue;
        // pos_l/pos_r são absolutos (ex.: pos 125, faixa 120..130); quando não cercam a posição
        // (a maioria dos arquivos traz 0 e 0 com pos 200), a marca é só o ponto pos
        let ini = typeof r.params['pos_l_' + i] === 'number' ? r.params['pos_l_' + i] : pos;
        let fim = typeof r.params['pos_r_' + i] === 'number' ? r.params['pos_r_' + i] : pos;
        if (pos < Math.min(ini, fim) || pos > Math.max(ini, fim)) ini = fim = pos;
        marcas.push(rot.trim() + '=' + Math.min(ini, fim) + (fim !== ini ? '..' + Math.max(ini, fim) : ''));
      }
      if (marcas.length) alvo.props.marcas = [alvo.props.marcas, marcas.join('; ')].filter(Boolean).join('; ');
    }
    // contato com marca: relé se há bobina com essa marca; senão pressostato ou fim de curso (marca do cilindro)
    const reles = new Set(comps.filter((c) => c.tipo === 'bobina' && c.props.funcao !== 'solenoide').map((c) => c.des));
    const pressos = new Set(comps.filter((c) => c.tipo === 'pressostato').map((c) => c.des));
    const fins = new Set();
    for (const c of comps) if (c.props.marcas) for (const m of FW.biblioteca.lerMarcas(c.props.marcas)) fins.add(m.rotulo);
    for (const c of comps) {
      if (c.tipo !== 'contato' || c.props.acionamento !== '?') continue;
      c.props.acionamento = reles.has(c.des) ? 'rele' : pressos.has(c.des) ? 'pressostato' : fins.has(c.des) ? 'fimCurso' : 'rele';
    }
    // fios: o ponto final de cada fio é o centro de outra conexão
    const todas = [];
    const folhaDe = new Map(); // conexão → folha (-1 = desenho; n = interior do módulo n)
    for (const o of lido.objetos) for (const k of o.conexoes) if (FLUIDO.test(k.tipo)) { todas.push(k); folhaDe.set(k, o.pai === undefined ? -1 : o.pai); }
    let folhaAtual = -1;
    const chave = (p) => folhaAtual + '|' + Math.round(p[0]) + ',' + Math.round(p[1]);
    const porCentro = new Map();
    for (const k of todas) { folhaAtual = folhaDe.get(k); const ch = chave(k.centro); if (!porCentro.has(ch)) porCentro.set(ch, []); porCentro.get(ch).push(k); }
    const linhas = [];
    const ja = new Set();
    let soltos = 0;
    const soltosPor = {};
    for (const k of todas) {
      if (!k.fios.length) continue;
      folhaAtual = folhaDe.get(k);
      // cada "L a b c d" é um segmento de (a − 5120, b − 5120) a (c + 5120, d + 5120), relativo ao centro da conexão
      const pts = [];
      for (const [a, b, c2, d] of k.fios) pts.push([a - 5120, b - 5120], [c2 + 5120, d + 5120]);
      let alvo = null;
      for (const p of pts) {
        if (Math.abs(p[0]) < 1 && Math.abs(p[1]) < 1) continue;
        const lista = porCentro.get(chave([k.centro[0] + p[0], k.centro[1] + p[1]]));
        if (lista) { alvo = lista.find((q) => q !== k) || null; if (alvo) break; }
      }
      // componentes encostados (módulos sequenciadores lado a lado): a conexão de outro componente no mesmo ponto
      if (!alvo) {
        const dono = portaDe.get(k);
        alvo = (porCentro.get(chave(k.centro)) || []).find((q) => q !== k && portaDe.get(q) && dono && portaDe.get(q).c !== dono.c) || null;
      }
      // módulo digital por fora: a conexão do bloco interno (rótulo I0/Q0…) não liga por fio a outra folha
      const a = portaDe.get(k), b = alvo && portaDe.get(alvo);
      if (!a || !b) {
        if (sem0V.has(k) || (alvo && sem0V.has(alvo))) continue;
        // fios do diagrama trajeto-passo / textos, ou elétrico encostado em pneumático: não são do circuito
        const donoT = (q) => { const o = lido.objetos.find((x) => x.conexoes.includes(q)); return o ? o.tipo : ''; };
        if (/^(DIAGRAM|text)$/.test(donoT(k)) || (alvo && (/^(DIAGRAM|text)$/.test(donoT(alvo)) || alvo.tipo[0] !== k.tipo[0]))) continue;
        soltos++;
        const dono = (q) => { const o = lido.objetos.find((x) => x.conexoes.includes(q)); return o ? o.tipo : '?'; };
        const ch = dono(k) + (a ? '' : '(sem par)') + ' → ' + (alvo ? dono(alvo) + (b ? '' : '(sem par)') : 'fim de linha');
        soltosPor[ch] = (soltosPor[ch] || 0) + 1;
        continue;
      }
      const ch = [a.c + a.p, b.c + b.p].sort().join('|');
      if (ja.has(ch) || (a.c === b.c && a.p === b.p)) continue;
      ja.add(ch);
      linhas.push({ id: 'l-ct' + linhas.length, a, b, tipo: 'trabalho' });
    }
    // identificação: o 1A1, 1V1, 1S1… é um texto solto perto do componente; vai para o mais próximo compatível
    const LETRA = {
      A: (c) => /^(cilindro|motor|oscilador|ventosa)/.test(c.tipo),
      V: (c) => ['direcionais', 'bloqueio', 'pressao'].includes(FW.biblioteca.def(c.tipo).familia),
      S: (c) => c.tipo === 'valvula' || c.tipo === 'sensorAr', B: (c) => c.tipo === 'valvula' || c.tipo === 'sensorAr',
    };
    const textos = lido.objetos.filter((o) => o.tipo === 'text' && typeof o.params.text === 'string' && /^\d{0,2}[A-Z]\d{0,2}$/.test(o.params.text.trim()));
    const pares = [];
    for (const o of textos) {
      const t = o.params.text.trim(), letra = t.replace(/\d/g, '');
      const ct = [((o.caixa[0] + o.caixa[2]) / 2) * ESCALA, ((o.caixa[1] + o.caixa[3]) / 2) * ESCALA];
      for (const c of comps) {
        const fam = FW.biblioteca.def(c.tipo).familia;
        if (c.des || ['eletrica', 'desenho', 'diagramas', 'grafcet', 'digital', 'analogico'].includes(fam) || c.tipo === 'juncao' || (LETRA[letra] && !LETRA[letra](c))) continue;
        const d = Math.hypot(c._centro[0] - ct[0], c._centro[1] - ct[1]);
        if (d < 35) pares.push([d, t, c, o]);
      }
    }
    pares.sort((a, b) => a[0] - b[0]);
    const usados = new Set();
    for (const [, t, c, o] of pares) if (!c.des && !usados.has(o)) { c.des = t; usados.add(o); }
    for (let i = comps.length - 1; i >= 0; i--) if (comps[i]._textoDe && usados.has(comps[i]._textoDe)) comps.splice(i, 1);
    for (const c of comps) delete c._textoDe;
    // diagramas de estado (DIAGRAM): os itens vêm nas linhas "DG <diagrama> <objeto> <cor>O<objeto>"
    const itensDG = {};
    for (const ln of lido.texto.split('\n')) {
      const m = /^DG (\d+) (\d+) (\d+)O/.exec(ln);
      if (m) (itensDG[m[1]] = itensDG[m[1]] || []).push({ o: Number(m[2]), cor: Number(m[3]) });
    }
    const CORES_DG = ['#1d4f91', '#c0392b', '#1e8449', '#7d3c98', '#b9770e', '#117a8b', '#111111'];
    for (const o of lido.objetos) {
      if (o.tipo !== 'DIAGRAM' || !FW.diagEstado) continue;
      const pr = o.params, d = FW.diagEstado.novo();
      for (const it of itensDG[o.id] || []) {
        const c = comps.find((q) => q._o === it.o);
        const g = c && FW.diagEstado.grandezas(c)[0];
        if (g) d.itens.push({ c: c.id, g, cor: CORES_DG[((it.cor - 3) % CORES_DG.length + CORES_DG.length) % CORES_DG.length] });
      }
      if (pr.diag_scroll_mode === true) { d.intervalo = 'ultimos'; d.ultimos = Number(pr.diag_scroll_range) || 10; }
      else if (Number(pr.diag_end) > Number(pr.diag_start || 0)) { d.intervalo = 'fixo'; d.ini = Number(pr.diag_start) || 0; d.fim = Number(pr.diag_end); }
      if (typeof pr.COLUMNS === 'number') { d.colDes = !!(pr.COLUMNS & 1); d.colNome = !!(pr.COLUMNS & 2); d.colGrandeza = !!(pr.COLUMNS & 4); }
      d.grossa = pr.THICKNESS === 1;
      const w = (o.caixa[2] - o.caixa[0]) * ESCALA, h = (o.caixa[3] - o.caixa[1]) * ESCALA;
      d.largura = Math.round(Math.max(80, Math.min(400, w)));
      d.altLinha = Math.round(Math.max(8, Math.min(40, (h - 6) / Math.max(1, d.itens.length))));
      const W = Math.max(d.largura, 0), H = 6 + Math.max(1, d.itens.length) * d.altLinha;
      comps.push({ id: 'c-ct' + (id++), tipo: 'diagramaEstado', rot: 0, espH: false, espV: false, des: '', props: { dados: d },
        x: 0, y: 0, _centro: [((o.caixa[0] + o.caixa[2]) / 2) * ESCALA, ((o.caixa[1] + o.caixa[3]) / 2) * ESCALA], _meio: [W / 2, H / 2] });
    }
    for (const c of comps) delete c._o;
    // interior dos módulos digitais: componentes com _pai = número do objeto do módulo
    const fora = new Set(comps.filter((c) => c._pai !== undefined && c._pai !== null).map((c) => c.id));
    for (const m of comps.filter((c) => c.tipo === 'moduloDigital')) {
      const dentro = comps.filter((c) => c._pai === m._oid);
      const ids = new Set(dentro.map((c) => c.id));
      let mx = Infinity, my = Infinity;
      for (const c of dentro) { mx = Math.min(mx, c._centro[0] - c._meio[0]); my = Math.min(my, c._centro[1] - c._meio[1]); }
      for (const c of dentro) {
        c.x = Math.round((c._centro[0] - mx + 20 - c._meio[0]) / FW.GRADE) * FW.GRADE;
        c.y = Math.round((c._centro[1] - my + 20 - c._meio[1]) / FW.GRADE) * FW.GRADE;
        delete c._centro; delete c._meio; delete c._oid; delete c._pai;
      }
      const lin = linhas.filter((l) => ids.has(l.a.c) && ids.has(l.b.c));
      for (const l of lin) l.tipo = juncoesE.has(l.a.c) || juncoesE.has(l.b.c) ? 'eletrica' : 'digital';
      m.props.circuito = { componentes: dentro, linhas: lin };
    }
    {
      for (let i = comps.length - 1; i >= 0; i--) if (fora.has(comps[i].id)) comps.splice(i, 1);
      for (let i = linhas.length - 1; i >= 0; i--) if (fora.has(linhas[i].a.c) || fora.has(linhas[i].b.c)) linhas.splice(i, 1);
      for (const c of comps) { delete c._oid; delete c._pai; }
    }
    // posiciona: a caixa do nosso símbolo centrada no centro do .ct, inserção na grade
    const g = FW.GRADE;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of comps) { minX = Math.min(minX, c._centro[0]); minY = Math.min(minY, c._centro[1]); maxX = Math.max(maxX, c._centro[0]); maxY = Math.max(maxY, c._centro[1]); }
    const larg = maxX - minX, alt = maxY - minY;
    // menor folha em que o circuito cabe (centros + ~30 mm dos símbolos; moldura 20/10 mm e carimbo de 30 mm embaixo):
    // A4 e A3 como antes, depois A2, A1 e A0 (paisagem ou retrato)
    let folha = null, W = 0, H = 0;
    for (const f of ['A4', 'A3', 'A2', 'A1', 'A0']) {
      for (const o of ['paisagem', 'retrato']) {
        const [a, b] = FW.FORMATOS[f];
        const [w, h] = o === 'retrato' ? [b, a] : [a, b];
        const cabe = f === 'A4' ? o === 'paisagem' && larg <= 230 && alt <= 150 : larg <= w - 60 && alt <= h - 80;
        if (cabe) { folha = { formato: f, orientacao: o }; W = w; H = h; break; }
      }
      if (folha) break;
    }
    if (!folha) { folha = { formato: 'A0', orientacao: 'paisagem' }; W = 1189; H = 841; }
    const dx = (20 + (W - 30)) / 2 - (minX + larg / 2), dy = (10 + (H - 50)) / 2 - (minY + alt / 2);
    for (const c of comps) {
      c.x = Math.round((c._centro[0] + dx - c._meio[0]) / g) * g;
      c.y = Math.round((c._centro[1] + dy - c._meio[1]) / g) * g;
      delete c._centro; delete c._meio;
    }
    // tipo da linha: pilotagem quando liga uma conexão de pilotagem
    const portaTipo = (r) => { const c = comps.find((q) => q.id === r.c); const p = c && FW.geo.porta(c, r.p); return p && p.tipo; };
    for (const l of linhas) if (portaTipo(l.a) === 'piloto' || portaTipo(l.b) === 'piloto') l.tipo = 'pilotagem';
    for (const l of linhas) if (portaTipo(l.a) === 'eletrica' || portaTipo(l.b) === 'eletrica' || juncoesE.has(l.a.c) || juncoesE.has(l.b.c)) l.tipo = 'eletrica';
    for (const l of linhas) if (portaTipo(l.a) === 'digital' || portaTipo(l.b) === 'digital' || juncoesD.has(l.a.c) || juncoesD.has(l.b.c)) l.tipo = 'digital';
    for (const l of linhas) if (portaTipo(l.a) === 'grafcet' || portaTipo(l.b) === 'grafcet' || juncoesG.has(l.a.c) || juncoesG.has(l.b.c)) l.tipo = 'grafcet';
    // conexões tampadas (ex_type EX1 / closed): bujão no nosso componente
    for (const o of lido.objetos) for (const k of o.conexoes) {
      if (!(k.params.closed === true || k.params.ex_type === 'EX1')) continue;
      const pd = portaDe.get(k);
      const c = pd && comps.find((q) => q.id === pd.c);
      if (c && pd.p !== 'J') (c.tampas = c.tampas || []).includes(pd.p) || c.tampas.push(pd.p);
    }
    // silenciador na conexão (ex_type EX3)
    for (const o of lido.objetos) for (const k of o.conexoes) {
      if (k.params.ex_type !== 'EX3') continue;
      const pd = portaDe.get(k);
      const c = pd && comps.find((q) => q.id === pd.c);
      if (c && pd.p !== 'J' && !(c.tampas || []).includes(pd.p)) (c.silenciadores = c.silenciadores || []).includes(pd.p) || c.silenciadores.push(pd.p);
    }
    const doc = {
      formato: 'fluidweb', versaoFormato: FW.FORMATO_ARQUIVO, edicao, folha,
      carimbo: { entidade: '', titulo: nome || '', desenhista: '', data: new Date().toLocaleDateString('pt-BR'), folha: '1 de 1' },
      componentes: comps, linhas,
    };
    return { doc, relatorio: { componentes: comps.length, linhas: linhas.length, ignorados, soltos, soltosPor, avisos } };
  }

  /** Edição do arquivo pelo cabeçalho (CREATOR FL_SIM_H…/FL_SIM_P… ou os tipos usados). */
  function edicaoDe(lido) {
    const cr = lido.cabecalho.find((l) => l.startsWith('CREATOR')) || '';
    if (/SIM_?P|PNEU/i.test(cr)) return 'P';
    if (/SIM_?H|HYD/i.test(cr)) return 'H';
    return lido.objetos.some((o) => o.conexoes.some((k) => k.tipo === 'HConnection')) ? 'H' : 'P';
  }

  FW.ct = {
    ler, converter, edicaoDe, lz, valvulaDeCodigo,
    /** Abre um .ct (ArrayBuffer) numa aba nova e mostra o relatório da conversão. */
    abrir(buffer, nome) {
      let lido;
      try { lido = ler(buffer); } catch (e) { FW.ui.aviso(FW.t('ct.invalido'), 'erro'); return false; }
      const ed = edicaoDe(lido);
      if (ed !== FW.edicao) { FW.ui.aviso(FW.t('arquivo.outraEdicao', { edicao: FW.t('edicao.' + ed) }), 'erro'); return false; }
      const { doc, relatorio } = converter(lido, ed, nome);
      FW.abas.abrir(doc, nome);
      const ign = Object.entries(relatorio.ignorados).sort((a, b) => b[1] - a[1]);
      const U = FW.util;
      let corpo = `<p>${U.esc(FW.t('ct.resumo', { c: relatorio.componentes, l: relatorio.linhas }))}</p>`;
      if (ign.length) corpo += `<p>${U.esc(FW.t('ct.ignorados'))}</p><ul class="fw-ct-lista">${ign.map(([t, n]) => `<li><code>${U.esc(t)}</code> × ${n}</li>`).join('')}</ul>`;
      if (relatorio.soltos) corpo += `<p>${U.esc(FW.t('ct.soltos', { n: relatorio.soltos }))}</p>`;
      corpo += `<p class="fw-muted fw-pequeno">${U.esc(FW.t('ct.nota'))}</p>`;
      FW.ui.dialogo({ titulo: FW.t('ct.titulo'), corpo });
      return relatorio;
    },
  };
})();
