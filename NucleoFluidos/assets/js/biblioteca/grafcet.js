/* GRAFCET (IEC 60848): etapa, transição, ação, sincronização, GRAFCET parcial e GRAFCET-I/O.
 *
 * Conexões do tipo 'grafcet' (linha própria). Etapa: E em cima, S embaixo, A à direita (ações).
 * Transição: E em cima, S embaixo; a condição fica escrita à direita (receptividade).
 * Ação: retângulo ligado à etapa; tipos: contínua (com condição opcional), na ativação, na desativação,
 * no evento, no disparo, forçamento de GRAFCET parcial.
 * Sincronização: barra dupla; todas as linhas presas nela se juntam (convergência/divergência em E).
 * GRAFCET-I/O: liga as variáveis à parte elétrica (entrada > 4,9 V = 1; saída ≠ 0 → 24 V, senão 0 V).
 * Evolução: simulacao/grafcet.js.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const fig = B.opcoesFig;
  const gc = (id, x, y, dir) => ({ id, x, y, dir, tipo: 'grafcet', rotulo: '' });
  const el = (id, x, y, rotulo, dir) => ({ id, x, y, dir, tipo: 'eletrica', rotulo });
  const txtLargura = (t, tam) => String(t || '').length * tam * 0.55;

  /* ---------- etapa ---------- */
  B.registrar({
    id: 'etapa', familia: 'grafcet', prefixo: '',
    caixa: () => [0, 0, 10, 10],
    portas: () => [gc('E', 5, 0, 'n'), gc('S', 5, 10, 's'), gc('A', 10, 5, 'l')],
    desenhar(c, estado) {
      const t = P(c, 'tipo'), on = !!(estado && estado.ativa);
      let d = S.ret(1, 1, 8, 8, on ? 'aceso' : undefined) + S.linha(5, 0, 5, 1) + S.linha(5, 9, 5, 10) + S.linha(9, 5, 10, 5);
      if (t === 'inicial' || t === 'envolventeInicial') d += S.ret(1.8, 1.8, 6.4, 6.4);
      if (t === 'macro') d += S.linha(1, 2.2, 9, 2.2) + S.linha(1, 7.8, 9, 7.8);
      if (t === 'entradaMacro') d += S.linha(1, 2.2, 9, 2.2);
      if (t === 'saidaMacro') d += S.linha(1, 7.8, 9, 7.8);
      if (t === 'envolvente' || t === 'envolventeInicial') d += S.linha(2.6, 1, 1, 2.6) + S.linha(7.4, 1, 9, 2.6) + S.linha(1, 7.4, 2.6, 9) + S.linha(9, 7.4, 7.4, 9);
      const nome = (t === 'entradaMacro' ? 'E' : t === 'saidaMacro' ? 'S' : '') + (P(c, 'nome') || '');
      d += S.texto(5, 5, nome, nome.length > 3 ? 2 : 2.8);
      if (on) d += S.circ(5, 7.6, 0.6, 'f');
      return d;
    },
    props: [
      { chave: 'nome', texto: true, padrao: '1' },
      { chave: 'tipo', opcoes: ['normal', 'inicial', 'envolvente', 'envolventeInicial', 'macro', 'entradaMacro', 'saidaMacro'], padrao: 'normal' },
      { chave: 'envolvidas', texto: true, padrao: '', quando: (c) => /^envolvente/.test(P(c, 'tipo')) },
    ],
    config: [fig('etapa', 'tipo', ['normal', 'inicial', 'envolvente', 'envolventeInicial', 'macro', 'entradaMacro', 'saidaMacro'], { largo: true })],
  });

  /* ---------- transição ---------- */
  B.registrar({
    id: 'transicao', familia: 'grafcet', prefixo: '',
    caixa: (c) => [-3, 0, 13 + Math.max(10, txtLargura(P(c, P(c, 'mostrarDescricao') ? 'descricao' : 'condicao'), 2.4)), 10],
    portas: () => [gc('E', 5, 0, 'n'), gc('S', 5, 10, 's')],
    desenhar(c, estado) {
      const txt = P(c, 'mostrarDescricao') && P(c, 'descricao') ? P(c, 'descricao') : P(c, 'condicao');
      let d = S.linha(5, 0, 5, 10) + S.linha(2, 5, 8, 5) + S.ret(2, 4.6, 6, 0.8, 'f');
      d += S.texto(9.5, 5, txt || '', 2.4, 'start');
      if (P(c, 'nome')) d += S.texto(1.2, 5, '(' + String(P(c, 'nome')).replace(/^\(|\)$/g, '') + ')', 2, 'end');
      if (P(c, 'destino')) d += S.linha(5, 10, 5, 10) + S.texto(6, 9, '→ ' + P(c, 'destino'), 1.8, 'start');
      if (estado && estado.habilitada) d += S.ret(2, 4.3, 6, 1.4, 'aceso');
      return d;
    },
    props: [
      { chave: 'condicao', texto: true, padrao: '1', largo: true },
      { chave: 'nome', texto: true, padrao: '' },
      { chave: 'descricao', texto: true, padrao: '', largo: true },
      { chave: 'destino', texto: true, padrao: '' },
    ],
    config: [{ chave: 'mostrarDescricao', bool: true }],
  });

  /* ---------- ação ---------- */
  const TIPOS_ACAO = ['continua', 'ativacao', 'desativacao', 'evento', 'disparo', 'forcamento'];
  const textoAcao = (c) => {
    const t = P(c, 'tipo'), v = P(c, 'variavel') || '', a = P(c, 'atribuicao') || '';
    if (t === 'forcamento') return 'F/G' + (P(c, 'parcial') || '') + ':{' + (P(c, 'etapas') || '') + '}';
    if (t === 'continua') return v + (a && a !== '1' ? ' := ' + a : '');
    return v + ' := ' + (a || '1');
  };
  const largAcao = (c) => Math.max(20, Math.ceil((txtLargura(textoAcao(c), 2.6) + 4) / 5) * 5);
  B.registrar({
    id: 'acao', familia: 'grafcet', prefixo: '',
    caixa: (c) => [0, -5, largAcao(c), 15],
    portas: (c) => [gc('E', 0, 5, 'o'), gc('S', largAcao(c), 5, 'l')],
    desenhar(c, estado) {
      const w = largAcao(c), t = P(c, 'tipo'), cond = P(c, 'condicao'), on = !!(estado && estado.ativa);
      let d = S.ret(0, 0, w, 10, on ? 'aceso' : undefined) + S.texto(w / 2, 5, textoAcao(c), 2.6);
      // IEC 60848: ação memorizada na ativação (seta para dentro) / desativação (seta para fora) / no evento (seta + condição)
      if (t === 'ativacao') d += S.linha(3, 0, 3, -3.5) + S.poli([[2.2, -1.2], [3, 0], [3.8, -1.2]], true, 'f');
      if (t === 'desativacao') d += S.linha(3, 0, 3, -3.5) + S.poli([[2.2, -2.3], [3, -3.5], [3.8, -2.3]], true, 'f');
      if (t === 'evento' || t === 'disparo') d += S.linha(3, 0, 3, -3.5) + S.poli([[2.2, -1.2], [3, 0], [3.8, -1.2]], true, 'f') + S.texto(4, -2.6, (t === 'disparo' ? '⟂ ' : '') + (cond || ''), 2, 'start');
      if (t === 'continua' && cond) d += S.linha(w / 2, 0, w / 2, -3.5) + S.texto(w / 2 + 1, -2.6, cond, 2, 'start');
      return d;
    },
    props: [
      { chave: 'tipo', opcoes: TIPOS_ACAO, padrao: 'continua' },
      { chave: 'variavel', texto: true, padrao: 'A' },
      { chave: 'atribuicao', texto: true, padrao: '', quando: (c) => P(c, 'tipo') !== 'forcamento' },
      { chave: 'condicao', texto: true, padrao: '', quando: (c) => ['continua', 'evento', 'disparo'].includes(P(c, 'tipo')) },
      { chave: 'parcial', texto: true, padrao: '', quando: (c) => P(c, 'tipo') === 'forcamento' },
      { chave: 'etapas', texto: true, padrao: '', quando: (c) => P(c, 'tipo') === 'forcamento' },
    ],
    config: [fig('acao', 'tipo', TIPOS_ACAO, { largo: true })],
  });

  /* ---------- sincronização ---------- */
  const nRamos = (c) => Math.max(2, Math.min(12, Number(P(c, 'ramos')) || 3));
  B.registrar({
    id: 'sincronizacao', familia: 'grafcet', prefixo: '',
    // barra dupla; as linhas se prendem nos pontos da barra (de cima ou de baixo)
    caixa: (c) => [0, -1.5, 10 * (nRamos(c) - 1) + 10, 3],
    portas: (c) => Array.from({ length: nRamos(c) * 2 - 1 }, (_, i) => gc('P' + (i + 1), 5 + 5 * i, 0, i % 2 ? 's' : 'n')),
    desenhar: (c) => { const w = 10 * (nRamos(c) - 1) + 10; return S.linha(0, -0.6, w, -0.6) + S.linha(0, 0.6, w, 0.6); },
    props: [{ chave: 'ramos', unidade: '', min: 2, max: 12, padrao: 3 }],
  });

  /* ---------- GRAFCET parcial ---------- */
  B.registrar({
    id: 'grafcetParcial', familia: 'grafcet', prefixo: '',
    // moldura tracejada com o nome G<nome> embaixo à esquerda; as etapas dentro dela pertencem a esse GRAFCET parcial
    caixa: (c) => [0, 0, Number(P(c, 'largura')) || 60, Number(P(c, 'altura')) || 80],
    portas: () => [],
    desenhar(c) {
      const w = Number(P(c, 'largura')) || 60, h = Number(P(c, 'altura')) || 80;
      return S.ret(0, 0, w, h, 'tr') + S.texto(1.5, h - 2.5, 'G' + (P(c, 'nome') || ''), 2.8, 'start');
    },
    props: [
      { chave: 'nome', texto: true, padrao: '1' },
      { chave: 'largura', unidade: 'mm', min: 20, max: 1000, padrao: 60 },
      { chave: 'altura', unidade: 'mm', min: 20, max: 1000, padrao: 80 },
    ],
    redimensionar: (c, lx, ly) => ({ largura: Math.max(20, Math.round(lx / 2.5) * 2.5), altura: Math.max(20, Math.round(ly / 2.5) * 2.5) }),
  });

  /* ---------- GRAFCET-I/O ---------- */
  const N_IO = 8;
  B.registrar({
    id: 'grafcetIO', familia: 'grafcet', prefixo: 'A',
    // 8 entradas (à esquerda) e 8 saídas (à direita), cada uma com o nome da variável do GRAFCET
    caixa: () => [0, 0, 30, 45],
    portas: () => {
      const r = [];
      for (let i = 1; i <= N_IO; i++) { r.push(el('IN' + i, 0, 2.5 + 5 * (i - 1), '', 'o')); r.push(el('OUT' + i, 30, 2.5 + 5 * (i - 1), '', 'l')); }
      return r;
    },
    desenhar(c, estado) {
      let d = S.ret(2.5, 0, 25, 42.5) + S.texto(15, 44.2, 'GRAFCET-I/O', 1.8);
      for (let i = 1; i <= N_IO; i++) {
        const y = 2.5 + 5 * (i - 1), vi = P(c, 'in' + i), vo = P(c, 'out' + i);
        const ei = estado && estado.e && estado.e[i - 1], so = estado && estado.s && estado.s[i - 1];
        d += S.linha(0, y, 2.5, y) + S.linha(27.5, y, 30, y);
        if (ei) d += S.ret(2.7, y - 2.2, 11, 4.4, 'aceso');
        if (so) d += S.ret(16.3, y - 2.2, 11, 4.4, 'aceso');
        if (vi) d += S.texto(3.2, y, vi, 1.8, 'start');
        if (vo) d += S.texto(26.8, y, vo, 1.8, 'end');
      }
      return d + S.linha(15, 0, 15, 42.5, 'tr');
    },
    props: Array.from({ length: N_IO }, (_, i) => [{ chave: 'in' + (i + 1), texto: true, padrao: '' }, { chave: 'out' + (i + 1), texto: true, padrao: '' }]).flat(),
  });
})();
