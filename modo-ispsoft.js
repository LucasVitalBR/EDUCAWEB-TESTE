/* Modo CLP externo (via ponte.js). Dois tipos (cfg.tipo):
   "sim"  = simulador do software do CLP no próprio PC (Modbus ASCII na porta do driver Simulator do gerenciador de comunicação); endereços X/Y/D em octal.
   "rede" = CLP na rede por Modbus TCP, com nomes como no programa do CLP: entradas %I0.0…%I1.7 (chegam no registrador 0, que o programa copia para %IW0),
            saídas %Q0.0…%Q1.7 (lidas como coils), valores HR[1]…HR[9] (registradores do DB do servidor Modbus)
   A página faz o papel do processo: envia as entradas (boias, botões, TSH, falha do inversor, temperatura) e lê as saídas e a referência de velocidade.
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
  const EMPTY = () => ({ tipo: "sim", port: DEF.port, host: "", mport: 502, dTemp: null, dRef: null, dSp: null, dLevel: null, dSpN: null, dKp: null, dTi: null, dTd: null,
    x: Object.fromEntries(Object.keys(DEF.x).map(k => [k, { n: null, nf: false }])), y: Object.fromEntries(Object.keys(DEF.y).map(k => [k, null])) });
  const ISP = window.ISP = { active: false, busy: false, ok: false, msg: "Desconectado.", cfg: EMPTY(), t: 0, n: 0, _box: null, manualX: {} };   // começa tudo vazio: o aluno configura
  // Persistência automática: a configuração do aluno fica no sessionStorage da aba (sobrevive a recarregar/F5; some ao fechar a guia). Nada é salvo em arquivo.
  const okN = v => Number.isInteger(v) && v >= 0 && v < 16 ? v : null, okD = v => Number.isInteger(v) && v >= 0 && v < 65536 ? v : null;
  function sanitize(j) {
    const c = EMPTY(); if (!j || typeof j !== "object") return c;
    c.port = Number.isInteger(+j.port) && +j.port > 0 && +j.port < 65536 ? +j.port : DEF.port;
    c.tipo = j.tipo === "rede" ? "rede" : "sim";
    c.host = typeof j.host === "string" ? j.host.trim().slice(0, 253) : "";
    c.mport = Number.isInteger(+j.mport) && +j.mport > 0 && +j.mport < 65536 ? +j.mport : 502;
    for (const k of ["dTemp", "dRef", "dSp", "dLevel", "dSpN", "dKp", "dTi", "dTd"]) c[k] = okD(j[k]);
    for (const k in c.x) if (j.x && j.x[k]) c.x[k] = { n: okN(j.x[k].n), nf: !!j.x[k].nf };
    for (const k in c.y) if (j.y && k in j.y) c.y[k] = okN(j.y[k]);
    return c;
  }
  try { const j = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (j) ISP.cfg = sanitize(j); } catch (e) {}
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(ISP.cfg)); } catch (e) {} };
  const BASE = location.protocol !== "file:" && /^(localhost|127.0.0.1)$/.test(location.hostname) && location.port === "8765" ? "" : "http://localhost:8765";   // só quando a própria ponte serve a página (porta 8765) o endereço é relativo; página hospedada, arquivo ou outro servidor local falam com a ponte do computador do aluno
  const post = (u, b) => fetch(BASE + "/api/" + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then(r => r.json());
  const PLCo = () => window.PLC;
  // Aplica no CLP os ganhos calculados pelo auto ajuste: grava Kp × 100, Ti × 10 e Td × 10 nos registradores mapeados (o programa do CLP precisa lê-los).
  ISP.aplicarGanhos = function (kp, ti, td) {
    if (!ISP.active) return { ok: false, msg: "Conecte ao CLP primeiro (aba CLP)." };
    const c = ISP.cfg; if (c.dKp == null && c.dTi == null && c.dTd == null) {
      if (!rede()) return { ok: false, msg: "Mapeie os registradores de Kp, Ti e Td no Mapa de E/S (aba CLP) e leia-os no programa do CLP." };
      c.dKp = 6; c.dTi = 7; c.dTd = 8; save(); ISP.render();   // programa de exemplo do Siemens: HR[6], HR[7] e HR[8]
    }
    ISP.ganhos = { kp: kp, ti: ti, td: td };
    return { ok: true, msg: "Enviado ao CLP: Kp " + kp.toFixed(2) + " · Ti " + ti.toFixed(1) + " s · Td " + td.toFixed(1) + " s (registradores " + [c.dKp, c.dTi, c.dTd].map(v => v == null ? "—" : (rede() ? "HR[" + v + "]" : "D" + v)).join(", ") + ")." };
  };
  ISP.clear = () => { ISP.ganhos = null; const o = ISP.cfg; ISP.cfg = EMPTY(); for (const k of ["tipo", "port", "host", "mport"]) ISP.cfg[k] = o[k]; ISP.manualX = {}; save(); ISP.render(); };
  // nomes dos endereços conforme o tipo de CLP
  const rede = () => ISP.cfg.tipo === "rede";
  const nomeX = i => rede() ? "%I" + (i >> 3) + "." + (i & 7) : "X" + i.toString(8);
  const nomeY = i => rede() ? "%Q" + (i >> 3) + "." + (i & 7) : "Y" + i.toString(8);
  const nomeD = v => rede() ? "HR[" + v + "]" : "D" + v;
  ISP.nomeX = nomeX; ISP.nomeY = nomeY;
  const alvo = () => rede() ? "o CLP Siemens em " + (ISP.cfg.host || "?") + ":" + ISP.cfg.mport : "o ISPSoft";
  const connBody = () => rede() ? { driver: "modbus-tcp", host: ISP.cfg.host, port: ISP.cfg.mport } : { driver: "delta", port: ISP.cfg.port };
  const PONTE_ANTIGA = "a ponte instalada neste computador é antiga e não fala com CLP na rede: clique em \"Baixar e executar a comunicação com o CLP\" para atualizá-la e conecte de novo";

  ISP.connect = async function () {
    if (rede() && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(ISP.cfg.host)) { ISP.msg = "Informe o IP do CLP (ex.: 192.168.0.1)."; ISP.render(); return; }
    ISP.msg = "Conectando…"; ISP.render();
    if (rede()) { try { const p = await post("ping"); if (p.ok && !(p.drivers || []).includes("modbus-tcp")) { ISP.msg = PONTE_ANTIGA; ISP.render(); return; } } catch (e) {} }
    let r; try { r = await post("connect", connBody()); } catch (e) {
      // ponte parada: tenta iniciá-la em segundo plano pelo atalho nivelponte: (registrado por REGISTRAR-INICIO-AUTOMATICO.bat)
      ISP.msg = "Iniciando a ponte em segundo plano…"; ISP.render();
      try { const a = document.createElement("a"); a.href = "nivelponte://iniciar"; document.body.appendChild(a); a.click(); a.remove(); } catch (e2) {}
      let up = false; for (let i = 0; i < 16 && !up; i++) { await new Promise(z => setTimeout(z, 750)); try { up = (await post("ping")).ok; } catch (e3) {} }
      if (up && rede()) { try { const p = await post("ping"); if (!(p.drivers || []).includes("modbus-tcp")) { ISP.msg = PONTE_ANTIGA; ISP.render(); return; } } catch (e5) {} }
      if (up) { try { r = await post("connect", connBody()); } catch (e4) { r = { ok: false, error: "a ponte iniciou, mas não respondeu; tente de novo" }; } }
      else r = { ok: false, error: "a ponte não iniciou. Se o navegador perguntar se pode abrir o atalho, permita. Senão, abra o atalho \"Ponte do CLP\" da Área de Trabalho (ou execute o Comunicacao-CLP.cmd, botão ao lado)" };
    }
    if (!r.ok) { ISP.msg = r.error; ISP.active = false; ISP.render(); return; }
    const P = PLCo(); ISP._aoUsed = P.aoUsed; P.aoUsed = () => true;           // a referência de velocidade vem do programa do software do CLP
    P.run = true; P.firstScan = false; P.io.Y.fill(false); ISP.refVista = false;   // refVista: o programa já escreveu na referência (a partir daí 0 = velocidade mínima)
    if (window.MD && MD.demo) { const bd = document.getElementById("b3demo"); if (bd) bd.click(); else MD.toggleDemo(); }   // conectar ao CLP encerra a demonstração: só um modo manda na bomba
    ISP.active = true; ISP.ok = true; ISP.msg = rede() ? "Conectado ao CLP em " + ISP.cfg.host + ":" + ISP.cfg.mport + ". O CLP precisa estar em RUN." : "Conectado (porta " + ISP.cfg.port + "). O CLP precisa estar em RUN no software do CLP."; ISP.render();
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
    post("connect", connBody()).catch(() => {});
  }
  function reiniciarPonte() {
    if (!ISP.active || Date.now() - tPonte < 15000) return; tPonte = Date.now();
    try { const a = document.createElement("a"); a.href = "nivelponte://iniciar"; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
    setTimeout(reconectar, 2500);
  }
  // registrador da referência de velocidade: o do mapa; no Delta, com o campo vazio, vale a saída analógica D1116 (o inversor está ligado nela)
  const regRef = () => ISP.cfg.dRef != null ? ISP.cfg.dRef : (rede() ? null : 1116);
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
    if (ISP.ganhos) {   // ganhos do auto ajuste (botão "Aplicar no CLP"): Kp × 100, Ti e Td em décimos de segundo
      if (c.dKp != null) d[c.dKp] = Math.round(ISP.ganhos.kp * 100); if (c.dTi != null) d[c.dTi] = Math.round(ISP.ganhos.ti * 10); if (c.dTd != null) d[c.dTd] = Math.round(ISP.ganhos.td * 10);
    }
    if (c.dSp != null) d[c.dSp] = io.D[200] || 0;   // setpoint de temperatura vem do painel do simulador (10 = 1 °C)
    const dr = regRef();
    ISP.busy = true;
    post("xchg", { x, d, ry: 16, rd: dr == null ? [] : [dr] }).then(r => {
      ISP.busy = false; if (!ISP.active) return;
      if (!r.ok) { ISP.ok = false; ISP.msg = "Sem comunicação com " + alvo() + ", tentando reconectar… (" + r.error + ")"; ISP.render(); reconectar(); return; }
      const wasOk = ISP.ok; ISP.ok = true; ISP.n++; ISP.lastY = r.y;
      for (const k in YIDX) io.Y[YIDX[k]] = c.y[k] == null ? false : !!r.y[c.y[k]];
      io.D[1116] = dr == null ? 0 : ((r.d[dr] || 0) << 16 >> 16); if (io.D[1116] !== 0) ISP.refVista = true;   // o registrador tem sinal: -100 chega como 65436 e não pode virar 100 % (negativo = velocidade mínima)
      if (!wasOk) { ISP.msg = rede() ? "Comunicando com o CLP." : "Comunicando com o simulador."; ISP.render(); }
    }).catch(e => { ISP.busy = false; ISP.ok = false; ISP.msg = "a ponte parou de responder, tentando reiniciar…"; ISP.render(); reiniciarPonte(); });
  };

  // painel ao vivo de entradas (enviadas) e saídas (lidas) do simulador do software do CLP
  function ioPanel() {
    const led = (lbl, v) => '<span style="display:inline-block;min-width:30px;margin:1px;padding:2px 3px;border-radius:4px;text-align:center;font:11px Courier New,monospace;background:' + (v ? "#2EE07A" : "#3a4350") + ';color:' + (v ? "#000" : "#cfd6de") + '">' + lbl + '</span>';
    const sx = ISP.sentX || {}, y = ISP.lastY || [], f = window.App3D ? App3D.force : {}, forced = Object.keys(f).filter(k => f[k] != null), io = PLCo().io;
    const input = i => { const v = Object.prototype.hasOwnProperty.call(ISP.manualX, i) ? ISP.manualX[i] : !!sx[i]; return '<button type="button" data-x="' + i + '" aria-pressed="' + v + '" title="Clique para alternar ' + nomeX(i) + ' ligado/desligado" style="display:inline-block;min-width:30px;margin:1px;padding:2px 3px;border:0;border-radius:4px;text-align:center;cursor:pointer;font:11px Courier New,monospace;background:' + (v ? "#2EE07A" : "#3a4350") + ';color:' + (v ? "#000" : "#cfd6de") + '">' + nomeX(i) + '</button>'; };
    const dd = (v, nome, val) => v == null ? "" : nomeD(v) + " (" + nome + ") = " + val;
    return '<div class="small" style="margin-top:6px">Entradas enviadas ao CLP · clique para alternar</div><div>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(input).join("") + '</div>' +
      '<div class="small" style="margin-top:4px">Saídas lidas do CLP</div><div>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(i => led(nomeY(i), y[i])).join("") + '</div>' +
      '<div class="small" style="margin-top:4px;color:var(--muted)">' + [dd(ISP.cfg.dTemp, "temperatura", io.D[1111] || 0), dd(ISP.cfg.dSp, "setpoint", io.D[200] || 0), dd(regRef(), "referência da bomba", (io.D[1116] || 0) + " → " + Math.round((io.D[1116] || 0) / 40) + " %")].filter(Boolean).join(" · ") + '</div>' +
      '<div class="small" style="margin-top:4px">Dica: clique nas boias e no termostato do 3D para forçar o contato.' + (forced.length ? ' <b>Forçados: ' + forced.join(", ") + '</b> <button class="b3" id="ispRel">Soltar</button>' : "") + '</div>';
  }
  ISP.render = function (box) {
    box = box || ISP._box; if (!box) return; ISP._box = box;
    const c = ISP.cfg, on = ISP.active, dis = on ? "disabled" : "", ST = "width:46px;color:#000;background:#fff";
    const R = rede(), esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
    const sel = (g, k, v) => '<select data-g="' + g + '" data-k="' + k + '" style="color:#000;background:#fff;width:' + (R ? 92 : 78) + 'px"><option value=""' + (v == null ? " selected" : "") + '>—</option>' + Array.from({ length: 16 }, (_, i) => '<option value="' + i + '"' + (v === i ? " selected" : "") + '>' + (g === "x" ? nomeX(i) : nomeY(i)) + '</option>').join("") + '</select>';
    const dIn = (id, v, phSim, phRede) => `${R ? "HR[" : "D"}<input type="number" id="${id}" value="${v == null ? '' : v}" placeholder="${R ? phRede : phSim}" min="${R ? 1 : 0}" style="${ST};width:62px">${R ? "]" : ""}`;
    const ESC = { ispDs: "10 = 1 °C", ispDl: "0 a 2000 = 0 a 100 %", ispDn: "0 a 2000 = 0 a 100 %", ispDt: "10 = 1 °C", ispDr: "0 a 4000 = 0 a 100 %", ispDkp: "Kp × 100 (ex.: 8,48 → 848)", ispDti: "Ti × 10 (ex.: 22 s → 220)", ispDtd: "Td × 10 (0 = sem derivativo)" };   // escala aparece à direita só depois que o aluno escolhe o endereço
    const nota = (id, v) => `<span class="small" id="${id}N" style="opacity:.7;margin-left:8px">${v == null ? "" : ESC[id]}</span>`;
    const dupX = {}, dupY = {};
    for (const k in c.x) { const n = c.x[k].n; if (n != null) (dupX[n] = dupX[n] || []).push(k); }
    for (const k in c.y) { const n = c.y[k]; if (n != null) (dupY[n] = dupY[n] || []).push(k); }
    const bad = (g, n, k) => { const l = (g === "x" ? dupX : dupY)[n] || []; const o = l.filter(z => z !== k && !(g === "y" && ((z === "BOMBA" && k === "VY") || (z === "VY" && k === "BOMBA")))); return o.length ? ' <span style="color:#E0503C" title="mesmo endereço de ' + o.join(", ") + '">⚠ também em ' + o.join(", ") + '</span>' : ""; };
    const sym = nf => '<svg viewBox="0 0 36 22" width="34" height="21" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 16h9M25 16h9"/><circle cx="11" cy="16" r="1.8" fill="currentColor"/><circle cx="25" cy="16" r="1.8" fill="currentColor"/>' + (nf ? '<path d="M25 16V7h-4M11 16 21 7"/>' : '<path d="M11 16 24 6"/>') + '</g></svg>';
    const rowX = k => '<tr><td>' + LBL[k] + '</td><td>' + sel("x", k, c.x[k].n) + ' <span class="ctsel" role="group" aria-label="Tipo de contato">' +
      '<button type="button" class="' + (c.x[k].nf ? "" : "on") + '" data-ct="NA" data-k="' + k + '" title="Contato aberto (NA): X = 1 quando o dispositivo é acionado">' + sym(false) + '<b>NA</b></button>' +
      '<button type="button" class="' + (c.x[k].nf ? "on" : "") + '" data-ct="NF" data-k="' + k + '" title="Contato fechado (NF): X = 1 em repouso, vai a 0 quando acionado">' + sym(true) + '<b>NF</b></button></span>' + (c.x[k].n == null ? "" : bad("x", c.x[k].n, k)) + '</td></tr>';
    const rowY = k => `<tr><td>${LBL[k]}</td><td>${sel("y", k, c.y[k])}${c.y[k] == null ? "" : bad("y", c.y[k], k)}</td></tr>`;
    box.innerHTML = `<div class="small">Programa no ${R ? "<b>Siemens (TIA Portal)</b>, por Modbus TCP" : "<b>Delta (ISPSoft)</b>, simulador neste computador"} · <span style="color:${on ? (ISP.ok ? "#2EE07A" : "#E0503C") : "inherit"}">${esc(ISP.msg)}</span></div>
      <div class="row3"><label class="small" for="ispTipo">CLP / software</label>
      <select id="ispTipo" ${dis} title="${on ? "Desconecte para trocar" : "Escolha onde roda o programa do CLP"}" style="color:#000;background:#fff;min-width:240px;padding:3px 4px">
        <option value="sim"${R ? "" : " selected"}>Delta (ISPSoft)</option>
        <option value="rede"${R ? " selected" : ""}>Siemens (TIA Portal)</option></select></div>
      <div class="row3">${R ? `<label class="small">IP do CLP <input type="text" id="ispHost" value="${esc(c.host)}" placeholder="192.168.0.1" spellcheck="false" style="${ST};width:124px" ${dis}></label>
      <label class="small">Porta <input type="number" id="ispMport" value="${c.mport}" style="${ST};width:70px" ${dis}></label>` : `<label class="small">Porta <input type="number" id="ispPort" value="${c.port}" style="${ST};width:70px" ${dis}></label>`}
      <button class="b3 ${on ? "on" : "pri"}" id="ispBtn">${on ? "Desconectar" : R ? "Conectar ao CLP Siemens" : "Conectar ao ISPSoft"}</button>
      <a class="b3" id="ispDl-ponte" href="Comunicacao-CLP.cmd" download="Comunicacao-CLP.cmd" style="text-decoration:none;display:inline-block" title="Baixe e execute o arquivo (dois cliques): ele instala e inicia a comunicação com o CLP, sem administrador">⬇ Baixar e executar a comunicação com o CLP</a></div>
      ${R ? `<div class="ispbox"><div class="small"><b>Como preparar o programa no TIA Portal</b></div><div class="small" style="margin-top:4px;opacity:.8">Bloco servidor Modbus TCP (porta 502) com os registradores num DB <b>"Bancada"</b> com <b>HR</b> = Array[0..9] of Word. <b>Rede 1 do programa principal: MOVE "Bancada".HR[0] → %IW0</b>; depois disso o programa usa as entradas %I0.0…%I1.7 normalmente. As saídas %Q0.0…%Q1.7 são lidas pela bancada; nível, temperatura e setpoints ficam em "Bancada".HR[1]…HR[9]. O computador e o CLP precisam estar na mesma rede.</div></div>` : ""}
      <div class="ispbox"><div class="small"><b>Mapa de E/S</b>: escolha o endereço de cada sinal (— = a página não usa). ${R ? "Entradas: %I0.0–%I1.7; saídas: %Q0.0–%Q1.7; valores: HR[1]–HR[9] do DB Bancada." : "Endereços em octal, como no CLP: X0–X7, X10–X17."} Em cada entrada escolha o contato ligado ao CLP: <b>NA</b> (1 quando acionado) ou <b>NF</b> (1 em repouso). Boias: acionada = boia levantada. Pode mudar com o CLP conectado.</div>
      <table class="t3">${Object.keys(DEF.x).map(rowX).join("")}${Object.keys(DEF.y).map(rowY).join("")}
      <tr><td>Setpoint de temperatura</td><td>${dIn("ispDs", c.dSp, 200, 4)}${nota("ispDs", c.dSp)}</td></tr>
      <tr><td>Nível atual</td><td>${dIn("ispDl", c.dLevel, 1110, 1)}${nota("ispDl", c.dLevel)}</td></tr>
      <tr><td>Setpoint de nível</td><td>${dIn("ispDn", c.dSpN, 201, 3)}${nota("ispDn", c.dSpN)}</td></tr>
      <tr><td>Temperatura atual</td><td>${dIn("ispDt", c.dTemp, 1111, 2)}${nota("ispDt", c.dTemp)}</td></tr>
      <tr><td>Referência de velocidade da bomba</td><td>${dIn("ispDr", c.dRef, 1116, 5)}${nota("ispDr", c.dRef)}</td></tr>
      <tr><td>Ganho Kp (do auto ajuste)</td><td>${dIn("ispDkp", c.dKp, 210, 6)}${nota("ispDkp", c.dKp)}</td></tr>
      <tr><td>Tempo integral Ti (do auto ajuste)</td><td>${dIn("ispDti", c.dTi, 211, 7)}${nota("ispDti", c.dTi)}</td></tr>
      <tr><td>Tempo derivativo Td (do auto ajuste)</td><td>${dIn("ispDtd", c.dTd, 212, 8)}${nota("ispDtd", c.dTd)}</td></tr></table>
      <button class="b3" id="ispClr">Limpar tudo</button></div>
      ${on ? ioPanel() : ""}`;
    box.querySelectorAll("button[data-x]").forEach(b => b.onclick = () => { const n = +b.dataset.x, current = Object.prototype.hasOwnProperty.call(ISP.manualX, n) ? ISP.manualX[n] : !!(ISP.sentX && ISP.sentX[n]); ISP.manualX[n] = !current; ISP.render(); });
    const rel = box.querySelector("#ispRel"); if (rel) rel.onclick = () => { App3D.releaseForce(); ISP.render(); };
    box.querySelector("#ispBtn").onclick = () => on ? ISP.disconnect() : ISP.connect();
    box.querySelector("#ispClr").onclick = () => ISP.clear();
    box.querySelectorAll("select[data-k]").forEach(i => i.onchange = e => { const v = e.target.value === "" ? null : +e.target.value; if (i.dataset.g === "x") c.x[i.dataset.k].n = v; else c.y[i.dataset.k] = v; save(); ISP.render(); });
    box.querySelectorAll("button[data-ct]").forEach(b => b.onclick = () => { c.x[b.dataset.k].nf = b.dataset.ct === "NF"; save(); ISP.render(); });
    if (!on) {
      box.querySelector("#ispTipo").onchange = e => { c.tipo = e.target.value === "rede" ? "rede" : "sim"; ISP.msg = "Desconectado."; save(); ISP.render(); if (window.App3D) App3D.refreshHud(); };
      const ip = box.querySelector("#ispPort"); if (ip) ip.onchange = e => { c.port = +e.target.value || DEF.port; save(); };
      const ih = box.querySelector("#ispHost"); if (ih) ih.oninput = ih.onchange = e => { c.host = e.target.value.trim().slice(0, 253); save(); };
      const im = box.querySelector("#ispMport"); if (im) im.onchange = e => { const v = Math.floor(+e.target.value); c.mport = v > 0 && v < 65536 ? v : 502; save(); };
    }
    // endereços D/R editáveis também com o CLP conectado: a troca de dados os lê a cada ciclo; na rede o R0 é das entradas (mínimo R1)
    const dVal = e => e.target.value === "" ? null : Math.min(65535, Math.max(R ? 1 : 0, Math.floor(+e.target.value) || 0));
    for (const [id, k] of [["ispDs", "dSp"], ["ispDl", "dLevel"], ["ispDn", "dSpN"], ["ispDt", "dTemp"], ["ispDr", "dRef"], ["ispDkp", "dKp"], ["ispDti", "dTi"], ["ispDtd", "dTd"]])
      for (const ev of ["input", "change"]) box.querySelector("#" + id)["on" + ev] = e => { c[k] = dVal(e); save(); const nt = box.querySelector("#" + id + "N"); if (nt) nt.textContent = c[k] == null ? "" : ESC[id]; };   // vale ao digitar, sem depender de sair do campo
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
        if (ISP.ok) { set("ok", "CLP comunicando", "Comunicação ativa com " + alvo() + (rede() ? "" : " (porta " + ISP.cfg.port + ")")); if (ISP.n !== lastN) { lastN = ISP.n; lamp.classList.add("tick"); setTimeout(() => lamp.classList.remove("tick"), 120); } }
        else set("err", "CLP: erro", ISP.msg || "Falha na comunicação com " + alvo());
      } else if (bridge === true) set("wait", "Ponte ativa · CLP desconectado", "A ponte está rodando. Clique em " + (rede() ? "Conectar ao CLP Siemens" : "Conectar ao ISPSoft") + " na aba CLP.");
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
