/* Aplicativo: escolhe a tela (inicial ou editor da edição), monta a interface e liga tudo.
 * Edição: <html data-edicao="H|P"> (HidraulicaWEB/ e PneumaticaWEB/) ou #hidraulica / #pneumatica (arquivo único).
 */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;
  const D = FW.doc;
  const E = FW.editor;
  const raiz = document.documentElement;

  const PACOTE = raiz.dataset.pacote === '1';
  const HASH = { '#hidraulica': 'H', '#pneumatica': 'P' };
  FW.edicao = raiz.dataset.edicao || HASH[location.hash] || null;
  FW.modo = 'edicao';

  const linkEdicao = (ed) => (PACOTE ? (ed === 'H' ? '#hidraulica' : '#pneumatica') : ed === 'H' ? '../HidraulicaWEB/index.html' : '../PneumaticaWEB/index.html');
  const linkInicio = () => (PACOTE ? location.pathname : '../index.html');
  if (PACOTE) window.addEventListener('hashchange', () => location.reload());

  /* ---------- tema ---------- */
  function aplicarTema() {
    const pref = U.pref('tema', null);
    const escuro = pref === 'escuro' || (pref === 'auto' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    raiz.dataset.theme = escuro ? 'dark' : 'light';
    // tamanho da interface (Configurações > Aparência): escala da fonte base
    const esc = Number(U.pref('escalaInterface', 100)) || 100;
    raiz.style.fontSize = esc === 100 ? '' : esc + '%';
  }
  aplicarTema();

  /** Arquivo > Configurações… (como no ComandoWEB): abas Aparência, Editor e Simulação; folha e carimbo têm janelas próprias. */
  function configuracoes() {
    const abasCfg = ['aparencia', 'editor', 'simulacao'];
    let aba = U.pref('cfgAba', 'aparencia');
    if (!abasCfg.includes(aba)) aba = 'aparencia';
    const corpo = U.el('<div class="fw-prefs"><div class="fw-jc-abas" role="tablist"></div><div class="fw-cfg-pag"></div></div>');
    const pag = corpo.querySelector('.fw-cfg-pag');
    const linha = (rot, ctrl) => { const l = U.el('<label class="fw-cfg-linha"><span></span></label>'); l.querySelector('span').textContent = FW.t(rot); l.appendChild(ctrl); return l; };
    const marca = (rot, valor, aoMudar) => {
      const l = U.el('<label class="fw-cfg-linha is-check"><input type="checkbox"><span></span></label>');
      l.querySelector('span').textContent = FW.t(rot);
      const i = l.querySelector('input'); i.checked = valor;
      i.addEventListener('change', () => aoMudar(i.checked));
      return l;
    };
    const escolha = (valor, ops, aoMudar) => {
      const s = document.createElement('select');
      for (const [v, t] of ops) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); }
      s.value = String(valor);
      s.addEventListener('change', () => aoMudar(s.value));
      return s;
    };
    function pagina() {
      corpo.querySelectorAll('.fw-jc-aba').forEach((b) => b.classList.toggle('is-on', b.dataset.aba === aba));
      pag.innerHTML = '';
      if (aba === 'aparencia') {
        pag.appendChild(linha('cfg.tema', escolha(U.pref('tema', 'claro') || 'claro', [['auto', FW.t('cfg.tema.auto')], ['claro', FW.t('cfg.tema.claro')], ['escuro', FW.t('cfg.tema.escuro')]],
          (v) => { U.salvarPref('tema', v); aplicarTema(); FW.emit('comandos'); })));
        pag.appendChild(linha('cfg.escala', escolha(U.pref('escalaInterface', 100), [85, 90, 100, 110, 120, 130].map((v) => [v, v + ' %']),
          (v) => { U.salvarPref('escalaInterface', Number(v)); aplicarTema(); FW.emit('redimensionar'); })));
        pag.appendChild(marca('cfg.paleta', !raiz.classList.contains('fw-sem-paleta'), () => FW.cmd.rodar('paleta')));
      } else if (aba === 'editor') {
        pag.appendChild(marca('cmd.grade', E.grade, () => FW.cmd.rodar('grade')));
        pag.appendChild(marca('cmd.conexoes', E.nomesConexoes, () => FW.cmd.rodar('conexoes')));
        pag.appendChild(marca('cmd.divisao', E.divisao, () => FW.cmd.rodar('divisao')));
        const bts = U.el('<div class="fw-cfg-bts"><button type="button" class="fw-btn" data-f></button><button type="button" class="fw-btn" data-c></button></div>');
        bts.querySelector('[data-f]').textContent = FW.t('cmd.configFolha');
        bts.querySelector('[data-c]').textContent = FW.t('cmd.carimbo');
        bts.querySelector('[data-f]').addEventListener('click', () => FW.cmd.rodar('configFolha'));
        bts.querySelector('[data-c]').addEventListener('click', () => FW.cmd.rodar('carimbo'));
        pag.appendChild(bts);
      } else {
        pag.appendChild(linha('sim.velocidade', escolha(FW.sim.velocidade, FW.sim.VELOCIDADES.map((v) => [v, FW.t('sim.velocidade.' + v)]), (v) => FW.cmd.rodar('velocidade.' + v))));
        pag.appendChild(linha('cfg.unidade', escolha(FW.unidades.pressao, ['bar', 'MPa', 'psi'].map((u) => [u, FW.t('unidade.pressao.' + u)]), (v) => FW.cmd.rodar('unidade.' + v))));
      }
    }
    for (const a of abasCfg) {
      const b = U.el(`<button class="fw-jc-aba" role="tab" data-aba="${a}"></button>`);
      b.textContent = FW.t('cfg.aba.' + a);
      b.addEventListener('click', () => { aba = a; U.salvarPref('cfgAba', a); pagina(); });
      corpo.querySelector('.fw-jc-abas').appendChild(b);
    }
    pagina();
    const j = FW.janela.criar({ titulo: FW.t('cfg.titulo'), corpo, aoAplicar: () => {} });
    j.classList.add('fw-janela-cfg');
    j.querySelector('[data-cancelar]').style.display = 'none'; // as mudanças valem na hora
  }

  /* =============================================================
   * Tela inicial
   * ============================================================= */
  function telaInicial() {
    document.title = FW.nomeApp();
    const cartao = (ed) => `<a class="fw-cartao fw-cartao-${ed}" href="${linkEdicao(ed)}" data-ed="${ed}">
        <span class="fw-cartao-ic">${FW.logo(ed === 'H' ? '#a3221c' : '#1f6fd1', ed)}</span>
        <span class="fw-cartao-txt"><strong>${U.esc(FW.t('edicao.' + ed))}</strong><span>${U.esc(FW.t('edicao.' + ed + '.desc'))}</span></span></a>`;
    document.body.innerHTML = `<main class="fw-inicio">
      <header class="fw-inicio-cab">${FW.logo()}<h1>${U.esc(FW.nomeApp())}<span class="fw-versao">${U.esc(FW.VERSAO_ROTULO)}</span></h1></header>
      <p class="fw-inicio-sub">${U.esc(FW.t('inicio.subtitulo'))}</p>
      <div class="fw-cartoes">${cartao('H')}${cartao('P')}</div>
      <button class="fw-btn fw-inicio-abrir">${FW.icone('abrir')}<span>${U.esc(FW.t('inicio.recentes'))}</span></button>
      <section class="fw-inicio-outros"><h2>${U.esc(FW.t('inicio.outros'))}</h2>
        <a class="fw-cartao fw-cartao-mini" href="../ComandoWEB/index.html"><span class="fw-cartao-txt"><strong>${U.esc(FW.t('inicio.comandoweb'))}</strong><span>${U.esc(FW.t('inicio.comandoweb.desc'))}</span></span></a>
      </section>
      <footer class="fw-inicio-pe">${U.esc(FW.t('sobre.idealizado', { nomes: FW.CREDITOS.idealizadores }))} ${U.esc(FW.t('sobre.desenvolvido', { nome: FW.CREDITOS.desenvolvedor }))}</footer>
    </main>`;
    document.querySelector('.fw-inicio-abrir').addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.fwh,.fwp,.ct';
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        if (/\.ct$/i.test(f.name)) { FW.ui.aviso(FW.t('arquivo.ctEmBreve'), 'erro'); return; }
        f.text().then((txt) => {
          let obj = null;
          try { obj = JSON.parse(txt); } catch (e) { /* inválido */ }
          if (!obj || obj.formato !== 'fluidweb') { FW.ui.aviso(FW.t('arquivo.invalido'), 'erro'); return; }
          try { sessionStorage.setItem('fluidweb.abrir', JSON.stringify({ texto: txt, nome: f.name })); } catch (e) { /* ignora */ }
          location.href = linkEdicao(obj.edicao === 'P' ? 'P' : 'H');
        });
      });
      inp.click();
    });
  }

  /* =============================================================
   * Abas de documento
   * ============================================================= */
  const CAMPOS = ['atual', 'nome', 'alterado', 'pilha', 'refazer', 'arquivo'];
  const abas = [];
  let ativa = -1;
  let contador = 0;

  function guardarAba() {
    const a = abas[ativa];
    if (!a) return;
    CAMPOS.forEach((k) => { a[k] = D[k]; });
    a.vista = Object.assign({}, E.vista);
  }

  FW.abas = {
    lista: abas,
    nova() {
      if (FW.sim) FW.sim.parar();
      guardarAba();
      ativa = -1; // a aba anterior já foi guardada: nada de gravar o documento novo nela
      contador++;
      D.arquivo = null;
      D.novo(FW.edicao);
      D.nome = FW.t('doc.semNome', { n: contador });
      abas.push({ vista: null });
      ativa = abas.length - 1;
      guardarAba();
      E.sel = new Set();
      FW.emit('selecao');
      FW.emit('documento');
      requestAnimationFrame(() => E.zoomFolha());
      desenharAbas();
    },
    abrir(obj, nome) {
      const vazia = D.atual && !D.alterado && !D.atual.componentes.length && !D.arquivo;
      if (!vazia) FW.abas.nova();
      D.carregar(obj, nome);
      D.arquivo = null;
      guardarAba();
      E.sel = new Set();
      FW.emit('selecao');
      E.zoomFolha();
      desenharAbas();
    },
    ativar(i) {
      if (i === ativa || !abas[i]) return;
      FW.sim.parar();
      guardarAba();
      if (ladoAba && abas[i] === ladoAba) ladoAba = abas[ativa]; // a aba do lado foi para o editor: troca
      ativa = i;
      const a = abas[i];
      CAMPOS.forEach((k) => { D[k] = a[k]; });
      E.sel = new Set();
      FW.emit('selecao');
      FW.emit('documento');
      if (a.vista) { Object.assign(E.vista, a.vista); E.desenharVista(); } else E.zoomFolha();
      desenharAbas();
    },
    async fechar(i) {
      if (i !== ativa) FW.abas.ativar(i);
      if (D.alterado && !(await FW.ui.confirmar(FW.t('dlg.salvarAntes'), FW.t('dlg.descartar'), true))) return;
      abas.splice(ativa, 1);
      ativa = -1;
      if (!abas.length) { FW.abas.nova(); return; }
      const j = Math.min(i, abas.length - 1);
      CAMPOS.forEach((k) => { D[k] = abas[j][k]; });
      ativa = j;
      E.sel = new Set();
      FW.emit('selecao');
      FW.emit('documento');
      if (abas[j].vista) { Object.assign(E.vista, abas[j].vista); E.desenharVista(); }
      desenharAbas();
    },
    /** Muda a aba de lugar (a ativa continua ativa). */
    mover(de, para) {
      if (de === para || !abas[de] || para < 0 || para >= abas.length) return;
      guardarAba();
      const atual = abas[ativa];
      const [a] = abas.splice(de, 1);
      abas.splice(para, 0, a);
      ativa = abas.indexOf(atual);
      desenharAbas();
    },
    nomes: () => { guardarAba(); return abas.map((a) => a.nome); },
    /** Objeto da aba ativa (guardado) e a ativação por objeto. */
    abaAtiva: () => { guardarAba(); return abas[ativa]; },
    ativarAba: (a) => { const i = abas.indexOf(a); if (i >= 0) FW.abas.ativar(i); return i >= 0; },
    /** Tela dividida: a aba i aparece ao lado do editor (sem i: a mais recente que não é a ativa). */
    dividir(i) {
      guardarAba();
      if (i === undefined) i = abas.findIndex((a, k) => k !== ativa);
      if (i < 0 || i === ativa || !abas[i]) { FW.emit('dica', FW.t('dividir.semOutra')); return; }
      ladoAba = abas[i];
      desenharLado();
      FW.emit('comandos');
    },
    juntar() { ladoAba = null; ligadas = false; desenharLado(); FW.emit('comandos'); },
    /** Liga as duas folhas da tela dividida: simulam juntas (bobina numa, válvula na outra…). */
    ligar(sim) {
      if (!FW.abas.dividida()) return;
      ligadas = sim === undefined ? !ligadas : !!sim;
      if (ligadas) {
        // ids repetidos (a mesma folha aberta duas vezes) misturariam os componentes
        guardarAba();
        const ids = new Set(D.atual.componentes.map((c) => c.id));
        if (ladoAba.atual.componentes.some((c) => ids.has(c.id))) { ligadas = false; FW.emit('dica', FW.t('dividir.idsRepetidos')); }
      }
      FW.sim.parar();
      desenharLado();
      FW.emit('comandos');
    },
    ligadas: () => ligadas && FW.abas.dividida(),
    docsSimulacao() { return ligadas && FW.abas.dividida() ? [D.atual, ladoAba.atual] : [D.atual]; },
    dividida: () => !!ladoAba && abas.includes(ladoAba),
    ladoIndice: () => abas.indexOf(ladoAba),
    algumaAlterada() {
      guardarAba();
      return abas.some((a) => a.alterado);
    },
  };

  let barraAbas = null;
  let ladoAba = null; // aba mostrada ao lado na tela dividida
  let ligadas = false; // folhas da tela dividida simulam juntas

  /** Painel ao lado: a folha da outra aba; um clique leva a edição para ela (e a atual vai para o lado). */
  function desenharLado() {
    const centro = document.querySelector('.fw-centro');
    if (!centro) return;
    let lado = centro.querySelector('.fw-lado');
    const ok = ladoAba && abas.includes(ladoAba) && abas[ativa] !== ladoAba;
    centro.classList.toggle('is-dividido', !!ok);
    if (!ok) { if (lado) lado.remove(); if (ladoAba && !abas.includes(ladoAba)) ladoAba = null; return; }
    if (!lado) {
      lado = U.el(`<div class="fw-lado"><div class="fw-lado-cab"><span class="fw-lado-nome"></span><span class="fw-flex"></span><label class="fw-lado-ligar"><input type="checkbox"><span></span></label><button class="fw-aba-x" aria-label="">×</button></div><div class="fw-lado-folha" role="button" tabindex="0"></div></div>`);
      lado.querySelector('.fw-lado-ligar span').textContent = FW.t('dividir.ligar');
      lado.querySelector('.fw-lado-ligar').title = FW.t('dividir.ligarDica');
      lado.querySelector('.fw-lado-ligar input').addEventListener('change', () => FW.abas.ligar());
      lado.querySelector('.fw-aba-x').setAttribute('aria-label', FW.t('dividir.fechar'));
      lado.querySelector('.fw-aba-x').title = FW.t('dividir.fechar');
      lado.querySelector('.fw-aba-x').addEventListener('click', () => FW.abas.juntar());
      lado.querySelector('.fw-lado-folha').addEventListener('pointerdown', (e) => {
        // o editor passa para este lado; a aba que estava no editor vem para cá
        e.preventDefault();
        if (FW.sim.ativo && ligadas) { FW.emit('dica', FW.t('dividir.simulando')); return; }
        const ir = abas.indexOf(ladoAba);
        ladoAba = abas[ativa];
        FW.abas.ativar(ir);
      });
      centro.appendChild(lado);
    }
    lado.querySelector('.fw-lado-nome').textContent = ladoAba.nome + '.' + (FW.edicao === 'P' ? 'fwp' : 'fwh');
    lado.querySelector('.fw-lado-folha').title = FW.t('dividir.dica');
    lado.querySelector('.fw-lado-ligar input').checked = ligadas;
    lado.classList.toggle('is-ligada', ligadas);
    // folhas ligadas na simulação: o lado mostra o estado ao vivo (cilindros, válvulas, linhas com pressão)
    const vivo = ligadas && FW.sim.ativo ? { estado: FW.sim.estado, linhas: FW.sim.linhas } : undefined;
    lado.querySelector('.fw-lado-folha').innerHTML = FW.render.svgFolha(ladoAba.atual, vivo).replace(/width="[^"]*mm" height="[^"]*mm"/, 'width="100%" height="100%"');
  }
  let quadroLado = 0;
  FW.on('simulacao', () => { if (ligadas && ladoAba && !quadroLado) quadroLado = requestAnimationFrame(() => { quadroLado = 0; desenharLado(); }); });
  FW.on('modo', () => { if (ligadas && ladoAba) desenharLado(); });
  function desenharAbas() {
    if (!barraAbas) return;
    guardarAba();
    barraAbas.innerHTML = '';
    abas.forEach((a, i) => {
      const t = U.el(`<div class="fw-aba${i === ativa ? ' is-on' : ''}" role="tab" title=""><span class="fw-aba-nome"></span>${a.alterado ? '<span class="fw-sujo"></span>' : ''}<button class="fw-aba-x" aria-label="${U.esc(FW.t('dlg.fechar'))}">×</button></div>`);
      t.querySelector('.fw-aba-nome').textContent = a.nome + '.' + (FW.edicao === 'P' ? 'fwp' : 'fwh');
      if (ligadas && FW.abas.dividida() && (i === ativa || a === ladoAba)) t.classList.add('is-ligada');
      t.title = t.querySelector('.fw-aba-nome').textContent;
      t.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('.fw-aba-x')) return;
        const antes = ativa;
        FW.abas.ativar(i);
        arrastarAba(e, i, antes);
      });
      t.querySelector('.fw-aba-x').addEventListener('click', (e) => { e.stopPropagation(); FW.abas.fechar(i); });
      barraAbas.appendChild(t);
    });
    const mais = U.el(`<button class="fw-aba-nova" title="${U.esc(FW.t('cmd.novo'))}">${FW.icone('mais')}</button>`);
    mais.addEventListener('click', () => FW.abas.nova());
    barraAbas.appendChild(mais);
    const div = U.el(`<button class="fw-aba-nova fw-aba-dividir${FW.abas.dividida() ? ' is-on' : ''}" title="${U.esc(FW.t('cmd.dividir'))}">${FW.icone('dividir')}</button>`);
    div.addEventListener('click', () => FW.cmd.rodar('dividir'));
    barraAbas.appendChild(div);
    desenharLado();
  }

  /** Arrastar a aba i para reorganizar (as vizinhas abrem espaço com animação; Esc cancela), como no ComandoWEB. */
  function arrastarAba(e, i, antes) {
    const els = [...barraAbas.querySelectorAll('.fw-aba')];
    const el = els[i];
    if (!el || els.length < 2) return;
    const area = document.querySelector('.fw-area');
    const fundoAbas = barraAbas.getBoundingClientRect().bottom;
    let paraOLado = false, dica = null;
    const rs = els.map((x) => x.getBoundingClientRect());
    const vao = rs.length > 1 ? Math.max(0, rs[1].left - rs[0].right) : 0;
    const larg = rs[i].width + vao;
    const x0 = e.clientX;
    let alvo = i, ativo = false;
    const mover = (ev) => {
      const dx = ev.clientX - x0;
      if (!ativo && Math.abs(dx) < 6) return;
      if (!ativo) { ativo = true; el.classList.add('is-arrastando'); barraAbas.classList.add('is-arrastando'); }
      // puxada para baixo, sobre a metade direita da folha: tela dividida (como no ComandoWEB)
      const ar = area.getBoundingClientRect();
      paraOLado = ev.clientY > fundoAbas + 30 && ev.clientX > ar.left + ar.width / 2;
      if (paraOLado && !dica) { dica = U.el('<div class="fw-dica-dividir"></div>'); dica.textContent = FW.t('dividir.soltar'); area.appendChild(dica); }
      else if (!paraOLado && dica) { dica.remove(); dica = null; }
      el.style.transform = `translateX(${dx}px)` + (ev.clientY > fundoAbas + 30 ? ` translateY(${Math.min(40, ev.clientY - fundoAbas)}px)` : '');
      const cx = rs[i].left + rs[i].width / 2 + dx;
      alvo = 0;
      rs.forEach((r, k) => { if (k !== i && cx > r.left + r.width / 2) alvo++; });
      els.forEach((o, k) => {
        if (k === i) return;
        const s = k > i && k <= alvo ? -larg : k < i && k >= alvo ? larg : 0;
        o.style.transform = s ? `translateX(${s}px)` : '';
      });
    };
    const fim = (cancelar) => {
      removeEventListener('pointermove', mover);
      removeEventListener('pointerup', solta);
      removeEventListener('keydown', esc, true);
      els.forEach((o) => { o.style.transform = ''; });
      el.classList.remove('is-arrastando');
      barraAbas.classList.remove('is-arrastando');
      if (dica) { dica.remove(); dica = null; }
      if (!cancelar && ativo && paraOLado) {
        // a aba puxada vai para o lado; o editor fica com a que estava aberta (ou outra qualquer)
        const puxada = abas[i];
        const outra = antes !== i && abas[antes] ? antes : abas.findIndex((a) => a !== puxada);
        if (outra < 0) return;
        FW.abas.ativar(outra);
        FW.abas.dividir(abas.indexOf(puxada));
        return;
      }
      if (!cancelar && ativo && alvo !== i) FW.abas.mover(i, alvo);
    };
    const solta = () => fim(false);
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); fim(true); } };
    addEventListener('pointermove', mover);
    addEventListener('pointerup', solta);
    addEventListener('keydown', esc, true);
  }

  /* =============================================================
   * Comandos
   * ============================================================= */
  function definirComandos() {
    const C = FW.cmd.def;
    const temSel = () => FW.modo === 'edicao' && E.sel.size > 0;
    const temComp = () => FW.modo === 'edicao' && E.compsSel().length > 0;
    const naEdicao = () => FW.modo === 'edicao';

    C('novo', { icone: 'novo', tecla: 'Ctrl+N', fazer: () => FW.abas.nova() });
    C('abrir', { icone: 'abrir', tecla: 'Ctrl+O', fazer: () => FW.arquivos.abrir() });
    C('exemplos', { ativo: () => FW.exemplos.lista(FW.edicao).length > 0, fazer: mostrarExemplos });
    C('salvar', { icone: 'salvar', tecla: 'Ctrl+S', fazer: () => FW.arquivos.salvar(false).then(desenharAbas) });
    C('salvarComo', { tecla: 'Ctrl+Shift+S', fazer: () => FW.arquivos.salvar(true).then(desenharAbas) });
    C('imprimir', { icone: 'imprimir', tecla: 'Ctrl+P', fazer: () => FW.arquivos.imprimir() });
    C('exportarImagem', { icone: 'imagem', fazer: () => FW.arquivos.exportarPng() });
    C('exportarLista', { fazer: () => FW.lista.exportar() });
    C('exportarSvg', { fazer: () => FW.arquivos.exportarSvg() });
    C('configuracoes', { icone: 'propriedades', fazer: configuracoes });
    C('configFolha', { icone: 'folha', fazer: () => FW.arquivos.configurarFolha() });
    C('carimbo', { icone: 'carimbo', fazer: () => FW.arquivos.carimbo() });
    C('trocarEdicao', { rotulo: 'edicao.trocar', fazer: () => irPara(linkEdicao(FW.edicao === 'H' ? 'P' : 'H')) });
    C('inicio', { icone: 'inicio', fazer: () => irPara(linkInicio()) });

    C('desfazer', { icone: 'desfazer', tecla: 'Ctrl+Z', ativo: () => naEdicao() && D.pilha.length > 0, fazer: () => D.desfazer() });
    C('refazer', { icone: 'refazer', tecla: 'Ctrl+Y', ativo: () => naEdicao() && D.refazer.length > 0, fazer: () => D.refazerUltimo() });
    C('recortar', { icone: 'recortar', tecla: 'Ctrl+X', ativo: temComp, fazer: () => E.recortar() });
    C('copiar', { icone: 'copiar', tecla: 'Ctrl+C', ativo: temComp, fazer: () => E.copiar() });
    C('colar', { icone: 'colar', tecla: 'Ctrl+V', ativo: () => naEdicao() && E.podeColar(), fazer: () => E.colar() });
    C('duplicar', { icone: 'duplicar', tecla: 'Ctrl+D', ativo: temComp, fazer: () => E.duplicar() });
    C('apagar', { icone: 'apagar', tecla: 'Del', ativo: temSel, fazer: () => E.apagar() });
    C('agrupar', { tecla: 'Ctrl+G', ativo: () => naEdicao() && E.compsSel().length > 1, fazer: () => E.agrupar() });
    C('desagrupar', { tecla: 'Ctrl+Shift+G', ativo: () => naEdicao() && E.compsSel().some((c) => c.grupo), fazer: () => E.desagrupar() });
    C('frente', { ativo: temComp, fazer: () => E.ordem(1) });
    C('tras', { ativo: temComp, fazer: () => E.ordem(-1) });
    C('desRetangulo', { icone: 'retangulo', rotulo: 'comp.retangulo.nome', ativo: naEdicao, fazer: () => E.inserirNoMeio('retangulo') });
    C('desElipse', { icone: 'elipse', rotulo: 'comp.elipse.nome', ativo: naEdicao, fazer: () => E.inserirNoMeio('elipse') });
    C('desLinha', { icone: 'linhaD', rotulo: 'comp.linhaDesenho.nome', ativo: naEdicao, fazer: () => E.inserirNoMeio('linhaDesenho') });
    C('inserirImagem', { icone: 'imagem', ativo: naEdicao, fazer: () => FW.desenhos.inserirImagem() });
    C('inserirTexto', { icone: 'texto', ativo: naEdicao, fazer: () => { const c = E.inserirNoMeio('texto'); if (c) FW.janela.abrir(c.id); } });
    C('selecionarTudo', { icone: 'selecionarTudo', tecla: 'Ctrl+A', ativo: naEdicao, fazer: () => E.selecionarTudo() });
    C('girar', { icone: 'girar', tecla: 'R', ativo: temComp, fazer: () => E.girar() });
    C('espelharH', { icone: 'espelharH', tecla: 'H', ativo: temComp, fazer: () => E.espelhar('H') });
    C('espelharV', { icone: 'espelharV', tecla: 'V', ativo: temComp, fazer: () => E.espelhar('V') });
    C('propriedades', { icone: 'propriedades', tecla: 'Enter', ativo: () => FW.modo === 'edicao' && E.sel.size === 1, fazer: abrirJanela });

    C('zoomTudo', { icone: 'zoomTudo', tecla: 'Ctrl+0', fazer: () => E.zoomFolha() });
    C('zoom100', { icone: 'zoom100', tecla: 'Ctrl+1', fazer: () => E.zoom100() });
    C('zoomMais', { icone: 'zoomMais', tecla: '+', fazer: () => E.zoomEm(1.25) });
    C('zoomMenos', { icone: 'zoomMenos', tecla: '−', fazer: () => E.zoomEm(0.8) });
    C('grade', { icone: 'grade', marcado: () => E.grade, fazer: () => { E.grade = !E.grade; U.salvarPref('grade', E.grade); E.desenhar(); } });
    C('dividir', { icone: 'dividir', marcado: () => FW.abas.dividida(), fazer: () => (FW.abas.dividida() ? FW.abas.juntar() : FW.abas.dividir()) });
    C('grandezas', { fazer: () => FW.grandezas.janela() });
    C('caminhos', { marcado: () => FW.caminhos.ativo, fazer: () => FW.caminhos.alternar() });
    C('divisao', { marcado: () => E.divisao, fazer: () => { E.divisao = !E.divisao; U.salvarPref('divisao', E.divisao); E.desenhar(); } });
    C('conexoes', { icone: 'conexoes', marcado: () => E.nomesConexoes, fazer: () => { E.nomesConexoes = !E.nomesConexoes; U.salvarPref('nomesConexoes', E.nomesConexoes); E.desenhar(); } });
    C('paleta', { icone: 'paleta', marcado: () => !raiz.classList.contains('fw-sem-paleta'), fazer: () => { raiz.classList.toggle('fw-sem-paleta'); U.salvarPref('semPaleta', raiz.classList.contains('fw-sem-paleta')); } });
    C('tema', { icone: 'tema', marcado: () => raiz.dataset.theme === 'dark', fazer: () => { U.salvarPref('tema', raiz.dataset.theme === 'dark' ? 'claro' : 'escuro'); aplicarTema(); } });
    for (const un of ['bar', 'MPa', 'psi']) {
      C('unidade.' + un, {
        rotulo: 'unidade.pressao.' + un,
        marcado: () => FW.unidades.pressao === un,
        fazer: () => { FW.unidades.pressao = un; U.salvarPref('unidadePressao', un); FW.emit('selecao'); },
      });
    }

    const iniciar = () => {
      E.limparSelecao();
      FW.sim.iniciar();
    };
    C('iniciar', { icone: 'iniciar', tecla: 'F9', ativo: () => !FW.sim.ativo || FW.sim.pausado, fazer: iniciar });
    C('pausar', { icone: 'pausar', tecla: 'F8', ativo: () => FW.sim.ativo, marcado: () => FW.sim.pausado, fazer: () => FW.sim.pausar() });
    C('parar', { icone: 'parar', tecla: 'F5', ativo: () => FW.sim.ativo, fazer: () => FW.sim.parar() });
    for (const v of FW.sim.VELOCIDADES) {
      C('velocidade.' + v, { rotulo: 'sim.velocidade.' + v, marcado: () => FW.sim.velocidade === v, fazer: () => { FW.sim.velocidade = v; U.salvarPref('velocidade', v); FW.emit('comandos'); } });
    }
    C('passo', { icone: 'passo', tecla: 'Shift+F9', fazer: () => FW.sim.passoAPasso(0.1) });
    C('verificar', { icone: 'verificar', tecla: 'F6', fazer: () => FW.verificar() });
    C('diagrama', { icone: 'diagrama', tecla: 'F7', marcado: () => FW.diagrama.visivel, fazer: () => FW.diagrama.mostrar() });

    C('guia', { icone: 'ajuda', fazer: mostrarGuia });
    C('atalhos', { icone: 'atalhos', fazer: mostrarAtalhos });
    C('reportar', { icone: 'sobre', fazer: () => window.open(FW.urlReportar(), '_blank', 'noopener') });
    C('simbologia', { icone: 'normas', rotulo: FW.edicao === 'P' ? 'cmd.simbologiaP' : 'cmd.simbologiaH', fazer: () => FW.guiaSimbologia.abrir() });
    C('normas', { icone: 'pdf', fazer: mostrarNormas });
    C('sobre', { icone: 'sobre', fazer: mostrarSobre });
  }

  async function irPara(url) {
    FW.sim.parar();
    if (FW.abas.algumaAlterada() && !(await FW.ui.confirmar(FW.t('dlg.salvarAntes'), FW.t('dlg.descartar'), true))) return;
    sairSemPerguntar = true;
    location.href = url;
  }
  let sairSemPerguntar = false;

  function abrirJanela() {
    const id = [...E.sel][0];
    if (id) FW.janela.abrir(id, { propriedades: true });
  }

  /* =============================================================
   * Menus e barra de ícones
   * ============================================================= */
  const MENUS = {
    arquivo: ['novo', 'abrir', 'exemplos', 'salvar', 'salvarComo', '-', 'imprimir', 'exportarImagem', 'exportarSvg', 'exportarLista', '-', 'configFolha', 'carimbo', 'configuracoes', '-', 'trocarEdicao', 'inicio'],
    editar: ['desfazer', 'refazer', '-', 'recortar', 'copiar', 'colar', 'duplicar', 'apagar', '-', 'inserirTexto', 'inserirImagem', 'frente', 'tras', '-', 'agrupar', 'desagrupar', '-', 'selecionarTudo', '-', 'girar', 'espelharH', 'espelharV', '-', 'propriedades'],
    ver: ['zoomTudo', 'zoom100', 'zoomMais', 'zoomMenos', '-', 'grade', 'divisao', 'dividir', 'conexoes', 'caminhos', 'paleta', '-', 'unidade.bar', 'unidade.MPa', 'unidade.psi', '-', 'tema'],
    simular: ['iniciar', 'pausar', 'passo', 'parar', '-', 'grandezas', '-', ...FW.sim.VELOCIDADES.map((v) => 'velocidade.' + v), '-', 'verificar', 'diagrama'],
    ajuda: ['guia', 'simbologia', 'normas', 'atalhos', '-', 'reportar', 'sobre'],
  };
  const CONTEXTO = ['recortar', 'copiar', 'colar', 'duplicar', 'apagar', '-', 'girar', 'espelharH', 'espelharV', '-', 'frente', 'tras', 'agrupar', 'desagrupar', '-', 'propriedades'];
  const BARRA = [['novo', 'abrir', 'salvar', 'imprimir'], ['desfazer', 'refazer'], ['recortar', 'copiar', 'colar', 'apagar'], ['girar', 'espelharH', 'espelharV'], ['inserirTexto', 'desLinha', 'desRetangulo', 'desElipse', 'inserirImagem'], ['iniciar', 'pausar', 'passo', 'parar', 'verificar', 'diagrama'], ['zoomTudo', 'zoomMais', 'zoomMenos', 'grade', 'tema']];

  function itemMenu(id) {
    if (id === '-') return U.el('<div class="fw-menu-sep"></div>');
    const c = FW.cmd.get(id);
    const marcado = c.marcado ? c.marcado() : false;
    const ic = c.marcado ? (marcado ? FW.icone('check') : '') : c.icone ? FW.icone(c.icone) : '';
    const b = U.el(`<button class="fw-menu-item${marcado ? ' is-checked' : ''}" data-cmd="${id}" role="menuitem"><span class="fw-mi-ic">${ic}</span><span class="fw-mi-txt"></span><span class="fw-mi-tecla">${c.tecla || ''}</span></button>`);
    b.querySelector('.fw-mi-txt').textContent = FW.t(c.rotulo, { outra: FW.t('edicao.' + (FW.edicao === 'H' ? 'P' : 'H')) });
    b.disabled = !c.ativo();
    b.addEventListener('click', () => { fecharMenus(); FW.cmd.rodar(id); });
    return b;
  }

  function preencher(pop, ids) {
    pop.innerHTML = '';
    ids.forEach((id) => pop.appendChild(itemMenu(id)));
  }

  function fecharMenus() {
    document.querySelectorAll('.fw-menu.is-open').forEach((m) => m.classList.remove('is-open'));
    document.querySelectorAll('.fw-ctx').forEach((m) => m.remove());
  }

  function montarMenus(el) {
    for (const [nome, ids] of Object.entries(MENUS)) {
      const m = U.el(`<div class="fw-menu"><button class="fw-menu-btn" aria-haspopup="true"></button><div class="fw-menu-pop" role="menu"></div></div>`);
      const btn = m.querySelector('.fw-menu-btn');
      btn.textContent = FW.t('menu.' + nome);
      const pop = m.querySelector('.fw-menu-pop');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const aberto = m.classList.contains('is-open');
        fecharMenus();
        if (!aberto) { preencher(pop, ids); m.classList.add('is-open'); }
      });
      btn.addEventListener('mouseenter', () => {
        if (document.querySelector('.fw-menu.is-open') && !m.classList.contains('is-open')) {
          fecharMenus();
          preencher(pop, ids);
          m.classList.add('is-open');
        }
      });
      el.appendChild(m);
    }
    const extra = U.el('<div class="fw-menu-extra"></div>');
    for (const id of ['configFolha', 'carimbo']) {
      const c = FW.cmd.get(id);
      const b = U.el(`<button class="fw-menu-btn">${FW.icone(c.icone)}<span></span></button>`);
      b.querySelector('span').textContent = FW.t(c.rotulo).replace(/…$/, '');
      b.title = FW.t(c.rotulo);
      b.addEventListener('click', () => FW.cmd.rodar(id));
      extra.appendChild(b);
    }
    el.appendChild(extra);
    document.addEventListener('mousedown', (e) => { if (!e.target.closest('.fw-menu, .fw-ctx')) fecharMenus(); });
  }

  function montarBarra(el) {
    for (const grupo of BARRA) {
      const g = U.el('<div class="fw-tb-grupo"></div>');
      for (const id of grupo) {
        const c = FW.cmd.get(id);
        const b = U.el(`<button class="fw-tb-btn" data-cmd="${id}">${FW.icone(c.icone)}</button>`);
        b.title = FW.t(c.rotulo) + (c.tecla ? ' (' + c.tecla + ')' : '');
        b.setAttribute('aria-label', FW.t(c.rotulo));
        b.addEventListener('click', () => FW.cmd.rodar(id));
        g.appendChild(b);
      }
      el.appendChild(g);
      if (grupo.includes('iniciar')) {
        // velocidade da simulação ao lado dos botões de simular
        const sel = U.el('<select class="fw-vel" data-vel></select>');
        for (const v of FW.sim.VELOCIDADES) { const o = document.createElement('option'); o.value = v; o.textContent = String(v).replace('.', ',') + '×'; o.title = FW.t('sim.velocidade.' + v); sel.appendChild(o); }
        sel.title = FW.t('sim.velocidade');
        sel.setAttribute('aria-label', FW.t('sim.velocidade'));
        sel.addEventListener('change', () => FW.cmd.rodar('velocidade.' + sel.value));
        g.appendChild(sel);
      }
    }
  }

  function atualizarBarra() {
    const vel = document.querySelector('.fw-vel');
    if (vel) vel.value = String(FW.sim.velocidade);
    document.querySelectorAll('.fw-tb-btn[data-cmd]').forEach((b) => {
      const c = FW.cmd.get(b.dataset.cmd);
      b.disabled = !c.ativo();
      b.classList.toggle('is-on', !!(c.marcado && c.marcado()));
    });
  }

  /* =============================================================
   * Ajuda
   * ============================================================= */
  function mostrarSobre() {
    const normas = FW.t('normas.lista').map(([n, d]) => `<tr><td><strong>${U.esc(n)}</strong></td><td>${U.esc(d)}</td></tr>`).join('');
    const hist = FW.HISTORICO.map(([v, t]) => `<li><strong>v${U.esc(v)}</strong> ${U.esc(t)}</li>`).join('');
    FW.ui.dialogo({
      titulo: FW.t('sobre.titulo'),
      corpo: `<div class="fw-sobre">${FW.logo()}<h3>${U.esc(FW.nomeApp())} <span class="fw-versao">${U.esc(FW.VERSAO_ROTULO)}</span></h3>
        <p>${U.esc(FW.t(FW.edicao === 'P' ? 'sobre.textoP' : 'sobre.textoH'))}</p>
        <div class="fw-sobre-cred"><span class="fw-muted">${U.esc(FW.t('sobre.idealizadoPor'))}</span><b>${U.esc(FW.CREDITOS.idealizadores)}</b>
          <span class="fw-muted fw-sobre-sep">${U.esc(FW.t('sobre.desenvolvidoPor'))}</span><b>${U.esc(FW.CREDITOS.desenvolvedor)}</b></div>
        <p class="fw-muted">${U.esc(FW.t('sobre.aviso'))}</p>
        <details class="fw-historico"><summary>${U.esc(FW.t('sobre.historico'))}</summary><ul>${hist}</ul></details>
        <details class="fw-normas-lista"><summary>${U.esc(FW.t('normas.intro'))}</summary><table class="fw-tabela">${normas}</table></details></div>`,
      botoes: [{ rotulo: FW.t('dlg.fechar'), valor: null, primario: true }],
    });
  }

  /** Arquivo > Exemplos: circuitos prontos da edição, cada um abre numa aba nova. */
  function mostrarExemplos() {
    const corpo = U.el('<div class="fw-exemplos"></div>');
    let fechar = null;
    for (const e of FW.exemplos.lista(FW.edicao)) {
      const b = U.el('<button class="fw-exemplo"><strong></strong><span></span></button>');
      b.dataset.exemplo = e.id;
      b.querySelector('strong').textContent = FW.t('exemplo.' + e.id + '.titulo');
      b.querySelector('span').textContent = FW.t('exemplo.' + e.id + '.texto');
      b.addEventListener('click', () => { FW.sim.parar(); FW.exemplos.abrir(e.id); if (fechar) fechar(); });
      corpo.appendChild(b);
    }
    FW.ui.dialogo({ titulo: FW.t('exemplos.titulo'), corpo, largo: true, botoes: [{ rotulo: FW.t('dlg.fechar'), valor: null }] });
    fechar = () => { const f = document.querySelectorAll('.fw-modal-fundo'); const x = f.length && f[f.length - 1].querySelector('[data-fechar]'); if (x) x.click(); };
  }

  /** Ajuda > Guia rápido: o que dá para fazer, em seções curtas (abre a primeira; as outras com um clique). */
  function mostrarGuia() {
    const secoes = FW.t('guia.secoes');
    const corpo = secoes.map(([titulo, itens], i) => `<details class="fw-guia"${i ? '' : ' open'}><summary>${U.esc(titulo)}</summary><ul>${itens.map((t) => `<li>${U.esc(t)}</li>`).join('')}</ul></details>`).join('');
    FW.ui.dialogo({ titulo: FW.t('cmd.guia'), corpo, largo: true });
  }

  function mostrarAtalhos() {
    const linhas = FW.t('atalhos.lista').map(([k, t]) => `<tr><td>${k.split(' / ').map((x) => `<kbd>${U.esc(x)}</kbd>`).join(' / ')}</td><td>${U.esc(t)}</td></tr>`).join('');
    FW.ui.dialogo({ titulo: FW.t('cmd.atalhos'), corpo: `<table class="fw-tabela">${linhas}</table>`, largo: true });
  }

  /** Ajuda > Norma de simbologia (PDF): abre o resumo das normas no leitor em tela cheia. */
  function mostrarNormas() {
    const doc = FW.documentos && FW.documentos.simbologia;
    if (!doc) { FW.ui.dialogo({ titulo: FW.t('cmd.normas'), corpo: `<p class="fw-muted">${U.esc(FW.t('normas.semPdf'))}</p>` }); return; }
    FW.leitorPdf.abrir({ titulo: FW.t('normas.pdf.titulo'), doc });
  }

  /* =============================================================
   * Barra de status
   * ============================================================= */
  function montarStatus(el) {
    el.innerHTML = `<span class="fw-st fw-st-modo"></span><span class="fw-st fw-st-dica"></span><span class="fw-flex"></span>
      <span class="fw-st fw-st-doc"></span><span class="fw-st fw-st-cursor"></span><span class="fw-st fw-st-zoom"></span>`;
    const modo = el.querySelector('.fw-st-modo');
    const dica = el.querySelector('.fw-st-dica');
    const doc = el.querySelector('.fw-st-doc');
    const cur = el.querySelector('.fw-st-cursor');
    const zoom = el.querySelector('.fw-st-zoom');
    const dicaModo = () => (FW.sim.ativo ? FW.t('status.dicaSim') : FW.t('status.dica'));
    const atualizarModo = () => {
      modo.textContent = FW.t(!FW.sim.ativo ? 'status.edicao' : FW.sim.pausado ? 'status.pausa' : 'status.simulacao');
      modo.classList.toggle('is-sim', FW.sim.ativo && !FW.sim.pausado);
      modo.classList.toggle('is-pausa', FW.sim.ativo && FW.sim.pausado);
      dica.textContent = dicaModo();
      raiz.classList.toggle('fw-simulando', FW.sim.ativo);
    };
    FW.on('modo', atualizarModo);
    atualizarModo();
    let temporizador = null;
    FW.on('dica', (t) => {
      dica.textContent = t;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => { dica.textContent = dicaModo(); }, 3500);
    });
    FW.on('documento', () => {
      const f = D.atual.folha, [w, h] = D.tamanhoFolha();
      doc.textContent = FW.t('status.folha', { f: f.formato === 'personalizado' ? FW.t('folha.personalizado') : FW.t('folha.f.' + f.formato), o: f.formato === 'personalizado' ? '' : FW.t('folha.' + (f.orientacao || 'paisagem')).toLowerCase(), w: Math.round(w), h: Math.round(h) }) + ' · ' +
        FW.t('status.componentes', { n: D.atual.componentes.filter((c) => c.tipo !== 'juncao').length }) + ' · ' + FW.t('status.linhas', { n: D.atual.linhas.length });
    });
    FW.on('cursor', ([x, y]) => { cur.textContent = `x ${U.num(x, 1)} · y ${U.num(y, 1)} mm`; });
    FW.on('vista', () => { zoom.textContent = Math.round((E.vista.zoom / (96 / 25.4)) * 100) + '%'; });
  }

  /* =============================================================
   * Teclado
   * ============================================================= */
  function teclado(e) {
    if (document.querySelector('.fw-modal-fundo')) return;
    const t = e.target;
    const digitando = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    const k = e.key;
    const ctrl = e.ctrlKey || e.metaKey;
    const rodar = (id) => { e.preventDefault(); FW.cmd.rodar(id); };

    if (k === 'F5') return rodar('parar');
    if (k === 'F6') return rodar('verificar');
    if (k === 'F7') return rodar('diagrama');
    if (FW.sim.ativo && !digitando && !ctrl && !e.altKey && /^[pvfoPVFO]$/.test(k) && FW.grandezas.tecla(k)) { e.preventDefault(); return; }
    if (k === 'F9' && e.shiftKey) return rodar('passo');
    if (k === 'F8') return rodar('pausar');
    if (k === 'F9') return rodar('iniciar');
    if (ctrl) {
      const kk = k.toLowerCase();
      if (kk === 'n') return rodar('novo');
      if (kk === 'o') return rodar('abrir');
      if (kk === 's') return rodar(e.shiftKey ? 'salvarComo' : 'salvar');
      if (kk === 'p') return rodar('imprimir');
      if (digitando) return;
      if (kk === 'z') return rodar(e.shiftKey ? 'refazer' : 'desfazer');
      if (kk === 'y') return rodar('refazer');
      if (kk === 'c') return rodar('copiar');
      if (kk === 'x') return rodar('recortar');
      if (kk === 'v') { if (E.podeColar()) return rodar('colar'); return; } // sem componentes copiados: o navegador cola (imagem)
      if (kk === 'd') return rodar('duplicar');
      if (kk === 'a') return rodar('selecionarTudo');
      if (kk === 'g') return rodar(e.shiftKey ? 'desagrupar' : 'agrupar');
      if (kk === '0') return rodar('zoomTudo');
      if (kk === '1') return rodar('zoom100');
      if (kk === '=' || kk === '+') return rodar('zoomMais');
      if (kk === '-') return rodar('zoomMenos');
      return;
    }
    if (digitando) return;
    if (k === 'Delete' || k === 'Backspace') return rodar('apagar');
    if (k === 'Enter' && t === E.svg) return rodar('propriedades');
    if (k === 'Escape') { fecharMenus(); if (E.acao) { E.acao = null; E.desenhar(); } else E.limparSelecao(); return; }
    if (k === 'r' || k === 'R') return rodar('girar');
    if (k === 'h' || k === 'H') return rodar('espelharH');
    if (k === 'v' || k === 'V') return rodar('espelharV');
    if (k === '+' || k === '=') return rodar('zoomMais');
    if (k === '-') return rodar('zoomMenos');
    if (k === ' ') { E.espaco = true; E.svg.classList.add('fw-pode-pan'); e.preventDefault(); return; }
    const passo = e.shiftKey ? 10 : FW.GRADE;
    const setas = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    if (setas[k] && E.compsSel().length) { e.preventDefault(); E.mover(...setas[k]); }
  }

  /* =============================================================
   * Montagem do editor
   * ============================================================= */
  function telaEditor() {
    const ed = FW.edicao;
    raiz.dataset.edicao = ed;
    /* título da aba fica o do HTML (SEO) */
    if (U.pref('semPaleta', false)) raiz.classList.add('fw-sem-paleta');
    document.body.innerHTML = `<div class="fw-app">
      <header class="fw-top">
        <div class="fw-menubar">
          <a class="fw-marca" href="${linkInicio()}" title="${U.esc(FW.t('cmd.inicio'))}">${FW.logo()}<span>${U.esc(FW.nomeApp())}</span><span class="fw-versao">${U.esc(FW.VERSAO_ROTULO)}</span></a>
          <span class="fw-edicao-pilula">${U.esc(FW.t('edicao.' + ed))}</span>
          <nav class="fw-menus"></nav>
          <span class="fw-flex"></span><span class="fw-docnome"></span><a class="fw-reportar" href="${FW.urlReportar()}" target="_blank" rel="noopener" title="${U.esc(FW.t('cmd.reportar'))}" aria-label="${U.esc(FW.t('cmd.reportar'))}">${FW.icone('bug')}<span>${U.esc(FW.t('reportar.curto'))}</span></a>
        </div>
        <div class="fw-toolbar"></div>
      </header>
      <div class="fw-main">
        <aside class="fw-paleta"></aside>
        <section class="fw-centro"><div class="fw-abas" role="tablist"></div><div class="fw-area"></div></section>
      </div>
      <footer class="fw-status"></footer>
    </div>`;
    document.querySelector('.fw-marca').addEventListener('click', (e) => { e.preventDefault(); FW.cmd.rodar('inicio'); });

    definirComandos();
    montarMenus(document.querySelector('.fw-menus'));
    montarBarra(document.querySelector('.fw-toolbar'));
    montarStatus(document.querySelector('.fw-status'));
    barraAbas = document.querySelector('.fw-abas');
    E.montar(document.querySelector('.fw-area'));
    FW.paleta.montar(document.querySelector('.fw-paleta'));
    FW.sim.velocidade = FW.sim.VELOCIDADES.includes(Number(U.pref('velocidade', 1))) ? Number(U.pref('velocidade', 1)) : 1;
    FW.diagrama.iniciar();

    const nomeDoc = () => { const el = document.querySelector('.fw-docnome'); if (el) el.textContent = D.nome + (D.alterado ? ' •' : ''); };
    FW.on('documento', () => { desenharAbas(); atualizarBarra(); nomeDoc(); });
    // zoom no canto da folha (como no ComandoWEB)
    const zc = U.el('<div class="fw-zoomcanto"></div>');
    for (const id of ['zoomMenos', 'zoomTudo', 'zoomMais']) {
      const c = FW.cmd.get(id);
      const bt = U.el(`<button type="button" data-cmd="${id}">${FW.icone(c.icone)}</button>`);
      bt.title = FW.t(c.rotulo) + (c.tecla ? ' (' + c.tecla + ')' : '');
      bt.addEventListener('click', () => FW.cmd.rodar(id));
      zc.appendChild(bt);
    }
    document.querySelector('.fw-area').appendChild(zc);
    // barra flutuante da simulação (como no ComandoWEB): ponto piscando, pausa/continuar, passo a passo e Parar
    const sb = U.el(`<div class="fw-simbar" hidden><span class="fw-simbar-dot"></span><span class="fw-simbar-label"></span>
      <button type="button" data-sb="pausar"></button><button type="button" data-sb="passo"></button>
      <button type="button" data-sb="parar" class="fw-simbar-stop">${FW.icone('parar')}<span>${U.esc(FW.t('simbar.parar'))}</span></button></div>`);
    const sbPausar = sb.querySelector('[data-sb="pausar"]');
    sbPausar.addEventListener('click', () => FW.cmd.rodar('pausar'));
    sb.querySelector('[data-sb="passo"]').addEventListener('click', () => FW.cmd.rodar('passo'));
    sb.querySelector('[data-sb="parar"]').addEventListener('click', () => FW.cmd.rodar('parar'));
    sb.querySelector('[data-sb="passo"]').innerHTML = FW.icone('passo');
    sb.querySelector('[data-sb="passo"]').title = FW.t('cmd.passo');
    sb.querySelector('[data-sb="parar"]').title = FW.t('cmd.parar');
    const atualizarSimbar = () => {
      const ativo = FW.sim.ativo, pausa = ativo && FW.sim.pausado;
      sb.hidden = !ativo;
      sb.classList.toggle('is-paused', pausa);
      sb.querySelector('.fw-simbar-label').textContent = FW.t(pausa ? 'simbar.pausa' : 'simbar.simulacao');
      sbPausar.innerHTML = FW.icone(pausa ? 'iniciar' : 'pausar');
      sbPausar.title = FW.t(pausa ? 'simbar.continuar' : 'cmd.pausar');
    };
    FW.on('modo', atualizarSimbar);
    atualizarSimbar();
    document.querySelector('.fw-area').appendChild(sb);
    FW.on('selecao', atualizarBarra);
    FW.on('modo', atualizarBarra);
    FW.on('comandos', atualizarBarra);
    FW.on('menuContexto', ({ x, y }) => {
      fecharMenus();
      const pop = U.el('<div class="fw-menu-pop fw-ctx" role="menu"></div>');
      preencher(pop, CONTEXTO);
      document.body.appendChild(pop);
      const r = pop.getBoundingClientRect();
      pop.style.left = Math.min(x, innerWidth - r.width - 8) + 'px';
      pop.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
    });
    FW.on('abrirPropriedades', (alvo) => FW.janela.abrir(alvo.id, { aba: alvo.aba }));

    document.addEventListener('keydown', teclado);
    document.addEventListener('keyup', (e) => { if (e.key === ' ') { E.espaco = false; E.svg.classList.remove('fw-pode-pan'); } });
    window.addEventListener('beforeunload', (e) => {
      if (!sairSemPerguntar && FW.abas.algumaAlterada()) { e.preventDefault(); e.returnValue = ''; }
    });
    // arrastar um arquivo do computador para a janela abre o desenho
    document.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', (e) => {
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      e.preventDefault();
      // imagem solta na folha entra como objeto de desenho; outros arquivos abrem como desenho
      if (/^image\//.test(f.type) && FW.modo === 'edicao') { const [x, y] = E.paraMundo(e.clientX, e.clientY); FW.desenhos.inserirArquivo(f, x, y); }
      else FW.arquivos.lerArquivo(f);
    });

    FW.abas.nova();
    // arquivo escolhido na tela inicial
    let pendente = null;
    try { pendente = sessionStorage.getItem('fluidweb.abrir'); sessionStorage.removeItem('fluidweb.abrir'); } catch (e) { /* ignora */ }
    if (pendente) {
      try { const p = JSON.parse(pendente); FW.arquivos.abrirTexto(p.texto, p.nome); } catch (e) { /* ignora */ }
    }
    atualizarBarra();
    requestAnimationFrame(() => E.zoomFolha());
  }

  function iniciar() {
    if (FW.edicao) telaEditor();
    else telaInicial();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
