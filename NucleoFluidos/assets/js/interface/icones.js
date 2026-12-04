/* Ícones da interface (traço 24×24, desenho próprio). FW.icone('nome') devolve o SVG. */
(function () {
  'use strict';
  const FW = window.FW;

  const P = {
    novo: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>',
    abrir: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v2"/><path d="M3 7v11a1 1 0 0 0 1 1h14l3-8H7l-3 8"/>',
    salvar: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    imprimir: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="1.5"/><path d="M7 14h10v7H7z"/>',
    imagem: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    folha: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M12 19v-5h9"/>',
    carimbo: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M11 13h10M11 13v6M16 13v6"/>',
    inicio: '<path d="m3 11 9-7 9 7"/><path d="M5 10v10h14V10"/>',
    desfazer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    refazer: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    recortar: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.1 16 19 4M15.9 16 5 4"/>',
    copiar: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    colar: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6"/>',
    duplicar: '<rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/>',
    apagar: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    girar: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    espelharH: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7 3 17h6zM15 7l6 10h-6z"/>',
    espelharV: '<path d="M3 12h18" stroke-dasharray="2 2"/><path d="M7 9 17 3v6zM7 15l10 6v-6z"/>',
    zoomTudo: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    zoomMais: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M10.5 7.5v6M7.5 10.5h6"/>',
    zoomMenos: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M7.5 10.5h6"/>',
    zoom100: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8M9.5 8l1.5-1v7"/>',
    grade: '<path d="M4 4h.01M10 4h.01M16 4h.01M4 10h.01M10 10h.01M16 10h.01M4 16h.01M10 16h.01M16 16h.01M20 4h.01M20 10h.01M20 16h.01M4 20h.01M10 20h.01M16 20h.01M20 20h.01" stroke-width="3" stroke-linecap="round"/>',
    paleta: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    conexoes: '<circle cx="6" cy="12" r="2.5"/><path d="M8.5 12H15M15 8h5v8h-5z"/>',
    bug: '<path d="m8 2 1.88 1.88M14.12 3.88 16 2M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6.5 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
    tema: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    iniciar: '<path d="M7 4v16l13-8z"/>',
    pausar: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    parar: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    diagrama: '<path d="M3 4v16h18"/><path d="M6 15h3l3-7h3l3 7h2"/>',
    verificar: '<path d="M9 12l2 2 4-4"/><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
    sobre: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    atalhos: '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
    normas: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    pdf: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    ajuda: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    chevEsq: '<path d="m15 18-6-6 6-6"/>',
    chevDir: '<path d="m9 18 6-6-6-6"/>',
    baixar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    texto: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    retangulo: '<rect x="3.5" y="6" width="17" height="12" rx="1"/>',
    elipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
    linhaD: '<path d="M4 19 20 5"/><path d="M14 5h6v6"/>',
    dividir: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    passo: '<path d="M5 5v14l9-7z"/><path d="M18 5v14"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    selecionarTudo: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    propriedades: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    unidade: '<path d="M4 18 12 6l8 12"/><path d="M8 13h8"/>',
    // família da paleta
    alimentacao: '<circle cx="12" cy="13" r="7"/><path d="M12 6l-3.5 5h7z" fill="currentColor"/>',
    direcionais: '<rect x="2.5" y="7" width="9.5" height="10"/><rect x="12" y="7" width="9.5" height="10"/><path d="M5 17l4.5-8.5M14.5 9v6M19 9v6"/>',
    bloqueio: '<path d="M8 8l4 7 4-7"/><circle cx="12" cy="9.5" r="2.4"/><path d="M12 3v4M12 15v6"/>',
    pressao: '<rect x="6" y="5" width="12" height="14"/><path d="M10 17V8M8.5 9.5 10 7.5l1.5 2M18 12h1.5l1-2 1 4"/>',
    atuadores: '<rect x="2" y="8" width="13" height="8"/><path d="M7 8v8M7 12h15" stroke-width="2"/>',
    medicao: '<circle cx="12" cy="11" r="7"/><path d="M9 14l6-6M12 18v3"/>',
    conexoes2: '<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M3 12h18M12 12v9"/>',
    eletrica: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    ladder: '<path d="M4 3v18M20 3v18M4 12h5M15 12h5M9 8v8M15 8v8"/>',
    digital: '<rect x="5" y="5" width="14" height="14" rx="1.5"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3M9 10h2v4h2v-4h2"/>',
    grafcet: '<rect x="7" y="2.5" width="10" height="6"/><rect x="7" y="15.5" width="10" height="6"/><path d="M12 8.5v7M8.5 12h7"/>',
    analogico: '<path d="M2 12c2.5-7 5-7 7.5 0s5 7 7.5 0 3-4 5-4"/><path d="M2 20h20" opacity=".5"/>',
  };

  FW.icone = function (nome, cls) {
    const d = P[nome] || P.sobre;
    return `<svg class="fw-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  };

  /** Logotipo EducaWEB: hexágono com E + L sobrepostos (identidade de 17/11/2026). Cores via --mk-hex/--mk-e. */
  FW.logo = function () {
    return '<svg class="fw-logo" viewBox="0 0 64 64" aria-hidden="true">' +
      '<defs><mask id="mEW" maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><rect width="48" height="48" fill="#fff"/><g fill="#000"><rect x="13.5" y="0.5" width="12" height="37"/><rect x="13.5" y="0.5" width="31" height="12"/><rect x="13.5" y="13" width="25" height="12"/><rect x="13.5" y="25.5" width="31" height="12"/></g></mask></defs><polygon class="mk-hex" points="32,4 56,18 56,46 32,60 8,46 8,18" fill="#0F2236" stroke="#0F2236" stroke-width="5" stroke-linejoin="round"/><g transform="translate(14 14) scale(0.75)"><g mask="url(#mEW)" fill="#EE7A10"><rect x="6" y="9" width="7" height="37" rx="1.5"/><rect x="6" y="39" width="30" height="7" rx="1.5"/></g><g class="mk-e" fill="#F5F6F8"><rect x="16" y="3" width="7" height="32" rx="1.5"/><rect x="16" y="3" width="26" height="7" rx="1.5"/><rect x="16" y="15.5" width="20" height="7" rx="1.5"/><rect x="16" y="28" width="26" height="7" rx="1.5"/></g></g>' + '</svg>';
  };
})();
