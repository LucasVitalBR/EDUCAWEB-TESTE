/* Componentes elétricos (Fase 2: eletro-hidráulica e eletropneumática), símbolos pela IEC 60617.
 *
 * Desenhados na vertical, com as conexões em cima e embaixo (na grade de 2,5 mm), como nos esquemas de comando.
 * A identificação do componente é a MARCA que liga as partes: a bobina K1 comanda os contatos K1;
 * a bobina Y1 comanda o solenoide Y1 da válvula (marca escrita na janela da válvula).
 * Conexões do tipo 'eletrica': só ligam com conexões elétricas (linha fina).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const fig = B.opcoesFig;
  const el = (id, x, y, rotulo, dir) => ({ id, x, y, dir, tipo: 'eletrica', rotulo });

  /* ---------- alimentação ---------- */

  // desenho pela IEC 60617 (padrão) ou ladder
  const LADDER = { chave: 'desenho', opcoes: ['iec', 'ladder'], padrao: 'iec' };
  const ladder = (c) => P(c, 'desenho') === 'ladder';
  const curtoTxt = (estado) => (estado && estado.curto ? S.texto(0, -6, FW.t('sim.curto'), 2).replace('class="tx"', 'class="tx fw-txt-erro"') : '');

  B.registrar({
    id: 'fonte24', familia: 'eletrica',
    // borne de +24 V: círculo de borne, a marca e a ligação para baixo; ladder: trilho L1
    caixa: () => [-4, -4, 8, 9],
    portas: () => [el('A', 0, 5, '', 's')],
    desenhar: (c, estado) => (ladder(c)
      ? S.linha(0, 5, 0, -1) + S.linha(-2.5, -1, 2.5, -1) + S.texto(0, -2.8, 'L1 +24V', 2)
      : S.linha(0, 5, 0, 1.8) + S.circ(0, 1, 0.8) + S.texto(0, -2.3, '+24V', 2.2)) + curtoTxt(estado),
    props: [LADDER],
  });

  B.registrar({
    id: 'fonte0', familia: 'eletrica',
    caixa: () => [-4, 0, 8, 9],
    portas: () => [el('A', 0, 0, '', 'n')],
    desenhar: (c, estado) => (ladder(c)
      ? S.linha(0, 0, 0, 5) + S.linha(-2.5, 5, 2.5, 5) + S.texto(0, 7.2, 'L2 0V', 2)
      : S.linha(0, 0, 0, 3.2) + S.circ(0, 4, 0.8) + S.texto(0, 7.2, '0V', 2.2)) + curtoTxt(estado),
    props: [LADDER],
  });

  /* ---------- contatos ---------- */

  /** Losango do sensor de proximidade (IEC 60617), à esquerda da lâmina. */
  const losango = () => S.poli([[-8.6, 5], [-6.1, 2.5], [-3.6, 5], [-6.1, 7.5]], true);
  // acionamento desenhado à esquerda da lâmina, ligado a ela por uma linha tracejada (IEC 60617)
  const ACION = {
    botao: () => S.linha(-5, 3.6, -5, 6.4) + S.linha(-5, 3.6, -4.3, 3.6) + S.linha(-5, 6.4, -4.3, 6.4),
    trava: () => S.linha(-5, 3.6, -5, 6.4) + S.linha(-5, 3.6, -4.3, 3.6) + S.linha(-5, 6.4, -4.3, 6.4) + S.poli([[-3.6, 4.2], [-3.1, 5], [-2.6, 4.2]]),
    rele: () => '',
    fimCurso: () => S.linha(-5.2, 5, -4.3, 5) + S.poli([[-6.4, 3.8], [-5.2, 5], [-6.4, 6.2]]),
    rolete: () => S.circ(-5.6, 5, 1) + S.linha(-4.6, 5, -4.3, 5),
    pressostato: () => S.ret(-7.6, 3.4, 3.2, 3.2) + S.texto(-6, 5, 'p', 2.2),
    indutivo: () => losango() + S.cam('M-7.6,5 q0.5,-1 1,0 t1,0'),
    capacitivo: () => losango() + S.linha(-6.6, 4, -6.6, 6) + S.linha(-5.6, 4, -5.6, 6),
    optico: () => losango() + S.seta(-7.4, 6, -6.2, 4.6) + S.seta(-6.4, 6.2, -5.2, 4.8),
    reed: () => losango() + S.ret(-7.1, 4.3, 2, 1.4),
  };

  /** Função da bobina com a mesma marca (para o contato de relé temporizado). */
  function funcaoDaBobina(c) {
    const doc = (FW.sim && FW.sim.doc) || (FW.doc && FW.doc.atual);
    const des = (c.des || '').trim();
    if (!doc || !des) return '';
    const b = doc.componentes.find((q) => q.tipo === 'bobina' && (q.des || '').trim() === des);
    return b ? P(b, 'funcao') : '';
  }

  /** Contato ladder: −| |− (NA) e −|/|− (NF), na horizontal; fechado = barra cheia entre as placas. */
  function contatoLadder(c, estado) {
    const f = P(c, 'funcao'), on = !!(estado && estado.acionado);
    const um = (y, nf) => S.linha(0, y, 3.5, y) + S.linha(3.5, y - 2.5, 3.5, y + 2.5) + S.linha(6.5, y - 2.5, 6.5, y + 2.5) + S.linha(6.5, y, 10, y) +
      (nf ? S.linha(2.8, y + 2.5, 7.2, y - 2.5) : '') + ((nf ? !on : on) ? S.ret(3.5, y - 0.4, 3, 0.8, 'f') : '');
    const fb = funcaoDaBobina(c);
    const tempo = fb === 'retardoLiga' ? 'TON' : fb === 'retardoDesliga' ? 'TOF' : '';
    if (f === 'duplo') return um(2.5, false) + um(10, true) + S.linha(5, 5, 5, 7.5, 'tr');
    return um(5, f === 'NF') + (tempo ? S.texto(5, 0.6, tempo, 1.6) : '');
  }

  /** Lâmina do contato; acionado = posição trocada (botão apertado, relé ligado…). */
  function desenharContato(c, estado) {
    if (ladder(c)) return contatoLadder(c, estado);
    const f = P(c, 'funcao'), ac = P(c, 'acionamento'), on = !!(estado && estado.acionado);
    const tr = (x2, y2) => (ACION[ac] && !/^rele/.test(ac) ? S.linha(x2, y2, ['indutivo', 'capacitivo', 'optico', 'reed'].includes(ac) ? -3.6 : -4.3, 5, 'tr') : '');
    if (f === 'duplo') {
      // dois contatos no mesmo acionamento: NA (3–4) à esquerda e NF (1–2) à direita
      const na = on ? S.linha(0, 7, 0.4, 3) : S.linha(0, 7, -2.2, 3.4);
      const nf = on ? S.linha(5, 7, 3.4, 3.1) : S.linha(5, 7, 7.4, 2.6);
      return S.linha(0, 0, 0, 3) + S.linha(0, 10, 0, 7) + na + S.linha(5, 0, 5, 3) + S.linha(5, 3, 7, 3) + S.linha(5, 10, 5, 7) + nf +
        S.linha(on ? 0.2 : -1.1, 5, on ? 4.2 : 6.2, 5, 'tr') + tr(on ? 0.2 : -1.1, 5) + (ACION[ac] ? ACION[ac]() : '');
    }
    if (f === 'comutador') {
      // comum embaixo; NF (2) em cima à direita, NA (4) em cima à esquerda
      const ponta = on ? [-2.5, 3] : [2.5, 3];
      return S.linha(0, 10, 0, 7) + S.linha(2.5, 0, 2.5, 3) + S.linha(2.5, 3, 1.4, 3) + S.linha(-2.5, 0, -2.5, 3.4) +
        S.linha(0, 7, ponta[0], ponta[1]) + tr((ponta[0]) / 2, 5) + (ACION[ac] ? ACION[ac]() : '');
    }
    let lam;
    if (f === 'NF') lam = on ? S.linha(0, 7, -1.6, 3.1) : S.linha(0, 7, 2.4, 2.6);
    else lam = on ? S.linha(0, 7, 0.4, 3) : S.linha(0, 7, -2.2, 3.4);
    const meio = f === 'NF' ? (on ? [-0.8, 5] : [1.2, 4.8]) : on ? [0.2, 5] : [-1.1, 5.2];
    // contato de relé temporizado (IEC 60617): arco ("paraquedas") no traço de comando, voltado para o lado do retardo
    let ret = '';
    if (ac === 'rele') {
      const fb = funcaoDaBobina(c);
      if (fb === 'retardoLiga' || fb === 'retardoDesliga') {
        const varre = fb === 'retardoLiga' ? 0 : 1;
        ret = S.linha(meio[0], meio[1], -3.4, 5, 'tr') + S.linha(-3.4, 3.4, -3.4, 6.6) + S.cam(`M-3.4,3.4 A1.6,1.6 0 0 ${varre} -3.4,6.6`);
      }
    }
    return S.linha(0, 0, 0, 3) + (f === 'NF' ? S.linha(0, 3, 2, 3) : '') + S.linha(0, 10, 0, 7) + lam + tr(meio[0], meio[1]) + (ACION[ac] ? ACION[ac]() : '') + ret;
  }

  const ROTULOS = { NA: ['4', '3'], NF: ['2', '1'] };
  B.registrar({
    id: 'contato', familia: 'eletrica',
    // botões, chaves e fins de curso: S1, S2…; contato de relé fica com a marca da bobina, escrita pelo usuário
    prefixo: (c) => (P(c, 'acionamento') === 'rele' ? '' : 'S'),
    // relé não desenha acionamento: caixa estreita, para a marca (à esquerda) ficar junto do contato
    caixa: (c) => (ladder(c) ? (P(c, 'funcao') === 'duplo' ? [0, -0.5, 10, 13] : [0, 0, 10, 10])
      : P(c, 'funcao') === 'duplo' ? [-9, 0, 17, 10] : P(c, 'acionamento') === 'rele' ? [-3.5, 0, 7, 10] : [-9, 0, 12, 10]),
    portas(c) {
      const f = P(c, 'funcao');
      if (ladder(c)) {
        if (f === 'duplo') return [el('A', 0, 2.5, '', 'o'), el('B', 10, 2.5, '', 'l'), el('A2', 0, 10, '', 'o'), el('B2', 10, 10, '', 'l')];
        return [el('A', 0, 5, '', 'o'), el('B', 10, 5, '', 'l')];
      }
      if (f === 'duplo') return [el('A', 0, 0, '3', 'n'), el('B', 0, 10, '4', 's'), el('A2', 5, 0, '1', 'n'), el('B2', 5, 10, '2', 's')];
      if (f === 'comutador') return [el('C', 0, 10, '1', 's'), el('NF', 2.5, 0, '2', 'n'), el('NA', -2.5, 0, '4', 'n')];
      const [cima, baixo] = ROTULOS[f] || ROTULOS.NA;
      return [el('A', 0, 0, cima, 'n'), el('B', 0, 10, baixo, 's')];
    },
    desenhar: desenharContato,
    props: [
      { chave: 'funcao', opcoes: ['NA', 'NF', 'comutador', 'duplo'], padrao: 'NA' },
      { chave: 'acionamento', opcoes: Object.keys(ACION), padrao: 'botao' },
      LADDER,
    ],
    config: [fig('contato', 'funcao', ['NA', 'NF', 'comutador', 'duplo']), fig('contato', 'acionamento', Object.keys(ACION), { largo: true }), fig('contato', 'desenho', ['iec', 'ladder'])],
  });

  /* ---------- bobinas e lâmpada ---------- */

  B.registrar({
    id: 'bobina', familia: 'eletrica', prefixo: (c) => (P(c, 'funcao') === 'solenoide' ? 'Y' : 'K'),
    // bobina: retângulo (IEC 60617); do solenoide da válvula com a diagonal, como no acionamento da válvula
    // todas as bobinas (IEC) seguem a mesma proporção: retângulo 9,6 × 4; muda só o detalhe do acionamento
    // (diagonal = solenoide, caixa com X = retardo na ligação, caixa cheia = retardo no desligamento, segunda bobina R = contador)
    caixa: (c) => {
      if (ladder(c)) return [0, 0, 10, 10];
      const f = P(c, 'funcao');
      if (f === 'contador') return [-5, 0, 22.5, 10];
      if (f === 'solenoide') return P(c, 'valvula') === false ? [-5, 0, 10, 10] : [-5, 0, 19, 10];
      if (/^retardo/.test(f)) return [-5, 0, 13, 10];
      return [-5, 0, 10, 10];
    },
    portas: (c) => (ladder(c) ? [el('A1', 0, 5, '', 'o'), el('A2', 10, 5, '', 'l')] : P(c, 'funcao') === 'contador'
      ? [el('A1', 0, 0, 'A1', 'n'), el('A2', 0, 10, 'A2', 's'), el('R1', 12.5, 0, 'R1', 'n'), el('R2', 12.5, 10, 'R2', 's')]
      : [el('A1', 0, 0, 'A1', 'n'), el('A2', 0, 10, 'A2', 's')]),
    desenhar(c, estado) {
      const on = !!(estado && estado.ligado);
      const f = P(c, 'funcao');
      if (ladder(c)) {
        // bobina ladder: −( )−; temporizada com TON/TOF, solenoide com SOL, contador com CTU
        const txt = { retardoLiga: 'TON', retardoDesliga: 'TOF', solenoide: 'SOL', contador: 'CTU' }[f] || '';
        return S.linha(0, 5, 2.6, 5) + S.linha(7.4, 5, 10, 5) + S.cam('M3.6,2.2 A3.4,3.4 0 0 0 3.6,7.8', on ? 'aceso' : undefined) +
          S.cam('M6.4,2.2 A3.4,3.4 0 0 1 6.4,7.8', on ? 'aceso' : undefined) + (txt ? S.texto(5, 5, txt, 1.5) : '');
      }
      if (f === 'solenoide') {
        // solenoide: retângulo 2,4:1 com a diagonal fina no centro; à direita, a linha tracejada até o símbolo da válvula que
        // ele aciona (os dois triângulos de ponta com ponta e as hastes). A ligação com a válvula é feita depois, pelo nome (Y1…).
        let s = S.linha(0, 0, 0, 3) + S.linha(0, 7, 0, 10) + S.ret(-4.8, 3, 9.6, 4, on ? 'aceso' : undefined) + S.linha(-2.2, 7, 2.2, 3);
        if (P(c, 'valvula') !== false) {
          s += S.linha(4.8, 5, 10.4, 5, 'tr') + S.linha(12, 0, 12, 3.2) + S.linha(12, 6.8, 12, 10) +
            S.poli([[10.2, 3.2], [13.8, 3.2], [12, 5]], true) + S.poli([[10.2, 6.8], [13.8, 6.8], [12, 5]], true);
        }
        return s;
      }
      let d = S.linha(0, 0, 0, 3) + S.linha(0, 7, 0, 10) + S.ret(-4.8, 3, 9.6, 4, on ? 'aceso' : undefined);
      // IEC 60617: retardo na ligação = caixa ao lado com o X; retardo no desligamento = caixa ao lado cheia
      if (f === 'retardoLiga') d += S.ret(4.8, 3, 3, 4) + S.linha(4.8, 3, 7.8, 7) + S.linha(4.8, 7, 7.8, 3);
      if (f === 'retardoDesliga') d += S.ret(4.8, 3, 3, 4, 'f');
      if (f === 'contador') {
        // contador: a bobina de contagem (A1–A2) e a de reposição (R1–R2), com a contagem atual
        d += S.linha(12.5, 0, 12.5, 3) + S.linha(12.5, 7, 12.5, 10) + S.ret(7.7, 3, 9.6, 4) + S.texto(12.5, 5, 'R', 2) +
          S.texto(0, 5, estado && estado.contagem !== undefined ? String(estado.contagem) : 'n', 2.2);
      }
      return d;
    },
    props: [
      { chave: 'funcao', opcoes: ['rele', 'solenoide', 'retardoLiga', 'retardoDesliga', 'contador'], padrao: 'rele' },
      { chave: 'tempo', unidade: 's', min: 0, max: 1000, padrao: 1, quando: (c) => /^retardo/.test(P(c, 'funcao')) },
      { chave: 'valor', unidade: '', min: 1, max: 9999, padrao: 3, quando: (c) => P(c, 'funcao') === 'contador' },
      { chave: 'valvula', bool: true, padrao: true, quando: (c) => P(c, 'funcao') === 'solenoide' && !ladder(c) },
      LADDER,
    ],
    config: [fig('bobina', 'funcao', ['rele', 'solenoide', 'retardoLiga', 'retardoDesliga', 'contador'], { largo: true }), fig('bobina', 'desenho', ['iec', 'ladder'])],
  });
  B.predefinir({ id: 'solenoideY', tipo: 'bobina', edicoes: ['H', 'P'], props: { funcao: 'solenoide' } });

  // cores do LED/lâmpada (padrão de sinaleiros: vermelho, verde, amarelo, azul, branco, laranja)
  const CORES_LED = { amarelo: '#e0a100', vermelho: '#e03131', verde: '#2f9e44', azul: '#1c7ed6', branco: '#e9ecef', laranja: '#f76707' };
  B.CORES_LED = CORES_LED;
  B.registrar({
    id: 'lampada', familia: 'eletrica', prefixo: 'H',
    caixa: () => [-3.5, 0, 7, 10],
    portas: () => [el('A', 0, 0, 'X1', 'n'), el('B', 0, 10, 'X2', 's')],
    desenhar(c, estado) {
      const cor = CORES_LED[P(c, 'cor')] || CORES_LED.amarelo;
      const on = !!(estado && estado.ligado);
      // apagada: tom fraco da cor (para a cor aparecer também na edição); acesa: cor cheia
      const bulbo = `<circle cx="0" cy="5" r="3" style="fill:${cor};fill-opacity:${on ? 0.92 : 0.28}"/>`;
      return S.linha(0, 0, 0, 2) + S.linha(0, 8, 0, 10) + bulbo + S.circ(0, 5, 3) +
        S.linha(-2.1, 2.9, 2.1, 7.1) + S.linha(-2.1, 7.1, 2.1, 2.9);
    },
    props: [{ chave: 'cor', opcoes: Object.keys(CORES_LED), padrao: 'amarelo' }],
    config: [fig('lampada', 'cor', Object.keys(CORES_LED), { largo: true })],
  });

  // prontos da biblioteca: os contatos mais usados
  const pc = (id, funcao, acionamento) => B.predefinir({ id, tipo: 'contato', edicoes: ['H', 'P'], props: { funcao, acionamento } });
  pc('botaoNA', 'NA', 'botao');
  pc('botaoNF', 'NF', 'botao');
  pc('chaveNA', 'NA', 'trava');
  pc('releNA', 'NA', 'rele');
  pc('releNF', 'NF', 'rele');
  pc('releComutador', 'comutador', 'rele');
  pc('fimCursoNA', 'NA', 'fimCurso');
  pc('fimCursoNF', 'NF', 'fimCurso');
  pc('sensorIndutivo', 'NA', 'indutivo');
  pc('sensorCapacitivo', 'NA', 'capacitivo');
  pc('sensorOptico', 'NA', 'optico');
  pc('sensorReed', 'NA', 'reed');
  pc('pressostatoNA', 'NA', 'pressostato');
  const pb = (id, funcao) => B.predefinir({ id, tipo: 'bobina', edicoes: ['H', 'P'], props: { funcao } });
  pb('releRetardoLiga', 'retardoLiga');
  pb('releRetardoDesliga', 'retardoDesliga');
  pb('releContador', 'contador');

  /* ---------- sinalização, atuadores e medidores (IEC 60617) ---------- */

  B.registrar({
    id: 'buzina', familia: 'eletrica', prefixo: 'H',
    // buzina: semicírculo com o lado reto ligado às conexões; tocando = ondas em volta
    caixa: () => [-4, 0, 9, 10],
    portas: () => [el('A', 0, 0, 'X1', 'n'), el('B', 0, 10, 'X2', 's')],
    desenhar: (c, estado) => S.linha(0, 0, 0, 2) + S.linha(0, 8, 0, 10) + S.linha(0, 2, -1, 2) + S.linha(0, 8, -1, 8) +
      S.linha(-1, 1.6, -1, 8.4) + S.cam('M-1,1.6 A3.4,3.4 0 0 1 -1,8.4', estado && estado.ligado ? 'aceso' : undefined) +
      (estado && estado.ligado ? S.cam('M2.6,2.6 A3.6,3.6 0 0 1 2.6,7.4') + S.cam('M3.6,1.8 A4.6,4.6 0 0 1 3.6,8.2') : ''),
  });

  B.registrar({
    id: 'motorCC', familia: 'eletrica', prefixo: 'M',
    // motor de corrente contínua: círculo com M e o traço de CC; girando, o ponteiro acompanha o eixo
    caixa: () => [-5, 0, 10, 15],
    portas: () => [el('A', 0, 0, '+', 'n'), el('B', 0, 15, '−', 's')],
    desenhar(c, estado) {
      const a = estado && estado.ang !== undefined ? estado.ang : -Math.PI / 2;
      return S.linha(0, 0, 0, 2.5) + S.linha(0, 12, 0, 15) + S.circ(0, 7.5, 4.5, estado && estado.ligado ? 'aceso' : undefined) +
        S.texto(0, 6.7, 'M', 3) + S.linha(-1.6, 9.3, 1.6, 9.3) + S.linha(-1.6, 10.1, -0.9, 10.1) + S.linha(-0.3, 10.1, 0.3, 10.1) + S.linha(0.9, 10.1, 1.6, 10.1) +
        S.linha(Math.cos(a) * 3.4, 7.5 + Math.sin(a) * 3.4, Math.cos(a) * 4.5, 7.5 + Math.sin(a) * 4.5) +
        (estado && estado.rpm !== undefined ? S.texto(5.5, 3, Math.round(estado.rpm) + ' rpm', 2, 'start') : '');
    },
    props: [
      { chave: 'rotacao', unidade: 'rpm', min: 10, max: 20000, padrao: 75 },
      { chave: 'torque', unidade: 'N·m', min: 0, max: 20, padrao: 0 },
    ],
  });

  B.registrar({
    id: 'solenoideTracao', familia: 'eletrica', prefixo: 'M',
    // solenoide de tração (eletroímã de curso): bobina com o núcleo, que recua quando energizado e volta pela mola
    caixa: () => [-5, 0, 20, 10],
    portas: () => [el('A', 0, 0, '1', 'n'), el('B', 0, 10, '2', 's')],
    desenhar(c, estado) {
      const on = !!(estado && estado.ligado), x = on ? 4.8 : 7.3;
      return S.linha(0, 0, 0, 3) + S.linha(0, 7, 0, 10) + S.ret(-4.8, 3, 9.6, 4, on ? 'aceso' : undefined) + S.linha(-2.2, 7, 2.2, 3) +
        S.ret(x, 4.2, 4, 1.6) + S.linha(x + 4, 5, 14.3, 5);
    },
  });

  const medidor = (letra) => (c, estado) => {
    const val = estado ? (letra === 'V' ? estado.v : estado.i) : undefined;
    return S.linha(0, 0, 0, 2) + S.linha(0, 8, 0, 10) + S.circ(0, 5, 3) + S.texto(0, 5, letra, 2.6) +
      (val !== undefined ? S.texto(4, 5, (Math.round(val * 100) / 100).toLocaleString('pt-BR') + ' ' + letra, 2, 'start') : '');
  };
  B.registrar({
    id: 'voltimetro', familia: 'eletrica', prefixo: 'P',
    caixa: () => [-3.5, 0, 7, 10],
    portas: () => [el('A', 0, 0, '+', 'n'), el('B', 0, 10, '−', 's')],
    desenhar: medidor('V'),
  });
  B.registrar({
    id: 'amperimetro', familia: 'eletrica', prefixo: 'P',
    caixa: () => [-3.5, 0, 7, 10],
    portas: () => [el('A', 0, 0, '+', 'n'), el('B', 0, 10, '−', 's')],
    desenhar: medidor('A'),
  });

  B.registrar({
    id: 'limitadorPartida', familia: 'eletrica', prefixo: 'K',
    // limitador de corrente de partida: relé (IN–0V) com o contato 24V–OUT, que limita a corrente logo depois de fechar
    caixa: () => [-5, 0, 17.5, 30],
    portas: () => [el('V24', 0, 0, '24V', 'n'), el('OUT', 0, 30, 'OUT', 's'), el('IN', 12.5, 10, 'IN', 'l'), el('ZERO', 12.5, 20, '0V', 'l')],
    desenhar(c, estado) {
      const on = !!(estado && estado.ligado);
      return S.ret(-3.5, 3, 13, 24) + S.linha(0, 0, 0, 3) + S.linha(0, 27, 0, 30) + S.linha(9.5, 10, 12.5, 10) + S.linha(9.5, 20, 12.5, 20) +
        S.linha(0, 6, 0, 11) + (on ? S.linha(0, 11, 0, 17) : S.linha(0, 17, -2.2, 11.4)) + S.linha(0, 17, 0, 24) +
        S.ret(4, 12, 4, 6, on ? 'aceso' : undefined) + S.texto(6, 22.5, estado && estado.limitando ? 'I>!' : 'I>', 2);
    },
    props: [
      { chave: 'duracao', unidade: 'ms', min: 1, max: 10000, padrao: 50 },
      { chave: 'correnteMax', unidade: 'A', min: 0.1, max: 100, padrao: 2 },
    ],
  });

  // norma americana (ladder)
  const lad = (id, tipo, props) => B.predefinir({ id, tipo, edicoes: ['H', 'P'], familia: 'ladder', props: Object.assign({ desenho: 'ladder' }, props) });
  lad('ladFonte24', 'fonte24', {});
  lad('ladFonte0', 'fonte0', {});
  lad('ladContatoNA', 'contato', { funcao: 'NA', acionamento: 'botao' });
  lad('ladContatoNF', 'contato', { funcao: 'NF', acionamento: 'botao' });
  lad('ladBotoeira', 'contato', { funcao: 'duplo', acionamento: 'botao' });
  lad('ladReleNA', 'contato', { funcao: 'NA', acionamento: 'rele' });
  lad('ladReleNF', 'contato', { funcao: 'NF', acionamento: 'rele' });
  lad('ladFimCursoNA', 'contato', { funcao: 'NA', acionamento: 'fimCurso' });
  lad('ladFimCursoNF', 'contato', { funcao: 'NF', acionamento: 'fimCurso' });
  lad('ladPressostatoNA', 'contato', { funcao: 'NA', acionamento: 'pressostato' });
  lad('ladPressostatoNF', 'contato', { funcao: 'NF', acionamento: 'pressostato' });
  lad('ladRele', 'bobina', { funcao: 'rele' });
  lad('ladReleLiga', 'bobina', { funcao: 'retardoLiga' });
  lad('ladReleDesliga', 'bobina', { funcao: 'retardoDesliga' });
  lad('ladSolenoide', 'bobina', { funcao: 'solenoide' });
  pc('botoeiraDupla', 'duplo', 'botao');

  /* ---------- pressostato (parte fluida): a pressão em P aciona os contatos com a mesma marca ---------- */
  B.registrar({
    id: 'pressostato', familia: 'medicao', prefixo: 'B',
    // conversor pressão → sinal elétrico: caixa com a mola ajustável e a pilotagem vinda da conexão P
    caixa: () => [-5, -12.5, 14, 12.5],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 's', rotulo: '' }],
    desenhar: () => S.linha(0, 0, 0, -2.5, 'tr') + S.triangulo(0, -4, -90, 1.5, 1.6, FW.edicao !== 'P') + S.linha(0, -2.5, 0, -2.6) +
      S.ret(-4, -11.5, 8, 7.5) + S.linha(4, -7.75, 5, -7.75) + S.mola(5, -7.75, 1, 4) + S.linha(6, -11, 8.5, -4.5) +
      S.linha(-2.5, -6, -2.5, -9) + S.linha(-2.5, -9, -0.5, -10.2) + S.linha(-0.5, -8.2, 1.5, -8.2),
    props: [{ chave: 'pressao', unidade: 'bar', min: 0, max: 400, padrao: (e) => (e === 'P' ? 3 : 30) }],
  });
})();
