/* Folha: tamanho do desenho,
 * moldura, zonas de referência (ISO 5457: números em cima/embaixo, letras nas laterais), carimbo, e a impressão:
 * papel da impressora igual à folha, ajustar a folha numa página ou dividir em várias páginas (com as linhas da
 * divisão na tela, Ver > Divisão de páginas).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const D = FW.doc;
  const n2 = (v) => Math.round(v * 100) / 100;

  const PAPEIS = ['A4', 'A3', 'Carta', 'Oficio'];
  const ZONA = 30; // mm por zona de referência (como no ComandoWEB)

  /** Papel da impressão (mm, já na orientação que gasta menos páginas) e a grade de páginas. */
  function paginas(doc) {
    doc = doc || D.atual;
    const f = doc.folha;
    const [W, H] = D.tamanhoFolha(doc);
    if (!f.papel || f.papel === 'folha') return { W, H, pw: W, ph: H, nx: 1, ny: 1, modo: 'folha' };
    const [a, b] = FW.FORMATOS[f.papel] || FW.FORMATOS.A4;
    const conta = (pw, ph) => Math.ceil(W / pw - 1e-6) * Math.ceil(H / ph - 1e-6);
    const [pw, ph] = conta(a, b) <= conta(b, a) ? [a, b] : [b, a];
    if (f.impressao !== 'dividir') {
      // ajustar: uma página, na orientação da folha
      const [qw, qh] = W >= H ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)];
      return { W, H, pw: qw, ph: qh, nx: 1, ny: 1, modo: 'ajustar', escala: Math.min(1, qw / W, qh / H) };
    }
    return { W, H, pw, ph, nx: Math.ceil(W / pw - 1e-6), ny: Math.ceil(H / ph - 1e-6), modo: 'dividir' };
  }

  /** Linhas tracejadas da divisão em páginas e o número de cada página (camada da folha, só na tela). */
  function divisao(doc) {
    const p = paginas(doc);
    if (p.modo !== 'dividir' || p.nx * p.ny < 2) return '';
    let s = '<g class="fw-divisao">';
    for (let i = 1; i < p.nx; i++) s += `<line x1="${n2(i * p.pw)}" y1="0" x2="${n2(i * p.pw)}" y2="${n2(p.H)}"/>`;
    for (let j = 1; j < p.ny; j++) s += `<line x1="0" y1="${n2(j * p.ph)}" x2="${n2(p.W)}" y2="${n2(j * p.ph)}"/>`;
    let k = 0;
    for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) s += `<text x="${n2(i * p.pw + 4)}" y="${n2(j * p.ph + 7)}" font-size="4">${FW.t('folha.pagina', { n: ++k, total: p.nx * p.ny })}</text>`;
    return s + '</g>';
  }

  /** Zonas de referência na moldura: marcas a cada 50 mm, números em cima e embaixo, letras dos lados. */
  function referencias(W, H, m) {
    const x1 = m.esq, x2 = W - m.dir, y1 = m.cima, y2 = H - m.baixo;
    const nx = Math.max(1, Math.round((x2 - x1) / ZONA)), ny = Math.max(1, Math.round((y2 - y1) / ZONA));
    const zx = (x2 - x1) / nx, zy = (y2 - y1) / ny;
    let s = `<g class="fw-referencias"><rect x="${n2(x1 - 5)}" y="${n2(y1 - 5)}" width="${n2(x2 - x1 + 10)}" height="${n2(y2 - y1 + 10)}"/>`;
    for (let i = 0; i <= nx; i++) {
      const x = x1 + i * zx;
      if (i > 0 && i < nx) s += `<line x1="${n2(x)}" y1="${n2(y1 - 5)}" x2="${n2(x)}" y2="${n2(y1)}"/><line x1="${n2(x)}" y1="${n2(y2)}" x2="${n2(x)}" y2="${n2(y2 + 5)}"/>`;
      if (i < nx) {
        const c = n2(x + zx / 2);
        s += `<text x="${c}" y="${n2(y1 - 1.6)}" font-size="3" text-anchor="middle">${i + 1}</text><text x="${c}" y="${n2(y2 + 3.9)}" font-size="3" text-anchor="middle">${i + 1}</text>`;
      }
    }
    for (let j = 0; j <= ny; j++) {
      const y = y1 + j * zy;
      if (j > 0 && j < ny) s += `<line x1="${n2(x1 - 5)}" y1="${n2(y)}" x2="${n2(x1)}" y2="${n2(y)}"/><line x1="${n2(x2)}" y1="${n2(y)}" x2="${n2(x2 + 5)}" y2="${n2(y)}"/>`;
      if (j < ny) {
        const c = n2(y + zy / 2 + 1.1), L = String.fromCharCode(65 + (j % 26));
        s += `<text x="${n2(x1 - 2.5)}" y="${c}" font-size="3" text-anchor="middle">${L}</text><text x="${n2(x2 + 2.5)}" y="${c}" font-size="3" text-anchor="middle">${L}</text>`;
      }
    }
    return s + '</g>';
  }

  /* ---------------- janela ---------------- */
  function configurar() {
    const f = Object.assign({}, D.atual.folha);
    const formatos = Object.keys(FW.FORMATOS).concat(['personalizado']);
    const corpo = U.el(`<form class="fw-fl">
      <div class="fw-fl-col">
        <fieldset><legend data-t="folha.formato"></legend>
          <label><span data-t="folha.padrao"></span><select name="formato"></select></label>
          <label class="fw-fl-pers"><span data-t="folha.largura"></span><input type="number" name="largura" min="50" max="5000" step="1"> mm</label>
          <label class="fw-fl-pers"><span data-t="folha.altura"></span><input type="number" name="altura" min="50" max="5000" step="1"> mm</label>
          <div class="fw-fl-ori"><label><input type="radio" name="orientacao" value="retrato"><span data-t="folha.retrato"></span></label><label><input type="radio" name="orientacao" value="paisagem"><span data-t="folha.paisagem"></span></label></div>
        </fieldset>
        <fieldset><legend data-t="folha.elementos"></legend>
          <label><input type="checkbox" name="moldura"><span data-t="folha.moldura"></span></label>
          <label><input type="checkbox" name="referencias"><span data-t="folha.referencias"></span></label>
          <label><input type="checkbox" name="carimbo"><span data-t="folha.carimbo"></span></label>
        </fieldset>
        <fieldset><legend data-t="folha.impressao"></legend>
          <label><span data-t="folha.papel"></span><select name="papel"></select></label>
          <label><input type="radio" name="impressao" value="ajustar"><span data-t="folha.ajustar"></span></label>
          <label><input type="radio" name="impressao" value="dividir"><span data-t="folha.dividir"></span></label>
        </fieldset>
      </div>
      <div class="fw-fl-previa"><svg></svg><p></p></div>
    </form>`);
    corpo.querySelectorAll('[data-t]').forEach((el) => { el.textContent = FW.t(el.dataset.t); });
    const sf = corpo.querySelector('[name=formato]');
    for (const k of formatos) { const o = document.createElement('option'); o.value = k; o.textContent = k === 'personalizado' ? FW.t('folha.personalizado') : FW.FORMATOS[k] ? `${FW.t('folha.f.' + k)} (${FW.FORMATOS[k][0]} × ${FW.FORMATOS[k][1]} mm)` : k; sf.appendChild(o); }
    const sp = corpo.querySelector('[name=papel]');
    for (const k of ['folha'].concat(PAPEIS)) { const o = document.createElement('option'); o.value = k; o.textContent = k === 'folha' ? FW.t('folha.papelIgual') : FW.t('folha.f.' + k); sp.appendChild(o); }
    const campo = (k) => corpo.querySelector(`[name=${k}]`);
    const [w0, h0] = D.tamanhoFolha();
    sf.value = f.formato;
    campo('largura').value = f.largura || w0;
    campo('altura').value = f.altura || h0;
    corpo.querySelectorAll('[name=orientacao]').forEach((r) => { r.checked = r.value === (f.orientacao || 'paisagem'); });
    campo('moldura').checked = f.moldura !== false;
    campo('referencias').checked = !!f.referencias;
    campo('carimbo').checked = f.carimbo !== false;
    sp.value = f.papel || 'folha';
    corpo.querySelectorAll('[name=impressao]').forEach((r) => { r.checked = r.value === (f.impressao || 'ajustar'); });

    function ler() {
      f.formato = sf.value;
      const num = (k, v) => { const x = parseFloat(String(campo(k).value).replace(',', '.')); return isFinite(x) ? Math.max(50, Math.min(5000, x)) : v; };
      f.largura = num('largura', w0); f.altura = num('altura', h0);
      f.orientacao = corpo.querySelector('[name=orientacao]:checked').value;
      f.moldura = campo('moldura').checked;
      f.referencias = campo('referencias').checked;
      f.carimbo = campo('carimbo').checked;
      f.papel = sp.value;
      f.impressao = corpo.querySelector('[name=impressao]:checked').value;
    }
    function previa() {
      ler();
      const pers = f.formato === 'personalizado';
      corpo.querySelectorAll('.fw-fl-pers').forEach((el) => { el.hidden = !pers; });
      corpo.querySelectorAll('[name=orientacao]').forEach((r) => { r.disabled = pers; });
      corpo.querySelectorAll('[name=impressao]').forEach((r) => { r.disabled = f.papel === 'folha'; });
      const doc = Object.assign({}, D.atual, { folha: f });
      const p = paginas(doc);
      const m = 6;
      const svg = corpo.querySelector('.fw-fl-previa svg');
      svg.setAttribute('viewBox', `${-m} ${-m} ${p.W + 2 * m} ${p.H + 2 * m}`);
      let s = `<rect x="0" y="0" width="${p.W}" height="${p.H}" class="fw-fl-papel"/>`;
      if (p.modo === 'dividir') {
        for (let i = 1; i < p.nx; i++) s += `<line class="fw-fl-div" x1="${i * p.pw}" y1="0" x2="${i * p.pw}" y2="${p.H}"/>`;
        for (let j = 1; j < p.ny; j++) s += `<line class="fw-fl-div" x1="0" y1="${j * p.ph}" x2="${p.W}" y2="${j * p.ph}"/>`;
      }
      if (f.moldura !== false) s += `<rect class="fw-fl-mold" x="20" y="10" width="${p.W - 30}" height="${p.H - 20}"/>`;
      if (f.carimbo !== false) s += `<rect class="fw-fl-mold" x="${p.W - 140}" y="${p.H - 40}" width="130" height="30"/>`;
      svg.innerHTML = s;
      const info = corpo.querySelector('.fw-fl-previa p');
      info.textContent = FW.t('folha.resumo', { w: Math.round(p.W), h: Math.round(p.H) }) + ' · ' +
        (p.modo === 'folha' ? FW.t('folha.resumoFolha') : p.modo === 'ajustar' ? FW.t('folha.resumoAjustar', { pct: Math.round(p.escala * 100) }) : FW.t('folha.resumoDividir', { n: p.nx * p.ny, nx: p.nx, ny: p.ny }));
    }
    corpo.addEventListener('input', previa);
    corpo.addEventListener('change', previa);
    previa();
    const j = FW.janela.criar({
      titulo: FW.t('folha.titulo'),
      corpo,
      aoAplicar: () => {
        ler();
        D.mudar((doc) => { doc.folha = Object.assign({}, doc.folha, f); });
        FW.editor.zoomFolha();
      },
    });
    j.classList.add('fw-janela-folha');
    return j;
  }

  /* ---------------- impressão ---------------- */
  function imprimir() {
    const p = paginas();
    const svg = FW.render.svgFolha(D.atual);
    document.querySelectorAll("#fw-impressao, #fw-pagina").forEach((x) => x.remove()); // sobra de uma impressão anterior
    const caixa = U.el('<div id="fw-impressao"></div>');
    let pagina = `@page{size:${n2(p.pw)}mm ${n2(p.ph)}mm;margin:0}`;
    if (p.modo === 'folha') caixa.innerHTML = svg;
    else if (p.modo === 'ajustar') {
      // centraliza a folha reduzida na página
      const w = p.W * p.escala, h = p.H * p.escala;
      caixa.innerHTML = `<div class="fw-imp-pag" style="width:${n2(p.pw)}mm;height:${n2(p.ph)}mm;padding:${n2((p.ph - h) / 2)}mm ${n2((p.pw - w) / 2)}mm">${svg.replace(/width="[^"]*" height="[^"]*"/, `width="${n2(w)}mm" height="${n2(h)}mm"`)}</div>`;
    } else {
      let s = '';
      for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) {
        const vb = `${n2(i * p.pw)} ${n2(j * p.ph)} ${n2(p.pw)} ${n2(p.ph)}`;
        s += `<div class="fw-imp-pag" style="width:${n2(p.pw)}mm;height:${n2(p.ph)}mm">` +
          svg.replace(/viewBox="[^"]*"/, `viewBox="${vb}"`).replace(/width="[^"]*" height="[^"]*"/, `width="${n2(p.pw)}mm" height="${n2(p.ph)}mm"`) + '</div>';
      }
      caixa.innerHTML = s;
    }
    const est = U.el(`<style id="fw-pagina">${pagina}</style>`);
    document.body.append(caixa, est);
    const limpar = () => { caixa.remove(); est.remove(); window.removeEventListener('afterprint', limpar); };
    window.addEventListener('afterprint', limpar);
    window.print();
    setTimeout(limpar, 1000);
    return { paginas: p.nx * p.ny, modo: p.modo };
  }

  FW.folha = { paginas, divisao, referencias, configurar, imprimir, PAPEIS };
  FW.arquivos.configurarFolha = configurar;
  FW.arquivos.imprimir = imprimir;
})();
