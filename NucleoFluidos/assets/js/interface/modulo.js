/* Módulo digital: dois cliques abrem o circuito interno numa aba própria.
 * Cada mudança na aba interna é gravada de volta em props.circuito do módulo, na aba de origem.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const B = FW.biblioteca;

  /** Garante entradas I1…In e saídas Q1…Qn no circuito interno (quando o módulo passa de 8 para 16). */
  function completar(circ, n) {
    const tem = new Set(circ.componentes.map((c) => (c.des || '').trim().toUpperCase()));
    for (let i = 1; i <= n; i++) {
      if (!tem.has('I' + i)) circ.componentes.push({ id: U.novoId('mi'), tipo: 'entradaDigital', x: 20, y: 15 + (i - 1) * 15, rot: 0, espH: false, espV: false, des: 'I' + i, props: {} });
      if (!tem.has('Q' + i)) circ.componentes.push({ id: U.novoId('mq'), tipo: 'saidaDigital', x: 160, y: 15 + (i - 1) * 15, rot: 0, espH: false, espV: false, des: 'Q' + i, props: {} });
    }
    return circ;
  }

  FW.modulo = {
    completar,
    abrir(c) {
      if (FW.sim) FW.sim.parar();
      const pai = FW.abas.abaAtiva();
      // já aberto: só ativa a aba
      const aberta = FW.abas.lista.find((a) => a.moduloPai && a.moduloPai.aba === pai && a.moduloPai.id === c.id);
      if (aberta) { FW.abas.ativarAba(aberta); return; }
      const n = B.prop(c, 'entradas') === '16' ? 16 : 8;
      const circ = completar(U.clonar(B.prop(c, 'circuito') || B.circuitoModulo(n)), n);
      const doc = {
        formato: 'fluidweb', versaoFormato: FW.FORMATO_ARQUIVO, edicao: FW.doc.atual.edicao,
        folha: Object.assign({}, FW.doc.atual.folha, { formato: n > 8 ? 'A3' : 'A4', orientacao: 'retrato' }),
        carimbo: Object.assign({}, FW.doc.atual.carimbo, { titulo: FW.t('comp.moduloDigital.nome') + (c.des ? ' ' + c.des : '') }),
        componentes: circ.componentes, linhas: circ.linhas,
      };
      const nome = (pai && pai.nome ? pai.nome.replace(/\.(fwh|fwp)$/i, '') + ' › ' : '') + (c.des || FW.t('comp.moduloDigital.nome'));
      FW.abas.nova();
      FW.doc.carregar(doc, nome);
      const aba = FW.abas.abaAtiva();
      aba.moduloPai = { aba: pai, id: c.id };
      FW.emit('documento');
      FW.emit('dica', FW.t('modulo.dica'));
    },
  };

  // cada mudança na aba interna vai para o módulo na aba de origem
  FW.on('documento', () => {
    if (!FW.abas || !FW.abas.abaAtiva) return;
    const lista = FW.abas.lista;
    const aba = lista && lista.find((a) => a.atual === FW.doc.atual);
    if (!aba || !aba.moduloPai) return;
    const { aba: pai, id } = aba.moduloPai;
    if (!lista.includes(pai) || !pai.atual) return;
    const comp = pai.atual.componentes.find((q) => q.id === id);
    if (!comp) return;
    comp.props = comp.props || {};
    comp.props.circuito = { componentes: U.clonar(FW.doc.atual.componentes), linhas: U.clonar(FW.doc.atual.linhas) };
    if (FW.doc.alterado) pai.alterado = true;
  });
})();
