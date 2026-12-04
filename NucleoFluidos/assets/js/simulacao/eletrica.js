/* Simulação da parte elétrica: comando em 24 V CC como rede resistiva.
 *
 * Nós: conexões elétricas unidas pelas linhas elétricas (e junções). Contato fechado = 0,001 Ω (une os nós).
 * Fontes: +24 V e 0 V são potenciais fixos. Cargas são resistências; cada uma "liga" com a corrente mínima do modelo:
 *   relé (e temporizados, contador) 100 Ω e 0,1 A · solenoide de válvula 128 Ω e 0,17 A · lâmpada/buzina 100 Ω e 0,01 A ·
 *   solenoide de tração 128 Ω · motor CC (R, força contraeletromotriz k2·ω, torque k1·i) ·
 *   amperímetro 0,001 Ω (mede a corrente) · voltímetro sem corrente (mede a diferença de potencial).
 * As tensões dos nós saem de um sistema linear (análise nodal); nó sem caminho até uma fonte fica "solto" (sem tensão).
 * Cada bobina tem uma SAÍDA, que é o que move os contatos com a mesma marca (K1):
 *   relé e solenoide: saída = ligada; retardo na ligação: liga depois de "tempo" ligada;
 *   retardo no desligamento: continua "tempo" depois de desligar; contador: conta subidas e liga ao chegar ao valor
 *   (zera pela bobina de reposição R1–R2). Limitador de corrente de partida: relé (IN–0V) com o contato 24V–OUT,
 *   que limita a corrente a "corrente máxima" durante "duração" logo depois de fechar.
 * Como os relés mudam os próprios contatos (selo, intertravamento), repete-se até estabilizar.
 * Contatos de fim de curso e sensores seguem as marcas do cilindro (FW.eletrica.marcas, vindas da parte fluida);
 * contatos de pressostato seguem FW.eletrica.pressostatos (marca do pressostato → pressão acima do ajuste).
 * A bobina de solenoide Y1 aciona o lado da válvula que tem a marca Y1 (FW.eletrica.solenoide).
 * Outros módulos (digital, GRAFCET, analógico) entram por FW.eletrica.extensoes: {montar(r, no), fontes(r), depois(r, dt)}.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const D = FW.doc;
  const B = FW.biblioteca;

  const SENSORES = ['fimCurso', 'rolete', 'indutivo', 'capacitivo', 'optico', 'reed'];
  const R_FECHADO = 0.001;
  // resistência e corrente mínima de cada carga
  const CARGA = {
    rele: [100, 0.1], retardoLiga: [100, 0.1], retardoDesliga: [100, 0.1], contador: [100, 0.01],
    solenoide: [128, 0.17], lampada: [100, 0.01], buzina: [100, 0.01], solenoideTracao: [128, 0.17], limitador: [100, 0.1],
  };
  // motor CC 24 V das esteiras: pontos nominal (1 N·m, 1,5 A) e de partida (9 N·m, 9 A)
  function motorCC(n0, mExt) {
    const vRef = 24, MNom = 1, iNom = 1.5, MStall = 9, iStall = 9;
    const w0 = (2 * Math.PI * n0) / 60;
    const k1 = (MStall - MNom) / (iStall - iNom), M0 = k1 * iNom - MNom;
    const slope = -MStall / w0, seg = -slope * w0;
    const R = (k1 * vRef) / (seg + M0);
    const k2 = (slope * ((R * M0) / k1 - vRef)) / seg;
    return { R, k1, k2, M0, J: 1.5 / n0, MExt: mExt, w: 0, ang: 0 };
  }

  let rede = null;
  const EL = (FW.eletrica = {
    estado: {}, // por componente: {acionado} nos contatos, {ligado, contagem, i, v} nas cargas e medidores
    marcas: {},
    pressostatos: {},
    curto: false,
    extensoes: [],
    ativo: () => !!rede,
    R_FECHADO,
    CARGA,
  });

  /** Monta a rede elétrica do desenho atual. */
  EL.montar = function () {
    const doc = FW.sim.doc || D.atual;
    const pai = {};
    const raiz = (k) => { while (pai[k] !== k) { pai[k] = pai[pai[k]]; k = pai[k]; } return k; };
    const chave = (c, p) => c + ':' + p;
    const eletrica = (c) => { const d = B.def(c.tipo); return !!d && (d.familia === 'eletrica' || d.portas(c).some((p) => p.tipo === 'eletrica')); };
    for (const c of doc.componentes) {
      if (!eletrica(c) && c.tipo !== 'juncao') continue;
      for (const p of B.def(c.tipo).portas(c)) if (c.tipo === 'juncao' || p.tipo === 'eletrica') pai[chave(c.id, p.id)] = chave(c.id, p.id);
    }
    for (const l of doc.linhas) {
      if (l.tipo !== 'eletrica') continue;
      const a = chave(l.a.c, l.a.p), b = chave(l.b.c, l.b.p);
      if (a in pai && b in pai) pai[raiz(a)] = raiz(b);
    }
    const no = (c, p) => (chave(c.id, p) in pai ? raiz(chave(c.id, p)) : chave(c.id, p) + '#solto');
    const r = { mais: [], zero: [], fixos: [], contatos: [], cargas: [], medidores: [], motores: [], manual: {}, travado: {}, saida: {}, no, doc };
    for (const c of doc.componentes) {
      if (!eletrica(c)) continue;
      const des = (c.des || '').trim();
      if (c.tipo === 'fonte24') { r.mais.push(no(c, 'A')); (r.fontesIds = r.fontesIds || []).push(c.id); }
      else if (c.tipo === 'fonte0') { r.zero.push(no(c, 'A')); (r.fontesIds = r.fontesIds || []).push(c.id); }
      else if (c.tipo === 'contato') {
        const f = B.prop(c, 'funcao');
        const k = { id: c.id, des, funcao: f, ac: B.prop(c, 'acionamento') };
        if (f === 'comutador') Object.assign(k, { c: no(c, 'C'), nf: no(c, 'NF'), na: no(c, 'NA') });
        else if (f === 'duplo') {
          // botoeira com dois contatos no mesmo acionamento: NA (A–B) e NF (A2–B2)
          Object.assign(k, { funcao: 'NA', a: no(c, 'A'), b: no(c, 'B') });
          r.contatos.push(Object.assign({}, k, { funcao: 'NF', a: no(c, 'A2'), b: no(c, 'B2') }));
        } else Object.assign(k, { a: no(c, 'A'), b: no(c, 'B') });
        r.contatos.push(k);
      } else if (c.tipo === 'bobina' || c.tipo === 'lampada' || c.tipo === 'buzina' || c.tipo === 'solenoideTracao') {
        const [p1, p2] = c.tipo === 'bobina' ? ['A1', 'A2'] : ['A', 'B'];
        const funcao = c.tipo === 'bobina' ? B.prop(c, 'funcao') : c.tipo;
        const [R, iMin] = CARGA[funcao] || CARGA.rele;
        const g = { id: c.id, tipo: c.tipo, funcao, des, a: no(c, p1), b: no(c, p2), R, iMin, ligado: false, saida: false, t: 0, contagem: 0, i: 0 };
        if (funcao === 'contador') Object.assign(g, { r1: no(c, 'R1'), r2: no(c, 'R2'), valor: Number(B.prop(c, 'valor')) || 1, reposto: false });
        if (/^retardo/.test(funcao)) g.tempo = Number(B.prop(c, 'tempo')) || 0;
        r.cargas.push(g);
      } else if (c.tipo === 'limitadorPartida') {
        // relé IN–0V e contato 24V–OUT (o contato não tem marca: é interno)
        const g = { id: c.id, tipo: c.tipo, funcao: 'limitador', des: '', a: no(c, 'IN'), b: no(c, 'ZERO'), R: 100, iMin: 0.1, ligado: false, saida: false, t: 0, i: 0,
          pa: no(c, 'V24'), pb: no(c, 'OUT'), iMax: Number(B.prop(c, 'correnteMax')) || 2, duracao: (Number(B.prop(c, 'duracao')) || 50) / 1000, tLig: 0, limitando: false };
        r.cargas.push(g);
      } else if (c.tipo === 'motorCC') {
        r.motores.push(Object.assign({ id: c.id, a: no(c, 'A'), b: no(c, 'B'), i: 0 }, motorCC(Number(B.prop(c, 'rotacao')) || 75, Number(B.prop(c, 'torque')) || 0)));
      } else if (c.tipo === 'amperimetro' || c.tipo === 'voltimetro') {
        r.medidores.push({ id: c.id, tipo: c.tipo, a: no(c, 'A'), b: no(c, 'B'), v: 0, i: 0 });
      }
    }
    for (const x of EL.extensoes) if (x.montar) x.montar(r, doc);
    rede = r;
    EL.marcas = {};
    EL.pressostatos = {};
    EL.resolver(0);
  };

  EL.parar = function () {
    if (rede) for (const x of EL.extensoes) if (x.parar) x.parar(rede);
    rede = null; EL.estado = {}; EL.curto = false;
  };

  /** Contato acionado? */
  function acionado(k) {
    if (k.ac === 'rele') return !!(k.des && rede.saida[FW.norm(k.des)]);
    if (k.ac === 'trava') return !!rede.travado[k.id];
    // fim de curso / sensores: a marca do cilindro com o mesmo nome (o valor guarda o sentido, pode ser 0)
    if (SENSORES.includes(k.ac) && k.des && FW.norm(k.des) in EL.marcas) return true;
    if (k.ac === 'pressostato' && k.des && EL.pressostatos[k.des]) return true;
    return !!rede.manual[k.id] || !!rede.travado[k.id];
  }

  /** Resolve G·v = I (eliminação de Gauss com pivô parcial). */
  function resolverLinear(n, G, I) {
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let l = col + 1; l < n; l++) if (Math.abs(G[l][col]) > Math.abs(G[piv][col])) piv = l;
      if (piv !== col) { [G[piv], G[col]] = [G[col], G[piv]]; [I[piv], I[col]] = [I[col], I[piv]]; }
      const d = G[col][col];
      if (Math.abs(d) < 1e-30) continue;
      for (let l = col + 1; l < n; l++) {
        const f = G[l][col] / d;
        if (!f) continue;
        for (let k = col; k < n; k++) G[l][k] -= f * G[col][k];
        I[l] -= f * I[col];
      }
    }
    const v = new Array(n).fill(0);
    for (let l = n - 1; l >= 0; l--) {
      let s = I[l];
      for (let k = l + 1; k < n; k++) s -= G[l][k] * v[k];
      v[l] = Math.abs(G[l][l]) < 1e-30 ? 0 : s / G[l][l];
    }
    return v;
  }

  /** Tensões dos nós com os contatos atuais; devolve se alguma saída mudou. */
  function circuito() {
    const pai = {};
    const raiz = (k) => { if (!(k in pai)) pai[k] = k; while (pai[k] !== k) { pai[k] = pai[pai[k]]; k = pai[k]; } return k; };
    const unir = (a, b) => { pai[raiz(a)] = raiz(b); };
    for (const k of rede.contatos) {
      const on = acionado(k);
      if (k.funcao === 'comutador') unir(k.c, on ? k.na : k.nf);
      else if ((k.funcao === 'NA') === on) unir(k.a, k.b);
    }
    for (const x of EL.extensoes) if (x.unir) x.unir(rede, unir);
    // potenciais fixos: +24 V, 0 V e as fontes dos outros módulos (saídas do módulo digital, sinais analógicos)
    const fixo = {};
    let curto = false;
    const fixar = (n, v) => { const k = raiz(n); if (k in fixo && Math.abs(fixo[k] - v) > 1e-6) curto = true; fixo[k] = k in fixo ? Math.min(fixo[k], v) : v; };
    for (const n of rede.mais) fixar(n, 24);
    for (const n of rede.zero) fixar(n, 0);
    for (const x of EL.extensoes) if (x.fontes) for (const [n, v] of x.fontes(rede)) fixar(n, v);
    EL.curto = curto;
    // elementos de dois terminais: [nó a, nó b, condutância, fonte em série (V)]
    const els = [];
    for (const g of rede.cargas) {
      els.push([g.a, g.b, 1 / g.R, 0, g]);
      if (g.funcao === 'contador') els.push([g.r1, g.r2, 1 / g.R, 0, null]);
    }
    for (const m of rede.motores) els.push([m.a, m.b, 1 / m.R, m.k2 * m.w, m]);
    for (const m of rede.medidores) if (m.tipo === 'amperimetro') els.push([m.a, m.b, 1 / R_FECHADO, 0, m]);
    // contato 24V–OUT do limitador: 0,001 Ω (a corrente dele é medida para decidir se limita)
    for (const g of rede.cargas) if (g.funcao === 'limitador' && g.saida && !g.limitando) els.push([g.pa, g.pb, 1 / R_FECHADO, 0, null]);
    for (const x of EL.extensoes) if (x.elementos) for (const e of x.elementos(rede)) els.push(e);
    // corrente imposta pelo limitador de partida enquanto limita
    const injecoes = [];
    for (const g of rede.cargas) if (g.funcao === 'limitador' && g.saida && g.limitando) injecoes.push([g.pa, g.pb, g.iMax]);
    // incógnitas: nós que não são fixos
    const idx = {};
    let n = 0;
    const nos = new Set();
    for (const [a, b] of els) { nos.add(raiz(a)); nos.add(raiz(b)); }
    for (const [a, b] of injecoes) { nos.add(raiz(a)); nos.add(raiz(b)); }
    for (const k of nos) if (!(k in fixo)) idx[k] = n++;
    const G = Array.from({ length: n }, () => new Array(n).fill(0));
    const I = new Array(n).fill(0);
    const pot = (k) => (k in fixo ? fixo[k] : null);
    const ligado = {}; // nó → tem caminho até um potencial fixo
    const viz = {};
    for (const [a0, b0, g, e] of els) {
      const a = raiz(a0), b = raiz(b0);
      if (a === b) continue;
      (viz[a] = viz[a] || []).push(b); (viz[b] = viz[b] || []).push(a);
      const ia = idx[a], ib = idx[b];
      if (ia !== undefined) { G[ia][ia] += g; I[ia] += g * e; if (ib !== undefined) G[ia][ib] -= g; else I[ia] += g * pot(b); }
      if (ib !== undefined) { G[ib][ib] += g; I[ib] -= g * e; if (ia !== undefined) G[ib][ia] -= g; else I[ib] += g * pot(a); }
    }
    for (const [a0, b0, i] of injecoes) {
      const a = raiz(a0), b = raiz(b0);
      (viz[a] = viz[a] || []).push(b); (viz[b] = viz[b] || []).push(a);
      if (idx[a] !== undefined) I[idx[a]] -= i;
      if (idx[b] !== undefined) I[idx[b]] += i;
    }
    for (let k = 0; k < n; k++) G[k][k] += 1e-12;
    const v = n ? resolverLinear(n, G, I) : [];
    // nós soltos (sem caminho até uma fonte): sem tensão
    const fila = Object.keys(fixo);
    for (const k of fila) ligado[k] = true;
    while (fila.length) { const k = fila.pop(); for (const q of viz[k] || []) if (!ligado[q]) { ligado[q] = true; fila.push(q); } }
    const tensao = (n0) => { const k = raiz(n0); if (!ligado[k]) return null; return k in fixo ? fixo[k] : v[idx[k]]; };
    rede.tensao = tensao;
    const corrente = (a0, b0, g, e) => { const va = tensao(a0), vb = tensao(b0); return va === null || vb === null ? 0 : g * (va - vb - e); };
    let mudou = false;
    for (const g of rede.cargas) {
      g.i = corrente(g.a, g.b, 1 / g.R, 0);
      g.ligado = Math.abs(g.i) >= g.iMin;
      if (g.funcao === 'contador') g.repor = Math.abs(corrente(g.r1, g.r2, 1 / g.R, 0)) >= g.iMin;
      if (g.funcao === 'limitador') g.iSaida = g.saida ? (g.limitando ? g.iMax : corrente(g.pa, g.pb, 1 / R_FECHADO, 0)) : 0;
      // saída imediata: relé, solenoide, lâmpada, buzina e limitador
      if (!/^retardo/.test(g.funcao) && g.funcao !== 'contador' && g.saida !== g.ligado) {
        g.saida = g.ligado; mudou = true;
        if (g.funcao === 'limitador' && g.saida) { g.tLig = 0; g.limitando = false; }
      }
    }
    for (const m of rede.motores) m.i = corrente(m.a, m.b, 1 / m.R, m.k2 * m.w);
    for (const m of rede.medidores) {
      const va = tensao(m.a), vb = tensao(m.b);
      m.v = va === null || vb === null ? 0 : va - vb;
      m.i = m.tipo === 'amperimetro' ? m.v / R_FECHADO : 0;
    }
    // limitador: começa a limitar se a corrente pedida passar do máximo logo depois de fechar
    for (const g of rede.cargas) {
      if (g.funcao !== 'limitador' || !g.saida || g.limitando || g.tLig >= g.duracao) continue;
      if (Math.abs(g.iSaida) > g.iMax) { g.limitando = true; mudou = true; }
    }
    atualizarSaidas();
    return mudou;
  }

  function atualizarSaidas() {
    const s = {};
    for (const g of rede.cargas) if (g.saida && g.des) s[g.des] = true;
    for (const x of EL.extensoes) if (x.saidas) x.saidas(rede, s);
    // nomes sem diferença de maiúsculas (K1 = k1)
    const n = {};
    for (const k in s) if (s[k]) n[FW.norm(k)] = true;
    rede.saida = n;
  }

  /** Tempos e contagem: avança dt; devolve se alguma saída mudou. */
  function tempos(dt) {
    let mudou = false;
    for (const g of rede.cargas) {
      let saida = g.saida;
      if (g.funcao === 'retardoLiga') {
        g.t = g.ligado ? g.t + dt : 0;
        saida = g.ligado && g.t >= g.tempo - 1e-9;
      } else if (g.funcao === 'retardoDesliga') {
        if (g.ligado) { g.t = 0; saida = true; } else { g.t += dt; saida = g.saida && g.t < g.tempo - 1e-9; }
      } else if (g.funcao === 'contador') {
        if (g.repor) { g.contagem = 0; }
        else if (g.ligado && !g.antes) g.contagem++;
        g.antes = g.ligado;
        saida = !g.repor && g.contagem >= g.valor;
      } else if (g.funcao === 'limitador') {
        if (g.saida) {
          g.tLig += dt;
          if (g.limitando && g.tLig >= g.duracao) { g.limitando = false; mudou = true; }
        }
        continue;
      } else continue;
      if (saida !== g.saida) { g.saida = saida; mudou = true; }
    }
    if (mudou) atualizarSaidas();
    return mudou;
  }

  /** Motores: torque k1·i contra a carga e o atrito; integra a rotação. */
  function mecanica(dt) {
    for (const m of rede.motores) {
      const M = m.MExt + m.M0;
      const Mw = Math.max(-M, Math.min(M, 1000 * m.w));
      const a = (m.k1 * m.i - Mw) / m.J;
      m.w += a * dt;
      m.ang = (m.ang + m.w * dt) % (2 * Math.PI);
    }
  }

  /** Resolve o circuito; com dt > 0 também avança os relés temporizados, o contador e os motores. */
  EL.resolver = function (dt) {
    if (!rede) return;
    if (dt > 0 && rede.motores.length) {
      // passos curtos para o motor (constante de tempo de alguns ms)
      const n = Math.max(1, Math.ceil(dt / 0.001));
      for (let k = 0; k < n; k++) { circuito(); mecanica(dt / n); }
    }
    for (let volta = 0; volta < 12; volta++) {
      let mudou = circuito();
      if (volta === 0 && dt > 0) mudou = tempos(dt) || mudou;
      else mudou = tempos(0) || mudou;
      for (const x of EL.extensoes) if (x.depois && x.depois(rede, volta === 0 ? dt : 0)) mudou = true;
      if (!mudou) break;
    }
    const est = {};
    for (const k of rede.contatos) est[k.id] = { acionado: acionado(k) };
    for (const g of rede.cargas) est[g.id] = { ligado: g.funcao === 'limitador' ? g.saida : g.ligado, contagem: g.funcao === 'contador' ? g.contagem : undefined, i: g.i, limitando: g.limitando };
    for (const m of rede.motores) est[m.id] = { ligado: Math.abs(m.w) > 0.05, rpm: (m.w * 30) / Math.PI, ang: m.ang, i: m.i };
    for (const m of rede.medidores) est[m.id] = { v: m.v, i: m.i };
    for (const x of EL.extensoes) if (x.estado) x.estado(rede, est);
    if (EL.curto) for (const id of rede.fontesIds || []) est[id] = { curto: true };
    EL.estado = est;
  };

  /** Tensão de uma conexão (V) durante a simulação, ou null se solta. */
  EL.tensao = function (idComp, porta) {
    if (!rede || !rede.tensao) return null;
    const c = (rede.doc.componentes || []).find((q) => q.id === idComp);
    return c ? rede.tensao(rede.no(c, porta)) : null;
  };

  /** Bobina de solenoide com essa marca está ligada? (lido pela válvula) */
  EL.solenoide = function (marca) {
    if (!rede || !marca) return false;
    const m = String(marca).trim();
    if (rede.cargas.some((g) => g.funcao === 'solenoide' && g.ligado && FW.norm(g.des) === FW.norm(m))) return true;
    return EL.extensoes.some((x) => x.solenoide && x.solenoide(rede, m));
  };

  /** Clique num contato na simulação: botão = enquanto segura; chave, fim de curso e sensores = alterna. */
  EL.pressionar = function (idComp, travar, xLocal) {
    if (!rede) return false;
    for (const x of EL.extensoes) if (x.pressionar && x.pressionar(rede, idComp, travar, xLocal)) { EL.resolver(0); return true; }
    const k = rede.contatos.find((q) => q.id === idComp);
    if (!k || k.ac === 'rele') return false;
    // contatos com a mesma marca e o mesmo acionamento manual são o mesmo botão (ex.: S1 com um NA e um NF)
    const grupo = rede.contatos.filter((q) => q.id === k.id || (k.des && ['botao', 'trava'].includes(k.ac) && q.des === k.des && q.ac === k.ac));
    if (k.ac === 'botao' && !travar) for (const q of grupo) rede.manual[q.id] = true;
    else { const v = !rede.travado[k.id]; for (const q of grupo) rede.travado[q.id] = v; }
    EL.resolver(0);
    return true;
  };

  EL.soltar = function () {
    if (!rede) return;
    rede.manual = {};
    for (const x of EL.extensoes) if (x.soltar) x.soltar(rede);
    EL.resolver(0);
  };
})();
