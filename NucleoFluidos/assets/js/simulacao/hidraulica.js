/* Simulação hidráulica (Fase 1).
 *
 * O circuito vira uma rede de nós de pressão: cada grupo de conexões ligadas por linhas é um nó.
 * Conexão sem linha é tampada (fica como nó isolado).
 * A cada passo de tempo resolve-se, de forma implícita (Euler para trás), o balanço de vazão em cada nó:
 *   compressibilidade do óleo  C·(p − p_anterior)/dt
 *   resistência hidráulica     Δp = R·Q²  →  q = k·√Δp, k = 1/√R  (válvulas, retenção, estrangulamento, filtro…)
 *                              R em MPa·min²/l²; linearizada a cada iteração (condutância secante)
 *   motor                      como um cilindro sem batentes: vazão = cilindrada·rotação, torque = cilindrada/2π·Δp,
 *                              inércia e atrito viscoso; mostra a rotação em rpm
 *   atrito do cilindro         estático (prende enquanto a força líquida não vence μe·m·g) e dinâmico (μd·m·g contra o movimento)
 *   limitadora / sequência     abre quando a pressão de comando (P, ou X se a pilotagem for externa) passa do ajuste:
 *                              q = mín(g·(p_comando − p_ajuste), k·√(p_P − p_T))
 *   cilindro com massa         v_novo = (m·v/dt + Σp·A − F) / (m/dt + c); a gravidade conta pelo ângulo do desenho
 *   redutora                   q = mín(k·√Δp, G·(p_ajuste − p_A))  (fecha quando A passa do ajuste)
 *   reguladora de vazão        q = mín(k·√Δp, Q_ajuste)            (compensada)
 *   cada elemento não linear escolhe o seu "modo" pelo resultado da iteração (conjunto ativo)
 *   bomba / unidade            fonte de vazão (a unidade tem vazamento interno)
 *   cilindro                   v = (Σ p·A − F) / c  (amortecimento viscoso) e batentes no fim do curso
 * Unidades internas no SI (Pa, m³/s, m, N). O desenho não é alterado: o estado vive aqui.
 *
 * Pneumática (edição P, Fase 3) — a mesma rede, com as leis do ar:
 *   vazão                      em massa (kg/s), pelo bocal da ISO 6358: C (sônica) e b = 0,4 (razão crítica);
 *                              C = 0,004013·QN  (QN = vazão nominal normal em l/min, C em l/(s·bar)); linear acima de p2/p1 = 0,95
 *   volume de ar               isotérmico: (V/R·T)·dp/dt = Σ ṁ;  câmara do cilindro: ṁ = ρ(p)·A·v
 *   fonte / compressor         ṁ = mín(ṁ_nom, G·(p_ajuste − p))  (ṁ_nom = 0,02155·q_nom g/s)
 *   cilindro                   massa própria, atrito viscoso 60 N·s/m,
 *                              amortecimento 2500 N·s/m nos últimos 10 %, mola do simples ação 5,5·d^1,5 N (d em cm)
 *   conexão sem linha          escapa para a atmosfera
 *   pilotagem                  comuta com 2 bar (10 N/bar contra 20 N mínimos)
 */
