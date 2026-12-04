/* Componentes digitais: blocos lógicos pela IEC 60617-12, entradas/saídas e o módulo digital.
 *
 * Conexões do tipo 'digital' (ligam só com digital, linha própria); entradas e saídas digitais e o módulo têm também
 * conexões elétricas: a entrada lê a tensão (acima de 10 V = 1), a saída põe 24 V quando está em 1.
 * Módulo digital: 24V, I1…I8 em cima; 0V, Q1…Q8 embaixo (ou 16 + 16). O circuito interno fica em props.circuito
 * ({componentes, linhas}); dentro dele, a entrada digital I1 lê a conexão I1 do módulo e a saída Q1 liga a Q1.
 * Funcionamento de cada bloco.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const fig = B.opcoesFig;
  const dg = (id, x, y, rotulo, dir) => ({ id, x, y, dir, tipo: 'digital', rotulo });
  const el = (id, x, y, rotulo, dir) => ({ id, x, y, dir, tipo: 'eletrica', rotulo });
  const aceso = (on) => (on ? 'aceso' : undefined);

  /* ---------- blocos lógicos ---------- */
  // entradas, qualificador (IEC 60617-12) e saída negada de cada função
  const FUNCOES = {
    E: { ent: ['I1', 'I2', 'I3'], txt: '&' },
    NE: { ent: ['I1', 'I2', 'I3'], txt: '&', neg: true },
    Eborda: { ent: ['I1', 'I2', 'I3'], txt: '&', borda: true },
    NEborda: { ent: ['I1', 'I2', 'I3'], txt: '&', neg: true, borda: true },
    OU: { ent: ['I1', 'I2', 'I3'], txt: '≥1' },
    NOU: { ent: ['I1', 'I2', 'I3'], txt: '≥1', neg: true },
    XOU: { ent: ['I1', 'I2'], txt: '=1' },
    NAO: { ent: ['I1'], txt: '1', neg: true },
    ton: { ent: ['Trg'], txt: 'TON', tempo: ['tempo'] },
    tof: { ent: ['Trg', 'R'], txt: 'TOF', tempo: ['tempo'] },
    tonof: { ent: ['Trg'], txt: 'TON/F', tempo: ['tempoLiga', 'tempoDesliga'] },
    tonr: { ent: ['Trg', 'R'], txt: 'TONR', tempo: ['tempo'] },
    autoRetencao: { ent: ['S', 'R'], txt: 'RS' },
    releImpulso: { ent: ['Trg', 'R'], txt: 'T' },
    relePulso: { ent: ['Trg'], txt: 'TP', tempo: ['tempo'] },
    relePulsoBorda: { ent: ['Trg'], txt: 'TP↑', tempo: ['tempo'] },
    relogio: { ent: [], txt: 'RTC', tempo: ['tempoLiga', 'tempoDesliga', 'repeticao'] },
    ctud: { ent: ['R', 'Cnt', 'Dir'], txt: 'CTUD' },
    geradorClock: { ent: ['En'], txt: 'CLK', tempo: ['tempo'] },
    geradorPulsos: { ent: ['En', 'Inv'], txt: 'GEN', tempo: ['tempoPulso', 'tempoPausa'] },
    limiarFrequencia: { ent: ['Fre'], txt: 'f>' },
  };
  const LOGICAS = ['E', 'NE', 'Eborda', 'NEborda', 'OU', 'NOU', 'XOU', 'NAO'];
  const ESPECIAIS = Object.keys(FUNCOES).filter((f) => !LOGICAS.includes(f));
  B.FUNCOES_DIGITAIS = FUNCOES;

  const yEnt = (n, i) => (n === 1 ? 5 : n === 2 ? [2.5, 7.5][i] : [2.5, 5, 7.5][i]);

  /** Bloco: caixa de 7,5 × 10 mm entre as entradas (à esquerda) e a saída Q (à direita). */
  function desenharBloco(c, estado) {
    const f = FUNCOES[P(c, 'funcao')] || FUNCOES.E;
    const on = !!(estado && estado.q);
    let d = S.ret(2.5, 0, 7.5, 10, aceso(on)) + S.texto(6.25, f.ent.length > 1 && LOGICAS.includes(P(c, 'funcao')) ? 2.4 : 2.2, f.txt, f.txt.length > 3 ? 1.6 : 2.2);
    f.ent.forEach((nome, i) => {
      const y = yEnt(f.ent.length, i);
      d += S.linha(0, y, 2.5, y);
      if (!LOGICAS.includes(P(c, 'funcao'))) d += S.texto(3, y, nome, 1.3, 'start');
      if (f.borda) d += S.poli([[2.5, y - 0.8], [3.4, y], [2.5, y + 0.8]]);
    });
    if (f.neg) d += S.circ(10.6, 5, 0.6) + S.linha(11.2, 5, 12.5, 5);
    else d += S.linha(10, 5, 12.5, 5);
    if (estado && estado.contagem !== undefined) d += S.texto(6.25, 7.6, String(estado.contagem), 1.6);
    return d;
  }

  B.registrar({
    id: 'blocoDigital', familia: 'digital', prefixo: '',
    caixa: () => [0, 0, 12.5, 10],
    portas(c) {
      const f = FUNCOES[P(c, 'funcao')] || FUNCOES.E;
      return f.ent.map((n, i) => dg(n, 0, yEnt(f.ent.length, i), LOGICAS.includes(P(c, 'funcao')) ? '' : '', 'o')).concat([dg('Q', 12.5, 5, '', 'l')]);
    },
    desenhar: desenharBloco,
    props: [
      { chave: 'funcao', opcoes: Object.keys(FUNCOES), padrao: 'E' },
      { chave: 'tempo', unidade: 's', min: 0, max: 1000, padrao: 3, quando: (c) => (FUNCOES[P(c, 'funcao')].tempo || []).includes('tempo') },
      { chave: 'tempoLiga', unidade: 's', min: 0, max: 1000, padrao: (e) => 3, quando: (c) => (FUNCOES[P(c, 'funcao')].tempo || []).includes('tempoLiga') },
      { chave: 'tempoDesliga', unidade: 's', min: 0, max: 1000, padrao: 3, quando: (c) => (FUNCOES[P(c, 'funcao')].tempo || []).includes('tempoDesliga') },
      { chave: 'repeticao', unidade: 's', min: 0.1, max: 1000, padrao: 60, quando: (c) => P(c, 'funcao') === 'relogio' },
      { chave: 'liga', bool: true, padrao: true, quando: (c) => P(c, 'funcao') === 'relogio' },
      { chave: 'desliga', bool: true, padrao: true, quando: (c) => P(c, 'funcao') === 'relogio' },
      { chave: 'repetir', bool: true, padrao: true, quando: (c) => P(c, 'funcao') === 'relogio' },
      { chave: 'tempoPulso', unidade: 's', min: 0.1, max: 100, padrao: 3, quando: (c) => P(c, 'funcao') === 'geradorPulsos' },
      { chave: 'tempoPausa', unidade: 's', min: 0.1, max: 100, padrao: 1, quando: (c) => P(c, 'funcao') === 'geradorPulsos' },
      { chave: 'valor', unidade: '', min: 0, max: 9999, padrao: 5, quando: (c) => P(c, 'funcao') === 'ctud' },
      { chave: 'janela', unidade: 's', min: 0.1, max: 100, padrao: 5, quando: (c) => P(c, 'funcao') === 'limiarFrequencia' },
      { chave: 'fLiga', unidade: '', min: 0, max: 100, padrao: 6, quando: (c) => P(c, 'funcao') === 'limiarFrequencia' },
      { chave: 'fDesliga', unidade: '', min: 0, max: 100, padrao: 2, quando: (c) => P(c, 'funcao') === 'limiarFrequencia' },
    ],
    config: [fig('blocoDigital', 'funcao', LOGICAS), fig('blocoDigital', 'funcao', ESPECIAIS, { largo: true }),
      { chave: 'liga', bool: true, quando: (c) => P(c, 'funcao') === 'relogio' }, { chave: 'desliga', bool: true, quando: (c) => P(c, 'funcao') === 'relogio' },
      { chave: 'repetir', bool: true, quando: (c) => P(c, 'funcao') === 'relogio' }],
  });
  // um item da biblioteca para cada função
  for (const f of Object.keys(FUNCOES)) B.predefinir({ id: 'dig_' + f, tipo: 'blocoDigital', edicoes: ['H', 'P'], props: { funcao: f } });

  /* ---------- entradas, saídas, marcador e níveis fixos ---------- */

  B.registrar({
    id: 'entradaDigital', familia: 'digital', prefixo: 'I',
    // entrada digital: lê a conexão elétrica E (acima de 10 V = 1) ou o clique; dentro do módulo, a conexão Ix do módulo
    caixa: () => [0, 0, 12.5, 10],
    portas: () => [el('E', 0, 5, '', 'o'), el('V24', 5, 0, '', 'n'), el('ZERO', 5, 10, '', 's'), dg('Q', 12.5, 5, '', 'l')],
    desenhar: (c, estado) => S.linha(0, 5, 2.5, 5) + S.linha(5, 0, 5, 2.5) + S.linha(5, 7.5, 5, 10) + S.linha(10, 5, 12.5, 5) +
      S.ret(2.5, 2.5, 7.5, 5, aceso(estado && estado.q)) + S.texto(6.25, 5, (c.des || 'I').trim() || 'I', 2),
  });

  B.registrar({
    id: 'saidaDigital', familia: 'digital', prefixo: 'Q',
    // saída digital: em 1 põe 24 V na conexão elétrica A; Q repassa o sinal digital; dentro do módulo, liga a Qx do módulo
    caixa: () => [0, 0, 12.5, 10],
    portas: () => [dg('I', 0, 5, '', 'o'), el('V24', 5, 0, '', 'n'), el('ZERO', 5, 10, '', 's'), dg('Q', 12.5, 2.5, '', 'l'), el('A', 12.5, 7.5, '', 'l')],
    desenhar: (c, estado) => S.linha(0, 5, 2.5, 5) + S.linha(5, 0, 5, 2.5) + S.linha(5, 7.5, 5, 10) + S.linha(10, 2.5, 12.5, 2.5) + S.linha(10, 7.5, 12.5, 7.5) +
      S.ret(2.5, 1.25, 7.5, 7.5, aceso(estado && estado.q)) + S.texto(6.25, 5, (c.des || 'Q').trim() || 'Q', 2),
  });

  B.registrar({
    id: 'marcador', familia: 'digital', prefixo: 'M',
    // marcador (memória): a saída repete a entrada com um ciclo de atraso; valor inicial ajustável
    caixa: () => [0, 0, 12.5, 10],
    portas: () => [dg('I', 0, 5, '', 'o'), dg('Q', 12.5, 5, '', 'l')],
    desenhar: (c, estado) => S.linha(0, 5, 2.5, 5) + S.linha(10, 5, 12.5, 5) + S.ret(2.5, 2.5, 7.5, 5, aceso(estado && estado.q)) + S.texto(6.25, 5, (c.des || 'M').trim() || 'M', 2),
    props: [{ chave: 'inicial', bool: true, padrao: false }],
    config: [{ chave: 'inicial', bool: true }],
  });

  B.registrar({
    id: 'nivelDigital', familia: 'digital', prefixo: '',
    caixa: () => [2.5, 2.5, 10, 5],
    portas: () => [dg('Q', 12.5, 5, '', 'l')],
    desenhar: (c) => S.ret(2.5, 2.5, 7.5, 5) + S.texto(6.25, 5, P(c, 'nivel') === 'alto' ? 'hi' : 'lo', 2) + S.linha(10, 5, 12.5, 5),
    props: [{ chave: 'nivel', opcoes: ['alto', 'baixo'], padrao: 'alto' }],
    config: [fig('nivelDigital', 'nivel', ['alto', 'baixo'])],
  });

  /* ---------- módulo digital ---------- */
  const nES = (c) => (P(c, 'entradas') === '16' ? 16 : 8);
  /** Circuito interno novo: entradas I1…In à esquerda e saídas Q1…Qn à direita. */
  B.circuitoModulo = function (n) {
    const comps = [];
    for (let i = 1; i <= n; i++) {
      comps.push({ id: 'mi' + i, tipo: 'entradaDigital', x: 20, y: 15 + (i - 1) * 15, rot: 0, espH: false, espV: false, des: 'I' + i, props: {} });
      comps.push({ id: 'mq' + i, tipo: 'saidaDigital', x: 160, y: 15 + (i - 1) * 15, rot: 0, espH: false, espV: false, des: 'Q' + i, props: {} });
    }
    return { componentes: comps, linhas: [] };
  };

  B.registrar({
    id: 'moduloDigital', familia: 'digital', prefixo: 'A',
    //: 24V, I1…I8 em cima e 0V, Q1…Q8 embaixo; dois cliques abrem o circuito interno
    caixa: (c) => [-2.5, 0, 5 * nES(c) + 5, 30],
    portas(c) {
      const n = nES(c), r = [el('V24', 0, 0, '', 'n'), el('ZERO', 0, 30, '', 's')];
      for (let i = 1; i <= n; i++) { r.push(el('I' + i, 5 * i, 0, '', 'n')); r.push(el('Q' + i, 5 * i, 30, '', 's')); }
      return r;
    },
    desenhar(c, estado) {
      const n = nES(c), w = 5 * n + 5;
      let d = S.ret(-2.5, 5, w, 20) + S.linha(-2.5, 10, w - 2.5, 10) + S.linha(-2.5, 20, w - 2.5, 20);
      const cab = (x, y, t) => S.texto(x, y, t, n > 8 ? 1.3 : 1.7);
      d += S.linha(0, 0, 0, 5) + S.linha(0, 25, 0, 30) + cab(0, 7.5, '24V') + cab(0, 22.5, '0V');
      for (let i = 1; i <= n; i++) {
        const x = 5 * i, ei = estado && estado.e && estado.e[i - 1], qi = estado && estado.s && estado.s[i - 1];
        d += S.linha(x, 0, x, 5) + S.linha(x, 25, x, 30) + S.linha(x - 2.5, 5, x - 2.5, 10) + S.linha(x - 2.5, 20, x - 2.5, 25);
        d += (ei ? S.ret(x - 2.3, 5.2, 4.6, 4.6, 'aceso') : '') + (qi ? S.ret(x - 2.3, 20.2, 4.6, 4.6, 'aceso') : '');
        d += cab(x, 7.5, 'I' + i) + cab(x, 22.5, 'Q' + i);
      }
      return d + S.texto(w / 2 - 2.5, 15, FW.t('comp.moduloDigital.rotulo'), 2);
    },
    props: [
      { chave: 'entradas', opcoes: ['8', '16'], padrao: '8' },
      { chave: 'circuito', oculta: true, padrao: () => B.circuitoModulo(8) },
    ],
    config: [fig('moduloDigital', 'entradas', ['8', '16'])],
    // dois cliques: abre o circuito interno numa aba (Configuração fica no botão direito > Propriedades)
    abrirInterno: (c) => FW.modulo && FW.modulo.abrir(c),
  });
})();
