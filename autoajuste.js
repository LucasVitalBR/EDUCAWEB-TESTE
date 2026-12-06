/* Auto ajuste do PID (aba CLP). Roda um teste de degrau na planta da bancada (mesma física do app-3d.js, sem ruído),
   identifica o atraso e a taxa de subida do nível e calcula Kp, Ti e Td por três métodos. Não depende do CLP:
   o aluno digita os valores no PID do CLP dele (Delta, Siemens ou qualquer outro).
   Se a física do app-3d.js mudar (vazão máxima, atraso, inércia, dreno), atualize PLANTA abaixo. */
(function () {
  "use strict";
  const PLANTA = { qMax: 30, atrasoS: 2.5, tauBomba: 2, tauDreno: 4, rampaInv: 10, drenoMax: 20, ganhoNivel: 100 / 60 / 300 * 6 * 5 };   // %/s por L/min (a simulação do nível roda com o tempo 5 vezes acelerado)
  const DT = 0.1, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (v, d) => (isFinite(v) ? v.toFixed(d).replace(".", ",") : "—");

  // Planta: bomba (u, 0..100 %) → vazão com inércia e atraso → tanque (integrador) com dreno em raiz do nível.
  function criarPlanta(nivel0, drenoPct) {
    const saidaEq = PLANTA.drenoMax * drenoPct / 100 * Math.sqrt(nivel0 / 100);
    const u0 = clamp(saidaEq / PLANTA.qMax * 100, 0, 100), q0 = PLANTA.qMax * u0 / 100;
    const nBuf = Math.round(PLANTA.atrasoS / DT);
    const P = { L: nivel0, qlag: q0, buf: new Array(nBuf).fill(q0), out: saidaEq, u0, uR: u0,
      passo(u) {
        P.uR += clamp(clamp(u, 0, 100) - P.uR, -PLANTA.rampaInv * DT, PLANTA.rampaInv * DT);   // rampa do inversor (10 s de 0 a 100 %)
        P.qlag += (PLANTA.qMax * P.uR / 100 - P.qlag) * Math.min(1, DT / PLANTA.tauBomba);
        P.buf.push(P.qlag); const qd = P.buf.shift();
        const alvo = PLANTA.drenoMax * drenoPct / 100 * Math.sqrt(Math.max(P.L, 0) / 100);
        P.out += (alvo - P.out) * Math.min(1, DT / PLANTA.tauDreno);
        P.L = clamp(P.L + (qd - P.out) * PLANTA.ganhoNivel * DT, 0, 100);
        return P.L; } };
    return P;
  }

  // Teste em malha aberta: degrau na bomba a partir do ponto de equilíbrio; mede a taxa máxima de subida e o atraso aparente (tangente).
  function ensaio(nivel, drenoPct, degrau, duracao) {
    const P = criarPlanta(nivel, drenoPct), t = [], y = [], u = [];
    const n = Math.round(duracao / DT), tDeg = 10;   // 10 s de linha de base antes do degrau
    for (let i = 0; i <= n; i++) { const tt = i * DT, uu = P.u0 + (tt >= tDeg ? degrau : 0); t.push(tt); u.push(uu); y.push(P.L); P.passo(uu); }
    const y0 = y[0], w = Math.round(4 / DT); let rMax = 0, iMax = 0;
    for (let i = Math.round(tDeg / DT); i + w < y.length; i++) { const r = (y[i + w] - y[i]) / (w * DT); if (r > rMax) { rMax = r; iMax = i + Math.round(w / 2); } }
    const tTan = t[iMax] - (y[iMax] - y0) / rMax, atraso = Math.max(0.5, tTan - tDeg);
    return { t, y, u, tDeg, y0, rMax, iMax, atraso, taxa: rMax / degrau, P0: { u0: P.u0 }, nivel, drenoPct, degrau };
  }

  // Regras de sintonia a partir da taxa R (%/s por %) e do atraso L (s) — processo integrador com atraso (SIMC com constante de tempo de malha fechada = L).
  function metodos(R, L) {
    const RL = R * L;
    return [
      { id: "zn-pid", nome: "Ziegler-Nichols PID", obs: "Rápido, mas costuma passar bastante do setpoint (overshoot alto).", kp: 1.2 / RL, ti: 2 * L, td: 0.5 * L },
      { id: "zn-pi", nome: "Ziegler-Nichols PI", obs: "Um pouco mais calmo, ainda com overshoot visível.", kp: 0.9 / RL, ti: 3.33 * L, td: 0 },
      { id: "lambda", nome: "Moderado (SIMC)", obs: "Mais lento, porém suave: pouco ou nenhum overshoot.", kp: 1 / (2 * RL), ti: 8 * L, td: 0 } ];
  }

  // Previsão: PID ideal (ISA) em malha fechada na mesma planta, degrau de +10 pontos no setpoint.
  function malhaFechada(nivel, drenoPct, kp, ti, td, dur, degrauSp) {
    const P = criarPlanta(nivel, drenoPct), dSp = degrauSp || 10, sp = nivel + dSp, N = Math.round(dur / DT), t = [], y = [];
    let integ = P.u0 / (kp || 1), ePrev = 0, uF = P.u0;
    for (let i = 0; i <= N; i++) {
      const e = sp - P.L, d = td > 0 ? (e - ePrev) / DT : 0; ePrev = e;
      let u = kp * (e + (ti > 0 ? integ / ti : 0) + td * d);
      const uSat = clamp(u, 0, 100);
      if (uSat === u || (u > 100 && e < 0) || (u < 0 && e > 0)) integ += e * DT;   // anti-windup: só integra fora da saturação ou se o erro desfaz a saturação
      uF = uSat; t.push(i * DT); y.push(P.L); P.passo(uF);
    }
    const pico = Math.max.apply(null, y), over = Math.max(0, (pico - sp) / dSp * 100);
    let tSub = null; for (let i = 0; i < y.length; i++) if (y[i] >= nivel + 0.9 * dSp) { tSub = t[i]; break; }
    let tAcom = null; for (let i = y.length - 1; i >= 0; i--) if (Math.abs(y[i] - sp) > 0.5) { tAcom = t[Math.min(i + 1, t.length - 1)]; break; }
    return { t, y, sp, over, tSub, tAcom };
  }

  function desenhar(cv, series, opt) {
    const g = cv.getContext("2d"), W = cv.width = cv.clientWidth * (window.devicePixelRatio || 1), H = cv.height = cv.clientHeight * (window.devicePixelRatio || 1);
    const k = W / cv.clientWidth, ml = 46 * k, mb = 24 * k, mt = 10 * k, mr = 10 * k;
    g.clearRect(0, 0, W, H); g.font = (11 * k) + "px system-ui,sans-serif";
    let xs = [], ys = []; series.forEach(s => { xs = xs.concat(s.x); ys = ys.concat(s.y); });
    const x0 = 0, x1 = Math.max.apply(null, xs), y0 = opt.ymin != null ? opt.ymin : Math.min.apply(null, ys), y1 = opt.ymax != null ? opt.ymax : Math.max.apply(null, ys);
    const X = v => ml + (v - x0) / (x1 - x0 || 1) * (W - ml - mr), Y = v => H - mb - (v - y0) / (y1 - y0 || 1) * (H - mb - mt);
    g.strokeStyle = "rgba(255,255,255,.12)"; g.fillStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4, yy = Y(v); g.beginPath(); g.moveTo(ml, yy); g.lineTo(W - mr, yy); g.stroke(); g.fillText(fmt(v, 0) + " %", 4 * k, yy + 4 * k); }
    for (let i = 0; i <= 5; i++) { const v = x0 + (x1 - x0) * i / 5; g.fillText(fmt(v, 0) + " s", X(v) - 10 * k, H - 6 * k); }
    series.forEach(s => { g.beginPath(); g.strokeStyle = s.cor; g.lineWidth = (s.larg || 2) * k; g.setLineDash(s.trac ? [6 * k, 5 * k] : []);
      s.x.forEach((v, i) => { const px = X(v), py = Y(s.y[i]); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); });
    g.setLineDash([]);
  }

  function montar() {
    const page = document.querySelector("#v-clpcfg .clppage"); if (!page || document.getElementById("cardAuto")) return;
    const card = document.createElement("div"); card.className = "clpcard"; card.id = "cardAuto";
    card.innerHTML = `<div class="hh">Auto ajuste do PID</div>
      <p class="small">A bancada faz um <b>teste de degrau</b> na bomba (sem usar o seu CLP), mede o atraso e a rapidez com que o nível sobe e calcula <b>Kp, Ti e Td</b> sugeridos. Digite os valores no PID do seu CLP (Delta, Siemens ou outro) e compare a curva na aba Bancada 3D. Cada método dá uma curva diferente: o aluno escolhe e aprende o que cada parâmetro faz.</p>
      <div class="row3" style="gap:10px;flex-wrap:wrap;margin:8px 0">
        <label class="small">Nível de operação <input id="aaNivel" type="number" min="20" max="80" step="5" value="50" style="width:64px;color:#000;background:#fff;padding:3px 4px"> %</label>
        <label class="small">Abertura do dreno <input id="aaDreno" type="number" min="10" max="100" step="5" value="30" style="width:64px;color:#000;background:#fff;padding:3px 4px"> %</label>
        <label class="small">Degrau na bomba <input id="aaDegrau" type="number" min="5" max="30" step="5" value="10" style="width:64px;color:#000;background:#fff;padding:3px 4px"> %</label>
        <button class="b3" id="aaRodar" type="button">Executar auto ajuste</button>
      </div>
      <div id="aaSaida" class="small" style="display:none">
        <div id="aaModelo" style="margin:6px 0"></div>
        <canvas id="aaTeste" style="width:100%;height:220px;display:block;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
        <div class="small" style="margin:10px 0 4px"><b>Valores sugeridos</b> (clique em uma linha para ver a curva prevista com aquele ajuste):</div>
        <table class="t3" id="aaTab" style="width:100%"><thead><tr><th>Método</th><th>Kp</th><th>Ti (s)</th><th>Td (s)</th><th>Overshoot previsto</th><th>Tempo de subida</th></tr></thead><tbody></tbody></table>
        <div id="aaObs" style="margin:6px 0"></div>
        <canvas id="aaPrev" style="width:100%;height:220px;display:block;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
        <p class="small" style="opacity:.8;margin-top:8px">Kp = ganho (% de saída por % de erro), Ti = tempo integral, Td = tempo derivativo. A previsão usa um PID ideal na planta sem ruído; no CLP real aparecem também o ruído e as variações da vazão, então espere uma curva um pouco pior.</p>
      </div>`;
    page.appendChild(card);
    const $ = id => document.getElementById(id);
    $("aaRodar").onclick = () => {
      const nivel = clamp(+$("aaNivel").value || 50, 20, 80), dreno = clamp(+$("aaDreno").value || 30, 10, 100), degrau = clamp(+$("aaDegrau").value || 10, 5, 30);
      const e = ensaio(nivel, dreno, degrau, 150), ms = metodos(e.taxa, e.atraso);
      $("aaSaida").style.display = "block";
      $("aaModelo").innerHTML = `Resultado do ensaio: o nível subiu <b>${fmt(e.rMax, 2)} %/s</b> para um degrau de ${degrau} % na bomba, com <b>atraso aparente de ${fmt(e.atraso, 1)} s</b> (transporte na tubulação + inércia da vazão). Taxa R = ${fmt(e.taxa, 3)} %/s por %.`;
      const tan = { x: [e.tDeg + e.atraso, e.tDeg + e.atraso + 40], y: [e.y0, e.y0 + e.rMax * 40], cor: "#E0A458", trac: true, larg: 1.5 };
      desenhar($("aaTeste"), [{ x: e.t, y: e.y, cor: "#4FA8F0" }, tan], { ymin: e.y0 - 1, ymax: Math.max.apply(null, e.y) + 1 });
      const tb = $("aaTab").querySelector("tbody"); tb.innerHTML = "";
      ms.forEach((m, i) => { m.sim = malhaFechada(nivel, dreno, m.kp, m.ti, m.td, 260);
        const tr = document.createElement("tr"); tr.style.cursor = "pointer";
        tr.innerHTML = `<td><b>${m.nome}</b></td><td>${fmt(m.kp, 2)}</td><td>${fmt(m.ti, 1)}</td><td>${m.td ? fmt(m.td, 1) : "0"}</td><td>${fmt(m.sim.over, 0)} %</td><td>${m.sim.tSub == null ? "—" : fmt(m.sim.tSub, 0) + " s"}</td>`;
        tr.onclick = () => mostrar(m, nivel, dreno); tb.appendChild(tr); });
      mostrar(ms[1], nivel, dreno);
    };
    function mostrar(m, nivel, dreno) {
      $("aaObs").innerHTML = `<b>${m.nome}</b>: Kp = ${fmt(m.kp, 2)} · Ti = ${fmt(m.ti, 1)} s · Td = ${m.td ? fmt(m.td, 1) : "0"} s. ${m.obs}`;
      const s = m.sim;
      desenhar($("aaPrev"), [{ x: s.t, y: s.y, cor: "#4FA8F0" }, { x: [0, s.t[s.t.length - 1]], y: [s.sp, s.sp], cor: "#FFFFFF", trac: true, larg: 1.5 }], { ymin: nivel - 2, ymax: Math.max(nivel + 14, Math.max.apply(null, s.y) + 1) });
    }
  }

  window.AutoAjuste = { montar, ensaio, metodos, malhaFechada, PLANTA };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar); else montar();
})();
