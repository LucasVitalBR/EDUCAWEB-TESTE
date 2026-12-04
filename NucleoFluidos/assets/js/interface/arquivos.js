/* Arquivos: salvar/abrir .fwh e .fwp, imprimir, exportar SVG/PNG, folha, carimbo e verificação (F6). */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const D = FW.doc;

  const ext = () => (D.atual.edicao === 'P' ? 'fwp' : 'fwh');

  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  const semExt = (n) => n.replace(/\.(fwh|fwp|ct|json)$/i, '');

  /** Gravar direto na pasta (seletor de arquivos) não funciona em todo ambiente: o painel do VS Code (Electron) deixa
   *  escolher a pasta, cria o arquivo vazio e nega a gravação. Nesses casos vai direto para o download normal. */
  const semGravacaoDireta = () => FW.arquivos.semGravacao || /Electron|Code\//.test(navigator.userAgent);

  FW.arquivos = {
    async salvar(como) {
      const texto = D.serializar();
      const sugestao = D.nome + '.' + ext();
      let handle = como ? null : D.arquivo;
      if (!handle && window.showSaveFilePicker && !semGravacaoDireta()) {
        try {
          handle = await window.showSaveFilePicker({
            suggestedName: sugestao,
            types: [{ description: FW.t('arquivo.tipo.' + D.atual.edicao), accept: { 'application/json': ['.' + ext()] } }],
          });
        } catch (e) {
          if (e && e.name === 'AbortError') return false;
          handle = null;
        }
      }
      let gravou = false;
      if (handle) {
        try {
          const w = await handle.createWritable();
          await w.write(texto);
          await w.close();
          // confere se o arquivo ficou mesmo com o conteúdo: pastas sincronizadas (OneDrive) podem deixá-lo com 0 KB sem dar erro
          const f = await handle.getFile();
          if (f.size < texto.length) throw new Error(f.size + ' bytes gravados de ' + texto.length);
          D.arquivo = handle;
          D.nome = semExt(handle.name);
          gravou = true;
        } catch (e) {
          D.arquivo = null; // na próxima vez pergunta de novo onde salvar
          const negado = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
          if (negado) FW.arquivos.semGravacao = true; // as próximas vezes já vão direto para o download
          FW.ui.aviso(negado ? FW.t('arquivo.semGravacaoDireta') : FW.t('arquivo.falhaGravar', { motivo: (e && e.message) || String(e) }), 'erro');
        }
      }
      if (!gravou) {
        const nome = handle && handle.name ? handle.name : sugestao;
        D.nome = semExt(nome);
        baixar(new Blob([texto], { type: 'application/json' }), nome);
      }
      D.alterado = false;
      FW.emit('documento');
      FW.ui.aviso(FW.t('arquivo.salvo', { nome: D.nome + '.' + ext() }), 'ok');
      return true;
    },

    abrir() {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.fwh,.fwp,.ct,.json';
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0];
        if (f) FW.arquivos.lerArquivo(f);
      });
      inp.click();
    },

    lerArquivo(f) {
      if (f.size === 0) { FW.ui.aviso(FW.t('arquivo.vazio', { nome: f.name }), 'erro'); return; }
      if (/\.ct$/i.test(f.name)) {
        // circuito : lido como binário e convertido (assets/js/compat/ct.js)
        const lb = new FileReader();
        lb.onload = () => FW.ct.abrir(lb.result, semExt(f.name));
        lb.readAsArrayBuffer(f);
        return;
      }
      const leitor = new FileReader();
      leitor.onload = () => FW.arquivos.abrirTexto(String(leitor.result), f.name);
      leitor.readAsText(f);
    },

    abrirTexto(texto, nome) {
      let obj;
      try { obj = JSON.parse(texto); } catch (e) { obj = null; }
      if (!obj || obj.formato !== 'fluidweb') { FW.ui.aviso(FW.t('arquivo.invalido'), 'erro'); return false; }
      if (obj.edicao !== FW.edicao) {
        FW.ui.aviso(FW.t('arquivo.outraEdicao', { edicao: FW.t('edicao.' + obj.edicao) }), 'erro');
        return false;
      }
      FW.abas.abrir(obj, semExt(nome || 'Desenho'));
      return true;
    },

    imprimir() {
      const caixa = U.el('<div id="fw-impressao"></div>');
      caixa.innerHTML = FW.render.svgFolha(D.atual);
      const [W, H] = D.tamanhoFolha();
      const est = U.el(`<style id="fw-pagina">@page{size:${W}mm ${H}mm;margin:0}</style>`);
      document.body.append(caixa, est);
      const limpar = () => { caixa.remove(); est.remove(); window.removeEventListener('afterprint', limpar); };
      window.addEventListener('afterprint', limpar);
      window.print();
      setTimeout(limpar, 1000);
    },

    exportarSvg() {
      baixar(new Blob([FW.render.svgFolha(D.atual)], { type: 'image/svg+xml' }), D.nome + '.svg');
    },

    exportarPng() {
      const [W, H] = D.tamanhoFolha();
      const esc = 8; // px por mm (~200 dpi)
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = W * esc; cv.height = H * esc;
        const g = cv.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob((b) => baixar(b, D.nome + '.png'), 'image/png');
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(FW.render.svgFolha(D.atual));
    },

    async configurarFolha() {
      const f = D.atual.folha;
      const r = await FW.ui.formulario(FW.t('folha.titulo'), [
        { chave: 'formato', rotulo: FW.t('folha.formato'), tipo: 'select', opcoes: Object.keys(FW.FORMATOS).map((k) => [k, k]), valor: f.formato },
        { chave: 'orientacao', rotulo: FW.t('folha.orientacao'), tipo: 'select', opcoes: [['paisagem', FW.t('folha.paisagem')], ['retrato', FW.t('folha.retrato')]], valor: f.orientacao },
      ]);
      if (!r) return;
      D.mudar((doc) => { doc.folha.formato = r.formato; doc.folha.orientacao = r.orientacao; });
      FW.editor.zoomFolha();
    },

    async carimbo() {
      const c = D.atual.carimbo;
      const campos = ['entidade', 'titulo', 'desenhista', 'data', 'folha'].map((k) => ({
        chave: k, rotulo: FW.t(k === 'titulo' ? 'carimbo.tituloDesenho' : 'carimbo.' + k), valor: c[k] || '',
      }));
      const r = await FW.ui.formulario(FW.t('carimbo.titulo'), campos);
      if (!r) return;
      D.mudar((doc) => Object.assign(doc.carimbo, r));
    },
  };

  /* ---------------- verificação do desenho (F6) ---------------- */

  FW.verificar = function () {
    const doc = D.atual;
    const problemas = [];
    const usadas = FW.editor.portasUsadas();
    let abertas = 0;
    for (const c of doc.componentes) {
      if (c.tipo === 'juncao') continue;
      for (const p of FW.geo.portas(c)) if (!usadas.has(c.id + ':' + p.id)) abertas++;
    }
    if (abertas) problemas.push(FW.t('verif.abertas', { n: abertas }));

    let sobre = 0;
    const cx = doc.componentes.filter((c) => c.tipo !== 'juncao').map((c) => FW.geo.caixa(c));
    for (let i = 0; i < cx.length; i++) for (let j = i + 1; j < cx.length; j++) {
      const a = cx[i], b = cx[j];
      if (a[0] < b[2] - 0.1 && b[0] < a[2] - 0.1 && a[1] < b[3] - 0.1 && b[1] < a[3] - 0.1) sobre++;
    }
    if (sobre) problemas.push(FW.t('verif.sobrepostos', { n: sobre }));

    const [W, H] = D.tamanhoFolha();
    const fora = cx.filter((b) => b[0] < 0 || b[1] < 0 || b[2] > W || b[3] > H).length;
    if (fora) problemas.push(FW.t('verif.fora', { n: fora }));

    const vistos = {}, rep = new Set();
    for (const c of doc.componentes) {
      if (!c.des) continue;
      const k = c.des.toUpperCase();
      if (vistos[k]) rep.add(c.des);
      vistos[k] = true;
    }
    if (rep.size) problemas.push(FW.t('verif.designacao', { nomes: [...rep].join(', ') }));

    const corpo = problemas.length
      ? '<ul class="fw-lista-verif">' + problemas.map((p) => `<li>${U.esc(p)}</li>`).join('') + '</ul>'
      : `<p class="fw-verif-ok">${FW.icone('check')} ${U.esc(FW.t('verif.ok'))}</p>`;
    FW.ui.dialogo({ titulo: FW.t('cmd.verificar'), corpo });
    return problemas;
  };
})();
