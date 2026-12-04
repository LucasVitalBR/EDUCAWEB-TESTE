/* Biblioteca de componentes à esquerda, em árvore:
 * pastas que abrem e fecham, cada uma com os símbolos. Arraste até a folha (ou clique para inserir).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;

  const ICONE_FAMILIA = { alimentacao: 'alimentacao', direcionais: 'direcionais', bloqueio: 'bloqueio', pressao: 'pressao', atuadores: 'atuadores', medicao: 'medicao', conexoes: 'conexoes2', eletrica: 'eletrica', ladder: 'ladder', digital: 'digital', grafcet: 'grafcet', analogico: 'analogico', diagramas: 'diagrama', desenho: 'imagem' };
  const semAcento = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  FW.paleta = {
    montar(el) {
      const itens = FW.biblioteca.itens(FW.edicao);
      const fechadas = new Set(U.pref('pastasFechadas.' + FW.edicao, []));
      el.innerHTML =
        `<div class="fw-pal-cab">${U.esc(FW.t('paleta.titulo'))}</div>` +
        `<div class="fw-pal-busca"><span class="fw-pal-busca-ic">${FW.icone('buscar')}</span><input type="search" placeholder="${U.esc(FW.t('paleta.buscar'))}" aria-label="${U.esc(FW.t('paleta.buscar'))}"></div>` +
        '<div class="fw-arvore" role="tree"></div>';
      const arvore = el.querySelector('.fw-arvore');
      const busca = el.querySelector('input');

      function cartao(it) {
        const t = U.el(`<button class="fw-tile" draggable="true" data-item="${it.chave}" data-tipo="${it.tipo}" role="treeitem"><span class="fw-tile-sym">${FW.biblioteca.miniatura(it.tipo, it.props)}</span><span class="fw-tile-nome"></span></button>`);
        t.querySelector('.fw-tile-nome').textContent = it.nome();
        t.title = it.nome() + '\n' + FW.t('paleta.dicaArrastar');
        t.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/fluidweb-item', JSON.stringify({ tipo: it.tipo, props: it.props }));
          e.dataTransfer.effectAllowed = 'copy';
        });
        t.addEventListener('click', () => FW.editor.inserirNoMeio(it.tipo, it.props));
        return t;
      }

      function mostrar() {
        const q = semAcento(busca.value.trim());
        arvore.innerHTML = '';
        let total = 0;
        for (const f of FW.biblioteca.FAMILIAS) {
          const lista = itens.filter((it) => it.familia === f && (!q || semAcento(it.nome()).includes(q)));
          if (!lista.length) continue;
          total += lista.length;
          const aberta = q || !fechadas.has(f);
          const pasta = U.el(`<div class="fw-pasta${aberta ? ' is-aberta' : ''}" data-fam="${f}">
            <button class="fw-pasta-cab" aria-expanded="${aberta}"><span class="fw-pasta-seta"></span><span class="fw-pasta-ic">${FW.icone(ICONE_FAMILIA[f])}</span><span class="fw-pasta-nome"></span><span class="fw-pasta-n">${lista.length}</span></button>
            <div class="fw-tile-grade"></div></div>`);
          pasta.querySelector('.fw-pasta-nome').textContent = FW.t('familia.' + f);
          pasta.querySelector('.fw-pasta-cab').addEventListener('click', () => {
            if (q) return;
            fechadas.has(f) ? fechadas.delete(f) : fechadas.add(f);
            U.salvarPref('pastasFechadas.' + FW.edicao, [...fechadas]);
            mostrar();
          });
          const grade = pasta.querySelector('.fw-tile-grade');
          if (aberta) lista.forEach((it) => grade.appendChild(cartao(it)));
          arvore.appendChild(pasta);
        }
        if (!total) {
          const v = U.el('<div class="fw-pal-vazio"></div>');
          v.textContent = FW.t('paleta.nada');
          arvore.appendChild(v);
        }
      }

      busca.addEventListener('input', mostrar);
      mostrar();
    },
  };
})();
