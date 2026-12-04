/* Analógico e controle (TP511 / TP701 / TP111): sinais de −10 a +10 V, controladores e componentes proporcionais.
 *
 * Elétricos (família analogico, IEC 60617): gerador de funções, cartão de valores de referência, transdutor de posição,
 * sensor analógico (parte elétrica), comparador, controlador PID, controlador de estado, solenoide proporcional,
 * amplificador proporcional de 1 e 2 canais. As saídas são fontes de tensão; as entradas não puxam corrente.
 * Fluidos: válvula proporcional 4/3 (e 5/3 pneumática), estranguladora proporcional, limitadora e redutora proporcionais,
 * bomba proporcional, sensores analógicos de pressão e vazão.
 * O comando proporcional vai pela MARCA: o solenoide proporcional ou o amplificador com a marca Y1
 * comanda a válvula com a marca Y1; o sensor de pressão B1 (parte fluida) alimenta o sensor analógico B1 (parte elétrica);
 * o transdutor de posição lê o cilindro com a marca dele.
 * Modelos: pacotes ET.Source/Sensor/Controller/Relay e Hyd.Proportional .
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const fig = B.opcoesFig;
  const el = (id, x, y, rotulo, dir) => ({ id, x, y, dir, tipo: 'eletrica', rotulo });
  const num = (chave, unidade, min, max, padrao, quando) => ({ chave, unidade, min, max, padrao, quando });

  /* ---------- elétricos ---------- */
  const alim = (w, h) => [el('V24', w / 2, 0, '+', 'n'), el('ZERO', w / 2, h, '−', 's')];
  const caixaEl = (w, h, txt, extra) => S.ret(2.5, 2.5, w - 5, h - 5) + S.linha(w / 2, 0, w / 2, 2.5) + S.linha(w / 2, h - 2.5, w / 2, h) +
    S.texto(w / 2, h / 2, txt, 2.2) + (extra || '');
  const valor = (v, x, y) => (v === undefined ? '' : S.texto(x, y, (Math.round(v * 100) / 100).toLocaleString('pt-BR') + ' V', 1.8, 'start'));

  B.registrar({
    id: 'geradorFuncoes', familia: 'analogico', prefixo: 'G',
    // fonte de sinal: quadrada, senoidal, triangular ou constante (−10…+10 V)
    caixa: () => [0, 0, 15, 10],
    portas: () => [el('S', 15, 5, '', 'l')],
    desenhar: (c, e) => S.circ(6, 5, 4) + S.cam('M3.2,5 q1.4,-2.6 2.8,0 t2.8,0') + S.linha(10, 5, 15, 5) + valor(e && e.v, 11, 2.5),
    props: [
      { chave: 'funcao', opcoes: ['quadrada', 'senoidal', 'triangular', 'constante'], padrao: 'senoidal' },
      num('frequencia', 'Hz', 0, 100, 1), num('amplitude', 'V', 0, 10, 5), num('offset', 'V', -10, 10, 0),
    ],
    config: [fig('geradorFuncoes', 'funcao', ['quadrada', 'senoidal', 'triangular', 'constante'])],
  });

  B.registrar({
    id: 'cartaoValores', familia: 'analogico', prefixo: 'A',
    // até 8 valores W1…W8 com rampas R1…R4; troca por tempo, direto ao chegar ou pelas entradas I1–I3 (binário)
    caixa: () => [0, 0, 20, 20],
    portas: () => alim(20, 20).concat([el('I1', 0, 5, 'I1', 'o'), el('I2', 0, 10, 'I2', 'o'), el('I3', 0, 15, 'I3', 'o'), el('W', 20, 10, 'W', 'l')]),
    desenhar: (c, e) => caixaEl(20, 20, 'W', S.linha(0, 5, 2.5, 5) + S.linha(0, 10, 2.5, 10) + S.linha(0, 15, 2.5, 15) + S.linha(17.5, 10, 20, 10) +
      S.poli([[5, 15], [8, 15], [11, 7], [15, 7]]) + valor(e && e.v, 21, 7.5)),
    props: [
      { chave: 'modo', opcoes: ['tempo', 'direto', 'externo'], padrao: 'tempo' },
      num('quantidade', '', 1, 8, 4), num('tempo', 's', 0.01, 1000, 3),
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => num('w' + i, 'V', -10, 10, 0)),
      ...[1, 2, 3, 4].map((i) => num('r' + i, 's/V', 0, 10, [0.05, 0.3, 0.1, 0.3][i - 1])),
    ],
    config: [fig('cartaoValores', 'modo', ['tempo', 'direto', 'externo'])],
  });

  B.registrar({
    id: 'transdutorPosicao', familia: 'analogico', prefixo: 'B',
    // potenciômetro linear na haste: tensão proporcional à posição do cilindro com a marca (precisa de 13 V)
    caixa: () => [0, 0, 20, 15],
    portas: () => alim(20, 15).concat([el('S', 20, 7.5, '', 'l')]),
    desenhar: (c, e) => caixaEl(20, 15, '', S.ret(5, 5.5, 10, 4) + S.seta(10, 12, 10, 9.6) + S.linha(17.5, 7.5, 20, 7.5) + S.texto(10, 3.6, P(c, 'marca') || '', 1.6) + valor(e && e.v, 21, 5)),
    props: [{ chave: 'marca', texto: true, padrao: '' }, num('vMin', 'V', -10, 10, 0), num('vMax', 'V', -10, 10, 10)],
  });

  B.registrar({
    id: 'sensorAnalogico', familia: 'analogico', prefixo: 'B',
    // parte elétrica do sensor de pressão ou de vazão analógico: 0…10 V pela faixa da parte fluida com a mesma marca
    caixa: () => [0, 0, 20, 15],
    portas: () => alim(20, 15).concat([el('S', 20, 7.5, '', 'l')]),
    desenhar: (c, e) => caixaEl(20, 15, P(c, 'grandeza') === 'vazao' ? 'Q' : 'p', S.linha(17.5, 7.5, 20, 7.5) + S.poli([[5, 11], [15, 11], [15, 4]]) + valor(e && e.v, 21, 5)),
    props: [{ chave: 'grandeza', opcoes: ['pressao', 'vazao'], padrao: 'pressao' }],
    config: [fig('sensorAnalogico', 'grandeza', ['pressao', 'vazao'])],
  });

  B.registrar({
    id: 'comparador', familia: 'analogico', prefixo: 'K',
    // comparador com histerese: liga com U ≥ ajuste + ½ histerese, desliga com U < ajuste − ½; aciona os contatos com a marca
    caixa: () => [0, 0, 20, 15],
    portas: () => alim(20, 15).concat([el('U', 0, 7.5, 'U', 'o')]),
    desenhar: (c, e) => caixaEl(20, 15, '', S.linha(0, 7.5, 2.5, 7.5) + S.poli([[6, 11], [11, 11], [11, 5], [15, 5]]) + S.poli([[9, 11], [9, 5], [15, 5]], false, 'tr') +
      (e && e.ligado ? S.ret(3, 3, 14, 9, 'aceso') : '')),
    props: [num('ajuste', 'V', -10, 10, 5), num('histerese', 'V', 0, 20, 1)],
  });

  const controlador = (id, txt, props) => B.registrar({
    id, familia: 'analogico', prefixo: 'A',
    caixa: () => [0, 0, 25, 15],
    portas: () => alim(25, 15).concat([el('W', 0, 5, 'W', 'o'), el('X', 0, 10, 'X', 'o'), el('Y', 25, 7.5, 'Y', 'l')]),
    desenhar: (c, e) => caixaEl(25, 15, txt, S.linha(0, 5, 2.5, 5) + S.linha(0, 10, 2.5, 10) + S.linha(22.5, 7.5, 25, 7.5) + valor(e && e.v, 26, 5)),
    props: props.concat([num('offset', 'V', -10, 10, 0), { chave: 'saida', opcoes: ['simetrica', 'positiva'], padrao: 'simetrica' }]),
    config: [fig(id, 'saida', ['simetrica', 'positiva'])],
  });
  controlador('controladorPID', 'PID', [num('kp', '', 0, 1000, 1), num('ki', '1/s', 0, 1000, 0), num('kd', 'ms', 0, 1000, 0)]);
  controlador('controladorEstado', 'x v a', [num('kx', '', 0, 10, 1), num('kv', 'ms', 0, 100, 0), num('ka', 'ms²', 0, 10, 0), num('ganho', '', 0, 1000, 1)]);

  B.registrar({
    id: 'solenoideProporcional', familia: 'analogico', prefixo: 'Y',
    // solenoide proporcional com regulação de posição: a posição do carretel segue a tensão em C (com 20 V na alimentação)
    caixa: () => [-5, 0, 15, 15],
    portas: () => [el('V24', 5, 0, '+', 'n'), el('ZERO', 5, 15, '−', 's'), el('C', -5, 7.5, 'C', 'o')],
    desenhar: (c, e) => S.ret(2.5, 4.5, 5, 6, e && e.ligado ? 'aceso' : undefined) + S.linha(3.2, 9.8, 6.8, 5.2) + S.seta(1.6, 11.6, 8.6, 3.4) +
      S.linha(5, 0, 5, 4.5) + S.linha(5, 10.5, 5, 15) + S.linha(-5, 7.5, 2.5, 7.5),
  });

  B.registrar({
    id: 'amplificadorProporcional', familia: 'analogico', prefixo: 'A',
    // amplificador de válvula proporcional: 0…10 V em U → corrente no solenoide da válvula com a marca (2 canais: −10…+10 V, A e B)
    caixa: () => [0, 0, 25, 15],
    portas: () => alim(25, 15).concat([el('U', 0, 7.5, 'U', 'o')]),
    desenhar: (c, e) => caixaEl(25, 15, '', S.linha(0, 7.5, 2.5, 7.5) + S.poli([[6, 4], [6, 11], [14, 7.5]], true) + S.texto(18.5, 7.5, P(c, 'canais') === '2' ? 'A/B' : 'A', 1.8) + valor(e && e.v, 26, 4)),
    props: [{ chave: 'canais', opcoes: ['1', '2'], padrao: '1' }, num('salto', '%', 0, 100, 0)],
    config: [fig('amplificadorProporcional', 'canais', ['1', '2'])],
  });

  /* ---------- fluidos proporcionais ---------- */
  // solenoide proporcional desenhado no acionamento: caixa com a diagonal e a seta inclinada atravessando
  const solProp = (x, y) => S.ret(x, y - 3, 4, 6) + S.linha(x + 0.6, y + 2.4, x + 3.4, y - 2.4) + S.seta(x - 0.8, y + 3.6, x + 4.8, y - 3.6);
  const MARCA = { chave: 'marca', texto: true, padrao: 'Y1' };
  /** Nome do solenoide proporcional (mesmo padrão das válvulas direcionais): retângulo com o nome na frente dele, círculo do vínculo
   *  (verde com o mouse quando o nome casa com uma bobina) e círculo de clique (duplo clique nomeia). `x, y` = caixa do solenoide
   *  (solProp); `lado` -1 = solenoide à esquerda do corpo (nome mais à esquerda), +1 = à direita. */
  const nomeSol = (c, chave, x, y, lado) => {
    const nome = P(c, chave) || '';
    const cx = lado < 0 ? x : x + 4;
    const tam = 3, larg = Math.max(5.6, String(nome).length * tam * 0.62 + 2.2), alt = 5;
    const xb = lado < 0 ? x - 1.2 - larg : x + 4 + 1.2;
    const nm = FW.util.esc(FW.norm(nome));
    const at = (r) => `cx="${cx}" cy="${y}" r="${r}"`;
    return (nome ? S.ret(xb, y - alt / 2, larg, alt) + S.texto(xb + larg / 2, y, nome, tam, 'middle') + `<circle class="fw-realce" data-marca="${nm}" ${at(1.25)}/>` : '') +
      `<circle class="fw-acion" data-chave="${chave}"${nome ? ` data-marca="${nm}"` : ''} ${at(1.95)}><title>${FW.util.esc(FW.t('dica.nomearSolenoide'))}</title></circle>`;
  };

  const valvulaBase = (c) => ({
    id: c.id, tipo: 'valvula', x: 0, y: 0, rot: 0, espH: false, espV: false,
    props: Object.assign(B.propsPadrao('valvula'), {
      vias: P(c, 'vias'), posicoes: '3', centro: 'fechado', esq: 'nenhum', dir: 'nenhum', molaEsq: true, molaDir: P(c, 'solenoides') !== '2',
    }),
  });
  B.registrar({
    id: 'valvulaProporcional', familia: 'direcionais', prefixo: '1V',
    // válvula direcional contínua (proporcional / servo): o carretel segue o sinal −10…+10 V (posição y = 0,1·U, atraso PT1)
    caixa(c) { const k = B.def('valvula').caixa(valvulaBase(c)); return [k[0] - 12.5, k[1] - 2, k[2] + 12.5 + (P(c, 'solenoides') === '2' ? 12.5 : 0), k[3] + 4]; },
    portas: (c) => B.def('valvula').portas(valvulaBase(c)).filter((p) => p.tipo !== 'piloto'),
    desenhar(c, e) {
      const v = valvulaBase(c), k = B.def('valvula').caixa(v);
      let d = B.def('valvula').desenhar(v, e && e.y !== undefined ? { desloc: e.y * S.larguraQuadro(Number(P(c, 'vias'))) } : undefined);
      // linhas de válvula contínua (acima e abaixo dos quadros)
      d += S.linha(k[0] + 6, -1.2, k[0] + k[2] - 6, -1.2) + S.linha(k[0] + 6, 11.2, k[0] + k[2] - 6, 11.2);
      d += solProp(k[0] - 4, 5) + nomeSol(c, 'marca', k[0] - 4, 5, -1);
      if (P(c, 'solenoides') === '2') d += solProp(k[0] + k[2], 5) + nomeSol(c, 'marcaDir', k[0] + k[2], 5, 1);
      return d;
    },
    props: [
      { chave: 'vias', opcoes: ['4', '5'], padrao: (e) => (e === 'P' ? '5' : '4') },
      { chave: 'solenoides', opcoes: ['1', '2'], padrao: '1' }, MARCA,
      { chave: 'marcaDir', texto: true, padrao: '', quando: (c) => P(c, 'solenoides') === '2' },
      num('resistencia', 'MPa·min²/l²', 0.0001, 100, 0.14, () => FW.edicao !== 'P'),
      num('vazaoNominal', 'l/min', 1, 10000, 773, () => FW.edicao === 'P'),
      num('vazamento', 'l/(min·bar)', 0, 1, 0), num('sobreposicao', '%', -50, 50, 0),
      { chave: 'entalhe', opcoes: ['linear', 'V'], padrao: 'linear' },
    ],
    config: [fig('valvulaProporcional', 'solenoides', ['1', '2'])],
  });

  const comSolenoide = (base, xs) => (c, e) => B.def(base).desenhar(Object.assign({}, c, { tipo: base }), e) + solProp(xs[0], xs[1]) + nomeSol(c, 'marca', xs[0], xs[1], -1);
  B.registrar({
    id: 'estrangulProporcional', familia: 'bloqueio', prefixo: '1V',
    caixa: () => [-17, 0, 22, 20],
    portas: () => B.def('estrangul').portas({ tipo: 'estrangul', props: {} }),
    desenhar: comSolenoide('estrangul', [-9, 10]),
    props: [MARCA, num('resistencia', 'MPa·min²/l²', 0.0001, 100, 0.01), num('vazamento', 'l/(min·bar)', 0, 1, 0)],
  });

  B.registrar({
    id: 'limitadoraProporcional', familia: 'pressao', edicoes: ['H'], prefixo: '0V',
    // limitadora com ajuste por solenoide proporcional: abre em pMín + U·(pMáx − pMín)/10
    caixa: (c) => { const k = B.def('alivio').caixa(Object.assign({}, c, { tipo: 'alivio', props: {} })); return [k[0], k[1] - 2, k[2] + 11.5, k[3] + 2]; },
    portas: (c) => [{ id: 'P', x: 0, y: 15, dir: 's' }, { id: 'T', x: 0, y: 0, dir: 'n' }].concat(P(c, 'forma') === 'preOperada' ? [{ id: 'Y', x: 7.5, y: 12.5, dir: 'l', rotulo: 'Y' }] : []),
    desenhar(c, e) {
      const k = B.def('alivio').caixa({ tipo: 'alivio', props: {} });
      return B.def('alivio').desenhar(Object.assign({}, c, { tipo: 'alivio', props: { forma: P(c, 'forma'), piloto: 'interno' } }), e) + solProp(k[0] + k[2] - 1, 6) + nomeSol(c, 'marca', k[0] + k[2] - 1, 6, 1) +
        (P(c, 'forma') === 'preOperada' ? S.linha(4, 12.5, 7.5, 12.5, 'tr') : '');
    },
    props: [{ chave: 'forma', opcoes: ['direta', 'preOperada'], padrao: 'direta' }, MARCA, num('pMin', 'bar', 0, 400, 0), num('pMax', 'bar', 0, 400, 100)],
    config: [fig('limitadoraProporcional', 'forma', ['direta', 'preOperada'])],
  });

  B.registrar({
    id: 'redutoraProporcional', familia: 'pressao', edicoes: ['H'], prefixo: '0V',
    caixa: () => [-7.5, 0, 29.5, 15],
    portas: () => B.def('redutora').portas({ tipo: 'redutora', props: {} }).concat([{ id: 'Y', x: 10, y: 12.5, dir: 'l', rotulo: 'Y' }]),
    desenhar: (c, e) => B.def('redutora').desenhar(Object.assign({}, c, { tipo: 'redutora', props: { ajuste: 'ajustavel' } }), e) + solProp(10, 6) + nomeSol(c, 'marca', 10, 6, 1) + S.linha(5, 12.5, 10, 12.5, 'tr'),
    props: [MARCA, num('pMin', 'bar', 0, 400, 0), num('pMax', 'bar', 0, 400, 100)],
  });

  B.registrar({
    id: 'bombaProporcional', familia: 'alimentacao', edicoes: ['H'], prefixo: '0P',
    // bomba com rotação comandada pelo sinal (0…10 V → 0…rotação máxima)
    caixa: () => [-19.5, 0, 27, 15],
    portas: () => B.def('bomba').portas({ tipo: 'bomba', props: {} }),
    desenhar: (c, e) => B.def('bomba').desenhar(Object.assign({}, c, { tipo: 'bomba' }), e) + solProp(-12, 7.5) + nomeSol(c, 'marca', -12, 7.5, -1),
    props: [MARCA, num('rotacao', 'rpm', 0, 10000, 1320), num('cilindrada', 'cm³', 0, 1000, 1.6), num('pressaoMax', 'bar', 0, 400, 60)],
  });

  B.registrar({
    id: 'sensorPressaoAnalog', familia: 'medicao', prefixo: 'B',
    // parte fluida do sensor de pressão analógico: 0…10 V entre pMín e pMáx no sensor elétrico com a mesma identificação
    caixa: () => [-5, -12.5, 12.5, 12.5],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 's', rotulo: '' }],
    desenhar: () => S.linha(0, 0, 0, -2.5) + S.ret(-4, -11, 8, 8.5) + S.texto(0, -6.75, 'p', 3) + S.linha(4, -6.75, 7.5, -6.75, 'tr') + S.poli([[5.8, -8], [7.5, -6.75], [5.8, -5.5]]),
    props: [num('pMin', 'bar', -1, 400, 0), num('pMax', 'bar', 0, 400, 100)],
  });

  B.registrar({
    id: 'sensorVazaoAnalog', familia: 'medicao', prefixo: 'B',
    caixa: () => [-5, 0, 12.5, 15],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 15, dir: 's', rotuloP: '1' }],
    desenhar: () => S.linha(0, 0, 0, 3.5) + S.linha(0, 11.5, 0, 15) + S.circ(0, 7.5, 4) + S.texto(0, 7.5, 'Q', 3) + S.linha(4, 7.5, 7.5, 7.5, 'tr'),
    props: [num('qMin', 'l/min', 0, 10000, 0), num('qMax', 'l/min', 0, 10000, 10)],
  });
})();
