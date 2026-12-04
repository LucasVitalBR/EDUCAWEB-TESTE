/* FluidWEB — namespace global e utilidades.
 *
 * O app usa scripts clássicos (sem módulos ES) para abrir com dois cliques no
 * index.html, sem servidor: o navegador bloqueia módulos ES em file://.
 * Cada arquivo acrescenta sua parte ao objeto global FW, na ordem do HTML.
 */
(function () {
  'use strict';

  const FW = (window.FW = window.FW || {});

  /* ---------- eventos simples (publicar/assinar) ---------- */
  const ouvintes = {};
  FW.on = function (evento, fn) {
    (ouvintes[evento] = ouvintes[evento] || []).push(fn);
    return () => { ouvintes[evento] = ouvintes[evento].filter((f) => f !== fn); };
  };
  FW.emit = function (evento, dado) {
    (ouvintes[evento] || []).slice().forEach((fn) => fn(dado));
  };

  /* ---------- utilidades ---------- */
  /** Nome de marca/identificação para comparar: sem espaços nas pontas e sem diferença de maiúsculas (F1 = f1). */
  FW.norm = (s) => String(s == null ? '' : s).trim().toUpperCase();

  FW.util = {
    /** id curto e único dentro do documento */
    novoId(prefixo) {
      return prefixo + '-' + Math.random().toString(36).slice(2, 9);
    },
    /** arredonda à grade (mm) */
    grade(v, passo) {
      return Math.round(v / passo) * passo;
    },
    clonar(obj) {
      return JSON.parse(JSON.stringify(obj));
    },
    /** escapa texto para inserir em HTML/SVG */
    esc(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
    /** cria elemento HTML a partir de uma string */
    el(html) {
      const t = document.createElement('template');
      t.innerHTML = html.trim();
      return t.content.firstElementChild;
    },
    /** número no padrão brasileiro, sem zeros inúteis */
    num(v, casas) {
      const n = Number(v);
      if (!isFinite(n)) return String(v);
      return n.toLocaleString('pt-BR', { maximumFractionDigits: casas === undefined ? 3 : casas });
    },
    /** lê preferência salva no navegador (pode falhar em modo privado) */
    pref(chave, padrao) {
      try {
        const v = localStorage.getItem('fluidweb.' + chave);
        return v === null ? padrao : JSON.parse(v);
      } catch (e) {
        return padrao;
      }
    },
    salvarPref(chave, valor) {
      try { localStorage.setItem('fluidweb.' + chave, JSON.stringify(valor)); } catch (e) { /* ignora */ }
    },
  };
})();
