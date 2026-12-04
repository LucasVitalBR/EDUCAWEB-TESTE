/* Componentes da Fase 0 (hidráulica e pneumática).
 * Coordenadas locais em mm; as conexões ficam sempre na grade de 2,5 mm.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const S = FW.sym;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const cheio = () => FW.edicao !== 'P'; // triângulo cheio = hidráulica, vazio = pneumática
  /** Grupo de escolha por figura na janela: cada opção redesenha o próprio componente com a propriedade trocada. */
  const opcoesFig = (tipo, chave, ids, extra) => Object.assign({
    chave, atual: (c) => P(c, chave),
    opcoes: ids.map((id) => ({
      id,
      figura: (c) => {
        const d = B.def(tipo);
        const r = Object.assign({}, c, { props: Object.assign({}, c.props, { [chave]: id }) });
        return { svg: d.desenhar(r), caixa: d.caixa(r) };
      },
      aplicar: (r) => { r.props[chave] = id; },
    })),
  }, extra || {});
  B.opcoesFig = opcoesFig;

  /* ================= alimentação ================= */

  B.registrar({
    id: 'unidade', familia: 'alimentacao', edicoes: ['H'], prefixo: '0Z',
    // completa: moldura com motor, bomba e tanque; simplificada: só a bomba e o tanque
    caixa: (c) => (P(c, 'forma') === 'simplificada' ? [-10, 0, 20, 22.5] : [-17.5, 0, 27.5, 25]),
    portas: () => [{ id: 'P', x: -5, y: 0, dir: 'n' }, { id: 'T', x: 5, y: 0, dir: 'n' }],
    desenhar(c) {
      if (P(c, 'forma') === 'simplificada') {
        return S.linha(-5, 0, -5, 6.2) + S.maquina(-5, 10, 3.8, ['sai-n'], true) + S.linha(-5, 13.8, -5, 19.5) +
          S.linha(5, 0, 5, 19.5) + S.cam('M-9,17.5 V22.5 H9 V17.5');
      }
      return S.moldura(-17.5, 0, 27.5, 25) +
        S.linha(-5, 0, -5, 6.2) + S.maquina(-5, 10, 3.8, ['sai-n'], true) + S.linha(-5, 13.8, -5, 19.5) +
        S.circ(-13, 10, 2.8) + S.letraM(-13, 10, 2.6) + S.linha(-10.2, 10, -8.8, 10) +
        S.linha(5, 0, 5, 19.5) + S.cam('M-9,17.5 V22.5 H9 V17.5');
    },
    config: [opcoesFig('unidade', 'forma', ['completa', 'simplificada'])],
    props: [
      { chave: 'forma', opcoes: ['completa', 'simplificada'], padrao: 'completa' },
      { chave: 'pressaoMax', unidade: 'bar', min: 0.1, max: 400, padrao: 60 },
      { chave: 'vazao', unidade: 'l/min', min: 0, max: 500, padrao: 2.4 },
    ],
  });

  B.registrar({
    id: 'bomba', familia: 'alimentacao', edicoes: ['H'], prefixo: '0P',
    caixa: () => [-5, 0, 12.5, 15],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 'n' }, { id: 'T', x: 0, y: 15, dir: 's' }],
    desenhar() {
      return S.linha(0, 0, 0, 2.5) + S.maquina(0, 7.5, 5, ['sai-n'], true) + S.linha(0, 12.5, 0, 15) +
        S.eixo(5, 7.5, 1);
    },
    props: [
      { chave: 'rotacao', unidade: 'rpm', min: 0, max: 10000, padrao: 1320 },
      { chave: 'cilindrada', unidade: 'cm³', min: 0.01, max: 5000, padrao: 1.6 },
      { chave: 'pressaoMax', unidade: 'bar', min: 0.1, max: 400, padrao: 60 },
    ],
  });

  B.registrar({
    id: 'bombaVariavel', familia: 'alimentacao', edicoes: ['H'], prefixo: '0P',
    // norma (Tabela 5): bomba com seta inclinada atravessando o círculo (deslocamento variável)
    caixa: () => [-5.5, 0, 13, 15],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 'n' }, { id: 'T', x: 0, y: 15, dir: 's' }],
    desenhar: () => S.linha(0, 0, 0, 2.5) + S.maquina(0, 7.5, 5, ['sai-n'], true) + S.linha(0, 12.5, 0, 15) + S.eixo(5, 7.5, 1) + S.seta(-4.2, 12, 4.4, 2.6),
    props: [
      { chave: 'rotacao', unidade: 'rpm', min: 0, max: 10000, padrao: 1320 },
      { chave: 'cilindrada', unidade: 'cm³', min: 0.01, max: 5000, padrao: 1.6 },
      { chave: 'pressaoMax', unidade: 'bar', min: 0.1, max: 400, padrao: 60 },
    ],
  });

  B.registrar({
    id: 'tanque', familia: 'alimentacao', edicoes: ['H'],
    caixa: () => [-5, 0, 10, 6.5],
    portas: () => [{ id: 'T', x: 0, y: 0, dir: 'n' }],
    desenhar: () => S.linha(0, 0, 0, 5) + S.cam('M-5,1.5 V6.5 H5 V1.5'),
  });

  B.registrar({
    id: 'filtro', familia: 'alimentacao', prefixo: '0Z',
    // losango com a tela tracejada atravessando o fluxo (Tabela 5, unidade condicionadora detalhada).
    // Dreno: traço que corta o canto do losango e a saída do condensado; separador de água: sem a tela.
    caixa: (c) => [-5, 0, 10, 10],
    portas: () => [{ id: 'A', x: -5, y: 5, dir: 'o', rotuloP: '1' }, { id: 'B', x: 5, y: 5, dir: 'l', rotuloP: '2' }],
    desenhar(c) {
      const f = P(c, 'forma');
      const losango = S.poli([[-3.5, 5], [0, 1.5], [3.5, 5], [0, 8.5]], true);
      let d = S.linha(-5, 5, -3.5, 5) + S.linha(3.5, 5, 5, 5) + losango;
      if (f !== 'separador' && f !== 'separadorAuto') d += S.linha(0, 1.5, 0, 8.5, 'tr');
      if (f === 'drenoManual' || f === 'drenoAuto' || f === 'separador' || f === 'separadorAuto') {
        d += S.linha(-2, 7, 2, 7) + S.linha(0, 8.5, 0, 10);
        if (f === 'drenoAuto' || f === 'separadorAuto') d += S.poli([[-1.1, 10], [1.1, 10], [0, 11.6]], true, 'b');
      }
      return d;
    },
    props: [{ chave: 'forma', opcoes: ['simples', 'drenoManual', 'drenoAuto', 'separador', 'separadorAuto'], padrao: 'simples' }],
    config: [opcoesFig('filtro', 'forma', ['simples', 'drenoManual', 'drenoAuto', 'separador', 'separadorAuto'], { largo: true })],
  });

  B.registrar({
    id: 'fonte', familia: 'alimentacao', edicoes: ['P'], prefixo: '0Z',
    // duas formas à escolha na janela:
    //   círculo com ponto = fonte de pressão (genérico), Tabela 5 da norma
    //   triângulo vazio   = fluxo pneumático (ISO 1219-1), a forma usada
    caixa: () => [-2.6, 0, 5.2, 7.5],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 'n', rotuloP: '1' }],
    desenhar: (c) => (P(c, 'forma') === 'triangulo'
      ? S.linha(0, 0, 0, 2.5) + S.poli([[0, 2.5], [2.6, 7], [-2.6, 7]], true, 'b')
      : S.linha(0, 0, 0, 2.5) + S.circ(0, 5, 2.5) + S.circ(0, 5, 0.55, 'f')),
    props: [
      { chave: 'forma', opcoes: ['circulo', 'triangulo'], padrao: 'circulo' },
      { chave: 'pressao', unidade: 'bar', min: 0, max: 20, padrao: 6 },
      { chave: 'vazaoMax', unidade: 'l/min', min: 0, max: 5000, padrao: 1000 },
    ],
    config: [{
      chave: 'forma', atual: (c) => P(c, 'forma'),
      opcoes: ['circulo', 'triangulo'].map((id) => ({
        id,
        figura: (c) => { const d = B.def('fonte'); const k = Object.assign({}, c, { props: Object.assign({}, c.props, { forma: id }) }); return { svg: d.desenhar(k), caixa: d.caixa(k) }; },
        aplicar: (r) => { r.props.forma = id; },
      })),
    }],
  });

  B.predefinir({ id: 'fonteTriangulo', tipo: 'fonte', edicoes: ['P'], props: { forma: 'triangulo' } });

  B.registrar({
    id: 'fonteH', familia: 'alimentacao', edicoes: ['H'], prefixo: '0Z',
    // fonte hidráulica: triângulo cheio = fluxo hidráulico (ISO 1219-1), o par do triângulo vazio da pneumática
    caixa: () => [-2.6, 0, 5.2, 7.5],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 'n' }],
    desenhar: () => S.linha(0, 0, 0, 2.5) + S.poli([[0, 2.5], [2.6, 7], [-2.6, 7]], true, 'f'),
    props: [
      { chave: 'pressao', unidade: 'bar', min: 0.1, max: 400, padrao: 60 },
      { chave: 'vazao', unidade: 'l/min', min: 0, max: 500, padrao: 2.4 },
    ],
  });

  B.registrar({
    id: 'compressor', familia: 'alimentacao', edicoes: ['P'], prefixo: '0P',
    caixa: () => [-5.5, 0, 13, 13.5],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 'n' }],
    desenhar: (c) => S.linha(0, 0, 0, 2.5) + S.maquina(0, 7.5, 5, ['sai-n'], false) + S.eixo(5, 7.5, 1) +
      (P(c, 'ajustavel') ? S.seta(-4.2, 12, 4.4, 2.6) : ''),
    config: [{ chave: 'ajustavel', bool: true }],
    props: [
      { chave: 'ajustavel', bool: true, padrao: false },
      { chave: 'pressao', unidade: 'bar', min: 0, max: 20, padrao: 6 },
      { chave: 'vazaoMax', unidade: 'l/min', min: 0, max: 5000, padrao: 1000 },
    ],
  });

  B.registrar({
    id: 'conservacao', familia: 'alimentacao', edicoes: ['P'], prefixo: '0Z',
    // unidade condicionadora simplificada (desenho do Lucas): retângulo com o manômetro e o escape tracejado, entrada 1 e saída 2
    caixa: (c) => (P(c, 'forma') === 'detalhada' ? [-20, -9, 40, 17] : [-15, -5, 30, 14]),
    portas: (c) => {
      const L = P(c, 'forma') === 'detalhada' ? 20 : 15;
      return [{ id: 'P', x: -L, y: 0, dir: 'o', rotuloP: '1' }, { id: 'A', x: L, y: 0, dir: 'l', rotuloP: '2' }];
    },
    desenhar(c) {
      if (P(c, 'forma') !== 'detalhada') {
        // simplificada: retângulo 2:1 com o manômetro (círculo com seta) e, à esquerda, a linha tracejada com a seta do escape
        return S.linha(-15, 0, -10, 0) + S.linha(10, 0, 15, 0) + S.ret(-10, -5, 20, 10) +
          S.linha(-8.2, -5, -8.2, 6, 'tr') + S.seta(-8.2, 6, -8.2, 8.4) +
          S.circ(0, 0, 3.5) + S.seta(2.5, 2.5, -2.5, -2.5);
      }
      // detalhada (da esquerda para a direita): filtro com dreno, reguladora de pressão, manômetro e lubrificador
      const losango = (cx) => S.poli([[cx - 3.5, 0], [cx, -3.5], [cx + 3.5, 0], [cx, 3.5]], true);
      let d = S.linha(-20, 0, -16.5, 0) + losango(-13) + S.linha(-13, -3.5, -13, 3.5, 'tr') + S.linha(-13, 3.5, -13, 5) +
        S.poli([[-14.2, 5], [-11.8, 5], [-13, 6.6]], true, 'b') + S.linha(-9.5, 0, -4, 0);
      d += S.ret(-4, -3, 6, 6) + S.seta(-1, 2.2, -1, -2.2) + S.linha(-1, -3, -1, -4) + S.molaH(-2.5, 0.5, -5.2, 0.8) +
        S.seta(-3.2, -3.6, 1.8, -7.4) + S.linha(-3, 3, -3, 4.5, 'tr') + S.linha(-3, 4.5, -6, 4.5, 'tr') + S.linha(-6, 4.5, -6, 0, 'tr');
      d += S.linha(2, 0, 9.5, 0) + S.linha(5.5, 0, 5.5, -2.8) + S.circ(5.5, -5.3, 2.5) + S.seta(4, -3.8, 7, -6.8) + S.circ(5.5, 0, 0.45, 'f');
      d += losango(13) + S.linha(13, -3.5, 13, 3.5) + S.linha(16.5, 0, 20, 0);
      return S.moldura(-18, -8.6, 36, 16) + d;
    },
    props: [
      // a forma vem do item escolhido na paleta (simplificada ou completa); não aparece na janela do componente
      { chave: 'forma', opcoes: ['simplificada', 'detalhada'], padrao: 'simplificada', quando: () => false },
      { chave: 'pressao', unidade: 'bar', min: 0, max: 20, padrao: 6 },
    ],
  });

  B.predefinir({ id: 'conservacaoCompleta', tipo: 'conservacao', edicoes: ['P'], props: { forma: 'detalhada' } });

  /* ================= válvulas direcionais ================= */

  const ACIONAMENTOS = S.ACIONAMENTOS;
  const ELETRICOS = ['solenoide', 'solenoideProporcional']; // partes comandadas por uma bobina (marca Y1…)
  const MECANICOS = ['came', 'rolete', 'gatilho', 'roleteServo']; // partes acionadas pela marca de um cilindro (1S1…)
  // um lado pode somar acionamentos ('solenoide+piloto'): vale se alguma das partes é do tipo
  const algumaParte = (lista) => (tipo) => S.partes(tipo).some((p) => lista.includes(p));
  const ehEletrico = algumaParte(ELETRICOS);
  const ehMecanico = algumaParte(MECANICOS);
  const comMarca = (tipo) => ehEletrico(tipo) || ehMecanico(tipo);
  const temPiloto = algumaParte(['piloto']);
  const r2 = (v) => Math.round(v * 100) / 100;
  B.ehEletrico = ehEletrico;
  B.ehMecanico = ehMecanico;
  B.comMarca = comMarca;
  B.temPiloto = temPiloto;
  /** Lado da válvula: acionamento principal + mola (o texto antigo 'mola' vira só mola). */
  /** Soma o acionamento principal e o segundo do mesmo lado, em sequência a partir da válvula ('solenoide' + 'piloto' → 'solenoide+piloto'). */
  const somar = (a, b) => S.partes(a).concat(S.partes(b)).join('+') || 'nenhum';
  const tipoLado = (c, l) => somar(P(c, l), P(c, l + '2')); // 'esq' | 'dir': acionamento principal + segundo
  B.tipoLado = tipoLado;
  const lado = (tipo, mola) => (tipo === 'mola' ? { tipo: 'nenhum', mola: true } : { tipo: tipo || 'nenhum', mola: mola === true });
  const cfgValvula = (c) => ({
    vias: Number(P(c, 'vias')),
    posicoes: Number(P(c, 'vias')) >= 3 ? Number(P(c, 'posicoes')) : 2,
    normal: P(c, 'normal'),
    centro: P(c, 'centro'),
    invertida: Number(P(c, 'vias')) >= 4 && P(c, 'invertida') === true, // laterais trocadas: paralela ↔ cruzada
    esq: lado(somar(P(c, 'esq'), P(c, 'esq2')), P(c, 'molaEsq')),
    dir: lado(somar(P(c, 'dir'), P(c, 'dir2')), P(c, 'molaDir')),
  });
  const valvulaCache = {};
  const geoValvula = (c, desloc) => {
    const cfg = cfgValvula(c);
    const k = JSON.stringify(cfg) + FW.edicao + (desloc || 0);
    return valvulaCache[k] || (valvulaCache[k] = S.valvula(cfg, cheio(), desloc || 0));
  };
  B.geoValvula = geoValvula;

  /* corpos de válvula oferecidos na janela de configuração */
  const CORPOS = [
    ['2/2NF', { vias: '2', posicoes: '2', normal: 'NF' }], ['2/2NA', { vias: '2', posicoes: '2', normal: 'NA' }],
    ['3/2NF', { vias: '3', posicoes: '2', normal: 'NF' }], ['3/2NA', { vias: '3', posicoes: '2', normal: 'NA' }],
    ['3/3CF', { vias: '3', posicoes: '3' }],
    ['4/2', { vias: '4', posicoes: '2' }], ['5/2', { vias: '5', posicoes: '2' }],
    ['4/3fechado', { vias: '4', posicoes: '3', centro: 'fechado' }], ['4/3tandem', { vias: '4', posicoes: '3', centro: 'tandem' }],
    ['4/3aberto', { vias: '4', posicoes: '3', centro: 'aberto' }], ['4/3flutuante', { vias: '4', posicoes: '3', centro: 'flutuante' }],
    ['5/3fechado', { vias: '5', posicoes: '3', centro: 'fechado' }], ['5/3exaustao', { vias: '5', posicoes: '3', centro: 'exaustao' }],
    ['5/3pressao', { vias: '5', posicoes: '3', centro: 'pressao' }],
    ['6/2', { vias: '6', posicoes: '2' }], ['6/3fechado', { vias: '6', posicoes: '3', centro: 'fechado' }], ['6/3aberto', { vias: '6', posicoes: '3', centro: 'aberto' }],
    ['8/2', { vias: '8', posicoes: '2' }], ['8/3fechado', { vias: '8', posicoes: '3', centro: 'fechado' }], ['8/3aberto', { vias: '8', posicoes: '3', centro: 'aberto' }],
  ];
  const corpoAtual = (c) => {
    const cfg = cfgValvula(c);
    if (cfg.vias === 3 && cfg.posicoes === 3) return '3/3CF';
    if (cfg.vias <= 3) return cfg.vias + '/2' + (cfg.normal === 'NA' ? 'NA' : 'NF');
    return cfg.vias + '/' + cfg.posicoes + (cfg.posicoes === 3 ? cfg.centro : '');
  };
  /** Lista de acionamentos de um lado. No lado principal (esq/dir) o rolete escamoteável aparece em três opções
   *  (só na ida, só na volta, nos dois sentidos), junto com os demais; elas gravam o acionamento 'gatilho' + o sentido. */
  const grupoLado = (chave, chaveMola, s) => {
    const sentido = chave === 'esq' ? 'sentidoEsq' : chave === 'dir' ? 'sentidoDir' : null;
    const figuraGatilho = (sd) => () => {
      const fig = S.figuraAcionamento('gatilho', s, cheio());
      const xr = s < 0 ? -11.3 : 11.3;
      const seta = sd === 'ambos' ? '' : sd === 'ida' ? S.seta(xr - 1.8, -1.2, xr + 1.8, -1.2) : S.seta(xr + 1.8, -1.2, xr - 1.8, -1.2);
      return { svg: fig.svg + seta, caixa: [fig.caixa[0], -3, fig.caixa[2], fig.caixa[3] + 1.5] };
    };
    return {
      chave,
      atual: (c) => {
        const tipo = lado(P(c, chave), P(c, chaveMola)).tipo;
        return sentido && tipo === 'gatilho' ? 'gatilho:' + (P(c, sentido) || 'ida') : tipo;
      },
      opcoes: ACIONAMENTOS.flatMap((t) => (sentido && t === 'gatilho'
        ? ['ida', 'volta', 'ambos'].map((sd) => ({ id: 'gatilho:' + sd, figura: figuraGatilho(sd), aplicar: (r) => { r.props[chave] = 'gatilho'; r.props[sentido] = sd; } }))
        : [{ id: t, figura: () => S.figuraAcionamento(t, s, cheio()), aplicar: (r) => { r.props[chave] = t; } }])),
    };
  };

  B.registrar({
    id: 'valvula', familia: 'direcionais', prefixo: '1V',
    nome: (c) => {
      if (!c) return FW.t('comp.valvula.nome');
      const cfg = cfgValvula(c);
      return FW.t('comp.valvula.nomeCfg', { vias: cfg.vias, pos: cfg.posicoes });
    },
    caixa: (c) => geoValvula(c).caixa,
    // identificação no canto de cima, encostada no corpo (quando o lado esquerdo está ocupado por piloto ou nome de fim de curso)
    posDes: (c) => [geoValvula(c).xEsq - 0.8, -0.9],
    portas(c) {
      const cfg = cfgValvula(c);
      const na = cfg.normal === 'NA';
      // na simulação o corpo desliza; as conexões de pilotagem (14/12) andam junto e a linha acompanha
      const est = FW.sim && FW.sim.ativo && FW.sim.estado && FW.sim.estado[c.id];
      const dl = est && est.desloc ? est.desloc : 0;
      return geoValvula(c).portas.map((p0) => {
        const p = dl && p0.tipo === 'piloto' ? Object.assign({}, p0, { x: p0.x + dl }) : p0;
        // Tabela 2: números (ISO 5599) na pneumática; letras (ISO 1219) na hidráulica.
        // Piloto: 14 = Z, 12 = Y, 10 = X. Saídas: 4 = A, 2 = B. Escapes: 3 = R, 5 = S (tanque = T).
        const pil = cfg.vias <= 3 ? { X: na ? '10' : '12', Y: na ? '12' : '10' } : { X: '14', Y: '12' };
        const num = { P: '1', A: cfg.vias <= 3 ? '2' : '4', B: '2', T: '3', R: '3', S: '5' };
        const letra = { '14': 'Z', '12': 'Y', '10': 'X' };
        let rot;
        if (p.tipo === 'piloto') rot = FW.edicao === 'P' ? pil[p.id] : letra[pil[p.id]];
        else if (/^C\d$/.test(p.id)) rot = p.id.slice(1); // 6 e 8 vias: conexões numeradas
        else rot = FW.edicao === 'P' ? num[p.id] || p.id : p.id;
        return Object.assign({}, p, { rotulo: rot });
      });
    },
    // nome do fim de curso ocupa o lugar da identificação (esquerda, meio): a identificação sobe para o canto
    desAcima: (c) => ehMecanico(tipoLado(c, 'esq')) && !!P(c, 'marcaEsq'),
    desenhar(c, estado) {
      const g = geoValvula(c, estado && estado.desloc);
      // marca do solenoide (Y1…) escrita embaixo do acionamento elétrico
      const [x0, , w] = g.caixa;
      let d = g.svg;
      // solenoide: marca embaixo; came/rolete: nome do fim de curso ao lado do acionamento, no meio da altura
      const ym = S.Q / 2, mE = P(c, 'marcaEsq'), mD = P(c, 'marcaDir');
      const mecE = ehMecanico(tipoLado(c, 'esq')), mecD = ehMecanico(tipoLado(c, 'dir'));
      // nome do sensor (came/rolete) destacado numa caixa, ao lado do acionamento
      const caixaNome = (xBorda, nome, paraEsq, yc) => {
        const tam = 3, larg = Math.max(5.6, String(nome).length * tam * 0.62 + 2.2), alt = 5, y = yc === undefined ? ym : yc;
        const x1 = paraEsq ? xBorda - larg : xBorda;
        return S.ret(x1, y - alt / 2, larg, alt) + S.texto(x1 + larg / 2, y, nome, tam, 'middle');
      };
      // nome do solenoide (Y1…) também numa caixa, centralizado embaixo do solenoide
      const caixaSol = (xc, nome) => {
        const tam = 2.4, larg = Math.max(4.6, String(nome).length * tam * 0.62 + 1.8);
        return S.ret(xc - larg / 2, 11.9, larg, 3.4) + S.texto(xc, 13.6, nome, tam, 'middle');
      };
      // sempre na frente do acionamento (mesmo padrão do rolete); só quando há conexão de pilotagem na frente (solenoide + piloto)
      // a linha da conexão ocuparia o lugar e o nome desce para baixo do solenoide
      const pilE = temPiloto(tipoLado(c, 'esq')), pilD = temPiloto(tipoLado(c, 'dir'));
      if (comMarca(tipoLado(c, 'esq')) && mE) d += pilE && !mecE ? caixaSol(g.xEsq - 3.75, mE) : caixaNome(g.xEsq - g.wE - 0.8, mE, true, mecE ? undefined : S.EIXO);
      if (comMarca(tipoLado(c, 'dir')) && mD) d += pilD && !mecD ? caixaSol(g.xDir + 3.75, mD) : caixaNome(g.xDir + g.wD + 0.8, mD, false, mecD ? undefined : S.EIXO);
      // rolete escamoteável: a setinha mostra em que sentido do cilindro ele aciona (só na ida / só na volta)
      const seta = (lado, xr) => {
        const s = P(c, lado === 'esq' ? 'sentidoEsq' : 'sentidoDir');
        if (P(c, lado) !== 'gatilho' || s === 'ambos') return '';
        return s === 'ida' ? S.seta(xr - 1.8, -1.2, xr + 1.8, -1.2) : S.seta(xr + 1.8, -1.2, xr - 1.8, -1.2);
      };
      d += seta('esq', x0 + 1.7) + seta('dir', x0 + w - 1.7);
      const PONTO_MARCA = {
        solenoide: [7.5, 7.5, 1.25], solenoideProporcional: [7.5, 7.5, 1.25],
        came: [3, 8.1, 1.6], rolete: [4.35, 5.1, 1.25], gatilho: [11.3, 2.7, 0.85], roleteServo: [10.3, 7.6, 1.4],
      };
      // círculo destacado sobre o sensor: rolete/came (fim de curso) ou círculo do solenoide (marca Y1…);
      // dois cliques nele abrem a janela do nome (FW.editor.nomearMarca)
      const circulo = (lado) => {
        const tipo = tipoLado(c, lado);
        const sol = ehEletrico(tipo), mec = ehMecanico(tipo);
        if (!sol && !mec) return '';
        const esq = lado === 'esq';
        // composto (solenoide+piloto): a marca fica na parte elétrica/mecânica, a primeira em sequência
        const pt = PONTO_MARCA[S.partes(tipo).find((p) => PONTO_MARCA[p])]; // [distância da borda da válvula, y, raio do realce] do ponto de cada acionamento
        const cx = esq ? g.xEsq - pt[0] : g.xDir + pt[0], cy = pt[1];
        const nome = P(c, esq ? 'marcaEsq' : 'marcaDir');
        const at = (r) => `cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}"`;
        const realce = nome ? `<circle class="fw-realce" data-marca="${FW.util.esc(FW.norm(nome))}" ${at(pt[2])}/>` : '';
        return realce + `<circle class="fw-acion" data-lado="${lado}"${nome ? ` data-marca="${FW.util.esc(FW.norm(nome))}"` : ''} ${at(pt[2] + 0.7)}><title>${FW.util.esc(FW.t(sol ? 'dica.nomearSolenoide' : 'dica.nomearMarca'))}</title></circle>`;
      };
      d += circulo('esq') + circulo('dir');
      return d;
    },
    props: [
      { chave: 'vias', opcoes: ['2', '3', '4', '5', '6', '8'], padrao: (e) => (e === 'P' ? '3' : '4') },
      { chave: 'posicoes', opcoes: ['2', '3'], padrao: (e) => (e === 'P' ? '2' : '3') },
      { chave: 'normal', opcoes: ['NF', 'NA'], padrao: 'NF' },
      { chave: 'centro', opcoes: ['fechado', 'tandem', 'aberto', 'flutuante', 'exaustao', 'pressao'], padrao: 'fechado' },
      { chave: 'esq', opcoes: ACIONAMENTOS, padrao: (e) => (e === 'P' ? 'botao' : 'alavanca') },
      { chave: 'esq2', opcoes: ACIONAMENTOS, padrao: 'nenhum', quando: (c) => P(c, 'esq') !== 'nenhum' },
      { chave: 'molaEsq', bool: true, padrao: (e) => e !== 'P' },
      { chave: 'dir', opcoes: ACIONAMENTOS, padrao: 'nenhum' },
      { chave: 'dir2', opcoes: ACIONAMENTOS, padrao: 'nenhum', quando: (c) => P(c, 'dir') !== 'nenhum' },
      { chave: 'molaDir', bool: true, padrao: true },
      { chave: 'invertida', bool: true, padrao: false },
      // válvula de impulso (sem mola): a posição em que começa a simulação
      { chave: 'iniciaEsq', bool: true, padrao: false },
      { chave: 'marcaEsq', texto: true, padrao: '', quando: (c) => comMarca(tipoLado(c, 'esq')) },
      { chave: 'marcaDir', texto: true, padrao: '', quando: (c) => comMarca(tipoLado(c, 'dir')) },
      // rolete escamoteável aciona num só sentido (padrão: na ida); "ambos" fica para os .ct com ME3 comum
      { chave: 'sentidoEsq', opcoes: ['ida', 'volta', 'ambos'], padrao: 'ida', quando: (c) => P(c, 'esq') === 'gatilho' },
      { chave: 'sentidoDir', opcoes: ['ida', 'volta', 'ambos'], padrao: 'ida', quando: (c) => P(c, 'dir') === 'gatilho' },
      { chave: 'vazaoNominal', unidade: 'l/min', min: 0.1, max: 5000, padrao: 60, quando: () => FW.edicao === 'P' },
    ],
    // janela de configuração (dois cliques): escolhas por figura
    config: [
      { chave: 'corpo', atual: corpoAtual, largo: true,
        opcoes: CORPOS.map(([id, pr]) => ({
          id,
          figura: () => S.valvula(Object.assign({ normal: 'NF', centro: 'fechado', esq: 'nenhum', dir: 'nenhum' }, pr, { vias: Number(pr.vias), posicoes: Number(pr.posicoes) }), cheio()),
          aplicar: (r) => Object.assign(r.props, pr),
        })),
      },
      { chave: 'invertida', bool: true, quando: (r) => Number(P(r, 'vias')) >= 4 },
      grupoLado('esq', 'molaEsq', -1),
      // segundo acionamento do lado, em sequência (ex.: solenoide + piloto = servopilotada)
      Object.assign(grupoLado('esq2', 'molaEsq', -1), { quando: (c) => P(c, 'esq') !== 'nenhum' }),
      { chave: 'molaEsq', bool: true },
      grupoLado('dir', 'molaDir', 1),
      Object.assign(grupoLado('dir2', 'molaDir', 1), { quando: (c) => P(c, 'dir') !== 'nenhum' }),
      { chave: 'molaDir', bool: true },
      { chave: 'iniciaEsq', bool: true, quando: (c) => P(c, 'posicoes') === '2' && !P(c, 'molaEsq') && !P(c, 'molaDir') },
    ],
  });

  /* válvulas prontas na biblioteca (a mesma válvula configurável, já ajustada) */
  const pre = (id, edicoes, props) => B.predefinir({
    id, tipo: 'valvula', edicoes,
    props: Object.assign({ posicoes: '2', normal: 'NF', centro: 'fechado', esq: 'nenhum', dir: 'nenhum', molaEsq: false, molaDir: false }, props),
  });
  pre('v32nfBotao', ['P'], { vias: '3', esq: 'botao', molaDir: true });
  pre('v32naBotao', ['P'], { vias: '3', normal: 'NA', esq: 'botao', molaDir: true });
  pre('v32nfRolete', ['P'], { vias: '3', esq: 'rolete', molaDir: true });
  pre('v32nfSolenoide', ['P'], { vias: '3', esq: 'solenoidePilotado', molaDir: true });
  pre('v32nfSolenoideH', ['H'], { vias: '3', esq: 'solenoide', molaDir: true });
  pre('v32nfGatilho', ['P'], { vias: '3', esq: 'gatilho', molaDir: true, sentidoEsq: 'ida' });
  pre('v32nfGatilhoVolta', ['P'], { vias: '3', esq: 'gatilho', molaDir: true, sentidoEsq: 'volta' });
  pre('v32nfPiloto', ['P'], { vias: '3', esq: 'piloto', molaDir: true });
  pre('v52Alavanca', ['P'], { vias: '5', esq: 'alavanca', molaDir: true });
  pre('v52Solenoide', ['P'], { vias: '5', esq: 'solenoidePilotado', molaDir: true });
  pre('v52DuploSolenoide', ['P'], { vias: '5', esq: 'solenoidePilotado', dir: 'solenoidePilotado' });
  pre('v52Piloto', ['P'], { vias: '5', esq: 'piloto', molaDir: true });
  pre('v52DuploPiloto', ['P'], { vias: '5', esq: 'piloto', dir: 'piloto' });
  pre('v53Solenoides', ['P'], { vias: '5', posicoes: '3', esq: 'solenoidePilotado', dir: 'solenoidePilotado', molaEsq: true, molaDir: true });
  pre('v22nfBotao', ['H'], { vias: '2', esq: 'botao', molaDir: true });
  pre('v42Alavanca', ['H'], { vias: '4', esq: 'alavanca', molaDir: true });
  pre('v42Solenoide', ['H'], { vias: '4', esq: 'solenoide', molaDir: true });
  pre('v43Alavanca', ['H'], { vias: '4', posicoes: '3', esq: 'alavanca', molaEsq: true, molaDir: true });
  pre('v43Solenoides', ['H'], { vias: '4', posicoes: '3', esq: 'solenoide', dir: 'solenoide', molaEsq: true, molaDir: true });
  pre('v43Tandem', ['H'], { vias: '4', posicoes: '3', centro: 'tandem', esq: 'solenoide', dir: 'solenoide', molaEsq: true, molaDir: true });
  // completam a lista ; (ii) = laterais trocadas
  const A43 = { vias: '4', posicoes: '3', esq: 'alavanca', dir: 'alavanca', molaEsq: true, molaDir: true };
  const S43 = { vias: '4', posicoes: '3', esq: 'solenoide', dir: 'solenoide', molaEsq: true, molaDir: true };
  pre('v22nfCame', ['H'], { vias: '2', esq: 'came', molaDir: true });
  pre('v22naCame', ['H'], { vias: '2', normal: 'NA', esq: 'came', molaDir: true });
  pre('v32nfAlavanca', ['H'], { vias: '3', esq: 'alavanca', molaDir: true });
  pre('v42AlavancaInv', ['H'], { vias: '4', esq: 'alavanca', molaDir: true, invertida: true });
  pre('v43AlavancaInv', ['H'], Object.assign({ invertida: true }, A43));
  pre('v43FlutuanteAlavanca', ['H'], Object.assign({ centro: 'flutuante' }, A43));
  pre('v43FlutuanteAlavancaInv', ['H'], Object.assign({ centro: 'flutuante', invertida: true }, A43));
  pre('v43TandemAlavanca', ['H'], Object.assign({ centro: 'tandem' }, A43));
  pre('v43TandemAlavancaInv', ['H'], Object.assign({ centro: 'tandem', invertida: true }, A43));
  pre('v42SolenoideInv', ['H'], { vias: '4', esq: 'solenoide', molaDir: true, invertida: true });
  pre('v43SolenoidesInv', ['H'], Object.assign({ invertida: true }, S43));
  pre('v43FlutuanteSol', ['H'], Object.assign({ centro: 'flutuante' }, S43));
  pre('v43FlutuanteSolInv', ['H'], Object.assign({ centro: 'flutuante', invertida: true }, S43));
  pre('v43TandemInv', ['H'], Object.assign({ centro: 'tandem', invertida: true }, S43));
  pre('v32naRolete', ['P'], { vias: '3', normal: 'NA', esq: 'rolete', molaDir: true });
  pre('v32nfTrava', ['P'], { vias: '3', esq: 'botaoTrava', molaDir: true });
  pre('v52Trava', ['P'], { vias: '5', esq: 'botaoTrava', molaDir: true });
  pre('v32naSolenoide', ['P'], { vias: '3', normal: 'NA', esq: 'solenoidePilotado', molaDir: true });
  pre('v32naPiloto', ['P'], { vias: '3', normal: 'NA', esq: 'piloto', molaDir: true });
  pre('v53Piloto', ['P'], { vias: '5', posicoes: '3', esq: 'piloto', dir: 'piloto', molaEsq: true, molaDir: true });

  /* ================= bloqueio e vazão ================= */

  /** Mola em zigue-zague inclinada, de (x1, y1) a (x2, y2) (empurra a esfera da retenção). */
  const molaInclinada = (x1, y1, x2, y2) => {
    const n = 5, L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, a = 0.8;
    const lista = [[x1, y1]];
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, s = i % 2 ? a : -a;
      lista.push([x1 + ux * L * f - uy * s, y1 + uy * L * f + ux * s]);
    }
    lista.push([x2, y2]);
    return S.poli(lista);
  };
  const figuraDe = (tipo, k, id) => (c) => {
    const d = B.def(tipo);
    const r = Object.assign({}, c, { props: Object.assign({}, c.props, { [k]: id }) });
    return { svg: d.desenhar(r), caixa: d.caixa(r) };
  };
  const escolha = (tipo, chave, ids) => ({
    chave, atual: (c) => P(c, chave),
    opcoes: ids.map((id) => ({ id, figura: figuraDe(tipo, chave, id), aplicar: (r) => { r.props[chave] = id; } })),
  });

  B.registrar({
    id: 'retencao', familia: 'bloqueio', prefixo: '1V',
    caixa: () => [-2.5, 0, 6.5, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 20, dir: 's', rotuloP: '1' }],
    // padrão dos símbolos de bloqueio e vazão: conexões a 20 de distância, elemento centrado em y = 10
    desenhar: (c) => S.linha(0, 20, 0, 10 + S.RET_BASE) + S.retencao(0, 10) + S.linha(0, 10 - S.RET_TOPO, 0, 0) +
      (P(c, 'mola') === 'com' ? molaInclinada(0.75, 8.36, 3.1, 6.4) : ''),
    props: [
      { chave: 'mola', opcoes: ['sem', 'com'], padrao: 'sem' },
      { chave: 'pressaoAbertura', unidade: 'bar', min: 0.01, max: 400, padrao: 1, quando: (c) => P(c, 'mola') === 'com' },
    ],
    config: [escolha('retencao', 'mola', ['sem', 'com'])],
  });

  B.registrar({
    id: 'retPilotada', familia: 'bloqueio', prefixo: '1V',
    // retenção desbloqueável: a pressão de pilotagem em X levanta a esfera e libera os dois sentidos
    caixa: () => [-7.5, 0, 12.5, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 20, dir: 's', rotuloP: '1' }, { id: 'X', x: -7.5, y: 10, dir: 'o', tipo: 'piloto', rotuloP: '21' }],
    desenhar: (c) => S.linha(0, 20, 0, 10 + S.RET_BASE) + S.retencao(0, 10) + S.linha(0, 10 - S.RET_TOPO, 0, 0) + S.ret(-4, 3.5, 8, 13, 'tp') +
      S.linha(-7.5, 10, -3, 10, 'tr') + S.linha(-3, 10, -3, 8.4, 'tr') + S.linha(-3, 8.4, -1.1, 8.4, 'tr') +
      (P(c, 'mola') === 'com' ? molaInclinada(0.75, 8.36, 3.0, 5.6) : ''),
    props: [
      { chave: 'mola', opcoes: ['sem', 'com'], padrao: 'sem' },
      { chave: 'pressaoAbertura', unidade: 'bar', min: 0.01, max: 400, padrao: 1, quando: (c) => P(c, 'mola') === 'com' },
      { chave: 'relacaoAreas', unidade: '', min: 1, max: 10, padrao: 5 },
    ],
    config: [opcoesFig('retPilotada', 'mola', ['sem', 'com'])],
  });

  B.registrar({
    id: 'registro', familia: 'bloqueio', edicoes: ['H'], prefixo: '0V',
    // registro (válvula de fechamento): dois triângulos encostados pelas pontas; cheio = fechado na simulação
    caixa: () => [-2.5, 0, 7.5, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n' }, { id: 'A', x: 0, y: 20, dir: 's' }],
    desenhar(c, estado) {
      const cls = estado && estado.fechado ? 'f' : undefined;
      return S.linha(0, 0, 0, 7.95) + S.linha(0, 12.05, 0, 20) +
        S.poli([[-1.65, 7.95], [1.65, 7.95], [0, 10]], true, cls) + S.poli([[-1.65, 12.05], [1.65, 12.05], [0, 10]], true, cls) +
        S.linha(0, 10, 2.9, 10) + S.linha(2.9, 8.9, 2.9, 11.1);
    },
    props: [{ chave: 'abertura', unidade: '%', min: 0, max: 100, padrao: 100 }],
  });

  B.registrar({
    id: 'estrangul', familia: 'bloqueio', prefixo: '1V',
    caixa: () => [-5, 0, 10, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 20, dir: 's', rotuloP: '1' }],
    desenhar: () => S.linha(0, 0, 0, 20) + S.estrangulamento(0, 10) + S.ajustavel(0, 10, 3.1),
    props: [{ chave: 'abertura', unidade: '%', min: 0, max: 100, padrao: 100 }],
  });

  B.registrar({
    id: 'estrangRet', familia: 'bloqueio', prefixo: '1V',
    caixa: () => [-4, 0, 11.5, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 20, dir: 's', rotuloP: '1' }],
    // reguladora de fluxo unidirecional: estrangulamento ajustável na linha principal e, em paralelo, a retenção
    // (ramo à direita ligado por dois pontos cheios), dentro da moldura traço-ponto
    // desenho fino: estrangulamento, seta e retenção menores e moldura estreita (proporção das referências)
    // as conexões 1 e 2 saem bem além da moldura (como nas referências): 3,5 de linha acima e abaixo dela
    desenhar() {
      const xb = 4.2, ya = 5.5, yb = 14.5; // pontos de ligação do ramo da retenção
      return S.linha(0, 0, 0, 20) + S.estrangulamento(0, 10) + S.ajustavel(0, 10, 3.1) +
        S.linha(0, ya, xb, ya) + S.linha(xb, ya, xb, 10 - S.RET_TOPO) + S.retencao(xb, 10) + S.linha(xb, 10 + S.RET_BASE, xb, yb) + S.linha(xb, yb, 0, yb) +
        S.circ(0, ya, 0.5, 'f') + S.circ(0, yb, 0.5, 'f') +
        S.moldura(-2.7, 3.5, 9.6, 13);
    },
    props: [{ chave: 'abertura', unidade: '%', min: 0, max: 100, padrao: 100 }],
  });

  B.registrar({
    id: 'reguladora', familia: 'bloqueio', edicoes: ['H'], prefixo: '1V',
    // reguladora de vazão de 2 vias (compensada): estrangulamento ajustável com a seta de compensação de pressão
    caixa: () => [-5, 0, 10, 20],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n' }, { id: 'A', x: 0, y: 20, dir: 's' }],
    desenhar: () => S.linha(0, 0, 0, 20) + S.ret(-5, 5, 10, 10) + S.estrangulamento(0, 10) + S.ajustavel(-0.4, 10, 3.1) +
      S.seta(3.6, 12.9, 3.6, 7.1),
    props: [{ chave: 'vazao', unidade: 'l/min', min: 0.01, max: 500, padrao: 1 }],
  });

  B.registrar({
    id: 'alternadora', familia: 'bloqueio', prefixo: '1V',
    // padrão dos símbolos de bloqueio e vazão: conexões a 20 de distância (entradas 1 em x = ±10, saída 2 em cima) e o elemento centrado em y = 10
    caixa: () => [-10, 0, 20, 20],
    portas: () => [{ id: 'A', x: 0, y: 0, dir: 'n', rotulo: '2' }, { id: 'X', x: -10, y: 10, dir: 'o', rotulo: '1' }, { id: 'Y', x: 10, y: 10, dir: 'l', rotulo: '1' }],
    // OU (alternadora): caixa com a linha passando de uma entrada à outra, esfera encostada no assento (assentos em "V" voltados
    // para fora), saída 2 ligada à linha por um ponto cheio no centro; na simulação a esfera vai para o lado da entrada de menor
    // pressão e fecha aquela entrada
    desenhar(c, estado) {
      const dir = estado && estado.lado > 0, xb = dir ? 2.3 : -2.3;
      return S.ret(-5, 7.5, 10, 5) + S.linha(-10, 10, xb - 1.03, 10) + S.linha(xb + 1.03, 10, 10, 10) + S.linha(0, 0, 0, 10) +
        S.poli([[-3.4, 8.5], [-4.4, 10], [-3.4, 11.5]]) + S.poli([[3.4, 8.5], [4.4, 10], [3.4, 11.5]]) + S.circ(xb, 10, 1.03) + S.circ(0, 10, 0.55, 'f');
    },
  });

  B.registrar({
    id: 'duplaPressao', familia: 'bloqueio', prefixo: '1V',
    caixa: () => [-10, 0, 20, 20],
    portas: () => [{ id: 'A', x: 0, y: 0, dir: 'n', rotulo: '2' }, { id: 'X', x: -10, y: 10, dir: 'o', rotulo: '1' }, { id: 'Y', x: 10, y: 10, dir: 'l', rotulo: '1' }],
    // E (simultaneidade): caixa com dois traços curtos junto à saída 2 (em cima e embaixo) e a barra dupla do êmbolo no meio; na simulação
    // o êmbolo vai para o lado da entrada sem pressão e a fecha com um tampão cheio encostado na parede (dá para ver que o ar está
    // bloqueado); com as duas pressurizadas fica no centro e a saída 2 passa
    desenhar(c, estado) {
      const lado = estado && estado.lado ? estado.lado : 0, d = lado * 1.6;
      const tampao = lado ? S.ret(lado > 0 ? 4.2 : -5, 7.6, 0.8, 4.8, 'f') : '';
      return tampao + S.ret(-5, 6.5, 10, 7) + S.linha(-10, 10, -5, 10) + S.linha(5, 10, 10, 10) + S.linha(0, 0, 0, 6.5) +
        S.linha(-1.4, 6.5, -1.4, 8.3) + S.linha(1.4, 6.5, 1.4, 8.3) + S.linha(-1.4, 13.5, -1.4, 11.7) + S.linha(1.4, 13.5, 1.4, 11.7) +
        S.linha(-3 + d, 9.4, 3 + d, 9.4) + S.linha(-3 + d, 10.6, 3 + d, 10.6) + S.linha(-3 + d, 8.8, -3 + d, 11.2) + S.linha(3 + d, 8.8, 3 + d, 11.2);
    },
  });

  B.registrar({
    id: 'silenciador', familia: 'bloqueio', edicoes: ['P'],
    // norma (Tabela 5): retângulo com as marcas internas e o triângulo de escape na ponta
    caixa: () => [-2, 0, 4, 11],
    portas: () => [{ id: 'R', x: 0, y: 0, dir: 'n', rotulo: '' }],
    desenhar: () => S.linha(0, 0, 0, 2) + S.ret(-1.6, 2, 3.2, 5.5) + S.linha(-1.6, 3.8, -0.4, 3.8) + S.linha(1.6, 5.7, 0.4, 5.7) +
      S.linha(0, 7.5, 0, 8.2) + S.poli([[-1.3, 8.2], [1.3, 8.2], [0, 10.6]], true, 'b'),
  });

  /* ================= pressão ================= */

  B.registrar({
    id: 'alivio', familia: 'pressao', edicoes: ['H'], prefixo: '0V',
    // pilotagem interna (da entrada P) ou externa (conexão X): com T ligado ao circuito, é a válvula de sequência
    portas: (c) => {
      const p = [{ id: 'P', x: 0, y: 15, dir: 's' }, { id: 'T', x: 0, y: 0, dir: 'n' }];
      if (P(c, 'piloto') === 'externo') p.push({ id: 'X', x: -7.5, y: 7.5, dir: 'o' });
      return p;
    },
    desenhar(c) {
      const piloto = P(c, 'piloto') === 'externo'
        ? S.linha(-7.5, 7.5, -5, 7.5, 'tr')
        : S.linha(0, 13.7, -6.5, 13.7, 'tr') + S.linha(-6.5, 13.7, -6.5, 7.5, 'tr') + S.linha(-6.5, 7.5, -5, 7.5, 'tr');
      let d = S.linha(0, 15, 0, 12.5) + S.linha(0, 0, 0, 2.5) + S.ret(-5, 2.5, 10, 10) +
        S.seta(2, 11, 2, 4) + S.linha(5, 7.5, 6, 7.5) + S.mola(6, 7.5, 1, 4) + S.linha(7, 4, 9.5, 10.5) +
        piloto + S.triangulo(-5, 7.5, 0, 1.4, 1.4, true);
      // pré-operada: estágio piloto pequeno ao lado, ligado por linhas de pilotagem e dreno para T
      if (P(c, 'forma') === 'preOperada') {
        d += S.ret(11, 4.5, 6, 6) + S.seta(12.4, 9.5, 12.4, 5.5) + S.linha(17, 7.5, 17.6, 7.5) + S.mola(17.6, 7.5, 1, 2.4) +
          S.linha(5, 4, 11, 4, 'tr') + S.linha(14, 4.5, 14, 1.2, 'tr') + S.linha(14, 1.2, 0, 1.2, 'tr');
      }
      return d;
    },
    props: [
      { chave: 'forma', opcoes: ['direta', 'preOperada'], padrao: 'direta' },
      { chave: 'piloto', opcoes: ['interno', 'externo'], padrao: 'interno' },
      { chave: 'pressao', unidade: 'bar', min: 0, max: 400, padrao: 50 },
    ],
    caixa: (c) => (P(c, 'forma') === 'preOperada' ? [-7.5, 0, 27.5, 15] : [-7.5, 0, 17.5, 15]),
    config: [escolha('alivio', 'piloto', ['interno', 'externo']), escolha('alivio', 'forma', ['direta', 'preOperada'])],
  });
  B.predefinir({ id: 'sequencia', tipo: 'alivio', edicoes: ['H'], props: { piloto: 'externo', pressao: 30 } });

  B.registrar({
    id: 'redutora', familia: 'pressao', prefixo: '0V',
    // redutora de pressão de 2 vias: normalmente aberta; a pilotagem vem da saída A e fecha a passagem
    caixa: () => [-7.5, 0, 17.5, 15],
    portas: () => [{ id: 'P', x: 0, y: 15, dir: 's', rotuloP: '1' }, { id: 'A', x: 0, y: 0, dir: 'n', rotuloP: '2' }],
    desenhar(c) {
      return S.linha(0, 15, 0, 12.5) + S.linha(0, 0, 0, 2.5) + S.ret(-5, 2.5, 10, 10) +
        S.seta(0, 12.5, 0, 2.5) + S.linha(5, 7.5, 6, 7.5) + S.mola(6, 7.5, 1, 4) + (P(c, 'ajuste') === 'fixa' ? '' : S.linha(7, 4, 9.5, 10.5)) +
        S.linha(0, 1.3, -6.5, 1.3, 'tr') + S.linha(-6.5, 1.3, -6.5, 7.5, 'tr') + S.linha(-6.5, 7.5, -5, 7.5, 'tr') +
        S.triangulo(-5, 7.5, 0, 1.4, 1.4, true);
    },
    props: [
      { chave: 'ajuste', opcoes: ['ajustavel', 'fixa'], padrao: 'ajustavel' },
      { chave: 'pressao', unidade: 'bar', min: 0.1, max: 400, padrao: (e) => (e === 'P' ? 4 : 10) },
    ],
    config: [escolha('redutora', 'ajuste', ['ajustavel', 'fixa'])],
  });

  /* ================= atuadores ================= */

  /* cilindro: simples ação (retorno por mola) ou dupla ação; haste simples ou passante; amortecimento */
  const geoCil = (c) => ({
    mola: c.tipo === 'cilindroSA',
    passante: c.tipo !== 'cilindroSA' && P(c, 'haste') === 'passante',
    avancado: c.tipo === 'cilindroSA' && P(c, 'repouso') === 'avancado',
    amort: P(c, 'amortecimento') !== 'nenhum',
    regulavel: P(c, 'amortecimento') === 'ajustavel',
    ima: P(c, 'embolo') === 'magnetico',
  });
  const figuraCil = (c) => {
    const d = B.def(c.tipo);
    return { svg: d.desenhar(c), caixa: d.caixa(c) };
  };
  const comProp = (c, k, v) => Object.assign({}, c, { props: Object.assign({}, c.props, { [k]: v }) });
  /** Marcas de acionamento do cilindro: "S1=0; S2=180..200:rolete"
   *  (marca = início[..fim] em mm [: acionador desenhado na régua]) → [{rotulo, mm, fim, tipo}]. */
  B.ACIONADORES_MARCA = ['nenhum', 'rolete', 'gatilho', 'fimCurso', 'sensor'];
  B.lerMarcas = (txt) => {
    const r = [];
    const re = /([A-Za-z0-9._-]+)\s*=\s*(-?\d+(?:[.,]\d+)?)(?:\s*\.\.\s*(-?\d+(?:[.,]\d+)?))?(?:\s*:\s*([A-Za-z]+))?/g;
    let m;
    while ((m = re.exec(String(txt || '')))) {
      const mm = Number(m[2].replace(',', '.'));
      const fim = m[3] !== undefined ? Number(m[3].replace(',', '.')) : mm;
      r.push({ rotulo: m[1], mm: Math.min(mm, fim), fim: Math.max(mm, fim), tipo: B.ACIONADORES_MARCA.includes(m[4]) ? m[4] : 'nenhum' });
    }
    return r;
  };
  /** [{rotulo, mm, fim, tipo}] → texto da propriedade "marcas". */
  B.escreverMarcas = (lista) => lista.filter((k) => k.rotulo).map((k) => {
    const n = (v) => String(Math.round((Number(v) || 0) * 100) / 100);
    let s = k.rotulo + '=' + n(k.mm);
    if (k.fim !== undefined && Number(k.fim) !== Number(k.mm)) s += '..' + n(k.fim);
    if (k.tipo && k.tipo !== 'nenhum') s += ':' + k.tipo;
    return s;
  }).join('; ');
  /** Acionador de uma marca desenhado sobre a régua (x = posição; a régua fica em y = -2). */
  B.simboloMarca = (tipo, x) => {
    if (tipo === 'rolete') return S.circ(x, -3.1, 0.9) + S.circ(x, -3.1, 0.25, 'f') + S.linha(x, -4, x + 1.4, -5.8);
    // rolete escamoteável: rolete na ponta de um braço articulado (dobra com o traço curto)
    if (tipo === 'gatilho') return S.circ(x, -4.9, 0.9) + S.circ(x, -4.9, 0.25, 'f') + S.linha(x, -4, x - 0.9, -2.8) + S.linha(x - 0.9, -2.8, x, -2) + S.linha(x + 0.5, -2.6, x + 1.5, -3.4);
    if (tipo === 'fimCurso') return S.linha(x, -2, x, -3.8) + S.cam(`M${x - 0.9},-3.8 A0.9,0.9 0 0 1 ${x + 0.9},-3.8 Z`) + S.ret(x - 1.3, -5.9, 2.6, 1.2);
    if (tipo === 'sensor') return S.ret(x - 1.4, -5.8, 2.8, 2.8) + S.poli([[x, -5.4], [x + 1, -4.4], [x, -3.4], [x - 1, -4.4]], true);
    return S.linha(x, -3.2, x, -0.8);
  };
  const cilindro = (mola) => ({
    familia: 'atuadores', prefixo: '1A',
    caixa(c) {
      const g = geoCil(c);
      const marcas = B.lerMarcas(P(c, 'marcas')).length > 0;
      const x0 = g.passante ? -35 : 0, y0 = marcas ? -9 : g.regulavel ? -2 : 0;
      const x1 = g.avancado || marcas ? 80 : 45;
      return [x0, y0, x1 - x0, 12.5 - y0];
    },
    portas(c) {
      const g = geoCil(c);
      if (mola) return [{ id: 'A', x: g.avancado ? 37.5 : 2.5, y: 12.5, dir: 's' }];
      return [{ id: 'A', x: 2.5, y: 12.5, dir: 's' }, { id: 'B', x: 37.5, y: 12.5, dir: 's' }];
    },
    desenhar(c, estado) {
      const g = geoCil(c);
      const repouso = g.avancado ? 1 : 0;
      const pos = Math.max(0, Math.min(1, estado && estado.pos !== undefined ? estado.pos : repouso));
      const xp = (g.amort ? 3.6 : 2) + pos * (g.amort ? 31.8 : 35); // face esquerda do êmbolo
      // corpo, êmbolo (linha dupla; magnético = cheio) e haste (linha dupla)
      let s = S.ret(0, 0, 40, 10) + S.ret(xp, 0, 1.5, 10, g.ima ? 'f' : '');
      // trechos das conexões, para fora do corpo
      for (const p of this.portas(c)) s += S.linha(p.x, 10, p.x, 12.5);
      // mola em espiral em volta da haste: voltas de trás (antes da haste) e da frente (depois dela) dão profundidade
      const molaFrente = [];
      if (g.mola) {
        const m1 = g.avancado ? 0 : xp + 1.5, m2 = g.avancado ? xp : 40, na = 8, am = 4;
        const pm = [[m1, 5]];
        for (let i = 0; i < na; i++) pm.push([m1 + ((m2 - m1) * (i + 0.5)) / na, 5 + (i % 2 ? am : -am)]);
        pm.push([m2, 5]);
        for (let k = 0; k < pm.length - 1; k++) {
          const seg = S.linha(pm[k][0], pm[k][1], pm[k + 1][0], pm[k + 1][1]);
          if (k % 2) molaFrente.push(seg); else s += seg;
        }
      }
      if (g.amort) {
        // buchas de amortecimento dos dois lados do êmbolo; regulável = seta nas tampas
        s += S.ret(xp - 1.6, 3, 1.6, 4) + S.ret(xp + 1.5, 3, 1.6, 4);
        if (g.regulavel) s += S.seta(0.8, 3.2, 4.4, -2) + S.seta(35.6, 3.2, 39.2, -2);
      }
      // hastes por último, com fundo da folha: cobrem as paredes, a mola e as buchas que ela atravessa
      s += S.ret(xp + 1.5, 3.9, 40, 2.2, 'b');
      if (g.passante) s += S.ret(xp - 37, 3.9, 37, 2.2, 'b');
      s += molaFrente.join('');
      // régua de curso: marcas de acionamento na posição da ponta da haste (fins de curso S1…, roletes 1S1…)
      const marcas = B.lerMarcas(P(c, 'marcas'));
      if (marcas.length) {
        const curso = Number(P(c, 'curso')) || 200;
        const ponta = (f) => (g.amort ? 3.6 : 2) + f * (g.amort ? 31.8 : 35) + 41.5;
        s += S.linha(ponta(0), -2, ponta(1), -2, 'tr');
        for (const mk of marcas) {
          const x = ponta(Math.max(0, Math.min(1, mk.mm / curso)));
          const x2 = ponta(Math.max(0, Math.min(1, mk.fim / curso)));
          if (x2 - x > 0.2) s += S.ret(x, -2.5, x2 - x, 1, 'f'); // faixa de acionamento (início–fim)
          // nome do sensor dentro de um retângulo (como o nome do sensor da válvula)
          const ty = mk.tipo === 'nenhum' ? -5.8 : -8.4, lg = Math.max(4.6, String(mk.rotulo).length * 2.2 * 0.62 + 1.8);
          s += B.simboloMarca(mk.tipo, x) + S.ret(x - lg / 2, ty - 1.7, lg, 3.4) + S.texto(x, ty, mk.rotulo, 2.2);
          // círculo destacado sobre o símbolo da marca (verde quando o nome casa com uma válvula/sensor);
          // dois cliques nele abrem a aba Sensores, já na linha dessa marca
          const cy = { rolete: -3.1, gatilho: -4.9, fimCurso: -3.8, sensor: -4.4 }[mk.tipo] || -2;
          const nm = FW.util.esc(FW.norm(mk.rotulo));
          s += `<circle class="fw-realce" data-marca="${nm}" cx="${r2(x)}" cy="${cy}" r="1.3"/>` +
            `<circle class="fw-acion" data-sensores="1" data-marca="${nm}" cx="${r2(x)}" cy="${cy}" r="2.1"><title>${FW.util.esc(FW.t('dica.sensoresCilindro'))}</title></circle>`;
        }
      }
      return s;
    },
    props: [
      { chave: 'haste', opcoes: ['simples', 'passante'], padrao: 'simples' },
      { chave: 'repouso', opcoes: ['recuado', 'avancado'], padrao: 'recuado' },
      { chave: 'amortecimento', opcoes: ['nenhum', 'fixo', 'ajustavel'], padrao: 'nenhum' },
      { chave: 'embolo', opcoes: ['normal', 'magnetico'], padrao: 'normal' },
      { chave: 'curso', unidade: 'mm', min: 1, max: 5000, padrao: 100 },
      { chave: 'posInicial', unidade: 'mm', min: 0, max: 5000, padrao: 0 }, // posição do êmbolo ao iniciar a simulação
      { chave: 'diamPistao', unidade: 'mm', min: 1, max: 1000, padrao: (e) => (e === 'P' ? 20 : 16) },
      { chave: 'diamHaste', unidade: 'mm', min: 0, max: 1000, padrao: (e) => (e === 'P' ? 8 : 10) },
      { chave: 'carga', unidade: 'N', min: -100000, max: 100000, padrao: 0 },
      { chave: 'marcas', texto: true, padrao: '', quando: () => false }, // editadas na aba Marcas
      { chave: 'massa', unidade: 'kg', min: 0, max: 10000, padrao: 0 },
      { chave: 'atritoEstatico', unidade: '', min: 0, max: 2, padrao: 0 },
      { chave: 'atritoDinamico', unidade: '', min: 0, max: 2, padrao: 0 },
    ],
    config: [
      {
        chave: 'acao', atual: (c) => (c.tipo === 'cilindroSA' ? 'simples' : 'dupla'),
        opcoes: [['simples', 'cilindroSA'], ['dupla', 'cilindroDA']].map(([id, tipo]) => ({
          id, figura: (c) => figuraCil(Object.assign({}, c, { tipo })), aplicar: (r) => { r.tipo = tipo; },
        })),
      },
      {
        chave: 'repouso', atual: (c) => P(c, 'repouso'), quando: (c) => c.tipo === 'cilindroSA',
        opcoes: ['recuado', 'avancado'].map((id) => ({
          id, figura: (c) => figuraCil(comProp(c, 'repouso', id)), aplicar: (r) => { r.props.repouso = id; },
        })),
      },
      {
        chave: 'haste', atual: (c) => P(c, 'haste'), quando: (c) => c.tipo !== 'cilindroSA',
        opcoes: ['simples', 'passante'].map((id) => ({
          id, figura: (c) => figuraCil(comProp(c, 'haste', id)), aplicar: (r) => { r.props.haste = id; },
        })),
      },
      {
        chave: 'amortecimento', atual: (c) => P(c, 'amortecimento'),
        opcoes: ['nenhum', 'fixo', 'ajustavel'].map((id) => ({
          id, figura: (c) => figuraCil(comProp(c, 'amortecimento', id)), aplicar: (r) => { r.props.amortecimento = id; },
        })),
      },
      {
        chave: 'embolo', atual: (c) => P(c, 'embolo'),
        opcoes: ['normal', 'magnetico'].map((id) => ({
          id, figura: (c) => figuraCil(comProp(c, 'embolo', id)), aplicar: (r) => { r.props.embolo = id; },
        })),
      },
    ],
  });
  B.registrar(Object.assign({ id: 'cilindroDA' }, cilindro(false)));
  B.registrar(Object.assign({ id: 'cilindroSA' }, cilindro(true)));

  B.registrar({
    id: 'motor', familia: 'atuadores', prefixo: '1A',
    caixa: () => [-5, 0, 12.5, 15],
    portas: () => [{ id: 'A', x: 0, y: 15, dir: 's' }, { id: 'B', x: 0, y: 0, dir: 'n' }],
    desenhar: () => S.linha(0, 0, 0, 2.5) + S.maquina(0, 7.5, 5, ['entra-s', 'entra-n'], cheio()) + S.linha(0, 12.5, 0, 15) + S.eixo(5, 7.5, 1),
    props: [
      { chave: 'cilindrada', unidade: 'cm³', min: 0.1, max: 5000, padrao: 8.2, quando: () => FW.edicao === 'H' },
      { chave: 'torque', unidade: 'N·m', min: -1000, max: 1000, padrao: 0, quando: () => FW.edicao === 'H' },
    ],
  });

  B.registrar({
    id: 'cilindroTandem', familia: 'atuadores', edicoes: ['P', 'H'], prefixo: '1A',
    // dois cilindros em série na mesma haste (dobra a força)
    caixa: () => [0, 0, 85, 12.5],
    portas: () => [{ id: 'A', x: 2.5, y: 12.5, dir: 's' }, { id: 'B', x: 37.5, y: 12.5, dir: 's' }, { id: 'C', x: 42.5, y: 12.5, dir: 's' }, { id: 'D', x: 77.5, y: 12.5, dir: 's' }],
    desenhar(c, estado) {
      const pos = Math.max(0, Math.min(1, (estado && estado.pos) || 0));
      const xp = 2 + pos * 35;
      let d = S.ret(0, 0, 40, 10) + S.ret(40, 0, 40, 10) + S.ret(xp, 0, 1.5, 10) + S.ret(xp + 40, 0, 1.5, 10) +
        S.ret(xp + 1.5, 3.9, 38.5, 2.2) + S.ret(xp + 41.5, 3.9, 40, 2.2);
      for (const p of this.portas()) d += S.linha(p.x, 10, p.x, 12.5);
      return d;
    },
    props: [
      { chave: 'curso', unidade: 'mm', min: 1, max: 5000, padrao: 100 },
      { chave: 'diamPistao', unidade: 'mm', min: 1, max: 1000, padrao: (e) => (e === 'P' ? 20 : 16) },
    ],
  });

  B.registrar({
    id: 'cilindroDuplo', familia: 'atuadores', edicoes: ['P', 'H'], prefixo: '1A',
    // cilindro de múltiplas posições: dois cilindros em série com o mesmo êmbolo;
    // o da esquerda (meio curso, C1) empurra pela haste o da direita (curso todo, C2 avança / C3 recua) → 0, meio e fim
    caixa: () => [0, 0, 130, 12.5],
    portas: () => [{ id: 'C1', x: 2.5, y: 12.5, dir: 's', rotulo: '1' }, { id: 'C2', x: 32.5, y: 12.5, dir: 's', rotulo: '2' }, { id: 'C3', x: 77.5, y: 12.5, dir: 's', rotulo: '3' }],
    desenhar(c, estado) {
      const s = 44; // unidades de desenho para o curso todo
      const p2 = Math.max(0, Math.min(1, (estado && estado.pos) || 0));
      const p1 = Math.max(0, Math.min(0.5, (estado && estado.pos1) || 0));
      const xp1 = 3 + p1 * s, xp2 = 32.5 + p2 * s;
      let d = S.ret(0, 0, 28, 10) + S.ret(28, 0, 2, 10, 'f') + S.ret(30, 0, 50, 10);
      d += S.ret(xp1, 0, 1.5, 10, 'f') + S.ret(xp1 + 1.5, 4.2, 32.5 + p1 * s - xp1 - 1.5, 1.6); // êmbolo 1 e a haste que entra no 2
      d += S.ret(xp2, 0, 1.5, 10, 'f') + S.ret(xp2 + 1.5, 3.9, 48.5, 2.2); // êmbolo 2 e a haste de saída
      for (const p of this.portas()) d += S.linha(p.x, 10, p.x, 12.5);
      return d;
    },
    props: [
      { chave: 'curso', unidade: 'mm', min: 2, max: 2000, padrao: 100 },
      { chave: 'diamPistao', unidade: 'mm', min: 5, max: 320, padrao: 20 },
      { chave: 'diamHaste', unidade: 'mm', min: 2, max: 200, padrao: 8 },
      { chave: 'carga', unidade: 'N', min: -100000, max: 100000, padrao: 0 },
      { chave: 'marcas', padrao: '', quando: () => false },
    ],
  });

  B.registrar({
    id: 'cilindroSemHaste', familia: 'atuadores', edicoes: ['P'], prefixo: '1A',
    // êmbolo ligado a um carro externo, sem haste
    caixa: () => [-2.5, -4, 45, 16.5],
    portas: () => [{ id: 'A', x: 2.5, y: 12.5, dir: 's' }, { id: 'B', x: 37.5, y: 12.5, dir: 's' }],
    desenhar(c, estado) {
      const pos = Math.max(0, Math.min(1, (estado && estado.pos) || 0));
      const xc = 13 + pos * 14;
      let d = S.ret(0, 0, 40, 10) + S.ret(xc - 3, 1.5, 6, 7) + S.ret(xc - 1.5, 2.2, 3, 2.5) + S.ret(xc - 1.5, 5.3, 3, 2.5) +
        S.ret(xc - 4, -4, 8, 4) + S.linha(3, 5, xc - 3, 5) + S.linha(xc + 3, 5, 37, 5) + S.linha(3, 3.5, 3, 6.5) + S.linha(37, 3.5, 37, 6.5);
      const f = P(c, 'forma');
      // acoplamento: mecânico = duas hastes do êmbolo ao carro; magnético = sem ligação física (tracejado)
      if (f === 'magnetico') d += S.linha(xc - 1, -4, xc - 1, 1.5, 'tr') + S.linha(xc + 1, -4, xc + 1, 1.5, 'tr');
      else d += S.linha(xc - 1, -4, xc - 1, 1.5) + S.linha(xc + 1, -4, xc + 1, 1.5);
      if (f === 'amortecido') d += S.ret(0.8, 3, 2.2, 4) + S.ret(37, 3, 2.2, 4) + S.seta(-1.5, 9, 4, 1.5) + S.seta(36, 9, 41.5, 1.5);
      for (const p of this.portas(c)) d += S.linha(p.x, 10, p.x, 12.5);
      return d;
    },
    props: [
      { chave: 'forma', opcoes: ['mecanico', 'magnetico', 'amortecido'], padrao: 'mecanico' },
      { chave: 'curso', unidade: 'mm', min: 1, max: 5000, padrao: 100 },
      { chave: 'diamPistao', unidade: 'mm', min: 1, max: 1000, padrao: 16 },
    ],
    config: [opcoesFig('cilindroSemHaste', 'forma', ['mecanico', 'magnetico', 'amortecido'])],
  });

  B.registrar({
    id: 'oscilador', familia: 'atuadores', prefixo: '1A',
    // atuador rotativo de giro limitado: meio círculo com os dois triângulos de entrada e o eixo
    caixa: () => [-7.5, -7.5, 18, 15],
    portas: () => [{ id: 'A', x: -7.5, y: -2.5, dir: 'o' }, { id: 'B', x: -7.5, y: 2.5, dir: 'o' }],
    desenhar: () => S.cam('M0,-5 A5,5 0 0 1 0,5 Z') + S.linha(-7.5, -2.5, 0, -2.5) + S.linha(-7.5, 2.5, 0, 2.5) +
      S.triangulo(1.8, -2.5, 0, 1.8, 2, cheio()) + S.triangulo(1.8, 2.5, 0, 1.8, 2, cheio()) + S.eixo(5, 0, 1),
    props: [
      { chave: 'anguloGiro', unidade: '°', min: 1, max: 360, padrao: 180 },
      { chave: 'cilindrada', unidade: 'cm³', min: 0.1, max: 5000, padrao: 100 },
      { chave: 'torque', unidade: 'N·m', min: -1000, max: 1000, padrao: 0 },
    ],
  });

  B.registrar({
    id: 'acumulador', familia: 'pressao', prefixo: '0Z',
    // norma (Tabela 5): acumulador (genérico) = cápsula de cantos arredondados, conexão embaixo
    caixa: (c) => (P(c, 'conexoes') === '2' ? [-3.5, -15, 7, 15] : [-3.5, -12.5, 7, 12.5]),
    portas: (c) => (P(c, 'conexoes') === '2'
      ? [{ id: 'P', x: 0, y: 0, dir: 's', rotuloP: '1' }, { id: 'B', x: 0, y: -15, dir: 'n', rotuloP: '2' }]
      : [{ id: 'P', x: 0, y: 0, dir: 's' }]),
    desenhar: (c, estado) => S.linha(0, 0, 0, -2.5) + S.cam('M-3,-5.5 A3,3 0 0 0 3,-5.5 V-9.5 A3,3 0 0 0 -3,-9.5 Z') +
      (P(c, 'conexoes') === '2' ? S.linha(0, -12.5, 0, -15) : '') +
      // na simulação (reservatório de ar) a pressão aparece dentro do reservatório e a quantidade de ar armazenado ao lado
      (estado && estado.bar !== undefined ? S.texto(0, -7.5, FW.util.num(FW.unidades.mostrar(estado.bar, 'bar'), estado.bar < 10 ? 2 : 1), 1.9) : ''),
    config: [opcoesFig('acumulador', 'conexoes', ['1', '2'])],
    props: [
      { chave: 'conexoes', opcoes: ['1', '2'], padrao: '1' },
      { chave: 'volume', unidade: 'l', min: 0.01, max: 100, padrao: (e) => (e === 'P' ? 1 : 0.32) },
      { chave: 'preCarga', unidade: 'bar', min: 0, max: 400, padrao: 10, quando: () => FW.edicao === 'H' },
    ],
  });

  B.registrar({
    id: 'conversor', familia: 'pressao', prefixo: '0Z',
    // norma (Tabela 5): conversor do meio de pressão (pneumático para hidráulico)
    caixa: () => [-7.5, -10, 15, 12.5],
    portas: () => [{ id: 'P', x: -5, y: 2.5, dir: 's', rotulo: '' }, { id: 'A', x: 5, y: 2.5, dir: 's', rotulo: '' }],
    desenhar: () => S.ret(-7.5, -10, 15, 10) + S.linha(0, -10, 0, 0) + S.linha(-5, 0, -5, 2.5) + S.linha(5, 0, 5, 2.5) +
      S.triangulo(-5, 0.3, -90, 1.8, 2.2, false) + S.triangulo(5, 2.3, 90, 1.8, 2.2, true),
  });

  B.registrar({
    id: 'engate', familia: 'conexoes',
    // norma (Tabela 5): engate rápido desconectado, conectado ou com válvula de retenção
    caixa: () => [-7.5, -2.5, 15, 5],
    portas: () => [{ id: 'A', x: -7.5, y: 0, dir: 'o', rotulo: '' }, { id: 'B', x: 7.5, y: 0, dir: 'l', rotulo: '' }],
    desenhar(c) {
      const e = P(c, 'estado');
      const ponta = (x0, s) => S.linha(x0, 0, x0 + s * 6, 0) + S.poli([[x0 + s * 4.3, -1.6], [x0 + s * 6, 0], [x0 + s * 4.3, 1.6]]);
      if (e === 'retencao') {
        return S.linha(-7.5, 0, -3.6, 0) + S.linha(3.6, 0, 7.5, 0) + S.circ(-2.1, 0, 1.3) + S.circ(2.1, 0, 1.3) +
          S.poli([[-0.6, -1.5], [-0.6, 1.5]]) + S.poli([[0.6, -1.5], [0.6, 1.5]]);
      }
      // conectado: as duas pontas se encontram no centro; desconectado: pontas afastadas com as duas tampas
      if (e === 'conectado') {
        return S.linha(-7.5, 0, 7.5, 0) + S.poli([[-2, -1.6], [-0.3, 0], [-2, 1.6]]) + S.poli([[2, -1.6], [0.3, 0], [2, 1.6]]);
      }
      return ponta(-7.5, 1) + S.linha(-0.5, -1.8, -0.5, 1.8) + S.linha(0.5, -1.8, 0.5, 1.8) +
        S.linha(7.5, 0, 1.5, 0) + S.poli([[3.2, -1.6], [1.5, 0], [3.2, 1.6]]);
    },
    props: [{ chave: 'estado', opcoes: ['desconectado', 'conectado', 'retencao'], padrao: 'conectado' }],
    config: [{
      chave: 'estado', atual: (c) => P(c, 'estado'),
      opcoes: ['desconectado', 'conectado', 'retencao'].map((id) => ({
        id,
        figura: (c) => { const d = B.def('engate'); const k = Object.assign({}, c, { props: { estado: id } }); return { svg: d.desenhar(k), caixa: d.caixa(k) }; },
        aplicar: (r) => { r.props.estado = id; },
      })),
    }],
  });

  /* ================= medição ================= */

  B.registrar({
    id: 'manometro', familia: 'medicao',
    caixa: () => [-4, -10, 8, 10],
    portas: () => [{ id: 'P', x: 0, y: 0, dir: 's' }],
    desenhar(c, estado) {
      // o ponto cheio na base é a junção com a linha: o manômetro sempre vai ligado a uma linha
      const junta = S.circ(0, 0, 0.6, 'f');
      if (!estado || estado.p === undefined) return S.linha(0, 0, 0, -2.5) + S.circ(0, -6, 3.5) + S.seta(-2.2, -3.8, 2.2, -8.2) + junta;
      // na simulação o ponteiro gira de -135° (zero) a +135° (fundo de escala)
      const f = Math.max(0, Math.min(1, estado.p / (estado.escala || 1)));
      const a = ((-225 + f * 270) * Math.PI) / 180;
      return S.linha(0, 0, 0, -2.5) + S.circ(0, -6, 3.5) + S.seta(-Math.cos(a) * 1.2, -6 - Math.sin(a) * 1.2, Math.cos(a) * 2.8, -6 + Math.sin(a) * 2.8) + junta;
    },
  });

  B.registrar({
    id: 'medidorVazao', familia: 'medicao',
    // medidor de vazão: círculo atravessado pela linha, com a seta de instrumento
    caixa: () => [-4, 0, 8, 15],
    portas: () => [{ id: 'B', x: 0, y: 0, dir: 'n', rotuloP: '2' }, { id: 'A', x: 0, y: 15, dir: 's', rotuloP: '1' }],
    caixa: (c) => (P(c, 'forma') === 'motor' ? [-5, 0, 17.5, 15] : [-4, 0, 8, 15]),
    desenhar: (c) => (P(c, 'forma') === 'motor'
      // motor hidráulico com o tacômetro no eixo
      ? S.linha(0, 0, 0, 2.5) + S.maquina(0, 7.5, 5, ['entra-s'], cheio()) + S.linha(0, 12.5, 0, 15) + S.eixo(5, 7.5, 1) +
        S.circ(10, 7.5, 2.5) + S.seta(8.6, 8.9, 11.4, 6.1)
      : S.linha(0, 0, 0, 4) + S.linha(0, 11, 0, 15) + S.circ(0, 7.5, 3.5) + S.linha(0, 4, 0, 11) + S.seta(-2.4, 9.9, 2.4, 5.1)),
    props: [{ chave: 'forma', opcoes: ['turbina', 'motor'], padrao: 'turbina' }],
    config: [opcoesFig('medidorVazao', 'forma', ['turbina', 'motor'], { quando: () => FW.edicao === 'H' })],
  });

  /* ================= conexões ================= */

  B.registrar({
    id: 'juncao', familia: 'conexoes',
    caixa: () => [-1, -1, 2, 2],
    portas: () => [{ id: 'J', x: 0, y: 0, dir: '', rotulo: '' }],
    desenhar: () => S.circ(0, 0, 0.7, 'f'),
  });
})();
