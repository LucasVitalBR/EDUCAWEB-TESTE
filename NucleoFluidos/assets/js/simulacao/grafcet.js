/* Simulação do GRAFCET (IEC 60848), extensão de FW.eletrica.
 *
 * Estrutura pelas linhas GRAFCET: antecessoras de uma transição = etapas cuja saída S está na rede da entrada E dela;
 * sucessoras = etapas cuja entrada E está na rede da saída S (a barra de sincronização junta as redes: E/OU saem daí).
 * Evolução (regras 2–5 da norma): transição habilitada (antecessoras ativas) e receptividade verdadeira dispara;
 * todas as que podem disparar disparam juntas; repete-se (evolução transitória) até estabilizar.
 * Ações: contínuas (com condição) valem na situação estável; memorizadas na ativação, na desativação, no evento,
 * no disparo; forçamento de GRAFCET parcial (F/G1:{etapas}, {*} congela, {} esvazia, {INIT} situação inicial).
 * Condições: * (E), + (OU), NOT, RE / FE (borda), comparações (>, <, =, >=, <=, <>), parênteses e [ ],
 * temporização "t1s/X/t2s", Xn = etapa n ativa, G1.X2 = etapa 2 do parcial G1, XG1 = G1 com etapa ativa.
 * GRAFCET-I/O: entrada com 1000 Ω, vale 1 acima de 4,9 V; saída com valor ≠ 0 põe 24 V, senão 0 V.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const B = FW.biblioteca;
  const TERRA = '__terra0V';

  /* ---------------- expressões ---------------- */
  function tokens(txt) {
    const r = [];
    const re = /\s*(§T\d+|\d+(?:[.,]\d+)?|[A-Za-z_][\w.]*|>=|<=|<>|:=|[-+*/()[\]=<>!¬↑↓])/y;
    let m;
    re.lastIndex = 0;
    while (re.lastIndex < txt.length && (m = re.exec(txt))) r.push(m[1]);
    return r;
  }
  /** Compila uma expressão. booleana: + = OU, * = E; senão aritmética (+, -, *, /). */
  function compilar(txt, booleana, tempos) {
    let s = String(txt || '').trim();
    if (!s) return null;
    // temporização t1s/expr/t2s
    s = s.replace(/(\d+(?:[.,]\d+)?)\s*s\s*\/\s*([A-Za-z_][\w.]*)(?:\s*\/\s*(\d+(?:[.,]\d+)?)\s*s)?/g, (_, t1, v, t2) => {
      tempos.push({ t1: Number(t1.replace(',', '.')), v, t2: t2 ? Number(t2.replace(',', '.')) : 0, desde: null, ate: null, val: false });
      return '§T' + (tempos.length - 1);
    });
    const tk = tokens(s);
    let i = 0;
    const ver = () => tk[i], prox = () => tk[i++];
    const up = (x) => (x || '').toUpperCase();
    function prim() {
      const t = prox();
      if (t === undefined) return () => 0;
      if (t === '(' || t === '[') { const e = booleana ? ou() : soma(); if (ver() === ')' || ver() === ']') i++; return e; }
      if (up(t) === 'NOT' || t === '!' || t === '¬') { const e = un(); return (ctx) => (e(ctx) ? 0 : 1); }
      if (up(t) === 'RE' || t === '↑') { const e = un(); return (ctx) => (e(ctx) && !e(ctx.anterior) ? 1 : 0); }
      if (up(t) === 'FE' || t === '↓') { const e = un(); return (ctx) => (!e(ctx) && e(ctx.anterior) ? 1 : 0); }
      if (t === '-') { const e = prim(); return (ctx) => -e(ctx); }
      if (/^§T\d+$/.test(t)) { const k = Number(t.slice(2)); return (ctx) => (ctx.tempo(k) ? 1 : 0); }
      if (/^\d/.test(t)) { const v = Number(t.replace(',', '.')); return () => v; }
      if (up(t) === 'TRUE') return () => 1;
      if (up(t) === 'FALSE') return () => 0;
      return (ctx) => ctx.valor(t);
    }
    const un = () => prim();
    function produto() {
      let e = un();
      while (ver() === '*' || ver() === '/' || (booleana && up(ver()) === 'AND')) {
        const op = prox(), d = un(), a = e;
        e = booleana && op !== '/' ? (ctx) => (a(ctx) && d(ctx) ? 1 : 0) : op === '/' ? (ctx) => a(ctx) / (d(ctx) || 1) : (ctx) => a(ctx) * d(ctx);
      }
      return e;
    }
    function soma() {
      let e = produto();
      while (ver() === '+' || ver() === '-') { const op = prox(), d = produto(), a = e; e = op === '+' ? (ctx) => a(ctx) + d(ctx) : (ctx) => a(ctx) - d(ctx); }
      return e;
    }
    function comparacao() {
      // dentro de uma condição, os termos de comparação são aritméticos sem '+' (que é OU): "C > 3"
      let e = booleana ? produto() : soma();
      const op = ver();
      if (['>', '<', '=', '>=', '<=', '<>'].includes(op)) {
        prox();
        const d = booleana ? produto() : soma(), a = e;
        const f = { '>': (x, y) => x > y, '<': (x, y) => x < y, '=': (x, y) => x === y, '>=': (x, y) => x >= y, '<=': (x, y) => x <= y, '<>': (x, y) => x !== y }[op];
        e = (ctx) => (f(a(ctx), d(ctx)) ? 1 : 0);
      }
      return e;
    }
    function ou() {
      let e = comparacao();
      while (ver() === '+' || up(ver()) === 'OR') { prox(); const d = comparacao(), a = e; e = (ctx) => (a(ctx) || d(ctx) ? 1 : 0); }
      return e;
    }
    try { return booleana ? ou() : soma(); } catch (er) { return null; }
  }

  /* ---------------- montagem ---------------- */
  function montar(r, doc) {
    const G = (r.gc = { etapas: [], trans: [], acoes: [], parciais: [], io: [], vars: {}, ant: {}, t: 0, tempos: [] });
    const comps = doc.componentes;
    if (!comps.some((c) => ['etapa', 'transicao', 'grafcetIO'].includes(c.tipo))) { G.ativo = false; return; }
    G.ativo = true;
    const pai = {};
    const raiz = (k) => { while (pai[k] !== k) { pai[k] = pai[pai[k]]; k = pai[k]; } return k; };
    const unir = (a, b) => { pai[raiz(a)] = raiz(b); };
    const chave = (c, p) => c + ':' + p;
    for (const c of comps) {
      const d = B.def(c.tipo);
      if (!d || !(['etapa', 'transicao', 'acao', 'sincronizacao', 'juncao'].includes(c.tipo))) continue;
      for (const p of d.portas(c)) pai[chave(c.id, p.id)] = chave(c.id, p.id);
      // a barra de sincronização e a ação juntam todas as suas conexões numa rede só
      if (c.tipo === 'sincronizacao' || c.tipo === 'acao') { const ps = d.portas(c); for (const p of ps.slice(1)) unir(chave(c.id, p.id), chave(c.id, ps[0].id)); }
    }
    for (const l of doc.linhas) {
      if (l.tipo !== 'grafcet') continue;
      const a = chave(l.a.c, l.a.p), b = chave(l.b.c, l.b.p);
      if (a in pai && b in pai) unir(a, b);
    }
    const net = (c, p) => raiz(chave(c.id, p));
    // GRAFCET parcial de cada elemento: a moldura que contém o centro do símbolo
    const molduras = comps.filter((c) => c.tipo === 'grafcetParcial').map((c) => ({ c, nome: String(B.prop(c, 'nome') || ''), cx: FW.geo.caixa(c) }));
    const parcialDe = (c) => {
      const cx = FW.geo.caixa(c), x = (cx[0] + cx[2]) / 2, y = (cx[1] + cx[3]) / 2;
      let melhor = null;
      for (const m of molduras) if (x >= m.cx[0] && x <= m.cx[2] && y >= m.cx[1] && y <= m.cx[3] && (!melhor || (m.cx[2] - m.cx[0]) * (m.cx[3] - m.cx[1]) < (melhor.cx[2] - melhor.cx[0]) * (melhor.cx[3] - melhor.cx[1]))) melhor = m;
      return melhor ? melhor.nome : '';
    };
    G.parciais = molduras.map((m) => m.nome);
    for (const c of comps) {
      if (c.tipo === 'etapa') {
        const tipo = B.prop(c, 'tipo');
        G.etapas.push({ id: c.id, nome: String(B.prop(c, 'nome') || '').trim(), parcial: parcialDe(c), inicial: /nicial/.test(tipo), e: net(c, 'E'), s: net(c, 'S'), a: net(c, 'A'), ativa: false, desde: 0 });
      }
    }
    const etapaPorNome = (nome, parcial) => {
      const n = String(nome).trim();
      return G.etapas.find((e) => e.nome === n && e.parcial === parcial) || G.etapas.find((e) => e.nome === n);
    };
    for (const c of comps) {
      if (c.tipo === 'transicao') {
        const parcial = parcialDe(c);
        const t = { id: c.id, parcial, cond: compilar(B.prop(c, 'condicao') || '1', true, G.tempos), ant: [], suc: [] };
        t.ant = G.etapas.filter((e) => e.s === net(c, 'E'));
        t.suc = G.etapas.filter((e) => e.e === net(c, 'S'));
        for (const n of String(B.prop(c, 'destino') || '').split(/[\s,;]+/).filter(Boolean)) { const e = etapaPorNome(n.replace(/^X/i, ''), parcial); if (e && !t.suc.includes(e)) t.suc.push(e); }
        G.trans.push(t);
      } else if (c.tipo === 'acao') {
        const tipo = B.prop(c, 'tipo');
        const a = { id: c.id, tipo, net: net(c, 'E'), variavel: String(B.prop(c, 'variavel') || '').trim(), parcialF: String(B.prop(c, 'parcial') || '').trim(), etapasF: String(B.prop(c, 'etapas') || '').trim() };
        a.valor = compilar(B.prop(c, 'atribuicao') || '1', false, G.tempos);
        a.cond = compilar(B.prop(c, 'condicao') || '', true, G.tempos);
        G.acoes.push(a);
      } else if (c.tipo === 'grafcetIO') {
        const io = { id: c.id, ent: [], sai: [] };
        for (let i = 1; i <= 8; i++) {
          io.ent.push({ var: String(B.prop(c, 'in' + i) || '').trim(), no: r.no(c, 'IN' + i), v: 0 });
          io.sai.push({ var: String(B.prop(c, 'out' + i) || '').trim(), no: r.no(c, 'OUT' + i), v: 0 });
        }
        G.io.push(io);
      }
    }
    // ação → etapa (a rede da ação é a da conexão A da etapa)
    for (const a of G.acoes) a.etapa = G.etapas.find((e) => e.a === a.net) || null;
    G.etapaPorNome = etapaPorNome;
    // situação inicial
    for (const e of G.etapas) e.ativa = e.inicial;
    G.contexto = contexto(G);
    for (const a of G.acoes) if (a.tipo === 'ativacao' && a.etapa && a.etapa.ativa) atribuir(G, a);
    instantaneo(G);
    G.ant = foto(G);
  }

  function foto(G) {
    const f = { vars: Object.assign({}, G.vars), etapas: new Map(G.etapas.map((e) => [e, e.ativa])) };
    return f;
  }

  /** Contexto de avaliação: valores atuais, com "anterior" para as bordas. */
  function contexto(G) {
    const ler = (estadoEtapa, vars) => (nome, parcial) => {
      const n = String(nome);
      let m = /^G(\w+)\.X(\w+)$/i.exec(n);
      if (m) { const e = G.etapas.find((q) => q.parcial === m[1] && q.nome === m[2]); return e && estadoEtapa(e) ? 1 : 0; }
      m = /^XG(\w+)$/i.exec(n);
      if (m && G.parciais.includes(m[1])) return G.etapas.some((q) => q.parcial === m[1] && estadoEtapa(q)) ? 1 : 0;
      m = /^X(\w+)$/i.exec(n);
      if (m) { const e = G.etapaPorNome(m[1], parcial || ''); if (e) return estadoEtapa(e) ? 1 : 0; }
      return Number(vars[n]) || 0;
    };
    const ctx = { parcial: '' };
    ctx.valor = (n) => ler((e) => e.ativa, G.vars)(n, ctx.parcial);
    ctx.tempo = (k) => G.tempos[k] && G.tempos[k].val;
    ctx.anterior = { parcial: '' };
    ctx.anterior.valor = (n) => ler((e) => G.ant.etapas ? !!G.ant.etapas.get(e) : false, G.ant.vars || {})(n, ctx.parcial);
    ctx.anterior.tempo = (k) => G.tempos[k] && G.tempos[k].ant;
    ctx.anterior.anterior = ctx.anterior;
    return ctx;
  }

  function atribuir(G, a) {
    if (!a.variavel) return;
    G.contexto.parcial = a.etapa ? a.etapa.parcial : '';
    G.vars[a.variavel] = a.valor ? a.valor(G.contexto) : 1;
  }

  /** Temporizações t1s/X/t2s com o tempo atual. */
  function atualizarTempos(G) {
    for (const tp of G.tempos) {
      tp.ant = tp.val;
      const v = !!G.contexto.valor(tp.v);
      if (v) { if (tp.desde === null) tp.desde = G.t; tp.ate = null; }
      else { if (tp.desde !== null && tp.val) tp.ate = G.t; tp.desde = null; }
      tp.val = v ? G.t - tp.desde >= tp.t1 - 1e-9 : tp.ate !== null && G.t - tp.ate < tp.t2 - 1e-9;
    }
  }

  /** Ações contínuas e forçamentos na situação atual. */
  function instantaneo(G) {
    // forçamento: enquanto a etapa está ativa, o parcial fica na situação pedida
    G.congelados = new Set();
    for (const a of G.acoes) {
      if (a.tipo !== 'forcamento' || !a.etapa || !a.etapa.ativa) continue;
      const alvo = a.parcialF.replace(/^G/i, '');
      const lista = a.etapasF.replace(/[{}]/g, '').trim();
      if (lista === '*') { G.congelados.add(alvo); continue; }
      const nomes = /^INIT$/i.test(lista) ? null : lista.split(/[\s,;]+/).filter(Boolean).map((x) => x.replace(/^X/i, ''));
      for (const e of G.etapas) if (e.parcial === alvo) e.ativa = nomes === null ? e.inicial : nomes.includes(e.nome);
      G.congelados.add(alvo);
    }
    const continuas = G.acoes.filter((a) => a.tipo === 'continua' && a.variavel);
    const vars = new Set(continuas.map((a) => a.variavel));
    const novo = {};
    for (const v of vars) novo[v] = 0;
    for (const a of continuas) {
      if (!a.etapa || !a.etapa.ativa) continue;
      G.contexto.parcial = a.etapa.parcial;
      if (a.cond && !a.cond(G.contexto)) continue;
      novo[a.variavel] = a.valor ? a.valor(G.contexto) : 1;
    }
    Object.assign(G.vars, novo);
  }

  /** Um passo: entradas, evolução até estabilizar, ações; devolve se alguma saída mudou. */
  function evoluir(r, dt) {
    const G = r.gc;
    G.t += dt;
    for (const io of G.io) for (const e of io.ent) {
      if (!e.var) continue;
      const v = r.tensao ? r.tensao(e.no) : null;
      e.v = v !== null && v > 4.9 ? 1 : 0;
      G.vars[e.var] = e.v;
    }
    atualizarTempos(G);
    for (let volta = 0; volta < 50; volta++) {
      const disparam = G.trans.filter((t) => {
        if (G.congelados && G.congelados.has(t.parcial)) return false;
        if (!t.ant.length || !t.ant.every((e) => e.ativa)) return false;
        G.contexto.parcial = t.parcial;
        return t.cond ? !!t.cond(G.contexto) : false;
      });
      if (!disparam.length) break;
      const sai = new Set(), entra = new Set();
      for (const t of disparam) { t.ant.forEach((e) => sai.add(e)); t.suc.forEach((e) => entra.add(e)); }
      G.ant = foto(G);
      for (const e of sai) if (!entra.has(e)) e.ativa = false;
      for (const e of entra) { if (!e.ativa) e.desde = G.t; e.ativa = true; }
      // ações memorizadas
      for (const a of G.acoes) {
        if (!a.etapa) continue;
        if (a.tipo === 'ativacao' && entra.has(a.etapa)) atribuir(G, a);
        if ((a.tipo === 'desativacao' || a.tipo === 'disparo') && sai.has(a.etapa) && !entra.has(a.etapa)) {
          G.contexto.parcial = a.etapa.parcial;
          if (a.tipo === 'desativacao' || !a.cond || a.cond(G.contexto)) atribuir(G, a);
        }
      }
      instantaneo(G);
      atualizarTempos(G);
    }
    // ações no evento: na subida da condição, com a etapa ativa
    for (const a of G.acoes) {
      if (a.tipo !== 'evento' || !a.etapa || !a.etapa.ativa || !a.cond) continue;
      G.contexto.parcial = a.etapa.parcial;
      const agora = !!a.cond(G.contexto);
      if (agora && !a.antes) atribuir(G, a);
      a.antes = agora;
    }
    instantaneo(G);
    G.ant = foto(G);
    // saídas do GRAFCET-I/O
    let mudou = false;
    for (const io of G.io) for (const s of io.sai) {
      const v = s.var && Number(G.vars[s.var]) ? 1 : 0;
      if (v !== s.v) { s.v = v; mudou = true; }
    }
    return mudou;
  }

  FW.eletrica.extensoes.push({
    montar,
    fontes(r) {
      if (!r.gc || !r.gc.ativo) return [];
      const f = [[TERRA, 0]];
      for (const io of r.gc.io) for (const s of io.sai) if (s.var) f.push([s.no, s.v ? 24 : 0]);
      return f;
    },
    elementos(r) {
      if (!r.gc || !r.gc.ativo) return [];
      const els = [];
      for (const io of r.gc.io) for (const e of io.ent) if (e.var) els.push([e.no, TERRA, 1 / 1000, 0, null]);
      return els;
    },
    depois(r, dt) {
      if (!r.gc || !r.gc.ativo) return false;
      return evoluir(r, dt);
    },
    estado(r, est) {
      const G = r.gc;
      if (!G || !G.ativo) return;
      for (const e of G.etapas) est[e.id] = { ativa: e.ativa };
      for (const t of G.trans) est[t.id] = { habilitada: t.ant.length > 0 && t.ant.every((e) => e.ativa) };
      for (const a of G.acoes) {
        let on = !!(a.etapa && a.etapa.ativa);
        if (on && a.tipo === 'continua' && a.cond) { G.contexto.parcial = a.etapa.parcial; on = !!a.cond(G.contexto); }
        est[a.id] = { ativa: on };
      }
      for (const io of G.io) est[io.id] = { e: io.ent.map((x) => !!x.v), s: io.sai.map((x) => !!x.v) };
      FW.grafcetVars = Object.assign({}, G.vars);
    },
  });

  FW.grafcet = { compilar };
})();
