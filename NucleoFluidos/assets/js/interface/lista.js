/* Lista de componentes: tabela na folha com a identificação e o nome de cada componente
 * do circuito, sempre atualizada; agrupa os iguais sem identificação (quantidade). Arquivo > Exportar lista (CSV).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const S = FW.sym;
  const B = FW.biblioteca;
  const r2 = (v) => Math.round(v * 100) / 100;
  const FORA = ['juncao', 'listaPecas', 'listaBornes', 'grafcetParcial', 'sincronizacao', 'diagramaEstado', 'diagramaFuncional', 'texto', 'imagem', 'retangulo', 'elipse', 'linhaDesenho'];

  /** Linhas da lista: [{des, nome, qtd}] em ordem natural da identificação (1A1, 1V1, 1V2 … 2A1). */
  function linhas(doc) {
    doc = doc || FW.doc.atual;
    if (!doc) return [];
    const r = [], sem = {};
    for (const c of doc.componentes) {
      if (FORA.includes(c.tipo)) continue;
      const def = B.def(c.tipo);
      if (!def) continue;
      const nome = def.nome(c);
      if (c.des) r.push({ des: c.des, nome, qtd: 1 });
      else (sem[nome] = sem[nome] || { des: '', nome, qtd: 0 }).qtd++;
    }
    const nat = (a, b) => a.des.localeCompare(b.des, 'pt-BR', { numeric: true });
    return r.sort(nat).concat(Object.values(sem).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
  }

  const ALT = 5, CAB = 6;
  const larguras = (c) => { const w = Number(B.prop(c, 'largura')) || 120; return [Math.min(30, w * 0.22), w - Math.min(30, w * 0.22) - 14, 14]; };

  B.registrar({
    id: 'listaPecas', familia: 'diagramas', prefixo: '',
    caixa: (c) => [0, 0, Number(B.prop(c, 'largura')) || 120, CAB + Math.max(1, linhas().length) * ALT],
    portas: () => [],
    desenhar(c) {
      const ls = linhas();
      const [w1, w2, w3] = larguras(c), W = w1 + w2 + w3, H = CAB + Math.max(1, ls.length) * ALT;
      let s = S.ret(0, 0, W, H, 'b') + S.ret(0, 0, W, H) + S.linha(0, CAB, W, CAB) + S.linha(w1, 0, w1, H) + S.linha(w1 + w2, 0, w1 + w2, H);
      s += S.texto(1.2, CAB / 2, FW.t('lista.des'), 2.4, 'start') + S.texto(w1 + 1.2, CAB / 2, FW.t('lista.nome'), 2.4, 'start') + S.texto(w1 + w2 + w3 / 2, CAB / 2, FW.t('lista.qtd'), 2.4);
      ls.forEach((l, i) => {
        const y = CAB + i * ALT;
        if (i) s += `<line x1="0" y1="${r2(y)}" x2="${r2(W)}" y2="${r2(y)}" stroke-width="0.12"/>`;
        const nome = l.nome.length > w2 / 1.25 ? l.nome.slice(0, Math.floor(w2 / 1.25) - 1) + '…' : l.nome;
        s += S.texto(1.2, y + ALT / 2, l.des, 2.4, 'start') + S.texto(w1 + 1.2, y + ALT / 2, nome, 2.2, 'start') + S.texto(w1 + w2 + w3 / 2, y + ALT / 2, String(l.qtd), 2.2);
      });
      if (!ls.length) s += S.texto(W / 2, CAB + ALT / 2, FW.t('lista.vazia'), 2.2);
      return s;
    },
    props: [{ chave: 'largura', unidade: 'mm', min: 60, max: 300, padrao: 120 }],
    redimensionar: (c, lx) => ({ largura: Math.max(60, Math.min(300, Math.round(lx))) }),
    miniatura: () => ({ svg: S.ret(0, 0, 24, 18) + S.linha(0, 4, 24, 4) + S.linha(7, 0, 7, 18) + S.linha(0, 8.5, 24, 8.5) + S.linha(0, 13, 24, 13), caixa: [0, 0, 24, 18] }),
  });

  function csv() {
    const ls = linhas();
    const q = (t) => '"' + String(t).replace(/"/g, '""') + '"';
    return [[FW.t('lista.des'), FW.t('lista.nome'), FW.t('lista.qtd')].map(q).join(';')].concat(ls.map((l) => [l.des, l.nome, l.qtd].map(q).join(';'))).join('\r\n');
  }
  function exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv()], { type: 'text/csv' }));
    a.download = (FW.doc.nome || 'circuito') + ' - lista de componentes.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  FW.lista = { linhas, csv, exportar };
})();
