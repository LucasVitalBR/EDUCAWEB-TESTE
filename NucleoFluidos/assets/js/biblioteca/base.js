/* Biblioteca de componentes: registro e consulta.
 *
 * Cada componente é registrado com:
 *   { id, familia, edicoes ['H','P'], prefixo (ex.: '1V'), caixa(c) [x,y,w,h], portas(c) [{id,x,y,dir,tipo?}],
 *     desenhar(c, estado) → SVG (mm, local), props [{chave, unidade, min, max, passo, padrao, opcoes, quando(c)}] }
 * Nome, rótulos e ajuda vêm do idioma: comp.<id>.nome / .funciona / .ligar / .simulacao, prop.<chave>.
 */
(function () {
  'use strict';
  const FW = window.FW;

  const defs = {};
  const ordem = [];
  const prontos = [];

  const B = (FW.biblioteca = {
    FAMILIAS: ['alimentacao', 'direcionais', 'bloqueio', 'pressao', 'atuadores', 'medicao', 'conexoes', 'eletrica', 'ladder', 'digital', 'grafcet', 'analogico', 'diagramas', 'desenho'],

    registrar(d) {
      d.edicoes = d.edicoes || ['H', 'P'];
      d.props = d.props || [];
      d.prefixo = d.prefixo || '';
      d.nome = d.nome || (() => FW.t('comp.' + d.id + '.nome'));
      const portasBase = d.portas;
      // completa rótulo e tipo de cada porta. Hidráulica: a letra da conexão (P, T, A, B);
      // pneumática: o número ISO 5599 dado em rotuloP (sem número, sem rótulo).
      d.portas = function (c) {
        return portasBase(c).map((p) => Object.assign({ tipo: 'fluido' }, p, {
          rotulo: p.rotulo !== undefined ? p.rotulo : FW.edicao === 'P' ? p.rotuloP || '' : p.id,
        }));
      };
      defs[d.id] = d;
      ordem.push(d.id);
      return d;
    },

    def(tipo) {
      return defs[tipo];
    },

    /** Componente pronto da biblioteca: um tipo registrado com propriedades já ajustadas (ex.: 5/2 duplo piloto). */
    predefinir(p) {
      prontos.push(p);
    },

    /** Itens da biblioteca de uma edição: {chave, tipo, props, familia, nome()}, componentes e prontos. */
    itens(edicao) {
      const r = [];
      for (const f of B.FAMILIAS) {
        for (const d of B.lista(edicao, f)) r.push({ chave: d.id, tipo: d.id, props: null, familia: f, nome: () => d.nome() });
        for (const p of prontos) {
          if (!p.edicoes.includes(edicao) || (p.familia || defs[p.tipo].familia) !== f) continue;
          r.push({ chave: p.id, tipo: p.tipo, props: p.props, familia: f, nome: () => FW.t('pronto.' + p.id) });
        }
      }
      return r;
    },

    /** Componentes da edição, na ordem de registro (opcionalmente de uma família). */
    lista(edicao, familia) {
      return ordem.map((id) => defs[id]).filter((d) => d.edicoes.includes(edicao) && (!familia || d.familia === familia) && !d.oculto);
    },

    /** Propriedades iniciais de um componente novo. */
    propsPadrao(tipo) {
      const d = defs[tipo];
      const p = {};
      for (const pr of d.props) p[pr.chave] = typeof pr.padrao === 'function' ? pr.padrao(FW.edicao) : pr.padrao;
      return p;
    },

    /** Valor de uma propriedade (com o padrão quando falta no arquivo). */
    prop(c, chave) {
      if (c.props && c.props[chave] !== undefined) return c.props[chave];
      const pr = defs[c.tipo].props.find((x) => x.chave === chave);
      if (!pr) return undefined;
      return typeof pr.padrao === 'function' ? pr.padrao(FW.edicao) : pr.padrao;
    },

    /** SVG do símbolo para miniaturas (paleta, painel): viewBox ajustado à caixa. */
    miniatura(tipo, props) {
      const d = defs[tipo];
      if (d.miniatura) {
        const m = d.miniatura(), [x, y, w, h] = m.caixa, lado = Math.max(w, h) + 3;
        return `<svg class="fw-thumb" viewBox="${x + w / 2 - lado / 2} ${y + h / 2 - lado / 2} ${lado} ${lado}" aria-hidden="true"><g class="fw-sym">${m.svg}</g></svg>`;
      }
      const c = { id: 'mini', tipo, x: 0, y: 0, rot: 0, props: Object.assign(B.propsPadrao(tipo), props || {}) };
      const [x, y, w, h] = d.caixa(c);
      const m = 1.5;
      const lado = Math.max(w, h) + m * 2;
      const vx = x + w / 2 - lado / 2, vy = y + h / 2 - lado / 2;
      return `<svg class="fw-thumb" viewBox="${vx} ${vy} ${lado} ${lado}" aria-hidden="true"><g class="fw-sym">${d.desenhar(c)}</g></svg>`;
    },
  });
})();
