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
      { id: "zn-pid", nome: "Ziegler-Nichols PID (agressivo)", obs: "Muito rápido, mas passa bastante do setpoint e, num PID simples, tende a oscilar sem parar.", kp: 1.2 / RL, ti: 2 * L, td: 0.5 * L },
      { id: "zn-pi", nome: "Ziegler-Nichols PI (agressivo)", obs: "Um pouco mais calmo, mas ainda no limite da estabilidade: num PID simples (sem proteção de integral) costuma oscilar.", kp: 0.9 / RL, ti: 3.33 * L, td: 0 },
      { id: "lambda", nome: "Moderado (SIMC) · recomendado", obs: "Mais lento, porém suave: pouco overshoot e assenta no setpoint mesmo num PID simples.", kp: 1 / (2 * RL), ti: 8 * L, td: 0 } ];
  }

  // Previsão: PID ideal (ISA) em malha fechada na mesma planta, degrau de +10 pontos no setpoint.
  function malhaFechada(nivel, drenoPct, kp, ti, td, dur, degrauSp) {
    const P = criarPlanta(nivel, drenoPct), dSp = degrauSp || 10, sp = nivel + dSp, N = Math.round(dur / DT), t = [], y = [];
    let integ = ti > 0 ? P.u0 / (kp || 1) * ti : 0, ePrev = 0, uF = P.u0;   // integral já em regime: a saída parte do valor de equilíbrio
    for (let i = 0; i <= N; i++) {
      const e = sp - P.L, d = td > 0 ? (e - ePrev) / DT : 0; ePrev = e;
      let u = kp * (e + (ti > 0 ? integ / ti : 0) + td * d);
      const uSat = clamp(u, 0, 100);
      integ += e * DT;   // PID simples do aluno: o integral soma sempre, mesmo com a saída saturada (sem anti-windup)
      uF = uSat; t.push(i * DT); y.push(P.L); P.passo(uF);
    }
    const pico = Math.max.apply(null, y), over = Math.max(0, (pico - sp) / dSp * 100);
    let tSub = null; for (let i = 0; i < y.length; i++) if (y[i] >= nivel + 0.9 * dSp) { tSub = t[i]; break; }
    let tAcom = null; for (let i = y.length - 1; i >= 0; i--) if (Math.abs(y[i] - sp) > 0.5) { tAcom = t[Math.min(i + 1, t.length - 1)]; break; }
    const fimJ = y.slice(-Math.round(60 / DT)), osc = Math.max.apply(null, fimJ) - Math.min.apply(null, fimJ);   // faixa do nível nos últimos 60 s
    return { t, y, sp, over, tSub, tAcom, osc };
  }

  function desenhar(cv, series, opt) {
    cv._args = [series, opt];
    if (!cv._obs && window.ResizeObserver) { cv._obs = new ResizeObserver(() => { if (cv.clientWidth && cv._args) desenhar(cv, cv._args[0], cv._args[1]); }); cv._obs.observe(cv); }
    if (!cv.clientWidth) return;
    const g = cv.getContext("2d"), W = cv.width = cv.clientWidth * (window.devicePixelRatio || 1), H = cv.height = cv.clientHeight * (window.devicePixelRatio || 1);
    const k = W / cv.clientWidth, ml = 46 * k, mb = 24 * k, mt = (opt.legTopo ? 30 : 10) * k, mr = 10 * k;   // legTopo: legenda na margem de cima (não cobre as linhas)
    g.clearRect(0, 0, W, H); g.font = (11 * k) + "px system-ui,sans-serif";
    let xs = [], ys = []; series.forEach(s => { xs = xs.concat(s.x); ys = ys.concat(s.y); });
    const x0 = 0, x1 = opt.xmax != null ? opt.xmax : Math.max.apply(null, xs), y0 = opt.ymin != null ? opt.ymin : Math.min.apply(null, ys), y1 = opt.ymax != null ? opt.ymax : Math.max.apply(null, ys);
    const X = v => ml + (v - x0) / (x1 - x0 || 1) * (W - ml - mr), Y = v => H - mb - (v - y0) / (y1 - y0 || 1) * (H - mb - mt);
    g.strokeStyle = "rgba(255,255,255,.12)"; g.fillStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1;
    if (opt.faixa) { g.fillStyle = opt.faixa[2] || "rgba(46,224,122,.10)"; g.fillRect(ml, Y(opt.faixa[1]), W - ml - mr, Y(opt.faixa[0]) - Y(opt.faixa[1])); g.fillStyle = "rgba(255,255,255,.6)"; }
    const bruto = (y1 - y0) / 4, pot = Math.pow(10, Math.floor(Math.log10(bruto || 1))), passo = [1, 2, 5, 10].map(m => m * pot).find(v => v >= bruto) || bruto;   // passos redondos (2, 5, 10…)
    for (let v = Math.ceil(y0 / passo - 1e-9) * passo; v <= y1 + 1e-9; v += passo) { const yy = Y(v); g.beginPath(); g.moveTo(ml, yy); g.lineTo(W - mr, yy); g.stroke(); g.textAlign = "right"; g.fillText(fmt(v, 0) + " %", ml - 6 * k, yy + 4 * k); }
    g.textAlign = "center";
    for (let i = 0; i <= 5; i++) { const v = x0 + (x1 - x0) * i / 5; g.textAlign = i === 0 ? "left" : i === 5 ? "right" : "center"; g.fillText(fmt(v, 0) + " s", X(v), H - 6 * k); }
    g.textAlign = "left";
    g.save(); g.beginPath(); g.rect(ml, mt, W - ml - mr, H - mb - mt); g.clip();   // a curva nunca sai da área do gráfico
    series.forEach(s => { g.beginPath(); g.strokeStyle = s.cor; g.lineWidth = (s.larg || 2) * k; g.setLineDash(s.trac ? [6 * k, 5 * k] : []);
      s.x.forEach((v, i) => { const px = X(v), py = Y(s.y[i]); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); });
    g.setLineDash([]); g.restore();
    series.forEach(s => { if (!s.ponto || !s.x.length) return; const i = s.x.length - 1, px = X(s.x[i]), py = Y(s.y[i]);   // marca o valor atual na ponta da linha
      g.beginPath(); g.arc(px, py, 4 * k, 0, 7); g.fillStyle = s.cor; g.fill(); g.strokeStyle = "#0B1624"; g.lineWidth = 1.5 * k; g.stroke();
      g.font = "600 " + (12 * k) + "px system-ui,sans-serif"; g.fillStyle = s.cor; g.textAlign = px > W - ml - 40 * k ? "right" : "left"; g.fillText(fmt(s.y[i], 1) + " %", px + (px > W - ml - 40 * k ? -8 : 8) * k, py - 8 * k); g.textAlign = "left"; g.font = (11 * k) + "px system-ui,sans-serif"; });
    const leg = series.filter(q => q.nome); if (leg.length) {   // legenda: traço com a cor da série + nome
      g.font = (11.5 * k) + "px system-ui,sans-serif"; const larg = leg.map(q => 30 * k + g.measureText(q.nome).width + 14 * k), tot = larg.reduce((a, b) => a + b, 0);
      let lx = W - mr - tot - 4 * k; const ly = opt.legTopo ? 5 * k : mt + 4 * k; g.fillStyle = "rgba(11,22,36,.82)"; g.fillRect(lx - 6 * k, ly - 2 * k, tot + 8 * k, 20 * k);
      leg.forEach((q, i) => { g.beginPath(); g.strokeStyle = q.cor; g.lineWidth = 2.5 * k; g.setLineDash(q.trac ? [5 * k, 4 * k] : []); g.moveTo(lx, ly + 8 * k); g.lineTo(lx + 20 * k, ly + 8 * k); g.stroke(); g.setLineDash([]); g.fillStyle = "rgba(255,255,255,.9)"; g.fillText(q.nome, lx + 25 * k, ly + 12 * k); lx += larg[i]; });
    }
  }

  // ---------- ensaio ao vivo na planta da bancada (a bancada assume a bomba por alguns segundos, como o pré-ajuste do TIA) ----------
  function suavizar(y, w) { return y.map((_, i) => { let a = Math.max(0, i - w), b = Math.min(y.length - 1, i + w), s = 0; for (let k = a; k <= b; k++) s += y[k]; return s / (b - a + 1); }); }
  function regressao(t, y) { const n = t.length; let st = 0, sy = 0, stt = 0, sty = 0; for (let i = 0; i < n; i++) { st += t[i]; sy += y[i]; stt += t[i] * t[i]; sty += t[i] * y[i]; } const d = n * stt - st * st; return d ? (n * sty - st * sy) / d : 0; }

  // Identifica R (%/s por %) e o atraso L (s) ajustando por mínimos quadrados o modelo "integrador com atraso" ao PULSO aplicado na bomba (sobe e volta):
  // y = y0 + a·x + R·deg·[ max(0, x − L) − max(0, x − W − L) ],  x = t − tStep, W = largura do pulso.
  // A deriva natural do nível (a) é medida antes e depois do pulso, então não se confunde com a resposta e o atraso estimado fica estável.
  function identificar(t, y, tStep, W, deg) {
    const i0 = t.findIndex(v => v >= tStep), ini = t.findIndex(v => v >= tStep - 16); if (i0 < 4 || t.length - i0 < 20) return null;
    const x = t.map(v => v - tStep); let melhor = null;
    for (let L = 1; L <= 15; L += 0.25) {
      let n = 0, s1 = 0, sx = 0, sf = 0, sxx = 0, sxf = 0, sff = 0, sy = 0, sxy = 0, sfy = 0;
      for (let k = ini; k < t.length; k++) { const f = deg * (Math.max(0, x[k] - L) - Math.max(0, x[k] - W - L)); n++; sx += x[k]; sf += f; sxx += x[k] * x[k]; sxf += x[k] * f; sff += f * f; sy += y[k]; sxy += x[k] * y[k]; sfy += f * y[k]; }
      const M = [[n, sx, sf, sy], [sx, sxx, sxf, sxy], [sf, sxf, sff, sfy]];   // eliminação de Gauss (y0, a, R)
      let ok = true; for (let c = 0; c < 3 && ok; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-9) { ok = false; break; } [M[c], M[p]] = [M[p], M[c]]; for (let r = c + 1; r < 3; r++) { const m = M[r][c] / M[c][c]; for (let q = c; q < 4; q++) M[r][q] -= m * M[c][q]; } }
      if (!ok) continue;
      const R = M[2][3] / M[2][2], a1 = (M[1][3] - M[1][2] * R) / M[1][1], y0 = (M[0][3] - M[0][1] * a1 - M[0][2] * R) / M[0][0];
      if (R <= 0) continue;
      let sse = 0; for (let k = ini; k < t.length; k++) { const e = y[k] - y0 - a1 * x[k] - R * deg * (Math.max(0, x[k] - L) - Math.max(0, x[k] - W - L)); sse += e * e; }
      if (!melhor || sse < melhor.sse) melhor = { sse, L, R, a: a1, y0 };
    }
    if (!melhor || melhor.R * deg < 0.02) return null;
    return { rMax: melhor.R * deg, atraso: melhor.L, taxa: melhor.R, y0: melhor.y0, tDeg: tStep, deriva: melhor.a };
  }

  function montar() {
    const page = document.querySelector("#v-clpcfg .clppage"); if (!page || document.getElementById("cardAuto")) return;
    const card = document.createElement("div"); card.className = "clpcard"; card.id = "cardAuto";
    // relógio num Worker: o ensaio e a medição continuam no ritmo certo com a janela em segundo plano
    const relogio = (fn, ms) => { try { const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: "text/javascript" })), w = new Worker(url); let vivo = true; w.onmessage = () => { if (vivo) fn(); }; return { parar() { vivo = false; w.terminate(); URL.revokeObjectURL(url); } }; } catch (e) { const id = setInterval(fn, ms); return { parar() { clearInterval(id); } }; } };
    const ENSAIO_PADRAO = { nivel: 50, dreno: 60, degrau: 15 };   // nível de operação (%), abertura do dreno (%) e degrau na bomba (%) do ensaio
    const inp = "width:64px;color:#000;background:#fff;padding:3px 4px";
    card.innerHTML = `<div class="hh">Auto ajuste do PID</div>
      <p class="small" id="aaTipo" style="margin:4px 0 8px"></p>
      <p class="small">Como o pré-ajuste do TIA Portal: a bancada <b>assume a bomba por alguns segundos</b> (o seu CLP fica sem comando), leva o nível ao ponto de operação, aplica um <b>degrau na velocidade</b> e mede o atraso e a rapidez com que o nível sobe. Daí calcula <b>Kp, Ti e Td</b> sugeridos. Digite os valores no PID do seu CLP (qualquer marca) e compare a curva na aba Bancada 3D. Precisa de um <b>inversor selecionado</b> na bancada.</p>
      <div class="row3" style="gap:10px;flex-wrap:wrap;margin:8px 0">
        <button class="b3" id="aaRodar" type="button">Executar auto ajuste</button>
        <button class="b3" id="aaCancelar" type="button" style="display:none">Cancelar</button>
      </div>
      <div id="aaFase" class="small" style="margin:4px 0;min-height:18px"></div>
      <canvas id="aaTeste" style="width:100%;height:220px;display:none;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
      <div id="aaSaida" class="small" style="display:none">
        <div id="aaModelo" style="margin:6px 0"></div>
        <div class="small" style="margin:10px 0;padding:8px 10px;border-radius:8px;background:rgba(238,122,16,.15);border-left:4px solid #EE7A10"><b>Próximo passo:</b> o auto ajuste só calcula. <b>Nada mudou no seu CLP</b> até você aplicar: use <b>Aplicar no CLP</b> (o programa do CLP precisa ler os registradores de Kp, Ti e Td; o exemplo do Siemens já lê) ou digite Kp, Ti e Td da linha escolhida no PID do seu CLP. Depois mude o setpoint para ver a diferença na curva.</div>
        <div class="small" style="margin:10px 0 4px"><b>Valores sugeridos</b> (clique em uma linha para ver a curva prevista com aquele ajuste):</div>
        <table class="t3" id="aaTab" style="width:100%"><thead><tr><th>Método</th><th>Kp</th><th>Ti (s)</th><th>Td (s)</th><th>Overshoot previsto</th><th>Tempo de subida</th><th>No final</th></tr></thead><tbody></tbody></table>
        <div id="aaObs" style="margin:6px 0"></div>
        <div style="margin:6px 0"><button class="b3 pri" id="aaAplicar" type="button">Aplicar no CLP</button> <span class="small" id="aaAplMsg" style="margin-left:8px"></span></div>
        <canvas id="aaPrev" style="width:100%;height:220px;display:block;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
        <div id="aaConv" style="margin-top:10px"></div>
        <div id="aaFino" style="margin-top:14px;padding:12px;border-radius:10px;background:rgba(255,255,255,.05)">
          <b>Ajuste fino (com o seu CLP no comando)</b>
          <p class="small" style="margin:6px 0">Depois de aplicar os ganhos, a bancada mede a <b>resposta real do seu PID</b>: muda o setpoint em 10 pontos, observa o overshoot e a variação em torno do valor e sugere ganhos corrigidos. Você pode repetir a medição <b>até 3 vezes</b>: a cada rodada a resposta fica mais firme e com menos variação, e depois da 3ª o resultado não melhora mais. Sem nenhuma rodada, o PID fica no cenário menos eficiente. O CLP precisa estar em RUN, com o processo ligado (LIGA) e o PID controlando.</p>
          <div class="row3" style="gap:10px;flex-wrap:wrap;margin:6px 0">
            <label class="small">Kp em uso <input id="afKp" type="number" step="0.1" min="0" style="width:72px;color:#000;background:#fff;padding:3px 4px"></label>
            <label class="small">Ti em uso (s) <input id="afTi" type="number" step="0.5" min="0" style="width:72px;color:#000;background:#fff;padding:3px 4px"></label>
            <label class="small">Td em uso (s) <input id="afTd" type="number" step="0.1" min="0" value="0" style="width:72px;color:#000;background:#fff;padding:3px 4px"></label>
            <button class="b3" id="afMedir" type="button">Medir resposta do CLP</button>
            <button class="b3" id="afCancelar" type="button" style="display:none">Cancelar</button>
            <button class="b3" id="afZerar" type="button" style="display:none">Zerar rodadas</button>
            <span class="small" id="afCont" style="opacity:.8">Rodadas: 0 de 3</span>
          </div>
          <div id="afFase" class="small" style="min-height:18px;margin:4px 0"></div>
          <canvas id="afGraf" style="width:100%;height:200px;display:none;background:rgba(0,0,0,.25);border-radius:8px"></canvas>
          <div id="afRes" class="small" style="margin:8px 0"></div>
          <table class="t3" id="afHist" style="width:100%;display:none"><thead><tr><th>Rodada</th><th>Kp</th><th>Ti (s)</th><th>Overshoot</th><th>Variação final</th><th>Subida</th><th>Avaliação</th></tr></thead><tbody></tbody></table>
          <div style="margin:6px 0"><button class="b3 pri" id="afAplicar" type="button" style="display:none">Aplicar ganhos corrigidos no CLP</button> <span class="small" id="afMsg" style="margin-left:8px"></span></div>
        </div>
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

    function fim(msg) { if (B()) B().ensaioBomba(null); if (exec) exec.timer.parar(); exec = null; $("aaRodar").style.display = ""; $("aaCancelar").style.display = "none"; if (msg) $("aaFase").innerHTML = msg; }
    $("aaCancelar").onclick = () => fim("Ensaio cancelado. A bomba voltou ao comando do CLP.");

    $("aaRodar").onclick = () => {
      if (exec || !B()) return;
      const nivel = ENSAIO_PADRAO.nivel, dreno = ENSAIO_PADRAO.dreno, degrau = ENSAIO_PADRAO.degrau;   // valores fixos do portal (o aluno só clica em Executar)
      const pr = B().ensaioPronto(); if (!pr.ok) {
        $("aaFase").innerHTML = `<span style="color:#FF8A7A">${pr.motivo}</span>`;
        return; }
      const eq = PLANTA.drenoMax * dreno / 100 * Math.sqrt(nivel / 100) / PLANTA.qMax * 100;
      if (eq > 90) { $("aaFase").innerHTML = `<span style="color:#FF8A7A">Com o dreno em ${dreno} % a bomba não segura o nível de ${nivel} %: diminua o dreno ou o nível.</span>`; return; }
      B().setDrain(true, dreno);
      const E = exec = { W: 0, t0: performance.now(), t: [], y: [], u: [], fase: "subir", uSub: 0, estavel: 0, us: [], tFase: 0, u0: eq, tStep: 0, nivel, dreno, degrau, uAt: eq };
      $("aaRodar").style.display = "none"; $("aaCancelar").style.display = ""; $("aaSaida").style.display = "none"; $("aaTeste").style.display = "block";
      E.timer = relogio(() => {
        const t = (performance.now() - E.t0) / 1000, y = B().plant().L; let u = E.uAt;
        if (E.fase === "subir") {
          u = clamp(eq + 5 * (nivel - y), 0, 100);
          if (Math.abs(y - nivel) < 1.5) { E.estavel += 0.1; E.us.push(u); } else { E.estavel = 0; E.us = []; }
          $("aaFase").textContent = `1/3 · Levando o nível a ${nivel} % (agora ${fmt(y, 1)} %)…`;
          if (E.estavel >= 10) { E.u0 = E.us.reduce((a, b) => a + b, 0) / E.us.length; E.fase = "base"; E.tFase = t; }
          else if (t > 200) return fim(`<span style="color:#FF8A7A">Não consegui estabilizar o nível em ${nivel} %. Confira a bancada (registros abertos, bomba) e tente de novo.</span>`);
        } else if (E.fase === "base") {
          u = E.u0; $("aaFase").textContent = `2/3 · Medindo a linha de base (${fmt(20 - (t - E.tFase), 0)} s)…`;
          if (t - E.tFase >= 20) { const idx = E.t.map((v, i) => i).filter(i => E.t[i] >= t - 16); E.r0 = regressao(idx.map(i => E.t[i]), idx.map(i => E.y[i])); E.tStep = t; E.fase = "degrau"; }
        } else if (E.fase === "degrau") {
          u = Math.min(100, E.u0 + degrau); E.degReal = u - E.u0; const dt = t - E.tStep;
          $("aaFase").textContent = `3/3 · Degrau de +${fmt(E.degReal, 0)} % na bomba… nível ${fmt(y, 1)} %`;
          if ((dt >= 30) || (dt >= 14 && y > Math.min(nivel + 18, 76)) || y > 78) { E.W = dt; E.tVolta = t; E.fase = "volta"; }
        }
        if (E.fase === "volta") { u = E.u0; $("aaFase").textContent = `3/3 · Voltando a bomba ao valor inicial (${fmt(Math.max(0, 25 - (t - E.tVolta)), 0)} s)… nível ${fmt(y, 1)} %`; if (t - E.tVolta >= 25) { E.t.push(t); E.y.push(y); E.u.push(u); return concluir(E); } }
        E.uAt = u; B().ensaioBomba(u); E.t.push(t); E.y.push(y); E.u.push(u);
        desenhar($("aaTeste"), [{ x: E.t, y: E.y, cor: "#4FA8F0", nome: "Nível (%)" }, { x: E.t, y: E.u, cor: "#E0A458", nome: "Bomba (%)" }, { x: [0, Math.max(30, t)], y: [nivel, nivel], cor: "rgba(255,255,255,.5)", trac: true, larg: 1, nome: "Nível de operação" }], { ymin: 0, ymax: 100 });
      }, 100);
    };

    function concluir(E) {
      fim(""); window.AutoAjuste.ultimo = { t: E.t.slice(), y: E.y.slice(), u: E.u.slice(), tStep: E.tStep, W: E.W, deg: E.degReal, nivel: E.nivel, dreno: E.dreno };   // dados do ensaio (para depuração)
      const id = identificar(E.t, E.y, E.tStep, E.W, E.degReal);
      if (!id) return void ($("aaFase").innerHTML = `<span style="color:#FF8A7A">O nível quase não reagiu ao degrau da bomba. Confira se o inversor está ligado e sem falha, se a bomba está girando e se o dreno e os registros da bancada estão abertos, e execute de novo.</span>`);
      $("aaFase").innerHTML = `Ensaio concluído. A bomba voltou ao comando do CLP. `;
      desenhar($("aaTeste"), [{ x: E.t, y: E.y, cor: "#4FA8F0", nome: "Nível (%)" }, { x: E.t, y: E.u, cor: "#E0A458", nome: "Bomba (%)" }], { ymin: 0, ymax: 100 });
      const ms = metodos(id.taxa, id.atraso); $("aaSaida").style.display = "block";
      $("aaModelo").innerHTML = `Resultado do ensaio (nível ${E.nivel} %, dreno ${E.dreno} %): o nível subiu <b>${fmt(id.rMax, 2)} %/s</b> para um degrau de ${fmt(E.degReal, 0)} % na bomba, com <b>atraso aparente de ${fmt(id.atraso, 1)} s</b> (transporte na tubulação + inércia da vazão e rampa do inversor). Taxa R = ${fmt(id.taxa, 3)} %/s por %.`;
      const tb = $("aaTab").querySelector("tbody"); tb.innerHTML = "";
      ms.forEach(m => { m.sim = malhaFechada(E.nivel, E.dreno, m.kp, m.ti, m.td, 260);
        const tr = document.createElement("tr"); tr.style.cursor = "pointer";
        tr.innerHTML = `<td><b>${m.nome}</b></td><td>${fmt(m.kp, 2)}</td><td>${fmt(m.ti, 1)}</td><td>${m.td ? fmt(m.td, 1) : "0"}</td><td>${fmt(m.sim.over, 0)} %</td><td>${m.sim.tSub == null ? "—" : fmt(m.sim.tSub, 0) + " s"}</td><td>${m.sim.osc < 1 ? "assenta" : "<b style='color:#FF8A7A'>oscila " + fmt(m.sim.osc, 0) + " pontos</b>"}</td>`;
        tr.onclick = () => mostrar(m, E.nivel); tb.appendChild(tr); });
      mostrar(ms[2], E.nivel);   // padrão: o moderado (os de Ziegler-Nichols oscilam num PID simples)
    }

    // F5 não perde os testes: o último ensaio e o ajuste fino ficam guardados na sessão da aba
    const KAA = "nivel-estado-aa";
    const IDS = ["afHist", "afAplicar", "afZerar", "afGraf"];
    function salvarTestes() {
      if (window.__semSalvar || exec || fino) return;
      const U = window.AutoAjuste.ultimo; if (!U) return;
      try {
        sessionStorage.setItem(KAA, JSON.stringify({ ensaio: U, rodada, sug, kp: $("afKp").value, ti: $("afTi").value, td: $("afTd").value,
          linhas: $("afHist").querySelector("tbody").innerHTML, res: $("afRes").innerHTML, cont: $("afCont").textContent, fase: $("afFase").textContent,
          ver: IDS.map(i => $(i).style.display), graf: $("afGraf")._args || null }));
      } catch (e) { }
    }
    function restaurarTestes() {
      let j = null; try { j = JSON.parse(sessionStorage.getItem(KAA) || "null"); } catch (e) { }
      if (!j || !j.ensaio) return;
      try {
        const U = j.ensaio; $("aaTeste").style.display = "block";
        concluir({ t: U.t, y: U.y, u: U.u, tStep: U.tStep, W: U.W, degReal: U.deg, nivel: U.nivel, dreno: U.dreno });
        rodada = j.rodada; sug = j.sug; $("afKp").value = j.kp; $("afTi").value = j.ti; $("afTd").value = j.td;
        $("afHist").querySelector("tbody").innerHTML = j.linhas; $("afRes").innerHTML = j.res; $("afCont").textContent = j.cont; $("afFase").textContent = j.fase;
        IDS.forEach((i, n) => { $(i).style.display = j.ver[n]; });
        if (j.graf) desenhar($("afGraf"), j.graf[0], j.graf[1]);
      } catch (e) { }
    }
    window.addEventListener("pagehide", salvarTestes);
    setInterval(salvarTestes, 2000);
    setTimeout(restaurarTestes, 0);

    $("aaAplicar").onclick = () => { if (!sel) return; const r = window.ISP && ISP.aplicarGanhos ? ISP.aplicarGanhos(sel.kp, sel.ti, sel.td || 0) : { ok: false, msg: "Conexão com o CLP indisponível." }; $("aaAplMsg").innerHTML = `<span style="color:${r.ok ? "#2EE07A" : "#FF8A7A"}">${r.msg}</span>`; };
    function mostrar(m, nivel) {
      sel = m; $("aaAplMsg").textContent = "";
      $("aaObs").innerHTML = `<b>${m.nome}</b>: Kp = ${fmt(m.kp, 2)} · Ti = ${fmt(m.ti, 1)} s · Td = ${m.td ? fmt(m.td, 1) : "0"} s. ${m.obs}`;
      const s = m.sim;
      desenhar($("aaPrev"), [{ x: s.t, y: s.y, cor: "#4FA8F0", nome: "Nível previsto (%)" }, { x: [0, s.t[s.t.length - 1]], y: [s.sp, s.sp], cor: "#FFFFFF", trac: true, larg: 1.5, nome: "Setpoint" }], { ymin: nivel - 2, ymax: Math.max(nivel + 14, Math.max.apply(null, s.y) + 1) });
      conversao(m);
    }

    // ---------- ajuste fino: mede a resposta real do PID do CLP a um degrau de setpoint e corrige os ganhos ----------
    let fino = null, rodada = 0, sug = null;
    const preencherEmUso = (kp, ti, td) => { $("afKp").value = (+kp).toFixed(2); $("afTi").value = (+ti).toFixed(1); $("afTd").value = (+td).toFixed(1); };
    const oAplicar = ISP_ => ISP_;
    $("aaAplicar").addEventListener("click", () => { if (sel) preencherEmUso(sel.kp, sel.ti, sel.td || 0); });
    function analisarFechada(t, y, L0, alvo) {
      const dir = alvo >= L0 ? 1 : -1, passo = Math.abs(alvo - L0), z = y.map(v => dir * (v - L0));
      const pico = Math.max.apply(null, z), over = Math.max(0, pico - passo);
      const fim = t[t.length - 1], jan = y.filter((v, i) => t[i] >= fim - 20), dev = Math.max.apply(null, jan.map(v => Math.abs(v - alvo)));
      let tr = null; for (let i = 0; i < z.length; i++) if (z[i] >= 0.9 * passo) { tr = t[i]; break; }
      const fin = y.filter((v, i) => t[i] >= fim - 20), err = fin.reduce((a, b) => a + b, 0) / (fin.length || 1) - alvo;   // erro médio nos últimos 20 s (+ acima do setpoint, − abaixo)
      return { over, dev, tr, passo, err };
    }
    function avaliar(m, kp, ti) {
      if (rodada >= 3 && m.dev <= 1.5) return { txt: "Boa resposta (limite de rodadas)", kp: kp, ti: ti, ok: true };   // 3ª rodada: variação já pequena, é o melhor que a medição entrega
      if (Math.abs(m.err) > 3) return { txt: "Não chega ao setpoint: fica " + fmt(Math.abs(m.err), 1) + " pontos " + (m.err < 0 ? "abaixo" : "acima") + " na média (se o PID está agindo e mesmo assim não chega, confira o erro de zero do LT-101)", kp: kp * 1.35, ti: ti * 0.75, ok: false };   // parado fora do setpoint: mais ganho e integral mais rápido (baixar o Kp só aumentaria o erro)
      if (m.over > 6 || m.dev > 2.5) return { txt: "Muito agressivo: passa do setpoint e varia", kp: kp * 0.65, ti: ti * 1.4, ok: false };
      if (m.over > 3 || m.dev > 1.5) return { txt: "Ainda varia um pouco", kp: kp * 0.85, ti: ti * 1.15, ok: false };
      if (m.over < 1 && (m.tr == null || m.tr > 50)) return { txt: "Muito lento", kp: kp * 1.35, ti: ti * 0.8, ok: false };
      return { txt: "Boa resposta", kp: kp, ti: ti, ok: true };
    }
    function fimFino(msg) { if (fino) fino.timer.parar(); fino = null; $("afMedir").style.display = ""; $("afCancelar").style.display = "none"; if (msg) $("afFase").innerHTML = msg; }
    $("afCancelar").onclick = () => fimFino("Medição cancelada.");
    $("afZerar").onclick = () => { if (fino) return; rodada = 0; sug = null; $("afHist").querySelector("tbody").innerHTML = ""; $("afHist").style.display = "none"; $("afRes").textContent = ""; $("afAplicar").style.display = "none"; $("afZerar").style.display = "none"; $("afCont").textContent = "Rodadas: 0 de 3"; $("afFase").textContent = ""; };
    $("afMedir").onclick = () => {
      if (fino || exec || !B()) return;
      if (rodada >= 3) { $("afFase").innerHTML = `<span style="color:#FF8A7A">Você chegou ao máximo de 3 rodadas: novas medições não melhoram mais. Aplique a última sugestão ou use <b>Zerar rodadas</b> para recomeçar.</span>`; return; }
      const kp = +$("afKp").value, ti = +$("afTi").value, td = +$("afTd").value || 0;
      if (!(kp > 0) || !(ti > 0)) { $("afFase").innerHTML = `<span style="color:#FF8A7A">Informe o Kp e o Ti que estão em uso no seu PID (ou aplique os ganhos acima).</span>`; return; }
      const I = window.ISP, tc = B().tipoControle(), pl = B().plant();
      if (!I || !I.active || !I.ok) { $("afFase").innerHTML = `<span style="color:#FF8A7A">Conecte ao CLP (aba CLP) e deixe o programa em RUN.</span>`; return; }
      if (tc.tipo !== "analogico") { const mt = { sem: "A bancada ainda está lendo a referência do CLP (leva alguns segundos). Espere um pouco e clique de novo.", parada: "A bomba está parada. Aperte LIGA no painel para o PID assumir e clique de novo.", onoff: "A referência de velocidade (D1116) está fixa no máximo, como liga/desliga: o PID ainda não está controlando a bomba. Confira se o programa escreve o resultado do PID no D1116." }; $("afFase").innerHTML = `<span style="color:#FF8A7A">${mt[tc.tipo] || mt.onoff}</span>`; return; }
      // 1ª fase: leva o nível ao ponto de operação e espera ele estabilizar (o integral do PID do aluno não pode estar acumulado de antes, senão o degrau mede o acúmulo e não a resposta)
      const nivelOp = ENSAIO_PADRAO.nivel, tIni = performance.now(), T = [], Y = [];
      let fase = "prep", estavel = 0, ys = [], rec = [], L0 = 0, alvo = 0, t0 = 0;
      B().setLvlSp(nivelOp); $("afGraf").style.display = "none"; $("afMedir").style.display = "none"; $("afCancelar").style.display = "";
      fino = { timer: relogio(() => {
        const y = B().plant().L;
        if (fase === "prep") {
          const tp = (performance.now() - tIni) / 1000;
          if (Math.abs(y - nivelOp) < 2) { estavel += 0.5; ys.push(y); } else { estavel = 0; ys = []; }
          rec.push(y); if (rec.length > 60) rec.shift();   // últimos 30 s
          $("afFase").textContent = `Preparando: levando o nível a ${nivelOp} % (agora ${fmt(y, 1)} %). A medição começa quando estabilizar ou em ${fmt(Math.max(0, 60 - tp), 0)} s…`;
          // um PID mal ajustado pode nunca estabilizar: depois de 60 s mede do jeito que está, partindo da média dos últimos 30 s
          if (estavel >= 20 || tp >= 60) { const base = estavel >= 20 ? ys : rec; fase = "med"; L0 = base.reduce((a, b) => a + b, 0) / base.length; alvo = Math.round(L0 <= 55 ? L0 + 10 : L0 - 10); t0 = performance.now(); B().setLvlSp(alvo); $("afGraf").style.display = "block"; }
          return;
        }
        const t = (performance.now() - t0) / 1000; T.push(t); Y.push(y);
        $("afFase").textContent = `Medindo a resposta ao degrau de ${fmt(L0, 0)} % para ${alvo} %… faltam ${fmt(Math.max(0, 75 - t), 0)} s · nível ${fmt(y, 1)} %`;
        desenhar($("afGraf"), [{ x: T, y: Y, cor: "#4FA8F0", larg: 3, ponto: true, nome: "Nível (%)" }, { x: [0, 75], y: [alvo, alvo], cor: "#FFFFFF", trac: true, larg: 2, nome: "Setpoint " + alvo + " %" }], { legTopo: true, xmax: 75, faixa: [alvo - 2, alvo + 2], ymin: alvo - Math.ceil((Math.max(Math.abs(L0 - alvo), Math.abs(Math.min.apply(null, Y) - alvo), Math.abs(Math.max.apply(null, Y) - alvo), 4) + 2) / 5) * 5, ymax: alvo + Math.ceil((Math.max(Math.abs(L0 - alvo), Math.abs(Math.min.apply(null, Y) - alvo), Math.abs(Math.max.apply(null, Y) - alvo), 4) + 2) / 5) * 5 });   // escala acompanha as oscilações; eixo do tempo fixo nos 75 s da medição
        if (t >= 75) { rodada++; const m = analisarFechada(T, Y, L0, alvo), av = avaliar(m, kp, ti); fimFino("Medição concluída.");
          const tb = $("afHist").querySelector("tbody"); $("afHist").style.display = "";
          const tr = document.createElement("tr"); tr.innerHTML = `<td>${rodada}</td><td>${fmt(kp, 2)}</td><td>${fmt(ti, 1)}</td><td>${fmt(m.over, 1)} pontos</td><td>±${fmt(m.dev, 1)} pontos</td><td>${m.tr == null ? "—" : fmt(m.tr, 0) + " s"}</td><td><b>${av.txt}</b></td>`; tb.appendChild(tr); $("afCont").textContent = `Rodadas: ${rodada} de 3`; $("afZerar").style.display = "";
          sug = av.ok ? null : { kp: av.kp, ti: av.ti, td: td };
          $("afRes").innerHTML = av.ok ? `<b>Boa resposta.</b> Erro médio no fim de ${m.err >= 0 ? "+" : "−"}${fmt(Math.abs(m.err), 1)} pontos, overshoot de ${fmt(m.over, 1)} pontos e variação final de ±${fmt(m.dev, 1)} pontos: não precisa mudar. Para ajuste fino extra, mexa um pouco no Ti.` : `<b>${av.txt}.</b> Erro médio no fim: ${m.err >= 0 ? "+" : "−"}${fmt(Math.abs(m.err), 1)} pontos. Sugestão para a próxima rodada: <b>Kp ${fmt(av.kp, 2)}</b> · <b>Ti ${fmt(av.ti, 1)} s</b> · Td ${fmt(td, 1)} s.`;
          $("afAplicar").style.display = sug ? "" : "none"; $("afMsg").textContent = ""; if (rodada >= 3) $("afRes").innerHTML += " <b>Limite de 3 rodadas atingido:</b> aplique a sugestão e use esse ajuste (novas medições não melhoram mais)."; } }, 500) };
    };
    $("afAplicar").onclick = () => { if (!sug) return; const r = window.ISP && ISP.aplicarGanhos ? ISP.aplicarGanhos(sug.kp, sug.ti, sug.td) : { ok: false, msg: "Conexão com o CLP indisponível." }; $("afMsg").innerHTML = `<span style="color:${r.ok ? "#2EE07A" : "#FF8A7A"}">${r.msg}</span>`; if (r.ok) preencherEmUso(sug.kp, sug.ti, sug.td); };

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