(function () {
  'use strict';
  const FW = window.FW;
  const D = FW.doc;
  const B = FW.biblioteca;

  const BAR = 1e5;
  const PULSO_MARCA = 0.1; // s: rolete acionado quando a haste passa direto pela marca
  const LMIN = 1 / 60000; // l/min → m³/s
  const MM = 1e-3;
  const BETA = 1.4e9; // módulo de compressibilidade do óleo (Pa)
  const V_NO = 5e-5; // volume de óleo de cada nó (m³): mangueiras e conexões
  const MPA = 1e6;
  /** k (m³/s por √Pa) de uma resistência R em MPa·min²/l²: Δp = R·Q². */
  const K = (R) => 1 / Math.sqrt((R * MPA) / (LMIN * LMIN));
  // resistências padrão
  let K_VALV = K(0.01); // via aberta de válvula direcional
  let K_RET = K(0.01); // retenção aberta
  let K_ESTR = K(0.045); // estranguladora 100 %
  let K_ESTR_RET = K(0.01); // estranguladora com retenção 100 %
  let K_REG = K(0.019); // reguladora de vazão toda aberta
  let K_RED = K(0.01); // redutora toda aberta
  let K_FILTRO = K(0.0001);
  let K_MEDIDOR = K(0.0001);
  let K_REGISTRO = K(0.001);
  const DP0 = 0.02 * BAR; // abaixo disto a resistência é tratada como linear (evita condutância infinita)
  const G_RED = (10 * LMIN) / BAR; // redutora regulando: 10 l/min por bar abaixo do ajuste
  const VAZ_UNIDADE = (0.04 * LMIN) / MPA; // vazamento interno da unidade: 0,04 l/(min·MPa)
  const EPS = 1e-4 * BAR;
  let K_ALIVIO = K(0.01); // limitadora toda aberta
  let K_ALIVIO_INT = K(0.001); // limitadora interna da unidade / proteção da bomba
  /* Limitadora hidráulica: q = k·√(pP − pT)·(p_comando − p_ajuste)/FAIXA, até toda aberta.
   * Conferência: ajuste 46,42 bar, R 0,01: 2 l/min → 50,0 bar; 5,61 l/min → 55,9 bar. */
  const FAIXA_ALIVIO = 40 * BAR;
  const G = 9.81;
  let P_PILOTO = 5 * BAR; // pressão que comuta uma válvula pilotada
  const P_SEGURANCA = 400 * BAR; // bomba sem limitadora: protege a conta
  const DT = 0.005; // passo de tempo (s)

  // ar comprimido (pneumática)
  let PNEU = false; // a rede montada é pneumática?
  const PATM = 1e5; // pressão atmosférica (Pa, absoluta): as pressões da rede são relativas
  const RT = 288 * 293.15; // R·T do ar (J/kg)
  const RHO0 = 1e5 / RT; // densidade de referência (kg/m³)
  const RHO_N = 101325 / (286.9 * 273.15); // densidade normal (0 °C, 1,01325 bar): o medidor de vazão mostra l/min normais
  const B_CRIT = 0.4, EPS_LIN = 0.95;
  const V_NO_P = 5e-6; // volume de ar de cada nó (m³)
  const RAIZ_LIN = Math.sqrt(1 - ((EPS_LIN - B_CRIT) / (1 - B_CRIT)) ** 2);
  /** Condutância sônica (SI: m³/(s·Pa)) pela vazão nominal normal QN (l/min). */
  const P_AMPLIF = 0.02 * BAR; // sinal que comuta o amplificador de baixa pressão
  const CQ = (qn) => 0.4012843912e-2 * qn * 1e-8;
  /** Vazão em massa (kg/s) de a para b por um bocal C (SI), com as pressões relativas pa e pb. */
  function bocal(C, pa, pb) {
    const s = pa >= pb ? 1 : -1;
    const p1 = Math.max(s > 0 ? pa : pb, -0.99 * PATM) + PATM, p2 = Math.max(s > 0 ? pb : pa, -0.99 * PATM) + PATM;
    const r = p2 / p1;
    let m;
    if (r < B_CRIT) m = C * p1 * RHO0;
    else if (r < EPS_LIN) m = C * p1 * RHO0 * Math.sqrt(Math.max(0, 1 - ((r - B_CRIT) / (1 - B_CRIT)) ** 2));
    else m = (C / (1 - EPS_LIN)) * RAIZ_LIN * (p1 - p2) * RHO0;
    return s * m;
  }
  /** Condutância secante do bocal (ṁ = g·(pa − pb)). */
  function gBocal(C, pa, pb) {
    const d = pa - pb;
    if (Math.abs(d) < 1) return (C / (1 - EPS_LIN)) * RAIZ_LIN * RHO0;
    return bocal(C, pa, pb) / d;
  }
  /** Vazão máxima de uma resistência k (hidráulica: k·√Δp; pneumática: bocal), de a para b. */
  const qRes = (k, pa, pb) => (PNEU ? bocal(k, pa, pb) : Math.sign(pa - pb) * k * Math.sqrt(Math.abs(pa - pb)));
  /** Densidade do ar numa pressão relativa. */
  const rho = (p) => Math.max(p + PATM, 0.05 * PATM) / RT;

  const SIM = (FW.sim = {
    doc: null, // documento simulado (o atual ou as folhas ligadas juntas)
    VELOCIDADES: [0.1, 0.25, 0.5, 1, 2, 4],
    velocidade: 1, // fator do relógio: 0,1 = câmera lenta, 4 = acelerado
    ativo: false,
    pausado: false,
    t: 0,
    estado: {}, // por componente, para o desenho
    linhas: {}, // cor e espessura de cada linha
    escala: 100 * BAR,
  });

  let rede = null; // nós e elementos montados ao iniciar
  let quadro = 0; // requestAnimationFrame
  let ultimo = 0;
  let manual = null; // acionamento segurado com o mouse: {id, lado}

  /* =============================================================
   * Montagem da rede
   * ============================================================= */
  /** Coeficientes de resistência do meio da rede. */
  function coeficientes() {
    const H = !PNEU;
    K_VALV = H ? K(0.01) : CQ(60);
    K_RET = H ? K(0.01) : CQ(108);
    K_ESTR = H ? K(0.045) : CQ(100);
    K_ESTR_RET = H ? K(0.01) : CQ(100);
    K_REG = H ? K(0.019) : CQ(300);
    K_RED = H ? K(0.01) : CQ(300);
    K_FILTRO = H ? K(0.0001) : CQ(1000);
    K_MEDIDOR = H ? K(0.0001) : CQ(2000);
    K_REGISTRO = H ? K(0.001) : CQ(1000);
    K_ALIVIO = H ? K(0.01) : CQ(100);
    K_ALIVIO_INT = H ? K(0.001) : CQ(1000);
    P_PILOTO = (H ? 5 : 2) * BAR;
  }

  /** Documento simulado: o atual, ou a junção das folhas ligadas (tela dividida, como no ComandoWEB). */
  function docSimulado() {
    const docs = FW.abas && FW.abas.docsSimulacao ? FW.abas.docsSimulacao() : [D.atual];
    if (docs.length < 2) return D.atual;
    return Object.assign({}, D.atual, { componentes: docs.flatMap((d) => d.componentes), linhas: docs.flatMap((d) => d.linhas) });
  }

  function montar() {
    const doc = SIM.doc;
    PNEU = FW.edicao === 'P';
    coeficientes();
    const pai = {};
    const raiz = (k) => { while (pai[k] !== k) { pai[k] = pai[pai[k]]; k = pai[k]; } return k; };
    const unir = (a, b) => { pai[raiz(a)] = raiz(b); };
    const chave = (c, p) => c + ':' + p;
    // a parte elétrica fica de fora da rede hidráulica (FW.eletrica cuida dela)
    const eletrico = (c) => { const d = B.def(c.tipo); return !d || ['eletrica', 'digital', 'grafcet', 'analogico'].includes(d.familia) || (c.tipo !== 'juncao' && !d.portas(c).some((p) => !['eletrica', 'digital', 'grafcet'].includes(p.tipo))); };
    for (const c of doc.componentes) {
      if (eletrico(c)) continue;
      for (const p of B.def(c.tipo).portas(c)) pai[chave(c.id, p.id)] = chave(c.id, p.id);
    }
    for (const l of doc.linhas) {
      const a = chave(l.a.c, l.a.p), b = chave(l.b.c, l.b.p);
      if (a in pai && b in pai) unir(a, b);
    }
    const indice = {};
    const nos = [];
    const gases = []; // acumuladores: {no, V0 (m³), p0 (Pa absoluto)}
    const medidas = []; // leituras na simulação: {id, no, V (l, só reservatório de ar)} → estado {bar, ar}
    const pressostatos = []; // {des, no, pset}
    const proporcionais = []; // componentes comandados por sinal: {id, estado, atualizar(dt)}
    const sensoresA = []; // sensores analógicos: {des, no | orif, min, max}
    const no = (c, p) => {
      const r = raiz(chave(c, p));
      if (!(r in indice)) { indice[r] = nos.length; nos.push({ V: PNEU ? V_NO_P : V_NO, fixo: null, p: 0 }); }
      return indice[r];
    };
    let iAtm = -1; // atmosfera (escapes internos da pneumática)
    const atm = () => { if (iAtm < 0) { iAtm = nos.length; nos.push({ V: V_NO_P, fixo: 0, p: 0 }); } return iAtm; };
    const els = [];
    let pmax = 0;
    for (const c of doc.componentes) {
      if (eletrico(c)) continue;
      const P = (k) => Number(B.prop(c, k));
      const n = (p) => no(c.id, p);
      if (PNEU && montarAr(c, n, P, nos, els, atm, medidas)) { if (c.tipo === 'fonte' || c.tipo === 'compressor') pmax = Math.max(pmax, P('pressao') * BAR); continue; }
      switch (c.tipo) {
        case 'tanque':
          nos[n('T')].fixo = 0;
          break;
        case 'unidade': {
          const pset = P('pressaoMax') * BAR;
          pmax = Math.max(pmax, pset);
          nos[n('T')].fixo = 0;
          els.push({ tipo: 'fonte', a: n('T'), b: n('P'), q: P('vazao') * LMIN });
          els.push(limitadora(n('P'), n('T'), n('P'), pset, K_ALIVIO_INT));
          els.push({ tipo: 'cond', a: n('P'), b: n('T'), g: VAZ_UNIDADE });
          break;
        }
        case 'fonteH': {
          // fonte hidráulica (triângulo cheio): fornece a vazão ajustada até a pressão; o excesso é aliviado (retorno interno)
          const pset = P('pressao') * BAR, g = atm();
          pmax = Math.max(pmax, pset);
          els.push({ tipo: 'fonte', a: g, b: n('P'), q: P('vazao') * LMIN });
          els.push(limitadora(n('P'), g, n('P'), pset, K_ALIVIO_INT));
          els.push({ tipo: 'cond', a: n('P'), b: g, g: VAZ_UNIDADE });
          break;
        }
        case 'bomba':
        case 'bombaVariavel': {
          // vazão = rotação × cilindrada (arquivos antigos guardavam a vazão direto)
          const q = c.props && c.props.vazao !== undefined ? Number(c.props.vazao) : (P('rotacao') * P('cilindrada')) / 1000;
          const pmaxB = (P('pressaoMax') || 400) * BAR;
          pmax = Math.max(pmax, pmaxB);
          els.push({ tipo: 'fonte', a: n('T'), b: n('P'), q: q * LMIN });
          els.push(limitadora(n('P'), n('T'), n('P'), pmaxB, K_ALIVIO_INT));
          break;
        }
        case 'engate':
          // conectado (com ou sem retenção) deixa passar; desconectado, as duas pontas ficam tampadas
          if (B.prop(c, 'estado') !== 'desconectado') els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: K_FILTRO });
          else { n('A'); n('B'); }
          break;
        case 'redutora3': {
          const pset = P('pressao') * BAR;
          els.push({ tipo: 'redutora', a: n('P'), b: n('A'), k: K_RED, pset, modo: 'o' });
          els.push(limitadora(n('A'), n('T'), n('A'), pset * 1.02 + 0.2 * BAR, K_RED));
          break;
        }
        case 'compensadora':
          els.push({ tipo: 'compensadora', a: n('A'), b: n('B'), x: n('X'), y: n('Y'), pset: P('pressao') * BAR,
            k: K_VALV, abre: B.prop(c, 'forma') === 'abre', modo: B.prop(c, 'forma') === 'abre' ? 'f' : 'o' });
          break;
        case 'cartucho': {
          // áreas relativas: A = 1, B = A/2, X = A + B (abre); A = X (fecha); força da mola = pressão nominal × X
          const fecha = B.prop(c, 'forma') === 'fecha';
          const Ax = fecha ? 1 : 1.5;
          els.push({ tipo: 'cartucho', a: n('A'), b: n('B'), x: n('X'), fecha, Aa: 1, Ab: fecha ? 0 : 0.5, Ax, F: P('pressao') * BAR * Ax, k: K(0.001), modo: fecha ? 'o' : 'f' });
          break;
        }
        case 'reguladora3':
          // vazão ajustada de A para B; a compensadora manda a sobra para T com A ≈ B + 5 bar
          els.push({ tipo: 'reguladora', a: n('A'), b: n('B'), k: K_REG, qset: P('vazao') * LMIN, modo: 'o' });
          els.push(Object.assign(limitadora(n('A'), n('T'), n('A'), 5 * BAR, K_VALV), { ref: n('B') }));
          break;
        case 'divisor':
          els.push({ tipo: 'divisor', p: n('P'), a: n('A'), b: n('B'), k0: K_VALV, kA: K_VALV, kB: K_VALV });
          break;
        case 'acumuladorBloco': {
          const i = n('P');
          gases.push({ no: i, V0: (Number(P('volume')) || 0.32) * 1e-3, p0: (Number(P('preCarga')) || 10) * BAR + BAR });
          els.push(limitadora(i, n('T'), i, P('pressao') * BAR, K_ALIVIO));
          break;
        }
        case 'alivio': {
          const pset = P('pressao') * BAR;
          pmax = Math.max(pmax, pset);
          const ext = B.prop(c, 'piloto') === 'externo';
          // hidráulica: abre aos poucos (toda aberta só 40 bar acima do ajuste)
          els.push(Object.assign(limitadora(n('P'), n('T'), ext ? n('X') : n('P'), pset, K_ALIVIO), PNEU ? {} : { faixa: FAIXA_ALIVIO }));
          break;
        }
        case 'retencao':
          els.push({ tipo: 'retencao', a: n('A'), b: n('B'), k: K_RET, pc: B.prop(c, 'mola') === 'com' ? P('pressaoAbertura') * BAR : 0, modo: 'f' });
          break;
        case 'retPilotada':
          els.push({ tipo: 'retencao', a: n('A'), b: n('B'), x: n('X'), fi: P('relacaoAreas') || 5, k: K_RET, pc: B.prop(c, 'mola') === 'com' ? P('pressaoAbertura') * BAR : 0, modo: 'f' });
          break;
        case 'retBloqueavel':
          els.push({ tipo: 'retencao', a: n('A'), b: n('B'), xFecha: n('X'), fi: P('relacaoAreas') || 5, k: K_RET, pc: B.prop(c, 'mola') === 'com' ? P('pressaoAbertura') * BAR : 0, modo: 'f' });
          break;
        case 'alternadora':
        case 'duplaPressao':
          // OU: a saída fica com a entrada de pressão maior; E: com a menor (só passa quando as duas têm pressão)
          els.push({ tipo: 'seletor', id: c.id, a: n('A'), x: n('X'), y: n('Y'), maior: c.tipo === 'alternadora', k: K_RET, modo: 'x' });
          break;
        case 'orificio': {
          const ab = B.prop(c, 'forma') === 'orificioAjustavel' ? P('abertura') / 100 : 1;
          els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: K_RET * ab });
          break;
        }
        case 'trocador':
          els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: K_FILTRO });
          break;
        case 'contrabalanco':
          // segura a carga: A → B só acima do ajuste (comandada por A); B → A livre pela retenção
          els.push(limitadora(n('A'), n('B'), n('A'), P('pressao') * BAR, K_ALIVIO));
          els.push({ tipo: 'retencao', a: n('B'), b: n('A'), k: K_RET, pc: 0, modo: 'f' });
          break;
        case 'estrangul':
          els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: (K_ESTR * P('abertura')) / 100 });
          break;
        case 'estrangRet':
          els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: (K_ESTR_RET * P('abertura')) / 100 });
          els.push({ tipo: 'retencao', a: n('A'), b: n('B'), k: K_RET, pc: 0, modo: 'f' });
          break;
        case 'registro': {
          // abertura 0 = começa fechado; o clique abre totalmente
          // resistência própria (vinda do .ct: NN_FLOW/10) ou a padrão
          const ab = Number(P('abertura'));
          const kBase = !PNEU && P('resistencia') > 0 ? K(P('resistencia')) : K_REGISTRO;
          const k = (kBase * ab) / 100;
          els.push({ tipo: 'orif', id: c.id, a: n('A'), b: n('B'), k, k0: ab > 0 ? k : kBase, fechado: ab <= 0 });
          break;
        }
        case 'filtro':
          els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: K_FILTRO });
          break;
        case 'medidorVazao':
          if (B.prop(c, 'forma') === 'motor') {
            // motor hidráulico de 8,2 cm³ com atrito 0,1 N·m·s/rad; a vazão é cilindrada × rotação
            const Dr = ((Number(P('cilindrada')) || 8.2) * 1e-6) / (2 * Math.PI);
            els.push({ tipo: 'cilindro', id: c.id, rot: true, tacometro: true, Dr, camaras: [{ n: n('A'), a: Dr }, { n: n('B'), a: -Dr }],
              curso: Infinity, volume: Dr * Math.PI, x: 0, v: 0, dir: 0, preso: false, carga: P('torque') || 0, mola: 0, avancado: false,
              m: P('inercia') || 1e-4, c: isFinite(P('atrito')) ? P('atrito') : 0.1, fs: 0, fd: 0 });
          } else els.push({ tipo: 'orif', id: c.id, medidor: true, a: n('A'), b: n('B'), k: K_MEDIDOR, q: 0 });
          break;
        case 'reguladora':
          els.push({ tipo: 'reguladora', a: n('A'), b: n('B'), k: K_REG, qset: P('vazao') * LMIN, modo: 'o' });
          break;
        case 'redutora': {
          const pset = P('pressao') * BAR;
          els.push({ tipo: 'redutora', a: n('P'), b: n('A'), k: K_RED, pset, modo: 'o' });
          break;
        }
        case 'motor': {
          // cilindrada em cm³/rotação → m³/rad: é a "área" do motor; ângulo e rotação fazem o papel de x e v
          const Dr = ((P('cilindrada') || 8.2) * 1e-6) / (2 * Math.PI);
          els.push({
            tipo: 'cilindro', id: c.id, rot: true, camaras: [{ n: n('A'), a: Dr }, { n: n('B'), a: -Dr }],
            curso: Infinity, volume: Dr * Math.PI, x: 0, v: 0, dir: 0, preso: false,
            carga: Number(P('torque')) || 0, mola: 0, avancado: false, m: 1e-4, c: 0.0128, fs: 0, fd: 0,
          });
          break;
        }
        case 'acumulador': {
          // gás isotérmico (p·V = constante): abaixo da pré-carga não entra óleo; acima, a capacitância cai com p²
          const i = n('P');
          if (B.prop(c, 'conexoes') === '2') els.push({ tipo: 'orif', a: i, b: n('B'), k: K_FILTRO });
          gases.push({ no: i, V0: (Number(P('volume')) || 0.32) * 1e-3, p0: (Number(P('preCarga')) || 10) * BAR + BAR });
          break;
        }
        case 'valvula':
          els.push(montarValvula(c, n));
          break;
        case 'cilindroDA':
        case 'cilindroSA':
        case 'cilindroTandem':
        case 'cilindroSemHaste':
          els.push(montarCilindro(c, n, P));
          break;
        case 'cilindroDuplo': {
          // múltiplas posições: êmbolo 1 (meio curso, C1 contra a atmosfera) e êmbolo 2 (curso todo, C2/C3); a haste do 1
          // empurra o 2 quando x1 > x2 (choque sem volta: soma as quantidades de movimento)
          const cur = Number(P('curso')) || 200;
          const sint = (extra) => Object.assign({}, c, { tipo: 'cilindroDA', props: Object.assign({}, c.props, extra) });
          const c1 = sint({ curso: cur / 2, carga: 0, marcas: '' }), c2 = sint({ curso: cur });
          const e1 = montarCilindro(c1, (p) => (p === 'A' ? n('C1') : atm()), (k) => Number(B.prop(c1, k)));
          const e2 = montarCilindro(c2, (p) => (p === 'A' ? n('C2') : n('C3')), (k) => Number(B.prop(c2, k)));
          e1.id = c.id + '#1'; e1.marcas = [];
          e2.duplo = e1; e2.unido = false;
          Object.assign(e2, { cam0: e2.camaras, m0: e2.m, c0: e2.c, fd0: e2.fd, fs0: e2.fs });
          els.push(e1, e2);
          break;
        }
        case 'oscilador': {
          // como um cilindro em que o curso é o ângulo de giro (rad) e a área é cilindrada/2π
          const Dr = ((Number(P('cilindrada')) || 100) * 1e-6) / (2 * Math.PI);
          els.push({ tipo: 'cilindro', id: c.id, camaras: [{ n: n('A'), a: Dr }, { n: n('B'), a: -Dr }], curso: ((Number(P('anguloGiro')) || 180) * Math.PI) / 180,
            Ap: Dr, x: 0, v: 0, dir: 0, preso: false, carga: Number(P('torque')) || 0, mola: 0, avancado: false, m: 0.001, c: 0.1, fs: 0, fd: 0 });
          break;
        }
        case 'manometro':
          n('P');
          break;
        case 'valvulaProporcional': {
          // Hyd.Proportional.DirectionalValve43: 4 orifícios; P→A e B→T abrem com o carretel para um lado, P→B e A→T para o outro
          const cinco = String(B.prop(c, 'vias')) === '5';
          const vias = cinco ? [['P', 'A', 1], ['B', 'R', 1], ['P', 'B', -1], ['A', 'S', -1]] : [['P', 'A', 1], ['B', 'T', 1], ['P', 'B', -1], ['A', 'T', -1]];
          const k0 = PNEU ? CQ(P('vazaoNominal') || 773) : K(P('resistencia') || 0.14);
          const gl = (P('vazamento') || 0) * LMIN / BAR; // l/(min·bar) → m³/(s·Pa)
          const orifs = vias.map(([a, b, lado]) => { const e = { tipo: 'orif', a: n(a), b: n(b), k: 0, lado }; els.push(e); if (gl > 0) els.push({ tipo: 'cond', a: n(a), b: n(b), g: gl }); return e; });
          const y0 = -(P('sobreposicao') || 0) / 100, V = B.prop(c, 'entalhe') === 'V';
          const marca = String(B.prop(c, 'marca') || '').trim(), marcaD = B.prop(c, 'solenoides') === '2' ? String(B.prop(c, 'marcaDir') || '').trim() : '';
          const st = { y: 0 };
          proporcionais.push({ id: c.id, estado: st, atualizar(dt) {
            const sg = FW.eletrica && FW.eletrica.sinais || {};
            const v = (Number(sg[marca]) || 0) - (marcaD && marcaD !== marca ? Number(sg[marcaD]) || 0 : 0);
            st.y += (Math.max(-1, Math.min(1, 0.1 * v)) - st.y) * (1 - Math.exp(-dt / 0.0015));
            for (const e of orifs) {
              let x = (y0 + e.lado * st.y) / (1 + y0);
              x = V ? Math.sign(x) * x * x : x;
              e.k = k0 * Math.max(1e-12, x);
            }
          } });
          break;
        }
        case 'estrangulProporcional': {
          const e = { tipo: 'orif', a: n('A'), b: n('B'), k: 0 };
          els.push(e);
          const k0 = K(P('resistencia') || 0.01), marca = String(B.prop(c, 'marca') || '').trim(), st = { y: 0 };
          proporcionais.push({ id: c.id, estado: st, atualizar(dt) {
            const v = Number((FW.eletrica && FW.eletrica.sinais || {})[marca]) || 0;
            st.y += (Math.max(0, Math.min(1, 0.1 * v)) - st.y) * (1 - Math.exp(-dt / 0.0065));
            e.k = k0 * Math.max(1e-12, st.y);
          } });
          break;
        }
        case 'limitadoraProporcional': {
          const pMin = P('pMin') * BAR, pMax = P('pMax') * BAR, marca = String(B.prop(c, 'marca') || '').trim();
          pmax = Math.max(pmax, pMax);
          const e = limitadora(n('P'), n('T'), n('P'), Math.max(pMax, BAR), K_ALIVIO); // Hyd.Proportional.PressureReliefValve: toda aberta 0,5 bar acima (dpMax); o ajuste muda a cada passo
          els.push(e);
          if (B.prop(c, 'forma') === 'preOperada') n('Y');
          proporcionais.push({ id: c.id, estado: {}, atualizar() {
            const v = Number((FW.eletrica && FW.eletrica.sinais || {})[marca]) || 0;
            e.pset = Math.max(0.2 * BAR, pMin + Math.max(0, Math.min(10, v)) * (pMax - pMin) / 10);
          } });
          break;
        }
        case 'redutoraProporcional': {
          const pMin = P('pMin') * BAR, pMax = P('pMax') * BAR, marca = String(B.prop(c, 'marca') || '').trim();
          const e = { tipo: 'redutora', a: n('P'), b: n('A'), k: K_RED, pset: pMin, modo: 'o' };
          els.push(e); n('Y');
          proporcionais.push({ id: c.id, estado: {}, atualizar() {
            const v = Number((FW.eletrica && FW.eletrica.sinais || {})[marca]) || 0;
            e.pset = pMin + Math.max(0, Math.min(10, v)) * (pMax - pMin) / 10;
          } });
          break;
        }
        case 'bombaProporcional': {
          const pmaxB = (P('pressaoMax') || 60) * BAR, marca = String(B.prop(c, 'marca') || '').trim();
          pmax = Math.max(pmax, pmaxB);
          const e = { tipo: 'fonte', a: n('T'), b: n('P'), q: 0 };
          els.push(e, limitadora(n('P'), n('T'), n('P'), pmaxB, K_ALIVIO_INT));
          const qMax = (P('rotacao') * P('cilindrada')) / 1000 * LMIN;
          proporcionais.push({ id: c.id, estado: {}, atualizar() {
            const v = Number((FW.eletrica && FW.eletrica.sinais || {})[marca]) || 0;
            e.q = qMax * Math.max(0, Math.min(1, 0.1 * v));
          } });
          break;
        }
        case 'sensorPressaoAnalog':
          sensoresA.push({ des: (c.des || '').trim(), no: n('P'), min: P('pMin') * BAR, max: P('pMax') * BAR });
          break;
        case 'sensorVazaoAnalog': {
          const e = { tipo: 'orif', a: n('A'), b: n('B'), k: K(0.0001) };
          els.push(e);
          sensoresA.push({ des: (c.des || '').trim(), orif: e, min: P('qMin') * LMIN, max: P('qMax') * LMIN });
          break;
        }
        case 'pressostato':
          // conversor pressão → sinal: a marca dele (B1…) aciona os contatos de pressostato com a mesma marca
          pressostatos.push({ des: (c.des || '').trim(), no: n('P'), pset: P('pressao') * BAR });
          break;
        default:
          // componentes sem modelo nesta fase: as conexões ficam tampadas
          for (const p of B.def(c.tipo).portas(c)) n(p.id);
      }
    }
    if (PNEU) {
      // conexão sem linha: o ar escapa para a atmosfera
      const ligadas = new Set();
      for (const l of doc.linhas) { ligadas.add(chave(l.a.c, l.a.p)); ligadas.add(chave(l.b.c, l.b.p)); }
      for (const c of doc.componentes) {
        if (eletrico(c) || c.tipo === 'juncao') continue;
        for (const p of B.def(c.tipo).portas(c)) if (!ligadas.has(chave(c.id, p.id)) && !(c.tampas && c.tampas.includes(p.id))) nos[no(c.id, p.id)].fixo = 0;
      }
    }
    SIM.escala = pmax || (PNEU ? 6 : 100) * BAR;
    for (const nd of nos) nd.p = nd.fixo === null ? 0 : nd.fixo;
    // posição dos cilindros pela identificação (transdutor de posição)
    const desCil = {};
    for (const c of doc.componentes) if (/^cilindro/.test(c.tipo) && c.des) desCil[c.id] = c.des.trim();
    return { nos, els, gases, medidas, pressostatos, proporcionais, sensoresA, desCil, indice, no: (c, p) => indice[raiz(chave(c, p))] };
  }

  /** Componentes com modelo próprio na pneumática; devolve true se montou. */
  function montarAr(c, n, P, nos, els, atm, medidas) {
    switch (c.tipo) {
      case 'fonte':
      case 'compressor':
        // ṁ_nom = 0,02155·q_nom g/s; G = 1/(0,001 bar por g/s)
        els.push({ tipo: 'ar', b: n('P'), pset: P('pressao') * BAR, q: 0.02155e-3 * (Number(P('vazaoMax')) || 1000), g: 1e-5, modo: 'q' });
        return true;
      case 'conservacao': {
        medidas.push({ id: c.id, no: n('A') }); // mostra a pressão regulada na linha
        // unidade de conservação: filtro + reguladora de pressão (QN 750 l/min)
        const k = CQ(750), pset = P('pressao') * BAR;
        els.push({ tipo: 'redutora', a: n('P'), b: n('A'), k, pset, modo: 'o', gr: Math.abs(bocal(k, pset + BAR, pset)) / (0.1 * BAR) });
        return true;
      }
      case 'redutora': {
        const k = CQ(300), pset = P('pressao') * BAR;
        els.push({ tipo: 'redutora', a: n('P'), b: n('A'), k, pset, modo: 'o', gr: Math.abs(bocal(k, pset + BAR, pset)) / (0.1 * BAR) });
        return true;
      }
      case 'silenciador':
        nos[n('R')].fixo = 0;
        return true;
      case 'acumulador': {
        // reservatório de ar: só volume
        const i = n('P');
        nos[i].V += (Number(P('volume')) || 1) * 1e-3;
        medidas.push({ id: c.id, no: i, V: Number(P('volume')) || 1 }); // pressão e quantidade de ar armazenado
        if (B.prop(c, 'conexoes') === '2') els.push({ tipo: 'orif', a: i, b: n('B'), k: CQ(4000) });
        return true;
      }
      case 'escapeRapido':
        els.push({ tipo: 'escape', p: n('P'), a: n('A'), atm: atm(), k: CQ(Number(P('vazaoNominal')) || 550), modo: 'f' });
        return true;
      case 'orificio': {
        const ab = B.prop(c, 'forma') === 'orificioAjustavel' ? P('abertura') / 100 : 1;
        els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: CQ(Number(P('vazaoNominal')) || 100) * ab });
        return true;
      }
      case 'lubrificador':
      case 'secador':
        els.push({ tipo: 'orif', a: n('A'), b: n('B'), k: CQ(Number(P('vazaoNominal')) || 1000) });
        return true;
      case 'alternadora':
      case 'duplaPressao':
        els.push({ tipo: 'seletor', id: c.id, a: n('A'), x: n('X'), y: n('Y'), maior: c.tipo === 'alternadora', k: CQ(c.tipo === 'alternadora' ? 500 : 550), modo: 'x' });
        return true;
      case 'sequenciador': {
        if (B.prop(c, 'forma') === 'quick') return false;
        // módulo TAA/TAB: memória 3/2 (liga por Yn, desliga por Zn+1 ou L; o TAB começa ligado e liga também por L)
        // + válvula E (memória e X → Yn+1); P, L e Zn/A passam direto (C = 0,24077 l/(s·bar), )
        const k = 0.24077e-8, kl = CQ(5000);
        const e = { tipo: 'passo', id: c.id, tab: B.prop(c, 'forma') === 'TAB', p: n('P'), a: n('A'), y: n('Y'), y2: n('Y2'), z2: n('Z2'), l: n('L'), x: n('X'), atm: atm(), k };
        e.ligado = e.tab;
        els.push(e);
        els.push({ tipo: 'orif', a: n('P'), b: n('P2'), k: kl }, { tipo: 'orif', a: n('L'), b: n('L2'), k: kl }, { tipo: 'orif', a: n('A'), b: n('Z'), k: kl });
        return true;
      }
      case 'quickstepper': {
        // modelo Seqüenciador : passo ativo liga P → An pelo bocal C = 0,263; as outras saídas escapam por
        // G = 0,5 g/(s·bar); AUTO ≥ 1,5 bar com o X do passo seguinte ≥ 1,5 bar avança depois de 50 ms; L volta ao 12
        const e = { tipo: 'quick', id: c.id, p: n('P'), auto: n('AUTO'), l: n('L'), atm: atm(), k: 0.263e-8, g: 0.5e-3 / BAR,
          a: Array.from({ length: 12 }, (_, i) => n('A' + (i + 1))), x: Array.from({ length: 12 }, (_, i) => n('X' + (i + 1))),
          passo: 12, espera: -1, modo: String(P('modoSaida')) === '0' ? 0 : 1, saida: 1, autoOn: false, clique: 'passo' };
        e.saida = e.modo;
        els.push(e);
        return true;
      }
      case 'ejetor':
        // bocal de vácuo : 1 → atmosfera (C = 0,004013·7,5) e a conexão 1v puxada para pV(p1) por rL = 6,5 bar/(g/s)
        els.push({ tipo: 'ejetor', p: n('P'), v: n('V'), atm: atm(), k: CQ(7.5), g: 1e-3 / (6.5 * BAR) });
        return true;
      case 'ventosa':
        // ventosa: sem peça escapa pela boca (C = 0,5 l/(s·bar)); com peça fica fechada; clique põe ou tira a peça
        els.push({ tipo: 'ventosa', id: c.id, v: n('V'), atm: atm(), k: 0.5e-8, peca: B.prop(c, 'peca') !== false, clique: 'peca' });
        return true;
      case 'contador':
        // contador pré-selecionável: conta as subidas em 12 (> 0,5 bar); no valor, 1 → 2; 10 (ou clique) zera
        els.push({ tipo: 'contador', id: c.id, p: n('P'), a: n('A'), x: n('X'), y: n('Y'), atm: atm(), k: CQ(Number(P('vazaoNominal')) || 60),
          valor: Math.max(1, Math.round(Number(P('valor')) || 3)), n: 0, xAnt: false, clique: 'zerar' });
        return true;
      case 'sensorAr': {
        const forma = B.prop(c, 'forma');
        const e = { tipo: 'sensorAr', id: c.id, forma, p: n('P'), a: n('A'), atm: atm(), peca: false, clique: 'peca',
          marca: String(B.prop(c, 'marca') || c.des || '').trim() };
        if (forma === 'anel') {
          // barreira de anel : resistências lineares R1 = (6 − 0,05)/0,2 e R2 = 0,05/0,2 bar/(g/s); com peça, nó interno pI
          e.g1 = 1e-3 / (((6 - 0.05) / 0.2) * BAR);
          e.g2 = 1e-3 / ((0.05 / 0.2) * BAR);
          e.i = n('_interno');
        } else e.k = CQ(Number(P('vazaoNominal')) || 16);
        els.push(e);
        return true;
      }
      case 'amplificador': {
        // amplificador de baixa pressão: duas 3/2 NF que comutam com sinal fraco em 12
        const k = CQ(Number(P('vazaoNominal')) || 60), pset = P_AMPLIF;
        els.push({ tipo: 'v32', p: n('P'), a: n('A'), x: n('X'), atm: atm(), k, nf: true, pset, atraso: 0, t: 0, aberta: false });
        els.push({ tipo: 'v32', p: n('P'), a: n('B'), x: n('Y'), atm: atm(), k, nf: true, pset, atraso: 0, t: 0, aberta: false });
        return true;
      }
      case 'temporizador':
      case 'sequenciaP':
      case 'vacuostato': {
        // válvula 3/2 comandada por X: atraso (temporizador), pressão ajustada (sequência) ou vácuo (vacuostato)
        const tempo = c.tipo === 'temporizador';
        const interno = B.prop(c, 'comando') === 'interno';
        els.push({
          tipo: 'v32', p: n('P'), a: n('A'), x: interno ? n('P') : n('X'), atm: atm(), k: CQ(Number(P('vazaoNominal')) || 100),
          nf: !tempo || B.prop(c, 'forma') !== 'NA', vacuo: c.tipo === 'vacuostato',
          pset: tempo ? P_PILOTO : P('pressao') * BAR, atraso: tempo ? Number(P('atraso')) || 0 : 0, t: 0, aberta: tempo && B.prop(c, 'forma') === 'NA',
        });
        return true;
      }
    }
    return false;
  }

  function montarValvula(c, n) {
    const geo = B.geoValvula(c);
    const portas = {};
    for (const p of B.def('valvula').portas(c)) portas[p.id] = n(p.id);
    const prop = (k) => B.prop(c, k);
    const lado = (tipo, mola) => (tipo === 'mola' ? { tipo: 'nenhum', mola: true } : { tipo: tipo || 'nenhum', mola: mola === true });
    return {
      tipo: 'valvula', id: c.id, geo, portas,
      esq: lado(B.tipoLado(c, 'esq'), prop('molaEsq')), dir: lado(B.tipoLado(c, 'dir'), prop('molaDir')),
      marcaEsq: B.comMarca(B.tipoLado(c, 'esq')) ? prop('marcaEsq') : '', marcaDir: B.comMarca(B.tipoLado(c, 'dir')) ? prop('marcaDir') : '',
      sentidoEsq: prop('sentidoEsq') || 'ambos', sentidoDir: prop('sentidoDir') || 'ambos',
      // impulso (sem molas): pode começar na posição da esquerda
      pos: prop('iniciaEsq') === true && geo.nPos === 2 && !prop('molaEsq') && !prop('molaDir') ? 0 : geo.normal, travaE: false, travaD: false,
      k: PNEU ? CQ(Number(prop('vazaoNominal')) || 60) : K_VALV,
    };
  }

  /** Limitadora (ou sequência): P → T, comandada pela pressão do nó cmd.
   *  Como : abre do ajuste até toda aberta com 0,5 bar a mais. */
  function limitadora(a, b, cmd, pset, k) {
    const g = Math.abs(qRes(k, Math.max(pset, BAR), 0)) / (0.5 * BAR);
    return { tipo: 'alivio', a, b, c: cmd, pset, g, k, modo: 'f' };
  }

  function montarCilindro(c, n, P) {
    const dp = (P('diamPistao') || 16) * MM, dh = (P('diamHaste') || 0) * MM;
    const Ap = (Math.PI * dp * dp) / 4, Ah = (Math.PI * dh * dh) / 4;
    const curso = (P('curso') || 200) * MM;
    const passante = c.tipo === 'cilindroDA' && B.prop(c, 'haste') === 'passante';
    const avancado = c.tipo === 'cilindroSA' && B.prop(c, 'repouso') === 'avancado';
    let camaras;
    if (c.tipo === 'cilindroSA') camaras = avancado ? [{ n: n('A'), a: -(Ap - Ah) }] : [{ n: n('A'), a: Ap }];
    else if (c.tipo === 'cilindroTandem') camaras = [{ n: n('A'), a: Ap }, { n: n('B'), a: -(Ap - Ah) }, { n: n('C'), a: Ap - Ah }, { n: n('D'), a: -(Ap - Ah) }];
    else if (c.tipo === 'cilindroSemHaste' || c.tipo === 'oscilador') camaras = [{ n: n('A'), a: Ap }, { n: n('B'), a: -Ap }];
    else camaras = [{ n: n('A'), a: passante ? Ap - Ah : Ap }, { n: n('B'), a: -(Ap - Ah) }];
    // mola do simples ação: ~2 bar sobre o êmbolo, um pouco mais comprimida no fim do curso
    const mola = c.tipo === 'cilindroSA' ? 2 * BAR * Ap : 0;
    // massa: a gravidade empurra ao longo da haste conforme o símbolo está girado na folha (y da folha = para baixo)
    const m = Number(B.prop(c, 'massa')) || 0;
    let peso = 0;
    if (m > 0) {
      const [x0, y0] = FW.geo.paraFolha(c, 0, 5), [x1, y1] = FW.geo.paraFolha(c, 10, 5);
      peso = (-m * G * (y1 - y0)) / Math.hypot(x1 - x0, y1 - y0); // > 0: a gravidade segura o avanço
    }
    // atrito × peso: sem massa, sem atrito
    const fs = (Number(B.prop(c, 'atritoEstatico')) || 0) * m * G;
    const fd = (Number(B.prop(c, 'atritoDinamico')) || 0) * m * G;
    if (PNEU) {
      // modelo : massa própria, atrito viscoso, amortecimento e mola
      const Acm = Ap * 1e4, ARcm = (Ap - Ah) * 1e4;
      const mCil = 1.2247e-2 * Math.max(Acm, ARcm) ** 1.135 + 1.8e-3 * Math.abs(Acm - ARcm) * curso * 1000;
      const amortP = B.prop(c, 'amortecimento') && B.prop(c, 'amortecimento') !== 'nenhum';
      return {
        amort: amortP ? 0.1 * curso : 0, cAmort: 2500,
        marcas: B.lerMarcas(B.prop(c, 'marcas')).map((mk) => ({ rotulo: FW.norm(mk.rotulo), x: mk.mm * MM, x2: mk.fim * MM })), naMarca: {},
        tipo: 'cilindro', id: c.id, camaras, curso, Ap, m: mCil + m, dir: 0,
        fs: Math.max(0.01, G * (0.02 * mCil + (Number(B.prop(c, 'atritoEstatico')) || 0) * m)),
        fd: G * (Number(B.prop(c, 'atritoDinamico')) || 0) * m,
        morto: Ap * 1e-3 + 1e-6, // 1 mm de curso morto + 1 cm³
        x: avancado ? curso : Math.min(curso, Math.max(0, (Number(B.prop(c, 'posInicial')) || 0) * MM)), v: 0, preso: false,
        carga: (Number(B.prop(c, 'carga')) || 0) + peso, mola: c.tipo === 'cilindroSA' ? 5.5 * (dp * 100) ** 1.5 : 0, molaF: [0.9, 0.1], avancado,
        c: 60,
      };
    }
    return {
      amort: B.prop(c, 'amortecimento') && B.prop(c, 'amortecimento') !== 'nenhum' ? Math.min(0.1 * curso, 0.02) : 0,
      marcas: B.lerMarcas(B.prop(c, 'marcas')).map((mk) => ({ rotulo: FW.norm(mk.rotulo), x: mk.mm * MM, x2: mk.fim * MM })), naMarca: {},
      tipo: 'cilindro', id: c.id, camaras, curso, Ap, m, fs, fd, dir: 0,
      x: avancado ? curso : Math.min(curso, Math.max(0, (Number(B.prop(c, 'posInicial')) || 0) * MM)), v: 0, preso: false,
      carga: (Number(B.prop(c, 'carga')) || 0) + peso, mola, avancado,
      c: 2e9 * Ap * Ap, // amortecimento viscoso: ~0,8 bar para mover o êmbolo com a vazão típica
    };
  }

  /* =============================================================
   * Um passo de tempo
   * ============================================================= */
  /** Força que se opõe ao avanço, sem o atrito: carga (com o peso) e mola. */
  function forcaBase(e) {
    if (!e.mola) return e.carga;
    const f = e.x / e.curso;
    const [m0, m1] = e.molaF || [0.8, 0.4];
    return e.carga + e.mola * (m0 + m1 * f) * (e.avancado ? -1 : 1);
  }

  /** Com o atrito dinâmico contra o sentido do movimento (e.dir). */
  function forcaCilindro(e) {
    return forcaBase(e) + e.fd * e.dir;
  }

  /** Atrito viscoso do êmbolo; com amortecimento, 300 vezes maior nos últimos 10 % do curso (até 20 mm) na direção do batente. */
  function viscoso(e) {
    if (!e.amort) return e.c;
    const perto = (e.v > 0 && e.x > e.curso - e.amort) || (e.v < 0 && e.x < e.amort);
    return perto ? e.cAmort || e.c * 300 : e.c; // ~0,05 m/s a 60 bar num Ø16: freia de verdade no fim do curso
  }

  /** Múltiplas posições: o êmbolo 2 volta a andar sozinho (o 1 fica onde está). */
  function separarDuplo(e) {
    const a = e.duplo;
    e.unido = false; a.escravo = false;
    e.camaras = e.cam0; e.m = e.m0; e.c = e.c0; e.fd = e.fd0; e.fs = e.fs0;
    if (a.x >= a.curso - 1e-9) a.v = 0;
  }

  /** Velocidade do êmbolo no fim do passo, com a soma das forças de pressão s. */
  function velocidade(e, s, dt) {
    return (s - forcaCilindro(e) + (e.m * e.v) / dt) / (viscoso(e) + e.m / dt);
  }

  function passo(dt) {
    const { nos, els } = rede;
    for (const pr of rede.proporcionais || []) pr.atualizar(dt);
    const N = nos.length;
    const pAnt = nos.map((n) => n.p);
    let p = pAnt.slice();
    // volume de óleo dos nós: base + câmaras dos cilindros
    const V = nos.map((n) => n.V);
    for (const g of rede.gases) {
      const pa = pAnt[g.no] + BAR; // absoluta
      if (pa > g.p0) V[g.no] += BETA * (g.V0 * g.p0) / (pa * pa); // dV/dp do gás × módulo do óleo = volume de óleo equivalente
    }
    for (const e of els) {
      if (e.tipo !== 'cilindro' || e.escravo) continue; // o êmbolo 1 preso ao 2: as câmaras vão no 2
      for (const k of e.camaras) V[k.n] += e.rot ? e.volume : (e.morto || 2e-6) + Math.abs(k.a) * (k.a > 0 ? e.x : e.curso - e.x);
    }
    for (let it = 0; it < 14; it++) {
      const M = Array.from({ length: N }, () => new Float64Array(N));
      const r = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        const cdt = V[i] / (PNEU ? RT : BETA) / dt; // óleo: V/β; ar (isotérmico, em massa): V/(R·T)
        M[i][i] += cdt;
        r[i] += cdt * pAnt[i];
      }
      const cond = (a, b, g) => { M[a][a] += g; M[b][b] += g; M[a][b] -= g; M[b][a] -= g; };
      const desvio = (a, b, g, d) => { cond(a, b, g); r[a] += g * d; r[b] -= g * d; }; // q = g(pa − pb − d)
      const orif = (a, b, k) => { if (k > 0 && a !== b) cond(a, b, PNEU ? gBocal(k, p[a], p[b]) : k / Math.sqrt(Math.max(Math.abs(p[a] - p[b]), DP0))); };
      const fonte = (a, b, q) => { r[b] += q; r[a] -= q; }; // q de a para b
      for (const e of els) {
        switch (e.tipo) {
          case 'fonte': fonte(e.a, e.b, e.q); break;
          case 'ar':
            // fonte de ar: vazão máxima ou pressão ajustada (G grande)
            if (e.modo === 'q') r[e.b] += e.q;
            else { M[e.b][e.b] += e.g; r[e.b] += e.g * e.pset; }
            break;
          case 'v32':
            // válvula 3/2 interna (temporizador, sequência, vacuostato): P → A aberta ou A → escape
            if (e.aberta) orif(e.p, e.a, e.k);
            else orif(e.a, e.atm, e.k);
            break;
          case 'escape':
            if (e.modo === 'e') orif(e.a, e.atm, e.k);
            else orif(e.p, e.a, e.k);
            break;
          case 'ejetor': {
            orif(e.p, e.atm, e.k);
            // pV (absoluta, bar) cai de 0,95 com 1,5 bar até 0,15 com 7 bar na entrada
            const p1 = (p[e.p] + PATM) / BAR, m = (0.15 - 0.95) / (7 - 1.5), s = 0.15 - m * 7;
            const pV = (Math.min(p1, Math.max(0.15, m * p1 + s)) * BAR) - PATM;
            M[e.v][e.v] += e.g; r[e.v] += e.g * pV;
            break;
          }
          case 'ventosa':
            if (!e.peca) orif(e.v, e.atm, e.k);
            break;
          case 'quick':
            for (let k = 0; k < 12; k++) {
              if (e.saida && e.passo === k + 1) orif(e.p, e.a[k], e.k);
              else cond(e.a[k], e.atm, e.g);
            }
            break;
          case 'contador':
            if (e.n >= e.valor) orif(e.p, e.a, e.k);
            else orif(e.a, e.atm, e.k);
            break;
          case 'sensorAr':
            if (e.forma === 'anel') {
              if (e.peca) { cond(e.p, e.i, e.g1); cond(e.a, e.i, e.g1); cond(e.i, e.atm, e.g2); }
              else { cond(e.p, e.atm, e.g1); cond(e.a, e.atm, e.g1); cond(e.i, e.atm, e.g2); }
            } else if (e.peca || e.naMarca) orif(e.p, e.a, e.k);
            else orif(e.a, e.atm, e.k);
            break;
          case 'passo':
            // módulo sequenciador: memória P → A (ou A → escape) e válvula E A → Yn+1 (ou Yn+1 → escape)
            if (e.ligado) orif(e.p, e.a, e.k);
            else orif(e.a, e.atm, e.k);
            if (p[e.x] > P_PILOTO) orif(e.a, e.y2, e.k);
            else orif(e.y2, e.atm, e.k);
            break;
          case 'cond': cond(e.a, e.b, e.g); break;
          case 'alivio':
            if (e.modo === 'o') orif(e.a, e.b, e.k);
            else if (e.modo === 'r') {
              // q = g·(p_comando − p_ref − p_ajuste), de P para T (p_ref = 0 sem referência)
              M[e.a][e.c] += e.g; r[e.a] += e.g * e.pset;
              M[e.b][e.c] -= e.g; r[e.b] -= e.g * e.pset;
              if (e.ref !== undefined) { M[e.a][e.ref] -= e.g; M[e.b][e.ref] += e.g; }
            }
            break;
          case 'orif': orif(e.a, e.b, e.k); break;
          case 'retencao':
            if (e.modo === 'a') desvio(e.a, e.b, PNEU ? gBocal(e.k, p[e.a] - e.pc, p[e.b]) : e.k / Math.sqrt(Math.max(p[e.a] - p[e.b] - e.pc, DP0)), e.pc);
            else if (e.modo === 'p') orif(e.a, e.b, e.k);
            break;
          case 'seletor':
            orif(e.modo === 'x' ? e.x : e.y, e.a, e.k);
            break;
          case 'compensadora':
            // regulando: q (A → B) = G·(σ·(pX − pY) + κ), linear e resolvida junto (como a redutora)
            if (e.modo === 'o') orif(e.a, e.b, e.k);
            else if (e.modo === 'r') {
              const sg = e.abre ? 1 : -1, ka = e.abre ? -e.pset : e.pset;
              M[e.a][e.x] += G_RED * sg; M[e.a][e.y] -= G_RED * sg; r[e.a] -= G_RED * ka;
              M[e.b][e.x] -= G_RED * sg; M[e.b][e.y] += G_RED * sg; r[e.b] += G_RED * ka;
            }
            break;
          case 'cartucho':
            if (e.modo === 'o') orif(e.a, e.b, e.k);
            break;
          case 'divisor':
            orif(e.p, e.a, e.kA);
            orif(e.p, e.b, e.kB);
            break;
          case 'reguladora':
            if (e.modo === 'q') fonte(e.a, e.b, e.qset);
            else orif(e.a, e.b, e.k);
            break;
          case 'redutora':
            if (e.modo === 'o') orif(e.a, e.b, e.k);
            else if (e.modo === 'r') {
              // q = G·(p_ajuste − p_A), de P para A
              const gr = e.gr || G_RED;
              M[e.a][e.b] -= gr; r[e.a] -= gr * e.pset;
              M[e.b][e.b] += gr; r[e.b] += gr * e.pset;
            }
            break;
          case 'valvula':
            for (const grupo of e.geo.grupos[e.pos]) {
              const ns = grupo.map((id) => e.portas[id]).filter((x) => x !== undefined);
              for (let k = 1; k < ns.length; k++) orif(ns[0], ns[k], e.k);
            }
            break;
          case 'cilindro': {
            if (e.preso || e.escravo) break;
            const F = forcaCilindro(e) - (e.m * e.v) / dt; // a inércia entra como força conhecida do passo
            const Dn = viscoso(e) + e.m / dt;
            for (const a of e.camaras) {
              const f = PNEU ? rho(p[a.n]) : 1; // ar: a câmara que cresce pede massa ρ·A·v
              for (const b of e.camaras) M[a.n][b.n] += (f * a.a * b.a) / Dn;
              r[a.n] += (f * a.a * F) / Dn;
            }
            break;
          }
        }
      }
      // nós ligados ao tanque: pressão fixa
      for (let i = 0; i < N; i++) {
        if (nos[i].fixo === null) continue;
        M[i].fill(0);
        M[i][i] = 1;
        r[i] = nos[i].fixo;
      }
      const novo = resolver(M, r);
      if (PNEU) for (let i = 0; i < N; i++) if (novo[i] < -0.95 * PATM) novo[i] = -0.95 * PATM;
      // conjunto ativo: limitadora, retenção, batentes do cilindro
      let mudou = false;
      for (const e of els) {
        if (e.tipo === 'alivio' || e.tipo === 'retencao' || e.tipo === 'reguladora' || e.tipo === 'redutora' || e.tipo === 'seletor' || e.tipo === 'cartucho' || e.tipo === 'compensadora' || e.tipo === 'ar' || e.tipo === 'escape') {
          const m = modo(e, novo, pAnt);
          if (m !== e.modo) { e.modo = m; mudou = true; }
        } else if (e.tipo === 'cilindro' && !e.escravo) {
          const s = e.camaras.reduce((t, k) => t + k.a * novo[k.n], 0);
          // sentido do atrito: o do movimento; parado, o da força líquida (ou nenhum, se não vence o atrito estático)
          let dir;
          if (Math.abs(e.v) > 1e-6) dir = Math.sign(e.v);
          else { const liq = s - forcaBase(e); dir = Math.abs(liq) <= e.fs ? 0 : Math.sign(liq); }
          const colado = dir === 0 && e.fs > 0;
          if (dir !== e.dir) { e.dir = dir; mudou = true; }
          const vLivre = velocidade(e, s, dt);
          const fim = e.unido ? e.duplo.curso : e.curso;
          const batente = !e.rot && ((e.x >= fim - 1e-9 && vLivre > 0) || (e.x <= 1e-9 && vLivre < 0));
          const preso = batente || colado;
          if (preso !== e.preso) { e.preso = preso; mudou = true; }
        }
      }
      let dif = 0;
      for (let i = 0; i < N; i++) dif = Math.max(dif, Math.abs(novo[i] - p[i]));
      p = novo;
      if (!mudou && dif < 0.002 * BAR) break;
    }
    for (let i = 0; i < N; i++) nos[i].p = p[i];
    // divisor de vazão: a compensadora aperta o lado que passa mais
    for (const e of els) {
      if (e.tipo !== 'divisor') continue;
      const q = (k, a, b) => Math.sign(p[a] - p[b]) * k * Math.sqrt(Math.abs(p[a] - p[b]));
      const qA = q(e.kA, e.p, e.a), qB = q(e.kB, e.p, e.b), soma = Math.abs(qA) + Math.abs(qB);
      if (soma < 1e-9) continue;
      e.kA *= Math.max(0.5, Math.min(1.5, 1 - 0.8 * (qA - qB) / soma));
      e.kB *= Math.max(0.5, Math.min(1.5, 1 + 0.8 * (qA - qB) / soma));
      const mx = Math.max(e.kA, e.kB) / e.k0;
      e.kA /= mx; e.kB /= mx;
      e.qA = qA; e.qB = qB;
    }
    // vazão nos medidores (positiva de A para B)
    for (const e of els) {
      if (!e.medidor) continue;
      const dp = p[e.a] - p[e.b];
      if (PNEU) e.q = bocal(e.k, p[e.a], p[e.b]) / RHO_N; // vazão normal (m³/s)
      else e.q = Math.abs(dp) < DP0 ? (e.k * dp) / Math.sqrt(DP0) : Math.sign(dp) * e.k * Math.sqrt(Math.abs(dp));
    }
    // movimento dos cilindros
    for (const e of els) {
      if (e.tipo !== 'cilindro' || e.escravo) continue;
      if (e.preso) { e.v = 0; continue; }
      const s = e.camaras.reduce((t, k) => t + k.a * p[k.n], 0);
      let v = velocidade(e, s, dt);
      if (e.dir !== 0 && e.fd > 0 && Math.sign(v) !== e.dir) v = 0; // o atrito pára o êmbolo, não o faz voltar
      e.v = v;
      e.x = e.rot ? e.x + v * dt : Math.max(0, Math.min(e.unido ? e.duplo.curso : e.curso, e.x + v * dt));
    }
    // cilindro de múltiplas posições: a haste do êmbolo 1 encosta no 2 e os dois andam juntos (um corpo só:
    // massas, atritos e câmaras somados); separam quando a força de contato some ou o 1 está no batente e o 2 segue
    for (const e of els) {
      const a = e.duplo;
      if (!a) continue;
      if (e.unido) {
        a.x = Math.min(a.curso, e.x); a.v = e.v;
        const F1 = a.camaras.reduce((t, k) => t + k.a * p[k.n], 0) - forcaBase(a) - a.c * e.v;
        const F2 = e.cam0.reduce((t, k) => t + k.a * p[k.n], 0) - forcaBase(e) - e.c0 * e.v;
        const noBatente = a.x >= a.curso - 1e-9;
        if (e.m0 * F1 < a.m * F2 - 1e-9 || (noBatente && F2 > 0)) separarDuplo(e);
      } else if (a.x > e.x + 1e-9) {
        const m = a.m + e.m0;
        const v = (a.m * a.v + e.m0 * e.v) / m, x = Math.min(a.curso, (a.m * a.x + e.m0 * e.x) / m);
        e.x = a.x = x; e.v = a.v = v;
        e.unido = true; a.escravo = true; e.preso = false;
        e.camaras = e.cam0.concat(a.camaras); e.m = e.m0 + a.m; e.c = e.c0 + a.c; e.fd = e.fd0 + a.fd; e.fs = e.fs0 + a.fs;
      }
    }
    // posição das válvulas: mão (mouse), travas e pilotagem
    // marcas de acionamento: a ponta da haste passou pela marca neste passo? guarda o sentido em que entrou
    const marcas = {};
    for (const e of els) {
      if (e.tipo !== 'cilindro' || !e.marcas || !e.marcas.length) continue;
      const x0 = e.xAnt === undefined ? e.x : e.xAnt, x1 = e.x, tol = 0.0005; // a haste aciona a marca só quando chega na posição dela (±0,5 mm de folga numérica)
      const sentido = Math.sign(x1 - x0);
      for (const mk of e.marcas) {
        // marca com faixa: a distância da haste à faixa
        const fim = mk.x2 === undefined ? mk.x : mk.x2;
        const dist = x1 < mk.x ? mk.x - x1 : x1 > fim ? x1 - fim : 0;
        const dentro = fim >= Math.min(x0, x1) - tol && mk.x <= Math.max(x0, x1) + tol && dist <= tol + Math.abs(x1 - x0);
        const agora = dist <= tol;
        // haste que passa direto pela marca (anda mais que a folga num passo): o rolete fica acionado um instante
        // (PULSO_MARCA), como o came que passa sobre ele — senão um passo de 5 ms não chega a pilotar a válvula seguinte
        e.pulso = e.pulso || {};
        if (dentro && !agora && fim - mk.x < tol) e.pulso[mk.rotulo] = PULSO_MARCA; // só marca de um ponto; faixa já fica acionada no trecho
        else if (e.pulso[mk.rotulo] > 0) e.pulso[mk.rotulo] -= dt;
        const ativo = dentro || agora || e.pulso[mk.rotulo] > 0;
        if (ativo && !(mk.rotulo in e.naMarca)) e.naMarca[mk.rotulo] = sentido;
        if (!ativo) delete e.naMarca[mk.rotulo];
        if (mk.rotulo in e.naMarca) marcas[mk.rotulo] = e.naMarca[mk.rotulo];
      }
      e.xAnt = e.x;
    }
    SIM.marcas = marcas;
    if (FW.eletrica) {
      FW.eletrica.marcas = marcas;
      const ps = {};
      for (const q of rede.pressostatos) if (q.des) ps[q.des] = ps[q.des] || p[q.no] > q.pset;
      FW.eletrica.pressostatos = ps;
      // sensores analógicos (0…10 V pela faixa) e posição dos cilindros (transdutor de posição)
      const an = {};
      for (const sa of rede.sensoresA || []) {
        const val = sa.orif ? qRes(sa.orif.k, p[sa.orif.a], p[sa.orif.b]) : p[sa.no];
        if (sa.des) an[sa.des] = 10 * Math.max(0, Math.min(1, (val - sa.min) / ((sa.max - sa.min) || 1)));
      }
      FW.eletrica.analogicos = an;
      const pos = {};
      for (const e of els) if (e.tipo === 'cilindro' && rede.desCil[e.id] && !e.rot) pos[rede.desCil[e.id]] = { x: e.x, curso: e.curso };
      FW.eletrica.posicoes = pos;
      FW.eletrica.resolver(dt);
    }
    for (const e of els) if (e.tipo === 'valvula') atualizarValvula(e, p);
    for (const e of els) {
      if (e.tipo !== 'quick') continue;
      const ON = 1.5 * BAR, OFF = 0.5 * BAR;
      e.autoOn = p[e.auto] >= ON;
      e.saida = e.autoOn ? 1 : e.modo;
      const x = p[e.x[e.passo % 12]]; // confirmação do passo seguinte (no 12, X1)
      if (p[e.l] >= ON) { e.espera = -1; e.passo = 12; continue; }
      if (!e.autoOn) continue;
      if (e.espera < 0 && x >= ON) e.espera = 0.05;
      else if (e.espera >= 0 && x <= OFF) e.espera = -1;
      if (e.espera >= 0) {
        e.espera -= dt;
        if (e.espera <= 1e-9) { e.passo = e.passo === 12 ? 1 : e.passo + 1; e.espera = -1; }
      }
    }
    for (const e of els) {
      if (e.tipo !== 'passo') continue;
      const liga = p[e.y] > P_PILOTO || (e.tab && p[e.l] > P_PILOTO);
      const desliga = p[e.z2] > P_PILOTO || (!e.tab && p[e.l] > P_PILOTO);
      if (liga && !desliga) e.ligado = true;
      else if (desliga && !liga) e.ligado = false;
    }
    for (const e of els) {
      if (e.tipo === 'contador') {
        const sobe = p[e.x] > 0.5 * BAR;
        if (p[e.y] > 0.5 * BAR) e.n = 0;
        else if (sobe && !e.xAnt && e.n < e.valor) e.n++;
        e.xAnt = sobe;
      } else if (e.tipo === 'sensorAr') e.naMarca = !!(e.marca && FW.norm(e.marca) in marcas);
    }
    for (const e of els) {
      if (e.tipo !== 'v32') continue;
      // comando: pressão em X acima do ajuste (vacuostato: abaixo), mantida pelo tempo de atraso
      const cmd = e.vacuo ? p[e.x] < e.pset : p[e.x] > e.pset;
      e.t = cmd ? e.t + dt : 0;
      const on = cmd && e.t >= e.atraso - 1e-9;
      e.aberta = e.nf ? on : !on;
    }
    SIM.t += dt;
  }

  /** Modo de um elemento não linear para as pressões p (conjunto ativo). */
  function modo(e, p, pAnt) {
    const dp = p[e.a] - p[e.b];
    switch (e.tipo) {
      case 'ar':
        return e.g * (e.pset - p[e.b]) < e.q ? 'p' : 'q';
      case 'escape':
        // escape rápido: a pressão em A maior que em P (P despressurizado) abre A para a atmosfera
        return p[e.a] > p[e.p] + 0.05 * BAR ? 'e' : 'f';
      case 'compensadora': {
        const qReg = (q) => G_RED * (e.abre ? q[e.x] - q[e.y] - e.pset : e.pset - (q[e.x] - q[e.y]));
        const qr = qReg(p);
        if (dp <= 0) return qr > 0 ? 'o' : 'f';
        if (qr <= 0) return qReg(pAnt) > 0 && e.modo !== 'f' ? 'r' : 'f';
        if (qRes(e.k, p[e.a], p[e.b]) <= qr) return 'o';
        return 'r';
      }
      case 'cartucho': {
        const empurra = p[e.a] * e.Aa + p[e.b] * e.Ab, segura = p[e.x] * e.Ax + e.F;
        if (e.fecha) return p[e.a] * e.Aa > p[e.x] * e.Ax + e.F ? 'f' : 'o';
        return empurra > segura ? 'o' : 'f';
      }
      case 'alivio': {
        if (e.faixa) e.g = qRes(e.k, Math.max(p[e.a] - p[e.b], 0.1 * BAR), 0) / e.faixa;
        const qr = e.g * (p[e.c] - (e.ref !== undefined ? p[e.ref] : 0) - e.pset);
        if (qr <= 0 || dp <= 0) return 'f';
        if (qr <= qRes(e.k, p[e.a], p[e.b])) return 'r';
        // toda aberta só se já estava acima do ajuste no passo anterior; vindo de fechada, regula primeiro
        return pAnt[e.c] - (e.ref !== undefined ? pAnt[e.ref] : 0) > e.pset ? 'o' : 'r';
      }
      case 'seletor': {
        const dx = p[e.x] - p[e.y];
        if (Math.abs(dx) < 0.05 * BAR) return e.modo; // empate: a esfera fica onde está
        return (dx > 0) === e.maior ? 'x' : 'y';
      }
      case 'retencao':
        // bloqueável: a pilotagem em X segura a esfera fechada
        if (e.xFecha !== undefined && p[e.xFecha] * e.fi > dp - e.pc && p[e.xFecha] > 0.5 * BAR) return 'f';
        // pilotada: a pressão em X vezes a relação de áreas vence a diferença que segura a esfera
        if (e.x !== undefined && p[e.x] > 0.5 * BAR && p[e.x] * e.fi > -dp + e.pc) return 'p';
        return dp > e.pc + EPS ? 'a' : 'f';
      case 'reguladora':
        return dp > 0 && qRes(e.k, p[e.a], p[e.b]) > e.qset ? 'q' : 'o';
      case 'redutora': {
        const qReg = (e.gr || G_RED) * (e.pset - p[e.b]);
        if (dp >= 0) {
          if (qRes(e.k, p[e.a], p[e.b]) <= qReg) return 'o';
          // passou do ajuste: regula; só fecha de vez se a saída já estava acima do ajuste no passo anterior
          return qReg > 0 || pAnt[e.b] < e.pset ? 'r' : 'f';
        }
        return p[e.b] < e.pset ? 'o' : 'f';
      }
    }
    return '';
  }

  function atualizarValvula(e, p) {
    const piloto = (lado, id) => B.temPiloto(lado.tipo) && e.portas[id] !== undefined && p[e.portas[id]] > P_PILOTO;
    const segE = manual && manual.id === e.id && manual.lado === 'esq';
    const segD = manual && manual.id === e.id && manual.lado === 'dir';
    // solenoide: a bobina com a marca do lado (Y1…) está ligada na parte elétrica
    const eletro = (marca) => !!(marca && FW.eletrica && FW.eletrica.solenoide(marca));
    // came / rolete: a marca do cilindro com esse nome está acionada; rolete escamoteável: só no sentido escolhido
    const mec = (lado, marca, sentido) => {
      const m = FW.norm(marca);
      if (!m || !B.ehMecanico(lado.tipo) || !SIM.marcas || !(m in SIM.marcas)) return false;
      if (!lado.tipo.split('+').includes('gatilho') || sentido === 'ambos') return true;
      return sentido === 'ida' ? SIM.marcas[m] > 0 : SIM.marcas[m] < 0;
    };
    const actE = segE || e.travaE || piloto(e.esq, 'X') || eletro(e.marcaEsq) || mec(e.esq, e.marcaEsq, e.sentidoEsq);
    const actD = segD || e.travaD || piloto(e.dir, 'Y') || eletro(e.marcaDir) || mec(e.dir, e.marcaDir, e.sentidoDir);
    const ultimo = e.geo.nPos - 1;
    if (actE && !actD) e.pos = 0;
    else if (actD && !actE) e.pos = ultimo;
    else if (!actE && !actD) {
      // sem acionamento: as molas devolvem (as duas = centro, ou a posição normal na de 2 posições; uma só = o quadro do lado dela)
      if (e.esq.mola && e.dir.mola) e.pos = e.geo.nPos === 3 ? 1 : e.geo.normal; // 2 posições: volta à normal
      else if (e.dir.mola) e.pos = ultimo;
      else if (e.esq.mola) e.pos = 0;
    }
  }

  /** Eliminação de Gauss com pivotamento parcial. */
  function resolver(M, r) {
    const N = r.length;
    const x = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      let piv = k, maior = Math.abs(M[k][k]);
      for (let i = k + 1; i < N; i++) if (Math.abs(M[i][k]) > maior) { maior = Math.abs(M[i][k]); piv = i; }
      if (maior < 1e-30) continue;
      if (piv !== k) { [M[k], M[piv]] = [M[piv], M[k]]; [r[k], r[piv]] = [r[piv], r[k]]; }
      for (let i = k + 1; i < N; i++) {
        const f = M[i][k] / M[k][k];
        if (!f) continue;
        for (let j = k; j < N; j++) M[i][j] -= f * M[k][j];
        r[i] -= f * r[k];
      }
    }
    for (let k = N - 1; k >= 0; k--) {
      let s = r[k];
      for (let j = k + 1; j < N; j++) s -= M[k][j] * x[j];
      x[k] = Math.abs(M[k][k]) < 1e-30 ? 0 : s / M[k][k];
    }
    return Array.from(x);
  }

  /* =============================================================
   * Estado para o desenho
   * ============================================================= */
  const COR_ALTA = '#b0151c'; // vermelho escuro: p ≥ 50 % da máxima
  const COR_BAIXA = '#c98a00'; // ocre: com pressão, abaixo de 50 %
  const COR_AR = '#1d4f91'; // pneumática: azul escuro com pressão

  function publicar() {
    const est = {};
    const { nos, els } = rede;
    for (const e of els) {
      if (e.tacometro) est[e.id] = { lmin: (e.v * e.Dr) / LMIN, rpm: (e.v * 60) / (2 * Math.PI) };
      else if (e.tipo === 'cilindro' && e.rot) est[e.id] = { rpm: (e.v * 60) / (2 * Math.PI), ang: e.x };
      else if (e.tipo === 'cilindro') {
        est[e.id] = { pos: e.x / e.curso, mm: e.x / MM, v: e.v, F: e.camaras.reduce((t, k) => t + k.a * nos[k.n].p, 0) };
        if (e.duplo) est[e.id].pos1 = e.duplo.x / e.curso; // êmbolo 1 na escala do curso todo (0…0,5)
      }
      else if (e.tipo === 'valvula') est[e.id] = { desloc: (e.geo.normal - e.pos) * e.geo.W, pos: e.pos };
      else if (e.medidor) est[e.id] = { lmin: e.q / LMIN };
      else if (e.fechado !== undefined) est[e.id] = { fechado: e.fechado };
      else if (e.tipo === 'seletor') {
        if (e.maior) {
          // OU: a esfera vai para o lado da entrada de menor pressão (+1 direita, -1 esquerda) e fica onde estava se empatar
          const d = nos[e.x].p - nos[e.y].p;
          if (d > 0.01 * BAR) e.lado = 1; else if (d < -0.01 * BAR) e.lado = -1;
          est[e.id] = { lado: e.lado || -1 };
        } else {
          // E: o êmbolo vai para o lado da entrada sem pressão e a fecha; com as duas entradas pressurizadas fica no centro (0)
          const px = nos[e.x].p > 0.1 * BAR, py = nos[e.y].p > 0.1 * BAR;
          if (px && py) e.lado = 0; else if (px) e.lado = 1; else if (py) e.lado = -1;
          est[e.id] = { lado: e.lado || 0 };
        }
      }
      else if (e.tipo === 'passo') est[e.id] = { ligado: e.ligado };
      else if (e.tipo === 'ventosa') est[e.id] = { peca: e.peca, preso: e.peca && nos[e.v].p < -0.25 * BAR, bar: nos[e.v].p / BAR };
      else if (e.tipo === 'contador') est[e.id] = { resta: e.valor - e.n, saida: e.n >= e.valor };
      else if (e.tipo === 'quick') est[e.id] = { passo: e.passo, auto: e.autoOn };
      else if (e.tipo === 'sensorAr') est[e.id] = { peca: e.peca || !!e.naMarca };
    }
    for (const m of rede.medidas || []) {
      const bar = Math.max(0, nos[m.no].p / BAR);
      // ar armazenado em litros à pressão atmosférica (litros normais): V · (p manométrica + 1 atm) / 1 atm
      est[m.id] = m.V ? { bar, ar: m.V * (1 + bar / 1.01325) } : { bar };
    }
    for (const pr of rede.proporcionais || []) if (pr.estado.y !== undefined) est[pr.id] = { y: pr.estado.y };
    for (const c of SIM.doc.componentes) {
      if (c.tipo === 'manometro') {
        const i = rede.no(c.id, 'P');
        est[c.id] = { p: Math.max(0, nos[i].p), escala: SIM.escala, bar: Math.max(0, nos[i].p) / BAR };
      } else if (c.tipo === 'manometroDif') {
        const dp = nos[rede.no(c.id, 'A')].p - nos[rede.no(c.id, 'B')].p;
        est[c.id] = { p: dp, escala: SIM.escala, bar: dp / BAR };
      } else if (c.tipo === 'indicadorPressao') {
        est[c.id] = { aceso: nos[rede.no(c.id, 'P')].p > Number(B.prop(c, 'pressaoComutacao')) * BAR };
      }
    }
    const lin = {};
    for (const l of SIM.doc.linhas) {
      const i = rede.no(l.a.c, l.a.p);
      if (i === undefined) continue;
      const f = nos[i].p / SIM.escala;
      if (nos[i].p < (PNEU ? 0.1 : 0.3) * BAR) continue;
      lin[l.id] = {
        cor: PNEU ? COR_AR : f >= 0.5 ? COR_ALTA : COR_BAIXA,
        larg: f >= 0.9 ? 0.95 : f >= 0.75 ? 0.75 : f >= 0.5 ? 0.6 : 0.45,
      };
    }
    if (FW.eletrica) Object.assign(est, FW.eletrica.estado);
    SIM.estado = est;
    SIM.linhas = lin;
    FW.emit('simulacao');
  }

  /* =============================================================
   * Controle: iniciar, pausar, parar, cliques
   * ============================================================= */
  function laco(t) {
    quadro = requestAnimationFrame(laco);
    if (SIM.pausado) { ultimo = t; return; }
    // no máximo 50 ms por quadro (aba em segundo plano), vezes a velocidade escolhida (câmera lenta ou acelerada)
    let real = Math.min(0.05, (t - (ultimo || t)) / 1000) * (SIM.velocidade || 1);
    ultimo = t;
    while (real > 1e-9) { const d = Math.min(DT, real); passo(d); real -= d; }
    publicar();
  }

  SIM.iniciar = function () {
    if (SIM.ativo) { SIM.pausado = false; FW.emit('modo'); return; }
    SIM.doc = docSimulado();
    rede = montar();
    if (FW.eletrica) FW.eletrica.montar();
    SIM.ativo = true;
    SIM.pausado = false;
    SIM.t = 0;
    SIM.marcas = {};
    FW.modo = 'simulacao';
    manual = null;
    publicar();
    ultimo = 0;
    quadro = requestAnimationFrame(laco);
    FW.emit('modo');
  };

  SIM.pausar = function () {
    if (!SIM.ativo) return;
    SIM.pausado = !SIM.pausado;
    FW.emit('modo');
  };

  SIM.parar = function () {
    if (!SIM.ativo) return;
    cancelAnimationFrame(quadro);
    SIM.ativo = false;
    SIM.pausado = false;
    rede = null;
    if (FW.eletrica) FW.eletrica.parar();
    manual = null;
    SIM.estado = {};
    SIM.linhas = {};
    FW.modo = 'edicao';
    FW.emit('modo');
    FW.emit('simulacao');
  };

  /** Avança a simulação sem o relógio (testes). */
  /** Passo a passo: inicia pausada (se parada) e avança um intervalo curto do tempo da simulação. */
  SIM.passoAPasso = function (segundos) {
    if (!SIM.ativo) SIM.iniciar();
    if (!SIM.pausado) { SIM.pausado = true; FW.emit('modo'); }
    SIM.avancar(segundos || 0.1);
  };

  SIM.avancar = function (segundos) {
    if (!SIM.ativo) return;
    for (let t = 0; t < segundos; t += DT) passo(DT);
    publicar();
  };

  /** Pressão (bar) numa conexão, para testes e para o manômetro. */
  SIM.pressao = function (idComp, porta) {
    if (!rede) return 0;
    const i = rede.no(idComp, porta);
    return i === undefined ? 0 : rede.nos[i].p / BAR;
  };

  /** Rotação (rpm) de um motor, para testes. */
  SIM.rotacao = function (idComp) {
    const e = rede && rede.els.find((x) => x.rot && x.id === idComp);
    return e ? (e.v * 60) / (2 * Math.PI) : 0;
  };

  /** Vazão (l/min) num medidor de vazão, para testes. */
  SIM.vazao = function (idComp) {
    const e = rede && rede.els.find((x) => (x.medidor || x.tacometro) && x.id === idComp);
    if (!e) return 0;
    return e.tacometro ? (e.v * e.Dr) / LMIN : e.q / LMIN;
  };

  /** Clique na simulação: aciona o lado da válvula sob o mouse enquanto segura; Shift trava. */
  SIM.pressionar = function (idComp, xLocal, travar) {
    if (!rede) return;
    // contato elétrico (botão, chave, fim de curso)
    if (FW.eletrica && FW.eletrica.pressionar(idComp, travar, xLocal)) {
      for (const e of rede.els) if (e.tipo === 'valvula') atualizarValvula(e, rede.nos.map((n) => n.p));
      publicar();
      return;
    }
    const reg = rede.els.find((x) => x.fechado !== undefined && x.id === idComp);
    if (reg) {
      // registro: cada clique abre ou fecha
      reg.fechado = !reg.fechado;
      reg.k = reg.fechado ? 0 : reg.k0;
      publicar();
      return;
    }
    const q = rede.els.find((x) => x.clique && x.id === idComp);
    if (q) {
      // ventosa / sensor de ar: põe ou tira a peça; contador: zera
      if (q.clique === 'peca') q.peca = !q.peca;
      else if (q.clique === 'passo') { q.passo = q.passo === 12 ? 1 : q.passo + 1; q.espera = -1; } // botão manual: um passo
      else { q.n = 0; q.xAnt = false; }
      publicar();
      return;
    }
    const e = rede.els.find((x) => x.tipo === 'valvula' && x.id === idComp);
    if (!e) return;
    const usavel = (l) => l.tipo !== 'nenhum';
    let lado = xLocal < e.geo.centro ? 'esq' : 'dir';
    if (!usavel(e[lado])) lado = lado === 'esq' ? 'dir' : 'esq';
    if (!usavel(e[lado])) return;
    // botão com trava (retentivo): um clique liga, o seguinte desliga — sem precisar do Shift
    if (travar || e[lado].tipo === 'botaoTrava' || e[lado].tipo === 'alavancaTrava') {
      const k = lado === 'esq' ? 'travaE' : 'travaD';
      e[k] = !e[k];
      if (e[k]) e[k === 'travaE' ? 'travaD' : 'travaE'] = false; // não fica travada dos dois lados
    } else {
      manual = { id: idComp, lado };
    }
    atualizarValvula(e, rede.nos.map((n) => n.p));
    publicar();
  };

  SIM.soltar = function () {
    if (FW.eletrica) FW.eletrica.soltar();
    if (!manual) return;
    manual = null;
    if (rede) {
      for (const e of rede.els) if (e.tipo === 'valvula') atualizarValvula(e, rede.nos.map((n) => n.p));
      publicar();
    }
  };
})();
