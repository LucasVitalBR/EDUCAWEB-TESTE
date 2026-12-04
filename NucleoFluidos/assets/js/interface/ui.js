/* Peças de interface reaproveitadas: comandos, avisos (toast) e diálogos. */
(function () {
  'use strict';
  const FW = window.FW;
  const U = FW.util;

  FW.ui = FW.ui || {};

  /* ---------- comandos (menus, barra de ícones e teclado usam o mesmo registro) ---------- */
  const cmds = {};
  FW.cmd = {
    def(id, c) {
      cmds[id] = Object.assign({ id, rotulo: 'cmd.' + id, ativo: () => true }, c);
    },
    get: (id) => cmds[id],
    rodar(id) {
      const c = cmds[id];
      if (!c || !c.ativo()) return;
      c.fazer();
      FW.emit('comandos');
    },
  };

  /* ---------- avisos rápidos ---------- */
  FW.ui.aviso = function (texto, tipo) {
    let box = document.querySelector('.fw-toasts');
    if (!box) {
      box = U.el('<div class="fw-toasts" role="status" aria-live="polite"></div>');
      document.body.appendChild(box);
    }
    const t = U.el(`<div class="fw-toast${tipo ? ' fw-toast-' + tipo : ''}"></div>`);
    t.textContent = texto;
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('fw-in'));
    setTimeout(() => {
      t.classList.remove('fw-in');
      setTimeout(() => t.remove(), 250);
    }, tipo === 'erro' ? 5000 : 3200);
  };

  /* ---------- diálogo modal (sem alert/confirm do navegador) ----------
   * FW.ui.dialogo({titulo, corpo: Element|string(HTML), botoes: [{rotulo, valor, primario, perigo}], largo})
   * → Promise com o valor do botão (ou null ao fechar/Esc).
   */
  FW.ui.dialogo = function (op) {
    return new Promise((resolve) => {
      const fundo = U.el('<div class="fw-modal-fundo"></div>');
      const caixa = U.el(`<div class="fw-modal${op.largo ? ' fw-modal-largo' : ''}" role="dialog" aria-modal="true"></div>`);
      const cab = U.el(`<div class="fw-modal-cab"><h2></h2><button class="fw-iconbtn" data-fechar>${FW.icone('fechar')}</button></div>`);
      cab.querySelector('h2').textContent = op.titulo || '';
      cab.querySelector('[data-fechar]').title = FW.t('dlg.fechar');
      const corpo = U.el('<div class="fw-modal-corpo"></div>');
      if (typeof op.corpo === 'string') corpo.innerHTML = op.corpo;
      else if (op.corpo) corpo.appendChild(op.corpo);
      const pe = U.el('<div class="fw-modal-pe"></div>');
      const botoes = op.botoes || [{ rotulo: FW.t('dlg.ok'), valor: true, primario: true }];
      botoes.forEach((b) => {
        const el = U.el(`<button class="fw-btn${b.primario ? ' fw-btn-primario' : ''}${b.perigo ? ' fw-btn-perigo' : ''}"></button>`);
        el.textContent = b.rotulo;
        el.addEventListener('click', () => fechar(b.valor));
        pe.appendChild(el);
      });
      caixa.append(cab, corpo, pe);
      fundo.appendChild(caixa);
      document.body.appendChild(fundo);
      const anterior = document.activeElement;

      function fechar(v) {
        document.removeEventListener('keydown', tecla, true);
        fundo.remove();
        if (anterior && anterior.focus) anterior.focus();
        resolve(v === undefined ? null : v);
      }
      function tecla(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(null); }
        else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
          const p = botoes.find((b) => b.primario);
          if (p) { e.preventDefault(); e.stopPropagation(); fechar(typeof p.valor === 'function' ? p.valor() : p.valor); }
        }
      }
      cab.querySelector('[data-fechar]').addEventListener('click', () => fechar(null));
      fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(null); });
      document.addEventListener('keydown', tecla, true);
      const foco = corpo.querySelector('input, select, textarea') || pe.querySelector('.fw-btn-primario');
      if (foco) setTimeout(() => foco.focus(), 30);
    });
  };

  /** Pergunta sim/não. */
  FW.ui.confirmar = function (texto, rotuloSim, perigo) {
    return FW.ui.dialogo({
      titulo: FW.nomeApp(),
      corpo: `<p>${U.esc(texto)}</p>`,
      botoes: [
        { rotulo: FW.t('dlg.cancelar'), valor: false },
        { rotulo: rotuloSim || FW.t('dlg.ok'), valor: true, primario: true, perigo },
      ],
    });
  };

  /** Formulário simples: campos [{chave, rotulo, tipo:'text'|'select', opcoes:[[valor, rotulo]], valor}] → objeto ou null. */
  FW.ui.formulario = function (titulo, campos) {
    const form = U.el('<form class="fw-form"></form>');
    for (const c of campos) {
      const lab = U.el('<label class="fw-campo"><span></span></label>');
      lab.querySelector('span').textContent = c.rotulo;
      let inp;
      if (c.tipo === 'select') {
        inp = document.createElement('select');
        for (const [v, r] of c.opcoes) {
          const o = document.createElement('option');
          o.value = v; o.textContent = r;
          inp.appendChild(o);
        }
      } else {
        inp = document.createElement('input');
        inp.type = 'text';
      }
      inp.name = c.chave;
      inp.value = c.valor === undefined ? '' : c.valor;
      lab.appendChild(inp);
      form.appendChild(lab);
    }
    form.addEventListener('submit', (e) => e.preventDefault());
    const ler = () => {
      const r = {};
      for (const c of campos) r[c.chave] = form.elements[c.chave].value;
      return r;
    };
    return FW.ui.dialogo({
      titulo,
      corpo: form,
      botoes: [{ rotulo: FW.t('dlg.cancelar'), valor: null }, { rotulo: FW.t('dlg.ok'), valor: ler, primario: true }],
    }).then((v) => (typeof v === 'function' ? v() : v));
  };
})();
