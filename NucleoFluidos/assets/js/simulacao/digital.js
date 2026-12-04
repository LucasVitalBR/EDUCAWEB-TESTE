/* Simulação digital (módulo digital / blocos lógicos), extensão de FW.eletrica.
 *
 * Comportamento dos blocos digitais:
 *  - entrada digital: conexão elétrica com 1000 Ω para o 0 V; vale 1 com corrente > 0,01 A (tensão > 10 V) ou clicada;
 *    dentro do módulo só vale 1 com o módulo alimentado (corrente 24V–0V do módulo ≥ 5/10000 A);
 *  - saída digital: em 1 põe 24 V na conexão A (dentro do módulo: na conexão Qx, se alimentado); atraso de um ciclo;
 *  - entradas soltas: AND/NAND/NOT valem 1; OR/NOR/XOR e as das funções especiais valem 0;
 *  - marcador: repete a entrada com um ciclo de atraso (valor inicial ajustável);
 *  - temporizadores com os tempos em segundos (no .ct vêm em décimos de segundo).
 * A cada passo da simulação os blocos são avaliados em ciclos (CYCLE_TIME_D = 10 µs) até nenhuma saída mudar,
 * o que reproduz as bordas (AND com borda, relé de impulso…) e as realimentações (auto-retenção feita com portas).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const B = FW.biblioteca;
  const EL = FW.eletrica;
  const R_ENTRADA = 1000, I_ENTRADA = 0.01, R_ALIM = 10000, I_ALIM = 5 / 10000;
  const TERRA = '__terra0V';

  /** Monta as redes digitais de um circuito (desenho ou interior de um módulo). */
  function montarCircuito(r, comps, linhas, modulo) {
    const pai = {};
    const raiz = (k) => { while (pai[k] !== k) { pai[k] = pai[pai[k]]; k = pai[k]; } return k; };
    const chave = (c, p) => (modulo ? modulo.id + '/' : '') + c + ':' + p;
    const ligadas = new Set();
    for (const c of comps) {
      const d = B.def(c.tipo);
      if (!d) continue;
      for (const p of d.portas(c)) if (p.tipo === 'digital' || c.tipo === 'juncao') pai[chave(c.id, p.id)] = chave(c.id, p.id);
    }
    for (const l of linhas) {
      if (l.tipo !== 'digital') continue;
      const a = chave(l.a.c, l.a.p), b = chave(l.b.c, l.b.p);
      if (!(a in pai) || !(b in pai)) continue;
      pai[raiz(a)] = raiz(b);
      ligadas.add(a); ligadas.add(b);
    }
    const net = (c, p) => raiz(chave(c.id, p));
    const ligada = (c, p) => ligadas.has(chave(c.id, p));
    for (const c of comps) {
      const P = (k) => B.prop(c, k);
      const des = (c.des || '').trim();
      const base = { id: (modulo ? modulo.id + '/' : '') + c.id, comp: c.id, modulo, q: false, est: {} };
      if (c.tipo === 'blocoDigital') {
        const f = P('funcao'), def = B.FUNCOES_DIGITAIS[f] || B.FUNCOES_DIGITAIS.E;
        const padrao = ['E', 'NE', 'Eborda', 'NEborda', 'NAO'].includes(f);
        const num = (k) => Number(P(k)) || 0;
        r.dig.blocos.push(Object.assign(base, {
          tipo: f, saida: net(c, 'Q'),
          ent: def.ent.map((n) => (ligada(c, n) ? net(c, n) : padrao ? true : false)),
          tempo: num('tempo'), tLiga: num('tempoLiga'), tDesliga: num('tempoDesliga'), rep: num('repeticao') || 1,
          liga: P('liga') !== false, desl: P('desliga') !== false, repetir: P('repetir') !== false,
          tPulso: num('tempoPulso'), tPausa: num('tempoPausa'), valor: num('valor'), janela: num('janela') || 1, fL: num('fLiga'), fD: num('fDesliga'),
          modo: 0, tm: Infinity, cont: 0, ant: [], q: false,
        }));
      } else if (c.tipo === 'marcador') {
        r.dig.blocos.push(Object.assign(base, { tipo: 'marcador', saida: net(c, 'Q'), ent: [ligada(c, 'I') ? net(c, 'I') : false], q: P('inicial') === true }));
      } else if (c.tipo === 'nivelDigital') {
        r.dig.blocos.push(Object.assign(base, { tipo: 'nivel', saida: net(c, 'Q'), ent: [], q: P('nivel') === 'alto' }));
      } else if (c.tipo === 'entradaDigital') {
        const e = Object.assign(base, { tipo: 'entrada', saida: net(c, 'Q'), ent: [], des, manual: false });
        if (modulo) e.pino = des.toUpperCase();
        else { e.no = r.no(c, 'E'); e.solta = !r.temFio(c, 'E'); }
        r.dig.blocos.push(e);
        r.dig.entradas.push(e);
      } else if (c.tipo === 'saidaDigital') {
        const s = Object.assign(base, { tipo: 'saida', saida: net(c, 'Q'), ent: [ligada(c, 'I') ? net(c, 'I') : false], des });
        if (modulo) s.pino = des.toUpperCase();
        else s.no = r.no(c, 'A');
        r.dig.blocos.push(s);
        r.dig.saidas.push(s);
      }
    }
  }

  FW.eletrica.extensoes.push({
    montar(r, doc) {
      r.dig = { blocos: [], entradas: [], saidas: [], modulos: [], t: 0, alim: [] };
      // conexões elétricas com fio (entrada digital solta pode ser clicada)
      const comFio = new Set();
      for (const l of doc.linhas) if (l.tipo === 'eletrica') { comFio.add(l.a.c + ':' + l.a.p); comFio.add(l.b.c + ':' + l.b.p); }
      r.temFio = (c, p) => comFio.has(c.id + ':' + p);
      montarCircuito(r, doc.componentes, doc.linhas, null);
      for (const c of doc.componentes) {
        if (c.tipo === 'moduloDigital') {
          const n = B.prop(c, 'entradas') === '16' ? 16 : 8;
          const m = { id: c.id, n, v24: r.no(c, 'V24'), zero: r.no(c, 'ZERO'), pinos: {}, alimentado: false };
          for (let i = 1; i <= n; i++) { m.pinos['I' + i] = r.no(c, 'I' + i); m.pinos['Q' + i] = r.no(c, 'Q' + i); }
          r.dig.modulos.push(m);
          const circ = B.prop(c, 'circuito') || { componentes: [], linhas: [] };
          montarCircuito(r, circ.componentes || [], circ.linhas || [], m);
        }
        // alimentação das entradas/saídas digitais soltas no desenho (10 kΩ entre 24V e 0V, se ligadas)
        if ((c.tipo === 'entradaDigital' || c.tipo === 'saidaDigital') && r.temFio(c, 'V24') && r.temFio(c, 'ZERO')) r.dig.alim.push([r.no(c, 'V24'), r.no(c, 'ZERO')]);
      }
      r.dig.ativo = r.dig.blocos.length > 0 || r.dig.modulos.length > 0;
      if (r.dig.ativo) avaliar(r, 0, true);
    },
    fontes(r) {
      if (!r.dig || !r.dig.ativo) return [];
      const f = [[TERRA, 0]];
      for (const s of r.dig.saidas) {
        if (!s.q) continue;
        if (!s.modulo) f.push([s.no, 24]);
        else if (s.modulo.alimentado && s.modulo.pinos[s.pino]) f.push([s.modulo.pinos[s.pino], 24]);
      }
      return f;
    },
    elementos(r) {
      if (!r.dig || !r.dig.ativo) return [];
      const els = [];
      for (const e of r.dig.entradas) if (!e.modulo && !e.solta) els.push([e.no, TERRA, 1 / R_ENTRADA, 0, null]);
      for (const m of r.dig.modulos) {
        els.push([m.v24, m.zero, 1 / R_ALIM, 0, null]);
        for (let i = 1; i <= m.n; i++) els.push([m.pinos['I' + i], TERRA, 1 / R_ENTRADA, 0, null]);
      }
      for (const [a, b] of r.dig.alim) els.push([a, b, 1 / R_ALIM, 0, null]);
      return els;
    },
    /** Depois de resolver a rede elétrica: lê as entradas, avalia a lógica; devolve true se alguma saída elétrica mudou. */
    depois(r, dt) {
      if (!r.dig || !r.dig.ativo || !r.tensao) return false;
      return avaliar(r, dt, false);
    },
    estado(r, est) {
      if (!r.dig || !r.dig.ativo) return;
      for (const b of r.dig.blocos) {
        const e = { q: b.q, ligado: b.q };
        if (b.tipo === 'ctud') e.contagem = b.cont;
        if (!b.modulo) est[b.comp] = e;
        else (est[b.modulo.id + '/'] = est[b.modulo.id + '/'] || {})[b.comp] = e;
      }
      for (const m of r.dig.modulos) {
        const ent = [], sai = [];
        for (let i = 1; i <= m.n; i++) {
          ent.push(r.dig.entradas.some((e) => e.modulo === m && e.pino === 'I' + i && e.q));
          sai.push(r.dig.saidas.some((s) => s.modulo === m && s.pino === 'Q' + i && s.q));
        }
        est[m.id] = { e: ent, s: sai, alimentado: m.alimentado };
      }
    },
    pressionar(r, id) {
      if (!r.dig) return false;
      const e = r.dig.entradas.find((q) => !q.modulo && q.comp === id);
      if (!e) {
        const b = r.dig.blocos.find((q) => !q.modulo && q.comp === id && q.tipo === 'ctud');
        if (!b) return false;
        b.cont = 0; b.q = false; return true;
      }
      e.manual = !e.manual;
      avaliar(r, 0, false);
      return true;
    },
  });

  /** Avalia a lógica até estabilizar; dt avança o relógio dos temporizadores. */
  function avaliar(r, dt, inicio) {
    const D = r.dig;
    D.t += dt;
    const t = D.t;
    const V = (n) => (r.tensao ? r.tensao(n) : null);
    // alimentação dos módulos e entradas elétricas
    for (const m of D.modulos) {
      const a = V(m.v24), b = V(m.zero);
      m.alimentado = a !== null && b !== null && (a - b) / R_ALIM >= I_ALIM;
    }
    for (const e of D.entradas) {
      let v;
      if (e.modulo) { const no = e.modulo.pinos[e.pino]; v = no ? V(no) : null; e.el = e.modulo.alimentado && v !== null && v / R_ENTRADA > I_ENTRADA; }
      else { v = e.solta ? null : V(e.no); e.el = v !== null && v / R_ENTRADA > I_ENTRADA; }
    }
    const antes = D.saidas.map((s) => s.q);
    for (let ciclo = 0; ciclo < 200; ciclo++) {
      // valor de cada rede: OU das saídas que a alimentam
      const val = {};
      for (const b of D.blocos) if (b.saida) val[b.saida] = val[b.saida] || b.q;
      const ler = (x) => (x === true || x === false ? x : !!val[x]);
      let mudou = false;
      for (const b of D.blocos) {
        const ent = b.ent.map(ler);
        const q = passo(b, ent, t, dt && ciclo === 0 ? dt : 0, inicio);
        b.ant = ent;
        if (q !== b.q) { b.q = q; mudou = true; }
      }
      if (!mudou) break;
    }
    return D.saidas.some((s, i) => s.q !== antes[i]);
  }

  /** Um ciclo de um bloco: devolve a saída nova (e atualiza o estado interno). */
  function passo(b, e, t, dt, inicio) {
    const borda = (i) => e[i] && !b.ant[i] && b.ant.length > 0;
    const OFF = 0, ESPERA_LIGA = 1, ON = 2, ESPERA_DESLIGA = 3;
    switch (b.tipo) {
      case 'nivel': return b.q;
      case 'entrada': return b.manual || b.el;
      case 'saida': case 'marcador': return inicio ? b.q : e[0];
      case 'E': return e.every(Boolean);
      case 'NE': return !e.every(Boolean);
      case 'OU': return e.some(Boolean);
      case 'NOU': return !e.some(Boolean);
      case 'XOU': return e[0] !== e[1];
      case 'NAO': return !e[0];
      case 'Eborda': {
        // 1 por um ciclo quando todas as entradas passam a 1
        const todas = e.every(Boolean), antes = b.ant.length ? b.ant.every(Boolean) : true;
        return todas && !antes;
      }
      case 'NEborda': {
        const nand = !e.every(Boolean), antes = b.ant.length ? !b.ant.every(Boolean) : true;
        return nand && !antes;
      }
      case 'ton': case 'tonof': {
        const on = b.tipo === 'ton' ? b.tempo : b.tLiga, off = b.tipo === 'ton' ? 0 : b.tDesliga;
        if (e[0] && b.modo === OFF) { b.modo = ESPERA_LIGA; b.tm = t + on; }
        else if (!e[0] && b.modo === ESPERA_LIGA) { b.modo = OFF; b.tm = Infinity; }
        else if (!e[0] && b.modo === ON) { b.modo = ESPERA_DESLIGA; b.tm = t + off; }
        else if (e[0] && b.modo === ESPERA_DESLIGA) { b.modo = ON; b.tm = Infinity; }
        if (e[0] && b.modo === ESPERA_LIGA && t >= b.tm - 1e-9) b.modo = ON;
        if (!e[0] && b.modo === ESPERA_DESLIGA && t >= b.tm - 1e-9) b.modo = OFF;
        return b.modo === ON || b.modo === ESPERA_DESLIGA;
      }
      case 'tof': {
        if (e[1]) { b.modo = OFF; b.tm = Infinity; }
        else if (e[0]) { b.modo = ON; b.tm = Infinity; }
        else if (b.modo === ON) { b.modo = ESPERA_DESLIGA; b.tm = t + b.tempo; }
        if (!e[0] && b.modo === ESPERA_DESLIGA && t >= b.tm - 1e-9) b.modo = OFF;
        return b.modo === ON || b.modo === ESPERA_DESLIGA;
      }
      case 'tonr': {
        if (e[1]) { b.modo = OFF; b.tm = Infinity; }
        else if (e[0] && b.modo === OFF) { b.modo = ESPERA_LIGA; b.tm = t + b.tempo; }
        if (b.modo === ESPERA_LIGA && t >= b.tm - 1e-9) b.modo = ON;
        return b.modo === ON;
      }
      case 'autoRetencao': return e[1] ? false : e[0] ? true : b.q;
      case 'releImpulso': return e[1] ? false : borda(0) ? !b.q : b.q;
      case 'relePulso': {
        // 1 enquanto a entrada está em 1, no máximo "tempo"
        if (!e[0]) { b.modo = OFF; b.tm = Infinity; }
        else if (b.modo === OFF) { b.modo = ON; b.tm = t + b.tempo; }
        if (b.modo === ON && t >= b.tm - 1e-9) b.modo = ESPERA_LIGA;
        return b.modo === ON;
      }
      case 'relePulsoBorda': {
        // pulso de "tempo" a cada subida da entrada (redispara)
        if (borda(0) || (e[0] && b.modo === OFF && !b.ant.length)) { b.modo = ON; b.tm = t + b.tempo; }
        if (b.modo === ON && t >= b.tm - 1e-9) b.modo = OFF;
        return b.modo === ON;
      }
      case 'relogio': {
        if (b.tOn === undefined) { b.tOn = b.tLiga; b.tOff = b.tDesliga; }
        if (b.liga && !b.q && t >= b.tOn - 1e-9) { if (b.repetir) b.tOn += b.rep; return true; }
        if (b.desl && b.q && t >= b.tOff - 1e-9) { if (b.repetir) b.tOff += b.rep; return false; }
        return b.q;
      }
      case 'ctud': {
        if (e[0]) b.cont = 0;
        else if (borda(1) && !e[2]) b.cont++;
        else if (borda(1) && e[2] && b.cont > 0) b.cont--;
        return b.cont >= b.valor;
      }
      case 'geradorClock': {
        if (!e[0]) { b.modo = OFF; b.tm = Infinity; return false; }
        if (b.tm === Infinity) { b.modo = ON; b.tm = t + b.tempo; }
        while (t >= b.tm - 1e-9) { b.modo = b.modo === ON ? OFF : ON; b.tm += Math.max(1e-3, b.tempo); }
        return b.modo === ON;
      }
      case 'geradorPulsos': {
        if (!e[0]) { b.modo = OFF; b.tm = Infinity; }
        else {
          if (b.tm === Infinity) { b.modo = ON; b.tm = t + b.tPulso; }
          while (t >= b.tm - 1e-9) { b.modo = b.modo === ON ? OFF : ON; b.tm += Math.max(1e-3, b.modo === ON ? b.tPulso : b.tPausa); }
        }
        return e[1] ? b.modo === OFF : b.modo === ON;
      }
      case 'limiarFrequencia': {
        if (b.tJan === undefined) { b.tJan = b.janela; b.cont = 0; b.ultimo = 0; }
        if (t > b.tJan) { b.ultimo = b.cont; b.cont = 0; b.tJan = t + b.janela; }
        else if (borda(0)) b.cont++;
        if (!b.q && b.ultimo > b.fL) return true;
        if (b.q && b.ultimo < b.fD) return false;
        return b.q;
      }
      default: return b.q;
    }
  }
})();
