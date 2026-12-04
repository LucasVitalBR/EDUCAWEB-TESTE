/* Tradução: FW.t('chave', {variavel: valor}) devolve o texto do idioma ativo. */
(function () {
  'use strict';
  const FW = window.FW;

  FW.idioma = 'pt-BR';

  FW.t = function (chave, vars) {
    const tabela = FW.idiomas[FW.idioma] || {};
    let txt = tabela[chave];
    if (txt === undefined) {
      console.warn('[EducaWEB] texto sem tradução:', chave);
      return chave;
    }
    if (typeof txt === 'string') txt = txt.replace(/\{app\}/g, FW.nomeApp());
    if (typeof txt === 'string' && vars) {
      txt = txt.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    }
    return txt;
  };
})();
