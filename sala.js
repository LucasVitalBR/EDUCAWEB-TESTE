/* =====================================================
   Sala de aula (etapa 1): o professor abre uma sala com código; os grupos entram,
   aparecem no telão e marcam "Pronto".
   Conexão: Supabase Realtime (canal da sala, sem banco de dados) quando sala-config.js
   tem url + chave; sem chaves, modo local de teste (abas do mesmo navegador).
   window.SALA · a sessão fica no sessionStorage (cada aba é um computador).
   ===================================================== */
(() => {
  const CFG = window.SALA_CFG || {};
  const online = !!(CFG.url && CFG.key);
  const PRESO = 6000;                 // modo local: some da lista sem sinal por 6 s
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ícones de traço (mesmo estilo do painel da bancada)
  const ICP = {
    door: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l4-4-4-4M14 12H4"/>',
    out: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M16 16l4-4-4-4M20 12H10"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 13.8c1.8.6 3 2.4 3 4.7"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    signal: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.2" r="1"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    level: '<path d="M4 4v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4"/><path d="M4 12c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5"/>',
    thermo: '<path d="M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z"/><path d="M12 9v7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    power: '<path d="M12 3v8"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>',
    flame: '<path d="M12 3c.8 3.6 5 5.2 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.6 2.4-5 .4 1.4 1.3 2.2 2.4 2.2 0-2.6-.9-4.6.2-7.2z"/>',
    lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICP[n]}</svg>`;

  const rid = () => Math.random().toString(36).slice(2, 10);
  const fmtCode = c => /^\d{6}$/.test(c || "") ? c.slice(0, 3) + " " + c.slice(3) : (c || "");
  const normCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  const agoTxt = ts => { const s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 60 ? "agora" : s < 3600 ? "há " + Math.floor(s / 60) + " min" : "há " + Math.floor(s / 3600) + " h"; };

  const SALA = window.SALA = {
    online, role: null, code: "", nome: "", id: "", pronto: false, prontoTs: 0, entrouTs: 0,
    peers: new Map(),            // id → estado {id, role, nome, pronto, prontoTs, entrouTs}
    status: "off",               // off | conectando | on | erro
    erro: "", aviso: "", tx: null, onChange: [],
    link: { nivel: null, temp: null },        // professor: grupo que comanda cada malha
    profLink: { nivel: null, temp: null },    // grupo: o que o professor anunciou
    outs: {},                                 // professor: últimas saídas de cada grupo {Y, d, ok, at, rtt}
    lastIn: null, inAt: 0, canal: null        // grupo: últimas entradas vindas do telão
  };
  const MALHAS = { nivel: "nível", temp: "temperatura" };
  const FRESCO = 3000;                        // sem dados há mais de 3 s = ligação caiu (saídas desligadas por segurança)

  /* ---------- transporte local (BroadcastChannel): abas do mesmo navegador ---------- */
  function txLocal(code, me, h) {
    const bc = new BroadcastChannel("educaweb-sala-" + code), seen = new Map();
    let st = null, alive = true;
    const pres = () => { const list = []; const now = Date.now(); for (const [k, v] of seen) { if (now - v.t > PRESO) seen.delete(k); else list.push(v.st); } if (st) list.push(st); h.presence(list); };
    bc.onmessage = e => {
      const m = e.data || {}; if (!alive || m.from === me) return;
      if (m.t === "pres") { const novo = !seen.has(m.from); seen.set(m.from, { st: m.st, t: Date.now() }); pres(); if (novo && st) bc.postMessage({ t: "pres", from: me, st }); }
      else if (m.t === "bye") { seen.delete(m.from); pres(); }
      else if (m.t === "msg") h.msg(m.ev, m.p);
    };
    const hb = setInterval(() => { if (st) bc.postMessage({ t: "pres", from: me, st }); pres(); }, 2000);
    setTimeout(() => h.status("on"), 0);
    return {
      track(s) { st = s; bc.postMessage({ t: "pres", from: me, st }); pres(); },
      send(ev, p) { bc.postMessage({ t: "msg", from: me, ev, p }); },
      close() { alive = false; clearInterval(hb); try { bc.postMessage({ t: "bye", from: me }); } catch (e) { } bc.close(); }
    };
  }

  /* ---------- transporte Supabase Realtime (WebSocket, protocolo Phoenix) ---------- */
  function txSupabase(code, me, h) {
    const topic = "realtime:nivelweb-sala-" + code, curto = code.length > 8 ? "canal do grupo" : "sala";
    const url = CFG.url.replace(/^http/, "ws").replace(/\/$/, "") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(CFG.key) + "&vsn=1.0.0";
    let ws = null, ref = 0, joinRef = null, joined = false, st = null, hb = null, retry = 0, closed = false, tRetry = null, tRejoin = null;
    const log = (...a) => { if (!h.mudo) diag(...a); };
    const pres = {};            // chave → metas
    // o servidor pode ter mais de um estado do mesmo computador (conexão refeita): vale sempre o mais recente (t)
    const emitPres = () => { const list = []; for (const k in pres) { let m = null; for (const x of pres[k]) if (!m || (x.t || 0) >= (m.t || 0)) m = x; if (m) list.push(m); } h.presence(list); };
    const put = (event, payload, tp) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: tp || topic, event, payload, ref: String(++ref), join_ref: tp ? undefined : joinRef })); };
    const tok = () => { const t = SALA.token(); return /^eyJ/.test(t) ? t : undefined; };   // só manda token quando é JWT (login do professor)
    function join() {
      if (!ws || ws.readyState !== 1 || closed) return;
      joinRef = String(++ref);
      ws.send(JSON.stringify({ topic, event: "phx_join", ref: joinRef, join_ref: joinRef,
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: me }, postgres_changes: [] }, access_token: tok() } }));
    }
    // o canal caiu mas a conexão continua: entra de novo (antes ficava parado para sempre)
    const rejoin = motivo => { joined = false; if (closed || tRejoin) return; h.status("conectando"); log(`${curto}: ${motivo}, entrando de novo`); tRejoin = setTimeout(() => { tRejoin = null; join(); }, 1000); };
    function open() {
      h.status("conectando");
      ws = new WebSocket(url);
      ws.onopen = () => { retry = 0; join(); clearInterval(hb); hb = setInterval(() => put("heartbeat", {}, "phoenix"), 25000); };
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch (er) { return; }
        if (m.topic !== topic) return;
        if (m.event === "phx_reply" && m.ref === joinRef) {
          if (m.payload && m.payload.status === "ok") { const era = joined; joined = true; h.status("on"); if (!era) log(`${curto}: conectado ao servidor`); if (st) put("presence", { type: "presence", event: "track", payload: st }); }
          else { const r = m.payload && m.payload.response; log(`${curto}: servidor recusou a entrada (${esc(JSON.stringify(r || m.payload)).slice(0, 120)})`); h.status("erro", "O servidor recusou a entrada na sala."); rejoin("recusado"); }
        } else if (m.event === "presence_state") {
          for (const k in pres) delete pres[k];
          for (const k in m.payload) pres[k] = m.payload[k].metas || [];
          emitPres();
        } else if (m.event === "presence_diff") {
          const j = m.payload.joins || {}, l = m.payload.leaves || {};
          for (const k in l) { const refs = new Set((l[k].metas || []).map(x => x.phx_ref)); pres[k] = (pres[k] || []).filter(x => !refs.has(x.phx_ref)); if (!pres[k].length) delete pres[k]; }
          for (const k in j) pres[k] = (pres[k] || []).concat(j[k].metas || []);
          emitPres();
        } else if (m.event === "broadcast" && m.payload) h.msg(m.payload.event, m.payload.payload);
        else if (m.event === "system" && m.payload && m.payload.status && m.payload.status !== "ok") log(`${curto}: aviso do servidor: ${esc(String(m.payload.message || m.payload.status)).slice(0, 120)}`);
        else if (m.event === "phx_error" || m.event === "phx_close") rejoin(m.event === "phx_error" ? "erro no canal" : "canal fechado pelo servidor");
      };
      ws.onclose = e => {
        clearInterval(hb); joined = false;
        if (closed) return;
        log(`${curto}: conexão caiu (código ${e.code}${e.reason ? ", " + esc(e.reason).slice(0, 80) : ""}), reconectando`);
        h.status("conectando");
        retry++; tRetry = setTimeout(open, Math.min(10000, 1000 * retry));
      };
      ws.onerror = () => { if (retry > 2) h.status("erro", "Sem conexão com o servidor da sala. Confira a internet."); };
    }
    open();
    return {
      track(s) { st = s; if (joined) put("presence", { type: "presence", event: "track", payload: s }); },
      send(ev, p) { if (joined) put("broadcast", { type: "broadcast", event: ev, payload: p }); },
      close() { closed = true; clearTimeout(tRetry); clearTimeout(tRejoin); clearInterval(hb); try { if (joined) put("phx_leave", {}); ws && ws.close(); } catch (e) { } }
    };
  }

  /* ---------- registro da conexão (aparece no fim da aba Sala, para diagnóstico) ---------- */
  SALA.log = [];
  function diag(t) { const d = new Date(); SALA.log.push({ h: d.toLocaleTimeString("pt-BR"), t }); if (SALA.log.length > 40) SALA.log.shift(); if (typeof renderSoon === "function") renderSoon(); }
  SALA.diag = diag;
  /* ---------- login do professor (Supabase Auth: e-mail e senha) ----------
     As contas de professor são criadas no painel do Supabase (Authentication → Users). Sem servidor configurado = modo local, sem login. */
  const AKEY = "nivel-prof-sessao";
  SALA.auth = null;   // {email, access_token, refresh_token, exp} · modo local: {email: "modo local", local: true}
  try { SALA.auth = JSON.parse(localStorage.getItem(AKEY) || "null"); } catch (e) { }
  if (SALA.auth && !!SALA.auth.local === online) SALA.auth = null;   // login do modo local não vale com servidor (e vice-versa)
  const salvarAuth = () => { try { if (SALA.auth) localStorage.setItem(AKEY, JSON.stringify(SALA.auth)); else localStorage.removeItem(AKEY); } catch (e) { } };
  async function authPost(path, body, token) {
    const r = await fetch(CFG.url.replace(/\/$/, "") + "/auth/v1/" + path, { method: "POST", headers: Object.assign({ apikey: CFG.key, "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}), body: JSON.stringify(body || {}) });
    let j = {}; try { j = await r.json(); } catch (e) { }
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || ("erro " + r.status));
    return j;
  }
  const guardar = j => { SALA.auth = { email: j.user && j.user.email, access_token: j.access_token, refresh_token: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; salvarAuth(); };
  SALA.login = async function (email, senha) {
    if (!online) { SALA.auth = { email: "modo local", local: true }; salvarAuth(); SALA.tela = "criar"; mudou(); return ""; }
    if (!String(email).trim() || !senha) return "Digite o e-mail e a senha.";
    try {
      // projeto do Supabase exclusivo da bancada, com cadastro público desligado: toda conta criada no painel é de professor
      const j = await authPost("token?grant_type=password", { email: String(email).trim(), password: senha });
      guardar(j); SALA.tela = "criar"; mudou(); lerVisitas(); return "";
    }
    catch (e) { return /invalid/i.test(e.message) ? "E-mail ou senha incorretos." : "Não foi possível entrar: " + e.message; }
  };
  SALA.logout = function () {
    const a = SALA.auth;
    const fim = () => { SALA.auth = null; salvarAuth(); SALA.tela = "inicio"; mudou(); if (a && a.access_token && online) authPost("logout", {}, a.access_token).catch(() => { }); };
    if (SALA.role === "prof") { SALA.sair(); setTimeout(fim, 200); } else fim();
  };
  async function renovar() {   // o token dura ~1 h: renova antes de vencer
    const a = SALA.auth; if (!online || !a || !a.refresh_token || a.exp - Date.now() > 5 * 60000) return;
    try { guardar(await authPost("token?grant_type=refresh_token", { refresh_token: a.refresh_token })); }
    catch (e) { if (/invalid|expired|not found|revoked/i.test(e.message)) { SALA.auth = null; salvarAuth(); mudou(); } }
  }
  setInterval(renovar, 60000); setTimeout(renovar, 0);
  SALA.token = () => (SALA.role === "prof" && SALA.auth && SALA.auth.access_token) || CFG.key;

  /* ---------- contador de acessos (só o professor logado vê) ----------
     Online agora: presença do Realtime num canal próprio do site (cada aba aberta entra uma vez).
     Acessos: tabela acessos_dia no Supabase (ver contador-acessos.sql); cada navegador soma 1 por dia e só o professor logado lê. */
  const VIS = SALA.visitas = { online: null, hoje: null, total: null, erro: "" };
  const diaHoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Campo_Grande" }).format(new Date());
  function iniciarVisitas() {
    if (!online) return;
    const tx = txSupabase("site", "v" + rid(), { mudo: true, status() { }, msg() { }, presence(l) { VIS.online = l.length; caixaVis(); } });
    tx.track({ t: Date.now(), role: "visita" });
    const dia = diaHoje(); let ja = ""; try { ja = localStorage.getItem("nivel-visita"); } catch (e) { }
    if (ja !== dia) fetch(CFG.url.replace(/\/$/, "") + "/rest/v1/rpc/registrar_acesso", { method: "POST", headers: { apikey: CFG.key, "Content-Type": "application/json" }, body: "{}" })
      .then(r => { if (r.ok) try { localStorage.setItem("nivel-visita", dia); } catch (e) { } }).catch(() => { });
  }
  async function lerVisitas() {
    const a = SALA.auth; if (!online || !a || !a.access_token) return;
    try {
      const r = await fetch(CFG.url.replace(/\/$/, "") + "/rest/v1/acessos_dia?select=dia,n", { headers: { apikey: CFG.key, Authorization: "Bearer " + a.access_token } });
      if (!r.ok) { VIS.erro = r.status === 404 ? "Contador de acessos não configurado no servidor (rodar contador-acessos.sql no Supabase)." : "Não foi possível ler os acessos (erro " + r.status + ")."; caixaVis(); return; }
      const rows = await r.json(), dia = diaHoje();
      VIS.total = rows.reduce((t, x) => t + (x.n || 0), 0); VIS.hoje = rows.reduce((t, x) => t + (x.dia === dia ? x.n : 0), 0); VIS.erro = ""; caixaVis();
    } catch (e) { }
  }
  SALA.lerVisitas = lerVisitas;
  setTimeout(iniciarVisitas, 0); setTimeout(caixaVis, 300); setTimeout(lerVisitas, 1500); setInterval(lerVisitas, 30000);
  // caixa no canto inferior direito (só com o professor logado): fechada mostra quem está online; aberta, os acessos
  function caixaVis() {
    let c = document.getElementById("visBox");
    if (!online || !SALA.auth) { if (c) c.hidden = true; return; }
    if (!c) {
      c = document.createElement("div"); c.id = "visBox"; c.className = "vis-box"; document.body.appendChild(c);
      c.onclick = () => { VIS.aberto = !VIS.aberto; caixaVis(); if (VIS.aberto) lerVisitas(); };
    }
    c.hidden = false;
    const f = n => n == null ? "–" : n.toLocaleString("pt-BR");
    const h = `<div class="vis-lin">${icon("users")}<span><b>${f(VIS.online)}</b> online agora</span></div>`
      + (VIS.aberto ? `<div class="vis-det"><div><b>${f(VIS.hoje)}</b><span>acessos hoje</span></div><div><b>${f(VIS.total)}</b><span>acessos totais</span></div>${VIS.erro ? `<p>${esc(VIS.erro)}</p>` : ""}</div>` : "");
    c.title = VIS.aberto ? "Clique para recolher" : "Clique para ver os acessos do site";
    c.classList.toggle("on", !!VIS.aberto);
    if (c._h !== h) { c._h = h; c.innerHTML = h; }
  }
  SALA.caixaVis = caixaVis;

  /* ---------- sessão ----------
     Professor: turma = lista de grupos {nome, pc}; pc = id do computador que está naquele grupo.
     Cada computador que entra com o código vai sozinho para o próximo grupo livre (o aluno não escolhe nome). */
  const KEY = "nivel-sala";
  SALA.turma = []; SALA.tela = "inicio"; SALA.codigoProprio = false;
  function salvar() {
    try {
      if (SALA.role) sessionStorage.setItem(KEY, JSON.stringify({ role: SALA.role, code: SALA.code, id: SALA.id, pronto: SALA.pronto, prontoTs: SALA.prontoTs, entrouTs: SALA.entrouTs, turma: SALA.turma, codigoProprio: SALA.codigoProprio }));
      else sessionStorage.removeItem(KEY);
    } catch (e) { }
  }
  const meuEstado = () => SALA.role === "prof"
    ? { t: Date.now(), id: SALA.id, role: "prof", entrouTs: SALA.entrouTs, link: { nivel: SALA.link.nivel, temp: SALA.link.temp }, turma: SALA.turma.map(t => ({ nome: t.nome, pc: t.pc || null })) }
    : { t: Date.now(), id: SALA.id, role: "grupo", pronto: SALA.pronto, prontoTs: SALA.prontoTs, entrouTs: SALA.entrouTs, clp: clpInfo() };
  const nomePc = id => { const t = SALA.turma.find(x => x.pc === id); return t ? t.nome : "computador sem grupo"; };
  SALA.nomePc = nomePc;
  // redesenho da aba limitado a ~3 por segundo (as leituras ao vivo chegam várias vezes por segundo)
  let tRender = 0, rPend = 0;
  function renderSoon() { const d = Date.now() - tRender; if (d >= 300) { tRender = Date.now(); render(); } else if (!rPend) rPend = setTimeout(() => { rPend = 0; tRender = Date.now(); render(); }, 300 - d); }
  function mudou() { salvar(); renderSoon(); chip(); caixaVis(); SALA.onChange.forEach(f => { try { f(SALA); } catch (e) { } }); }
  // O servidor aceita só ~10 atualizações de presença a cada 30 s por computador; passou disso, ele fecha o canal
  // (o computador some da sala). Por isso a presença diz só "estou na sala" (enviada uma vez, ao entrar) e todo o
  // estado que muda (CLP ao vivo, pronto, turma, ligações) vai por mensagem "est", repetida a cada 2 s e a cada mudança.
  const presenca = () => ({ t: Date.now(), id: SALA.id, role: SALA.role, entrouTs: SALA.entrouTs });
  let tEst = 0;
  const publicar = () => { if (SALA.tx) { tEst = Date.now(); SALA.tx.send("est", meuEstado()); } };

  // professor: coloca nos grupos livres os computadores que ainda não têm grupo (na ordem em que entraram)
  function distribuir() {
    let mudouT = false;
    const sem = [...SALA.peers.values()].filter(p => p.role === "grupo" && !SALA.turma.some(t => t.pc === p.id)).sort((a, b) => (a.entrouTs || 0) - (b.entrouTs || 0));
    // primeiro os grupos vazios; depois os grupos cujo computador saiu da sala (quem recarrega a página volta com o mesmo id e recupera o grupo antes)
    for (const p of sem) { const t = SALA.turma.find(x => !x.pc) || SALA.turma.find(x => !SALA.peers.has(x.pc) && !Object.values(SALA.link).includes(x.pc)); if (!t) break; t.pc = p.id; mudouT = true; toast(`${icon("users")}Um computador entrou no <b>${esc(t.nome)}</b>`); }
    return mudouT;
  }

  function conectar() {
    if (SALA.tx) SALA.tx.close();
    SALA.peers.clear(); SALA.status = "conectando"; SALA.erro = "";
    const prev = new Map(), estados = new Map();   // estados: id → último "est" recebido de cada computador
    let presList = [];
    // quem está na sala vem da presença; o que cada um está fazendo vem da última mensagem "est" dele
    function atualizar() {
        prev.clear(); for (const [k, v] of SALA.peers) prev.set(k, v);
        SALA.peers.clear();
        for (const p of presList) if (p && p.id) SALA.peers.set(p.id, Object.assign({}, p, p.id === SALA.id ? meuEstado() : estados.get(p.id) || {}));
        if (SALA.role === "prof") {
          // outra sala aberta com o mesmo código (o professor mais antigo fica)
          for (const p of SALA.peers.values()) if (p.role === "prof" && p.id !== SALA.id && (p.entrouTs < SALA.entrouTs || (p.entrouTs === SALA.entrouTs && p.id < SALA.id))) {
            if (SALA.codigoProprio) { const c = SALA.code; sair(); SALA.tela = "criar"; SALA.aviso = `Já existe uma sala aberta com o código ${fmtCode(c)}. Escolha outro código.`; render(); }
            else novoCodigo();
            return;
          }
          for (const p of SALA.peers.values()) { const a = prev.get(p.id); if (p.role === "grupo" && p.pronto && a && !a.pronto) toast(`${icon("check")}<b>${esc(nomePc(p.id))}</b> está pronto`); }
          // computador que comandava uma malha saiu da sala: a malha volta para a bancada local
          // (o computador some da lista por um instante quando atualiza o estado no servidor: só conta como saída depois de 8 s sumido, no ciclo da sala)
          for (const m in SALA.link) { const g = SALA.link[m]; if (!g) continue; if (SALA.peers.has(g)) delete sumiu[g]; else if (!sumiu[g]) sumiu[g] = Date.now(); }
          if (distribuir()) publicar();
        } else if (SALA.role === "grupo") {
          const pf = [...SALA.peers.values()].find(p => p.role === "prof"), antes = minhasMalhas().join(), nomeAntes = SALA.nome;
          // o professor some da lista por um instante quando atualiza o estado: mantém o último estado dele (some de vez só depois de 8 s, no ciclo da sala)
          // (só depois que chegou o primeiro "est" do professor: antes disso não se sabe a turma nem as ligações)
          if (pf) { SALA.profVisto = Date.now(); if (pf.turma) { SALA.profLink = pf.link || { nivel: null, temp: null }; const t = pf.turma.find(x => x.pc === SALA.id); SALA.nome = t ? t.nome : ""; } }
          if (SALA.nome && SALA.nome !== nomeAntes) toast(`${icon("users")}Este computador está no <b>${esc(SALA.nome)}</b>`);
          const agora = minhasMalhas();
          if (agora.join() !== antes) { syncCanalGrupo(); if (agora.length) toast(`${icon("screen")}O programa do grupo agora comanda a malha de <b>${agora.map(m => MALHAS[m]).join(" e ")}</b> no telão`); else if (antes) toast(`${icon("out")}O professor desligou o grupo da bancada do telão`); }
        }
        mudou();
    }
    SALA.tx = (online ? txSupabase : txLocal)(SALA.code, SALA.id, {
      // entrou (ou voltou) no canal: manda o estado na hora, sem esperar os 2 s
      status(s, msg) { const era = SALA.status; SALA.status = s; SALA.erro = msg || ""; if (s === "on" && era !== "on") publicar(); mudou(); },
      presence(list) { presList = list; atualizar(); },
      msg(ev, p) {
        if (!p) return;
        if (ev === "est") {
          if (!p.id || p.id === SALA.id) return;
          const a = estados.get(p.id); if (a && (p.t || 0) < (a.t || 0)) return;
          const novo = !a || JSON.stringify(Object.assign({}, a, { t: 0 })) !== JSON.stringify(Object.assign({}, p, { t: 0 }));
          estados.set(p.id, p);
          if (novo && presList.some(x => x && x.id === p.id)) atualizar();
          return;
        }
        if (SALA.role !== "grupo") return;
        if (ev === "fim") { const c = SALA.code; sair(); SALA.aviso = `O professor encerrou a sala ${fmtCode(c)}.`; render(); }
        else if (ev === "despronto" && p.id === SALA.id) { SALA.pronto = false; SALA.prontoTs = 0; publicar(); toast(`${icon("undo")}O professor desmarcou o <b>Pronto</b> do grupo`); mudou(); }
        else if (ev === "remover" && p.id === SALA.id) { const c = SALA.code; sair(); SALA.aviso = `O professor tirou este computador da sala ${fmtCode(c)}.`; render(); }
      }
    });
    SALA.tx.track(presenca());   // uma vez só (o transporte repete sozinho se precisar entrar de novo no canal)
    mudou();
  }
  const codAleatorio = () => String(Math.floor(100000 + Math.random() * 900000));
  function novoCodigo() { SALA.code = codAleatorio(); SALA.codigoProprio = false; SALA.entrouTs = Date.now(); conectar(); }

  // professor: abre a sala com o código escolhido (vazio = aleatório) e os nomes dos grupos
  SALA.criar = function (codigo, nomes) {
    if (!SALA.auth) return "Entre com o login de professor.";
    const c = normCode(codigo);
    if (codigo && String(codigo).trim() && (c.length < 4)) return "O código precisa ter de 4 a 8 letras ou números.";
    const ns = (nomes || []).map(n => String(n || "").trim().replace(/\s+/g, " ").slice(0, 24)).filter(Boolean);
    if (!ns.length) return "Crie pelo menos um grupo.";
    const dup = ns.find((n, i) => ns.findIndex(o => o.toLowerCase() === n.toLowerCase()) !== i); if (dup) return `O nome "${dup}" está repetido.`;
    try { localStorage.setItem("nivel-sala-grupos", JSON.stringify(ns)); } catch (e) { }
    SALA.role = "prof"; SALA.id = rid(); SALA.nome = "Professor"; SALA.pronto = false; SALA.aviso = "";
    SALA.turma = ns.map(n => ({ nome: n, pc: null }));
    if (c) { SALA.code = c; SALA.codigoProprio = true; SALA.entrouTs = Date.now(); conectar(); } else novoCodigo();
    return "";
  };
  SALA.abrir = () => SALA.criar("", ["Grupo 1", "Grupo 2", "Grupo 3", "Grupo 4"]);   // atalho (testes)
  // aluno: só o código; o computador vai para o próximo grupo livre
  SALA.entrar = function (code) {
    code = normCode(code);
    if (code.length < 4) return "Digite o código que o professor mostrou no telão.";
    SALA.role = "grupo"; SALA.code = code; SALA.nome = ""; SALA.id = rid(); SALA.pronto = false; SALA.prontoTs = 0; SALA.entrouTs = Date.now(); SALA.aviso = "";
    conectar(); return "";
  };
  SALA.setPronto = function (on) {
    if (SALA.role !== "grupo") return;
    SALA.pronto = !!on; SALA.prontoTs = on ? Date.now() : 0;
    publicar(); mudou();
  };
  // professor: organiza a turma
  SALA.atribuir = function (pc, idx) {   // idx = posição do grupo (-1 = sem grupo)
    if (SALA.role !== "prof") return;
    for (const t of SALA.turma) if (t.pc === pc) t.pc = null;
    const t = SALA.turma[idx]; if (t) t.pc = pc;
    distribuir(); publicar(); mudou();
  };
  SALA.addGrupo = function () {
    if (SALA.role !== "prof") return; let n = SALA.turma.length + 1;
    while (SALA.turma.some(t => t.nome.toLowerCase() === ("grupo " + n))) n++;
    SALA.turma.push({ nome: "Grupo " + n, pc: null }); distribuir(); publicar(); mudou();
  };
  SALA.renomear = function (idx, nome) {
    nome = String(nome || "").trim().replace(/\s+/g, " ").slice(0, 24); const t = SALA.turma[idx];
    if (SALA.role !== "prof" || !t || !nome || SALA.turma.some((x, i) => i !== idx && x.nome.toLowerCase() === nome.toLowerCase())) { renderSoon(); return; }
    t.nome = nome; publicar(); mudou();
  };
  SALA.removerGrupo = function (idx) {
    const t = SALA.turma[idx]; if (SALA.role !== "prof" || !t) return;
    if (t.pc) for (const m in SALA.link) if (SALA.link[m] === t.pc) SALA.setLink(m, null);
    SALA.turma.splice(idx, 1); distribuir(); publicar(); mudou();
  };
  SALA.despronto = id => { if (SALA.role === "prof" && SALA.tx) SALA.tx.send("despronto", { id }); };
  SALA.remover = id => {
    if (SALA.role !== "prof" || !SALA.tx) return;
    SALA.tx.send("remover", { id });
    for (const m in SALA.link) if (SALA.link[m] === id) SALA.setLink(m, null);
    for (const t of SALA.turma) if (t.pc === id) t.pc = null;
    publicar(); mudou();
  };
  function sair() { SALA.link = { nivel: null, temp: null }; SALA.profLink = { nivel: null, temp: null }; fecharCanais(); liberarBancada(); if (SALA.tx) SALA.tx.close(); SALA.tx = null; SALA.role = null; SALA.code = ""; SALA.nome = ""; SALA.pronto = false; SALA.turma = []; SALA.peers.clear(); SALA.status = "off"; mudou(); }
  SALA.sair = function () { if (SALA.role === "prof" && SALA.tx) { try { SALA.tx.send("fim", {}); } catch (e) { } } const prof = SALA.role === "prof"; setTimeout(() => { sair(); SALA.tela = prof && SALA.auth ? "criar" : "inicio"; render(); }, prof ? 150 : 0); };
  // professor: grupos da turma com o computador de cada um (p = estado ao vivo, ou null)
  SALA.grupos = () => SALA.turma.map((t, i) => ({ i, nome: t.nome, pc: t.pc, p: t.pc ? SALA.peers.get(t.pc) || null : null }));
  SALA.semGrupo = () => [...SALA.peers.values()].filter(p => p.role === "grupo" && !SALA.turma.some(t => t.pc === p.id)).sort((a, b) => (a.entrouTs || 0) - (b.entrouTs || 0));
  SALA.profOnline = () => [...SALA.peers.values()].some(p => p.role === "prof");

  /* ---------- etapas 2 a 4: CLP do grupo ao vivo e ligação grupo ↔ bancada do telão ----------
     Cada grupo ligado tem um canal só dele com o professor (menos mensagens para os outros).
     Professor → grupo ("in", 5 por segundo): entradas da malha (boias, nível, temperatura, setpoints, botões) e o estado do processo.
     Grupo → professor ("out", 5 por segundo): saídas que o CLP do grupo calculou (Y0–Y4 e D1116). */
  const canais = new Map();                   // professor: id do grupo → canal
  const sumiu = {};                           // professor: id do grupo ligado → quando sumiu da lista
  const novoTx = (sufixo, h) => (online ? txSupabase : txLocal)(SALA.code + "-" + sufixo, SALA.id, Object.assign({ status() { }, presence() { } }, h));
  function clpInfo() {
    const I = window.ISP, P = window.PLC, A = window.App3D, est = A && A.estado ? A.estado() : {}, pl = A && A.plant ? A.plant() : {};
    // resumo da bancada deste computador (aparece na tabela do professor): nível/temperatura atuais e setpoints, rotação da bomba, resistência aquecendo
    // (valores inteiros: só muda quando passa de 1 %, 1 °C... e o estado é enviado no máximo 1 vez por segundo)
    return { on: !!(I && I.active), ok: !!(I && I.active && I.ok), msg: I && I.msg ? String(I.msg).replace(/<[^>]+>/g, "").slice(0, 90) : "", y: P ? [0, 1, 2, 3, 4].map(i => P.io.Y[i] ? 1 : 0).join("") : "00000", ref: P ? Math.round((P.io.D[1116] || 0) / 40) : 0, ln: !!est.ln, tq: !!est.tq,
      n: Math.round(est.L || 0), t: Math.round(est.T || 0), spn: pl.spN | 0, sp: pl.sp | 0, rot: est.rot | 0, heat: !!est.heat };
  }
  // professor: resumo da bancada para a tabela; a malha que o grupo comanda no telão mostra os valores da bancada do telão
  function resumo(g) {
    const c = g.clp || {}, r = { y: (c.y || "").split("").map(Number), rot: c.rot | 0, heat: !!c.heat, n: c.n, spn: c.spn, t: c.t, sp: c.sp, ln: !!c.ln, tq: !!c.tq, tela: {} };
    const A = window.App3D, est = A && A.estado ? A.estado() : null, pl = A && A.plant ? A.plant() : null, o = SALA.outs[g.id], vivo = fresco(g.id);
    if (est && SALA.link.nivel === g.id) { Object.assign(r, { rot: est.rot | 0, n: Math.round(est.L || 0), spn: pl.spN | 0, ln: true }); r.y[0] = vivo && o.Y[0] ? 1 : 0; r.tela.n = 1; }
    if (est && SALA.link.temp === g.id) { Object.assign(r, { heat: !!est.heat, t: Math.round(est.T || 0), sp: pl.sp | 0, tq: true }); r.y[4] = vivo && o.Y[4] ? 1 : 0; r.tela.t = 1; }
    return r;
  }
  function minhasMalhas() { return SALA.role === "grupo" ? Object.keys(MALHAS).filter(m => SALA.profLink && SALA.profLink[m] === SALA.id) : []; }
  SALA.minhasMalhas = minhasMalhas;
  function fecharCanais() { for (const c of canais.values()) c.close(); canais.clear(); if (SALA.canal) { SALA.canal.close(); SALA.canal = null; } }

  // grupo: abre o canal com o professor enquanto comanda alguma malha
  function syncCanalGrupo() {
    const quer = minhasMalhas().length > 0;
    if (quer && !SALA.canal) SALA.canal = novoTx(SALA.id, { msg(ev, p) { if (ev === "in" && p) { SALA.lastIn = p; SALA.inAt = Date.now(); } } });
    else if (!quer && SALA.canal) { SALA.canal.close(); SALA.canal = null; SALA.lastIn = null; SALA.inAt = 0; soltarEntradas(); }
    if (!!SALA._hudLig !== quer) { SALA._hudLig = quer; if (window.App3D && App3D.refreshHud) App3D.refreshHud(); }
  }
  function soltarEntradas() {
    sairDoTeste();
    if (!SALA._ovr) return; SALA._ovr = false;
    if (window.ISP) { ISP.uiOvr = null; ISP.btnOvr = null; }
    if (window.App3D && App3D.espelho) App3D.espelho(null);
  }
  // grupo: modo teste = ligado ao telão e o professor está na bancada de lá; aqui a bancada só mostra
  SALA.modoTeste = () => SALA.role === "grupo" && minhasMalhas().length > 0 && !!SALA.lastIn && !!SALA.lastIn.teste && Date.now() - SALA.inAt < FRESCO;
  // painel deste computador antes do teste (volta a ele quando o teste acaba)
  let antesTeste = null;
  function sairDoTeste() {
    if (!antesTeste) return; const a = antesTeste; antesTeste = null;
    if (window.App3D && App3D.painel) App3D.painel(Object.assign({ liga: false, desl: false }, a));
  }
  // grupo: chamado pela simulação a cada passo, antes da troca com o software do CLP
  SALA.entradas = function (io) {
    const mm = minhasMalhas(), d = SALA.lastIn;
    if (!mm.length || !d || Date.now() - SALA.inAt > FRESCO) { soltarEntradas(); return; }
    SALA._ovr = true; const esp = {};
    if (mm.includes("nivel") && d.nivel) { const n = d.nivel; io.X[0] = !!n.x0; io.X[1] = !!n.x1; io.X[7] = !!n.x7; io.D[1110] = n.d1110 | 0; io.D[201] = n.d201 | 0; esp.L = +n.L; }
    if (mm.includes("temp") && d.temp) { const t = d.temp; io.X[5] = !!t.x5; io.D[1111] = t.d1111 | 0; io.D[200] = t.d200 | 0; esp.T = +t.T; }
    if (d.teste) {
      // modo teste: tudo vem do telão (emergência, seletora, botões, dreno e setpoints) e o painel daqui fica igual ao de lá
      const A = window.App3D, nb = (mm.includes("nivel") && d.nivel) || {}, tp = mm.includes("temp") && d.temp;
      if (A && A.painel) {
        // (o dreno não volta ao que era: fica igual ao do telão, senão a volta contaria como mudança do grupo e mexeria no dreno de lá)
        if (!antesTeste) { const p = A.plant(); antesTeste = { emerg: !!A.ui.emerg, selRes: !!A.ui.selRes, spN: p.spN, sp: p.sp, ltZero: A.ltZero ? A.ltZero() : 0, ttZero: A.ttZero ? A.ttZero() : 0 }; }
        const v = { emerg: !!d.emerg, liga: !!nb.b2, desl: !!nb.b3 };
        if (tp) { v.selRes = !!tp.sel; if (tp.sp) v.sp = tp.sp; if (tp.tz != null) v.ttZero = tp.tz; }
        if (mm.includes("nivel")) { if (d.dr) { v.drain = !!d.dr.on; v.drainPct = d.dr.pct; } if (nb.spN != null) v.spN = nb.spN; if (nb.lz != null) v.ltZero = nb.lz; }
        A.painel(v);
      }
      if (window.ISP) {
        ISP.uiOvr = { emerg: !!d.emerg, selRes: tp ? !!tp.sel : !!(A && A.ui && A.ui.selRes) };
        ISP.btnOvr = { X2: !!nb.b2, X3: !!nb.b3, X4: !!nb.b4 };
      }
      if (A && A.espelho) A.espelho(esp);
      return;
    }
    sairDoTeste();
    // botões e chaves do painel: vale o que estiver acionado no telão OU neste computador (o aluno pode apertar LIGA/AUTO aqui)
    const ui = (window.App3D && App3D.ui) || {}, nb = (mm.includes("nivel") && d.nivel) || {};
    if (window.ISP) {
      ISP.uiOvr = { emerg: !!d.emerg || !!ui.emerg, selRes: (mm.includes("temp") && d.temp ? !!d.temp.sel : false) || !!ui.selRes };
      ISP.btnOvr = { X2: !!nb.b2 || !!io.btn.X2, X3: !!nb.b3 || !!io.btn.X3, X4: !!nb.b4 || !!io.btn.X4 };
    }
    if (window.App3D && App3D.espelho) App3D.espelho(esp);
  };

  // professor: escolhe o grupo que comanda cada malha (null = a malha volta para a bancada local)
  SALA.setLink = function (m, gid) {
    if (SALA.role !== "prof" || !(m in MALHAS)) return "";
    const est = window.App3D && App3D.estado ? App3D.estado() : null;
    if (gid && est && !(m === "nivel" ? est.ln : est.tq)) return "Monte a bancada antes (ela monta sozinha ao abrir a aba Bancada 3D).";
    if ((SALA.link[m] || null) !== (gid || null)) diag(gid ? `malha de ${MALHAS[m]}: ${esc(nomePc(gid))} passa a comandar` : `malha de ${MALHAS[m]}: volta para a bancada local`);
    SALA.link[m] = gid || null;
    const usados = new Set(Object.values(SALA.link).filter(Boolean));
    for (const [g, c] of canais) if (!usados.has(g)) { c.close(); canais.delete(g); delete SALA.outs[g]; }
    for (const g of usados) if (!canais.has(g)) {
      SALA.outs[g] = null;
      canais.set(g, novoTx(g, { msg(ev, p) { if (ev === "out" && p) { const rtt = p.ts ? Date.now() - p.ts : null; SALA.outs[g] = { Y: p.Y || [], d: p.d | 0, ok: !!p.ok, ref: !!p.ref, drv: typeof p.drv === "string" ? p.drv : null, dr: p.dr && typeof p.dr === "object" ? { on: !!p.dr.on, pct: +p.dr.pct || 0, t: +p.dr.t || 0 } : null, at: Date.now(), rtt: rtt != null && rtt >= 0 && rtt < 10000 ? rtt : null }; } } }));
    }
    if (!usados.size) liberarBancada();
    publicar();
    if (window.App3D && App3D.refreshHud) App3D.refreshHud();
    mudou(); return "";
  };

  // professor: a bancada do telão passa a ser comandada pelos CLPs dos grupos
  let tomada = null, drenoCopiado = null;
  function tomarBancada() {
    if (tomada) return; const P = window.PLC; if (!P) return;
    if (window.ISP && ISP.active) ISP.disconnect();
    if (window.MD && MD.demo) { const bd = document.getElementById("b3demo"); if (bd) bd.click(); else MD.toggleDemo(); }
    tomada = { aoUsed: P.aoUsed, drv: window.DRV ? DRV.sel : null };
    P.aoUsed = () => true; P.run = true; P.firstScan = false; P.io.Y.fill(false); P.io.D[1116] = 0;
    if (window.App3D && App3D.refreshHud) App3D.refreshHud();
  }
  function liberarBancada() {
    if (!tomada) return; const P = window.PLC;
    if (P) { P.aoUsed = tomada.aoUsed; P.run = false; P.io.Y.fill(false); P.io.D[1116] = 0; }
    if (window.DRV && tomada.drv && DRV.sel !== tomada.drv && DRV.list && (DRV.list[tomada.drv] || tomada.drv === "direta")) { DRV.setSel(tomada.drv, true); diag("partida da bomba do telão voltou ao que era"); }
    tomada = null;
    if (window.App3D && App3D.refreshHud) App3D.refreshHud();
  }
  // professor: a referência de velocidade (D1116) vem do CLP do grupo que comanda o nível e ele tem o D1116 no mapa (0 = velocidade mínima, sem o atalho de 100 %)
  SALA.refRemota = () => { if (SALA.role !== "prof" || !SALA.link.nivel) return false; const o = SALA.outs[SALA.link.nivel]; return !!(o && o.ref); };
  const fresco = g => { const o = g && SALA.outs[g]; return !!(o && o.ok && Date.now() - o.at < FRESCO); };
  SALA.fresco = fresco;
  // professor: chamado pela simulação a cada passo; true = as saídas já vieram dos grupos (não roda o CLP local)
  SALA.remoto = function (dt, io) {
    if (SALA.role !== "prof" || (!SALA.link.nivel && !SALA.link.temp)) { if (tomada) liberarBancada(); return false; }
    tomarBancada();
    const gn = SALA.link.nivel, gt = SALA.link.temp, on = fresco(gn), ot = fresco(gt), N = on ? SALA.outs[gn] : null, Tt = ot ? SALA.outs[gt] : null;
    io.Y[0] = !!(N && N.Y[0]); io.Y[1] = !!(N && N.Y[1]); io.Y[2] = !!(N && N.Y[2]); io.Y[3] = !!(N && N.Y[3]);
    io.D[1116] = N ? N.d : 0;
    // (no modo teste o dreno é só do professor: o do grupo não é copiado)
    if (N && N.dr && gn && !vendoBancada() && drenoCopiado !== gn + ":" + N.dr.t && window.App3D && App3D.setDrain) { drenoCopiado = gn + ":" + N.dr.t; App3D.setDrain(N.dr.on, N.dr.pct); diag(`dreno do telão igual ao do ${esc(nomePc(gn))}: ${N.dr.on ? "aberto " + N.dr.pct + " %" : "fechado"}`); }
    if (!gn) drenoCopiado = null;
    // a bomba do telão usa a mesma partida do computador do grupo (inversor ou direta): com partida direta o PID vira liga/desliga
    if (N && N.drv && window.DRV && DRV.sel !== N.drv && (N.drv === "direta" || (DRV.list && DRV.list[N.drv]))) { DRV.setSel(N.drv, true); diag(`partida da bomba do telão igual à do ${esc(nomePc(gn))}: ${esc(DRV.names ? DRV.names[N.drv] || N.drv : N.drv)}`); }
    io.Y[4] = !!(Tt && Tt.Y[4]);
    return true;
  };
  // professor está olhando a bancada do telão: é o "modo teste" (o computador do grupo ligado fica só mostrando)
  const vendoBancada = () => !!(document.body && document.body.dataset && document.body.dataset.view === "bancada3d");
  function entradasPara(g) {
    const P = window.PLC, est = window.App3D && App3D.estado ? App3D.estado() : {}, ui = (window.App3D && App3D.ui) || {}, io = P.io, pl = window.App3D && App3D.plant ? App3D.plant() : {};
    const m = { ts: Date.now(), emerg: !!ui.emerg, teste: vendoBancada(), dr: { on: !!est.drain, pct: est.drainPct | 0 } };
    if (SALA.link.nivel === g) m.nivel = { x0: !!io.X[0], x1: !!io.X[1], x7: !!io.X[7], d1110: io.D[1110] | 0, d201: io.D[201] | 0, b2: !!io.btn.X2, b3: !!io.btn.X3, b4: !!io.btn.X4, L: Math.round((est.L || 0) * 100) / 100, spN: pl.spN | 0, lz: window.App3D && App3D.ltZero ? App3D.ltZero() : 0 };
    if (SALA.link.temp === g) m.temp = { x5: !!io.X[5], d1111: io.D[1111] | 0, d200: io.D[200] | 0, sel: !!ui.selRes, T: Math.round((est.T || 0) * 100) / 100, sp: pl.sp | 0, tz: window.App3D && App3D.ttZero ? App3D.ttZero() : 0 };
    return m;
  }

  // relógio da sala num Worker: o navegador não congela este relógio quando a janela fica escondida atrás do software do CLP
  // (o setInterval da página cai para 1 vez por segundo ou menos, e a animação da bancada para de vez)
  function relogio(fn, ms) {
    try { const w = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: "text/javascript" }))); w.onmessage = fn; return; } catch (e) { }
    setInterval(fn, ms);
  }
  // a animação da bancada parou (janela escondida/minimizada): o grupo continua trocando dados com o software do CLP por aqui
  let ultRaf = performance.now(), ultTick = performance.now(), avisouFundo = false;
  (function raf() { ultRaf = performance.now(); requestAnimationFrame(raf); })();
  relogio(() => {
    const now = performance.now(), dt = Math.min(0.5, (now - ultTick) / 1000); ultTick = now;
    const parado = now - ultRaf > 400;
    if (parado && SALA.role === "grupo" && window.App3D && App3D._tick) { App3D._tick(dt); if (!avisouFundo) { avisouFundo = true; diag("janela em segundo plano: a troca com o CLP continua"); } }
    else if (!parado && avisouFundo) { avisouFundo = false; diag("janela visível de novo"); }
  }, 100);

  // ciclo da sala (5 por segundo): envia entradas/saídas, vigia as ligações e atualiza o estado do CLP do grupo
  let tPres = 0, ultClp = "", eraFresco = {}, ultIsp = "";
  relogio(() => {
    if (!SALA.role || !SALA.tx) return;
    { const I = window.ISP, e = I ? (I.active ? (I.ok ? "comunicando" : "sem comunicação") : "desconectado") + (I.msg ? " · " + String(I.msg).replace(/<[^>]+>/g, "").slice(0, 80) : "") : ""; if (SALA.role === "grupo" && e !== ultIsp) { ultIsp = e; diag("CLP deste computador: " + esc(e)); } }
    const now = Date.now();
    if (now - tEst > 2000) publicar();   // repete o estado: quem entrou depois (ou recarregou a página) recebe em até 2 s
    if (SALA.role === "grupo") {
      const ci = JSON.stringify(clpInfo());
      if (ci !== ultClp && now - tPres > 1000) { ultClp = ci; tPres = now; publicar(); }
      if (SALA.profVisto && now - SALA.profVisto > 8000 && !SALA.profOnline() && (SALA.profLink.nivel || SALA.profLink.temp)) { SALA.profLink = { nivel: null, temp: null }; diag("professor sumiu da sala há 8 s: ligação com o telão desfeita"); }
      syncCanalGrupo();
      // entrou/saiu do modo teste: redesenha o painel (cadeados) e avisa
      { const mt = SALA.modoTeste(); if (mt !== !!SALA._mt) { SALA._mt = mt; diag(mt ? "modo teste: o professor está testando na bancada do telão (bancada daqui só mostra)" : "fim do modo teste: os comandos voltaram para este computador"); toast(mt ? `${icon("lock")}<b>Modo teste</b>: o professor está testando o programa do grupo no telão` : `${icon("check")}Fim do modo teste: a bancada voltou para o grupo`); if (window.App3D && App3D.refreshHud) App3D.refreshHud(); renderSoon(); } }
      // dreno do grupo: manda junto a hora da última mudança; o telão aplica quando o grupo mexe (vale a última mudança, de qualquer lado)
      if (window.App3D && App3D.estado) { const e = App3D.estado(), k = e.drain + ":" + e.drainPct; if (k !== SALA._drKey) { SALA._drKey = k; SALA._drT = Date.now(); } SALA.drenoLocal = { on: e.drain, pct: e.drainPct, t: SALA._drT }; }
      if (SALA.canal) { const P = window.PLC, I = window.ISP; SALA.canal.send("out", { ts: SALA.lastIn ? SALA.lastIn.ts : 0, Y: [0, 1, 2, 3, 4].map(i => !!(P && P.io.Y[i])), d: P ? P.io.D[1116] | 0 : 0, ok: !!(I && I.active && I.ok), ref: !!(I && I.cfg && (I.cfg.dRef != null || I.refVista)), drv: window.DRV ? DRV.sel : "direta", dr: SALA.drenoLocal || null }); }
      if (SALA.canal) renderSoon();
    } else if (SALA.role === "prof" && window.PLC) {
      for (const [g, c] of canais) c.send("in", entradasPara(g));
      for (const m in SALA.link) { const g = SALA.link[m]; if (g && sumiu[g] && !SALA.peers.has(g) && now - sumiu[g] > 8000) { delete sumiu[g]; diag(`${esc(nomePc(g))} saiu da sala: malha de ${MALHAS[m]} parada`); toast(`${icon("x")}<b>${esc(nomePc(g))}</b> saiu: a malha de ${MALHAS[m]} parou`, "bad"); SALA.setLink(m, null); } }
      for (const m in SALA.link) {
        const g = SALA.link[m]; if (!g) { delete eraFresco[m]; continue; }
        const f = fresco(g), o = SALA.outs[g];
        if (eraFresco[m] === true && !f) { diag(`malha de ${MALHAS[m]}: sem dados do ${esc(nomePc(g))} há mais de ${FRESCO / 1000} s (${o ? (o.ok ? "mensagens pararam" : "CLP do grupo sem comunicação") : "nada recebido"})`); toast(`${icon("signal")}Sem sinal do <b>${esc(nomePc(g))}</b>: ${m === "nivel" ? "bomba" : "resistência"} desligada por segurança`, "bad"); }
        if (eraFresco[m] === false && f) { diag(`malha de ${MALHAS[m]}: recebendo do ${esc(nomePc(g))}`); toast(`${icon("check")}<b>${esc(nomePc(g))}</b> comandando a malha de ${MALHAS[m]}`); }
        eraFresco[m] = f; if (o === null && eraFresco[m] === undefined) eraFresco[m] = false;
      }
      if (SALA.link.nivel || SALA.link.temp) renderSoon();
    }
  }, 200);

  /* ---------- interface: aba Sala ---------- */
  // professor: comunicação do CLP do grupo + resumo da bancada (bomba, resistência, nível e temperatura com os setpoints)
  function clpCel(g) {
    const c = g.clp || {};
    const st = !c.on ? `<span class="sala-tag">CLP desconectado</span><span class="sala-sub">${esc(c.msg && c.msg !== "Desconectado." ? c.msg : "ainda não conectou ao software do CLP")}</span>`
      : !c.ok ? `<span class="sala-tag bad">Sem comunicação</span><span class="sala-sub">${esc(c.msg || "confira o simulador no software do CLP")}</span>`
      : `<span class="sala-tag ok">${icon("signal")}Comunicando</span>`;
    const r = resumo(g);
    if (!r.ln && !r.tq) return `<div class="sala-clp"><div class="sala-clp-st">${st}</div><div class="sala-sub">bancada ainda não montada neste computador</div></div>`;
    const tl = k => r.tela[k] ? `<u title="Valor da bancada do telão (o grupo comanda esta malha)">telão</u>` : "";
    const liga = (on, txt) => `<b class="${on ? "on" : ""}"><i></i>${on ? "Ligada" : "Desligada"}</b>${txt ? `<em>${txt}</em>` : ""}`;
    const tiles = [];
    if (r.ln) {
      tiles.push(`<div class="sv ${r.y[0] ? "on" : ""}"><span>${icon("power")}Bomba ${tl("n")}</span>${liga(!!r.y[0], r.rot + " %")}</div>`);
      tiles.push(`<div class="sv"><span>${icon("level")}Nível ${tl("n")}</span><b>${r.n != null ? r.n + " %" : "–"}</b><em>SP ${r.spn != null ? r.spn + " %" : "–"}</em></div>`);
    }
    if (r.tq) {
      tiles.push(`<div class="sv ${r.heat ? "on quente" : ""}"><span>${icon("flame")}Resistência ${tl("t")}</span>${liga(r.heat, r.y[4] && !r.heat ? "comando ligado" : "")}</div>`);
      tiles.push(`<div class="sv"><span>${icon("thermo")}Temperatura ${tl("t")}</span><b>${r.t != null ? r.t + " °C" : "–"}</b><em>SP ${r.sp != null ? r.sp + " °C" : "–"}</em></div>`);
    }
    return `<div class="sala-clp"><div class="sala-clp-st">${st}</div><div class="sala-vivo">${tiles.join("")}</div></div>`;
  }
  function malhasBox() {
    const lin = m => {
      const g = SALA.link[m], o = g && SALA.outs[g], f = fresco(g);
      const st = !g ? `<span class="sala-tag">Bancada local</span>` : !o ? `<span class="sala-tag warn">Aguardando o CLP do grupo…</span>` : !o.ok ? `<span class="sala-tag bad">CLP do grupo sem comunicação · saídas desligadas</span>` : !f ? `<span class="sala-tag bad">Sem sinal · saídas desligadas</span>` : `<span class="sala-tag ok">${icon("check")}Comandando${o.rtt != null ? " · " + o.rtt + " ms" : ""}</span>`;
      return `<div class="sala-malha ${g ? "on" : ""}">${icon(m === "nivel" ? "level" : "thermo")}<span><b>Malha de ${MALHAS[m]}</b><br>${g ? esc(nomePc(g)) : "ninguém conectado"}</span>${st}${g ? `<button class="b3" data-link="${m}" data-g="${esc(g)}" title="Desligar o grupo desta malha">${icon("x")}Parar</button>` : ""}</div>`;
    };
    return `<div class="sala-malhas-box">${lin("nivel")}${lin("temp")}</div>`;   // "Ver bancada" fica só na linha de cada grupo ligado
  }
  function grupoLigacao() {
    const mm = minhasMalhas(); if (!mm.length) return "";
    const c = clpInfo(), f = SALA.lastIn && Date.now() - SALA.inAt < FRESCO;
    if (SALA.modoTeste()) return `<div class="sala-ligado ${c.ok ? "" : "bad"}">${icon("lock")}<div><b>Modo teste: o professor está testando o programa do grupo na bancada do telão.</b><br>
      ${c.ok ? "Acompanhe na aba Bancada 3D: o tanque, o dreno, os botões e a emergência seguem a bancada de lá. Os comandos voltam quando o professor sair da bancada." : "Sem comunicação com o software do CLP: no telão as saídas ficam desligadas."}</div></div>`;
    return `<div class="sala-ligado ${f && c.ok ? "" : "bad"}">${icon("screen")}<div><b>O programa do grupo está comandando a malha de ${mm.map(m => MALHAS[m]).join(" e ")} no telão.</b><br>
      ${!c.on ? "Conecte ao software do CLP (aba CLP) para o telão receber as saídas." : !c.ok ? "Sem comunicação com o software do CLP: no telão as saídas ficam desligadas." : !f ? "Sem sinal do telão: as entradas voltaram para a bancada deste computador." : "As entradas do CLP vêm da bancada do telão e a bancada daqui acompanha o nível e a temperatura de lá."}</div></div>`;
  }
  const modoNota = () => online ? "" : `<div class="sala-nota">${icon("signal")}<span><b>Modo local de teste.</b> A sala só funciona entre abas deste navegador e o professor entra sem senha. Para ligar os computadores da sala, falta configurar o servidor (Supabase).</span></div>`;
  const statusTxt = () => SALA.status === "on" ? (online ? "Conectado" : "Conectado (modo local)") : SALA.status === "conectando" ? "Conectando…" : SALA.status === "erro" ? "Sem conexão" : "Desconectado";

  // formulário de criar a sala (guardado enquanto o professor digita)
  const form = SALA._form = { code: "", nomes: null };
  const nomesPadrao = () => { try { const j = JSON.parse(localStorage.getItem("nivel-sala-grupos") || "null"); if (Array.isArray(j) && j.length) return j.slice(0, 20); } catch (e) { } return ["Grupo 1", "Grupo 2", "Grupo 3", "Grupo 4"]; };

  function telaInicio() {
    return `<div class="sala-inicio">
      <button class="sala-grande" id="salaVouEntrar">${icon("door")}<span>Entrar na sala</span><small>Use o código que o professor mostrou no telão</small></button>
      <button class="b3 sala-souprof" id="salaSouProf">${icon("screen")}${SALA.auth ? `Professor (${esc(SALA.auth.email)}): criar sala` : "Sou professor · entrar com login"}</button>
    </div>`;
  }
  function telaAluno() {
    return `<div class="clpcard sala-card sala-centro"><div class="hh">${icon("door")}Entrar na sala</div>
      <form id="salaForm" class="sala-form" autocomplete="off">
        <label>Código da sala<input id="salaCod" class="sala-cod-in" maxlength="9" placeholder="000 000" autocapitalize="characters" spellcheck="false"></label>
        <div class="sala-err" id="salaErr"></div>
        <button class="btn pri sala-btn-g" type="submit">${icon("door")}Entrar</button>
      </form>
      <p class="small">O computador entra sozinho no grupo que o professor separou.</p>
      <button class="b3" id="salaVoltar">${icon("undo")}Voltar</button></div>`;
  }
  function telaLogin() {
    return `<div class="clpcard sala-card sala-centro"><div class="hh">${icon("screen")}Professor</div>
      ${online ? `<form id="salaLogin" class="sala-form" autocomplete="on">
        <label>E-mail<input id="salaEmail" type="email" autocomplete="username"></label>
        <label>Senha<input id="salaSenha" type="password" autocomplete="current-password"></label>
        <div class="sala-err" id="salaErr"></div>
        <button class="btn pri sala-btn-g" type="submit">${icon("door")}Entrar</button>
      </form>
      <p class="small">O acesso de professor é criado pelo administrador do EducaWEB.</p>`
        : `<p class="small">Sem servidor configurado, o professor entra sem senha (só para testes neste navegador).</p><button class="btn pri sala-btn-g" id="salaLoginLocal">${icon("door")}Entrar no modo local</button>`}
      <button class="b3" id="salaVoltar">${icon("undo")}Voltar</button></div>`;
  }
  function telaCriar() {
    if (!form.nomes) form.nomes = nomesPadrao();
    return `<div class="clpcard main sala-card"><div class="sala-topo"><div class="hh">${icon("screen")}Criar sala</div>
        <span class="sala-sub">${esc(SALA.auth.email)} · <button class="sala-link" id="salaLogout">sair do login</button></span></div>
      <form id="salaCriar" class="sala-form" autocomplete="off">
        <label>Código da sala <span class="sala-sub">de 4 a 8 letras ou números · vazio = aleatório</span>
          <span class="sala-linha"><input id="salaNovoCod" class="sala-cod-in" maxlength="8" value="${esc(form.code)}" placeholder="aleatório" autocapitalize="characters" spellcheck="false"><button type="button" class="b3" id="salaGerar">${icon("undo")}Gerar</button></span></label>
        <div><div class="sala-lbl">Grupos <span class="sala-sub">os alunos não escolhem o nome: cada computador entra no próximo grupo livre</span></div>
          <div class="sala-gr-list">${form.nomes.map((n, i) => `<span class="sala-linha"><b class="sala-num">${i + 1}</b><input data-fn="${i}" maxlength="24" value="${esc(n)}"><button type="button" class="b3 ico" data-fdel="${i}" title="Remover este grupo" aria-label="Remover ${esc(n)}">${icon("x")}</button></span>`).join("")}</div>
          <button type="button" class="b3" id="salaFAdd">${icon("users")}Adicionar grupo</button></div>
        <div class="sala-err" id="salaErr"></div>
        <button class="btn pri sala-btn-g" type="submit">${icon("door")}Abrir sala</button>
      </form></div>`;
  }
  function telaProf() {
    const gs = SALA.grupos(), sem = SALA.semGrupo(), np = gs.filter(g => g.p && g.p.pronto).length, nc = gs.filter(g => g.p).length;
    const linha = g => {
      const p = g.p;
      return `<tr class="${p && p.pronto ? "ok" : ""}">
        <td><input class="sala-nome-in" data-ren="${g.i}" maxlength="24" value="${esc(g.nome)}" title="Clique para mudar o nome do grupo"></td>
        <td>${p ? `<span class="sala-tag ok">${icon("screen")}Conectado</span><div class="sala-sub">desde ${agoTxt(p.entrouTs || Date.now()).replace("há ", "")}</div>` : g.pc ? `<span class="sala-tag bad">Desconectado</span>` : `<span class="sala-tag">Aguardando um computador</span>`}</td>
        <td>${!p ? "–" : p.pronto ? `<span class="sala-tag ok">${icon("check")}Pronto ${p.prontoTs ? agoTxt(p.prontoTs) : ""}</span>` : `<span class="sala-tag">Trabalhando</span>`}</td>
        <td>${p ? clpCel(p) : "–"}</td>
        <td class="sala-malhas">${Object.keys(MALHAS).map(m => { const on = !!g.pc && SALA.link[m] === g.pc; return `<button class="b3 ${on ? "on" : ""}" data-link="${m}" data-g="${esc(g.pc || "")}" aria-pressed="${on}" ${p || on ? "" : "disabled"} title="${on ? "Parar: a malha volta para a bancada local" : `O CLP deste grupo passa a comandar a malha de ${MALHAS[m]} na bancada do telão`}">${icon(m === "nivel" ? "level" : "thermo")}${m === "nivel" ? "Nível" : "Temperatura"}</button>`; }).join("")}${(() => { const lig = !!g.pc && (SALA.link.nivel === g.pc || SALA.link.temp === g.pc); return `<button class="b3 sala-ver ${lig ? "pri" : ""}" data-ver="1" ${lig ? "" : "disabled"} title="${lig ? "Abrir a bancada do telão (modo teste: o grupo só acompanha)" : "Ligue o grupo ao Nível ou à Temperatura para ver na bancada do telão"}">${icon("screen")}Ver bancada</button>`; })()}</td>
        <td class="sala-acoes">${p && p.pronto ? `<button class="b3" data-desp="${esc(p.id)}" title="Desmarcar o Pronto deste grupo">${icon("undo")}Desmarcar</button>` : ""}${g.pc ? `<button class="b3 ico" data-rem="${esc(g.pc)}" title="Tirar o computador deste grupo da sala" aria-label="Tirar o computador do ${esc(g.nome)}">${icon("out")}</button>` : `<button class="b3 ico" data-gdel="${g.i}" title="Remover o grupo" aria-label="Remover ${esc(g.nome)}">${icon("x")}</button>`}</td></tr>`;
    };
    return `<div class="clpcard main sala-prof">
        <div class="sala-topo"><div><div class="hh">${icon("screen")}Sala aberta</div><div class="small">Os alunos clicam em <b>Entrar na sala</b> (aba Sala) e digitam este código.</div></div>
          <span class="sala-st ${SALA.status}">${icon("signal")}${statusTxt()}</span></div>
        <div class="sala-cod"><span>Código da sala</span><b id="salaCodTxt">${fmtCode(SALA.code)}</b><button class="b3" id="salaCopiar" title="Copiar o código">${icon("copy")}Copiar</button></div>
        ${SALA.erro ? `<div class="sala-err">${esc(SALA.erro)}</div>` : ""}
        ${malhasBox()}
        <div class="sala-res">${icon("users")}<b>${nc}</b> de ${gs.length} ${gs.length === 1 ? "grupo conectado" : "grupos conectados"} · <b>${np}</b> ${np === 1 ? "pronto" : "prontos"}</div>
        <table class="sala-tab"><thead><tr><th>Grupo</th><th>Computador</th><th>Situação</th><th>CLP e bancada do grupo (ao vivo)</th><th>Testar na bancada do telão</th><th></th></tr></thead><tbody>${gs.map(linha).join("")}</tbody></table>
        <div class="row3"><button class="b3" id="salaGAdd">${icon("users")}Adicionar grupo</button></div>
        ${sem.length ? `<div class="sala-sem"><div class="sala-lbl">${icon("screen")}Computadores sem grupo <span class="sala-sub">todos os grupos estão ocupados: adicione um grupo ou escolha onde colocar</span></div>
          ${sem.map(p => `<div class="sala-linha"><span>Computador que entrou ${agoTxt(p.entrouTs || Date.now())}</span><select data-atr="${esc(p.id)}"><option value="">Colocar no grupo…</option>${gs.map(g => `<option value="${g.i}">${esc(g.nome)}${g.pc ? " (trocar)" : ""}</option>`).join("")}</select><button class="b3 ico" data-rem="${esc(p.id)}" title="Tirar este computador da sala" aria-label="Tirar este computador da sala">${icon("x")}</button></div>`).join("")}</div>` : ""}
        <div class="sala-err" id="salaLinkErr"></div>
        <div class="row3"><button class="b3" id="salaSair">${icon("out")}Encerrar sala</button><span class="sala-sub" style="margin-left:auto">${esc(SALA.auth ? SALA.auth.email : "")}</span></div>
      </div>`;
  }
  function telaGrupo() {
    const po = SALA.profOnline();
    if (!SALA.nome) return `<div class="clpcard main sala-grupo">
        <div class="sala-topo"><div><div class="hh">${icon("users")}Sala ${fmtCode(SALA.code)}</div></div><span class="sala-st ${SALA.status}">${icon("signal")}${statusTxt()}</span></div>
        ${SALA.erro ? `<div class="sala-err">${esc(SALA.erro)}</div>` : ""}
        <div class="sala-espera">${po ? "Aguardando o professor colocar este computador num grupo…" : SALA.status === "on" ? "Procurando a sala… Se demorar, confira o código com o professor." : "Conectando…"}</div>
        <div class="row3"><button class="b3" id="salaSair">${icon("out")}Sair da sala</button></div></div>`;
    return `<div class="clpcard main sala-grupo">
        <div class="sala-topo"><div><div class="sala-gnome">${icon("users")}${esc(SALA.nome)}</div><div class="small">Sala <b>${fmtCode(SALA.code)}</b> · professor ${po ? "<b>conectado</b>" : "<b>desconectado</b>"}</div></div>
          <span class="sala-st ${SALA.status}">${icon("signal")}${statusTxt()}</span></div>
        ${SALA.erro ? `<div class="sala-err">${esc(SALA.erro)}</div>` : ""}
        ${grupoLigacao()}
        <p class="small">Quando o programa do grupo estiver funcionando no software do CLP, marque <b>Pronto</b>. O professor vê no telão e pode testar o programa na bancada de lá: o CLP do grupo continua rodando neste computador.</p>
        <button class="btn sala-pronto ${SALA.pronto ? "on" : "pri"}" id="salaPronto" aria-pressed="${SALA.pronto}">${icon("check")}${SALA.pronto ? "Pronto · clique para desmarcar" : "Marcar como pronto"}</button>
        <div class="row3"><button class="b3" id="salaSair">${icon("out")}Sair da sala</button></div>
      </div>`;
  }

  function render() {
    const box = document.getElementById("salaBox"); if (!box) return;
    let h = SALA.aviso && !SALA.role ? `<div class="sala-aviso">${esc(SALA.aviso)}</div>` : "";
    if (!SALA.role) {
      const t = SALA.tela;
      h += t === "aluno" ? telaAluno() : t === "login" && !SALA.auth ? telaLogin() : (t === "login" || t === "criar") && SALA.auth ? telaCriar() : telaInicio();
    } else h += SALA.role === "prof" ? telaProf() : telaGrupo();
    h += modoNota();
    if (SALA.role && SALA.log.length) h += `<details class="sala-diag" ${SALA.diagOpen ? "open" : ""}><summary>Registro da conexão (${SALA.log.length})</summary><ol>${SALA.log.slice().reverse().map(l => `<li><b>${l.h}</b> ${l.t}</li>`).join("")}</ol></details>`;
    if (segura || (box._h === h && box.firstChild)) { chip(); return; }
    if (box.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName)) { chip(); return; }   // não apaga o que está sendo digitado
    box._h = h; box.innerHTML = h;
    const g = id => box.querySelector(id), on = (id, f) => { const e = g(id); if (e) e.onclick = f; }, err = t => { const e = g("#salaErr"); if (e) e.textContent = t || ""; };
    const tela = t => { SALA.tela = t; SALA.aviso = ""; render(); const i = box.querySelector("input"); if (i) i.focus(); };
    { const d = g(".sala-diag"); if (d) d.ontoggle = () => { SALA.diagOpen = d.open; }; }
    on("#salaVouEntrar", () => tela("aluno"));
    on("#salaSouProf", () => tela(SALA.auth ? "criar" : "login"));
    on("#salaVoltar", () => tela("inicio"));
    on("#salaLoginLocal", () => SALA.login());
    on("#salaLogout", () => SALA.logout());
    if (g("#salaForm")) {
      const c = g("#salaCod");
      c.oninput = () => { const v = normCode(c.value); c.value = /^\d+$/.test(v) && v.length > 3 ? v.slice(0, 3) + " " + v.slice(3) : v; };
      g("#salaForm").onsubmit = e => { e.preventDefault(); const cod = c.value; const er = SALA.entrar(cod); if (er) { err(er); return; } document.activeElement && document.activeElement.blur(); render(); };
    }
    if (g("#salaLogin")) g("#salaLogin").onsubmit = async e => {
      e.preventDefault(); const b = g("#salaLogin button[type=submit]"); b.disabled = true; err("");
      const er = await SALA.login(g("#salaEmail").value, g("#salaSenha").value);
      b.disabled = false; if (er) err(er); else { document.activeElement && document.activeElement.blur(); render(); }
    };
    if (g("#salaCriar")) {
      const ci = g("#salaNovoCod");
      ci.oninput = () => { ci.value = normCode(ci.value); form.code = ci.value; };
      on("#salaGerar", () => { form.code = codAleatorio(); ci.value = form.code; });
      box.querySelectorAll("[data-fn]").forEach(i => i.oninput = () => { form.nomes[+i.dataset.fn] = i.value; });
      box.querySelectorAll("[data-fdel]").forEach(b => b.onclick = () => { form.nomes.splice(+b.dataset.fdel, 1); box._h = ""; render(); });
      on("#salaFAdd", () => { form.nomes.push("Grupo " + (form.nomes.length + 1)); box._h = ""; render(); const l = box.querySelectorAll("[data-fn]"); if (l.length) l[l.length - 1].focus(); });
      g("#salaCriar").onsubmit = e => { e.preventDefault(); const er = SALA.criar(form.code, form.nomes); if (er) { err(er); return; } document.activeElement && document.activeElement.blur(); form.nomes = null; form.code = ""; render(); };
    }
    on("#salaCopiar", () => { try { navigator.clipboard.writeText(SALA.code); toast(`${icon("copy")}Código copiado`); } catch (e) { } });
    on("#salaPronto", () => SALA.setPronto(!SALA.pronto));
    on("#salaSair", () => SALA.sair());
    on("#salaGAdd", () => SALA.addGrupo());
    box.querySelectorAll("[data-ver]").forEach(b => b.onclick = () => window.show && window.show("bancada3d"));
    box.querySelectorAll("[data-ren]").forEach(i => { i.onchange = () => SALA.renomear(+i.dataset.ren, i.value); i.onkeydown = e => { if (e.key === "Enter") i.blur(); e.stopPropagation(); }; i.onblur = () => setTimeout(renderSoon, 0); });
    box.querySelectorAll("[data-gdel]").forEach(b => b.onclick = () => SALA.removerGrupo(+b.dataset.gdel));
    box.querySelectorAll("[data-atr]").forEach(s => s.onchange = () => { if (s.value !== "") { const v = +s.value; s.blur(); SALA.atribuir(s.dataset.atr, v); } });
    box.querySelectorAll("[data-link]").forEach(b => b.onclick = () => { const m = b.dataset.link, gid = b.dataset.g; if (!gid) return; const er = SALA.setLink(m, SALA.link[m] === gid ? null : gid); const e = g("#salaLinkErr"); if (e) e.textContent = er; });
    box.querySelectorAll("[data-desp]").forEach(b => b.onclick = () => SALA.despronto(b.dataset.desp));
    box.querySelectorAll("[data-rem]").forEach(b => b.onclick = () => SALA.remover(b.dataset.rem));
    chip();
  }
  // não redesenha enquanto o botão do mouse está apertado na aba (senão o clique se perde) nem quando nada mudou
  let segura = false;
  document.addEventListener("pointerdown", e => { const b = document.getElementById("salaBox"); segura = !!(b && b.contains(e.target)); }, true);
  document.addEventListener("pointerup", () => { if (segura) { segura = false; setTimeout(renderSoon, 60); } }, true);
  SALA.render = render;

  /* ---------- selo no topo (visível em qualquer aba) ---------- */
  function chip() {
    const c = document.getElementById("salaChip"); if (!c) return;
    if (!SALA.role) { c.hidden = true; return; }
    c.hidden = false;
    c.className = "sala-chip " + SALA.status + (SALA.role === "grupo" && SALA.pronto ? " pronto" : "");
    if (SALA.role === "prof") {
      const gs = SALA.grupos(), np = gs.filter(x => x.pronto).length, nm = g => esc(nomePc(g));
      const lk = Object.keys(MALHAS).filter(m => SALA.link[m]).map(m => `${m === "nivel" ? "Nível" : "Temp."}: <b>${nm(SALA.link[m])}</b>`);
      c.innerHTML = `${icon("screen")}<span>Sala <b>${fmtCode(SALA.code)}</b> · ${lk.length ? lk.join(" · ") : `${gs.length} ${gs.length === 1 ? "grupo" : "grupos"} · ${np} ${np === 1 ? "pronto" : "prontos"}`}</span>`;
      c.classList.toggle("link", lk.length > 0);
    } else {
      const mm = minhasMalhas();
      c.innerHTML = `${icon(mm.length ? "screen" : SALA.pronto ? "check" : "users")}<span><b>${esc(SALA.nome || "Aguardando grupo")}</b> · ${mm.length ? "comandando " + mm.map(m => MALHAS[m]).join(" e ") + " no telão" : "sala " + fmtCode(SALA.code) + (SALA.pronto ? " · pronto" : "")}</span>`;
      c.classList.toggle("link", mm.length > 0);
    }
    c.title = statusTxt() + " · abrir a aba Sala";
  }

  /* ---------- aviso rápido ---------- */
  function toast(html, kind) {
    let w = document.getElementById("salaToasts");
    if (!w) { w = document.createElement("div"); w.id = "salaToasts"; w.className = "sala-toasts"; document.body.appendChild(w); }
    const t = document.createElement("div"); t.className = "sala-toast" + (kind ? " " + kind : ""); t.innerHTML = html; w.appendChild(t);
    setTimeout(() => { t.classList.add("sai"); setTimeout(() => t.remove(), 400); }, 4500);
  }
  SALA.toast = toast;

  // atualiza os "há x min" e volta para a sala depois de recarregar a página
  setInterval(() => { if (SALA.role) { render(); chip(); } }, 30000);
  window.addEventListener("beforeunload", () => { if (SALA.tx) SALA.tx.close(); });
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (s && s.role && s.code) { Object.assign(SALA, s); conectar(); }
  } catch (e) { }
  const ch = document.getElementById("salaChip"); if (ch) ch.onclick = () => window.show && window.show("sala");
  render(); chip();
})();
