/* Componentes complementares: completam a biblioteca.
 *
 * Símbolos que o resumo da norma (manuais/Simbologia-ABNT-resumo.pdf) não traz são desenhados pela ISO 1219-1:2012
 * e ficam marcados "revisar" no inventário. Coordenadas em mm; conexões sempre na grade de 2,5 mm.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const fig = B.opcoesFig;

  /* ================= bloqueio ================= */

  B.registrar({
    id: 'retBloqueavel', familia: 'bloqueio', prefixo: '1V',
    // retenção bloqueável: a pilotagem em X empurra a esfera contra a sede e fecha também o sentido A → B
    caixa: () => [-7.5, 0, 12.5, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 20, dir: 's', rotuloP: '1' }, { id: 'X', x: -7.5, y: 5, dir: 'o', tipo: 'piloto', rotuloP: '12' }],
    desenhar: (c) => S.linha(0, 20, 0, 10 + S.RET_BASE) + S.retencao(0, 10) + S.linha(0, 10 - S.RET_TOPO, 0, 0) + S.ret(-4, 3.5, 8, 13, 'tp') +
      S.linha(-7.5, 5, -1.1, 5, 'tr') + S.linha(-1.1, 5, -1.1, 7.7, 'tr') +
      (P(c, 'mola') === 'com' ? S.poli([[0.75, 8.36], [1.9, 7.8], [1.4, 7.1], [2.5, 6.6], [2.1, 5.9], [3.0, 5.4]]) : ''),
    props: [
      { chave: 'mola', opcoes: ['sem', 'com'], padrao: 'sem' },
      { chave: 'pressaoAbertura', unidade: 'bar', min: 0.01, max: 400, padrao: 1, quando: (c) => P(c, 'mola') === 'com' },
      { chave: 'relacaoAreas', unidade: '', min: 1, max: 10, padrao: 5 },
    ],
    config: [fig('retBloqueavel', 'mola', ['sem', 'com'])],
  });

  B.registrar({
    id: 'escapeRapido', familia: 'bloqueio', edicoes: ['P'], prefixo: '1V',
    // escape rápido: corpo com a esfera; entrada 1 à esquerda, saída 2 em cima, escape 3 embaixo com o triângulo
    caixa: () => [-7.5, 0, 15, 12.5],
    portas: () => [{ id: 'P', x: -7.5, y: 5, dir: 'o', rotulo: '1' }, { id: 'A', x: 0, y: 0, dir: 'n', rotulo: '2' }],
    desenhar: () => S.ret(-5, 2.5, 10, 5) + S.linha(-7.5, 5, -5, 5) + S.linha(0, 0, 0, 2.5) + S.circ(-1.6, 5, 1.2) +
      S.poli([[-3.8, 3.2], [-2.8, 5], [-3.8, 6.8]]) + S.linha(1.5, 7.5, 1.5, 9) + S.poli([[0.4, 9], [2.6, 9], [1.5, 11.2]], true, 'b'),
    props: [{ chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 550 }],
  });

  /* ================= vazão: bocal e orifício ================= */

  B.registrar({
    id: 'orificio', familia: 'bloqueio', prefixo: '1V',
    // bocal = estrangulamento fixo (dois arcos); orifício (diafragma) = constrição em ângulo; ajustável = com a seta
    caixa: () => [-5, 0, 10, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 20, dir: 's', rotuloP: '1' }],
    desenhar(c) {
      const f = P(c, 'forma');
      if (f === 'bocal') return S.linha(0, 0, 0, 20) + S.estrangulamento(0, 10);
      const constr = S.poli([[-1.8, 8.55], [0, 10], [-1.8, 11.45]]) + S.poli([[1.8, 8.55], [0, 10], [1.8, 11.45]]);
      return S.linha(0, 0, 0, 20) + constr + (f === 'orificioAjustavel' ? S.seta(2.25, 13.45, -2.25, 6.55) : '') /* seta mais em pé (~57°), para não coincidir com um traço do X */;
    },
    props: [
      { chave: 'forma', opcoes: ['bocal', 'orificio', 'orificioAjustavel'], padrao: 'orificio' },
      { chave: 'abertura', unidade: '%', min: 0, max: 100, padrao: 100, quando: (c) => P(c, 'forma') === 'orificioAjustavel' },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 100, quando: () => FW.edicao === 'P' },
    ],
    config: [fig('orificio', 'forma', ['bocal', 'orificio', 'orificioAjustavel'])],
  });

  /* ================= pressão ================= */

  B.registrar({
    id: 'contrabalanco', familia: 'pressao', edicoes: ['H'], prefixo: '1V',
    // válvula de contrabalanço: limitadora de A para B com a retenção em paralelo (passagem livre de B para A)
    caixa: () => [-10, 0, 22.5, 17.5],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n' }, { id: 'A', x: 0, y: 17.5, dir: 's' }],
    desenhar: () => {
      const xr = -6.5, cy = 8.75; // retenção invertida: sede em cima, esfera embaixo — passa de B (cima) para A (baixo)
      return S.moldura(-10, 1.2, 22.5, 15) +
        S.linha(0, 0, 0, 4) + S.linha(0, 13, 0, 17.5) + S.linha(xr, 2.5, 0, 2.5) + S.linha(xr, 15, 0, 15) +
        S.ret(-3.2, 4, 6.4, 9) + S.seta(-0.6, 11.6, -0.6, 5.4) + S.linha(3.2, 8.5, 4, 8.5) + S.mola(4, 8.5, 1, 3) + S.linha(5, 5.6, 7.2, 11.4) +
        S.linha(0, 14, 1.8, 14, 'tr') + S.linha(1.8, 14, 1.8, 13, 'tr') +
        S.linha(xr, 2.5, xr, cy - 1.6) + S.poli([[xr - 2.2, cy + 1.6], [xr, cy - 1.6], [xr + 2.2, cy + 1.6]]) + S.circ(xr, cy + 1.3, 1.25) +
        S.linha(xr, cy + 2.55, xr, 15);
    },
    props: [{ chave: 'pressao', unidade: 'bar', min: 0, max: 400, padrao: 50 }],
  });

  /** Mola de válvula de pressão (à direita do quadrado, em y) com a seta de ajuste opcional. */
  const molaAjuste = (x, y, ajustavel) => S.linha(x, y, x + 1, y) + S.mola(x + 1, y, 1, 4) + (ajustavel ? S.linha(x + 2, y - 3.5, x + 4.5, y + 3) : '');

  B.registrar({
    id: 'redutora3', familia: 'pressao', prefixo: '0V',
    // redutora de 3 vias: P → A aberta enquanto A está abaixo do ajuste; acima, A alivia para T
    caixa: (c) => (P(c, 'forma') === 'manometro' ? [-10, -9, 22.5, 24] : [-10, 0, 22.5, 15]),
    portas: () => [{ id: 'P', x: -2.5, y: 15, dir: 's', rotuloP: '1' }, { id: 'A', x: -2.5, y: 0, dir: 'n', rotuloP: '2' }, { id: 'T', x: 2.5, y: 15, dir: 's', rotuloP: '3' }],
    desenhar(c) {
      const f = P(c, 'forma');
      let d = S.linha(-2.5, 15, -2.5, 12.5) + S.linha(2.5, 15, 2.5, 12.5) + S.linha(-2.5, 0, -2.5, 2.5) + S.ret(-5, 2.5, 10, 10) +
        S.seta(-2.5, 12.5, -2.5, 2.5) + S.bloqueio(2.5, 12.5, -1) +
        S.linha(-2.5, 1.3, -8.5, 1.3, 'tr') + S.linha(-8.5, 1.3, -8.5, 7.5, 'tr') + S.linha(-8.5, 7.5, -5, 7.5, 'tr') +
        S.triangulo(-5, 7.5, 0, 1.4, 1.4, FW.edicao !== 'P') + molaAjuste(5, 7.5, f !== 'fixa');
      if (f === 'manometro') d += S.linha(-2.5, 1.3, 2.5, 1.3) + S.linha(2.5, 1.3, 2.5, -1.5) + S.circ(2.5, -5, 3.5) + S.seta(0.3, -2.8, 4.7, -7.2);
      if (FW.edicao === 'P') d += S.escape(2.5, 15, 0, 1);
      return d;
    },
    props: [
      { chave: 'forma', opcoes: ['ajustavel', 'fixa', 'manometro'], padrao: 'ajustavel' },
      { chave: 'pressao', unidade: 'bar', min: 0.1, max: 400, padrao: (e) => (e === 'P' ? 4 : 10) },
    ],
    config: [fig('redutora3', 'forma', ['ajustavel', 'fixa', 'manometro'])],
  });

  B.registrar({
    id: 'compensadora', familia: 'pressao', prefixo: '0V',
    // compensadora (balança de pressão): resistência comandada pela diferença X − Y;
    // "fecha" = normalmente aberta, fecha quando X − Y passa do ajuste; "abre" = o contrário
    caixa: () => [-7.5, 0, 20, 15],
    portas: () => [
      { id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 15, dir: 's', rotuloP: '1' },
      { id: 'X', x: -7.5, y: 7.5, dir: 'o', tipo: 'piloto', rotuloP: '12' }, { id: 'Y', x: 10, y: 12.5, dir: 'l', tipo: 'piloto', rotuloP: '10' },
    ],
    desenhar(c) {
      const abre = P(c, 'forma') === 'abre';
      return S.linha(0, 15, 0, 12.5) + S.linha(0, 0, 0, 2.5) + S.ret(-5, 2.5, 10, 10) +
        (abre ? S.seta(2, 11, 2, 4) + S.bloqueio(0, 12.5, -1) + S.bloqueio(0, 2.5, 1) : S.seta(0, 12.5, 0, 2.5)) +
        S.linha(-7.5, 7.5, -5, 7.5, 'tr') + S.triangulo(-5, 7.5, 0, 1.4, 1.4, FW.edicao !== 'P') +
        molaAjuste(5, 6, P(c, 'ajuste') === 'ajustavel') + S.linha(10, 12.5, 6.4, 12.5, 'tr') + S.linha(6.4, 12.5, 6.4, 10.4, 'tr') +
        S.triangulo(5, 10.4, 180, 1.4, 1.4, FW.edicao !== 'P');
    },
    props: [
      { chave: 'forma', opcoes: ['fecha', 'abre'], padrao: 'fecha' },
      { chave: 'ajuste', opcoes: ['fixa', 'ajustavel'], padrao: 'fixa' },
      { chave: 'pressao', unidade: 'bar', min: 0.01, max: 400, padrao: 10 },
    ],
    config: [fig('compensadora', 'forma', ['fecha', 'abre']), fig('compensadora', 'ajuste', ['fixa', 'ajustavel'])],
  });

  B.registrar({
    id: 'cartucho', familia: 'pressao', edicoes: ['H'], prefixo: '1V',
    // válvula de cartucho 2/2 (elemento lógico): assento com o cone, mola e a área de comando X em cima
    caixa: () => [-7.5, -2.5, 15, 17.5],
    portas: () => [{ id: 'A', x: 0, y: 15, dir: 's' }, { id: 'B', x: 7.5, y: 10, dir: 'l' }, { id: 'X', x: 0, y: -2.5, dir: 'n', tipo: 'piloto' }],
    desenhar(c) {
      const fecha = P(c, 'forma') === 'fecha';
      return S.ret(-5, 0, 10, 12.5) + S.linha(0, 15, 0, 12.5) + S.linha(5, 10, 7.5, 10) + S.linha(0, -2.5, 0, 0, 'tr') +
        S.poli([[-3, 12.5], [-3, 9.5], [0, 7], [3, 9.5], [3, 12.5]]) + S.linha(-3, 5, 3, 5) +
        S.poli([[0, 0], [-1.2, 0.8], [1.2, 1.8], [-1.2, 2.8], [1.2, 3.8], [0, 5]]) + // mola vertical sobre o cone
        (fecha ? S.linha(-3, 5, -3, 9.5) + S.linha(3, 5, 3, 9.5) : S.linha(-1.5, 5, -1.5, 7.6) + S.linha(1.5, 5, 1.5, 7.6));
    },
    props: [
      { chave: 'forma', opcoes: ['abre', 'fecha'], padrao: 'abre' },
      { chave: 'relacaoAreas', unidade: '', min: 1, max: 20, padrao: 6 },
      { chave: 'pressao', unidade: 'bar', min: 0, max: 400, padrao: 1 },
    ],
    config: [fig('cartucho', 'forma', ['abre', 'fecha'])],
  });

  B.registrar({
    id: 'reguladora3', familia: 'bloqueio', edicoes: ['H'], prefixo: '1V',
    // reguladora de vazão de 3 vias: vazão ajustada de A para B, a sobra vai para T pela compensadora
    caixa: () => [-7.5, 0, 17.5, 17.5],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n' }, { id: 'A', x: 0, y: 17.5, dir: 's' }, { id: 'T', x: 7.5, y: 17.5, dir: 's' }],
    desenhar: () => S.moldura(-7.5, 1.2, 17.5, 15) + S.linha(0, 0, 0, 17.5) + S.estrangulamento(0, 6) + S.ajustavel(-0.5, 6, 3) +
      S.linha(0, 13, 7.5, 13) + S.linha(7.5, 13, 7.5, 17.5) + S.ret(5.2, 8.8, 4.6, 3.4) + S.seta(6, 11.6, 9, 9.4),
    props: [{ chave: 'vazao', unidade: 'l/min', min: 0.01, max: 500, padrao: 1 }],
  });

  B.registrar({
    id: 'divisor', familia: 'bloqueio', edicoes: ['H'], prefixo: '1V',
    // divisor de vazão: a vazão que entra em P sai meio a meio por A e B (orifícios de medição + compensadora)
    caixa: () => [-7.5, 0, 15, 15],
    portas: () => [{ id: 'A', x: -5, y: 0, dir: 'n' }, { id: 'B', x: 5, y: 0, dir: 'n' }, { id: 'P', x: 0, y: 15, dir: 's' }],
    desenhar: () => S.ret(-7.5, 2.5, 15, 10) + S.linha(0, 15, 0, 9) + S.linha(-5, 9, 5, 9) + S.linha(-5, 9, -5, 0) + S.linha(5, 9, 5, 0) +
      S.estrangulamento(-5, 5.5) + S.estrangulamento(5, 5.5) + S.seta(-2.6, 4, 2.6, 4),
  });

  B.registrar({
    id: 'acumuladorBloco', familia: 'pressao', edicoes: ['H'], prefixo: '0Z',
    // acumulador de membrana com bloco de fechamento: acumulador, registro, limitadora de segurança e manômetro
    caixa: () => [-12.5, -15, 27.5, 30],
    portas: () => [{ id: 'P', x: 0, y: 15, dir: 's' }, { id: 'T', x: 10, y: 15, dir: 's' }],
    desenhar: () => S.moldura(-12.5, -14, 27.5, 27.5) +
      S.linha(0, 15, 0, 10) + S.poli([[-1.6, 10], [1.6, 10], [0, 8]], true) + S.poli([[-1.6, 6], [1.6, 6], [0, 8]], true) +
      S.linha(0, 6, 0, 2) + S.cam('M-3,-1 A3,3 0 0 0 3,-1 V-5 A3,3 0 0 0 -3,-5 Z') + S.linha(0, 2, 0, 1.9) +
      S.linha(0, 2, 6, 2) + S.ret(6, -1, 8, 6) + S.seta(8.6, 4, 8.6, 0) + S.linha(10, 5, 10, 15) +
      S.linha(0, 2, -7, 2) + S.linha(-7, 2, -7, -1) + S.circ(-7, -4.5, 3) + S.seta(-8.8, -2.7, -5.2, -6.3),
    props: [
      { chave: 'pressao', unidade: 'bar', min: 0, max: 350, padrao: 60 },
      { chave: 'preCarga', unidade: 'bar', min: 1, max: 350, padrao: 10 },
      { chave: 'volume', unidade: 'l', min: 0.01, max: 100, padrao: 0.32 },
    ],
  });

  /* ================= pneumática: blocos de comando (válvula da norma dentro de uma moldura) ================= */

  /** Válvula 3/2 desenhada pela própria válvula configurável, deslocada (dx, dy); devolve o SVG e as conexões. */
  const valvula32 = (normal, esq, dx, dy) => {
    const g = S.valvula({ vias: 3, posicoes: 2, normal, centro: 'fechado', esq: { tipo: esq, mola: false }, dir: { tipo: 'nenhum', mola: true } }, false, 0);
    const pt = {};
    for (const p of g.portas) pt[p.id] = [p.x + dx, p.y + dy];
    return { svg: `<g transform="translate(${dx} ${dy})">${g.svg}</g>`, pt };
  };
  /** Estrangulamento ajustável deitado (linha horizontal), centrado em (x, y). */
  const estrangDeitado = (x, y) => `<g transform="translate(${x} ${y}) rotate(90)">${S.estrangulamento(0, 0)}${S.ajustavel(0, 0, 3)}</g>`;
  /** Reservatório pequeno pendurado embaixo de (x, y). */
  const reservatorio = (x, y) => S.linha(x, y, x, y + 2) + S.cam(`M${x - 2},${y + 4} A2,2 0 0 1 ${x + 2},${y + 4} V${y + 7} A2,2 0 0 1 ${x - 2},${y + 7} Z`);

  /** Bloco com uma válvula 3/2 pilotada: conexões 1 (embaixo), 2 (em cima), 3 (escape) e o comando à esquerda. */
  const bloco32 = (id, opcoes) => B.registrar({
    id, familia: opcoes.familia || 'pressao', edicoes: ['P'], prefixo: '1V',
    caixa: () => [-27.5, -5, 55, 25],
    portas: (c) => {
      const v = valvula32(opcoes.normal(c), 'piloto', 10, 0);
      const r = [
        { id: 'P', x: v.pt.P[0], y: 17.5, dir: 's', rotulo: '1' },
        { id: 'A', x: v.pt.A[0], y: -5, dir: 'n', rotulo: '2' },
      ];
      // comando interno (temporizador alimentado pela própria conexão 1): sem a conexão 12
      if (P(c, 'comando') !== 'interno') r.push({ id: 'X', x: -27.5, y: 5, dir: 'o', tipo: 'piloto', rotulo: opcoes.rotuloX || '12' });
      return r;
    },
    desenhar(c) {
      const v = valvula32(opcoes.normal(c), 'piloto', 10, 0);
      const [xp, yp] = v.pt.X; // conexão de pilotagem da válvula
      const interno = P(c, 'comando') === 'interno';
      // comando interno: o piloto sai da conexão 1, por baixo da válvula, até a entrada do comando
      const entrada = interno ? S.poli([[v.pt.P[0], 16], [-23, 16], [-23, 5]]) + S.circ(v.pt.P[0], 16, 0.6, 'f') : S.linha(-27.5, 5, -25, 5);
      return S.moldura(-25, -2.5, 51, 21) + v.svg +
        S.linha(v.pt.P[0], v.pt.P[1], v.pt.P[0], 17.5) + S.linha(v.pt.A[0], v.pt.A[1], v.pt.A[0], -5) + S.escape(v.pt.T[0], v.pt.T[1], 0, 1) +
        entrada + S.linha(interno ? -23 : -25, 5, xp, yp) + opcoes.comando(c, xp);
    },
    props: opcoes.props,
    config: opcoes.config,
  });

  // temporizador / válvula temporizadora (P59, P60, P75, P76): estranguladora com retenção + reservatório no piloto
  bloco32('temporizador', {
    normal: (c) => P(c, 'forma'),
    comando: () => estrangDeitado(-19, 5) + reservatorio(-11, 5),
    props: [
      { chave: 'forma', opcoes: ['NF', 'NA'], padrao: 'NF' },
      { chave: 'atraso', unidade: 's', min: 0, max: 100, padrao: 3 },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 50 },
      { chave: 'comando', opcoes: ['externo', 'interno'], padrao: 'externo' },
    ],
    config: [fig('temporizador', 'forma', ['NF', 'NA']), fig('temporizador', 'comando', ['externo', 'interno'])],
  });

  // válvula de sequência pneumática (P73): o piloto passa por uma válvula de pressão ajustável
  bloco32('sequenciaP', {
    normal: () => 'NF',
    // válvula de pressão no caminho do piloto: quadrado com a seta deslocada, mola ajustável (a linha passa por fora dela)
    comando: () => S.ret(-22, 1.5, 6, 7) + S.seta(-20, 7.5, -20, 2.5) + S.linha(-16, 3, -15.4, 3) + S.mola(-15.4, 3, 1, 4.2) + S.linha(-14.8, 6, -11.6, 0),
    props: [
      { chave: 'pressao', unidade: 'bar', min: 0.01, max: 10, padrao: 1 },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 100 },
    ],
  });

  // vacuostato (P74): o vácuo em 1v comanda a válvula 3/2
  bloco32('vacuostato', {
    normal: () => 'NF',
    rotuloX: '1v',
    comando: () => S.ret(-22, 1.5, 6, 7) + S.triangulo(-20, 5, 180, 1.6, 2, false) + S.linha(-16, 3, -15.4, 3) + S.mola(-15.4, 3, 1, 4.2),
    props: [
      { chave: 'pressao', unidade: 'bar', min: -1, max: 0, padrao: -0.25 },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 100 },
    ],
  });

  B.registrar({
    id: 'amplificador', familia: 'pressao', edicoes: ['P'], prefixo: '1V',
    // amplificador de baixa pressão de 2 estágios, duplo: duas válvulas 3/2 NF pilotadas lado a lado, alimentação comum
    caixa: () => [-20, -5, 75, 25],
    portas: () => [
      { id: 'X', x: -20, y: 5, dir: 'o', tipo: 'piloto', rotulo: '12' }, { id: 'A', x: 2.5, y: -5, dir: 'n', rotulo: '2' },
      { id: 'Y', x: 22.5, y: -5, dir: 'n', tipo: 'piloto', rotulo: '12' }, { id: 'B', x: 42.5, y: -5, dir: 'n', rotulo: '2' },
      { id: 'P', x: 22.5, y: 20, dir: 's', rotulo: '1' },
    ],
    desenhar() {
      const a = valvula32('NF', 'piloto', 0, 0), b = valvula32('NF', 'piloto', 40, 0);
      return S.moldura(-18, -2.5, 71, 20.5) + a.svg + b.svg +
        S.linha(-20, 5, a.pt.X[0], 5) + S.linha(22.5, -5, 22.5, 5) + S.linha(22.5, 5, b.pt.X[0], 5) +
        S.linha(2.5, -5, 2.5, -2.5) + S.linha(42.5, -5, 42.5, -2.5) +
        S.linha(a.pt.P[0], a.pt.P[1], a.pt.P[0], 17.5) + S.linha(b.pt.P[0], b.pt.P[1], b.pt.P[0], 17.5) + S.linha(a.pt.P[0], 17.5, b.pt.P[0], 17.5) +
        S.linha(22.5, 17.5, 22.5, 20) + S.escape(a.pt.T[0], a.pt.T[1], 0, 1) + S.escape(b.pt.T[0], b.pt.T[1], 0, 1);
    },
    props: [{ chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 60 }],
  });

  B.registrar({
    id: 'contador', familia: 'pressao', edicoes: ['P'], prefixo: '1Z',
    // contador pneumático pré-selecionável: conta os sinais em 12 até zerar; 10 volta ao valor ajustado
    caixa: () => [-12.5, -5, 25, 22.5],
    portas: () => [
      { id: 'X', x: -12.5, y: 5, dir: 'o', tipo: 'piloto', rotulo: '12' }, { id: 'Y', x: 12.5, y: 5, dir: 'l', tipo: 'piloto', rotulo: '10' },
      { id: 'P', x: 0, y: 17.5, dir: 's', rotulo: '1' }, { id: 'A', x: 0, y: -5, dir: 'n', rotulo: '2' },
    ],
    desenhar: (c, estado) => S.ret(-10, -2.5, 20, 17.5) + S.ret(-6, 0.5, 12, 4.5) +
      (estado && estado.resta !== undefined ? S.texto(0, 3.9, String(estado.resta), 3.2) : S.linha(-3, 0.5, -3, 5) + S.linha(0, 0.5, 0, 5) + S.linha(3, 0.5, 3, 5)) +
      S.linha(-12.5, 5, -10, 5) + S.linha(10, 5, 12.5, 5) + S.linha(0, 15, 0, 17.5) + S.linha(0, -5, 0, -2.5) +
      S.triangulo(-8.2, 9, 0, 1.6, 1.8, false) + S.linha(-10, 9, -9.8, 9),
    props: [
      { chave: 'valor', unidade: '', min: 1, max: 9999, padrao: 3 },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 60 },
    ],
  });

  B.registrar({
    id: 'sensorAr', familia: 'pressao', edicoes: ['P'], prefixo: '1S',
    // sensores pneumáticos: barreira de anel (jato), contrapressão (bocal tampado pelo came) e proximidade magnética
    caixa: () => [-7.5, -5, 15, 22.5],
    portas: () => [{ id: 'P', x: 0, y: 17.5, dir: 's', rotulo: '1' }, { id: 'A', x: 5, y: 17.5, dir: 's', rotulo: '2' }],
    desenhar(c, estado) {
      const f = P(c, 'forma');
      let d = S.ret(-5, 2.5, 12.5, 10) + S.linha(0, 12.5, 0, 17.5) + S.linha(5, 12.5, 5, 17.5);
      if (f === 'anel') d += S.linha(1.2, 2.5, 1.2, 0) + S.cam('M-1.5,-1 Q1.2,-3 3.9,-1') + S.cam('M-2.5,-2.6 Q1.2,-5.4 4.9,-2.6');
      else if (f === 'contrapressao') d += S.linha(-0.5, 2.5, -0.5, -1) + S.linha(2.9, 2.5, 2.9, -1) + S.cam('M-0.5,-1 A1.7,1.7 0 0 1 2.9,-1');
      else d += S.ret(-2.4, -2.5, 7.2, 3.5) + S.linha(1.2, -2.5, 1.2, 1) + S.linha(1.2, 1, 1.2, 2.5);
      d += S.linha(0, 9, 5, 6) + S.triangulo(5, 6, -31, 1.4, 1.3, false);
      if (estado && estado.peca) d += S.ret(-4.5, -5.6, 11.4, 1.6, 'f'); // peça na frente do sensor (simulação)
      return d;
    },
    props: [
      { chave: 'forma', opcoes: ['anel', 'contrapressao', 'proximidade'], padrao: 'anel' },
      { chave: 'marca', texto: true, padrao: '' },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 16, quando: (c) => P(c, 'forma') !== 'anel' },
    ],
    config: [fig('sensorAr', 'forma', ['anel', 'contrapressao', 'proximidade'])],
  });

  B.registrar({
    id: 'sequenciador', familia: 'pressao', edicoes: ['P'], prefixo: '1Z',
    // módulo sequenciador (TAA / TAB) e seqüenciador de 12 passos: bloco com as conexões de entrada, saída, alimentação e reset
    // TAA/TAB: as 10 conexões  — A em cima, X embaixo e os pares passantes Yn/Yn+1, P, Zn/Zn+1 e L
    caixa: (c) => (P(c, 'forma') === 'quick' ? [-15, -5, 30, 25] : [-47.5, -45, 95, 90]),
    portas: (c) => (P(c, 'forma') === 'quick' ? [
      { id: 'Y', x: -15, y: 2.5, dir: 'o', tipo: 'piloto', rotulo: 'Yn' }, { id: 'Z', x: 15, y: 2.5, dir: 'l', tipo: 'piloto', rotulo: 'Zn' },
      { id: 'X', x: -5, y: -5, dir: 'n', tipo: 'piloto', rotulo: 'X' }, { id: 'A', x: 5, y: -5, dir: 'n', rotulo: 'A' },
      { id: 'P', x: -5, y: 20, dir: 's', rotulo: 'P' }, { id: 'L', x: 5, y: 20, dir: 's', tipo: 'piloto', rotulo: 'L' },
    ] : [
      { id: 'A', x: 20, y: -45, dir: 'n', rotulo: 'A' },
      { id: 'Y', x: -47.5, y: 0, dir: 'o', tipo: 'piloto', rotulo: 'Yn' }, { id: 'Y2', x: 47.5, y: 0, dir: 'l', tipo: 'piloto', rotulo: 'Yn+1' },
      { id: 'P', x: -47.5, y: 20, dir: 'o', rotulo: 'P' }, { id: 'P2', x: 47.5, y: 20, dir: 'l', rotulo: 'P' },
      { id: 'Z', x: -47.5, y: 27.5, dir: 'o', tipo: 'piloto', rotulo: 'Zn' }, { id: 'Z2', x: 47.5, y: 27.5, dir: 'l', tipo: 'piloto', rotulo: 'Zn+1' },
      { id: 'L', x: -47.5, y: 35, dir: 'o', tipo: 'piloto', rotulo: 'L' }, { id: 'L2', x: 47.5, y: 35, dir: 'l', tipo: 'piloto', rotulo: 'L' },
      { id: 'X', x: -40, y: 45, dir: 's', tipo: 'piloto', rotulo: 'X' },
    ]),
    desenhar(c, estado) {
      const f = P(c, 'forma');
      if (f === 'quick') {
        return S.ret(-12.5, -2.5, 25, 20) + S.linha(-15, 2.5, -12.5, 2.5) + S.linha(12.5, 2.5, 15, 2.5) + S.linha(-5, -5, -5, -2.5) +
          S.linha(5, -5, 5, -2.5) + S.linha(-5, 17.5, -5, 20) + S.linha(5, 17.5, 5, 20) +
          S.ret(-9, 5.5, 8, 5) + S.linha(-5, 5.5, -5, 10.5) + S.ret(2, 5.5, 6, 5) + S.linha(-12.5, 13, 12.5, 13) + S.linha(-12.5, 15, 12.5, 15);
      }
      const pt = (x, y) => S.circ(x, y, 0.6, 'f');
      const pl = (pts) => S.poli(pts);
      // memória: 3/2 de duplo piloto (desloca conforme o estado na simulação)
      const ligada = estado && estado.ligado !== undefined ? estado.ligado : f === 'TAB';
      const mem = S.valvula({ vias: 3, posicoes: 2, normal: 'NF', centro: 'fechado', esq: { tipo: 'piloto', mola: false }, dir: { tipo: 'piloto', mola: false } }, false, ligada ? 10 : 0);
      let d = S.moldura(-45, -42.5, 90, 85) + `<g transform="translate(-10 -10)">${mem.svg}</g>` + S.texto(-42, -37, f, 3.2, 'start');
      // conexões passantes: P e L de um lado ao outro; tocos até as pontas
      for (const y of [0, 20, 27.5, 35]) d += S.linha(-47.5, y, -45, y) + S.linha(45, y, 47.5, y);
      d += S.linha(-45, 20, 45, 20) + S.linha(-45, 35, 45, 35) + S.linha(20, -45, 20, -42.5) + S.linha(-40, 42.5, -40, 45);
      // alimentação da memória (1) e escape (3)
      d += pl([[-7.5, 20], [-7.5, 2.5]]) + pt(-7.5, 20) + S.escape(-2.5, 2.5, 0, 1);
      // saída da memória (2) → A, Zn (para o passo anterior) e a válvula E
      d += pl([[-7.5, -12.5], [-7.5, -20], [20, -20], [20, -42.5]]) + pl([[-7.5, -20], [-36, -20], [-36, 27.5], [-45, 27.5]]) + pt(-7.5, -20);
      d += pl([[15, -20], [15, -2.5], [23, -2.5]]) + pt(15, -20);
      // válvula E (simultaneidade): memória e X → Yn+1
      d += S.ret(23, -5, 10, 5) + S.linha(24.4, -5, 24.4, 0) + S.linha(31.6, -5, 31.6, 0) + S.ret(26.4, -3.9, 3.2, 2.8) + S.linha(24.4, -2.5, 26.4, -2.5) + S.linha(29.6, -2.5, 31.6, -2.5);
      d += pl([[28, -5], [28, -7.5], [40, -7.5], [40, 0], [45, 0]]) + pl([[-40, 42.5], [-40, 40], [38, 40], [38, -2.5], [33, -2.5]]);
      // válvula OU (alternadora): TAA = reposição por Zn+1 ou L; TAB = liga por Yn ou L, Zn+1 desliga
      d += S.ret(7, 27.5, 10, 5) + S.poli([[8, 28.2], [9.2, 30], [8, 31.8]]) + S.poli([[16, 28.2], [14.8, 30], [16, 31.8]]) + S.circ(10.4, 30, 1.2);
      d += pl([[2, 35], [2, 30], [7, 30]]) + pt(2, 35);
      if (f === 'TAB') {
        d += pl([[45, 27.5], [30, 27.5], [30, -5], [7.5, -5], [7.5, -5]]) + pl([[12, 27.5], [12, 24], [-30, 24], [-30, -5], [-27.5, -5]]);
        d += pl([[-45, 0], [-33, 0], [-33, 10], [19.5, 10], [19.5, 30], [17, 30]]);
      } else {
        d += pl([[-45, 0], [-32, 0], [-32, -5], [-27.5, -5]]) + pl([[12, 27.5], [12, -5], [7.5, -5]]) + pl([[45, 27.5], [22, 27.5], [22, 30], [17, 30]]);
      }
      return d;
    },
    props: [{ chave: 'forma', opcoes: ['TAA', 'TAB', 'quick'], padrao: 'TAA' }],
    config: [fig('sequenciador', 'forma', ['TAA', 'TAB'])],
  });

  /* Seqüenciador: 12 passos num bloco só — saídas A1…A12 em cima, confirmações X1…X12
   * embaixo, P, MAN, AUTO e L à esquerda; o passo ativo aparece no visor (começa no 12). */
  const QS_X = (k) => -55 + 10 * (k - 1);
  B.registrar({
    id: 'quickstepper', familia: 'pressao', edicoes: ['P'], prefixo: '1Z',
    caixa: () => [-75, -25, 150, 50],
    portas: () => [
      ...Array.from({ length: 12 }, (_, i) => ({ id: 'A' + (i + 1), x: QS_X(i + 1), y: -25, dir: 'n', rotulo: 'A' + (i + 1) })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: 'X' + (i + 1), x: QS_X(i + 1), y: 25, dir: 's', tipo: 'piloto', rotulo: 'X' + (i + 1) })),
      { id: 'P', x: -75, y: -15, dir: 'o', rotulo: 'P' }, { id: 'MAN', x: -75, y: -5, dir: 'o', tipo: 'piloto', rotulo: 'MAN' },
      { id: 'AUTO', x: -75, y: 5, dir: 'o', tipo: 'piloto', rotulo: 'AUTO' }, { id: 'L', x: -75, y: 15, dir: 'o', tipo: 'piloto', rotulo: 'L' },
    ],
    desenhar(c, estado) {
      const passo = estado && estado.passo ? estado.passo : 12;
      let d = S.ret(-72.5, -22.5, 145, 45) + S.texto(-60, 0, 'Seqüenciador', 3, 'start');
      for (let k = 1; k <= 12; k++) {
        const x = QS_X(k);
        d += S.linha(x, -25, x, -22.5) + S.linha(x, 22.5, x, 25) + S.texto(x, -19.5, 'A' + k, 1.9) + S.texto(x, 19.5, 'X' + k, 1.9);
        // visor: um quadradinho por passo, cheio no passo ativo
        d += `<rect x="${x - 2.2}" y="-12.5" width="4.4" height="4.4"${k === passo ? ' class="f aceso"' : ' class="b"'}/>` + S.texto(x, -6, String(k), 1.7);
      }
      [['P', -15], ['MAN', -5], ['AUTO', 5], ['L', 15]].forEach(([t, y]) => { d += S.linha(-75, y, -72.5, y) + S.texto(-71.5, y, t, 1.9, 'start'); });
      if (estado && estado.auto) d += S.texto(60, 8, 'AUTO', 2.2, 'end');
      return d;
    },
    props: [{ chave: 'modoSaida', opcoes: ['1', '0'], padrao: '1' }],
  });

  /* ================= pneumática: vácuo e atuadores especiais ================= */

  B.registrar({
    id: 'ejetor', familia: 'atuadores', edicoes: ['P'], prefixo: '1Z',
    // gerador de vácuo (ejetor): o ar de 1 para 3 arrasta o ar da conexão de vácuo 1v
    caixa: () => [-10, -5, 22.5, 15],
    portas: () => [{ id: 'P', x: -10, y: 5, dir: 'o', rotulo: '1' }, { id: 'V', x: 0, y: -5, dir: 'n', rotulo: '1v' }],
    desenhar: () => S.ret(-7.5, 0, 15, 10) + S.linha(-10, 5, -7.5, 5) + S.linha(0, -5, 0, 0) +
      S.poli([[-7.5, 2.5], [-2, 4.2], [-2, 5.8], [-7.5, 7.5]]) + S.poli([[7.5, 2.5], [2, 4.2], [2, 5.8], [7.5, 7.5]]) +
      S.linha(7.5, 5, 9, 5) + S.poli([[9, 3.7], [9, 6.3], [11.4, 5]], true, 'b') + S.triangulo(0, 1.4, 90, 1.4, 1.6, false),
  });

  B.registrar({
    id: 'ventosa', familia: 'atuadores', edicoes: ['P'], prefixo: '1A',
    // ventosa: o copo de sucção na ponta da linha de vácuo
    caixa: () => [-5, 0, 10, 10],
    portas: () => [{ id: 'V', x: 0, y: 0, dir: 'n', rotulo: '' }],
    // peça: linha cheia embaixo da boca (tracejada sem peça); presa pelo vácuo: copo cheio
    desenhar: (c, estado) => {
      const peca = estado ? estado.peca : P(c, 'peca') !== false;
      return S.linha(0, 0, 0, 5) + S.cam('M-4,9 Q-4,5 0,5 Q4,5 4,9 Z', estado && estado.preso ? 'f' : undefined) +
        (peca ? S.ret(-5, 9.2, 10, 1.4) : S.linha(-5, 9.6, 5, 9.6, 'tr'));
    },
    props: [{ chave: 'peca', bool: true, padrao: true }],
  });

  B.registrar({
    id: 'cilindroJugo', familia: 'atuadores', edicoes: ['P'], prefixo: '1A',
    // cilindro duplo com travessa (twin): dois êmbolos lado a lado ligados por uma travessa; dupla com hastes passantes
    caixa: (c) => (P(c, 'forma') === 'travessaDupla' ? [-15, -12.5, 75, 25] : [0, -12.5, 60, 25]),
    portas: () => [{ id: 'A', x: 2.5, y: 12.5, dir: 's' }, { id: 'B', x: 37.5, y: 12.5, dir: 's' }],
    desenhar(c, estado) {
      const pos = Math.max(0, Math.min(1, (estado && estado.pos) || 0));
      const xp = 2 + pos * 35, dupla = P(c, 'forma') === 'travessaDupla';
      let d = '';
      for (const y0 of [-10, 0]) {
        d += S.ret(0, y0, 40, 10) + S.ret(xp, y0, 1.5, 10) + S.linha(xp + 1.5, y0 + 4, xp + 1.5 + 40 + 10, y0 + 4) + S.linha(xp + 1.5, y0 + 6, xp + 1.5 + 40 + 10, y0 + 6);
        if (dupla) d += S.linha(xp, y0 + 4, xp - 40 + 25, y0 + 4) + S.linha(xp, y0 + 6, xp - 40 + 25, y0 + 6);
      }
      d += S.ret(xp + 51.5, -8, 2.5, 16); // travessa
      if (dupla) d += S.ret(xp - 17.5, -8, 2.5, 16);
      return d + S.linha(2.5, 10, 2.5, 12.5) + S.linha(37.5, 10, 37.5, 12.5);
    },
    props: [
      { chave: 'forma', opcoes: ['travessa', 'travessaDupla'], padrao: 'travessa' },
      { chave: 'curso', unidade: 'mm', min: 1, max: 5000, padrao: 100 },
      { chave: 'diamPistao', unidade: 'mm', min: 1, max: 1000, padrao: 28.28 },
      { chave: 'diamHaste', unidade: 'mm', min: 0, max: 1000, padrao: 10.5 },
    ],
    config: [fig('cilindroJugo', 'forma', ['travessa', 'travessaDupla'])],
  });

  /* ================= alimentação: trocadores, lubrificador, secador ================= */

  B.registrar({
    id: 'trocador', familia: 'alimentacao', prefixo: '0Z',
    // losango com a linha do meio; resfriador: triângulos para fora (tira calor); aquecedor: triângulos para dentro
    caixa: () => [-5, -2, 10, 14],
    portas: () => [{ id: 'A', x: -5, y: 5, dir: 'o', rotuloP: '1' }, { id: 'B', x: 5, y: 5, dir: 'l', rotuloP: '2' }],
    desenhar(c) {
      const aquece = P(c, 'forma') === 'aquecedor';
      const cheio = FW.edicao !== 'P';
      // traço atravessando o losango; triângulos fora dele, nas pontas do traço
      const tri = aquece
        ? S.triangulo(0, 0.6, 90, 1.4, 1.6, cheio) + S.triangulo(0, 9.4, -90, 1.4, 1.6, cheio)
        : S.triangulo(0, -1.6, -90, 1.4, 1.6, cheio) + S.triangulo(0, 11.6, 90, 1.4, 1.6, cheio);
      return S.linha(-5, 5, -3.5, 5) + S.linha(3.5, 5, 5, 5) + S.poli([[-3.5, 5], [0, 1.5], [3.5, 5], [0, 8.5]], true) +
        S.linha(0, aquece ? -0.8 : -0.4, 0, aquece ? 10.8 : 10.4) + tri;
    },
    props: [{ chave: 'forma', opcoes: ['resfriador', 'aquecedor'], padrao: 'resfriador' }],
    config: [fig('trocador', 'forma', ['resfriador', 'aquecedor'])],
  });

  B.registrar({
    id: 'lubrificador', familia: 'alimentacao', edicoes: ['P'], prefixo: '0Z',
    // como na unidade condicionadora detalhada da norma: losango com o traço no vértice de cima
    caixa: () => [-5, 0, 10, 10],
    portas: () => [{ id: 'A', x: -5, y: 5, dir: 'o', rotulo: '1' }, { id: 'B', x: 5, y: 5, dir: 'l', rotulo: '2' }],
    desenhar: () => S.linha(-5, 5, -3.5, 5) + S.linha(3.5, 5, 5, 5) + S.poli([[-3.5, 5], [0, 1.5], [3.5, 5], [0, 8.5]], true) + S.linha(0, 1.5, 0, 3),
    props: [{ chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 1000 }],
  });

  B.registrar({
    id: 'secador', familia: 'alimentacao', edicoes: ['P'], prefixo: '0Z',
    // secador por adsorção: losango com o leito (dois traços inclinados) — revisar com a ISO 1219-1
    caixa: () => [-5, 0, 10, 10],
    portas: () => [{ id: 'A', x: -5, y: 5, dir: 'o', rotulo: '1' }, { id: 'B', x: 5, y: 5, dir: 'l', rotulo: '2' }],
    desenhar: () => S.linha(-5, 5, -3.5, 5) + S.linha(3.5, 5, 5, 5) + S.poli([[-3.5, 5], [0, 1.5], [3.5, 5], [0, 8.5]], true) +
      S.linha(-1.8, 6.2, 0.6, 3.2) + S.linha(-0.6, 6.8, 1.8, 3.8),
    props: [{ chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 1000 }],
  });

  /* ================= medição ================= */

  B.registrar({
    id: 'manometroDif', familia: 'medicao',
    // manômetro diferencial: o círculo do manômetro com as duas conexões, uma de cada lado
    caixa: () => [-5, -10, 10, 10],
    portas: () => [{ id: 'A', x: -2.5, y: 0, dir: 's', rotulo: '1' }, { id: 'B', x: 2.5, y: 0, dir: 's', rotulo: '2' }],
    desenhar(c, estado) {
      let a = (-135 * Math.PI) / 180;
      if (estado && estado.p !== undefined) a = ((-225 + Math.max(0, Math.min(1, 0.5 + estado.p / (2 * (estado.escala || 1)))) * 270) * Math.PI) / 180;
      return S.linha(-2.5, 0, -2.5, -3.3) + S.linha(2.5, 0, 2.5, -3.3) + S.circ(0, -6, 3.5) +
        (estado && estado.p !== undefined
          ? S.seta(-Math.cos(a) * 1.2, -6 - Math.sin(a) * 1.2, Math.cos(a) * 2.8, -6 + Math.sin(a) * 2.8)
          : S.seta(-2.2, -3.8, 2.2, -8.2));
    },
  });

  B.registrar({
    id: 'indicadorPressao', familia: 'medicao',
    // indicador de pressão: o círculo de sinal ótico (X dentro), preenchido quando passa da pressão de comutação
    caixa: () => [-3.5, -9.5, 7, 9.5],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 's', rotulo: '' }],
    desenhar(c, estado) {
      const aceso = estado && estado.aceso;
      return S.linha(0, 0, 0, -2.5) + S.circ(0, -6, 3.5, aceso ? 'aceso' : undefined) +
        S.linha(-2.5, -8.5, 2.5, -3.5) + S.linha(-2.5, -3.5, 2.5, -8.5);
    },
    props: [{ chave: 'pressaoComutacao', unidade: 'bar', min: 0.001, max: 400, padrao: (e) => (e === 'P' ? 3 : 30) }],
  });
})();
