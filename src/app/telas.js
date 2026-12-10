// Telas no mesmo padrão da Bancada de Nível 3D (NívelWEB): abas em pílula no cabeçalho,
// bancada 3D em tela cheia com menu lateral (Ações e Vistas), painel do processo à direita,
// gráficos sobre a cena e uma gaveta embaixo (lá a do CLP, aqui a IHM do inversor).
const $ = (id) => document.getElementById(id);
const guarda = (k, v) => { try { localStorage.setItem('inversorweb-' + k, v); } catch (e) { /* navegador sem armazenamento */ } };
const le = (k) => { try { return localStorage.getItem('inversorweb-' + k); } catch (e) { return null; } };

export function criarTelas({ cena, graf, telaLig, aproxima, log, redesenhaIhm }) {
  const VIEW = { oper: 'v-oper', lig: 'lig', par: 'v-par', guia: 'v-guia' };
  const HASH = { oper: 'bancada3d', lig: 'ligacoes', par: 'parametros', guia: 'passo-a-passo' };
  const BOTAO = { oper: 'bOper', lig: 'bLig', par: 'bPar', guia: 'bGuia' };
  let atual = null;

  // mostra uma tela (a de Ligações é aberta por telaLig, que antes abre a tampa do inversor)
  function mostra(v) {
    atual = v;
    for (const k in VIEW) { $(VIEW[k]).classList.toggle('on', k === v); $(BOTAO[k]).classList.toggle('on', k === v); }
    $('bComp').classList.remove('on'); $('comp').classList.remove('on');
    if (location.hash.slice(1) !== HASH[v]) history.replaceState(null, '', '#' + HASH[v]);
    if (v === 'oper') redesenhaIhm();
    window.scrollTo(0, 0);
  }
  function ir(v) {
    aproxima(false);
    if (v === 'lig') { if (atual !== 'lig') telaLig.abrir(true); return; }
    if (telaLig.aberta()) telaLig.abrir(false);   // fecha a tampa e volta à bancada; depois vai à tela pedida
    mostra(v);
  }
  for (const k in BOTAO) $(BOTAO[k]).onclick = () => ir(k);
  $('bComp').addEventListener('click', () => { for (const k in BOTAO) $(BOTAO[k]).classList.remove('on'); $('bComp').classList.add('on'); });
  $('cFechar').addEventListener('click', () => mostra(atual || 'oper'));
  window.addEventListener('hashchange', () => { const k = Object.keys(HASH).find((x) => HASH[x] === location.hash.slice(1)); if (k && k !== atual) ir(k); });

  // ---------- menu lateral ----------
  const menu = $('v3d-views'), tog = $('v3dToggle');
  const recolhe = (col) => { menu.classList.toggle('col', col); tog.textContent = col ? '☰ Menu' : '✕ Recolher menu'; guarda('menu', col ? '1' : '0'); };
  tog.onclick = () => recolhe(!menu.classList.contains('col'));
  recolhe(le('menu') === '1');

  const box = $('box3d');
  $('b3full').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(() => box.classList.toggle('max'));
    else box.classList.toggle('max');
  };
  const marcaCheia = () => { const on = !!document.fullscreenElement || box.classList.contains('max'); $('b3full').classList.toggle('on', on); redesenhaIhm(); };
  document.addEventListener('fullscreenchange', marcaCheia);

  const chave = (id, k, aplica, padrao = true) => {
    const b = $(id), set = (v) => { b.setAttribute('aria-checked', String(v)); aplica(v); guarda(k, v ? '1' : '0'); };
    b.onclick = () => set(b.getAttribute('aria-checked') !== 'true');
    const s = le(k); set(s === null ? padrao : s === '1');
  };
  chave('b3tags', 'mostradores', (v) => $('tags3d').classList.toggle('off', !v));
  chave('b3ihm', 'ihm', (v) => { $('ihmDock').classList.toggle('off', !v); redesenhaIhm(); });

  // gaveta da IHM: aba para abrir e fechar (como a gaveta do CLP da bancada)
  const dock = $('ihmDock');
  const gaveta = (aberta) => { dock.classList.toggle('fechado', !aberta); $('ihmTab').querySelector('.car').textContent = aberta ? '▼' : '▲'; guarda('gaveta', aberta ? '1' : '0'); redesenhaIhm(); };
  $('ihmTab').onclick = () => gaveta(dock.classList.contains('fechado'));
  gaveta(le('gaveta') !== '0');

  // vistas
  const vistas = [...menu.querySelectorAll('[data-view]')];
  vistas.forEach((b) => b.onclick = () => {
    vistas.forEach((x) => x.classList.toggle('vsel', x === b));
    const v = b.dataset.view;
    if (v === 'ihm') { $('b3ihm').getAttribute('aria-checked') !== 'true' && $('b3ihm').click(); gaveta(true); aproxima(true); return; }
    cena.vista(v);
  });

  // reiniciar: primeiro clique pede confirmação (sem confirm(), como na bancada)
  let armado = 0;
  $('b3reset').onclick = () => {
    const b = $('b3reset');
    if (Date.now() - armado < 4000) { location.reload(); return; }
    armado = Date.now(); const txt = b.innerHTML;
    b.innerHTML = b.querySelector('svg').outerHTML + 'Clique de novo para reiniciar'; b.classList.add('on');
    setTimeout(() => { b.innerHTML = txt; b.classList.remove('on'); }, 4000);
  };

  // ---------- painel do processo ----------
  const hud = (v) => { box.classList.toggle('hud-off', !v); guarda('painel', v ? '1' : '0'); };
  $('hudHide').onclick = () => hud(false);
  $('h3dShow').onclick = () => hud(true);
  hud(le('painel') !== '0');
  $('b3goLig').onclick = () => ir('lig');
  $('b3goPar').onclick = () => ir('par');
  $('parAbrirIhm').onclick = () => { ir('oper'); $('b3ihm').getAttribute('aria-checked') !== 'true' && $('b3ihm').click(); gaveta(true); setTimeout(() => aproxima(true), 60); };
  const det = $('detBox'); det.open = le('detalhes') === '1'; det.ontoggle = () => guarda('detalhes', det.open ? '1' : '0');

  // ---------- gráficos ----------
  const trend = (v) => { $('trend3d').classList.toggle('on', v); $('b3graf').classList.toggle('on', v); $('hudTrend').classList.toggle('on', v); if (v) requestAnimationFrame(() => graf.desenha()); };
  $('b3graf').onclick = $('hudTrend').onclick = () => trend(!$('trend3d').classList.contains('on'));
  $('trFechar').onclick = () => trend(false);
  // janelas de tempo, zoom e restaurar: os botões acompanham o zoom feito com o mouse
  graf.aoMudar = () => {
    document.querySelectorAll('.trwin [data-jan]').forEach((x) => x.classList.toggle('on', +x.dataset.jan === Math.round(graf.janela) && !graf.atras));
    $('trRest').disabled = !graf.zoomado && [30, 60, 300].includes(Math.round(graf.janela));
  };
  document.querySelectorAll('.trwin [data-jan]').forEach((b) => b.onclick = () => { graf.janela = +b.dataset.jan; graf.atras = 0; graf.aoMudar(); graf.desenha(); });
  $('trMais').onclick = () => graf.zoomTempo(1 / 1.5);
  $('trMenos').onclick = () => graf.zoomTempo(1.5);
  $('trRest').onclick = () => { graf.janela = 60; graf.restaura(); };
  graf.aoMudar();
  $('trPausa').onclick = () => {
    graf.pausado = !graf.pausado; const b = $('trPausa');
    b.classList.toggle('on', graf.pausado); b.lastChild.textContent = graf.pausado ? 'Ao vivo' : 'Pausar'; graf.desenha();
  };
  $('trImg').onclick = () => {
    const c = $('gr'), img = document.createElement('canvas'); img.width = c.width; img.height = c.height;
    const g = img.getContext('2d'); g.fillStyle = '#101822'; g.fillRect(0, 0, img.width, img.height); g.drawImage(c, 0, 0);
    const a = document.createElement('a'); a.download = 'tendencias-inversor.png'; a.href = img.toDataURL('image/png'); a.click();
    log('Imagem dos gráficos salva.');
  };

  // ---------- cabeçalho: guia de controles ----------
  const pop = $('popHdrGuide');
  $('btnHdrGuide').onclick = (e) => { e.stopPropagation(); pop.classList.toggle('show'); };
  document.addEventListener('click', (e) => { if (!pop.contains(e.target)) pop.classList.remove('show'); });

  // altura do cabeçalho (as telas sobrepostas começam logo abaixo dele)
  const mede = () => document.documentElement.style.setProperty('--hdrH', $('hdr').offsetHeight + 'px');
  window.addEventListener('resize', mede); mede();

  return {
    mostra, ir,
    inicio() { const k = Object.keys(HASH).find((x) => HASH[x] === location.hash.slice(1)); ir(k && k !== 'lig' ? k : 'oper'); if (k === 'lig') ir('lig'); },
  };
}
