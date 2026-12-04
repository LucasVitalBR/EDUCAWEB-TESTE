/* Objetos de desenho (biblioteca > Desenho):
 *   texto      várias linhas, tamanho, negrito, alinhamento, cor, moldura
 *   imagem     PNG/JPG/SVG/GIF guardada no arquivo (data URL); entra por Editar > Inserir imagem, arrastando o arquivo
 *              para a folha ou colando (Ctrl+V); mantém a proporção
 *   retângulo, elipse, linha (com seta)  cor, espessura, tracejado, preenchimento
 * Todos têm a alça no canto (editor.js, def.redimensionar) e dois cliques abrem a janela própria.
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const B = FW.biblioteca;
  const P = (c, k) => B.prop(c, k);
  const r2 = (v) => Math.round(v * 100) / 100;
  const esc = (s) => U.esc(String(s));
  const linhasTexto = (c) => String(P(c, 'texto') || ' ').split('\n');

  /* ---------------- formulário genérico na janela flutuante ---------------- */
  /** campos: [{chave, tipo: texto|area|numero|check|select|cor|arquivo, min, max, passo, opcoes [[v, rótulo]]}] */
  function janela(c, titulo, campos, extra) {
    const r = U.clonar(c);
    r.props = Object.assign(B.propsPadrao(r.tipo), r.props || {});
    const corpo = U.el('<form class="fw-ds"></form>');
    const prev = U.el('<div class="fw-ds-previa"></div>');
    const previa = () => {
      const [x, y, w, h] = B.def(r.tipo).caixa(r);
      const m = 3;
      prev.innerHTML = `<svg viewBox="${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}"><g class="fw-sym">${B.def(r.tipo).desenhar(r)}</g></svg>`;
    };
    corpo.appendChild(prev);
    for (const f of campos) {
      const lab = U.el(`<label class="fw-ds-campo${f.tipo === 'check' ? ' is-check' : ''}"><span></span></label>`);
      lab.querySelector('span').textContent = FW.t('ds.' + f.chave);
      let inp;
      if (f.tipo === 'area') { inp = document.createElement('textarea'); inp.rows = 4; inp.value = r.props[f.chave]; }
      else if (f.tipo === 'select') {
        inp = document.createElement('select');
        for (const [v, t] of f.opcoes) { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.appendChild(o); }
        inp.value = String(r.props[f.chave]);
      } else {
        inp = document.createElement('input');
        inp.type = { texto: 'text', numero: 'number', check: 'checkbox', cor: 'color' }[f.tipo];
        if (f.tipo === 'check') inp.checked = !!r.props[f.chave];
        else inp.value = r.props[f.chave];
        if (f.tipo === 'numero') { inp.step = f.passo || 'any'; if (f.min !== undefined) inp.min = f.min; if (f.max !== undefined) inp.max = f.max; }
      }
      inp.name = f.chave;
      inp.addEventListener('input', () => {
        let v;
        if (f.tipo === 'check') v = inp.checked;
        else if (f.tipo === 'numero') { v = Number(String(inp.value).replace(',', '.')); if (inp.value === '' || !isFinite(v)) return; if (f.min !== undefined) v = Math.max(f.min, v); if (f.max !== undefined) v = Math.min(f.max, v); }
        else v = inp.value;
        r.props[f.chave] = v;
        if (f.aoMudar) f.aoMudar(r, corpo);
        previa();
      });
      if (f.tipo === 'check') inp.addEventListener('change', () => inp.dispatchEvent(new Event('input')));
      if (f.tipo === 'check') lab.prepend(inp); else lab.appendChild(inp);
      corpo.appendChild(lab);
    }
    if (extra) extra(r, corpo, previa);
    previa();
    const j = FW.janela.criar({
      titulo,
      corpo,
      tecla: (e) => e.key === 'Enter' && e.target.tagName === 'TEXTAREA', // Enter quebra a linha do texto
      aoAplicar: () => FW.editor.mudarComponente(c.id, (x) => { x.props = r.props; }),
    });
    j.classList.add('fw-janela-desenho');
    const p1 = corpo.querySelector('textarea, input[type=text]');
    if (p1) { p1.focus(); p1.select(); }
    return j;
  }

  const CORES_ESTILO = (c) => {
    const tr = P(c, 'tracejado');
    return `stroke="${esc(P(c, 'cor'))}" stroke-width="${P(c, 'espessura')}"${tr ? ' stroke-dasharray="2 1"' : ''}`;
  };
  const preench = (c) => (P(c, 'preencher') ? `fill="${esc(P(c, 'corFundo'))}"` : 'fill="none"');
  const PROPS_TRACO = [
    { chave: 'cor', padrao: '#111111' }, { chave: 'espessura', padrao: 0.35 }, { chave: 'tracejado', padrao: false },
  ];
  const CAMPOS_TRACO = [
    { chave: 'cor', tipo: 'cor' }, { chave: 'espessura', tipo: 'numero', min: 0.1, max: 3, passo: 0.05 }, { chave: 'tracejado', tipo: 'check' },
  ];
  const tamanho = (c, lx, ly, o) => ({ larg: Math.max(2, Math.round(lx)), alt: Math.max(2, Math.round(ly)) });

  /* ---------------- texto ---------------- */
  B.registrar({
    id: 'texto', familia: 'desenho', prefixo: '',
    caixa(c) {
      const t = Number(P(c, 'tam')) || 3.5, ls = linhasTexto(c);
      const w = Math.max(...ls.map((l) => l.length)) * t * (P(c, 'negrito') ? 0.6 : 0.55) + 2;
      const h = ls.length * t * 1.25 + 1.5;
      const al = P(c, 'alinhar');
      return [al === 'middle' ? -w / 2 : al === 'end' ? -w : 0, 0, w, h];
    },
    portas: () => [],
    desenhar(c) {
      const t = Number(P(c, 'tam')) || 3.5, ls = linhasTexto(c), al = P(c, 'alinhar');
      const [x, y, w, h] = B.def('texto').caixa(c);
      const tx = al === 'middle' ? 0 : al === 'end' ? -1 : 1;
      let s = P(c, 'moldura') ? `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" stroke="${esc(P(c, 'cor'))}" stroke-width="0.3" fill="none"/>` : '';
      s += `<text x="${r2(tx)}" y="${r2(0.75 + t * 0.95)}" font-size="${t}" text-anchor="${al}" style="fill:${esc(P(c, 'cor'))};stroke:none;font-family:Arial,Helvetica,sans-serif${P(c, 'negrito') ? ';font-weight:bold' : ''}">` +
        ls.map((l, i) => `<tspan x="${r2(tx)}"${i ? ` dy="${r2(t * 1.25)}"` : ''}>${esc(l) || ' '}</tspan>`).join('') + '</text>';
      return s;
    },
    props: [
      { chave: 'texto', padrao: () => FW.t('ds.textoPadrao') }, { chave: 'tam', padrao: 3.5 }, { chave: 'negrito', padrao: false },
      { chave: 'alinhar', padrao: 'start' }, { chave: 'moldura', padrao: false }, { chave: 'cor', padrao: '#111111' },
    ],
    redimensionar: (c, lx, ly, o) => { const [, , w] = B.def('texto').caixa(o); return { tam: Math.max(1.5, Math.min(40, Math.round(((Number(o.props.tam) || 3.5) * Math.max(4, Math.abs(lx))) / Math.max(4, w) * 10) / 10)) }; },
    abrir: (c) => janela(c, FW.t('comp.texto.nome'), [
      { chave: 'texto', tipo: 'area' }, { chave: 'tam', tipo: 'numero', min: 1.5, max: 40, passo: 0.5 }, { chave: 'negrito', tipo: 'check' },
      { chave: 'alinhar', tipo: 'select', opcoes: [['start', FW.t('ds.esq')], ['middle', FW.t('ds.centro')], ['end', FW.t('ds.dir')]] },
      { chave: 'moldura', tipo: 'check' }, { chave: 'cor', tipo: 'cor' },
    ]),
    miniatura: () => ({ svg: '<text x="5" y="7.5" font-size="8" text-anchor="middle" style="fill:currentColor;stroke:none;font-family:Georgia,serif">T</text>', caixa: [0, 0, 10, 10] }),
  });

  /* ---------------- imagem ---------------- */
  B.registrar({
    id: 'imagem', familia: 'desenho', prefixo: '',
    caixa: (c) => [0, 0, Number(P(c, 'larg')) || 40, Number(P(c, 'alt')) || 30],
    portas: () => [],
    desenhar(c) {
      const w = Number(P(c, 'larg')) || 40, h = Number(P(c, 'alt')) || 30, src = P(c, 'src');
      if (!src) {
        return `<rect x="0" y="0" width="${w}" height="${h}" stroke-dasharray="1.5 1" stroke-width="0.25"/>` +
          `<text x="${r2(w / 2)}" y="${r2(h / 2)}" font-size="2.6" text-anchor="middle" dominant-baseline="central" style="fill:#5b6779;stroke:none;font-family:Arial,sans-serif">${esc(FW.t('ds.semImagem'))}</text>`;
      }
      return `<image href="${esc(src)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none"/>` +
        (P(c, 'borda') ? `<rect x="0" y="0" width="${w}" height="${h}" stroke-width="0.3"/>` : '');
    },
    props: [{ chave: 'src', padrao: '' }, { chave: 'larg', padrao: 40 }, { chave: 'alt', padrao: 30 }, { chave: 'proporcao', padrao: true }, { chave: 'borda', padrao: false }, { chave: 'razao', padrao: 0.75 }],
    redimensionar(c, lx, ly, o) {
      const larg = Math.max(3, Math.round(lx));
      if (P(o, 'proporcao')) return { larg, alt: Math.max(2, Math.round(larg * (Number(P(o, 'razao')) || 0.75) * 10) / 10) };
      return { larg, alt: Math.max(2, Math.round(ly)) };
    },
    abrir: (c) => janela(c, FW.t('comp.imagem.nome'), [
      { chave: 'larg', tipo: 'numero', min: 3, max: 800, passo: 1, aoMudar: (r, f) => { if (r.props.proporcao) { r.props.alt = Math.round(r.props.larg * r.props.razao * 10) / 10; f.querySelector('[name=alt]').value = r.props.alt; } } },
      { chave: 'alt', tipo: 'numero', min: 2, max: 800, passo: 1, aoMudar: (r, f) => { if (r.props.proporcao) { r.props.larg = Math.round((r.props.alt / r.props.razao) * 10) / 10; f.querySelector('[name=larg]').value = r.props.larg; } } },
      { chave: 'proporcao', tipo: 'check' }, { chave: 'borda', tipo: 'check' },
    ], (r, corpo, previa) => {
      const bt = U.el('<button type="button" class="fw-btn"></button>');
      bt.textContent = FW.t('ds.escolher');
      bt.addEventListener('click', () => escolherArquivo().then((im) => {
        r.props.src = im.src; r.props.razao = im.razao;
        r.props.alt = Math.round(r.props.larg * im.razao * 10) / 10;
        corpo.querySelector('[name=alt]').value = r.props.alt;
        previa();
      }));
      corpo.appendChild(bt);
    }),
    miniatura: () => ({ svg: FW.icone ? '<rect x="1" y="2" width="18" height="15" rx="1.5"/><circle cx="7" cy="7.5" r="2"/><path d="M19 13.5 14 9 5 17"/>' : '', caixa: [0, 0, 20, 19] }),
  });

  /* ---------------- formas ---------------- */
  for (const forma of ['retangulo', 'elipse']) {
    B.registrar({
      id: forma, familia: 'desenho', prefixo: '',
      caixa: (c) => [0, 0, Number(P(c, 'larg')) || 30, Number(P(c, 'alt')) || 20],
      portas: () => [],
      desenhar(c) {
        const w = Number(P(c, 'larg')) || 30, h = Number(P(c, 'alt')) || 20;
        if (forma === 'elipse') return `<ellipse cx="${r2(w / 2)}" cy="${r2(h / 2)}" rx="${r2(w / 2)}" ry="${r2(h / 2)}" ${CORES_ESTILO(c)} ${preench(c)}/>`;
        const rr = Number(P(c, 'raio')) || 0;
        return `<rect x="0" y="0" width="${w}" height="${h}" rx="${rr}" ${CORES_ESTILO(c)} ${preench(c)}/>`;
      },
      props: [{ chave: 'larg', padrao: forma === 'elipse' ? 30 : 40 }, { chave: 'alt', padrao: forma === 'elipse' ? 20 : 25 }, ...PROPS_TRACO,
        { chave: 'preencher', padrao: false }, { chave: 'corFundo', padrao: '#dbe7f6' }, ...(forma === 'retangulo' ? [{ chave: 'raio', padrao: 0 }] : [])],
      redimensionar: tamanho,
      abrir: (c) => janela(c, FW.t('comp.' + forma + '.nome'), [
        { chave: 'larg', tipo: 'numero', min: 2, max: 800, passo: 1 }, { chave: 'alt', tipo: 'numero', min: 2, max: 800, passo: 1 },
        ...CAMPOS_TRACO, { chave: 'preencher', tipo: 'check' }, { chave: 'corFundo', tipo: 'cor' },
        ...(forma === 'retangulo' ? [{ chave: 'raio', tipo: 'numero', min: 0, max: 50, passo: 0.5 }] : []),
      ]),
      miniatura: () => ({ svg: forma === 'elipse' ? '<ellipse cx="10" cy="8" rx="9" ry="6"/>' : '<rect x="1" y="3" width="18" height="11"/>', caixa: [0, 0, 20, 16] }),
    });
  }

  /* ---------------- linha ---------------- */
  B.registrar({
    id: 'linhaDesenho', familia: 'desenho', prefixo: '',
    // linha horizontal de comprimento larg (gira com R); caixa com folga para o clique
    caixa: (c) => [0, -1.5, Number(P(c, 'larg')) || 40, 3],
    portas: () => [],
    desenhar(c) {
      const w = Number(P(c, 'larg')) || 40;
      const cor = esc(P(c, 'cor')), e = Number(P(c, 'espessura')) || 0.35;
      const ponta = (x, d) => `<polygon points="${r2(x)},0 ${r2(x - d * 2.2)},-0.9 ${r2(x - d * 2.2)},0.9" fill="${cor}" stroke="none"/>`;
      return `<line x1="0" y1="0" x2="${w}" y2="0" ${CORES_ESTILO(c)}/>` +
        (P(c, 'setaFim') ? ponta(w, 1) : '') + (P(c, 'setaIni') ? ponta(0, -1) : '') + (e > 2 ? '' : '');
    },
    props: [{ chave: 'larg', padrao: 40 }, ...PROPS_TRACO, { chave: 'setaIni', padrao: false }, { chave: 'setaFim', padrao: false }],
    redimensionar: (c, lx) => ({ larg: Math.max(2, Math.round(lx)) }),
    abrir: (c) => janela(c, FW.t('comp.linhaDesenho.nome'), [
      { chave: 'larg', tipo: 'numero', min: 2, max: 800, passo: 1 }, ...CAMPOS_TRACO, { chave: 'setaIni', tipo: 'check' }, { chave: 'setaFim', tipo: 'check' },
    ]),
    miniatura: () => ({ svg: '<line x1="1" y1="8" x2="16" y2="8"/><polygon points="19,8 15,6.3 15,9.7" class="f"/>', caixa: [0, 0, 20, 16] }),
  });

  /* ---------------- imagens de arquivo ---------------- */
  /** Lê um arquivo de imagem: {src (data URL), razao (alt/larg), larg (mm, até 120)}. */
  function lerImagem(arq) {
    return new Promise((ok, falha) => {
      if (!arq || !/^image\//.test(arq.type)) { falha(new Error('tipo')); return; }
      const fr = new FileReader();
      fr.onerror = () => falha(fr.error);
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const w = im.naturalWidth || 400, h = im.naturalHeight || 300;
          // 96 dpi, no máximo 120 mm de largura e 90 de altura
          let larg = (w * 25.4) / 96, alt = (h * 25.4) / 96;
          const k = Math.min(1, 120 / larg, 90 / alt);
          larg = Math.max(5, Math.round(larg * k)); alt = Math.round(larg * (h / w) * 10) / 10;
          ok({ src: fr.result, razao: h / w, larg, alt });
        };
        im.onerror = () => falha(new Error('imagem'));
        im.src = fr.result;
      };
      fr.readAsDataURL(arq);
    });
  }
  function escolherArquivo() {
    return new Promise((ok) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/png,image/jpeg,image/gif,image/svg+xml,image/webp';
      inp.addEventListener('change', () => { if (inp.files[0]) lerImagem(inp.files[0]).then(ok, () => FW.emit('dica', FW.t('ds.erroImagem'))); });
      inp.click();
    });
  }
  function inserir(im, x, y) {
    const props = { src: im.src, razao: im.razao, larg: im.larg, alt: im.alt };
    if (x === undefined) return FW.editor.inserirNoMeio('imagem', props);
    return FW.editor.inserir('imagem', x, y, props);
  }

  FW.desenhos = {
    lerImagem,
    inserirImagem: () => escolherArquivo().then((im) => inserir(im)),
    inserirArquivo: (arq, x, y) => lerImagem(arq).then((im) => inserir(im, x, y), () => FW.emit('dica', FW.t('ds.erroImagem'))),
  };

  // colar imagem da área de transferência (print de tela, figura copiada)
  document.addEventListener('paste', (e) => {
    if (FW.modo !== 'edicao' || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || document.querySelector('.fw-janela-fundo')) return;
    const it = [...((e.clipboardData && e.clipboardData.items) || [])].find((i) => i.kind === 'file' && /^image\//.test(i.type));
    if (!it) return;
    e.preventDefault();
    FW.desenhos.inserirArquivo(it.getAsFile());
  });
})();
