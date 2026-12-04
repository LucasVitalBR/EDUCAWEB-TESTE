/* Leitor de PDF em tela cheia (mesmo comportamento do ComandoWEB): páginas rolando, zoom, ir para a página, baixar.
 * A biblioteca pdf.js (assets/manuais/pdfjs.js) só é carregada na primeira vez que um PDF é aberto.
 * FW.leitorPdf.abrir({ titulo, doc: { nome, base64 } }) */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;

  // endereço deste arquivo (as tags <script> não ficam no DOM depois de carregadas): pdfjs.js fica em assets/manuais/, com o mesmo ?v=
  const URL_BIBLIOTECA = document.currentScript ? new URL('../../manuais/pdfjs.js' + (document.currentScript.src.match(/\?.*$/) || [''])[0], document.currentScript.src).href : null;
  let pdfjs = null;
  let aberto = null;
  const pdfs = {}; // base64 → promessa do documento já carregado

  /** Carrega pdf.js sob demanda. */
  function carregarBiblioteca() {
    if (pdfjs) return Promise.resolve(pdfjs);
    return new Promise((ok, erro) => {
      if (!URL_BIBLIOTECA) return erro(new Error(FW.t('pdf.semBiblioteca')));
      const s = document.createElement('script');
      s.src = URL_BIBLIOTECA;
      s.onload = () => {
        const injetar = (codigo) => { const t = document.createElement('script'); t.textContent = codigo; document.head.appendChild(t); t.remove(); };
        const fonte = FW.pdfjsFonte;
        if (!fonte) return erro(new Error(FW.t('pdf.semBiblioteca')));
        const g = globalThis;
        if (!g.pdfjsLib) injetar(fonte.lib);
        pdfjs = g.pdfjsLib || g['pdfjs-dist/build/pdf'];
        try { // o worker vai num Blob; se o navegador não deixar (file://), roda na própria página
          const url = URL.createObjectURL(new Blob([fonte.worker], { type: 'text/javascript' }));
          new Worker(url).terminate();
          pdfjs.GlobalWorkerOptions.workerSrc = url;
        } catch (e) { injetar(fonte.worker); }
        ok(pdfjs);
      };
      s.onerror = () => erro(new Error(FW.t('pdf.semBiblioteca')));
      document.head.appendChild(s);
    });
  }

  const bytesDe = (base64) => {
    const bin = atob(base64);
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  };

  function carregarDocumento(doc) {
    if (pdfs[doc.base64]) return pdfs[doc.base64];
    const p = carregarBiblioteca().then((lib) => lib.getDocument({ data: bytesDe(doc.base64) }).promise);
    p.catch(() => { delete pdfs[doc.base64]; });
    return (pdfs[doc.base64] = p);
  }

  async function abrir({ titulo, doc }) {
    if (aberto) return;
    const bt = (acao, icone, rotulo, dica, extra) => `<button class="fw-btn${extra || ''}" data-pv="${acao}"${dica ? ` title="${U.esc(dica)}"` : ''}>${FW.icone(icone)}${rotulo ? `<span>${U.esc(rotulo)}</span>` : ''}</button>`;
    const el = (aberto = document.createElement('div'));
    el.id = 'fw-pdfview';
    el.innerHTML = `<div class="sg-bar"><b>${FW.icone('pdf')}<span>${U.esc(titulo)}</span></b><span class="fw-flex"></span>
      <span class="pv-nav">${bt('prev', 'chevEsq', '', FW.t('pdf.anterior'))}<input class="pv-page" type="number" min="1" value="1"><span class="pv-total">/ …</span>${bt('next', 'chevDir', '', FW.t('pdf.proxima'))}</span>
      <span class="sg-zoom">${bt('zout', 'zoomMenos', '', FW.t('pdf.diminuir'))}<button class="fw-btn sg-zval" data-pv="zfit" title="${U.esc(FW.t('pdf.ajustar'))}"><span>100%</span></button>${bt('zin', 'zoomMais', '', FW.t('pdf.aumentar'))}</span>
      ${bt('dl', 'baixar', FW.t('pdf.baixar'), '')}
      ${bt('close', 'fechar', FW.t('dlg.fechar'), '', ' fw-btn-primario')}</div>
      <div class="pv-scroll"><div class="pv-pages"><p class="pv-loading">${U.esc(FW.t('pdf.carregando'))}</p></div></div>`;
    document.body.appendChild(el);

    const rolagem = el.querySelector('.pv-scroll');
    const area = el.querySelector('.pv-pages');
    const campo = el.querySelector('.pv-page');
    const rotuloZoom = el.querySelector('.sg-zval span');
    let pdf, z = 1, base = 1, paginas = [], obs;

    const fechar = () => { if (obs) obs.disconnect(); el.remove(); aberto = null; document.removeEventListener('keydown', teclas, true); };
    const teclas = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); e.stopPropagation(); zoom(z * 1.2); }
      else if (e.key === '-') { e.preventDefault(); e.stopPropagation(); zoom(z / 1.2); }
      else if (e.key === '0') { e.preventDefault(); e.stopPropagation(); zoom(1); }
    };
    document.addEventListener('keydown', teclas, true);
    el.querySelector('[data-pv="close"]').addEventListener('click', fechar);
    el.querySelector('[data-pv="dl"]').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytesDe(doc.base64)], { type: 'application/pdf' }));
      a.download = doc.nome;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    });

    try { pdf = await carregarDocumento(doc); } catch (e) {
      area.innerHTML = `<p class="pv-loading">${U.esc(FW.t('pdf.erro', { motivo: e.message || e }))}</p>`;
      return;
    }
    if (!aberto) return;
    el.querySelector('.pv-total').textContent = `/ ${pdf.numPages}`;
    campo.max = pdf.numPages;
    const vp = (await pdf.getPage(1)).getViewport({ scale: 1 });
    base = Math.min(1.6, (rolagem.clientWidth - 48) / vp.width);
    area.innerHTML = '';
    for (let n = 1; n <= pdf.numPages; n++) {
      const d = document.createElement('div');
      d.className = 'pv-pg'; d.dataset.n = n;
      d.style.width = `${vp.width * base}px`; d.style.height = `${vp.height * base}px`;
      area.appendChild(d); paginas.push(d);
    }
    const desenhar = async (d) => { // só as páginas perto da tela são desenhadas
      const n = +d.dataset.n, esc = base * z * (window.devicePixelRatio || 1);
      if (d.dataset.feito === String(esc)) return;
      d.dataset.feito = String(esc);
      const pg = await pdf.getPage(n), v = pg.getViewport({ scale: esc }), cv = document.createElement('canvas');
      cv.width = v.width; cv.height = v.height; cv.style.width = '100%'; cv.style.height = '100%';
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
      if (d.dataset.feito === String(esc)) d.replaceChildren(cv);
    };
    obs = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) desenhar(x.target); }), { root: rolagem, rootMargin: '600px 0px' });
    paginas.forEach((d) => obs.observe(d));

    const paginaAtual = () => {
      const lim = rolagem.scrollTop + rolagem.clientHeight / 3;
      let n = 1;
      for (const d of paginas) { if (d.offsetTop <= lim) n = +d.dataset.n; else break; }
      return n;
    };
    rolagem.addEventListener('scroll', () => { if (document.activeElement !== campo) campo.value = paginaAtual(); });
    const irPara = (n) => { n = Math.max(1, Math.min(pdf.numPages, n)); paginas[n - 1].scrollIntoView({ block: 'start' }); campo.value = n; };
    campo.addEventListener('change', () => irPara(+campo.value || 1));
    el.querySelector('[data-pv="prev"]').addEventListener('click', () => irPara(paginaAtual() - 1));
    el.querySelector('[data-pv="next"]').addEventListener('click', () => irPara(paginaAtual() + 1));

    function zoom(novo) {
      novo = Math.min(4, Math.max(0.4, Math.round(novo * 100) / 100));
      if (novo === z) return;
      const n = paginaAtual(), dentro = (rolagem.scrollTop - paginas[n - 1].offsetTop) / z;
      z = novo;
      rotuloZoom.textContent = `${Math.round(z * 100)}%`;
      for (const d of paginas) { d.style.width = `${vp.width * base * z}px`; d.style.height = `${vp.height * base * z}px`; }
      rolagem.scrollTop = paginas[n - 1].offsetTop + dentro * z;
      paginas.forEach((d) => { obs.unobserve(d); obs.observe(d); });
    }
    el.querySelector('[data-pv="zin"]').addEventListener('click', () => zoom(z * 1.2));
    el.querySelector('[data-pv="zout"]').addEventListener('click', () => zoom(z / 1.2));
    el.querySelector('[data-pv="zfit"]').addEventListener('click', () => zoom(1));
    rolagem.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });
  }

  FW.leitorPdf = { abrir };
})();
