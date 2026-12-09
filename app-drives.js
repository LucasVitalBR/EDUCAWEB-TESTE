/* Inversor da bancada (CF-500) já parametrizado: modo de partida da bomba (Direta K1 / CF-500) e o modelo do inversor.
   Sem parametrização: parte pelo Y0 do CLP (DI1), referência pelo D1116 (4–20 mA = 0 a 60 Hz), rampas de 3 s (0 a 100 % em ~3 s, para o aluno ver a bomba responder rápido; o padrão de fábrica do CFW500 seria 10 s),
   placa 220 V / 3 A / 1720 rpm / 60 Hz. Expõe window.DRV = { sel, names, list, setSel, onChange, active }. */
(() => {
  "use strict";
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ================= partida da bomba (hub) ================= */
  const KSEL = "nivel-partida-bomba-v2";   // v2: o padrão passou a ser o inversor (software do CLP + inversor)
  const NAMES = { direta: "Direta (K1)", cfw500: "CF-500" };
  let sel = "cfw500";
  try { const v = localStorage.getItem(KSEL); sel = NAMES[v] ? v : "cfw500"; } catch (e) { }
  const subs = [];
  const DRV = {
    get sel() { return sel; }, names: NAMES, list: {},
    setSel(v, temp) {   // temp = troca automática (Simular sem programa, sala): não grava, para a escolha do usuário não ficar presa em "direta"
      if (!NAMES[v] || v === sel) return;
      sel = v; for (const k in DRV.list) if (k !== v && DRV.list[k].state) DRV.list[k].state.run = false;
      if (!temp) try { localStorage.setItem(KSEL, v); } catch (e) { }
      subs.forEach(f => { try { f(); } catch (e) { } });
    },
    onChange(f) { subs.push(f); },
    active() { return DRV.list[sel] || null; },
  };
  window.DRV = DRV;

  /* ================= peças comuns ================= */
  // display de 7 segmentos desenhado no canvas
  const SEG = { "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg",
    A: "abcefg", a: "abcdeg", b: "cdefg", C: "adef", c: "deg", d: "bcdeg", E: "adefg", F: "aefg", G: "acdef", H: "bcefg", h: "cefg", I: "ef", i: "c", J: "bcde", L: "def", l: "ef",
    n: "ceg", N: "abcef", O: "abcdef", o: "cdeg", P: "abefg", q: "abcfg", r: "eg", S: "acdfg", t: "defg", U: "bcdef", u: "cde", Y: "bcdfg", y: "bcdfg", M: "abcef", "-": "g", "_": "d", " ": "" };
  function seg7(g, ch, x, y, w, h, on, off, sk = 0.12) {
    const t = Math.max(2, w * 0.18), m = y + h / 2, S = SEG[ch] ?? SEG[String(ch).toUpperCase()] ?? "";
    const k = (yy) => (m - yy) * sk; // inclinação
    const P = {
      a: [[x + t, y], [x + w - t, y], [x + w - t * 1.6, y + t], [x + t * 1.6, y + t]],
      g: [[x + t, m], [x + t * 1.6, m - t / 2], [x + w - t * 1.6, m - t / 2], [x + w - t, m], [x + w - t * 1.6, m + t / 2], [x + t * 1.6, m + t / 2]],
      d: [[x + t * 1.6, y + h - t], [x + w - t * 1.6, y + h - t], [x + w - t, y + h], [x + t, y + h]],
      f: [[x, y + t * 0.6], [x + t, y + t * 1.6], [x + t, m - t * 0.6], [x, m - t * 0.1]],
      b: [[x + w, y + t * 0.6], [x + w, m - t * 0.1], [x + w - t, m - t * 0.6], [x + w - t, y + t * 1.6]],
      e: [[x, m + t * 0.1], [x + t, m + t * 0.6], [x + t, y + h - t * 1.6], [x, y + h - t * 0.6]],
      c: [[x + w, m + t * 0.1], [x + w, y + h - t * 0.6], [x + w - t, y + h - t * 1.6], [x + w - t, m + t * 0.6]] };
    for (const s of "abcdefg") {
      const pts = P[s]; g.beginPath(); pts.forEach(([px, py], i) => { const X = px + k(py); i ? g.lineTo(X, py) : g.moveTo(X, py); }); g.closePath();
      if (S.includes(s)) { g.fillStyle = on; g.fill(); } else if (off) { g.fillStyle = off; g.fill(); }
    }
  }
  // texto em 7 segmentos alinhado à direita, com ponto decimal; "blink" = índice da célula que pisca
  function seg7Text(g, txt, x1, y, n, w, h, gap, on, off, blink, blinkOn) {
    const cs = []; for (const ch of String(txt)) { if (ch === "." && cs.length) cs[cs.length - 1].dp = true; else cs.push({ ch, dp: false }); }
    while (cs.length < n) cs.unshift({ ch: " ", dp: false });
    const cells = cs.slice(-n), x0 = x1 - n * w - (n - 1) * gap;
    cells.forEach((c, i) => {
      const hide = (blink === "all" || blink === i) && !blinkOn, x = x0 + i * (w + gap);
      seg7(g, hide ? " " : c.ch, x, y, w, h, on, off);
      if (c.dp && !hide) { g.fillStyle = on; g.fillRect(x + w + gap * 0.25, y + h - w * 0.2, w * 0.18, w * 0.18); }
    });
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }


  /* ================= CF-500 (já parametrizado) ================= */
  const P = { V: 220, IN: 3, RPM: 1720, HZ: 60, ACC: 3, DEC: 3, FMIN: 3, FMAX: 60, OL: 4.7, IMAX: 6.4 };   // placa e rampas fixas
  const FW = 400, FH = 1046, LCD = [57, 244, 338, 410];
  const st = { run: false, dir: 1, outF: 0, cmdF: 0, n: 0, I: 0, V: 0, bus: 325, fault: 0, ol: 0, di1: false, ai: null, coast: false, accel: false, decel: false, warn: false, offT: 0 };
  const subsD = [];
  const IMG = new Image(); let imgOk = false; IMG.onload = () => { imgOk = true; }; IMG.src = window.CFW500_IMG || "";
  const running = () => st.run || st.outF > 0.01;
  function setFault(code) { if (st.fault) return; st.fault = code; st.run = false; st.outF = 0; st.coast = true; subsD.forEach(f => { try { f(); } catch (e) { } }); }
  // di1 = Y0 do CLP fechando a DI1 · ai = referência 0..1 (D1116 em 4–20 mA); ai nulo = 100 % (60 Hz)
  function step(dt, inp = {}) {
    st.di1 = !!inp.di1; st.ai = inp.ai == null ? null : clamp(inp.ai, 0, 1);
    if (st.fault) { st.offT = st.di1 ? 0 : st.offT + dt; if (st.offT > 2) { st.fault = 0; st.ol = 0; st.offT = 0; subsD.forEach(f => { try { f(); } catch (e) { } }); } }   // a falha some depois de 2 s com o comando desligado
    st.run = st.di1 && !st.fault;
    st.cmdF = (st.ai == null ? 1 : st.ai) * P.FMAX;
    const up = P.FMAX / P.ACC, dn = P.FMAX / P.DEC, prev = st.outF;
    if (st.run) { st.coast = false; const tgt = clamp(st.cmdF, P.FMIN, P.FMAX); st.outF = st.outF < tgt ? Math.min(tgt, st.outF + up * dt) : Math.max(tgt, st.outF - dn * dt); }
    else st.outF = Math.max(0, st.outF - dn * dt);
    st.accel = st.outF > prev + 1e-6; st.decel = st.outF < prev - 1e-6;
    if (st.outF > 0) st.n += (st.outF / P.HZ - st.n) * Math.min(1, dt * 6); else st.n = st.coast ? st.n * Math.exp(-dt / 2.5) : Math.max(0, st.n - dt * 2);
    if (st.n < 0.002) { st.n = 0; st.coast = false; }
    const nn = Math.min(st.outF / P.HZ, 1.25);
    st.I = st.outF > 0.05 ? Math.min(P.IN * (0.32 + 0.6 * nn * nn * nn) + (st.accel ? 0.35 * P.IN * Math.min(1, up / 12) : 0), P.IMAX) : 0;
    st.V = st.outF > 0.05 ? Math.min(P.V, P.V * st.outF / P.HZ + 4) : 0;
    st.bus = Math.round(311 - st.I * 1.5);
    if (st.I > P.OL) st.ol += ((st.I / P.OL) ** 2 - 1) * dt; else st.ol = Math.max(0, st.ol - dt * 0.5);
    st.warn = st.ol > 17;
    if (st.ol > 20) { st.ol = 0; setFault(72); }
    return { n: st.n * st.dir, outF: st.outF, running: running(), fault: st.fault };
  }
  // frente do inversor (textura 3D): foto da HMI + mostrador com a frequência de saída (principal) e a corrente (secundário)
  function drawFace(c, W, H) {
    const on = Math.floor(performance.now() / 350) % 2 === 0;
    const key = [imgOk ? 1 : 0, running() ? 1 : 0, st.dir, st.fault, st.warn && on ? 1 : 0, st.fault && on ? 1 : 0, st.I.toFixed(1), st.outF.toFixed(1)].join("|");
    if (c._lastKey === key) return false;
    c._lastKey = key;
    const g = c.getContext("2d");
    g.save(); g.setTransform(W / FW, 0, 0, H / FH, 0, 0);
    if (!c._bgOk || (!c._imgOk && imgOk)) {
      if (imgOk) { g.drawImage(IMG, 0, 0, FW, FH); c._imgOk = true; } else { g.fillStyle = "#AEB4BB"; g.fillRect(0, 0, FW, FH); }
      c._bgOk = true;
    }
    const [x0, y0, x1, y1] = LCD;
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "#D6EC5A"); gr.addColorStop(1, "#C3DD44");
    g.fillStyle = gr; rr(g, x0, y0, x1 - x0, y1 - y0, 6); g.fill();
    const ink = "#1A2412", off = "rgba(20,40,10,.06)";
    g.fillStyle = ink; g.font = "bold 13px Arial"; g.textAlign = "left";
    g.fillText("REM", x0 + 66, y0 + 18);
    if (running()) g.fillText("RUN", x0 + 66, y0 + 44);
    g.font = "bold 18px Arial"; g.fillText(st.dir < 0 ? "↺" : "↻", x0 + 44, y0 + 44);
    let sec = st.I.toFixed(1), main = st.outF.toFixed(1), blink = -1;
    if (st.fault) { main = "F" + String(st.fault).padStart(4, "0"); blink = "all"; }
    else if (st.warn && on) main = "A0046";
    seg7Text(g, sec, x1 - 10, y0 + 8, 5, 22, 34, 4, ink, off, -1, true);
    seg7Text(g, main, x1 - 36, y0 + 62, 5, 40, 64, 6, ink, off, blink, on);
    g.font = "bold 13px Arial"; g.fillStyle = ink; if (!st.fault && !(st.warn && on)) g.fillText("Hz", x1 - 32, y0 + 78);
    const bx = x0 + 18, by = y1 - 30, bw = x1 - x0 - 36, frac = clamp(st.outF / P.FMAX, 0, 1);
    g.fillStyle = "rgba(20,40,10,.12)"; g.fillRect(bx, by, bw, 8); g.fillStyle = ink; g.fillRect(bx, by, bw * frac, 8);
    g.font = "bold 11px Arial"; g.textAlign = "center"; g.fillText("0", bx, y1 - 8); g.fillText("30", bx + bw / 2, y1 - 8); g.fillText("60", bx + bw, y1 - 8);
    g.restore();
    return true;
  }
  DRV.list.cfw500 = {
    key: "cfw500", name: "CF-500", model: "CF-500 · 200–240 V · 4,3 A (0,75 kW)", size3d: { w: 0.135, h: 0.353, d: 0.17 }, FW, FH,
    get state() { return st; }, get faulted() { return !!st.fault; },
    step, paint3D: (c) => drawFace(c, c.width, c.height), onChange: f => subsD.push(f), trip: () => setFault(72),
  };
})();
