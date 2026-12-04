/* Guia de simbologia: folha A4 de estudo com os símbolos da biblioteca da edição aberta
 * (Hidráulica ou Pneumática), com letra, conexões e "como funciona". Zoom na tela e
 * "Imprimir / salvar PDF" pelo diálogo de impressão do navegador. Mesmo padrão do guia do ComandoWEB.
 * Os símbolos, nomes e textos vêm da própria biblioteca (FW.biblioteca + i18n), sem lista duplicada. */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const B = FW.biblioteca;

  /** Seções do guia: famílias da biblioteca, na ordem em que aparecem. */
  const SECOES = ['alimentacao', 'direcionais', 'bloqueio', 'pressao', 'atuadores', 'medicao', 'conexoes', 'eletrica'];

  const LETRAS = {
    H: [
      ['0Z', 'Unidade hidráulica, filtro, resfriador, acumulador'],
      ['0P', 'Bomba'],
      ['0V', 'Válvulas da alimentação (limitadora, redutora, registro)'],
      ['1A, 2A…', 'Atuadores: cilindros e motores (o 1.º número é o circuito)'],
      ['1V, 2V…', 'Válvulas do circuito: direcionais, retenção, vazão'],
      ['1S / B', 'Sensores, fins de curso e pressostatos'],
      ['1Y', 'Solenoides das válvulas'],
      ['1A1, 1V2…', 'Letra + número de ordem dentro do circuito'],
    ],
    P: [
      ['0Z', 'Unidade de conservação, filtro, secador, fonte de ar'],
      ['0P', 'Compressor'],
      ['0V', 'Válvulas da alimentação (redutora, registro)'],
      ['1A, 2A…', 'Atuadores: cilindros, motores, ventosas (o 1.º número é o circuito)'],
      ['1V, 2V…', 'Válvulas do circuito: direcionais, retenção, vazão'],
      ['1S / B', 'Sensores, fins de curso e pressostatos'],
      ['1Y', 'Solenoides das válvulas'],
      ['1A1, 1V2…', 'Letra + número de ordem dentro do circuito'],
    ],
  };

  const CONEXOES = {
    H: [
      ['P', 'Pressão (entrada de óleo da bomba)'],
      ['T', 'Tanque (retorno)'],
      ['A, B', 'Utilizações: vão para o atuador'],
      ['X, Y', 'Pilotos externos'],
      ['L', 'Dreno'],
      ['C, D', 'Conexões de blocos e válvulas especiais'],
    ],
    P: [
      ['1', 'Alimentação de ar (pressão)'],
      ['2, 4', 'Utilizações: vão para o atuador'],
      ['3, 5', 'Escapes (exaustão)'],
      ['12, 14', 'Pilotos: 14 liga 1→4; 12 liga 1→2'],
      ['10', 'Piloto que fecha a passagem (retorno por mola ou ar)'],
      ['A, B', 'Utilizações em módulos e válvulas de bloco'],
    ],
  };

  const NORMAS = {
    H: 'Símbolos conforme ISO 1219-1 (ABNT NBR 8896) · identificação conforme ISO 1219-2',
    P: 'Símbolos conforme ISO 1219-1 (ABNT NBR 8897) · conexões conforme ISO 5599 · identificação conforme ISO 1219-2',
  };

  function rotulosDasPortas(item) {
    const d = B.def(item.tipo);
    try {
      const c = { id: 'guia', tipo: item.tipo, x: 0, y: 0, rot: 0, props: Object.assign(B.propsPadrao(item.tipo), item.props || {}) };
      const r = d.portas(c).filter((p) => p.tipo === 'fluido' && p.rotulo).map((p) => p.rotulo);
      return r.length ? Array.from(new Set(r)).join(' · ') : '';
    } catch (e) { return ''; }
  }

  function texto(tipo, chave) {
    const v = FW.t('comp.' + tipo + '.' + chave);
    return v && !String(v).startsWith('comp.') ? v : '';
  }

  function montarFolha() {
    const ed = FW.edicao === 'P' ? 'P' : 'H';
    const itens = B.itens(ed);
    let total = 0;
    const vistos = {};
    const linhas = SECOES.map((fam) => {
      const lista = itens.filter((i) => i.familia === fam);
      if (!lista.length) return '';
      const corpo = lista.map((it) => {
        total++;
        const d = B.def(it.tipo);
        const repetido = vistos[it.tipo];
        vistos[it.tipo] = true;
        const ligar = repetido ? '' : texto(it.tipo, 'ligar');
        const funciona = repetido ? `Variante pronta de «${d.nome()}»: mesmo princípio, com as posições e os acionamentos indicados no nome.` : texto(it.tipo, 'funciona');
        const portas = rotulosDasPortas(it);
        return `<tr><td class="sg-sym">${B.miniatura(it.tipo, it.props)}</td>
          <td class="sg-name"><b>${U.esc(it.nome())}</b>${d.prefixo ? `<span class="sg-code">${U.esc(d.prefixo)}</span>` : ''}${portas ? `<span class="sg-pins">Conexões: ${U.esc(portas)}</span>` : ''}</td>
          <td class="sg-desc">${U.esc(funciona)}${ligar ? `<div class="sg-wire"><b>Ligação:</b> ${U.esc(ligar)}</div>` : ''}</td></tr>`;
      }).join('');
      return `<tr class="sg-sec"><td colspan="3">${U.esc(FW.t('familia.' + fam))}</td></tr>${corpo}`;
    }).join('');
    const mini = (l) => `<table class="sg-mini">${l.map(([a, b]) => `<tr><td>${U.esc(a)}</td><td>${U.esc(b)}</td></tr>`).join('')}</table>`;
    const nomeEd = ed === 'H' ? 'Hidráulica' : 'Pneumática';
    return `<div class="sg-sheet">
      <header class="sg-head"><div><h1>Guia de Simbologia — ${nomeEd}</h1><p>${U.esc(NORMAS[ed])} · ${total} símbolos</p></div><div class="sg-brand">${U.esc(FW.nomeApp())}<small>${U.esc(FW.VERSAO_ROTULO || '')}</small></div></header>
      <div class="sg-boxes">
        <div><h2>Letras de identificação</h2>${mini(LETRAS[ed])}</div>
        <div><h2>Conexões</h2>${mini(CONEXOES[ed])}</div>
      </div>
      <table class="sg-table"><thead><tr><th>Símbolo</th><th>Nome · letra · conexões</th><th>Como funciona</th></tr></thead><tbody>${linhas}</tbody></table>
      <footer class="sg-foot">${U.esc(FW.nomeApp())} — guia de estudo. Idealizado por Lucas Ferreira Vital &amp; Ederson Ivan Cardoso. Todos os direitos reservados.</footer>
    </div>`;
  }

  let janela = null;

  function abrir() {
    if (janela) janela.remove();
    janela = document.createElement('div');
    janela.id = 'fw-symguide';
    const bt = (acao, icone, rotulo, titulo, extra) => `<button class="fw-btn${extra || ''}" data-sg="${acao}"${titulo ? ` title="${U.esc(titulo)}"` : ''}>${FW.icone(icone)}${rotulo ? `<span>${U.esc(rotulo)}</span>` : ''}</button>`;
    janela.innerHTML = `<div class="sg-bar"><b>${FW.icone('normas')}<span>Guia de simbologia</span></b><span class="fw-flex"></span>
      <span class="sg-zoom">${bt('zout', 'zoomMenos', '', 'Diminuir (Ctrl + rolar para baixo)')}${bt('zreset', 'zoom100', '100%', 'Voltar a 100% (Ctrl+0)', ' sg-zval')}${bt('zin', 'zoomMais', '', 'Aumentar (Ctrl + rolar para cima)')}</span>
      ${bt('print', 'imprimir', 'Imprimir / salvar PDF', 'No diálogo de impressão, escolha "Salvar como PDF"', ' fw-btn-primario')}
      ${bt('close', 'fechar', 'Fechar', '')}</div>
      <div class="sg-scroll">${montarFolha()}</div>`;
    document.body.appendChild(janela);

    const rolagem = janela.querySelector('.sg-scroll');
    const folha = janela.querySelector('.sg-sheet');
    const rotuloZoom = janela.querySelector('.sg-zval span');
    let z = 1;
    const zoom = (novo, cx, cy) => {
      novo = Math.min(3, Math.max(0.5, Math.round(novo * 100) / 100));
      if (novo === z) return;
      const r = rolagem.getBoundingClientRect();
      const px = (cx == null ? r.left + r.width / 2 : cx) - r.left;
      const py = (cy == null ? r.top + r.height / 2 : cy) - r.top;
      const x = (rolagem.scrollLeft + px) / z, y = (rolagem.scrollTop + py) / z;
      z = novo;
      folha.style.zoom = String(z);
      rotuloZoom.textContent = Math.round(z * 100) + '%';
      rolagem.scrollLeft = x * z - px;
      rolagem.scrollTop = y * z - py;
    };
    rolagem.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY);
    }, { passive: false });
    janela.querySelector('[data-sg="zin"]').addEventListener('click', () => zoom(z * 1.2));
    janela.querySelector('[data-sg="zout"]').addEventListener('click', () => zoom(z / 1.2));
    janela.querySelector('[data-sg="zreset"]').addEventListener('click', () => zoom(1));

    const fechar = () => {
      if (janela) janela.remove();
      janela = null;
      document.removeEventListener('keydown', tecla, true);
    };
    const tecla = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
      if (!e.ctrlKey && !e.metaKey) return;
      const fazer = e.key === '+' || e.key === '=' ? () => zoom(z * 1.2) : e.key === '-' ? () => zoom(z / 1.2) : e.key === '0' ? () => zoom(1) : null;
      if (fazer) { e.preventDefault(); e.stopPropagation(); fazer(); }
    };
    document.addEventListener('keydown', tecla, true);
    janela.querySelector('[data-sg="close"]').addEventListener('click', fechar);
    janela.querySelector('[data-sg="print"]').addEventListener('click', () => {
      folha.style.zoom = '1';
      document.body.classList.add('sg-printing');
      const depois = () => {
        document.body.classList.remove('sg-printing');
        folha.style.zoom = String(z);
        window.removeEventListener('afterprint', depois);
      };
      window.addEventListener('afterprint', depois);
      setTimeout(() => window.print(), 30);
    });
  }

  FW.guiaSimbologia = { abrir, montarFolha };
})();
