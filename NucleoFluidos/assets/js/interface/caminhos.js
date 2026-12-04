/* Ver > Numeração dos caminhos de corrente:
 * numera da esquerda para a direita os caminhos de corrente do diagrama elétrico (componentes alinhados na mesma
 * coluna entre os barramentos) e põe, embaixo de cada bobina de relé, a tabela com os caminhos dos seus contatos
 * NA e NF (comutador entra nas duas colunas). Sai também na impressão e na exportação.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const B = FW.biblioteca;
  const n2 = (v) => Math.round(v * 100) / 100;
  const TOL = 7; // mm: mesma coluna (os contatos de rolete e de botão ficam meio passo ao lado da bobina)

  const C = (FW.caminhos = { ativo: U.pref('caminhos', false) });

  /** Componentes elétricos de um caminho: todas as conexões elétricas, menos bornes de alimentação e junções. */
  const doCaminho = (c) => {
    if (c.tipo === 'fonte24' || c.tipo === 'fonte0' || c.tipo === 'juncao') return false;
    const ps = FW.geo.portas(c);
    return ps.length > 0 && ps.every((p) => p.tipo === 'eletrica');
  };

  /** {colunas: [{x, n}], de: {idComp: n}, topo} */
  C.calcular = function (doc) {
    doc = doc || FW.doc.atual;
    const itens = doc.componentes.filter(doCaminho).map((c) => ({ c, x: FW.geo.portas(c)[0].x, cx: FW.geo.caixa(c) }));
    itens.sort((a, b) => a.x - b.x);
    // 1) colunas pela posição da conexão
    const grupos = [];
    for (const it of itens) {
      let g = grupos[grupos.length - 1];
      if (!g || it.x - g.x > TOL) { g = { x: it.x, itens: [] }; grupos.push(g); }
      g.itens.push(it);
      it.g = g;
    }
    // 2) dois componentes ligados só um ao outro (em série, sem junção) ficam no mesmo caminho mesmo com o fio dobrado
    const pai = new Map();
    const raiz = (k) => { while (pai.has(k) && pai.get(k) !== k) k = pai.get(k); return k; };
    const unir = (a, b) => { const ra = raiz(a), rb = raiz(b); if (ra !== rb) pai.set(ra, rb); };
    for (const l of doc.linhas) unir(l.a.c + ':' + l.a.p, l.b.c + ':' + l.b.p);
    for (const c of doc.componentes) if (c.tipo === 'juncao') for (const pt of FW.geo.portas(c)) unir(c.id + ':' + pt.id, c.id + ':J');
    const porId = new Map(itens.map((i) => [i.c.id, i]));
    const redes = new Map();
    for (const it of itens) for (const pt of FW.geo.portas(it.c)) {
      const r = raiz(it.c.id + ':' + pt.id);
      (redes.get(r) || redes.set(r, []).get(r)).push(it.c.id);
    }
    const gpai = new Map(grupos.map((g) => [g, g]));
    const graiz = (g) => { while (gpai.get(g) !== g) g = gpai.get(g); return g; };
    for (const [r, ids] of redes) {
      if (ids.length !== 2 || /:J$/.test(r)) continue;
      // a rede tem mais alguém (borne, junção)? então não é série pura
      const outros = doc.linhas.some((l) => [l.a, l.b].some((q) => raiz(q.c + ':' + q.p) === r && !porId.has(q.c)));
      if (outros) continue;
      const a = porId.get(ids[0]), b2 = porId.get(ids[1]);
      if (a && b2 && Math.abs(a.x - b2.x) < 12) { const ga = graiz(a.g), gb = graiz(b2.g); if (ga !== gb) gpai.set(gb, ga); }
    }
    // 3) numera da esquerda para a direita pela posição média
    const finais = [...new Set(grupos.map(graiz))].map((g) => {
      const membros = itens.filter((i) => graiz(i.g) === g);
      return { membros, x: membros.reduce((t, i) => t + i.x, 0) / membros.length };
    }).sort((a, b) => a.x - b.x);
    const colunas = [], de = {};
    finais.forEach((f, i) => { colunas.push({ x: f.x, n: i + 1 }); for (const m of f.membros) de[m.c.id] = i + 1; });
    // os números ficam acima do barramento de cima (borne +24 V) ou do componente mais alto
    const ys = doc.componentes.filter((c) => c.tipo === 'fonte24').map((c) => FW.geo.caixa(c)[1]).concat(itens.map((i) => i.cx[1]));
    return { colunas, de, topo: ys.length ? Math.min(...ys) - 3 : 0 };
  };

  /** SVG da numeração e das tabelas de contatos (mm, coordenadas da folha). */
  C.svg = function (doc) {
    if (!C.ativo) return '';
    doc = doc || FW.doc.atual;
    const r = C.calcular(doc);
    if (!r.colunas.length) return '';
    let s = '<g class="fw-caminhos">';
    for (const col of r.colunas) s += `<text x="${n2(col.x)}" y="${n2(r.topo)}" font-size="2.8" text-anchor="middle">${col.n}</text>`;
    // tabelas: bobinas de relé (não as de solenoide) e os contatos com a mesma marca
    for (const k of doc.componentes) {
      if (k.tipo !== 'bobina' || B.prop(k, 'funcao') === 'solenoide' || !k.des) continue;
      const na = [], nf = [];
      for (const c of doc.componentes) {
        if (c.tipo !== 'contato' || c.des !== k.des || r.de[c.id] === undefined) continue;
        const f = B.prop(c, 'funcao');
        if (f === 'NA' || f === 'comutador') na.push(r.de[c.id]);
        if (f === 'NF' || f === 'comutador') nf.push(r.de[c.id]);
      }
      if (!na.length && !nf.length) continue;
      na.sort((a, b) => a - b); nf.sort((a, b) => a - b);
      const [x1, , x2, y2] = FW.geo.caixa(k);
      const x = FW.geo.portas(k)[0].x, y = y2 + 3.2, linhas = Math.max(na.length, nf.length);
      s += `<g class="fw-tab-contatos"><line x1="${n2(x - 4)}" y1="${n2(y)}" x2="${n2(x + 4)}" y2="${n2(y)}"/><line x1="${n2(x)}" y1="${n2(y - 2.4)}" x2="${n2(x)}" y2="${n2(y + linhas * 2.8 + 0.6)}"/>`;
      s += `<text x="${n2(x - 2)}" y="${n2(y - 0.7)}" font-size="1.8" text-anchor="middle">NA</text><text x="${n2(x + 2)}" y="${n2(y - 0.7)}" font-size="1.8" text-anchor="middle">NF</text>`;
      na.forEach((v, i) => { s += `<text x="${n2(x - 2)}" y="${n2(y + 2.6 + i * 2.8)}" font-size="2.2" text-anchor="middle">${v}</text>`; });
      nf.forEach((v, i) => { s += `<text x="${n2(x + 2)}" y="${n2(y + 2.6 + i * 2.8)}" font-size="2.2" text-anchor="middle">${v}</text>`; });
      s += '</g>';
      void x1; void x2;
    }
    return s + '</g>';
  };

  C.alternar = function () {
    C.ativo = !C.ativo;
    U.salvarPref('caminhos', C.ativo);
    if (FW.editor) FW.editor.desenhar();
    FW.emit('comandos');
  };
})();
