/* Documento: o desenho aberto, sua geometria e o histórico de desfazer.
 *
 * Coordenadas em milímetros da folha (A4 paisagem = 297 × 210).
 * Componente: { id, tipo, x, y, rot (0/90/180/270), espH, espV, des (identificação), props {} }
 *   x, y = ponto de inserção, sempre na grade. A forma vem da biblioteca (FW.biblioteca[tipo]).
 * Linha:      { id, a: {c, p}, b: {c, p}, tipo: 'trabalho' | 'pilotagem' | 'dreno' }
 *   a e b apontam para uma conexão (porta p do componente c). O traçado é calculado.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;

  FW.GRADE = 2.5; // mm
  FW.FORMATO_ARQUIVO = 1;

  const FORMATOS = {
    A4: [297, 210],
    A3: [420, 297],
    A2: [594, 420],
    A1: [841, 594],
    A0: [1189, 841],
    Carta: [279.4, 215.9],
    Oficio: [355.6, 215.9],
  };
  FW.FORMATOS = FORMATOS;

  function documentoVazio(edicao) {
    return {
      formato: 'fluidweb',
      versaoFormato: FW.FORMATO_ARQUIVO,
      edicao: edicao, // 'H' | 'P'
      folha: { formato: 'A4', orientacao: 'paisagem' },
      carimbo: { entidade: '', titulo: '', desenhista: '', data: new Date().toLocaleDateString('pt-BR'), folha: '1 de 1' },
      componentes: [],
      linhas: [],
    };
  }

  const D = (FW.doc = {
    atual: null,
    nome: 'Desenho1',
    alterado: false,
    pilha: [],
    refazer: [],

    novo(edicao) {
      D.atual = documentoVazio(edicao);
      D.nome = 'Desenho1';
      D.alterado = false;
      D.pilha = [];
      D.refazer = [];
      FW.emit('documento');
    },

    carregar(obj, nome) {
      if (!obj || obj.formato !== 'fluidweb') throw new Error(FW.t('arquivo.invalido'));
      const base = documentoVazio(obj.edicao);
      D.atual = Object.assign(base, obj, { folha: Object.assign(base.folha, obj.folha), carimbo: Object.assign(base.carimbo, obj.carimbo) });
      D.nome = nome || 'Desenho1';
      D.alterado = false;
      D.pilha = [];
      D.refazer = [];
      FW.emit('documento');
    },

    serializar() {
      return JSON.stringify(D.atual, null, 1);
    },

    /** Toda mudança passa por aqui: guarda o estado anterior para desfazer. */
    mudar(fn) {
      D.pilha.push(D.serializar());
      if (D.pilha.length > 300) D.pilha.shift();
      D.refazer = [];
      fn(D.atual);
      D.alterado = true;
      FW.emit('documento');
    },

    desfazer() {
      if (!D.pilha.length) return;
      D.refazer.push(D.serializar());
      D.atual = JSON.parse(D.pilha.pop());
      D.alterado = true;
      FW.emit('documento');
    },

    refazerUltimo() {
      if (!D.refazer.length) return;
      D.pilha.push(D.serializar());
      D.atual = JSON.parse(D.refazer.pop());
      D.alterado = true;
      FW.emit('documento');
    },

    tamanhoFolha(doc) {
      const f = (doc || D.atual).folha;
      if (f.formato === 'personalizado') return [Number(f.largura) || 297, Number(f.altura) || 210];
      const [w, h] = FORMATOS[f.formato] || FORMATOS.A4;
      return f.orientacao === 'retrato' ? [h, w] : [w, h];
    },

    comp(id) {
      return D.atual.componentes.find((c) => c.id === id);
    },

    /** Identificação de um componente novo. Por padrão todos entram sem identificação, para o circuito ficar limpo;
     *  o usuário digita se quiser. Com `numerar` verdadeiro devolve a próxima livre do prefixo (ex.: '1A' → '1A1', '1A2'…). */
    proximaDesignacao(prefixo, numerar) {
      if (!prefixo || !numerar) return '';
      const usados = new Set(D.atual.componentes.map((c) => c.des));
      for (let i = 1; i < 1000; i++) if (!usados.has(prefixo + i)) return prefixo + i;
      return prefixo;
    },
  });

  /* ---------------- geometria ---------------- */

  /** Converte um ponto local do símbolo (mm) em ponto da folha. */
  FW.geo = {
    paraFolha(c, px, py) {
      let x = c.espH ? -px : px;
      let y = c.espV ? -py : py;
      switch (((c.rot || 0) % 360 + 360) % 360) {
        case 90: [x, y] = [-y, x]; break;
        case 180: [x, y] = [-x, -y]; break;
        case 270: [x, y] = [y, -x]; break;
      }
      return [c.x + x, c.y + y];
    },

    /** Inverso de paraFolha: ponto da folha em coordenadas locais do símbolo. */
    paraLocal(c, fx, fy) {
      let x = fx - c.x, y = fy - c.y;
      switch (((c.rot || 0) % 360 + 360) % 360) {
        case 90: [x, y] = [y, -x]; break;
        case 180: [x, y] = [-x, -y]; break;
        case 270: [x, y] = [-y, x]; break;
      }
      return [c.espH ? -x : x, c.espV ? -y : y];
    },

    /** Direção de saída de uma porta ('n','s','l','o') após girar/espelhar. */
    direcao(c, dir) {
      const v = { n: [0, -1], s: [0, 1], l: [1, 0], o: [-1, 0] }[dir] || [0, 0];
      const p = FW.geo.paraFolha({ x: 0, y: 0, rot: c.rot, espH: c.espH, espV: c.espV }, v[0], v[1]);
      return p;
    },

    /** Lista de portas do componente já na folha: [{id, x, y, dx, dy, rotulo}] */
    portas(c) {
      const def = FW.biblioteca.def(c.tipo);
      if (!def) return [];
      return def.portas(c).map((p) => {
        const [x, y] = FW.geo.paraFolha(c, p.x, p.y);
        const [dx, dy] = FW.geo.direcao(c, p.dir);
        return { id: p.id, x, y, dx, dy, rotulo: p.rotulo, tipo: p.tipo || 'fluido' };
      });
    },

    porta(c, idPorta) {
      return FW.geo.portas(c).find((p) => p.id === idPorta);
    },

    /** Caixa do componente na folha: [x1, y1, x2, y2] */
    caixa(c) {
      const def = FW.biblioteca.def(c.tipo);
      const [a, b, w, h] = def.caixa(c);
      const pts = [[a, b], [a + w, b], [a, b + h], [a + w, b + h]].map(([px, py]) => FW.geo.paraFolha(c, px, py));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    },

    /** Traçado ortogonal entre duas portas: lista de pontos. */
    rota(pa, pb) {
      const S = 5; // trecho reto que sai de cada conexão
      const a1 = [pa.x + pa.dx * S, pa.y + pa.dy * S];
      const b1 = [pb.x + pb.dx * S, pb.y + pb.dy * S];
      const pts = [[pa.x, pa.y]];
      // junção (sem direção): a linha entra no ponto no mesmo plano em que sai da conexão;
      // o degrau, se houver, fica perto da conexão e não colado no ponto da junção
      const jA = pa.dx === 0 && pa.dy === 0, jB = pb.dx === 0 && pb.dy === 0;
      if (jA && jB) { pts.push([pa.x, pb.y], [pb.x, pb.y]); return limpar(pts); }
      if (jA) return limpar(FW.geo.rota(pb, pa).slice().reverse());
      if (jB) {
        pts.push(a1);
        if (pa.dx !== 0) pts.push([a1[0], pb.y]); else pts.push([pb.x, a1[1]]);
        pts.push([pb.x, pb.y]);
        return limpar(pts);
      }
      pts.push(a1);
      const verticalA = pa.dx === 0;
      const verticalB = pb.dx === 0;
      if (verticalA && verticalB) {
        // as duas saem na vertical: sobe/desce até a altura do meio, se necessário
        if ((pa.dy < 0 && b1[1] <= a1[1]) || (pa.dy > 0 && b1[1] >= a1[1])) pts.push([a1[0], b1[1]]);
        else { const my = (a1[1] + b1[1]) / 2; pts.push([a1[0], my], [b1[0], my]); }
      } else if (!verticalA && !verticalB) {
        if ((pa.dx > 0 && b1[0] >= a1[0]) || (pa.dx < 0 && b1[0] <= a1[0])) pts.push([b1[0], a1[1]]);
        else { const mx = (a1[0] + b1[0]) / 2; pts.push([mx, a1[1]], [mx, b1[1]]); }
      } else if (verticalA) {
        pts.push([a1[0], b1[1]]);
      } else {
        pts.push([b1[0], a1[1]]);
      }
      pts.push(b1, [pb.x, pb.y]);
      return limpar(pts);
    },

    /** Pontos da linha já ligada (ou nulo se algum lado sumiu). */
    pontosLinha(l, doc) {
      // doc: outra folha (tela dividida, impressão de outra aba); sem ele, a atual
      const achar = (id) => (doc ? doc.componentes.find((c) => c.id === id) : D.comp(id));
      const ca = achar(l.a.c);
      const cb = achar(l.b.c);
      if (!ca || !cb) return null;
      const pa = FW.geo.porta(ca, l.a.p);
      const pb = FW.geo.porta(cb, l.b.p);
      if (!pa || !pb) return null;
      if (l.pontos && l.pontos.length) return FW.geo.rotaManual(pa, pb, l.pontos);
      return FW.geo.rota(pa, pb);
    },

    /** Traçado com pontos intermediários escolhidos pelo usuário (trechos arrastados).
     *  As pontas se religam às conexões com dobras em ângulo reto, mesmo depois de mover os componentes. */
    rotaManual(pa, pb, pontos) {
      const S = 5;
      const liga = (de, para, vertical) => (de[0] === para[0] || de[1] === para[1] ? [] : [vertical ? [de[0], para[1]] : [para[0], de[1]]]);
      const a1 = pa.dx === 0 && pa.dy === 0 ? [pa.x, pa.y] : [pa.x + pa.dx * S, pa.y + pa.dy * S];
      const b1 = pb.dx === 0 && pb.dy === 0 ? [pb.x, pb.y] : [pb.x + pb.dx * S, pb.y + pb.dy * S];
      const ini = pontos[0], fim = pontos[pontos.length - 1];
      const pts = [[pa.x, pa.y], a1, ...liga(a1, ini, pa.dx === 0), ...pontos, ...liga(fim, b1, pb.dx !== 0), b1, [pb.x, pb.y]];
      return limpar(pts);
    },
  };

  /** Tira pontos repetidos e pontos no meio de trechos retos. */
  function limpar(pts) {
    const r = [];
    for (const p of pts) {
      const q = [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
      const u = r[r.length - 1];
      if (u && u[0] === q[0] && u[1] === q[1]) continue;
      r.push(q);
    }
    for (let i = r.length - 2; i > 0; i--) {
      const [a, b, c] = [r[i - 1], r[i], r[i + 1]];
      if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) r.splice(i, 1);
    }
    return r;
  }

  FW.util.limparPontos = limpar;
  U.FORMATOS = FORMATOS;
})();
