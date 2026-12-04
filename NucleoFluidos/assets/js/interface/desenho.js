/* Desenho em SVG: folha com moldura e carimbo, componentes, linhas e textos.
 * Usado pelo editor (com camadas de interação) e pela impressão/exportação (limpo).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const n = (v) => Math.round(v * 1000) / 1000;

  const R = (FW.render = {
    MARGEM: { esq: 10, dir: 10, cima: 10, baixo: 10 },

    /** Folha: papel, moldura e carimbo. */
    folha(doc) {
      const [W, H] = FW.doc.tamanhoFolha(doc);
      const m = R.MARGEM;
      const cw = 130, ch = 30;
      const x0 = W - m.dir - cw, y0 = H - m.baixo - ch;
      const ca = doc.carimbo || {};
      // texto longo é comprimido para caber no campo (largura estimada ≈ 0,55 × corpo por letra)
      const t = (x, y, s, txt, cls, larg) => {
        const caber = larg && String(txt || '').length * s * 0.55 > larg ? ` textLength="${n(larg)}" lengthAdjust="spacingAndGlyphs"` : '';
        return `<text x="${n(x)}" y="${n(y)}" font-size="${s}"${cls ? ` class="${cls}"` : ''}${caber}>${U.esc(txt || '')}</text>`;
      };
      const campo = (x, y, w, rot, val, grande) =>
        `<rect x="${x}" y="${y}" width="${w}" height="10"/>` + t(x + 1.2, y + 2.8, 1.9, FW.t(rot), 'fw-cb-rot') + t(x + 1.2, y + 7.8, grande ? 3.6 : 3, val, 'fw-cb-val', w - 2.4);
      const fo = doc.folha || {};
      let s = `<rect class="fw-papel" x="0" y="0" width="${W}" height="${H}"/>`;
      if (fo.moldura !== false) s += `<rect class="fw-moldura" x="${m.esq}" y="${m.cima}" width="${W - m.esq - m.dir}" height="${H - m.cima - m.baixo}"/>`;
      if (fo.referencias && FW.folha) s += FW.folha.referencias(W, H, m);
      if (fo.carimbo === false) return s;
      s += '<g class="fw-carimbo">';
      s += campo(x0, y0, 90, 'carimbo.entidade', ca.entidade, true);
      s += `<rect x="${x0 + 90}" y="${y0}" width="40" height="10"/>` + t(x0 + 92, y0 + 5.2, 3.4, FW.nomeApp(), 'fw-cb-marca') + t(x0 + 92, y0 + 8.6, 2, FW.VERSAO_ROTULO + ' · ' + FW.t('edicao.' + doc.edicao), 'fw-cb-rot');
      s += campo(x0, y0 + 10, cw, 'carimbo.tituloDesenho', ca.titulo, true);
      s += campo(x0, y0 + 20, 45, 'carimbo.desenhista', ca.desenhista);
      s += campo(x0 + 45, y0 + 20, 25, 'carimbo.data', ca.data);
      s += campo(x0 + 70, y0 + 20, 40, 'carimbo.arquivo', FW.doc.nome);
      s += campo(x0 + 110, y0 + 20, 20, 'carimbo.folha', ca.folha);
      s += '</g>';
      return s;
    },

    transformacao(c) {
      const sx = c.espH ? -1 : 1, sy = c.espV ? -1 : 1;
      return `translate(${n(c.x)} ${n(c.y)})${c.rot ? ` rotate(${c.rot})` : ''}${sx < 0 || sy < 0 ? ` scale(${sx} ${sy})` : ''}`;
    },

    componente(c, op) {
      const def = FW.biblioteca.def(c.tipo);
      if (!def) return '';
      const [x, y, w, h] = def.caixa(c);
      const sel = (op && op.sel && op.sel.has(c.id) ? ' is-sel' : '') + (op && op.vinc && op.vinc.has(c.id) ? ' is-vinc' : '') + (op && op.vincFixo && op.vincFixo.has(c.id) ? ' is-vinc-fixo' : '');
      const hit = op && op.limpo ? '' : `<rect class="fw-hit" x="${n(x - 0.8)}" y="${n(y - 0.8)}" width="${n(w + 1.6)}" height="${n(h + 1.6)}"/>`;
      return `<g class="fw-comp${sel}" data-id="${c.id}" data-tipo="${c.tipo}" transform="${R.transformacao(c)}">${hit}<g class="fw-sym">${def.desenhar(c, op && op.estado && op.estado[c.id])}</g></g>`;
    },

    /** Identificação (K1, S1, 1V1…) à esquerda do componente, no meio da altura, sem girar */
    designacao(c) {
      if (!c.des) return '';
      const [x1, y1, , y2] = FW.geo.caixa(c);
      // conexão saindo pela esquerda perto do meio (pilotagem 14/12, linha): o nome sobe para o canto de cima, fora da linha
      const ym = (y1 + y2) / 2;
      const ocupado = FW.geo.portas(c).some((p) => p.dx < 0 && Math.abs(p.y - ym) < 3);
      const def = FW.biblioteca.def(c.tipo);
      const acima = ocupado || (def && def.desAcima && def.desAcima(c));
      // perto do corpo: canto de cima à esquerda, logo acima do acionamento
      if (acima && def.posDes && !c.rot && !c.espV) {
        const [lx, ly] = def.posDes(c);
        const [px, py] = FW.geo.paraFolha(c, lx, ly);
        return `<text class="fw-des" x="${n(px)}" y="${n(py)}" font-size="2.8" text-anchor="${c.espH ? 'start' : 'end'}">${U.esc(c.des)}</text>`;
      }
      if (ocupado) return `<text class="fw-des" x="${n(x1 - 1)}" y="${n(y1 - 1.2)}" font-size="2.8" text-anchor="end">${U.esc(c.des)}</text>`;
      // nome do fim de curso no lugar da identificação: ela sobe para cima do acionamento
      if (acima) return `<text class="fw-des" x="${n(x1)}" y="${n(y1 - 1.2)}" font-size="2.8" text-anchor="start">${U.esc(c.des)}</text>`;
      return `<text class="fw-des" x="${n(x1 - 1)}" y="${n(ym)}" font-size="2.8" text-anchor="end" dominant-baseline="central">${U.esc(c.des)}</text>`;
    },

    /** Na simulação: valor lido pelo manômetro (pressão) ou pelo medidor de vazão, ao lado dele. */
    leitura(c, op, doc, ctx) {
      const e = op && op.estado && op.estado[c.id];
      if (!e) return '';
      let texto;
      if (e.bar !== undefined) {
        const v = FW.unidades.mostrar(e.bar, 'bar');
        texto = U.num(v, v < 10 ? 2 : 1) + ' ' + FW.unidades.rotulo('bar');
        if (e.ar !== undefined) texto += ' · ' + U.num(e.ar, e.ar < 10 ? 2 : 1) + ' l de ar'; // reservatório: quantidade de ar armazenado
      } else if (e.rpm !== undefined) {
        texto = U.num(Math.abs(e.rpm) < 0.5 ? 0 : e.rpm, 0) + ' rpm';
      } else if (e.lmin !== undefined) {
        const v = Math.abs(e.lmin) < 0.005 ? 0 : e.lmin;
        texto = U.num(v, 2) + ' l/min';
      } else return '';
      // o lugar da leitura é escolhido para não cobrir símbolos, linhas, números das conexões nem outras leituras
      // (em cima do manômetro e da unidade condicionadora; ao lado dos demais)
      if (doc && ctx) {
        const l = FW.rotulos.colocarLeitura(c, texto, doc, ctx);
        return `<text class="fw-leitura" x="${n(l.x)}" y="${n(l.y)}" font-size="${l.fs}" text-anchor="middle">${U.esc(texto)}</text>`;
      }
      const [x1, y1, x2] = FW.geo.caixa(c);
      return `<text class="fw-leitura" x="${n(x2 + 1)}" y="${n(y1 + 6)}" font-size="2.6">${U.esc(texto)}</text>`;
    },

    /** Números das conexões (1, 2, 14…): FW.rotulos escolhe a posição sem encostar no desenho nem nos outros números. */
    rotulosPortas(c, doc) {
      return FW.rotulos.colocar(c, doc).map((l) => `<text class="fw-rotporta" x="${n(l.x)}" y="${n(l.y)}" font-size="${l.fs}" text-anchor="middle">${U.esc(l.rotulo)}</text>`).join('');
    },

    linha(l, op, doc) {
      const pts = FW.geo.pontosLinha(l, doc);
      if (!pts) return '';
      const p = pts.map((q) => n(q[0]) + ',' + n(q[1])).join(' ');
      const sel = op && op.sel && op.sel.has(l.id) ? ' is-sel' : '';
      const hit = op && op.limpo ? '' : `<polyline class="fw-linha-hit" points="${p}"/>`;
      const sim = op && op.linhas && op.linhas[l.id];
      const estilo = sim ? ` style="stroke:${sim.cor};stroke-width:${sim.larg}"` : '';
      return `<g class="fw-lig${sel}" data-id="${l.id}">${hit}<polyline class="fw-linha fw-linha-${l.tipo || 'trabalho'}" points="${p}"${estilo}/></g>`;
    },

    /** Pneumática: conexão de escape (3, 5) sem linha mostra o triângulo de escape para a atmosfera.
     *  Conexão tampada (c.tampas, nas duas edições) mostra o bujão; c.silenciadores, o silenciador. */
    escapes(doc) {
      const usadas = new Set();
      for (const l of doc.linhas) { usadas.add(l.a.c + ':' + l.a.p); usadas.add(l.b.c + ':' + l.b.p); }
      let s = '';
      for (const c of doc.componentes) {
        const def = FW.biblioteca.def(c.tipo);
        if (!def) continue;
        const brutas = def.portas(c);
        for (const p of FW.geo.portas(c)) {
          const b = brutas.find((x) => x.id === p.id);
          if (!b || usadas.has(c.id + ':' + p.id)) continue;
          if (c.tampas && c.tampas.includes(p.id)) { s += FW.sym.tampa(p.x, p.y, p.dx, p.dy); continue; }
          if (c.silenciadores && c.silenciadores.includes(p.id)) { s += FW.sym.silenciador(p.x, p.y, p.dx, p.dy); continue; }
          if (doc.edicao !== 'P' || !b.escape) continue;
          s += FW.sym.escape(p.x, p.y, p.dx, p.dy);
        }
      }
      return s ? '<g class="fw-sym fw-escapes">' + s + '</g>' : '';
    },

    /** Circuito completo (sem a folha). */
    circuito(doc, op) {
      op = op || {};
      let s = '<g class="fw-linhas">' + doc.linhas.map((l) => R.linha(l, op, doc)).join('') + '</g>';
      s += '<g class="fw-comps">' + doc.componentes.map((c) => R.componente(c, op)).join('') + '</g>';
      s += R.escapes(doc);
      if (FW.caminhos) s += FW.caminhos.svg(doc);
      const ctx = { colocados: [] }; // leituras já colocadas neste desenho (uma não cobre a outra)
      s += '<g class="fw-textos">' + doc.componentes.map((c) => R.designacao(c) + (op.nomesConexoes ? R.rotulosPortas(c, doc) : '') + R.leitura(c, op, doc, ctx) + (FW.grandezas ? FW.grandezas.svg(c, op) : '')).join('') + '</g>';
      return s;
    },

    /** SVG isolado da folha inteira, em mm, para imprimir e exportar. */
    svgFolha(doc, op) {
      const [W, H] = FW.doc.tamanhoFolha(doc);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" class="fw-export">` +
        `<style>${R.CSS_EXPORT}</style>${R.folha(doc)}${R.circuito(doc, Object.assign({ limpo: true, nomesConexoes: !FW.editor || FW.editor.nomesConexoes }, op))}</svg>`;
    },

    /* estilo embutido no SVG exportado (o mesmo da tela, sem as camadas de interação) */
    CSS_EXPORT:
      'text{font-family:Arial,Helvetica,sans-serif;fill:#111}.fw-papel{fill:#fff}.fw-moldura{fill:none;stroke:#111;stroke-width:.45}' +
      '.fw-carimbo rect{fill:none;stroke:#111;stroke-width:.4}.fw-cb-rot{fill:#555}.fw-cb-marca{font-weight:700}' +
      '.fw-sym{fill:none;stroke:#111;stroke-width:.3;stroke-linejoin:round;color:#111}.fw-sym .f{fill:#111}.fw-sym .b{fill:#fff}' +
      '.fw-sym .tr{stroke-dasharray:1.2 .8}.fw-sym .tp{stroke-dasharray:3 .8 .5 .8;stroke-width:.25}' +
      '.fw-linha{fill:none;stroke:#111;stroke-width:.35;stroke-linejoin:round}.fw-linha-pilotagem{stroke-dasharray:1.6 .9}' +
      '.fw-linha-dreno{stroke-dasharray:.9 .7;stroke-width:.25}.fw-linha-eletrica{stroke-width:.25}.fw-linha-digital{stroke-width:.25}.fw-linha-grafcet{stroke-width:.3}.fw-rotporta{fill:#444}' +
      '.fw-acion,.fw-realce{display:none}.fw-caminhos text{fill:#111;font-family:Arial,Helvetica,sans-serif}.fw-caminhos line{stroke:#111;stroke-width:.2}.fw-sym .tx{fill:#111;stroke:none;font-family:Arial,Helvetica,sans-serif}.fw-referencias rect,.fw-referencias line{fill:none;stroke:#111;stroke-width:.3}.fw-referencias rect{stroke-width:.7}',
  });
})();
