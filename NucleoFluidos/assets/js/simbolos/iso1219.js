/* Símbolos ISO 1219-1: primitivas SVG em milímetros.
 *
 * Tudo é desenhado em coordenadas locais do componente (mm), com o traço em currentColor:
 * a interface troca a cor do grupo para mostrar seleção. Classe "f" = preenchido.
 * Desenhos próprios, feitos a partir da norma.
 */
(function () {
  'use strict';
  const FW = window.FW;

  const r2 = (v) => Math.round(v * 1000) / 1000;
  const pts = (lista) => lista.map((p) => r2(p[0]) + ',' + r2(p[1])).join(' ');

  const S = (FW.sym = {
    Q: 10, // lado do quadrado de válvula (mm)
    TRACO: 0.3, // espessura do traço do símbolo (mm)

    linha(x1, y1, x2, y2, cls) {
      return `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}"${cls ? ` class="${cls}"` : ''}/>`;
    },
    poli(lista, fechado, cls) {
      const tag = fechado ? 'polygon' : 'polyline';
      return `<${tag} points="${pts(lista)}"${cls ? ` class="${cls}"` : ''}/>`;
    },
    ret(x, y, w, h, cls) {
      return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}"${cls ? ` class="${cls}"` : ''}/>`;
    },
    circ(cx, cy, r, cls) {
      return `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}"${cls ? ` class="${cls}"` : ''}/>`;
    },
    /** Texto curto dentro do símbolo (marcas como +24V, K1, Y1), centrado em (x, y) por padrão. */
    texto(x, y, txt, tam, ancora) {
      return `<text class="tx" x="${r2(x)}" y="${r2(y)}" font-size="${tam || 2.4}" text-anchor="${ancora || 'middle'}" dominant-baseline="central">${FW.util.esc(String(txt))}</text>`;
    },
    cam(d, cls) {
      return `<path d="${d}"${cls ? ` class="${cls}"` : ''}/>`;
    },

    /** Triângulo com a ponta em (x, y), apontando no ângulo ang (graus; 0 = para a direita). */
    triangulo(x, y, ang, comp, larg, cheio) {
      const a = (ang * Math.PI) / 180;
      const ux = Math.cos(a), uy = Math.sin(a);
      const bx = x - ux * comp, by = y - uy * comp;
      const nx = -uy * larg / 2, ny = ux * larg / 2;
      return S.poli([[x, y], [bx + nx, by + ny], [bx - nx, by - ny]], true, cheio ? 'f' : 'b');
    },

    /** Linha com ponta de seta cheia no fim (fluxo dentro do quadrado). */
    seta(x1, y1, x2, y2) {
      const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      const comp = 1.7;
      const L = Math.hypot(x2 - x1, y2 - y1);
      const ex = x2 - ((x2 - x1) / L) * comp * 0.6, ey = y2 - ((y2 - y1) / L) * comp * 0.6;
      return S.linha(x1, y1, ex, ey) + S.triangulo(x2, y2, ang, comp, 1.2, true);
    },

    /** Bloqueio (⊥) numa porta da borda do quadrado; sentido = +1 entra para baixo, -1 para cima. */
    bloqueio(x, y, sentido, meia) {
      const p = y + sentido * 2.2, m = meia || 1.2; // meia largura do traço (menor nas válvulas de 6 e 8 vias)
      return S.linha(x, y, x, p) + S.linha(x - m, p, x + m, p);
    },

    /** Seta inclinada de "ajustável" atravessando um símbolo centrado em (cx, cy): sai embaixo à direita, ponta em cima à esquerda. */
    ajustavel(cx, cy, tam) {
      const t = tam || 4;
      return S.seta(cx + 1.15 * t, cy + 0.72 * t, cx - 1.15 * t, cy - 0.72 * t);
    },

    /** Mola em zigue-zague saindo de (x, y) no sentido lado (-1 esquerda, +1 direita), largura w. */
    mola(x, y, lado, w) {
      const L = w || 7.5;
      const n = 6;
      const lista = [[x, y]];
      for (let i = 0; i < n; i++) {
        const px = x + lado * (0.6 + ((L - 0.6) * (i + 0.5)) / n);
        lista.push([px, y + (i % 2 ? 2 : -2)]);
      }
      lista.push([x + lado * L, y]);
      return S.poli(lista);
    },

    /** Mola na vertical (dentro de cilindro ou em válvula de pressão), de (x,y1) a (x,y2). */
    molaH(x1, x2, y, amp) {
      const n = 8, a = amp || 2.5;
      const lista = [[x1, y]];
      for (let i = 0; i < n; i++) lista.push([x1 + ((x2 - x1) * (i + 0.5)) / n, y + (i % 2 ? a : -a)]);
      lista.push([x2, y]);
      return S.poli(lista);
    },

    /* ---------- acionamentos de válvula ----------
     * Medidos na Tabela 4 do resumo de simbologia (ABNT NBR 8896 / DIN 24300 / ISO 1219), com Q = 10 mm
     * (y = 0 no alto do quadrado, y = 10 embaixo; d = distância para fora da borda do quadrado):
     *   musculares, rolete, motor e piloto: presos por haste dupla perto do meio da altura;
     *   genérico: haste dupla mais aberta e placa descendo até a base;
     *   came: rente à base; solenoide e acionamentos servopilotados: caixa pequena encostada embaixo.
     * A conexão de pilotagem fica em y = 5 (na grade de 2,5 mm).
     * ax = borda externa do quadrado; s = -1 (lado esquerdo) ou +1 (lado direito).
     */
    ACIONAMENTOS: ['nenhum', 'muscular', 'botao', 'botaoTrava', 'alavanca', 'alavancaTrava', 'pedal', 'came', 'rolete', 'gatilho', 'roleteServo',
      'solenoide', 'solenoideProporcional', 'solenoidePilotado', 'motorEletrico', 'motorPassos', 'piloto', 'servopiloto'],
    EIXO: 7.5, // altura da conexão de pilotagem (linha do piloto e círculo do solenoide)

    /** Um lado pode somar acionamentos em sequência, da válvula para fora ("solenoide+piloto" = servopilotada).
     *  'solenoidePilotado' é só o apelido de 'solenoide+piloto'. */
    partes(tipo) {
      const t = tipo === 'solenoidePilotado' ? 'solenoide+piloto' : String(tipo || 'nenhum');
      return t.split('+').filter((p) => p && p !== 'nenhum');
    },

    acionamento(tipo, ax, s, cheio) {
      const partes = S.partes(tipo);
      if (partes.length < 2) return S.acionamentoUnico(partes[0] || 'nenhum', ax, s, cheio, 0);
      let svg = '', off = 0, ini = 0, piloto, w = 0;
      for (const p of partes) {
        const a = S.acionamentoUnico(p, ax + s * off, s, cheio, ini);
        svg += a.svg;
        if (a.piloto !== undefined) piloto = a.piloto;
        w = off + a.w;
        off += a.ancora || a.w;
        ini = a.raio || 0;
      }
      return piloto === undefined ? { svg, w } : { svg, w, piloto };
    },

    /** Um acionamento só. ini = raio do círculo do acionamento anterior (a linha começa na borda dele). */
    acionamentoUnico(tipo, ax, s, cheio, ini) {
      const x = (d) => ax + s * d;
      const sw = s > 0 ? 1 : 0;
      const haste = (y1, y2, L, d0) => S.linha(x(d0 || 0), y1, x(L), y1) + S.linha(x(d0 || 0), y2, x(L), y2);
      const caixa = (d1, d2, y1, y2) => S.ret(Math.min(x(d1), x(d2)), y1, Math.abs(d2 - d1), y2 - y1);
      // cabeça de botão: meia-lua com o lado reto voltado para a válvula
      const cabeca = (d, cy, r) => S.cam(`M${r2(x(d))},${r2(cy - r)} A${r},${r} 0 0 ${sw} ${r2(x(d))},${r2(cy + r)} Z`);
      const rolete = (d, cy, r) => S.circ(x(d), cy, r) + S.circ(x(d), cy, r * 0.28, 'f');
      // solenoide (desenho do Lucas, 19/11/2026): caixa 7,5 × 5 mm colada na válvula, "/" de ponta a ponta e o círculo (r 0,85)
      // centrado na borda de fora; o círculo é o ponto clicável da marca (Y1…)
      const caixaSolenoide = () => caixa(0, 7.5, 5, 10) + S.linha(x(5.05), 10, x(2.6), 5) + S.circ(x(7.5), 7.5, 0.85);
      const triPiloto = (dPonta, cy, comp, larg) => S.triangulo(x(dPonta), cy, s > 0 ? 180 : 0, comp, larg, cheio);
      switch (tipo) {
        case 'muscular': // genérico: haste dupla aberta e placa até a base
          return { svg: haste(5.1, 8.7, 5) + S.linha(x(5), 3.3, x(5), 10), w: 5.5 };
        case 'botao': // botão: haste dupla curta e cabeça em meia-lua
          return { svg: haste(4.6, 6, 2.6) + S.linha(x(2.6), 3.4, x(2.6), 7.2) + cabeca(2.6, 5.3, 1.9), w: 4.8 };
        case 'botaoTrava': { // botão com trava: haste longa com os entalhes da trava e o trinco
          const y1 = 5.2, y2 = 8.4;
          const entalhe = [[x(0), y1], [x(2.6), y1], [x(3), y1 + 1], [x(3.6), y1 + 1], [x(4), y1], [x(4.6), y1], [x(5), y1 + 1], [x(5.6), y1 + 1], [x(6), y1], [x(8.4), y1]];
          return {
            svg: S.poli(entalhe) + S.linha(x(0), y2, x(8.4), y2) + S.linha(x(4.3), 3.2, x(4.3), 6.6) +
              S.linha(x(8.4), 3.8, x(8.4), 9.8) + cabeca(8.4, 6.8, 3),
            w: 11.6,
          };
        }
        case 'alavanca': // alavanca: haste dupla no meio e braço inclinado com a esfera em cima
          return { svg: haste(4.3, 5.7, 6) + S.linha(x(7.4), 9.6, x(4.1), 1.5) + S.circ(x(3.75), 0.25, 1.4), w: 7.6 };
        case 'alavancaTrava': { // alavanca com trava: haste com os entalhes e o trinco, braço inclinado com a esfera
          const y1 = 4.3, y2 = 5.7, e = 0.7;
          const entalhe = [[x(0), y1], [x(1.4), y1], [x(1.8), y1 - e], [x(2.4), y1 - e], [x(2.8), y1], [x(3.4), y1], [x(3.8), y1 - e], [x(4.4), y1 - e], [x(4.8), y1], [x(8.6), y1]];
          return {
            svg: S.poli(entalhe) + S.linha(x(0), y2, x(8.6), y2) + S.linha(x(3.1), y1 + 0.4, x(3.1), 7.6) +
              S.linha(x(10), 9.6, x(6.7), 1.5) + S.circ(x(6.35), 0.25, 1.4),
            w: 10.2,
          };
        }
        case 'pedal': // pedal: haste dupla no meio e pedal inclinado com a ponta dobrada
          return { svg: haste(4.3, 5.7, 6) + S.poli([[x(7.4), 9.6], [x(4.2), 1.4], [x(5.6), 0.6]]), w: 7.6 };
        case 'came': // came ou apalpador: haste rente à base com a ponta arredondada
          return {
            svg: S.linha(x(0), 6.2, x(3), 6.2) + S.linha(x(0), 10, x(3), 10) + S.cam(`M${r2(x(3))},6.2 A1.9,1.9 0 0 ${sw} ${r2(x(3))},10`),
            w: 5,
          };
        case 'rolete': // rolete: haste dupla curta no meio e o rolete com o centro marcado
          return { svg: haste(4.55, 5.65, 3.1) + rolete(4.35, 5.1, 1.25), w: 5.7 };
        case 'gatilho': { // rolete escamoteável:
          // haste larga embaixo até a articulação; braço subindo inclinado até o rolete de três círculos
          const p0 = [6.5, 7.5], r0 = 1.3, p1 = [11.3, 2.7], r1 = 1.65; // (d, y): articulação e rolete
          const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          const n = [-(p1[1] - p0[1]) / L, (p1[0] - p0[0]) / L]; // normal ao braço
          const lado = (k) => S.linha(x(p0[0] + k * n[0] * r0), p0[1] + k * n[1] * r0, x(p1[0] + k * n[0] * r1), p1[1] + k * n[1] * r1);
          return {
            svg: haste(p0[1] - r0, p0[1] + r0, p0[0]) + lado(1) + lado(-1) + S.circ(x(p0[0]), p0[1], r0) +
              S.circ(x(p1[0]), p1[1], r1) + S.circ(x(p1[0]), p1[1], 0.8) + S.circ(x(p1[0]), p1[1], 0.4),
            w: 13,
          };
        }
        case 'solenoide': // solenoide: caixa colada na válvula, diagonal de ponta a ponta e círculo da marca na borda de fora
          return { svg: caixaSolenoide(), w: 8.4, ancora: 7.5, raio: 0.85 };
        case 'solenoideProporcional': // bobina proporcional: a mesma caixa atravessada pela seta de regulagem
          return { svg: caixaSolenoide() + S.seta(x(2.2), 12.2, x(5.6), 4.2), w: 8.4, ancora: 7.5, raio: 0.85 };
        case 'motorEletrico': // motor elétrico reversível: círculo com M e haste dupla curta
          return { svg: haste(5, 6, 1.8) + S.circ(x(4.2), 5.5, 2.4) + S.letraM(x(4.2), 5.5, 2.1), w: 6.6 };
        case 'motorPassos': // motor de passos: círculo com o pulso
          return {
            svg: haste(5, 6, 1.8) + S.circ(x(4.2), 5.5, 2.4) +
              S.poli([[x(3), 6.4], [x(3), 4.6], [x(3.8), 4.6], [x(3.8), 6.4], [x(4.6), 6.4], [x(4.6), 4.6], [x(5.4), 4.6], [x(5.4), 6.4]]),
            w: 6.6,
          };
        case 'piloto': // piloto (desenho do Lucas): linha, triângulo vazado apontando para a válvula, linha curta e círculo (r 0,95, a 7,5 mm: conexão na grade de 2,5)
          return {
            svg: S.linha(x(ini || 0), 7.5, x(2.9), 7.5) + triPiloto(2.9, 7.5, 2.5, 2.7) + S.linha(x(5.4), 7.5, x(6.55), 7.5) + S.circ(x(7.5), 7.5, 0.95),
            w: 8.5, ancora: 7.5, raio: 0.95, piloto: x(7.5),
          };
        case 'servopiloto': // servopiloto: caixa embaixo com o triângulo e a linha tracejada do piloto interno
          return { svg: caixa(0.6, 3.9, 5.6, 10) + triPiloto(1, 7.8, 2.4, 2.8) + S.linha(x(3.9), 7.8, x(7.5), 7.8, 'tr'), w: 7.5 };
        case 'roleteServo': // rolete servopilotado: caixa embaixo com o triângulo e o rolete grande
          return { svg: caixa(0, 7.1, 5.1, 10) + triPiloto(1.6, 7.55, 1.8, 2) + S.circ(x(10.3), 7.6, 3.2) + S.circ(x(10.3), 7.6, 1.4, 'f'), w: 13.5 };
        default:
          return { svg: '', w: 0 };
      }
    },

    /** Mola de retorno: zigue-zague de 5 mm saindo da borda, numa faixa de meia altura a partir de y0. */
    molaValvula(ax, s, y0) {
      const pts = [];
      for (let i = 0; i <= 7; i++) pts.push([ax + s * i * 0.7, y0 + (i % 2 ? 0.6 : 4.4)]);
      return S.poli(pts);
    },

    /** Um lado da válvula: {tipo, mola} (aceita também o texto antigo 'mola' e nomes antigos). */
    ladoValvula(l, ax, s, cheio) {
      if (typeof l === 'string') l = l === 'mola' ? { tipo: 'nenhum', mola: true } : { tipo: l, mola: false };
      const a = S.acionamento(l.tipo, ax, s, cheio);
      let svg = a.svg, w = a.w;
      if (l.mola) {
        svg += S.molaValvula(ax, s, a.w ? 0 : S.Q / 2);
        w = Math.max(w, 5);
      }
      return { svg, w, tipo: l.tipo, piloto: a.piloto === undefined ? null : a.piloto };
    },

    /** Só o acionamento (sem mola), para as figuras de escolha da janela da válvula. */
    figuraAcionamento(tipo, s, cheio) {
      const a = S.acionamento(tipo, 0, s, cheio);
      const w = Math.max(a.w, 3);
      // pedaço do quadrado da válvula, para dar a referência de posição
      const q = S.poli([[-s * 3, 0], [0, 0], [0, S.Q], [-s * 3, S.Q]]);
      const x0 = s > 0 ? -3.5 : -w - 0.5;
      return { svg: q + a.svg, caixa: [x0, -1.8, w + 4, S.Q + 4.2] }; // alavanca, gatilho e proporcional passam um pouco do quadrado
    },

    /* ---------- válvula direcional configurável ---------- */

    /** Largura do quadrado: a norma desenha todas as posições com quadrados iguais (inclusive 5/2). */
    // exceção: a 8 vias precisa de 12,5 mm para as quatro conexões ficarem na grade de 2,5 mm
    larguraQuadro: (vias) => (Number(vias) === 8 ? 12.5 : 10),

    /** Posição (x) de cada conexão dentro de um quadrado, por número de vias. */
    PORTAS_VALVULA: {
      2: { cima: { A: 5 }, baixo: { P: 5 } },
      3: { cima: { A: 2.5 }, baixo: { P: 2.5, T: 7.5 } },
      4: { cima: { A: 2.5, B: 7.5 }, baixo: { P: 2.5, T: 7.5 } },
      5: { cima: { A: 2.5, B: 7.5 }, baixo: { S: 2.5, P: 5, R: 7.5 } }, // 4=A, 2=B; 5=S, 1=P, 3=R (Tabela 2)
      // 6 e 8 vias: metade embaixo (1…), metade em cima
      6: { cima: { C4: 2.5, C5: 5, C6: 7.5 }, baixo: { C1: 2.5, C2: 5, C3: 7.5 } },
      8: { cima: { C5: 2.5, C6: 5, C7: 7.5, C8: 10 }, baixo: { C1: 2.5, C2: 5, C3: 7.5, C4: 10 } },
    },
    TRECHO: 2.5, // trecho de linha das conexões para fora do quadrado

    /**
     * Quadros de cada posição, da esquerda para a direita, e o índice da posição normal.
     * Elementos: ['s', de, para] seta · ['b', porta] bloqueio · ['l', [[x,y]...]] canal sem seta · ['p', x, y] ponto de união.
     */
    quadrosValvula(cfg) {
      const v = cfg.vias, Q = S.Q;
      const pares = {
        abre2: [['s', 'P', 'A']],
        fecha2: [['b', 'P'], ['b', 'A']],
        pressao3: [['s', 'P', 'A'], ['b', 'T']],
        escape3: [['s', 'A', 'T'], ['b', 'P']],
        paralelo4: [['s', 'P', 'A'], ['s', 'B', 'T']],
        cruzado4: [['s', 'P', 'B'], ['s', 'A', 'T']],
        paralelo5: [['s', 'P', 'A'], ['s', 'B', 'R'], ['b', 'S']],
        cruzado5: [['s', 'P', 'B'], ['s', 'A', 'S'], ['b', 'R']],
        fechado3: [['b', 'P'], ['b', 'A'], ['b', 'T']],
      };
      const centros4 = {
        fechado: [['b', 'P'], ['b', 'T'], ['b', 'A'], ['b', 'B']],
        tandem: [['l', [[2.5, Q], [2.5, Q * 0.62], [7.5, Q * 0.62], [7.5, Q]]], ['b', 'A'], ['b', 'B']],
        aberto: [['l', [[2.5, 0], [2.5, Q], ]], ['l', [[7.5, 0], [7.5, Q]]], ['l', [[2.5, Q / 2], [7.5, Q / 2]]], ['p', 2.5, Q / 2], ['p', 7.5, Q / 2]],
        flutuante: [['l', [[2.5, 0], [2.5, Q * 0.55], [7.5, Q * 0.55]]], ['l', [[7.5, 0], [7.5, Q]]], ['p', 7.5, Q * 0.55], ['b', 'P']],
      };
      const centros5 = {
        fechado: [['b', 'P'], ['b', 'R'], ['b', 'S'], ['b', 'A'], ['b', 'B']],
        exaustao: [['l', [[2.5, 0], [2.5, Q]]], ['l', [[7.5, 0], [7.5, Q]]], ['b', 'P']],
        pressao: [['l', [[5, Q], [5, Q / 2]]], ['l', [[2.5, 0], [2.5, Q / 2], [7.5, Q / 2], [7.5, 0]]], ['p', 5, Q / 2], ['b', 'R'], ['b', 'S']],
      };
      // vias ligadas entre si em cada quadro (usado pela simulação)
      const g = (q, grupos) => Object.assign(q, { grupos });
      g(pares.abre2, [['P', 'A']]); g(pares.fecha2, []); g(pares.pressao3, [['P', 'A']]); g(pares.escape3, [['A', 'T']]);
      g(pares.paralelo4, [['P', 'A'], ['B', 'T']]); g(pares.cruzado4, [['P', 'B'], ['A', 'T']]);
      g(pares.paralelo5, [['P', 'A'], ['B', 'R']]); g(pares.cruzado5, [['P', 'B'], ['A', 'S']]); g(pares.fechado3, []);
      g(centros4.fechado, []); g(centros4.tandem, [['P', 'T']]); g(centros4.aberto, [['P', 'T', 'A', 'B']]); g(centros4.flutuante, [['A', 'B', 'T']]);
      g(centros5.fechado, []); g(centros5.exaustao, [['A', 'S'], ['B', 'R']]); g(centros5.pressao, [['P', 'A', 'B']]);
      if (v === 6 || v === 8) {
        // corpos: reta (6001/8001), cruzada nas duas primeiras vias de cada lado,
        // centro fechado (6002/8002) e centro aberto (as conexões de baixo juntas, as de cima bloqueadas)
        const n = v / 2, xs = [2.5, 5, 7.5, 10].slice(0, n), cima = (i) => 'C' + (n + i + 1), baixo = (i) => 'C' + (i + 1);
        const reto = xs.map((_, i) => ['s', baixo(i), cima(i)]);
        const pares8 = v === 8 ? [[0, 1], [1, 0], [2, 3], [3, 2]] : [[0, 1], [1, 0], [2, 2]];
        const cruz = pares8.map(([a, b]) => ['s', baixo(a), cima(b)]);
        const fechado = xs.flatMap((_, i) => [['b', baixo(i)], ['b', cima(i)]]);
        const xm = xs[xs.length - 1];
        const aberto = [['l', [[2.5, Q], [2.5, Q / 2], [xm, Q / 2], [xm, Q]]]].concat(xs.slice(1, -1).map((x) => ['l', [[x, Q], [x, Q / 2]]]),
          xs.slice(1, -1).map((x) => ['p', x, Q / 2]), xs.map((_, i) => ['b', cima(i)]));
        g(reto, xs.map((_, i) => [baixo(i), cima(i)])); g(cruz, pares8.map(([a, b]) => [baixo(a), cima(b)]));
        g(fechado, []); g(aberto, [xs.map((_, i) => baixo(i))]);
        const lados = cfg.invertida ? [reto, cruz] : [cruz, reto];
        if (cfg.posicoes === 3) return { quadros: [lados[0], cfg.centro === 'aberto' ? aberto : fechado, lados[1]], normal: 1 };
        return { quadros: lados, normal: 1 };
      }
      if (cfg.posicoes === 3 && v === 3) return { quadros: [pares.pressao3, pares.fechado3, pares.escape3], normal: 1 }; // 3/3 CF
      if (cfg.posicoes === 3 && v >= 4) {
        const c = v === 4 ? centros4[cfg.centro] || centros4.fechado : centros5[cfg.centro] || centros5.fechado;
        const lados = v === 4 ? [pares.paralelo4, pares.cruzado4] : [pares.paralelo5, pares.cruzado5];
        if (cfg.invertida) lados.reverse();
        return { quadros: [lados[0], c, lados[1]], normal: 1 };
      }
      const na = cfg.normal === 'NA';
      switch (v) {
        case 2: return { quadros: na ? [pares.fecha2, pares.abre2] : [pares.abre2, pares.fecha2], normal: 1 };
        case 3: return { quadros: na ? [pares.escape3, pares.pressao3] : [pares.pressao3, pares.escape3], normal: 1 };
        // invertida: em repouso (quadro da direita) fica a paralela — P→A (1→4) — e acionada, a cruzada
        case 4: return { quadros: cfg.invertida ? [pares.cruzado4, pares.paralelo4] : [pares.paralelo4, pares.cruzado4], normal: 1 };
        default: return { quadros: cfg.invertida ? [pares.cruzado5, pares.paralelo5] : [pares.paralelo5, pares.cruzado5], normal: 1 };
      }
    },

    /** Geometria completa da válvula: quadros, acionamentos, conexões e caixa.
     *  desloc (mm): na simulação o corpo desliza para pôr o quadro ativo sob as conexões. */
    valvula(cfg, cheio, desloc) {
      const Q = S.Q, W = S.larguraQuadro(cfg.vias), T = S.TRECHO;
      const pv = S.PORTAS_VALVULA[cfg.vias] || S.PORTAS_VALVULA[4];
      const { quadros, normal } = S.quadrosValvula(cfg);
      const xEsq = -normal * W;
      const xDir = (quadros.length - normal) * W;
      const posPorta = (id) => (id in pv.cima ? [pv.cima[id], 0] : [pv.baixo[id], Q]);
      let svg = '';
      quadros.forEach((q, i) => {
        const x0 = xEsq + i * W;
        svg += S.ret(x0, 0, W, Q);
        for (const e of q) {
          if (e[0] === 's') {
            const [ax, ay] = posPorta(e[1]);
            const [bx, by] = posPorta(e[2]);
            svg += S.seta(x0 + ax, ay, x0 + bx, by);
          } else if (e[0] === 'b') {
            const [bx, by] = posPorta(e[1]);
            svg += S.bloqueio(x0 + bx, by, by === 0 ? 1 : -1, cfg.vias >= 6 ? 0.8 : undefined);
          } else if (e[0] === 'p') {
            svg += S.circ(x0 + e[1], e[2], 0.55, 'f');
          } else {
            svg += S.poli(e[1].map((p) => [x0 + p[0], p[1]]));
          }
        }
      });
      const ladoE = S.ladoValvula(cfg.esq, xEsq, -1, cheio);
      const ladoD = S.ladoValvula(cfg.dir, xDir, 1, cheio);
      svg += ladoE.svg + ladoD.svg;
      if (desloc) svg = `<g transform="translate(${r2(desloc)} 0)">${svg}</g>`;
      // trechos das conexões: ficam parados, presos às linhas do circuito
      for (const x of Object.values(pv.cima)) svg += S.linha(x, 0, x, -T);
      for (const x of Object.values(pv.baixo)) svg += S.linha(x, Q, x, Q + T);

      const portas = [];
      for (const [id, x] of Object.entries(pv.cima)) portas.push({ id, x, y: -T, dir: 'n' });
      for (const [id, x] of Object.entries(pv.baixo)) portas.push({ id, x, y: Q + T, dir: 's', escape: id === 'T' || id === 'R' || id === 'S' });
      if (ladoE.piloto !== null) portas.push({ id: 'X', x: ladoE.piloto, y: S.EIXO, dir: 'o', tipo: 'piloto' });
      if (ladoD.piloto !== null) portas.push({ id: 'Y', x: ladoD.piloto, y: S.EIXO, dir: 'l', tipo: 'piloto' });
      return {
        svg, portas, caixa: [xEsq - ladoE.w, -T, xDir - xEsq + ladoE.w + ladoD.w, Q + 2 * T],
        W, normal, nPos: quadros.length, centro: (xEsq + xDir) / 2, grupos: quadros.map((q) => q.grupos || []),
        xEsq, xDir, wE: ladoE.w, wD: ladoD.w, // área de cada acionamento (clique para nomear o rolete)
      };
    },

    /** Escape para a atmosfera (triângulo vazio afastado do símbolo), na ponta de uma conexão livre. */
    escape(x, y, dx, dy) {
      const nx = -dy, ny = dx, L = 2.2, h = 1.4;
      return S.poli([[x + nx * h, y + ny * h], [x - nx * h, y - ny * h], [x + dx * L, y + dy * L]], true, 'b');
    },

    /** Conexão tampada (bujão): traço perpendicular na ponta da conexão (ISO 1219-1). */
    tampa(x, y, dx, dy) {
      const nx = -dy, ny = dx, h = 1.6;
      return S.linha(x + nx * h, y + ny * h, x - nx * h, y - ny * h);
    },

    /** Silenciador na ponta de uma conexão livre (Tabela 5: retângulo com marcas e triângulo de escape). */
    silenciador(x, y, dx, dy) {
      // desenha em coordenadas da conexão (eixo u para fora, v ao lado) e gira
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
      const d = S.linha(0, 0, 0, 1) + S.ret(-1.1, 1, 2.2, 3.4) + S.linha(-1.1, 2.1, -0.3, 2.1) + S.linha(1.1, 3.3, 0.3, 3.3); // menor
      return `<g transform="translate(${x} ${y}) rotate(${Math.round(ang * 1000) / 1000})">${d}</g>`;
    },

    /* ---------- outros símbolos usados por vários componentes ---------- */

    /** Círculo de bomba/motor/compressor com triângulo(s) de energia. */
    maquina(cx, cy, r, triangulos, cheio) {
      let s = S.circ(cx, cy, r);
      for (const t of triangulos) {
        // t: 'sai-n' (ponta encostada no círculo, apontando para fora) ou 'entra-n' (apontando para dentro)
        const [modo, d] = t.split('-');
        const ang = { n: -90, s: 90, l: 0, o: 180 }[d];
        const a = (ang * Math.PI) / 180;
        const bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r;
        if (modo === 'sai') s += S.triangulo(bx, by, ang, r * 0.55, r * 0.75, cheio);
        else s += S.triangulo(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42, ang + 180, r * 0.55, r * 0.75, cheio);
      }
      return s;
    },

    /** Eixo de máquina (bomba, compressor, motor): duas linhas paralelas fechadas na ponta, saindo de (x, y) no sentido s. */
    eixo(x, y, s) {
      return S.linha(x, y - 0.6, x + s * 2.5, y - 0.6) + S.linha(x, y + 0.6, x + s * 2.5, y + 0.6) + S.linha(x + s * 2.5, y - 0.6, x + s * 2.5, y + 0.6);
    },

    /** Letra M (motor elétrico) desenhada com traços, centrada em (cx, cy). */
    letraM(cx, cy, h) {
      const w = h * 0.8;
      return S.poli([[cx - w / 2, cy + h / 2], [cx - w / 2, cy - h / 2], [cx, cy + h * 0.1], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2]]);
    },

    /** Restrição (estrangulamento) numa linha vertical em x, centrada em cy. */
    estrangulamento(x, cy) {
      return S.cam(`M${x - 1.6},${cy - 2.25} Q${x + 0.7},${cy} ${x - 1.6},${cy + 2.25}`) + S.cam(`M${x + 1.6},${cy - 2.25} Q${x - 0.7},${cy} ${x + 1.6},${cy + 2.25}`);
    },

    /** Retenção: sede em V com o vértice em baixo e a esfera em cima (passa de baixo para cima). */
    retencao(x, cy) {
      return S.poli([[x - 1.8, cy - 1.3], [x, cy + 1.3], [x + 1.8, cy - 1.3]]) + S.circ(x, cy - 1.07, 1.03);
    },

    /** Folga da retenção em relação ao centro cy: a esfera vai até cy - RET_TOPO e o vértice da sede fica em cy + RET_BASE. */
    RET_TOPO: 2.1,
    RET_BASE: 1.3,

    /** Moldura traço-ponto que agrupa um conjunto de símbolos. */
    moldura(x, y, w, h) {
      return S.ret(x, y, w, h, 'tp');
    },
  });
})();
