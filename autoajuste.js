/* Auto ajuste do PID (aba CLP). Roda um teste de degrau na planta da bancada (mesma física do app-3d.js, sem ruído),
   identifica o atraso e a taxa de subida do nível e calcula Kp, Ti e Td por três métodos. Não depende do CLP:
   o aluno digita os valores no PID do CLP dele (Delta, Siemens ou qualquer outro).
   Se a física do app-3d.js mudar (vazão máxima, atraso, inércia, dreno), atualize PLANTA abaixo. */
(function () {
  "use strict";
  const PLANTA = { qMax: 16, atrasoS: 2.5, tauBomba: 2, tauDreno: 4, rampaInv: 100 / 3, drenoMax: 20, ganhoNivel: 100 / 60 / 300 * 6 * 5 };   // %/s por L/min (a simulação do nível roda com o tempo 5 vezes acelerado)
  const DT = 0.1, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (v, d) => (isFinite(v) ? v.toFixed(d).replace(".", ",") : "—");

  // Planta: bomba (u, 0..100 %) → vazão com inércia e atraso → tanque (integrador) com dreno em raiz do nível.
  function criarPlanta(nivel0, drenoPct) {
    const saidaEq = PLANTA.drenoMax * drenoPct / 100 * Math.sqrt(nivel0 / 100);
    const u0 = clamp(saidaEq / PLANTA.qMax * 100, 0, 100), q0 = PLANTA.qMax * u0 / 100;
    const nBuf = Math.round(PLANTA.atrasoS / DT);
    const P = { L: nivel0, qlag: q0, buf: new Array(nBuf).fill(q0), out: saidaEq, u0, uR: u0,
      passo(u) {
        P.uR += clamp(clamp(u, 0, 100) - P.uR, -PLANTA.rampaInv * DT, PLANTA.rampaInv * DT);   // rampa do inversor (3 s de 0 a 100 %)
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
    let integ = ti > 0 ? P.u0 / (kp || 1) * ti : 0, ePrev = 0, uF = P.u0;   // integral já em regime: a saída parte do valor de equilíbrio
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
    const leg = series.filter(q => q.nome); if (leg.length) {   // legenda: traço com a cor da série + nome
      g.font = (11.5 * k) + "px system-ui,sans-serif"; const larg = leg.map(q => 30 * k + g.measureText(q.nome).width + 14 * k), tot = larg.reduce((a, b) => a + b, 0);
      let lx = W - mr - tot - 4 * k; const ly = mt + 4 * k; g.fillStyle = "rgba(11,22,36,.82)"; g.fillRect(lx - 6 * k, ly - 2 * k, tot + 8 * k, 20 * k);
      leg.forEach((q, i) => { g.beginPath(); g.strokeStyle = q.cor; g.lineWidth = 2.5 * k; g.setLineDash(q.trac ? [5 * k, 4 * k] : []); g.moveTo(lx, ly + 8 * k); g.lineTo(lx + 20 * k, ly + 8 * k); g.stroke(); g.setLineDash([]); g.fillStyle = "rgba(255,255,255,.9)"; g.fillText(q.nome, lx + 25 * k, ly + 12 * k); lx += larg[i]; });
    }
  }

  // ---------- ensaio ao vivo na planta da bancada (a bancada assume a bomba por alguns segundos, como o pré-ajuste do TIA) ----------
  function suavizar(y, w) { return y.map((_, i) => { let a = Math.max(0, i - w), b = Math.min(y.length - 1, i + w), s = 0; for (let k = a; k <= b; k++) s += y[k]; return s / (b - a + 1); }); }
  function regressao(t, y) { const n = t.length; let st = 0, sy = 0, stt = 0, sty = 0; for (let i = 0; i < n; i++) { st += t[i]; sy += y[i]; stt += t[i] * t[i]; sty += t[i] * y[i]; } const d = n * stt - st * st; return d ? (n * sty - st * sy) / d : 0; }

  // Identifica R (%/s por %) e o atraso L (s): ajusta por mínimos quadrados o modelo "integrador com atraso + deriva" a toda a resposta ao degrau,
  // y = y0 + a·(t − tStep) + R·deg·max(0, t − tStep − L). A deriva `a` absorve as variações lentas da vazão, que são parte da planta.
  function identificar(t, y, tStep, r0, deg) {
    const i0 = t.findIndex(v => v >= tStep); if (i0 < 4 || t.length - i0 < 20) return null;
    const ini = t.findIndex(v => v >= tStep - 8), base = y.slice(ini, i0), y0 = base.reduce((p, c) => p + c, 0) / base.length;
    let melhor = null;
    for (let L = 0.5; L <= 20; L += 0.25) {
      let s11 = 0, s12 = 0, s22 = 0, b1 = 0, b2 = 0;
      for (let i = ini; i < t.length; i++) { const x = t[i] - tStep, f = Math.max(0, x - L) * deg, e = y[i] - y0; s11 += x * x; s12 += x * f; s22 += f * f; b1 += x * e; b2 += f * e; }
      const d = s11 * s22 - s12 * s12; if (Math.abs(d) < 1e-9) continue;
      const a = (b1 * s22 - b2 * s12) / d, R = (b2 * s11 - b1 * s12) / d; if (R <= 0) continue;
      let sse = 0; for (let i = ini; i < t.length; i++) { const x = t[i] - tStep, e = y[i] - y0 - a * x - R * deg * Math.max(0, x - L); sse += e * e; }
      if (!melhor || sse < melhor.sse) melhor = { sse, L, R, a };
    }
    if (!melhor || melhor.R * deg < 0.02) return null;
    return { rMax: melhor.R * deg, atraso: melhor.L, taxa: melhor.R, y0, tDeg: tStep, deriva: melhor.a };
  }

  function montar() {
    const page = document.querySelector("#v-clpcfg .clppage"); if (!page || document.getElementById("cardAuto")) return;
    const card = document.createElement("div"); card.className = "clpcard"; card.id = "cardAuto";
    const inp = "width:64px;color:#000;background:#fff;padding:3px 4px";
    card.innerHTML = `<div class="hh">Auto ajuste do PID</div>
      <p class="small" id="aaTipo" style="margin:4px 0 8px"></p>
      <p class="small">Como o pré-ajuste do TIA Portal: a bancada <b>assume a bomba por alguns segundos</b> (o seu CLP fica sem comando), leva o nível ao ponto de operação, aplica um <b>degrau na velocidade</b> e mede o atraso e a rapidez com que o nível sobe. Daí calcula <b>Kp, Ti e Td</b> sugeridos. Digite os valores no PID do seu CLP (qualquer marca) e compare a curva na aba Bancada 3D. Precisa de um <b>inversor selecionado</b> na bancada.</p>
      <div class="row3" style="gap:10px;flex-wrap:wrap;margin:8px 0">
        <label class="small">Nível de operação <input id="aaNivel" type="number" min="20" max="70" step="5" value="50" style="${inp}"> %</label>
        <label class="small">Abertura do dreno <input id="aaDreno" type="number" min="10" max="100" step="5" value="60" style="${inp}"> %</label>
        <label class="small">Degrau na bomba <input id="aaDegrau" type="number" min="5" max="30" step="5" value="15" style="${inp}"> %</label>
        <button class="b3" id="aaRodar" type="button">Executar auto ajuste</button>
        <button class="b3" id="aaCancelar" type="button" style="display:none">Cancelar</button>
      </div>
      <div id="aaFase" class="small" style="margin:4px 0;min-height:18px"></div>
      <canvas id="aaTeste" style="width:100%;height:220px;display:none;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
      <div id="aaSaida" class="small" style="display:none">
        <div id="aaModelo" style="margin:6px 0"></div>
        <div class="small" style="margin:10px 0;padding:8px 10px;border-radius:8px;background:rgba(238,122,16,.15);border-left:4px solid #EE7A10"><b>Próximo passo:</b> o auto ajuste só calcula. <b>Nada mudou no seu CLP.</b> Digite Kp, Ti e Td da linha escolhida no PID do seu CLP (no TIA: PID_Nivel → Configuração → Parâmetros do PID → entrada manual), carregue o programa e depois mude o setpoint para ver a diferença na curva.</div>
        <div class="small" style="margin:10px 0 4px"><b>Valores sugeridos</b> (clique em uma linha para ver a curva prevista com aquele ajuste):</div>
        <table class="t3" id="aaTab" style="width:100%"><thead><tr><th>Método</th><th>Kp</th><th>Ti (s)</th><th>Td (s)</th><th>Overshoot previsto</th><th>Tempo de subida</th></tr></thead><tbody></tbody></table>
        <div id="aaObs" style="margin:6px 0"></div>
        <canvas id="aaPrev" style="width:100%;height:220px;display:block;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
        <div id="aaConv" style="margin-top:10px"></div>
        <p class="small" style="opacity:.8;margin-top:8px">Kp = ganho (% de saída por % de erro), Ti = tempo integral, Td = tempo derivativo. A previsão usa um PID ideal na planta sem ruído; no CLP real aparecem também o ruído e as variações da vazão, então espere uma curva um pouco pior. Os métodos são só um ponto de partida: o ajuste fino é seu.</p>
      </div>`;
    page.appendChild(card);
    const $ = id => document.getElementById(id), B = () => window.App3D;
    let exec = null, sel = null;

    // indicador do tipo de controle (só informativo: lê a referência de velocidade que o CLP escreve)
    const tipoMsg = { sem: "Controle detectado: aguardando o CLP (coloque em RUN e ligue a bomba).", parada: "Controle detectado: bomba parada. Ligue o processo para identificar.",
      onoff: r => `Controle detectado: <b>liga/desliga</b> (referência fixa em ${r} %). O auto ajuste serve para controle analógico/PID.`,
      analogico: r => `Controle detectado: <b>analógico</b> (referência variando de ${r} %). Parece PID: o auto ajuste serve para você.` };
    setInterval(() => { const el = $("aaTipo"); if (!el || !B() || !B().tipoControle) return; if (exec) { el.innerHTML = "Ensaio em andamento: a bancada está comandando a bomba."; return; }
      const t = B().tipoControle(), m = tipoMsg[t.tipo]; el.innerHTML = typeof m === "function" ? m(t.ref) : m; }, 1000);

    function fim(msg) { if (B()) B().ensaioBomba(null); if (exec) clearInterval(exec.timer); exec = null; $("aaRodar").style.display = ""; $("aaCancelar").style.display = "none"; if (msg) $("aaFase").innerHTML = msg; }
    $("aaCancelar").onclick = () => fim("Ensaio cancelado. A bomba voltou ao comando do CLP.");

    $("aaRodar").onclick = () => {
      if (exec || !B()) return;
      const nivel = clamp(+$("aaNivel").value || 50, 20, 70), dreno = clamp(+$("aaDreno").value || 60, 10, 100), degrau = clamp(+$("aaDegrau").value || 10, 5, 30);
      const pr = B().ensaioPronto(); if (!pr.ok) { $("aaFase").innerHTML = `<span style="color:#FF8A7A">${pr.motivo}</span>`; return; }
      const eq = PLANTA.drenoMax * dreno / 100 * Math.sqrt(nivel / 100) / PLANTA.qMax * 100;
      if (eq > 90) { $("aaFase").innerHTML = `<span style="color:#FF8A7A">Com o dreno em ${dreno} % a bomba não segura o nível de ${nivel} %: diminua o dreno ou o nível.</span>`; return; }
      B().setDrain(true, dreno);
      const E = exec = { t0: performance.now(), t: [], y: [], u: [], fase: "subir", uSub: 0, estavel: 0, us: [], tFase: 0, u0: eq, tStep: 0, nivel, dreno, degrau, uAt: eq };
      $("aaRodar").style.display = "none"; $("aaCancelar").style.display = ""; $("aaSaida").style.display = "none"; $("aaTeste").style.display = "block";
      E.timer = setInterval(() => {
        const t = (performance.now() - E.t0) / 1000, y = B().plant().L; let u = E.uAt;
        if (E.fase === "subir") {
          u = clamp(eq + 5 * (nivel - y), 0, 100);
          if (Math.abs(y - nivel) < 1.5) { E.estavel += 0.1; E.us.push(u); } else { E.estavel = 0; E.us = []; }
          $("aaFase").textContent = `1/3 · Levando o nível a ${nivel} % (agora ${fmt(y, 1)} %)…`;
          if (E.estavel >= 10) { E.u0 = E.us.reduce((a, b) => a + b, 0) / E.us.length; E.fase = "base"; E.tFase = t; }
          else if (t > 200) return fim(`<span style="color:#FF8A7A">Não consegui estabilizar o nível em ${nivel} %. Confira a bancada (registros abertos, bomba) e tente de novo.</span>`);
        } else if (E.fase === "base") {
          u = E.u0; $("aaFase").textContent = `2/3 · Medindo a linha de base (${fmt(12 - (t - E.tFase), 0)} s)…`;
          if (t - E.tFase >= 12) { const idx = E.t.map((v, i) => i).filter(i => E.t[i] >= t - 8); E.r0 = regressao(idx.map(i => E.t[i]), idx.map(i => E.y[i])); E.tStep = t; E.fase = "degrau"; }
        } else {
          u = Math.min(100, E.u0 + degrau); E.degReal = u - E.u0; const dt = t - E.tStep;
          $("aaFase").textContent = `3/3 · Degrau de +${fmt(E.degReal, 0)} % na bomba… nível ${fmt(y, 1)} %`;
          if ((dt >= 45) || (dt >= 18 && y > Math.min(nivel + 18, 76)) || y > 78) { E.t.push(t); E.y.push(y); E.u.push(u); return concluir(E); }
        }
        E.uAt = u; B().ensaioBomba(u); E.t.push(t); E.y.push(y); E.u.push(u);
        desenhar($("aaTeste"), [{ x: E.t, y: E.y, cor: "#4FA8F0", nome: "Nível (%)" }, { x: E.t, y: E.u, cor: "#E0A458", nome: "Bomba (%)" }, { x: [0, Math.max(30, t)], y: [nivel, nivel], cor: "rgba(255,255,255,.5)", trac: true, larg: 1, nome: "Nível de operação" }], { ymin: 0, ymax: 100 });
      }, 100);
    };

    function concluir(E) {
      fim(""); const id = identificar(E.t, E.y, E.tStep, E.r0 || 0, E.degReal);
      if (!id) return void ($("aaFase").innerHTML = `<span style="color:#FF8A7A">O nível quase não reagiu ao degrau. Aumente o degrau ou confira o inversor e a bomba.</span>`);
      $("aaFase").innerHTML = `Ensaio concluído. A bomba voltou ao comando do CLP. `;
      desenhar($("aaTeste"), [{ x: E.t, y: E.y, cor: "#4FA8F0", nome: "Nível (%)" }, { x: E.t, y: E.u, cor: "#E0A458", nome: "Bomba (%)" }], { ymin: 0, ymax: 100 });
      const ms = metodos(id.taxa, id.atraso); $("aaSaida").style.display = "block";
      $("aaModelo").innerHTML = `Resultado do ensaio (nível ${E.nivel} %, dreno ${E.dreno} %): o nível subiu <b>${fmt(id.rMax, 2)} %/s</b> para um degrau de ${fmt(E.degReal, 0)} % na bomba, com <b>atraso aparente de ${fmt(id.atraso, 1)} s</b> (transporte na tubulação + inércia da vazão e rampa do inversor). Taxa R = ${fmt(id.taxa, 3)} %/s por %.`;
      const tb = $("aaTab").querySelector("tbody"); tb.innerHTML = "";
      ms.forEach(m => { m.sim = malhaFechada(E.nivel, E.dreno, m.kp, m.ti, m.td, 260);
        const tr = document.createElement("tr"); tr.style.cursor = "pointer";
        tr.innerHTML = `<td><b>${m.nome}</b></td><td>${fmt(m.kp, 2)}</td><td>${fmt(m.ti, 1)}</td><td>${m.td ? fmt(m.td, 1) : "0"}</td><td>${fmt(m.sim.over, 0)} %</td><td>${m.sim.tSub == null ? "—" : fmt(m.sim.tSub, 0) + " s"}</td>`;
        tr.onclick = () => mostrar(m, E.nivel); tb.appendChild(tr); });
      mostrar(ms[1], E.nivel);
    }

    function mostrar(m, nivel) {
      sel = m;
      $("aaObs").innerHTML = `<b>${m.nome}</b>: Kp = ${fmt(m.kp, 2)} · Ti = ${fmt(m.ti, 1)} s · Td = ${m.td ? fmt(m.td, 1) : "0"} s. ${m.obs}`;
      const s = m.sim;
      desenhar($("aaPrev"), [{ x: s.t, y: s.y, cor: "#4FA8F0", nome: "Nível previsto (%)" }, { x: [0, s.t[s.t.length - 1]], y: [s.sp, s.sp], cor: "#FFFFFF", trac: true, larg: 1.5, nome: "Setpoint" }], { ymin: nivel - 2, ymax: Math.max(nivel + 14, Math.max.apply(null, s.y) + 1) });
      conversao(m);
    }

    // o mesmo ajuste nas unidades que cada CLP costuma pedir (confira sempre no manual da instrução PID do seu CLP)
    function conversao(m) {
      const ti = m.ti, kp = m.kp, td = m.td, c = (v, d) => fmt(v, d);
      $("aaConv").innerHTML = `<details><summary class="small" style="cursor:pointer"><b>Converter para o seu CLP</b> (unidades)</summary>
        <table class="t3" style="width:100%;margin-top:6px"><thead><tr><th>Se o seu CLP pede…</th><th>Valor</th></tr></thead><tbody>
          <tr><td>Ganho Kp (adimensional, %/%) — ex.: Siemens PID_Compact "Gain"</td><td>${c(kp, 2)}</td></tr>
          <tr><td>Ganho em % (Kp × 100)</td><td>${c(kp * 100, 0)} %</td></tr>
          <tr><td>Banda proporcional (100 / Kp)</td><td>${c(100 / kp, 0)} %</td></tr>
          <tr><td>Ti em segundos — ex.: Siemens PID_Compact "Ti"</td><td>${c(ti, 1)} s</td></tr>
          <tr><td>Ti em milissegundos</td><td>${c(ti * 1000, 0)} ms</td></tr>
          <tr><td>Ti em centésimos de segundo (×100) / décimos (×10)</td><td>${c(ti * 100, 0)} / ${c(ti * 10, 0)}</td></tr>
          <tr><td>Ti em minutos</td><td>${c(ti / 60, 3)} min</td></tr>
          <tr><td>Repetições por minuto (60 / Ti)</td><td>${c(60 / ti, 2)} rep/min</td></tr>
          <tr><td>Ganho integral Ki = Kp / Ti</td><td>${c(kp / ti, 3)} 1/s</td></tr>
          <tr><td>Td em segundos / milissegundos</td><td>${td ? c(td, 1) + " s / " + c(td * 1000, 0) + " ms" : "0"}</td></tr>
          <tr><td>Ganho derivativo Kd = Kp × Td</td><td>${td ? c(kp * td, 2) : "0"}</td></tr>
        </tbody></table>
        <p class="small" style="opacity:.8;margin-top:6px">Forma usada nos cálculos: PID ideal (ISA), u = Kp · [ e + (1/Ti) · ∫e dt + Td · de/dt ]. Se o seu CLP usa a forma paralela (ganhos independentes), use Ki = Kp/Ti e Kd = Kp·Td. Se não tem instrução PID pronta, monte a equação acima no programa.</p></details>`;
    }
  }

  window.AutoAjuste = { montar, ensaio, metodos, malhaFechada, identificar, PLANTA };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar); else montar();
})();
