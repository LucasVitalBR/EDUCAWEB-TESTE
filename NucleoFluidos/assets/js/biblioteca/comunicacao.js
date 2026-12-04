/* Entradas e saídas externas e lista de bornes.
 *
 * No navegador não há equipamento externo: os blocos ficam como E/S de 8 bits operadas na tela.
 *  - Entrada externa: o equipamento manda bits para o circuito → cada bit clicado põe 24 V na conexão;
 *  - Saída externa: o circuito manda bits para o equipamento → cada conexão acima de 10 V acende o bit;
 *  - Universal-I/O: um bit (entrada clicável ou saída lida);
 *  - Distribuidor multipolar: todas as conexões com a mesma identificação são o mesmo ponto (liga folhas e trechos sem fio).
 * Lista de bornes (Klemmenbelegungsliste): numera X1:1, X1:2… as conexões dos componentes de campo
 * (solenoides, sensores, fins de curso, pressostatos, lâmpadas, buzinas, motores) e mostra a tabela na folha.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const fig = B.opcoesFig;
  const el = (id, x, y, rotulo, dir) => ({ id, x, y, dir, tipo: 'eletrica', rotulo });

  B.registrar({
    id: 'easyport', familia: 'analogico', prefixo: 'A',
    // 8 bits: entrada com as conexões embaixo; saída com as conexões em cima
    caixa: () => [0, 0, 45, 20],
    portas: (c) => Array.from({ length: 8 }, (_, i) => el('B' + i, 5 + 5 * i, P(c, 'sentido') === 'saida' ? 0 : 20, String(i), P(c, 'sentido') === 'saida' ? 'n' : 's')),
    desenhar(c, e) {
      const sai = P(c, 'sentido') === 'saida';
      let d = S.ret(2.5, 2.5, 40, 15) + S.texto(22.5, sai ? 14 : 6, (sai ? 'Saída' : 'Entrada') + ' · ' + (P(c, 'porta') || 'Porta 1'), 1.8);
      for (let i = 0; i < 8; i++) {
        const x = 5 + 5 * i, on = e && e.bits && e.bits[i];
        d += sai ? S.linha(x, 0, x, 2.5) : S.linha(x, 17.5, x, 20);
        d += S.ret(x - 2, sai ? 4 : 9, 4, 4.5, on ? 'aceso' : undefined) + S.texto(x, sai ? 6.25 : 11.25, String(i), 1.6);
      }
      return d;
    },
    props: [{ chave: 'sentido', opcoes: ['entrada', 'saida'], padrao: 'entrada' }, { chave: 'porta', texto: true, padrao: 'Porta 1' }],
    config: [fig('easyport', 'sentido', ['entrada', 'saida'])],
  });

  B.registrar({
    id: 'universalIO', familia: 'analogico', prefixo: 'A',
    caixa: () => [0, 0, 15, 10],
    portas: () => [el('A', 0, 5, '', 'o')],
    desenhar: (c, e) => S.linha(0, 5, 2.5, 5) + S.ret(2.5, 1.5, 12.5, 7, e && e.bits && e.bits[0] ? 'aceso' : undefined) + S.texto(8.75, 5, P(c, 'sentido') === 'saida' ? 'I/O ←' : 'I/O →', 1.8),
    props: [{ chave: 'sentido', opcoes: ['entrada', 'saida'], padrao: 'entrada' }],
    config: [fig('universalIO', 'sentido', ['entrada', 'saida'])],
  });

  B.registrar({
    id: 'distribuidor', familia: 'eletrica', prefixo: 'X',
    // distribuidor multipolar: as conexões com a mesma identificação ficam ligadas entre si
    caixa: () => [-2.5, -2.5, 7.5, 5],
    portas: () => [el('A', 0, 0, '', 'o')],
    desenhar: (c) => S.circ(0, 0, 1) + S.poli([[1, -1.5], [4.5, 0], [1, 1.5]]) + S.texto(5, -1.6, (c.des || '').trim(), 1.6, 'start'),
  });

  /* ---------- lista de bornes ---------- */
  const CAMPO = ['bobina', 'contato', 'lampada', 'buzina', 'motorCC', 'solenoideTracao'];
  const deCampo = (c) => CAMPO.includes(c.tipo) && !(c.tipo === 'bobina' && ['rele', 'retardoLiga', 'retardoDesliga', 'contador'].includes(P(c, 'funcao'))) &&
    !(c.tipo === 'contato' && ['rele', 'botao', 'trava'].includes(P(c, 'acionamento')));
  /** Bornes: [{borne, des, conexao}] — X1:1, X1:2… para cada conexão dos componentes de campo. */
  function bornes(doc) {
    doc = doc || FW.doc.atual;
    if (!doc) return [];
    const r = [];
    const lista = doc.componentes.filter(deCampo).sort((a, b) => String(a.des || '').localeCompare(String(b.des || ''), 'pt-BR', { numeric: true }));
    let n = 1;
    for (const c of lista) for (const p of B.def(c.tipo).portas(c)) if (p.tipo === 'eletrica') r.push({ borne: 'X1:' + n++, des: c.des || B.def(c.tipo).nome(c), conexao: p.rotulo || p.id });
    return r;
  }
  const ALT = 5, CAB = 6;
  B.registrar({
    id: 'listaBornes', familia: 'diagramas', prefixo: '',
    caixa: () => [0, 0, 90, CAB + Math.max(1, bornes().length) * ALT],
    portas: () => [],
    desenhar() {
      const ls = bornes(), W = 90, H = CAB + Math.max(1, ls.length) * ALT, c1 = 20, c2 = 45;
      let s = S.ret(0, 0, W, H, 'b') + S.ret(0, 0, W, H) + S.linha(0, CAB, W, CAB) + S.linha(c1, 0, c1, H) + S.linha(c1 + c2, 0, c1 + c2, H);
      s += S.texto(1.2, CAB / 2, FW.t('bornes.borne'), 2.4, 'start') + S.texto(c1 + 1.2, CAB / 2, FW.t('bornes.componente'), 2.4, 'start') + S.texto(c1 + c2 + 1.2, CAB / 2, FW.t('bornes.conexao'), 2.4, 'start');
      ls.forEach((l, i) => {
        const y = CAB + i * ALT;
        if (i) s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke-width="0.12"/>`;
        s += S.texto(1.2, y + ALT / 2, l.borne, 2.2, 'start') + S.texto(c1 + 1.2, y + ALT / 2, String(l.des).slice(0, 22), 2.2, 'start') + S.texto(c1 + c2 + 1.2, y + ALT / 2, l.conexao, 2.2, 'start');
      });
      if (!ls.length) s += S.texto(W / 2, CAB + ALT / 2, FW.t('bornes.vazia'), 2.2);
      return s;
    },
    miniatura: () => ({ svg: S.ret(0, 0, 24, 18) + S.linha(0, 4, 24, 4) + S.linha(7, 0, 7, 18) + S.linha(15, 0, 15, 18) + S.linha(0, 8.5, 24, 8.5) + S.linha(0, 13, 24, 13), caixa: [0, 0, 24, 18] }),
  });
  FW.bornes = { bornes };

  /* ---------- simulação: bits externos e distribuidor por identificação ---------- */
  const TERRA = '__terra0V';
  FW.eletrica.extensoes.push({
    montar(r, doc) {
      const io = (r.io = { blocos: [], dist: {} });
      for (const c of doc.componentes) {
        if (c.tipo === 'easyport' || c.tipo === 'universalIO') {
          const n = c.tipo === 'easyport' ? 8 : 1;
          const pinos = c.tipo === 'easyport' ? Array.from({ length: 8 }, (_, i) => r.no(c, 'B' + i)) : [r.no(c, 'A')];
          io.blocos.push({ id: c.id, saida: P(c, 'sentido') === 'saida', pinos, bits: new Array(n).fill(false) });
        } else if (c.tipo === 'distribuidor' && (c.des || '').trim()) (io.dist[c.des.trim()] = io.dist[c.des.trim()] || []).push(r.no(c, 'A'));
      }
    },
    unir(r, unir) {
      if (!r.io) return;
      for (const nos of Object.values(r.io.dist)) for (let i = 1; i < nos.length; i++) unir(nos[i], nos[0]);
    },
    fontes(r) {
      if (!r.io || !r.io.blocos.length) return [];
      const f = [[TERRA, 0]];
      for (const b of r.io.blocos) if (!b.saida) b.pinos.forEach((n, i) => { if (b.bits[i]) f.push([n, 24]); });
      return f;
    },
    elementos(r) {
      const els = [];
      if (r.io) for (const b of r.io.blocos) if (b.saida) for (const n of b.pinos) els.push([n, TERRA, 1 / 1000, 0, null]);
      return els;
    },
    depois(r) {
      if (!r.io || !r.tensao) return false;
      for (const b of r.io.blocos) if (b.saida) b.pinos.forEach((n, i) => { const v = r.tensao(n); b.bits[i] = v !== null && v > 10; });
      return false;
    },
    estado(r, est) { if (r.io) for (const b of r.io.blocos) est[b.id] = { bits: b.bits.slice() }; },
    /** Clique na entrada: o bit mais perto do clique (x local) liga/desliga. */
    pressionar(r, id, travar, lx) {
      const b = r.io && r.io.blocos.find((q) => q.id === id && !q.saida);
      if (!b) return false;
      const i = b.bits.length === 1 ? 0 : Math.max(0, Math.min(7, Math.round(((lx === undefined ? 5 : lx) - 5) / 5)));
      b.bits[i] = !b.bits[i];
      return true;
    },
  });
})();
