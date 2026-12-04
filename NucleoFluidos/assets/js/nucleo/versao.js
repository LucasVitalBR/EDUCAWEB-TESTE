/* Versão e histórico.
 * Regra: cada entrega sobe a versão e ganha UMA linha no topo do HISTORICO.
 * 0.x = Beta (em desenvolvimento) · 1.0 = primeira versão para uso nas turmas.
 */
(function () {
  'use strict';
  const FW = window.FW;

  FW.HISTORICO = [
    ['0.80', 'Válvula com mais de um acionamento por lado (esq2/dir2; solenoide + piloto = servopilotada); piloto com novo desenho; componentes entram sem identificação; nome do sensor da válvula em caixa destacada; menu Ajuda como no ComandoWEB, com a norma de simbologia em leitor de PDF em tela cheia; símbolos das válvulas OU, E, reguladora unidirecional e orifício conforme as referências; esfera da OU e êmbolo da E se movem na simulação; reguladora unidirecional mais fina; nova Fonte hidráulica (triângulo cheio, fluxo hidráulico); círculo verde do vínculo só ao passar o mouse; nomes dos sensores do cilindro em retângulo; rolete escamoteável (ida, volta, dois sentidos) na lista de acionamentos; salvar confere se o arquivo ficou com conteúdo (0 KB) e cai no download; no painel do VS Code vai direto ao download; símbolos de bloqueio e vazão padronizados; números das conexões sem sobreposição (posicionamento automático); unidade condicionadora simplificada com o símbolo novo (retângulo com manômetro e escape tracejado); manômetro com o valor da linha em cima; leituras da simulação sem sobreposição; bobinas elétricas na mesma proporção, com o solenoide ligado ao símbolo da válvula; nome do solenoide da válvula em retângulo, na frente do acionamento; vínculo solenoide ↔ bobina com o círculo verde no mouse, também nos proporcionais; reservatório de ar mostra a pressão e o ar armazenado; unidades de pressão mostram a pressão da linha; unidade condicionadora completa como item direto da paleta'],
    ['0.79', 'Textos e créditos sem referência a outros programas; novo símbolo do solenoide; sensores da válvula (rolete e solenoide) e do cilindro em círculo destacado: dois cliques abrem a janela do nome / dos sensores'],
    ['0.78', 'Nova marca EducaWEB: logo em hexágono e ícone da aba; o programa passa a se chamar HidráulicaWEB e PneumáticaWEB, em pastas próprias'],
  ];

  FW.VERSAO = FW.HISTORICO[0][0];
  /** Nome do programa conforme a edição aberta (HidráulicaWEB / PneumáticaWEB). */
  FW.nomeApp = function () {
    return FW.edicao === 'P' ? 'PneumáticaWEB' : FW.edicao === 'H' ? 'HidráulicaWEB' : 'HidráulicaWEB e PneumáticaWEB';
  };
  FW.ESTAGIO = 'Beta';
  // Formulário "Reportar erro" (Google Forms, respostas numa planilha). Abre já com o programa e a versão preenchidos.
  FW.URL_REPORTAR = 'https://docs.google.com/forms/d/e/1FAIpQLScvwhxR_dPJLsjz-sLVfchfGrIAKXNVmgeXWEyI-qpZTwqw0g/viewform';
  FW.urlReportar = function () {
    const prog = FW.nomeApp();
    return FW.URL_REPORTAR + '?usp=pp_url&entry.1089698257=' + encodeURIComponent(prog) + '&entry.1902876557=' + encodeURIComponent(FW.VERSAO_ROTULO);
  };
  FW.VERSAO_ROTULO = 'v' + FW.VERSAO + ' ' + FW.ESTAGIO;
  FW.CREDITOS = {
    idealizadores: 'Lucas Ferreira Vital e Ederson Ivan Cardoso',
    desenvolvedor: 'Lucas Ferreira Vital',
  };
})();
