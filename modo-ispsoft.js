/* Modo software do CLP: o programa roda no simulador do software do CLP (via ponte.js, Modbus ASCII na porta do driver Simulator do gerenciador de comunicação).
   A página faz o papel do processo: envia as entradas (boias, botões, TSH, falha do inversor, temperatura) e lê as saídas (Y) e a referência de velocidade.
   Cada sinal tem endereço (vazio = não usado, a página não escreve nele) e o tipo de contato ligado ao CLP: NA (X = 1 quando acionado) ou NF (X = 1 em repouso). */
(function () {
  "use strict";
  const KEY = "nivel-isp-cfg-v4";
  // não há endereços padrão: o aluno monta o mapa de E/S à mão. DEF só lista os sinais (e a porta inicial).
  const DEF = {
    port: 10004,
    x: { EMERG: {}, LIGA: {}, DESL: {}, SELRES: {}, LSL: {}, LSH: {}, AUTO: {}, TSH: {}, FALHA: {} },
    y: { BOMBA: 0, VY: 0, RES: 0, SINAL: 0, ALARME: 0 } };
  const LBL = { LSL: "Boia baixa LSL", LSH: "Boia alta LSH", EMERG: "Botão de emergência", LIGA: "Botão LIGA", DESL: "Botão DESLIGA", SELRES: "Seletora da resistência", AUTO: "Chave AUTO", TSH: "Termostato TSH-104", FALHA: "Falha do inversor", BOMBA: "Bomba / marcha do inversor", VY: "Solenoide VY-01 (abre com a bomba)", RES: "Resistência", SINAL: "Sinaleiro", ALARME: "Lâmpada de alarme" };
  const XIDX = { EMERG: 0, SELRES: 6, LSL: 0, LSH: 1, LIGA: 2, DESL: 3, AUTO: 4, TSH: 5, FALHA: 7 }, YIDX = { BOMBA: 0, VY: 1, ALARME: 2, SINAL: 3, RES: 4 };
  const EMPTY = () => ({ port: DEF.port, dTemp: null, dRef: null, dSp: null, dLevel: null, dSpN: null,
    x: Object.fromEntries(Object.keys(DEF.x).map(k => [k, { n: null, nf: false }])), y: Object.fromEntries(Object.keys(DEF.y).map(k => [k, null])) });
  const ISP = window.ISP = { active: false, busy: false, ok: false, msg: "Desconectado.", cfg: EMPTY(), t: 0, n: 0, _box: null, manualX: {} };   // começa tudo vazio: o aluno configura
  // Persistência automática: a configuração do aluno fica no sessionStorage da aba (sobrevive a recarregar/F5; some ao fechar a guia). Nada é salvo em arquivo.
  const okN = v => Number.isInteger(v) && v >= 0 && v < 16 ? v : null, okD = v => Number.isInteger(v) && v >= 0 && v < 65536 ? v : null;
  function sanitize(j) {
    const c = EMPTY(); if (!j || typeof j !== "object") return c;
    c.port = Number.isInteger(+j.port) && +j.port > 0 && +j.port < 65536 ? +j.port : DEF.port;
    for (const k of ["dTemp", "dRef", "dSp", "dLevel", "dSpN"]) c[k] = okD(j[k]);
    for (const k in c.x) if (j.x && j.x[k]) c.x[k] = { n: okN(j.x[k].n), nf: !!j.x[k].nf };
    for (const k in c.y) if (j.y && k in j.y) c.y[k] = okN(j.y[k]);
    return c;
  }
  try { const j = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (j) ISP.cfg = sanitize(j); } catch (e) {}
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(ISP.cfg)); } catch (e) {} };
  const BASE = location.protocol !== "file:" && /^(localhost|127.0.0.1)$/.test(location.hostname) && location.port === "8765" ? "" : "http://localhost:8765";   // só quando a própria ponte serve a página (porta 8765) o endereço é relativo; página hospedada, arquivo ou outro servidor local falam com a ponte do computador do aluno
  const post = (u, b) => fetch(BASE + "/api/" + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then(r => r.json());
  const PLCo = () => window.PLC;
  ISP.clear = () => { const p = ISP.cfg.port; ISP.cfg = EMPTY(); ISP.cfg.port = p; ISP.manualX = {}; save(); ISP.render(); };

  ISP.connect = async function () {
    ISP.msg = "Conectando…"; ISP.render();
    let r; try { r = await post("connect", { port: ISP.cfg.port }); } catch (e) {
      // ponte parada: tenta iniciá-la em segundo plano pelo atalho nivelponte: (registrado por REGISTRAR-INICIO-AUTOMATICO.bat)
      ISP.msg = "Iniciando a ponte em segundo plano…"; ISP.render();
      try { const a = document.createElement("a"); a.href = "nivelponte://iniciar"; document.body.appendChild(a); a.click(); a.remove(); } catch (e2) {}
      let up = false; for (let i = 0; i < 16 && !up; i++) { await new Promise(z => setTimeout(z, 750)); try { up = (await post("ping")).ok; } catch (e3) {} }
      if (up) { try { r = await post("connect", { port: ISP.cfg.port }); } catch (e4) { r = { ok: false, error: "a ponte iniciou, mas não respondeu; tente de novo" }; } }
      else r = { ok: false, error: "a ponte não iniciou. Se o navegador perguntar se pode abrir o atalho, permita. Senão, abra o atalho \"Ponte do CLP\" da Área de Trabalho (ou execute o Comunicacao-CLP.cmd, botão ao lado)" };
    }
    if (!r.ok) { ISP.msg = r.error; ISP.active = false; ISP.render(); return; }
    const P = PLCo(); ISP._aoUsed = P.aoUsed; P.aoUsed = () => true;           // a referência de velocidade vem do programa do software do CLP
    P.run = true; P.firstScan = false; P.io.Y.fill(false);
    if (window.MD && MD.demo) { const bd = document.getElementById("b3demo"); if (bd) bd.click(); else MD.toggleDemo(); }   // conectar ao CLP encerra a demonstração: só um modo manda na bomba
    ISP.active = true; ISP.ok = true; ISP.msg = "Conectado (porta " + ISP.cfg.port + "). O CLP precisa estar em RUN no software do CLP."; ISP.render();
    if (window.App3D && App3D.refreshHud) App3D.refreshHud();
  };
  ISP.disconnect = async function () {
    ISP.active = false; ISP.ok = false; try { await post("disconnect"); } catch (e) {}
    const P = PLCo(); if (ISP._aoUsed) { P.aoUsed = ISP._aoUsed; ISP._aoUsed = null; }
    if (P.run) P.setRun(false);
    ISP.msg = "Desconectado."; ISP.render();
    if (window.App3D && App3D.refreshHud) App3D.refreshHud();
  };

  // recuperação automática enquanto o aluno está conectado: refaz a conexão da ponte com o simulador (ele foi reiniciado, outra aba desconectou, etc.) e, se a própria ponte caiu, tenta iniciá-la de novo
  let tRc = 0, tPonte = 0;
  function reconectar() {
    if (!ISP.active || Date.now() - tRc < 1500) return; tRc = Date.now();
    post("connect", { port: ISP.cfg.port }).catch(() => {});
  }
  function reiniciarPonte() {
    if (!ISP.active || Date.now() - tPonte < 15000) return; tPonte = Date.now();
    try { const a = document.createElement("a"); a.href = "nivelponte://iniciar"; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
    setTimeout(reconectar, 2500);
  }
  // chamado a cada passo da simulação (plcCycle): a troca de dados é assíncrona, ~8 por segundo
  // estado (1/0) que cada endereço X recebe do mapa de E/S, conforme os dispositivos do 3D (NA/NF respeitado); sem efeito colateral
  ISP.calcX = function (io) {
    const c = ISP.cfg, x = {}; io = io || PLCo().io; const ui = ISP.uiOvr || (window.App3D && App3D.ui) || {}, btn = ISP.btnOvr || io.btn;   // btnOvr: grupo ligado ao telão (botões do telão OU do grupo)   // uiOvr: grupo ligado ao telão (emergência e seletora vêm do professor)
    for (const k in c.x) { const m = c.x[k]; if (m.n == null) continue; let v = !!io.X[XIDX[k]]; if (k === "LSL") v = !io.X[0]; if (k === "LIGA") v = !!btn.X2; if (k === "DESL") v = !!btn.X3; if (k === "EMERG") v = !!ui.emerg; if (k === "SELRES") v = !!ui.selRes; if (k === "AUTO") v = !!btn.X4; /* v = dispositivo acionado */ x[m.n] = m.nf ? !v : v; }
    return x;
  };
  ISP.cycle = function (dt, io) {
    { const b = ISP.btnOvr || io.btn; io.X[2] = b.X2; io.X[3] = !b.X3; io.X[4] = b.X4; }           // botões, igual ao CLP interno (DESLIGA é NF)
    ISP.t += dt; if (ISP.busy || ISP.t < 0.12) return; ISP.t = 0;
    const c = ISP.cfg, x = {}, d = {}; ISP.sentX = ISP.sentX || {};
    Object.assign(x, ISP.calcX(io)); Object.assign(ISP.sentX, x);
    for (const n in ISP.manualX) x[n] = ISP.manualX[n];                                // clique no endereço força o estado enviado ao CLP
    for (const n in ISP.sentX) if (!(n in x)) { x[n] = false; delete ISP.sentX[n]; }   // endereço que deixou de ser usado volta a 0 no CLP
    for (const n in x) ISP.sentX[n] = x[n];
    if (c.dTemp != null) d[c.dTemp] = io.D[1111] || 0;
    if (c.dLevel != null) d[c.dLevel] = io.D[1110] || 0;   // nível (LT-101, 0–10 kPa = 0..2000)
    if (c.dSpN != null) d[c.dSpN] = io.D[201] || 0;   // setpoint de nível do painel (mesma escala do nível, 0..2000)
    if (c.dSp != null) d[c.dSp] = io.D[200] || 0;   // setpoint de temperatura vem do painel do simulador (10 = 1 °C)
    ISP.busy = true;
    post("xchg", { x, d, ry: 16, rd: c.dRef == null ? [] : [c.dRef] }).then(r => {
      ISP.busy = false; if (!ISP.active) return;
      if (!r.ok) { ISP.ok = false; ISP.msg = "Sem comunicação com o software do CLP, tentando reconectar… (" + r.error + ")"; ISP.render(); reconectar(); return; }
      const wasOk = ISP.ok; ISP.ok = true; ISP.n++; ISP.lastY = r.y;
      for (const k in YIDX) io.Y[YIDX[k]] = c.y[k] == null ? false : !!r.y[c.y[k]];
      io.D[1116] = c.dRef == null ? 0 : (r.d[c.dRef] || 0);
      if (!wasOk) { ISP.msg = "Comunicando com o simulador."; ISP.render(); }
    }).catch(e => { ISP.busy = false; ISP.ok = false; ISP.msg = "a ponte parou de responder, tentando reiniciar…"; ISP.render(); reiniciarPonte(); });
  };

  // painel ao vivo de entradas (enviadas) e saídas (lidas) do simulador do software do CLP
  function ioPanel() {
    const led = (lbl, v) => '<span style="display:inline-block;min-width:30px;margin:1px;padding:2px 3px;border-radius:4px;text-align:center;font:11px Courier New,monospace;background:' + (v ? "#2EE07A" : "#3a4350") + ';color:' + (v ? "#000" : "#cfd6de") + '">' + lbl + '</span>';
    const sx = ISP.sentX || {}, y = ISP.lastY || [], f = window.App3D ? App3D.force : {}, forced = Object.keys(f).filter(k => f[k] != null), io = PLCo().io;
    const input = i => { const v = Object.prototype.hasOwnProperty.call(ISP.manualX, i) ? ISP.manualX[i] : !!sx[i]; return '<button type="button" data-x="' + i + '" aria-pressed="' + v + '" title="Clique para alternar X' + i.toString(8) + ' ligado/desligado" style="display:inline-block;min-width:30px;margin:1px;padding:2px 3px;border:0;border-radius:4px;text-align:center;cursor:pointer;font:11px Courier New,monospace;background:' + (v ? "#2EE07A" : "#3a4350") + ';color:' + (v ? "#000" : "#cfd6de") + '">X' + i.toString(8) + '</button>'; };
    return '<div class="small" style="margin-top:6px">Entradas enviadas ao CLP · clique para alternar</div><div>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(input).join("") + '</div>' +
      '<div class="small" style="margin-top:4px">Saídas lidas do CLP</div><div>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(i => led("Y" + i.toString(8), y[i])).join("") + '</div>' +
      '<div class="small" style="margin-top:4px;color:var(--muted)">D' + ISP.cfg.dTemp + ' (temperatura) = ' + (io.D[1111] || 0) + ' · D' + ISP.cfg.dSp + ' (setpoint) = ' + (io.D[200] || 0) + ' · D' + ISP.cfg.dRef + ' (referência) = ' + (io.D[1116] || 0) + '</div>' +
      '<div class="small" style="margin-top:4px">Dica: clique nas boias e no termostato do 3D para forçar o contato.' + (forced.length ? ' <b>Forçados: ' + forced.join(", ") + '</b> <button class="b3" id="ispRel">Soltar</button>' : "") + '</div>';
  }
  ISP.render = function (box) {
    box = box || ISP._box; if (!box) return; ISP._box = box;
    const c = ISP.cfg, on = ISP.active, dis = on ? "disabled" : "", ST = "width:46px;color:#000;background:#fff";
    const oct = i => i.toString(8);
    const sel = (g, k, v) => '<select data-g="' + g + '" data-k="' + k + '" style="color:#000;background:#fff;width:64px"><option value=""' + (v == null ? " selected" : "") + '>—</option>' + Array.from({ length: 16 }, (_, i) => '<option value="' + i + '"' + (v === i ? " selected" : "") + '>' + g.toUpperCase() + oct(i) + '</option>').join("") + '</select>';
    const dupX = {}, dupY = {};
    for (const k in c.x) { const n = c.x[k].n; if (n != null) (dupX[n] = dupX[n] || []).push(k); }
    for (const k in c.y) { const n = c.y[k]; if (n != null) (dupY[n] = dupY[n] || []).push(k); }
    const bad = (g, n, k) => { const l = (g === "x" ? dupX : dupY)[n] || []; const o = l.filter(z => z !== k && !(g === "y" && ((z === "BOMBA" && k === "VY") || (z === "VY" && k === "BOMBA")))); return o.length ? ' <span style="color:#E0503C" title="mesmo endereço de ' + o.join(", ") + '">⚠ também em ' + o.join(", ") + '</span>' : ""; };
    const sym = nf => '<svg viewBox="0 0 36 22" width="34" height="21" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 16h9M25 16h9"/><circle cx="11" cy="16" r="1.8" fill="currentColor"/><circle cx="25" cy="16" r="1.8" fill="currentColor"/>' + (nf ? '<path d="M25 16V7h-4M11 16 21 7"/>' : '<path d="M11 16 24 6"/>') + '</g></svg>';
    const rowX = k => '<tr><td>' + LBL[k] + '</td><td>' + sel("x", k, c.x[k].n) + ' <span class="ctsel" role="group" aria-label="Tipo de contato">' +
      '<button type="button" class="' + (c.x[k].nf ? "" : "on") + '" data-ct="NA" data-k="' + k + '" title="Contato aberto (NA): X = 1 quando o dispositivo é acionado">' + sym(false) + '<b>NA</b></button>' +
      '<button type="button" class="' + (c.x[k].nf ? "on" : "") + '" data-ct="NF" data-k="' + k + '" title="Contato fechado (NF): X = 1 em repouso, vai a 0 quando acionado">' + sym(true) + '<b>NF</b></button></span>' + (c.x[k].n == null ? "" : bad("x", c.x[k].n, k)) + '</td></tr>';
    const rowY = k => `<tr><td>${LBL[k]}</td><td>${sel("y", k, c.y[k])}${c.y[k] == null ? "" : bad("y", c.y[k], k)}</td></tr>`;
    box.innerHTML = `<div class="small">Programa no <b>software do CLP</b> · <span style="color:${on ? (ISP.ok ? "#2EE07A" : "#E0503C") : "inherit"}">${ISP.msg}</span></div>
      <div class="row3"><label class="small">Porta <input type="number" id="ispPort" value="${c.port}" style="${ST};width:70px" ${dis}></label>
      <button class="b3 ${on ? "on" : "pri"}" id="ispBtn">${on ? "Desconectar" : "Conectar ao software do CLP"}</button>
      <a class="b3" id="ispDl-ponte" href="Comunicacao-CLP.cmd" download="Comunicacao-CLP.cmd" style="text-decoration:none;display:inline-block" title="Baixe e execute o arquivo (dois cliques): ele instala e inicia a comunicação com o CLP, sem administrador">⬇ Baixar e executar a comunicação com o CLP</a></div>
      <details open style="margin-top:4px"><summary class="small" style="cursor:pointer"><b>Mapa de E/S</b>: escolha o endereço de cada sinal (— = a página não usa). Endereços em octal, como no CLP: X0–X7, X10–X17. Em cada entrada escolha o contato ligado ao CLP: <b>NA</b> (X = 1 quando acionado) ou <b>NF</b> (X = 1 em repouso). Boias: acionada = boia levantada. Pode mudar com o CLP conectado.</summary>
      <table class="t3">${Object.keys(DEF.x).map(rowX).join("")}${Object.keys(DEF.y).map(rowY).join("")}
      <tr><td>Setpoint de temperatura (do painel, 10 = 1 °C)</td><td>D<input type="number" id="ispDs" value="${c.dSp == null ? '' : c.dSp}" placeholder="200" style="${ST};width:62px"></td></tr>
      <tr><td>Nível (LT-101, 0–10 kPa = 0..2000)</td><td>D<input type="number" id="ispDl" value="${c.dLevel == null ? '' : c.dLevel}" placeholder="1110" style="${ST};width:62px"></td></tr>
      <tr><td>Setpoint de nível (do painel, mesma escala do nível: 0..2000)</td><td>D<input type="number" id="ispDn" value="${c.dSpN == null ? '' : c.dSpN}" placeholder="201" style="${ST};width:62px"></td></tr>
      <tr><td>Temperatura (PT100, 10 = 1 °C)</td><td>D<input type="number" id="ispDt" value="${c.dTemp == null ? '' : c.dTemp}" placeholder="1111" style="${ST};width:62px"></td></tr>
      <tr><td>Referência de velocidade (0..4000)</td><td>D<input type="number" id="ispDr" value="${c.dRef == null ? '' : c.dRef}" placeholder="1116" style="${ST};width:62px"></td></tr></table>
      <button class="b3" id="ispClr">Limpar tudo</button></details>
      ${on ? ioPanel() : ""}`;
    box.querySelectorAll("button[data-x]").forEach(b => b.onclick = () => { const n = +b.dataset.x, current = Object.prototype.hasOwnProperty.call(ISP.manualX, n) ? ISP.manualX[n] : !!(ISP.sentX && ISP.sentX[n]); ISP.manualX[n] = !current; ISP.render(); });
    const rel = box.querySelector("#ispRel"); if (rel) rel.onclick = () => { App3D.releaseForce(); ISP.render(); };
    box.querySelector("#ispBtn").onclick = () => on ? ISP.disconnect() : ISP.connect();
    box.querySelector("#ispClr").onclick = () => ISP.clear();
    box.querySelectorAll("select[data-k]").forEach(i => i.onchange = e => { const v = e.target.value === "" ? null : +e.target.value; if (i.dataset.g === "x") c.x[i.dataset.k].n = v; else c.y[i.dataset.k] = v; save(); ISP.render(); });
    box.querySelectorAll("button[data-ct]").forEach(b => b.onclick = () => { c.x[b.dataset.k].nf = b.dataset.ct === "NF"; save(); ISP.render(); });
    if (!on) {
      box.querySelector("#ispPort").onchange = e => { c.port = +e.target.value || DEF.port; save(); };
    }
    // endereços D editáveis também com o CLP conectado: a troca de dados os lê a cada ciclo
    for (const ev of ["input", "change"]) box.querySelector("#ispDs")["on" + ev] = e => { c.dSp = e.target.value === "" ? null : Math.max(0, Math.floor(+e.target.value) || 0); save(); };   // vale ao digitar, sem depender de sair do campo
    for (const ev of ["input", "change"]) box.querySelector("#ispDl")["on" + ev] = e => { c.dLevel = e.target.value === "" ? null : Math.max(0, Math.floor(+e.target.value) || 0); save(); };   // vale ao digitar, sem depender de sair do campo
    for (const ev of ["input", "change"]) box.querySelector("#ispDn")["on" + ev] = e => { c.dSpN = e.target.value === "" ? null : Math.max(0, Math.floor(+e.target.value) || 0); save(); };
    for (const ev of ["input", "change"]) box.querySelector("#ispDt")["on" + ev] = e => { c.dTemp = e.target.value === "" ? null : Math.max(0, Math.floor(+e.target.value) || 0); save(); };   // vale ao digitar, sem depender de sair do campo
    for (const ev of ["input", "change"]) box.querySelector("#ispDr")["on" + ev] = e => { c.dRef = e.target.value === "" ? null : Math.max(0, Math.floor(+e.target.value) || 0); save(); };   // vale ao digitar, sem depender de sair do campo
  };
  // atualiza só a linha de status/Y lidos a cada ~0,5 s sem refazer os campos
  setInterval(() => { if (ISP.active && ISP._box && ISP._box.isConnected && !ISP._box.contains(document.activeElement)) ISP.render(); }, 600);

  // lâmpada de comunicação no cabeçalho: cinza = ponte desligada · amarelo = ponte ativa, CLP desconectado · verde (pisca a cada troca de dados) = comunicando · vermelho = erro
  (function () {
    const host = document.querySelector(".hdr-actions"); if (!host) return;
    const st = document.createElement("style");
    st.textContent = "#ispLamp{display:inline-flex;align-items:center;gap:7px;margin-right:12px;padding:5px 11px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#e8edf3;font:600 12px 'IBM Plex Sans',system-ui,sans-serif;white-space:nowrap}" +
      "#ispLamp i{width:11px;height:11px;border-radius:50%;background:#7b8794;box-shadow:0 0 0 2px rgba(0,0,0,.25) inset;transition:background .2s,box-shadow .2s}" +
      "#ispLamp[data-s=wait] i{background:#F2B01E;box-shadow:0 0 8px #F2B01E}" +
      "#ispLamp[data-s=ok] i{background:#2EE07A;box-shadow:0 0 8px #2EE07A}" +
      "#ispLamp[data-s=ok].tick i{background:#b9ffd6;box-shadow:0 0 14px #2EE07A}" +
      "#ispLamp[data-s=err] i{background:#E0503C;box-shadow:0 0 8px #E0503C}" +
      "@media(max-width:760px){#ispLamp span{display:none}#ispLamp{padding:5px;margin-right:6px}}";
    document.head.appendChild(st);
    const lamp = document.createElement("div"); lamp.id = "ispLamp"; lamp.setAttribute("role", "status"); lamp.setAttribute("aria-live", "polite");
    lamp.innerHTML = "<i></i><span></span>"; host.insertBefore(lamp, host.firstChild);
    const set = (s, t, tip) => { lamp.dataset.s = s; lamp.querySelector("span").textContent = t; lamp.title = tip; };
    let lastN = -1, probe = 0, bridge = null;
    const paint = () => {
      if (ISP.active) {
        bridge = true;   // estava conectado: a ponte está ativa (vale depois de desconectar, fora da aba CLP)
        if (ISP.ok) { set("ok", "CLP comunicando", "Comunicação com o software do CLP ativa (porta " + ISP.cfg.port + ")"); if (ISP.n !== lastN) { lastN = ISP.n; lamp.classList.add("tick"); setTimeout(() => lamp.classList.remove("tick"), 120); } }
        else set("err", "CLP: erro", ISP.msg || "Falha na comunicação com o software do CLP");
      } else if (bridge === true) set("wait", "Ponte ativa · CLP desconectado", "A ponte está rodando. Clique em Conectar ao software do CLP na aba CLP.");
      else set("off", "CLP: ponte desligada", "A ponte de comunicação não está rodando. Use o botão Baixar e executar na aba CLP.");
    };
    // só consulta a ponte enquanto a aba CLP está aberta (evita pedir permissão de rede local a quem não usa o CLP)
    const check = () => {
      const box = document.getElementById("cfgIsp"); if (ISP.active || !box || !box.offsetParent || probe) return;
      probe = 1; post("ping").then(r => { bridge = !!(r && r.ok); }).catch(() => { bridge = false; }).then(() => { probe = 0; paint(); });
    };
    setInterval(() => { check(); paint(); }, 700); check(); paint();
  })();
})();
