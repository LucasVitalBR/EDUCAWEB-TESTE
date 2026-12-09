/* Bancada 3D · tanque de acrílico (nível e temperatura), bomba e CLP DVP-style
   Cena própria (Three.js). Mecânica: Bancada de Peças + áreas de encaixe.
   Endereços e escalas do CLP conferidos no manual do DVP-SX2 (AI 4–20 mA → 0..2000, AO 4–20 mA → 0..4000). */
(function () {
  "use strict";
  const T = window.THREE;
  let ttZero = 0;   // erro de zero do transmissor TT-104 (°C): descalibração didática
  try { const z = parseFloat(localStorage.getItem("nivel-tt-zero")); if (isFinite(z)) ttZero = Math.max(-10, Math.min(10, z)); } catch (e) { }
  let ltZero = 0;   // erro de zero do transmissor de nível LT-101 (cm): descalibração injetada pelo professor
  try { const z = parseFloat(localStorage.getItem("nivel-lt-zero")); if (isFinite(z)) ltZero = Math.max(-10, Math.min(10, z)); } catch (e) { }
  const LVL_CM = 88;   // altura útil da água no modelo (m ×100): 100 % = 88 cm
  const lvlSpCounts = () => { const L = S.lvl, kPa = 9.81 * (LVL_CM * (L ? L.spN : 50) / 100) / 100; return Math.round(Math.min(1, kPa / 10) * 2000); };   // setpoint de nível (painel) na mesma escala do D1110 (LT-101, sem o erro de zero)
  const ltInfo = Lp => { const cmReal = LVL_CM * Lp / 100, cm = Math.max(0, cmReal + ltZero + ((S.lvl && S.lvl.nz) || 0)), kPa = 9.81 * cm / 100, f = Math.min(1, kPa / 10); return { cmReal, cm, kPa, mA: 4 + 16 * f, counts: Math.round(f * 2000) }; };   // P = ρ·g·h (ρ = 1000 kg/m³), faixa 0–10 kPa = 4–20 mA = 0–2000
  function setLtZero(v) { ltZero = Math.max(-10, Math.min(10, Math.round((+v || 0) * 2) / 2)); try { localStorage.setItem("nivel-lt-zero", String(ltZero)); } catch (e) { } if (S.proc) updateReadings(); }
  const sinal = v => v > 0 ? "+" : "";
  const ltErro = () => { const p = ltZero / (1000 / 9.81) * 100; return sinal(p) + p.toFixed(1).replace(".", ",") + " % da faixa"; };
  const ttErro = () => { const p = ttZero / 200 * 100; return sinal(p) + p.toFixed(1).replace(".", ",") + " % da faixa"; };
  const Tm = P => P.T + ttZero;   // temperatura que o TT-104 mede (real + erro de zero)
  function setTtZero(v) { ttZero = Math.max(-10, Math.min(10, Math.round((+v || 0) * 2) / 2)); try { localStorage.setItem("nivel-tt-zero", String(ttZero)); } catch (e) { } if (S.proc) updateReadings(); }
  window.__ttWired = true;   // a aba "Ligação do PT100" está fora por enquanto: o TT-104 conta como ligado
  const DX = -3.65;  // conjunto tanque, bomba e tubulação avançado 25 cm em direção ao painel
  let started = false;
  // qualidade gráfica: alta (padrão em placa dedicada), média e baixa (menos resolução, menos partículas e menos efeitos) — escolhida pelos botões ao lado do FPS
  const QUAL = { alta: { h: 1080, pf: 1, wv: 1, pc: 0.35 }, media: { h: 720, pf: 0.3, wv: 2, pc: 0.7 }, baixa: { h: 480, pf: 0, wv: 0, pc: 1e9 } };   // baixa = água simplificada: superfície plana, jato e dreno simples, sem bolhas/espuma/gotas; monitor do fundo parado   // h = altura máxima da imagem 3D interna (a janela continua adaptável: a imagem é esticada para caber)
  function gpuName() { try { const c = document.createElement("canvas"), g = c.getContext("webgl"), e = g.getExtension("WEBGL_debug_renderer_info"), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER), l = g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); return String(n); } catch (e) { return ""; } }
  let qName = "alta", qAuto = false;
  { let st = null; try { st = localStorage.getItem("nivel-q3d"); } catch (e) { }
    if (st && QUAL[st]) qName = st; else { qAuto = true; const g = gpuName(); qName = /(nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc a\d|apple m\d)/i.test(g) ? "alta" : "media"; } }
  const qpf = () => QUAL[qName].pf;
  const S = { parts: {}, slots: {}, installed: {}, errors: 0, sel: null, proc: null, lvl: null, labels: {}, done: {}, labelMode: "compact", hot: null, ui: { emerg: false, selRes: false }, burnt: false, force: { LSL: null, LSH: null, TSH: null } };   // force: null = automático · LSL/LSH: true = boia levantada (água acima) · TSH: true = atuado

  /* ---------- catálogo ---------- */
  const PARTS = [
    { tag: "TE-104", name: "Sensor PT100 com poço", slot: "te", icon: "probe", grp: "tq" },
    { tag: "TT-104", name: "Transmissor de temperatura", slot: "tt", icon: "tt", grp: "tq" },
    { tag: "TSH-104", name: "Termostato de imersão", slot: "tsh", icon: "tsh", grp: "tq" },
    { tag: "LSH-101", name: "Chave boia", slot: "lsh", icon: "float", grp: "ln" },
    { tag: "LSL-101", name: "Chave boia", slot: "lsl", icon: "float", grp: "ln" },
    { tag: "VY-01", name: "Válvula solenoide", slot: "vy", icon: "vy", grp: "ln" },
  ];
  const SLOTDEF = {
    te: { hint: "Entrada com poço termométrico na tampa do tanque" },
    tt: { hint: "Cabeçote aberto do sensor de temperatura", req: "te" },
    tsh: { hint: "Luva na parede do tanque para a chave de temperatura de segurança" },
    lsh: { hint: "Furo na parede do tanque de acrílico, perto do topo" },
    lsl: { hint: "Furo na parede do tanque de acrílico, perto do fundo" },
    vy: { hint: "Trecho da tubulação para a válvula liga/desliga" },
  };
  const GRP = { tq: "Temperatura (resistência e PT100)", ln: "Nível e bomba" };

  const ICONS = {
    probe: '<rect x="23" y="4" width="18" height="12" rx="3" fill="#B9C2CC" stroke="#1E3A5F" stroke-width="2"/><rect x="30" y="16" width="4" height="42" fill="#6B7684"/><rect x="26" y="22" width="12" height="5" fill="#1E3A5F"/>',
    probe2: '<circle cx="32" cy="9" r="6" fill="#E8C21C"/><rect x="30" y="14" width="4" height="44" fill="#9AA5B1"/><path d="M26 30 h12" stroke="#B83A2E" stroke-width="3"/>',
    tt: '<circle cx="32" cy="34" r="18" fill="#F4F6F8" stroke="#1E3A5F" stroke-width="3"/><circle cx="24" cy="30" r="3" fill="#6B7684"/><circle cx="32" cy="27" r="3" fill="#6B7684"/><circle cx="40" cy="30" r="3" fill="#6B7684"/><text x="32" y="44" font-size="8" text-anchor="middle" fill="#1E3A5F">4-20</text>',
    pit: '<rect x="10" y="14" width="44" height="24" rx="11" fill="#1F8A8A"/><rect x="27" y="38" width="10" height="10" fill="#6B7684"/><polygon points="24,48 40,48 37,58 27,58" fill="#1E3A5F"/>',
    psh: '<rect x="18" y="12" width="28" height="32" rx="3" fill="#8A949F"/><rect x="18" y="8" width="28" height="6" fill="#B83A2E"/><polygon points="24,44 40,44 37,56 27,56" fill="#1E3A5F"/>',
    tsh: '<circle cx="20" cy="30" r="13" fill="#8A949F"/><circle cx="20" cy="30" r="5" fill="#B83A2E"/><rect x="33" y="27" width="26" height="6" fill="#6B7684"/>',
    pg: '<circle cx="32" cy="28" r="20" fill="#fff" stroke="#1E3A5F" stroke-width="4"/><line x1="32" y1="28" x2="43" y2="19" stroke="#B83A2E" stroke-width="3"/><rect x="28" y="48" width="8" height="12" fill="#6B7684"/>',
    lit: '<rect x="20" y="6" width="24" height="24" rx="5" fill="#E8E2D0" stroke="#1E3A5F" stroke-width="2"/><rect x="26" y="30" width="12" height="8" fill="#6B7684"/><path d="M22 40 h20 l-4 16 h-12 z" fill="#3E5068"/><path d="M20 58 q12 6 24 0" stroke="#2F6DB5" stroke-width="2" fill="none"/>',
    float: '<ellipse cx="22" cy="40" rx="14" ry="9" fill="#fff" stroke="#1E3A5F" stroke-width="3"/><rect x="36" y="37" width="22" height="6" fill="#6B7684"/><rect x="50" y="22" width="10" height="16" fill="#8A949F"/>',
    flow: '<rect x="4" y="38" width="56" height="12" fill="#7E8EA3"/><rect x="16" y="34" width="32" height="20" rx="3" fill="#3E5068"/><rect x="24" y="10" width="16" height="24" rx="5" fill="#1F8A8A"/>',
    fv: '<rect x="4" y="44" width="56" height="10" fill="#7E8EA3"/><ellipse cx="32" cy="48" rx="11" ry="9" fill="#6B7684"/><rect x="30" y="20" width="4" height="22" fill="#6B7684"/><path d="M12 20 A20 12 0 0 1 52 20 Z" fill="#2F6DB5"/>',
    fy: '<rect x="14" y="16" width="36" height="32" rx="4" fill="#C9D1DA" stroke="#1E3A5F" stroke-width="3"/><circle cx="26" cy="32" r="5" fill="#fff" stroke="#1E3A5F" stroke-width="2"/><circle cx="40" cy="32" r="5" fill="#fff" stroke="#1E3A5F" stroke-width="2"/>',
    vy: '<rect x="4" y="44" width="56" height="10" fill="#7E8EA3"/><rect x="22" y="38" width="20" height="18" fill="#B08D57"/><rect x="22" y="12" width="20" height="24" rx="2" fill="#1F2A37"/><rect x="40" y="18" width="10" height="10" fill="#6B7684"/>',
  };

  /* ---------- utilidades ---------- */
  const $ = s => document.querySelector(s);
  const v3 = (x, y, z) => new T.Vector3(x, y, z);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const fmt = (x, d = 1) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const M = {};
  function at(o, p, sc) { o.position.copy(p); if (sc) o.scale.copy(sc); return o; }
  function canvasTex(w, h, draw, rep) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  const _matCache = new Map();
  function mat(color, metal = 0.2, rough = 0.6, extra = {}) {
    const mt = Math.min(metal, 0.35), rg = Math.max(rough, 0.4);
    for (const _ in extra) return new T.MeshStandardMaterial(Object.assign({ color, metalness: mt, roughness: rg }, extra));
    const k = color + "|" + mt + "|" + rg;
    let m = _matCache.get(k); if (!m) { m = new T.MeshStandardMaterial({ color, metalness: mt, roughness: rg }); _matCache.set(k, m); }
    return m;
  }
  function mesh(geo, m, cast = false, recv = false) { const o = new T.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = recv; return o; }
  const cylX = (r, l, seg = 24) => new T.CylinderGeometry(r, r, l, seg).rotateZ(Math.PI / 2);
  const cylZ = (r, l, seg = 24) => new T.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2);
  function orientY(o, dir) { o.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize()); return o; }

  /* ---------- tubulação realista ---------- */
  function pipe(a, b, r, m, parent) {
    const d = new T.Vector3().subVectors(b, a), len = d.length();
    if (len < 0.001) return null;
    const o = mesh(new T.CylinderGeometry(r, r, len, 24), m);
    o.position.copy(a).addScaledVector(d, 0.5);
    orientY(o, d);
    parent.add(o); return o;
  }
  function elbow(corner, d1, d2, R, r, m, parent, joelho) {
    const u = d2.clone().negate(), z = new T.Vector3().crossVectors(u, d1);
    const C = corner.clone().addScaledVector(d1, -R).addScaledVector(d2, R);
    const o = mesh(new T.TorusGeometry(R, r, 16, 18, Math.PI / 2), m);
    o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(u, d1, z));
    o.position.copy(C); parent.add(o);
    for (const [d, sg] of [[d1, -1], [d2, 1]]) {
      const fim = corner.clone().addScaledVector(d, sg * R);
      if (!joelho) { weld(fim, d, r, parent); continue; }
      // joelho roscado: bolsa mais grossa nas duas pontas, com um aro na boca
      const L = r * 0.9, c = fim.clone().addScaledVector(d, sg * L / 2);
      pipe(c.clone().addScaledVector(d, -L / 2), c.clone().addScaledVector(d, L / 2), r * 1.2, m, parent);
      weld(fim.clone().addScaledVector(d, sg * L), d, r * 1.14, parent);
    }
  }
  function weld(p, dir, r, parent) {
    const ring = mesh(new T.TorusGeometry(r * 1.02, r * 0.12, 8, 24), M.weld, false);
    ring.quaternion.setFromUnitVectors(v3(0, 0, 1), dir); ring.position.copy(p); parent.add(ring);
  }
  function pipeRun(pts, r, m, parent, opt = {}) {
    const R = opt.joelho ? r * 1.35 : opt.bend || r * 3.2, n = pts.length;
    const dirs = []; for (let i = 0; i < n - 1; i++) dirs.push(new T.Vector3().subVectors(pts[i + 1], pts[i]).normalize());
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i].clone(), b = pts[i + 1].clone();
      if (i > 0) a.addScaledVector(dirs[i], R);
      if (i < n - 2) b.addScaledVector(dirs[i], -R);
      pipe(a, b, r, m, parent);
    }
    for (let i = 1; i < n - 1; i++) elbow(pts[i], dirs[i - 1], dirs[i], R, r, m, parent, opt.joelho);
    if (opt.flangeStart) flange(pts[0], dirs[0], r, parent);
    if (opt.flangeEnd) flange(pts[n - 1], dirs[n - 2], r, parent);
  }
  function flange(p, dir, r, parent, bolts = 6) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize()); parent.add(g);
    const R = r * 2.3;
    const fk = "fl" + r.toFixed(4);
    if (!flange._g) flange._g = {};
    if (!flange._g[fk]) { const sh = new T.Shape(); sh.absarc(0, 0, R, 0, Math.PI * 2, false); const ho = new T.Path(); ho.absarc(0, 0, r * 0.82, 0, Math.PI * 2, true); sh.holes.push(ho);
      flange._g[fk] = new T.ExtrudeGeometry(sh, { depth: 0.028, bevelEnabled: false, curveSegments: 32 }).rotateX(-Math.PI / 2).translate(0, -0.014, 0); }
    g.add(mesh(flange._g[fk], M.flange));
    // furo: fundo escuro dentro do cano (aparece como parte oca)
    for (const y of [-0.0008, 0.0008]) { const d = mesh(new T.CircleGeometry(r * 0.84, 28), M.bore, false, false); d.rotation.x = -Math.PI / 2; d.position.y = y; g.add(d); }
    for (let i = 0; i < bolts; i++) {
      const a = i / bolts * Math.PI * 2 + Math.PI / bolts;
      g.add(at(mesh(new T.CylinderGeometry(r * 0.22, r * 0.22, 0.05, 6), M.bolt), v3(Math.cos(a) * R * 0.78, 0, Math.sin(a) * R * 0.78)));
    }
    return g;
  }
  // extremidade aberta de cano (boca oca): aro de parede + fundo escuro
  function openEnd(p, dir, r, parent) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize()); parent.add(g);
    const lip = mesh(new T.TorusGeometry(r * 0.92, r * 0.12, 8, 24), M.steel, false); lip.rotation.x = Math.PI / 2; g.add(lip);
    const d = mesh(new T.CircleGeometry(r * 0.82, 24), M.bore, false, false); d.rotation.x = -Math.PI / 2; d.position.y = 0.0006; g.add(d);
    return g;
  }
  function support(x, z, yPipe, r, parent, axis = "x") {
    const top = yPipe - r - 0.012;
    parent.add(at(mesh(new T.BoxGeometry(0.05, top, 0.05), M.support), v3(x, top / 2, z)));
    parent.add(at(mesh(new T.BoxGeometry(0.16, 0.012, 0.16), M.support), v3(x, 0.006, z)));
    parent.add(at(mesh(new T.BoxGeometry(axis === "x" ? 0.06 : 0.12, 0.014, axis === "x" ? 0.12 : 0.06), M.support), v3(x, top, z)));
    const clampRing = mesh(new T.TorusGeometry(r * 1.15, 0.005, 6, 24, Math.PI), M.bolt);
    clampRing.position.set(x, yPipe, z);
    clampRing.rotation.set(0, axis === "x" ? Math.PI / 2 : 0, 0);
    parent.add(clampRing);
  }
  function screen(w, h) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    let last = "";
    return { tex: t, canvas: c, draw(lines, bg = "#CFE3C9") {
      const key = lines[0] + "|" + (lines[1] || "") + "|" + bg;
      if (key === last) return; last = key;
      const g = c.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = bg === "#1F2A37" ? "#9FE3B0" : "#1F2A37"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `bold ${Math.round(h * 0.4)}px Courier New, monospace`; g.fillText(lines[0], w / 2, h * (lines[1] ? 0.38 : 0.52));
      if (lines[1]) { g.font = `bold ${Math.round(h * 0.2)}px Arial`; g.fillText(lines[1], w / 2, h * 0.78); }
      t.needsUpdate = true;
    } };
  }
  // display de cristal líquido dos transmissores Smar (LD301/TT301): tag, valor com unidade e % da faixa
  function smarScreen(tag, span) {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    let last = "";
    return { tex: t, canvas: c, draw(lines) {
      const key = lines[0] + "|" + (lines[1] || "");
      if (key === last) return; last = key;
      const g = c.getContext("2d"), gr = g.createRadialGradient(118, 100, 20, 128, 128, 140);
      gr.addColorStop(0, "#D3DFBB"); gr.addColorStop(1, "#9DAE88"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#1A2216"; g.textBaseline = "middle"; g.textAlign = "center";
      g.font = "bold 30px Arial"; g.fillText(tag, 128, 64);
      const v = String(lines[0]), u = lines[1] || "";
      let fs = 66; g.font = `bold ${fs}px Arial`; let wv = g.measureText(v).width; if (wv > 150) { fs = Math.floor(fs * 150 / wv); g.font = `bold ${fs}px Arial`; wv = g.measureText(v).width; }
      g.font = "bold 24px Arial"; const wu = g.measureText(u).width, x0 = 128 - (wv + 6 + wu) / 2;
      g.textAlign = "left"; g.font = `bold ${fs}px Arial`; g.fillText(v, x0, 128); g.font = "bold 24px Arial"; g.fillText(u, x0 + wv + 6, 140);
      const n = parseFloat(v.replace(",", ".")); g.textAlign = "center"; g.font = "bold 30px Arial";
      g.fillText(isFinite(n) && span ? (n / span * 100).toFixed(1).replace(".", ",") + " %" : "-- %", 128, 192);
      t.needsUpdate = true;
    } };
  }
  // carcaça de transmissor no estilo Smar: corpo de alumínio, tampas azuis rosqueadas com nervuras, visor e marca
  function smarHousing(g, c, r, len, scr) {
    const alu = mat(0xB4BBC4, 0.65, 0.32), blue = mat(0x4E6BB5, 0.35, 0.42), blueD = mat(0x3D5698, 0.4, 0.45);
    g.add(at(mesh(cylZ(r, len, 40), alu), c));
    const noRay = () => {};
    for (const sg of [1, -1]) {
      const z = c.z + sg * (len / 2 + 0.011);
      g.add(at(mesh(cylZ(r * 1.08, 0.022, 28), blue), v3(c.x, c.y, z)));
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; const rib = at(mesh(new T.BoxGeometry(0.004, 0.004, 0.02), blueD), v3(c.x + Math.cos(a) * r * 1.085, c.y + Math.sin(a) * r * 1.085, z)); rib.raycast = noRay; g.add(rib); }
      g.add(at(mesh(new T.TorusGeometry(r * 0.9, r * 0.07, 8, 28), blue), v3(c.x, c.y, z + sg * 0.011)));
    }
    const zf = c.z + len / 2 + 0.0225;
    if (scr) g.add(at(mesh(new T.CircleGeometry(r * 0.7, 28), new T.MeshBasicMaterial({ map: scr.tex })), v3(c.x, c.y, zf)));
    g.add(at(mesh(new T.CircleGeometry(r * 0.84, 28), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.05, depthWrite: false })), v3(c.x, c.y, zf + 0.001)));
    g.add(at(mesh(new T.PlaneGeometry(r * 0.62, r * 0.17), new T.MeshBasicMaterial({ map: canvasTex(128, 36, (cc) => { cc.clearRect(0, 0, 128, 36); cc.fillStyle = "#D5DDF2"; cc.font = "bold 30px Arial"; cc.textAlign = "center"; cc.fillText("smar", 64, 28); }), transparent: true, depthWrite: false }), false, false), v3(c.x, c.y + r * 0.97, zf + 0.0125)));
    // entradas elétricas laterais (a do lado −x fica tampada com bujão)
    for (const sx of [1, -1]) g.add(at(mesh(cylX(r * 0.3, 0.024, 16), alu), v3(c.x + sx * (r + 0.004), c.y, c.z - len * 0.3)));
    g.add(at(mesh(cylX(r * 0.24, 0.01, 6), M.dark), v3(c.x - r - 0.018, c.y, c.z - len * 0.3)));
  }
  function gland(parent, p, dir, r = 0.009) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(v3(0, 1, 0), dir); g.userData.gland = true; parent.add(g);
    g.add(at(mesh(new T.CylinderGeometry(r * 1.4, r * 1.4, 0.012, 6), M.gland), v3(0, 0.006, 0)));
    g.add(at(mesh(new T.CylinderGeometry(r, r * 1.2, 0.018, 16), M.gland), v3(0, 0.021, 0)));
    g.add(at(mesh(new T.CylinderGeometry(r * 0.6, r * 0.6, 0.03, 10), M.cable), v3(0, 0.042, 0)));
    return g;
  }

  function g_spiral(parent, m) {
    const pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 1.6 - Math.PI * 0.3, rr = 0.112 + 0.02 * i / 24; pts.push(v3(-0.04, 0.17 + Math.sin(a) * rr, Math.cos(a) * rr)); }
    parent.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.022, 12, false), m));
  }
  // registro de esfera (válvula esfera inox 304) com uniões de PPR verde e alavanca amarela que gira 90 graus: alinhada ao tubo = aberto, de través = fechado. Clicável.
  function ballValve(parent, p, dir, r) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(v3(1, 0, 0), dir.clone().normalize()); parent.add(g);
    const ss = mat(0xC4CAD0, 0.85, 0.3), ssD = mat(0xA3AAB1, 0.8, 0.38), ppr = mat(0x2E8B3E, 0.1, 0.55), yel = mat(0xF2C81B, 0.08, 0.45), blue = mat(0x2F6FD0, 0.2, 0.4);
    g.add(mesh(cylX(r * 1.3, r * 3.4, 24), ss));
    g.add(at(mesh(new T.SphereGeometry(r * 1.5, 24, 16), ss), v3(0, 0, 0), v3(1.1, 1, 1)));
    for (const sx of [-1, 1]) {
      g.add(at(mesh(cylX(r * 1.35, r * 1.4, 6), ssD), v3(sx * r * 2.2, 0, 0)));
      g.add(at(mesh(cylX(r * 1.2, r * 0.28, 24), mat(0xF4F4F4, 0.05, 0.5)), v3(sx * r * 2.95, 0, 0)));
      g.add(at(mesh(cylX(r * 1.7, r * 2.4, 6), ppr), v3(sx * r * 4.0, 0, 0)));
    }
    g.add(at(mesh(new T.CylinderGeometry(r * 0.85, r * 1.05, r * 1.4, 18), ss), v3(0, r * 1.75, 0)));
    g.add(at(mesh(new T.CylinderGeometry(r * 0.58, r * 0.58, r * 0.45, 6), ssD), v3(0, r * 2.6, 0)));
    g.add(at(mesh(new T.BoxGeometry(r * 1.2, r * 0.13, r * 0.45), ss), v3(r * 0.8, r * 2.42, 0)));
    const lv = new T.Group(); lv.position.set(0, r * 2.85, 0); g.add(lv);
    lv.add(at(mesh(new T.BoxGeometry(r * 1.4, r * 0.15, r * 0.9), ss), v3(-r * 0.55, 0, 0)));
    const step = mesh(new T.BoxGeometry(r * 1.0, r * 0.15, r * 0.9), ss); step.rotation.z = -0.5; step.position.set(-r * 1.4, r * 0.2, 0); lv.add(step);
    lv.add(at(mesh(new T.BoxGeometry(r * 1.4, r * 0.15, r * 0.9), ss), v3(-r * 2.1, r * 0.4, 0)));
    // empunhadura plástica amarela: perfil arredondado extrudado (topo plano, bordas chanfradas)
    const GL = r * 5.3, GW = r * 0.95, rr = GW / 2 * 0.95, sh = new T.Shape();   // empunhadura longa e fina
    sh.moveTo(-GL / 2 + rr, -GW / 2); sh.lineTo(GL / 2 - rr, -GW / 2); sh.quadraticCurveTo(GL / 2, -GW / 2, GL / 2, -GW / 2 + rr); sh.lineTo(GL / 2, GW / 2 - rr); sh.quadraticCurveTo(GL / 2, GW / 2, GL / 2 - rr, GW / 2);
    sh.lineTo(-GL / 2 + rr, GW / 2); sh.quadraticCurveTo(-GL / 2, GW / 2, -GL / 2, GW / 2 - rr); sh.lineTo(-GL / 2, -GW / 2 + rr); sh.quadraticCurveTo(-GL / 2, -GW / 2, -GL / 2 + rr, -GW / 2);
    const gg = new T.ExtrudeGeometry(sh, { depth: r * 0.3, bevelEnabled: true, bevelThickness: r * 0.1, bevelSize: r * 0.1, bevelSegments: 3, curveSegments: 8 }); gg.rotateX(-Math.PI / 2);
    const grip = mesh(gg, yel); grip.position.set(-r * 4.65, r * 0.12, 0); lv.add(grip);
    const topY = r * 0.12 + r * 0.3 + r * 0.1;                                                          // topo plano da empunhadura
    const lt = canvasTex(256, 96, c => { c.fillStyle = "#F2C81B"; c.fillRect(0, 0, 256, 96); c.fillStyle = "#1A1A1A"; c.font = "bold 30px Arial"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText("OFF", 130, 26); c.fillText("ON", 142, 66); c.font = "bold 56px Arial"; c.fillText("\u21BA", 56, 50); });
    const pl = mesh(new T.PlaneGeometry(r * 1.9, r * 0.62), new T.MeshStandardMaterial({ map: lt, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); pl.rotation.x = -Math.PI / 2; pl.rotation.z = Math.PI; pl.position.set(-r * 5.2, topY + 0.0006, 0); lv.add(pl);
    lv.add(at(mesh(new T.CylinderGeometry(r * 0.46, r * 0.46, r * 0.35, 6), ssD), v3(0, r * 0.3, 0)));
    lv.add(at(mesh(new T.TorusGeometry(r * 0.28, r * 0.08, 8, 18).rotateX(Math.PI / 2), blue), v3(0, r * 0.52, 0)));
    lv.add(at(mesh(new T.CylinderGeometry(r * 0.23, r * 0.23, r * 0.28, 10), ssD), v3(0, r * 0.62, 0)));
    g.scale.setScalar(0.72);
    return { g, lv };
  }
  function handValve(parent, p, dir, r) {
    const { g, lv } = ballValve(parent, p, dir, r);
    S.valves = S.valves || [];
    const vv = { g, lv, open: true, tag: "REG-" + (S.valves.length + 1) }; S.valves.push(vv);
    S.clickables = S.clickables || []; S.clickables.push({ obj: g, tag: vv.tag, fn: () => toggleValve(vv) });
    return g;
  }
  function replacePump() {
    if (!S.pumpBurnt) { tip("A bomba está <b>boa</b>: não precisa substituir.", ""); return; }
    const PL = PLCo(), cmd = !S.ui.emerg && (PL && PL.run ? !!PL.io.Y[0] : !!(S.lvl && S.lvl.pump));
    if (cmd) { tip("Antes de trocar, <b>desligue a bomba</b> (DESLIGA ou emergência).", "bad"); return; }
    S.pumpBurnt = false; S.pumpT = 25; S.pumpSmokeT = 0; S.thermalTrip = false;
    tip("<b>Bomba nova instalada.</b> Confira se os <b>registros estão abertos</b> antes de ligar de novo; se houver falha no inversor, resete-a.", "ok");
  }
  const VALVE_WHERE = ["sucção da bomba", "recalque da bomba", "linha de recalque (descida)", "entrada do tanque"];
  function toggleValve(v) {
    v.open = !v.open; const i = S.valves.indexOf(v), where = VALVE_WHERE[i] || "linha";
    if (!v.open) tip("<b>" + v.tag + "</b> (" + where + ") <b>fechado</b>: a água não passa. Se a bomba estiver ligada, ela trabalha <b>sem vazão</b> e <b>sobreaquece</b>: o inversor vai acusar falha.", "bad");
    else tip("<b>" + v.tag + "</b> (" + where + ") <b>aberto</b>: a água volta a circular e a bomba esfria.", "ok");
  }

  /* ---------- sala (laboratório de eletromecânica) ---------- */
  /* ---------- tela do computador do fundo: logo EducaWEB animado (protetor de tela) ---------- */
  function drawPcScreen(t) {
    const p = S.pcScreen; if (!p) return;
    const c = p.c.getContext("2d"), w = p.c.width, h = p.c.height;
    const bg = c.createRadialGradient(w / 2, h * 0.44, 10, w / 2, h / 2, w * 0.75); bg.addColorStop(0, "#1B3A5C"); bg.addColorStop(1, "#08121C"); c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2), R = 50;
    c.save(); c.translate(w / 2, h * 0.43);
    const gl = c.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.9); gl.addColorStop(0, "rgba(238,122,16," + (0.16 + 0.2 * pulse).toFixed(3) + ")"); gl.addColorStop(1, "rgba(238,122,16,0)"); c.fillStyle = gl; c.beginPath(); c.arc(0, 0, R * 1.9, 0, 7); c.fill();
    for (let k = 0; k < 3; k++) { const a0 = t * (0.9 - 0.3 * k) + k * 2; c.strokeStyle = "rgba(238,122,16," + (0.3 + 0.2 * k) + ")"; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, R + 16 + k * 13, a0, a0 + Math.PI * (0.7 + 0.25 * k)); c.stroke(); }
    for (let i = 0; i < 10; i++) { const a = t * 1.1 + i * Math.PI / 5, r = R + 58 + 6 * Math.sin(t * 2 + i); c.fillStyle = "rgba(245,246,248," + (0.45 + 0.4 * Math.sin(t * 3 + i)).toFixed(3) + ")"; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r * 0.72, 1.8 + (i % 3) * 0.5, 0, 7); c.fill(); }
    c.save(); const sc = R * 2 / 56; c.scale(sc, sc); c.translate(-32, -32);      // logo (viewBox 64): hexágono névoa, L laranja atrás do E tinta
    c.fillStyle = "#F5F6F8"; c.strokeStyle = "#F5F6F8"; c.lineWidth = 5; c.lineJoin = "round"; c.beginPath(); c.moveTo(32, 4); c.lineTo(56, 18); c.lineTo(56, 46); c.lineTo(32, 60); c.lineTo(8, 46); c.lineTo(8, 18); c.closePath(); c.fill(); c.stroke();
    c.save(); c.translate(14, 14); c.scale(0.75, 0.75);
    c.fillStyle = "#EE7A10"; c.fillRect(6, 9, 7, 37); c.fillRect(6, 39, 30, 7);
    const E = [[16, 3, 7, 32], [16, 3, 26, 7], [16, 15.5, 20, 7], [16, 28, 26, 7]];
    c.fillStyle = "#F5F6F8"; for (const [x, y, ww, hh] of E) c.fillRect(x - 1.8, y - 1.8, ww + 3.6, hh + 3.6);
    c.fillStyle = "#0F2236"; for (const [x, y, ww, hh] of E) c.fillRect(x, y, ww, hh);
    c.restore(); c.restore(); c.restore();
    c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 30px 'Bricolage Grotesque', Arial, sans-serif";
    const tw1 = c.measureText("Educa").width, tw2 = c.measureText("WEB").width, x0 = w / 2 - (tw1 + tw2) / 2;
    c.textAlign = "left"; c.fillStyle = "#F5F6F8"; c.fillText("Educa", x0, h * 0.83); c.fillStyle = "#EE7A10"; c.fillText("WEB", x0 + tw1, h * 0.83);
    const bx0 = w * 0.3, bw = w * 0.4, ph = (t * 0.5) % 1.4 - 0.2;       // barra de progresso que corre
    c.fillStyle = "rgba(245,246,248,0.14)"; c.fillRect(bx0, h * 0.93, bw, 3);
    const gx = bx0 + bw * Math.max(0, ph - 0.2), ge = bx0 + bw * Math.min(1, ph + 0.2); if (ge > gx) { c.fillStyle = "#EE7A10"; c.fillRect(gx, h * 0.93, ge - gx, 3); }
    p.t.needsUpdate = true;
  }
  /* ---------- motor elétrico azul azul (W22) simplificado: carcaça aletada, tampas, caixa de ligação, pés, eixo com chaveta e placa ---------- */
  function wegMotor(parent, pos, scale = 1, rotY = 0) {
    const g = new T.Group(); g.position.copy(pos); g.rotation.y = rotY; g.scale.setScalar(scale); parent.add(g);
    const blue = new T.MeshStandardMaterial({ color: 0x1F5FAE, roughness: 0.42, metalness: 0.25 }), blueD = new T.MeshStandardMaterial({ color: 0x174C8C, roughness: 0.45, metalness: 0.25 });
    const blk = mat(0x15171A, 0.2, 0.6), chrome = mat(0xB9C0C7, 0.8, 0.3);
    const add = (geo, m, x, y, z) => { const o = mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    add(cylX(0.072, 0.2, 32), blue, 0, 0, 0);                                                    // carcaça
    { const fins = new T.InstancedMesh(new T.BoxGeometry(0.19, 0.012, 0.006), blueD, 28), d = new T.Object3D();   // aletas de refrigeração
      for (let i = 0; i < 28; i++) { const an = i / 28 * Math.PI * 2; d.position.set(0, Math.sin(an) * 0.075, Math.cos(an) * 0.075); d.rotation.set(Math.PI / 2 - an, 0, 0); d.updateMatrix(); fins.setMatrixAt(i, d.matrix); } g.add(fins); }
    add(cylX(0.077, 0.03, 32), blueD, 0.113, 0, 0);                                              // tampa dianteira (lado do eixo)
    add(cylX(0.036, 0.03, 20), blueD, 0.14, 0, 0);                                               // mancal
    add(cylX(0.013, 0.075, 14), chrome, 0.19, 0, 0); add(new T.BoxGeometry(0.035, 0.0045, 0.006), chrome, 0.2, 0.0125, 0);   // eixo e chaveta
    add(cylX(0.079, 0.075, 32), blueD, -0.13, 0, 0);                                             // tampa traseira com defletor do ventilador
    for (let i = 0; i < 3; i++) { const r = mesh(new T.TorusGeometry(0.0795, 0.0025, 6, 32).rotateY(Math.PI / 2), blue); r.position.set(-0.108 - i * 0.02, 0, 0); g.add(r); }
    add(new T.BoxGeometry(0.075, 0.05, 0.075), blue, -0.02, 0.097, 0); add(new T.BoxGeometry(0.078, 0.008, 0.078), blueD, -0.02, 0.124, 0);   // caixa de ligação e tampa
    for (const sx of [-0.03, -0.01]) add(new T.CylinderGeometry(0.0035, 0.0035, 0.004, 8), chrome, sx, 0.129, 0.025);   // parafusos da tampa
    add(cylZ(0.009, 0.025, 12), blk, -0.02, 0.097, 0.052);                                       // prensa-cabo
    { const te = mesh(new T.TorusGeometry(0.014, 0.004, 8, 14), chrome); te.position.set(0.06, 0.078, 0); g.add(te); }   // olhal de içamento
    for (const fx of [0.07, -0.07]) { add(new T.BoxGeometry(0.06, 0.02, 0.11), blueD, fx, -0.083, 0); for (const fz of [-0.045, 0.045]) add(cylZ(0.006, 0.006, 8), blk, fx, -0.0925, fz); }   // pés com furos
    const pt = canvasTex(160, 80, (c) => { c.fillStyle = '#DCE0E4'; c.fillRect(0, 0, 160, 80); c.fillStyle = '#0B57A4'; c.fillRect(0, 0, 160, 22); c.fillStyle = '#fff'; c.font = 'bold 16px Arial'; c.textAlign = 'left'; c.fillText('MOTOR  W22', 8, 17); c.fillStyle = '#1F2933'; c.font = '12px Arial'; c.fillText('1 CV · 4 polos · 1720 rpm', 8, 42); c.fillText('220/380 V · 60 Hz · IP55', 8, 60); });
    const np = mesh(new T.PlaneGeometry(0.06, 0.03), new T.MeshStandardMaterial({ map: pt, roughness: 0.4, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), false); np.position.set(0.03, 0.0, 0.0735); g.add(np);   // placa de identificação
    return g;
  }
  /* ---------- bancada didática real (fundo do cenário): perfil de alumínio, painéis, medidores, inversor, soft-starter, monitor ---------- */
  function buildRealBench(scene, cx, cz) {
    const g = new T.Group(); g.position.set(cx, 0, cz); scene.add(g);
    const alu = mat(0xD6DADE, 0.5, 0.4), blk = mat(0x1A1C20, 0.2, 0.6), wht = mat(0xF2F3F4, 0.05, 0.5), desk = mat(0x25282D, 0.1, 0.55), gry = mat(0xA7ABB0, 0.05, 0.85);
    const box = (w, h, d, m, x, y, z, p = g) => { const o = mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
    const cyz = (r, l, m, x, y, z, p = g, seg = 16) => { const o = mesh(cylZ(r, l, seg), m); o.position.set(x, y, z); p.add(o); return o; };
    const decal = (tex, rough = 0.6) => new T.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const plane = (w, h, tex, x, y, z, rough = 0.6) => { const o = mesh(new T.PlaneGeometry(w, h), decal(tex, rough), false); o.position.set(x, y, z); g.add(o); return o; };
    const stripe = (w, h, d, x, y, z, p = g) => box(w, h, d, blk, x, y, z, p);
    // ---- estrutura: perfis verticais e travessas com faixa preta
    for (const x of [-0.8, 0.8]) {
      box(0.05, 1.24, 0.05, alu, x, 1.52, -0.2); stripe(0.012, 1.24, 0.004, x, 1.52, -0.173);   // os módulos ficam encaixados na face da frente desta estrutura rasa
      for (const z of [-0.33, 0.33]) box(0.05, 0.82, 0.05, alu, x, 0.49, z);
      for (const z of [-0.33, 0.33]) { const w = mesh(cylX(0.04, 0.03, 16), blk); w.position.set(x, 0.04, z); g.add(w); }
      box(0.04, 0.05, 0.7, alu, x, 0.84, 0);
    }
    box(1.6, 0.05, 0.04, alu, 0, 0.84, 0.33); stripe(1.6, 0.012, 0.004, 0, 0.84, 0.352);
    // ---- tampo preto com borda de alumínio
    box(1.66, 0.04, 0.78, desk, 0, 0.9, 0); box(1.66, 0.07, 0.025, alu, 0, 0.868, 0.39); stripe(1.66, 0.012, 0.004, 0, 0.868, 0.404);
    box(0.025, 0.07, 0.78, alu, -0.83, 0.868, 0); box(0.025, 0.07, 0.78, alu, 0.83, 0.868, 0);
    // ---- compartimento inferior: fundo escuro, prateleira, vitrine de acrílico com motor azul e servomotor
    box(1.56, 0.78, 0.015, blk, 0, 0.5, -0.33); box(1.56, 0.02, 0.62, desk, 0, 0.13, 0);
    box(0.02, 0.72, 0.62, blk, 0.285, 0.5, 0);
    const acr = mesh(new T.BoxGeometry(0.76, 0.62, 0.01), new T.MeshStandardMaterial({ color: 0xE6F0F8, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }), false, false); acr.position.set(-0.115, 0.47, 0.31); g.add(acr);
    for (const [w, h, x, y] of [[0.78, 0.025, -0.115, 0.785], [0.78, 0.025, -0.115, 0.155], [0.025, 0.65, -0.505, 0.47], [0.025, 0.65, 0.275, 0.47]]) box(w, h, 0.03, alu, x, y, 0.31);
    box(0.25, 0.02, 0.04, blk, -0.115, 0.2, 0.33);
    box(0.42, 0.035, 0.34, wht, -0.12, 0.17, -0.02);
    wegMotor(g, v3(-0.24, 0.285, -0.02), 1, 0);   // motor azul na vitrine
    box(0.2, 0.28, 0.2, wht, 0.04, 0.33, -0.05); box(0.12, 0.06, 0.12, mat(0xC4A64A, 0.4, 0.5), 0.04, 0.5, -0.05);
    cyz(0.11, 0.22, blk, 0.55, 0.43, -0.12, g, 28); cyz(0.065, 0.02, mat(0x8A9097, 0.6, 0.4), 0.55, 0.43, 0.0, g, 24); cyz(0.014, 0.05, alu, 0.55, 0.43, 0.02, g, 12);
    // ---- mais detalhe na parte de baixo: laterais cinza, faixas pretas nos perfis da vitrine, puxador, chave amarela, acoplamento e calota amarela do servomotor, parafusos da base
    for (const sx of [-1, 1]) { box(0.015, 0.74, 0.66, mat(0x9AA0A6, 0.2, 0.6), sx * 0.795, 0.5, 0); box(0.006, 0.7, 0.62, mat(0x7E858C, 0.2, 0.6), sx * 0.788, 0.5, 0); }
    for (const [w, h, x, y] of [[0.78, 0.012, -0.115, 0.785], [0.78, 0.012, -0.115, 0.155]]) stripe(w, h, 0.004, x, y, 0.327);
    for (const x of [-0.505, 0.275]) stripe(0.012, 0.65, 0.004, x, 0.47, 0.327);
    box(0.2, 0.025, 0.03, blk, -0.115, 0.13, 0.345); for (const x of [-0.19, -0.04]) box(0.02, 0.03, 0.03, blk, x, 0.145, 0.335);   // puxador da vitrine
    box(0.05, 0.07, 0.035, mat(0xE8C21C, 0.3, 0.5), -0.34, 0.2, 0.24); box(0.04, 0.012, 0.02, blk, -0.34, 0.2, 0.26);              // chave de segurança amarela
    for (const [x, z] of [[-0.3, -0.14], [0.06, -0.14], [-0.3, 0.1], [0.06, 0.1]]) cyz(0.01, 0.014, mat(0xB4BCC4, 0.7, 0.4), x, 0.2, z, g, 10);   // parafusos da base
    cyz(0.04, 0.06, blk, 0.55, 0.43, 0.04, g, 16); box(0.12, 0.05, 0.12, mat(0xE8A400, 0.3, 0.5), 0.55, 0.55, -0.2); box(0.1, 0.05, 0.1, blk, 0.55, 0.3, -0.2);
    const A0 = g.children.length;
    // ---- faixa de comando (liga/desliga, disjuntores, emergência, lâmpadas, tomadas, bornes)
    const px = x => (x + 0.78) * 1024 / 1.56;
    const stripTex = canvasTex(1024, 190, (c, w, h) => {
      c.fillStyle = "#F4F5F6"; c.fillRect(0, 0, w, h);
      const lab = (x, t, y, ww) => { c.fillStyle = "#15181C"; c.fillRect(px(x) - ww / 2, y - 12, ww, 24); c.fillStyle = "#fff"; c.font = "bold 11px Arial"; c.textAlign = "center"; c.fillText(t, px(x), y + 4); };
      lab(-0.62, "LIGA/DESLIGA", 172, 80); lab(-0.45, "DISJUNTOR TRIPOLAR", 172, 110); lab(-0.07, "24Vcc", 168, 44); lab(0.1, "DISJUNTOR BIPOLAR E DR", 172, 130); lab(0.39, "TOMADA 2P+T/220Vca", 172, 150); lab(0.74, "RJ45", 172, 44);
      c.fillStyle = "#0F2236"; c.font = "bold 10px Arial"; c.fillText("220Vca", px(-0.17), 125); c.fillText("10Vcc", px(-0.04), 125);
      c.fillStyle = "#15181C"; c.fillRect(px(0.51), 50, px(0.7) - px(0.51), 92); c.fillStyle = "#fff"; c.font = "bold 10px Arial";
      for (const [x, t] of [[0.525, "R"], [0.55, "S"], [0.575, "T"], [0.6, "N"], [0.625, "PE"], [0.655, "+24"], [0.685, "+10"]]) c.fillText(t, px(x), 96);
    });
    box(1.56, 0.285, 0.02, wht, 0, 1.06, -0.32); plane(1.56, 0.285, stripTex, 0, 1.06, -0.304);
    box(0.085, 0.085, 0.02, mat(0xE8C21C, 0.2, 0.5), -0.62, 1.07, -0.3); cyz(0.026, 0.03, mat(0xCC1F1A, 0.3, 0.45), -0.62, 1.07, -0.285, g, 20); box(0.05, 0.012, 0.012, mat(0xCC1F1A, 0.3, 0.45), -0.62, 1.07, -0.267);
    box(0.05, 0.08, 0.04, wht, -0.46, 1.08, -0.295); box(0.05, 0.08, 0.04, mat(0x2F5FA0, 0.2, 0.5), -0.44, 1.08, -0.297); box(0.14, 0.012, 0.045, wht, -0.45, 1.125, -0.296);
    cyz(0.034, 0.012, mat(0xE8C21C, 0.3, 0.5), -0.3, 1.07, -0.298, g, 24); cyz(0.027, 0.02, mat(0xCC1F1A, 0.3, 0.45), -0.3, 1.07, -0.29, g, 20);
    for (const [x, y, col, em] of [[-0.17, 1.09, 0x2EBE4E, 0x0E5A1E], [-0.04, 1.09, 0xEE9A1E, 0x7A4A08], [-0.1, 1.0, 0xE8EDF2, 0x555B62]]) cyz(0.017, 0.018, new T.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: 0.5, roughness: 0.4 }), x, y, -0.298, g, 20);
    box(0.13, 0.075, 0.04, wht, 0.1, 1.06, -0.297); box(0.012, 0.03, 0.012, blk, 0.145, 1.07, -0.272);
    for (const x of [0.33, 0.45]) { cyz(0.03, 0.02, mat(0xD6342A, 0.2, 0.5), x, 1.06, -0.298, g, 24); cyz(0.018, 0.012, mat(0xA82219, 0.2, 0.5), x, 1.06, -0.287, g, 20); }
    box(0.19, 0.095, 0.014, blk, 0.605, 1.09, -0.304);
    { const cols = [0xEDEDED, 0xEDEDED, 0xEDEDED, 0x2B67C7, 0x2EA84F, 0xCC1F1A, 0xCC1F1A, 0x15181C, 0x2EA84F], jg = cylZ(0.0075, 0.012, 10);
      for (const y of [1.12, 1.06]) cols.forEach((cc, i) => { const o = mesh(jg, mat(cc, 0.2, 0.5)); o.position.set(0.53 + i * 0.0225, y, -0.297); g.add(o); }); }
    box(0.04, 0.04, 0.015, blk, 0.745, 1.075, -0.298);
    const A1 = g.children.length;
    // ---- travessas
    for (const y of [1.215, 1.532, 1.74]) { box(1.6, 0.035, 0.14, alu, 0, y, -0.245); stripe(1.6, 0.01, 0.004, 0, y, -0.174); }
    box(1.56, 0.5, 0.012, gry, 0, 1.88, -0.3); box(1.56, 0.3, 0.012, gry, 0, 1.38, -0.325);
    // ---- desenhos esquemáticos (placas pretas com símbolos)
    const schem = (c, x, y, w, h, mot) => {
      c.fillStyle = "#101216"; c.fillRect(x, y, w, h); c.strokeStyle = "#E8EAEC"; c.lineWidth = 1.2; c.fillStyle = "#E8EAEC";
      for (let i = 0; i < 3; i++) { const xx = x + w * (0.2 + i * 0.2); c.beginPath(); c.moveTo(xx, y + h * 0.08); c.lineTo(xx, y + h * 0.45); c.stroke(); c.beginPath(); c.moveTo(xx - 5, y + h * 0.22); c.lineTo(xx + 5, y + h * 0.3); c.stroke(); }
      c.beginPath(); c.moveTo(x + w * 0.82, y + h * 0.1); c.lineTo(x + w * 0.82, y + h * 0.7); c.stroke(); c.strokeRect(x + w * 0.72, y + h * 0.35, 12, 18);
      if (mot) { c.beginPath(); c.arc(x + w * 0.36, y + h * 0.78, Math.min(w, h) * 0.13, 0, 7); c.stroke(); c.font = "bold 10px Arial"; c.textAlign = "center"; c.fillText("M", x + w * 0.36, y + h * 0.8); }
    };
    const B0 = g.children.length;
    // ---- linha 2: três painéis (inversor CFW500, contatores, soft-starter SSW07)
    const rowTex = canvasTex(1024, 290, (c, w, h) => {
      c.fillStyle = "#F3F4F5"; c.fillRect(0, 0, w, h); c.strokeStyle = "#C5CACF"; c.lineWidth = 3; for (const x of [341, 683]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      schem(c, 140, 28, 130, 190, true); schem(c, 430, 118, 200, 160, true); schem(c, 760, 100, 70, 80, false);
      c.fillStyle = "#15181C"; c.font = "bold 9px Arial"; c.textAlign = "center"; c.fillText("DESLIGA/LIGA", 322, 188); c.fillText("DESLIGA/LIGA", 640, 105);
      for (let i = 0; i < 26; i++) { c.strokeStyle = i % 2 ? "#C9302C" : "#E7E7E7"; c.lineWidth = 2; c.beginPath(); c.moveTo(440 + i * 7, 14); c.quadraticCurveTo(445 + i * 7, 45, 438 + i * 7 + (i % 3) * 3, 78); c.stroke(); }
    });
    box(1.56, 0.3, 0.012, wht, 0, 1.375, -0.322); plane(1.56, 0.3, rowTex, 0, 1.375, -0.309);
    const contactor = (x, y, w) => { box(w, 0.075, 0.045, mat(0xE4E7EA, 0.1, 0.5), x, y, -0.29); box(w * 0.96, 0.02, 0.048, mat(0x3A3F46, 0.2, 0.5), x, y + 0.02, -0.288); box(w * 0.5, 0.012, 0.05, mat(0xCC2A24, 0.2, 0.5), x, y - 0.02, -0.286); };
    const breaker = (x, y) => { box(0.04, 0.075, 0.045, mat(0xEFE9DF, 0.1, 0.5), x, y, -0.29); box(0.02, 0.025, 0.05, mat(0xB32823, 0.2, 0.5), x, y + 0.01, -0.286); };
    breaker(-0.64, 1.38); contactor(-0.585, 1.38, 0.05); contactor(-0.585, 1.46, 0.05);
    breaker(-0.14, 1.46); for (const x of [-0.1, -0.04, 0.02]) contactor(x, 1.46, 0.05); breaker(-0.14, 1.36);
    breaker(0.31, 1.46); contactor(0.36, 1.46, 0.05); breaker(0.31, 1.38);
    box(0.085, 0.175, 0.07, mat(0xC7D2E0, 0.3, 0.45), -0.745, 1.4, -0.26); box(0.06, 0.04, 0.012, mat(0x1C2230, 0.3, 0.4), -0.745, 1.45, -0.222); box(0.06, 0.04, 0.012, mat(0xE5EAF0, 0.2, 0.5), -0.745, 1.4, -0.222);
    box(0.08, 0.18, 0.065, mat(0x4A74C9, 0.3, 0.45), 0.4, 1.31, -0.26); box(0.06, 0.07, 0.01, mat(0xDCE6F5, 0.2, 0.5), 0.4, 1.3, -0.226); box(0.07, 0.03, 0.01, mat(0x2B2F36, 0.3, 0.5), 0.4, 1.36, -0.226);
    { const jg = cylZ(0.0065, 0.012, 10);
      for (const [row, y] of [[0, 1.265], [1, 1.24]]) for (let i = 0; i < 11; i++) { const col = row ? (i % 3 === 0 ? 0xE8C21C : 0x2B67C7) : (i === 6 ? 0xCC1F1A : i === 10 ? 0x15181C : 0x2B67C7); const o = mesh(jg, mat(col, 0.2, 0.5)); o.position.set(-0.64 + i * 0.027, y, -0.298); g.add(o); } }
    cyz(0.024, 0.018, mat(0xCC1F1A, 0.3, 0.45), -0.31, 1.47, -0.295, g, 20); cyz(0.015, 0.03, blk, -0.31, 1.385, -0.292, g, 16); box(0.004, 0.025, 0.004, wht, -0.31, 1.385, -0.274);
    cyz(0.015, 0.03, blk, 0.2, 1.42, -0.292, g, 16);
    const B1 = g.children.length;
    for (let i = A0; i < A1; i++) g.children[i].position.z += 0.12;     // faixa de comando e linha 2: coladas na face da frente
    for (let i = B0; i < B1; i++) g.children[i].position.z += 0.12;
    // ---- linha 3: três caixas brancas com contator, painel esquemático e seletor
    const boxTex = canvasTex(512, 180, (c, w, h) => { c.fillStyle = "#F4F5F6"; c.fillRect(0, 0, w, h); schem(c, 240, 18, 150, 140, true); c.fillStyle = "#15181C"; c.font = "bold 9px Arial"; c.textAlign = "center"; c.fillText("DESLIGA / LIGA", 440, 115); });
    for (const [x, w] of [[-0.536, 0.4], [0.04, 0.37], [0.44, 0.37]]) {
      box(w, 0.175, 0.12, wht, x, 1.63, -0.24); const t = mesh(new T.PlaneGeometry(w, 0.175), decal(boxTex)); t.position.set(x, 1.63, -0.174); g.add(t);
      box(0.05, 0.08, 0.04, mat(0xE4E7EA, 0.1, 0.5), x - w * 0.36, 1.63, -0.157); box(0.04, 0.08, 0.04, mat(0xEFE9DF, 0.1, 0.5), x - w * 0.36 - 0.05, 1.63, -0.157);
      cyz(0.014, 0.03, blk, x + w * 0.38, 1.67, -0.16, g, 16);
    }
    // ---- linha 4: medidores (mA, A, V)
    const dial = (label, max, ticks) => canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = "#F4F5F6"; c.fillRect(0, 0, w, h); c.fillStyle = "#17191D"; c.fillRect(40, 20, 176, 150); c.fillStyle = "#F7F7F7"; c.fillRect(46, 26, 164, 138);
      c.strokeStyle = "#222"; c.lineWidth = 1.5; c.fillStyle = "#222"; c.font = "bold 9px Arial"; c.textAlign = "center";
      for (let i = 0; i <= ticks; i++) { const a = Math.PI * (1.2 + 0.6 * i / ticks), r0 = 78, r1 = i % 2 ? 84 : 90; c.beginPath(); c.moveTo(128 + Math.cos(a) * r0, 150 + Math.sin(a) * r0); c.lineTo(128 + Math.cos(a) * r1, 150 + Math.sin(a) * r1); c.stroke(); if (i % 2 === 0) c.fillText(String(Math.round(max * i / ticks)), 128 + Math.cos(a) * 70, 150 + Math.sin(a) * 70 + 3); }
      c.font = "bold 22px Arial"; c.fillText(label, 100, 80); c.lineWidth = 2.5; c.beginPath(); c.moveTo(118, 152); c.lineTo(78, 112); c.stroke();
      c.fillStyle = "#101216"; c.beginPath(); c.arc(188, 148, 12, 0, 7); c.fill();
      c.fillStyle = "#15181C"; c.fillRect(88, 196, 80, 24); c.fillStyle = "#fff"; c.font = "bold 14px Arial"; c.fillText(label, 128, 214);
      c.fillStyle = "#B8232A"; c.beginPath(); c.arc(50, 208, 11, 0, 7); c.fill(); c.beginPath(); c.arc(206, 208, 11, 0, 7); c.fill();
    });
    [[-0.29, "mA", 500, 10], [-0.06, "A", 6, 6], [0.2, "V", 250, 10]].forEach(([x, l, mx, tk]) => { box(0.225, 0.25, 0.12, wht, x, 1.88, -0.24); const t = mesh(new T.PlaneGeometry(0.225, 0.25), decal(dial(l, mx, tk), 0.5)); t.position.set(x, 1.88, -0.174); g.add(t); });
    // ---- cobertura (aba de alumínio com faixa preta e luminária)
    box(1.74, 0.045, 0.5, alu, 0, 2.15, -0.1); stripe(1.74, 0.012, 0.004, 0, 2.15, 0.152); box(1.7, 0.012, 0.44, wht, 0, 2.123, -0.1);
    box(1.4, 0.01, 0.12, new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 }), 0, 2.115, -0.02);
    for (const x of [-0.87, 0.87]) box(0.06, 0.06, 0.06, blk, x, 2.15, 0.155);
    // ---- computador all-in-one (ital) em braço articulado de mesa; teclado e mouse sem fio
    const dkg = mat(0x2A2D32, 0.4, 0.45), body = mat(0x14161A, 0.3, 0.45);
    const pcC = document.createElement("canvas"); pcC.width = 384; pcC.height = 216; const scr = new T.CanvasTexture(pcC); scr.colorSpace = T.SRGBColorSpace; scr.anisotropy = 4; S.pcScreen = { c: pcC, t: scr }; drawPcScreen(0);
    const lbl = canvasTex(128, 32, (c, w, h) => { c.fillStyle = "#14161A"; c.fillRect(0, 0, w, h); c.fillStyle = "#C9CDD2"; c.font = "bold 20px Arial"; c.textAlign = "center"; c.fillText("ital", 64, 23); });
    const mon = new T.Group(); mon.position.set(0.3, 1.4, 0.0); g.add(mon);
    box(0.6, 0.35, 0.016, body, 0, 0.012, 0, mon);                                              // painel fino
    box(0.6, 0.038, 0.02, body, 0, -0.177, 0.0, mon);                                          // queixo
    box(0.5, 0.25, 0.028, body, 0, 0.0, -0.022, mon);                                          // corpo do computador atrás da tela
    { const sc = mesh(new T.PlaneGeometry(0.578, 0.32), new T.MeshStandardMaterial({ map: scr, roughness: 0.2, metalness: 0, emissive: 0xffffff, emissiveMap: scr, emissiveIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); sc.position.set(0, 0.016, 0.0085); mon.add(sc); }
    { const lb = mesh(new T.PlaneGeometry(0.05, 0.0125), decal(lbl)); lb.position.set(0, -0.177, 0.0105); mon.add(lb); }
    cyz(0.003, 0.002, mat(0x2A3140, 0.2, 0.4), 0, 0.18, 0.009, mon, 10);                      // webcam
    box(0.1, 0.1, 0.008, dkg, 0, 0.0, -0.04, mon);                                              // placa VESA
    // braço articulado: base com grampo, coluna, dois segmentos e cabeçote
    box(0.1, 0.012, 0.1, dkg, 0.68, 0.926, -0.1); box(0.05, 0.02, 0.05, dkg, 0.68, 0.91, -0.1);
    const jt = (p, r) => { const o = mesh(new T.SphereGeometry(r, 14, 10), dkg); o.position.copy(p); g.add(o); };
    const P0 = v3(0.68, 0.93, -0.1), P1 = v3(0.68, 1.2, -0.1), P2 = v3(0.5, 1.26, -0.06), P3 = v3(0.31, 1.38, -0.045);
    pipe(P0, P1, 0.017, dkg, g); jt(P1, 0.024); pipe(P1, P2, 0.014, dkg, g); jt(P2, 0.021); pipe(P2, P3, 0.013, dkg, g); jt(P3, 0.019);
    { const cv = new T.CatmullRomCurve3([v3(0.3, 1.24, -0.05), v3(0.42, 1.12, -0.06), v3(0.62, 0.99, -0.1), v3(0.68, 0.93, -0.2), v3(0.68, 0.925, -0.32)]); g.add(mesh(new T.TubeGeometry(cv, 24, 0.004, 6, false), blk)); }   // único cabo de energia
    // teclado compacto e mouse sem fio (sem cabos)
    const kb = canvasTex(256, 96, (c, w, h) => { c.fillStyle = "#101216"; c.fillRect(0, 0, w, h); c.fillStyle = "#2A2D33"; for (let r = 0; r < 5; r++) for (let k = 0; k < 17; k++) c.fillRect(6 + k * 14.5, 8 + r * 16, 12, 13); c.fillRect(175, 8, 70, 80); });
    { const k = mesh(new T.BoxGeometry(0.43, 0.012, 0.135), mat(0x15171B, 0.2, 0.6)); k.position.set(0.22, 0.926, 0.16); k.rotation.x = -0.05; g.add(k);
      const kt = mesh(new T.PlaneGeometry(0.42, 0.125), decal(kb)); kt.rotation.x = -Math.PI / 2 - 0.05; kt.position.set(0.22, 0.9335, 0.16); g.add(kt); }
    { const m = mesh(new T.SphereGeometry(0.03, 20, 12), mat(0x14161A, 0.3, 0.45)); m.scale.set(0.85, 0.5, 1.45); m.position.set(0.55, 0.93, 0.17); g.add(m); box(0.004, 0.004, 0.018, mat(0x3A3F46, 0.3, 0.5), 0.55, 0.947, 0.155); }
    return g;
  }

  function buildRoom(scene) {
    const RX = 5, RZ0 = -4, RZ1 = 5, RH = 3.2, steelRoom = mat(0xB4BCC4, 0.7, 0.4);
    // Piso granitina leve: mantém a referência visual de chão com textura procedural de baixa resolução.
    const floorTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#8A8C90"; g.fillRect(0, 0, w, h);
      const cols = ["#5A5C60", "#46484C", "#9EA1A5", "#B9BCC0", "#6C6F73", "#3A3C40", "#A9ACB0"];
      for (let k = 0; k < 5200; k++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; const sz = Math.random() < 0.85 ? 1 + Math.random() * 2 : 2 + Math.random() * 4; g.globalAlpha = 0.3 + Math.random() * 0.5; g.fillRect(Math.random() * w, Math.random() * h, sz, sz * (0.6 + Math.random() * 0.8)); }
      g.globalAlpha = 1; g.strokeStyle = "#4C4E52"; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
    }, [10, 9]);
    const floor = mesh(new T.PlaneGeometry(RX * 2, RZ1 - RZ0), mat(0xffffff, 0, 0.8, { map: floorTex }), false, false);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (RZ0 + RZ1) / 2); scene.add(floor);
    // paredes brancas
    const wall = mat(0xF3F4F5, 0.0, 0.85);
    const back = mesh(new T.PlaneGeometry(RX * 2, RH), wall, false, true); back.position.set(0, RH / 2, RZ0); scene.add(back);
    const left = mesh(new T.PlaneGeometry(RZ1 - RZ0, RH), wall, false, true); left.rotation.y = Math.PI / 2; left.position.set(-RX, RH / 2, (RZ0 + RZ1) / 2); scene.add(left);
    const right = mesh(new T.PlaneGeometry(RZ1 - RZ0, RH), wall, false, true); right.rotation.y = -Math.PI / 2; right.position.set(RX, RH / 2, (RZ0 + RZ1) / 2); scene.add(right);
    // parede da frente (antes não existia: aparecia o fundo branco do cenário). Mural desenhado no código; para usar uma imagem sua, salve "fundo-sala.jpg" (proporção 10:3,2) na pasta do site
    { const PPM = 200, mural = canvasTex(10 * PPM, 3.2 * PPM, (c, w, h) => {
        c.fillStyle = "#F3F4F5"; c.fillRect(0, 0, w, h);
        const X = m => m * PPM, Y = m => h - m * PPM;
        // painel azul do mural, com faixa laranja
        const px = X(2.3), pw = X(5.6), py = Y(2.7), ph = 2.0 * PPM;
        c.fillStyle = "#1E3A5F"; c.beginPath(); c.roundRect(px, py, pw, ph, 14); c.fill();
        c.fillStyle = "#E87722"; c.fillRect(px, py + ph - 10, pw, 10);
        c.strokeStyle = "rgba(255,255,255,0.08)"; c.lineWidth = 1; for (let x = px + 20; x < px + pw; x += 20) { c.beginPath(); c.moveTo(x, py); c.lineTo(x, py + ph - 10); c.stroke(); }
        // desenho esquemático da bancada (linha branca): tanque, bomba, válvula e instrumentos
        c.strokeStyle = "#FFFFFF"; c.fillStyle = "#FFFFFF"; c.lineWidth = 4; c.lineJoin = "round";
        c.save(); c.translate(px + 865, py + 90); c.scale(0.78, 0.78);
        const bx = 0, by = 0;
        c.strokeRect(bx, by, 150, 190); c.fillStyle = "rgba(79,168,232,0.55)"; c.fillRect(bx + 2, by + 90, 146, 98);
        c.strokeStyle = "#FFFFFF"; c.beginPath(); c.moveTo(bx, by + 150); c.lineTo(bx - 120, by + 150); c.lineTo(bx - 120, by + 205); c.stroke();
        c.beginPath(); c.arc(bx - 190, by + 205, 36, 0, 7); c.stroke(); c.beginPath(); c.moveTo(bx - 190, by + 169); c.lineTo(bx - 154, by + 205); c.lineTo(bx - 190, by + 241); c.stroke();
        c.beginPath(); c.moveTo(bx - 120, by + 205); c.lineTo(bx - 154, by + 205); c.moveTo(bx - 226, by + 205); c.lineTo(bx - 300, by + 205); c.lineTo(bx - 300, by + 20); c.lineTo(bx + 70, by + 20); c.lineTo(bx + 70, by); c.stroke();
        c.beginPath(); c.moveTo(bx - 140, by + 20); c.lineTo(bx - 110, by + 36); c.lineTo(bx - 110, by + 4); c.closePath(); c.moveTo(bx - 80, by + 20); c.lineTo(bx - 110, by + 36); c.lineTo(bx - 110, by + 4); c.closePath(); c.stroke();
        const bolha = (x, y, t1, t2) => { c.fillStyle = "#1E3A5F"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 34, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x - 34, y); c.lineTo(x + 34, y); c.stroke(); c.fillStyle = "#fff"; c.font = "bold 26px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t1, x, y - 15); c.fillText(t2, x, y + 17); };
        bolha(bx + 250, by + 40, "LIT", "101"); bolha(bx + 250, by + 130, "TT", "104"); bolha(bx - 330 + 60, by + 90, "FIT", "102");
        c.lineWidth = 2.5; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(bx + 150, by + 60); c.lineTo(bx + 216, by + 40); c.moveTo(bx + 150, by + 120); c.lineTo(bx + 216, by + 130); c.stroke(); c.setLineDash([]); c.restore();
        // textos
        c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = "#FFFFFF"; c.font = "bold 54px Arial"; c.fillText("Bancada de", px + 40, py + 80); c.fillText("Instrumentação", px + 40, py + 140);
        c.fillStyle = "#E87722"; c.font = "bold 27px Arial"; c.fillText("Nível · Temperatura · Vazão · Pressão", px + 40, py + 200);
        c.fillStyle = "#CFE3F5"; c.font = "22px Arial"; c.fillText("Controlar é comparar: medir, decidir e atuar", px + 40, py + 250);
        // rodapé
        c.fillStyle = "#8E959C"; c.fillRect(0, h - 16, w, 16);
      });
      const fw = mesh(new T.PlaneGeometry(RX * 2, RH), mat(0xFFFFFF, 0, 0.85, { map: mural }), false, true); fw.rotation.y = Math.PI; fw.position.set(0, RH / 2, RZ1); scene.add(fw);
      // imagem própria (opcional): se existir fundo-sala.jpg na pasta do site, ela substitui o mural
      const img = new Image(); img.onload = () => { const t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; fw.material.map = t; fw.material.needsUpdate = true; };
      img.src = "fundo-sala.jpg?v=" + (window.__BUILD || "");
      // porta de saída
      const dm = mat(0x8E959C, 0.2, 0.55), dk = mat(0x3A3F45, 0.3, 0.6);
      fw.parent.add(at(mesh(new T.BoxGeometry(1.0, 2.14, 0.05), dm, false), v3(-3.4, 1.07, RZ1 - 0.03)));
      fw.parent.add(at(mesh(new T.BoxGeometry(0.07, 0.05, 0.08), dk, false), v3(-3.0, 1.0, RZ1 - 0.07)));
      fw.parent.add(at(mesh(new T.BoxGeometry(0.4, 0.14, 0.02), mat(0x1FA85A, 0, 0.5, { emissive: 0x0E6E36, emissiveIntensity: 0.8 }), false), v3(-3.4, 2.3, RZ1 - 0.012))); }
    // forro com luminárias de LED
    const ceilTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#F5F6F6'; g.fillRect(0, 0, w, h); g.fillStyle = '#C9CDD1'; g.fillRect(0, 0, 3, h); g.fillStyle = '#FFFFFF'; g.fillRect(3, 0, 2, h); }, [RX * 2 / 0.2, 1]);   // forro de lambri com frisos a cada 20 cm
    const ceil = mesh(new T.PlaneGeometry(RX * 2, RZ1 - RZ0), mat(0xffffff, 0, 0.9, { map: ceilTex, emissive: 0xE4E4E0, emissiveMap: ceilTex, emissiveIntensity: 0.5 }), false, true);   // forro iluminado pelas lâmpadas (falso, sem luz real)
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, RH, (RZ0 + RZ1) / 2); scene.add(ceil);
    const ledM = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.6 });
    const glowTex = canvasTex(32, 128, (g, w, h) => {   // brilho em forma de tubo: forte no centro, some nas bordas e nas pontas
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in';
      const ge = g.createLinearGradient(0, 0, 0, h); ge.addColorStop(0, 'rgba(0,0,0,0)'); ge.addColorStop(0.08, 'rgba(0,0,0,1)'); ge.addColorStop(0.92, 'rgba(0,0,0,1)'); ge.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ge; g.fillRect(0, 0, w, h); });
    const glowTube = new T.MeshBasicMaterial({ map: glowTex, color: 0xFFF6E0, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const fixM = mat(0xE9ECEF, 0.3, 0.5), tubeG = new T.CylinderGeometry(0.0125, 0.0125, 1.14, 12).rotateX(Math.PI / 2);
    for (const x of [-2.6, 0, 2.6]) for (const z of [-2.4, 0.4, 3.2]) {   // calhas fluorescentes de duas lâmpadas
      scene.add(at(mesh(new T.BoxGeometry(0.24, 0.045, 1.24), fixM, false), v3(x, RH - 0.0225, z)));
      scene.add(at(mesh(new T.BoxGeometry(0.05, 0.006, 1.2), mat(0xC4C9CE, 0.5, 0.4), false), v3(x, RH - 0.048, z)));   // refletor central
      for (const dx of [-0.06, 0.06]) { scene.add(at(mesh(tubeG, ledM, false, false), v3(x + dx, RH - 0.05, z))); const gt = mesh(new T.PlaneGeometry(0.1, 1.2).rotateX(Math.PI / 2), glowTube, false, false); gt.position.set(x + dx, RH - 0.056, z); gt.renderOrder = 3; scene.add(gt); }   // brilho só em volta do tubo
      for (const sz of [-1, 1]) scene.add(at(mesh(new T.BoxGeometry(0.2, 0.03, 0.02), mat(0xB9BEC4, 0.4, 0.5), false), v3(x, RH - 0.045, z + sz * 0.6)));
    }
    // rodapé de granito
    const skirt = mat(0x8F8C86, 0.05, 0.4);
    scene.add(at(mesh(new T.BoxGeometry(RX * 2, 0.08, 0.02), skirt, false), v3(0, 0.04, RZ0 + 0.01)));
    scene.add(at(mesh(new T.BoxGeometry(0.02, 0.08, RZ1 - RZ0), skirt, false), v3(-RX + 0.01, 0.04, (RZ0 + RZ1) / 2)));
    scene.add(at(mesh(new T.BoxGeometry(0.02, 0.08, RZ1 - RZ0), skirt, false), v3(RX - 0.01, 0.04, (RZ0 + RZ1) / 2)));
    // janelas com caixilho azul
    const blue = mat(0x1E4FB4, 0.35, 0.45), glass = new T.MeshBasicMaterial({ color: 0x48515A });   // vidro escuro e empoeirado, como nas fotos (dá para ver a oficina do outro lado)
    const louverM = new T.MeshStandardMaterial({ color: 0x5B646E, roughness: 0.3, metalness: 0.15 });
    const windowAt = (cx) => {
      const W = 2.0, H = 1.95, y0 = 0.95, z = RZ0 + 0.02;
      scene.add(at(mesh(new T.PlaneGeometry(W, H), glass, false, false), v3(cx, y0 + H / 2, z)));
      const bar = (w, h, x, y) => scene.add(at(mesh(new T.BoxGeometry(w, h, 0.05), blue, false), v3(x, y, z + 0.02)));
      bar(W + 0.08, 0.07, cx, y0); bar(W + 0.08, 0.07, cx, y0 + H); bar(0.07, H, cx - W / 2, y0 + H / 2); bar(0.07, H, cx + W / 2, y0 + H / 2); bar(0.05, H, cx, y0 + H / 2);
      for (let i = 1; i < 12; i++) bar(W, 0.022, cx, y0 + i * H / 12);
      for (let i = 0; i < 12; i++) for (const sx of [-1, 1]) { const sl = mesh(new T.BoxGeometry(W / 2 - 0.06, H / 12 * 1.1, 0.005), louverM, false); sl.rotation.x = -0.32; sl.position.set(cx + sx * W / 4, y0 + (i + 0.5) * H / 12, z + 0.035); scene.add(sl); }   // lâminas de vidro inclinadas
      scene.add(at(mesh(new T.BoxGeometry(W + 0.14, 0.05, 0.1), mat(0xF1F2F3, 0.05, 0.6), false), v3(cx, y0 - 0.06, z + 0.04)));
      scene.add(at(mesh(new T.BoxGeometry(W + 0.2, 0.03, 0.12), mat(0xE6E7E8, 0.05, 0.5), false), v3(cx, y0 - 0.03, z + 0.06)));
    };
    windowAt(-1.55); windowAt(1.75);
    // ar-condicionado piso-teto (bege), suspenso no forro, com grade preta, aleta e tubulação de cobre isolada
    const ac = new T.Group(); ac.position.set(0.1, RH - 0.2, RZ0 + 0.55); scene.add(ac);
    {   // Fujitsu piso-teto ABBG45LRTA (linha ABBG/ABBH; unidade interna típica ~166-170 x 24 x 70 cm): corpo baixo e largo (1,66 x 0,24 x 0,70 m), cantos arredondados, frente inclinada com a saída de ar escura e aleta motorizada, grade de retorno embaixo
      const AW = 1.66, AH = 0.24, AD = 0.70, cream = new T.MeshStandardMaterial({ color: 0xEFEADC, roughness: 0.42, metalness: 0.05 });
      const sh = new T.Shape(), hx = AD / 2, hy = AH / 2;   // perfil lateral em cunha: x = profundidade (frente +), y = altura; a frente é fina
      sh.moveTo(-hx + 0.03, -hy); sh.lineTo(hx - 0.24, -hy); sh.lineTo(hx - 0.04, -hy + 0.055);             // fundo plano e rampa fina até a saída de ar
      sh.quadraticCurveTo(hx, -hy + 0.07, hx, -hy + 0.095); sh.lineTo(hx, hy - 0.1);                           // lábio frontal fino
      sh.quadraticCurveTo(hx, hy - 0.05, hx - 0.14, hy - 0.025); sh.lineTo(-hx + 0.05, hy);                    // o topo desce suavemente para a frente
      sh.quadraticCurveTo(-hx, hy, -hx, hy - 0.04); sh.lineTo(-hx, -hy + 0.04); sh.quadraticCurveTo(-hx, -hy, -hx + 0.03, -hy);
      const eg = new T.ExtrudeGeometry(sh, { depth: AW - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.03, bevelSegments: 4, curveSegments: 8 });   // pontas arredondadas (leve)
      eg.translate(0, 0, -(AW - 0.2) / 2); eg.rotateY(-Math.PI / 2);
      ac.add(mesh(eg, cream));
      // saída de ar: rasgo escuro na rampa frontal, com aleta (flap) bege inclinada e lâminas verticais
      const ramp = Math.atan2(0.07, 0.18);
      const slot = mesh(new T.BoxGeometry(AW - 0.2, 0.012, 0.15), new T.MeshStandardMaterial({ color: 0x15171A, roughness: 0.6 }), false); slot.position.set(0, -hy + 0.008, hx - 0.104); slot.rotation.x = -ramp; ac.add(slot);
      const flap = mesh(new T.BoxGeometry(AW - 0.24, 0.006, 0.09), cream, false); flap.position.set(0, -hy - 0.016, hx - 0.05); flap.rotation.x = -0.5; ac.add(flap);
      { const vn = new T.InstancedMesh(new T.BoxGeometry(0.003, 0.03, 0.12), new T.MeshStandardMaterial({ color: 0x2B2F34, roughness: 0.6 }), 32), m4 = new T.Matrix4(); for (let i = 0; i < 32; i++) { m4.setPosition(-(AW - 0.3) / 2 + i * (AW - 0.3) / 31, -hy + 0.014, hx - 0.108); vn.setMatrixAt(i, m4); } ac.add(vn); }
      // grade de retorno embaixo (atrás), com lâminas
      const gr = mesh(new T.BoxGeometry(AW - 0.3, 0.008, 0.3), new T.MeshStandardMaterial({ color: 0x1B1D21, roughness: 0.7 }), false); gr.position.set(0, -hy - 0.004, -0.12); ac.add(gr);
      { const sl = new T.InstancedMesh(new T.BoxGeometry(AW - 0.32, 0.004, 0.008), new T.MeshStandardMaterial({ color: 0xD9D4C6, roughness: 0.5 }), 16), m4 = new T.Matrix4(); for (let i = 0; i < 16; i++) { m4.setPosition(0, -hy - 0.0085, -0.26 + i * 0.019); sl.setMatrixAt(i, m4); } ac.add(sl); }
      // logotipo vermelho FUJITSU e janela do display à direita
      const logo = canvasTex(256, 48, (c) => { c.clearRect(0, 0, 256, 48); c.fillStyle = '#D6202A'; c.font = 'italic bold 34px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FUJITSU', 128, 26); });
      const lg = mesh(new T.PlaneGeometry(0.2, 0.0375), new T.MeshBasicMaterial({ map: logo, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), false); lg.position.set(-0.5, 0.0, hx + 0.036); lg.renderOrder = 4; ac.add(lg);
      const dsp = mesh(new T.PlaneGeometry(0.14, 0.04), new T.MeshStandardMaterial({ color: 0x2A2F36, roughness: 0.2, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), false); dsp.position.set(0.55, 0.0, hx + 0.036); dsp.renderOrder = 4; ac.add(dsp);
      for (const [dx, col] of [[0.5, 0x2EE07A], [0.53, 0xE0A21F], [0.56, 0x3A8DE0]]) { const led = mesh(new T.CircleGeometry(0.004, 10), new T.MeshBasicMaterial({ color: col, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), false); led.position.set(dx, 0.0, hx + 0.0375); led.renderOrder = 5; ac.add(led); }
      for (const dx of [-0.25, 0.25]) { const sm = mesh(new T.BoxGeometry(0.003, AH * 0.8, 0.002), new T.MeshStandardMaterial({ color: 0xCFC9B8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), false); sm.position.set(dx, 0.005, hx + 0.034); ac.add(sm); }   // emendas dos painéis
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { ac.add(at(mesh(new T.CylinderGeometry(0.008, 0.008, 0.07, 8), steelRoom), v3(sx * 0.7, 0.155, sz * 0.2))); ac.add(at(mesh(new T.BoxGeometry(0.05, 0.012, 0.03), steelRoom, false), v3(sx * 0.7, 0.122, sz * 0.2))); }   // tirantes e suportes
    }
    { const cu = mat(0xB87333, 0.5, 0.4), foam = mat(0x1B1D20, 0.05, 0.9);
      pipe(v3(0.62, RH - 0.2, RZ0 + 0.25), v3(0.62, RH - 0.2, RZ0 + 0.04), 0.012, foam, scene); pipe(v3(0.62, RH - 0.2, RZ0 + 0.04), v3(0.62, 2.2, RZ0 + 0.04), 0.012, foam, scene);
      pipe(v3(0.66, RH - 0.2, RZ0 + 0.25), v3(0.66, RH - 0.2, RZ0 + 0.04), 0.007, cu, scene); pipe(v3(0.66, RH - 0.2, RZ0 + 0.04), v3(0.66, 2.2, RZ0 + 0.04), 0.007, cu, scene);
      pipe(v3(0.7, RH - 0.22, RZ0 + 0.25), v3(0.7, RH - 0.22, RZ0 + 0.04), 0.008, mat(0xE8EAEC, 0.1, 0.5), scene); pipe(v3(0.7, RH - 0.22, RZ0 + 0.04), v3(0.7, 2.2, RZ0 + 0.04), 0.008, mat(0xE8EAEC, 0.1, 0.5), scene);
      scene.add(at(mesh(new T.BoxGeometry(0.16, 0.05, 0.03), mat(0xDDE0E3, 0.1, 0.5), false), v3(0.66, 2.17, RZ0 + 0.04))); }   // abraçadeira/canaleta de descida
    // caixas elétricas e eletroduto azul
    const box = (x, y, w, h) => { scene.add(at(mesh(new T.BoxGeometry(w, h, 0.14), mat(0xD2D3D0, 0.15, 0.55)), v3(x, y, RZ0 + 0.07))); scene.add(at(mesh(new T.BoxGeometry(0.06, 0.03, 0.02), mat(0x555A60)), v3(x + w * 0.3, y, RZ0 + 0.15)));
      for (const [dx, col] of [[-0.07, 0x2EA84F], [0.0, 0xCC1F1A]]) scene.add(at(mesh(cylZ(0.016, 0.02, 18), new T.MeshStandardMaterial({ color: col, roughness: 0.3 }), false), v3(x + dx * (w / 0.36), y + h * 0.16, RZ0 + 0.15)));   // botoeiras
      scene.add(at(mesh(cylZ(0.024, 0.026, 20), new T.MeshStandardMaterial({ color: 0xC62018, roughness: 0.25 }), false), v3(x + 0.07 * (w / 0.36), y + h * 0.04, RZ0 + 0.153)));   // emergência
      for (const sy of [-1, 1]) for (const sx of [-1, 1]) scene.add(at(mesh(cylZ(0.006, 0.006, 8), steelRoom, false), v3(x + sx * (w / 2 - 0.02), y + sy * (h / 2 - 0.02), RZ0 + 0.143))); };
    box(0.1, 1.25, 0.36, 0.42);   // um só quadro na parede: liga o compressor que fica do lado de fora
    const cond = mat(0x6FA9E0, 0.1, 0.45), hose = mat(0x2F6DB5, 0.15, 0.5), wz = RZ0 + 0.04;
    pipe(v3(0.1, 1.46, wz), v3(0.1, 2.55, wz), 0.016, cond, scene);                                              // eletroduto do quadro até o furo na parede (compressor lá fora)
    scene.add(at(mesh(new T.BoxGeometry(0.08, 0.08, 0.02), mat(0x3A3E44, 0.2, 0.6), false), v3(0.1, 2.6, RZ0 + 0.012)));   // furo/caixa de passagem na parede
    // linha de ar comprimido (tubo azul) vinda do compressor: entra pela parede, desce, passa por filtro-regulador (botão vermelho) e registro amarelo
    scene.add(at(mesh(new T.BoxGeometry(0.08, 0.08, 0.02), mat(0x3A3E44, 0.2, 0.6), false), v3(0.45, 2.6, RZ0 + 0.012)));
    pipe(v3(0.45, 2.6, wz), v3(0.45, 1.24, wz), 0.014, hose, scene); pipe(v3(0.45, 1.04, wz), v3(0.45, 0.62, wz), 0.014, hose, scene);
    { const f = new T.Group(); f.position.set(0.45, 1.14, RZ0 + 0.045); scene.add(f);
      f.add(at(mesh(new T.BoxGeometry(0.075, 0.1, 0.06), mat(0xE4E6E8, 0.1, 0.5), false), v3(0, 0, 0)));
      f.add(at(mesh(new T.CylinderGeometry(0.022, 0.022, 0.07, 18), new T.MeshStandardMaterial({ color: 0xC7D3DC, transparent: true, opacity: 0.55, roughness: 0.1 }), false), v3(0, -0.085, 0)));
      f.add(at(mesh(new T.CylinderGeometry(0.02, 0.026, 0.035, 16), mat(0xD62718, 0.2, 0.5), false), v3(-0.012, 0.067, 0)));
      f.add(at(mesh(cylZ(0.022, 0.016, 20), mat(0x15171A, 0.2, 0.6), false), v3(0.026, 0.02, 0.036)));
      f.add(at(mesh(cylZ(0.019, 0.004, 20), mat(0xF4F5F6, 0.1, 0.5), false), v3(0.026, 0.02, 0.045))); }
    { const vv = new T.Group(); vv.position.set(0.45, 0.78, RZ0 + 0.045); scene.add(vv);
      vv.add(at(mesh(new T.BoxGeometry(0.045, 0.07, 0.045), mat(0xB4BCC4, 0.7, 0.35), false), v3(0, 0, 0)));
      vv.add(at(mesh(new T.BoxGeometry(0.09, 0.012, 0.012), mat(0xE8C21C, 0.2, 0.5), false), v3(-0.045, 0.02, 0.03))); }
    pipe(v3(0.45, 0.62, wz), v3(0.45, 0.4, wz), 0.014, hose, scene); pipe(v3(0.45, 0.4, wz), v3(0.78, 0.4, wz), 0.014, hose, scene);   // desce e sai pelo rodapé em direção à bancada de pneumática
    scene.add(at(mesh(cylZ(0.02, 0.03, 14), mat(0xB4BCC4, 0.7, 0.35), false), v3(0.8, 0.4, wz)));   // engate rápido
    // armários brancos (fundo, à direita)
    const white = mat(0xCDD2D8, 0.05, 0.42), handle = mat(0x2B2F36, 0.5, 0.4);
    const cabinet = (x, z, w, h, d, doors, rotY = 0, tone = null) => {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
      const body = tone ? mat(tone, 0.05, 0.5) : white;
      g.add(at(mesh(new T.BoxGeometry(w, h, d), body), v3(0, h / 2 + 0.03, 0)));
      g.add(at(mesh(new T.BoxGeometry(w + 0.02, 0.025, d + 0.02), mat(0xC9CCD0, 0.05, 0.5)), v3(0, h + 0.04, 0)));   // tampo
      g.add(at(mesh(new T.BoxGeometry(w * 0.96, 0.05, d * 0.92), mat(0x4A4D52, 0.1, 0.7)), v3(0, 0.045, -0.01)));      // rodapé recuado
      for (const sy of [0.1, h - 0.02]) g.add(at(mesh(new T.BoxGeometry(w * 0.99, 0.004, 0.004), mat(0xA5AAAF)), v3(0, sy, d / 2 + 0.003)));   // frestas das portas
      g.add(at(mesh(new T.CylinderGeometry(0.01, 0.01, 0.012, 14).rotateX(Math.PI / 2), steelRoom), v3(0, h * 0.62, d / 2 + 0.008)));   // fechadura
      g.add(at(mesh(new T.BoxGeometry(w * 0.96, 0.03, d * 0.9), mat(0x9AA0A6)), v3(0, 0.015, 0)));
      for (let i = 1; i < doors; i++) g.add(at(mesh(new T.BoxGeometry(0.004, h * 0.98, 0.004), mat(0xC9CCCF)), v3(-w / 2 + i * w / doors, h / 2 + 0.03, d / 2 + 0.002)));
      if (doors === 2) for (const sx of [-1, 1]) { g.add(at(mesh(new T.BoxGeometry(0.012, 0.16, 0.012), handle), v3(sx * 0.05, h * 0.55, d / 2 + 0.02))); for (const sy of [-1, 1]) g.add(at(mesh(new T.BoxGeometry(0.012, 0.012, 0.02), handle), v3(sx * 0.05, h * 0.55 + sy * 0.07, d / 2 + 0.012))); }   // puxador em C
      if (tone) { g.add(at(mesh(new T.CylinderGeometry(0.035, 0.035, 0.006, 24).rotateX(Math.PI / 2), mat(0x7B8087, 0.2, 0.6)), v3(-w * 0.3, h * 0.55, d / 2 + 0.004))); }   // grade de ventilação redonda
      return g;
    };
    cabinet(2.55, RZ0 + 0.32, 1.05, 1.65, 0.55, 2);
    cabinet(3.75, RZ0 + 0.32, 0.8, 1.55, 0.55, 2, 0, 0xB7BCC2);   // o da direita é cinza, como nas fotos
    // paredes de armários embutidos nas laterais
    const wardrobe = (x, z0, z1, rot) => { const len = z1 - z0, n = Math.round(len / 0.9); const g = new T.Group(); g.position.set(x, 0, (z0 + z1) / 2); g.rotation.y = rot; scene.add(g);
      g.add(at(mesh(new T.BoxGeometry(len, 2.9, 0.6), white), v3(0, 1.48, 0)));
      g.add(at(mesh(new T.BoxGeometry(len, 0.08, 0.58), mat(0x8F8C86, 0.05, 0.4)), v3(0, 0.04, 0)));
      g.add(at(mesh(new T.BoxGeometry(len, 0.03, 0.62), mat(0xBFC4C9, 0.6, 0.4)), v3(0, 2.94, 0)));   // perfil de alumínio no topo
      for (let i = 0; i < n; i++) g.add(at(mesh(new T.BoxGeometry(0.008, 0.5, 0.012), mat(0x8E9399, 0.5, 0.4)), v3(-len / 2 + (i + 0.5) * len / n + 0.08, 1.2, 0.306)));   // puxador embutido
      for (let i = 1; i < n; i++) g.add(at(mesh(new T.BoxGeometry(0.006, 2.85, 0.006), mat(0xC5C9CD)), v3(-len / 2 + i * len / n, 1.5, 0.302)));
      for (let i = 0; i < n; i++) g.add(at(mesh(new T.BoxGeometry(len / n * 0.96, 0.006, 0.006), mat(0xD5D8DB)), v3(-len / 2 + (i + 0.5) * len / n, 2.25, 0.302)));
    };
    wardrobe(RX - 0.3, -1.2, RZ1, -Math.PI / 2);
    wardrobe(-RX + 0.3, 1.0, RZ1, Math.PI / 2);
    // bancada didática real (fundo, à esquerda): ver buildRealBench
    const alu = mat(0xC9CED4, 0.7, 0.35);
    buildRealBench(scene, -3.3, RZ0 + 0.55);
    // cone
    const cone = new T.Group(); cone.position.set(-2.35, 0, RZ0 + 0.6); scene.add(cone);
    cone.add(at(mesh(new T.BoxGeometry(0.34, 0.03, 0.34), mat(0x1F2328, 0.1, 0.8)), v3(0, 0.015, 0)));
    cone.add(at(mesh(new T.ConeGeometry(0.12, 0.6, 28, 1, true), mat(0xF26A21, 0.1, 0.5)), v3(0, 0.33, 0)));
    for (const y of [0.25, 0.4]) cone.add(at(mesh(new T.CylinderGeometry(0.12 - y * 0.17, 0.12 - (y - 0.05) * 0.17, 0.06, 28, 1, true), mat(0xF4F4F4, 0.1, 0.4)), v3(0, y + 0.03, 0)));
    // bancada SOMA (fundo, à direita): mesa de tampo branco com perfil de alumínio, quadros de comando em pé ao fundo (virados para a sala) e motores na prateleira de baixo
    { const bench = new T.Group(); bench.position.set(4.59, 0, -2.2); bench.rotation.y = 0; scene.add(bench);   // costas do quadro encostadas na parede direita; local: +x = fundo (parede), -x = frente (lado do aluno), z = largura
      const BW = 1.5, BD = 0.76, topM = mat(0xF2F3F4, 0.02, 0.5), stripeM = mat(0x15181C, 0.2, 0.6), alu2 = mat(0xC9CED4, 0.7, 0.35);
      const b = (w, h, d, m, x, y, z) => { bench.add(at(mesh(new T.BoxGeometry(w, h, d), m), v3(x, y, z))); };
      b(BD, 0.035, BW, topM, 0, 0.9, 0);                                                         // tampo branco
      b(0.025, 0.06, BW, alu2, -BD / 2, 0.875, 0); b(0.004, 0.012, BW, stripeM, -BD / 2 - 0.0135, 0.875, 0);   // cantoneira frontal com faixa preta
      for (const z of [-BW / 2, BW / 2]) b(BD, 0.06, 0.025, alu2, 0, 0.875, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b(0.04, 0.86, 0.04, alu2, sx * (BD / 2 - 0.03), 0.45, sz * (BW / 2 - 0.03)); b(0.008, 0.8, 0.004, stripeM, sx * (BD / 2 - 0.03) - 0.021, 0.45, sz * (BW / 2 - 0.03)); const w = mesh(new T.CylinderGeometry(0.04, 0.04, 0.03, 16).rotateX(Math.PI / 2), mat(0x2A2D32, 0.2, 0.7)); w.position.set(sx * (BD / 2 - 0.03), 0.04, sz * (BW / 2 - 0.03) + sz * 0.03); bench.add(w); }
      for (const y of [0.25]) { b(BD - 0.06, 0.02, BW - 0.06, topM, 0, y, 0); for (const sz of [-1, 1]) b(BD, 0.04, 0.025, alu2, 0, y - 0.02, sz * (BW / 2 - 0.03)); }   // prateleira inferior
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b(0.025, 0.04, 0.025, alu2, sx * (BD / 2 - 0.03), 0.25, sz * (BW / 2 - 0.03));
      for (const z of [-0.36, 0.2]) { wegMotor(bench, v3(0.0, 0.378, z), 0.95, -Math.PI / 2); b(0.2, 0.015, 0.4, mat(0x8A9097, 0.6, 0.4), 0.0, 0.2775, z); }   // dois motores sobre chapa de base
      // dois quadros de comando em pé, no fundo da mesa, com moldura cinza e frente branca serigrafada
      const bTex = canvasTex(512, 720, (c, w, h) => {
        c.fillStyle = '#F6F7F8'; c.fillRect(0, 0, w, h); c.fillStyle = '#15181C'; c.font = 'bold 13px Arial'; c.textAlign = 'center';
        [['#C9302C', 'H1'], ['#2B67C7', 'H2'], ['#E8C21C', 'H3'], ['#E8EDF2', 'H4'], ['#2EA84F', 'H5']].forEach(([col, t], i) => { const x = 60 + i * 96; c.fillStyle = col; c.beginPath(); c.arc(x, 60, 24, 0, 7); c.fill(); c.strokeStyle = '#9AA0A6'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#15181C'; c.fillText(t, x, 112); });
        for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const x = 60 + i * 96, y = 190 + r * 120; c.fillStyle = r === 0 ? (i < 3 ? '#C9302C' : '#2EA84F') : '#15181C'; c.beginPath(); c.arc(x, y, 20, 0, 7); c.fill(); c.strokeStyle = '#B8BDC2'; c.lineWidth = 4; c.stroke();
          c.fillStyle = '#B8232A'; for (const dx of [-26, 26]) { c.beginPath(); c.arc(x + dx, y + 36, 5, 0, 7); c.fill(); } c.fillStyle = '#15181C'; c.fillText('S' + (r * 5 + i + 1), x, y + 56); }
        c.fillStyle = '#E8C21C'; c.fillRect(70, 560, 90, 90); c.fillStyle = '#C9302C'; c.beginPath(); c.arc(115, 605, 34, 0, 7); c.fill();
        c.fillStyle = '#15181C'; c.fillRect(260, 580, 200, 50); for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#B8232A' : '#2B67C7'; c.beginPath(); c.arc(278 + i * 16, 605, 5, 0, 7); c.fill(); }
      });
      for (const z of [-0.37, 0.37]) {
        b(0.04, 0.8, 0.7, mat(0xBFC3AE, 0.2, 0.6), BD / 2 - 0.02, 1.32, z);                          // caixa/moldura
        const pl = mesh(new T.PlaneGeometry(0.64, 0.74), new T.MeshStandardMaterial({ map: bTex, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false); pl.rotation.y = -Math.PI / 2; pl.position.set(BD / 2 - 0.041, 1.32, z); bench.add(pl);
        for (const sy of [-1, 1]) b(0.02, 0.05, 0.05, steelRoom, BD / 2 - 0.02, 1.32 + sy * 0.3, z + 0.35);   // dobradiças
      }
    }
  }

  /* ---------- TQ-01 ---------- */
  function topHolder(parent, x, z) {
    const y = 1.95 + 0.165 * Math.sqrt(1 - (Math.hypot(x, z) / 0.55) ** 2);
    const h = new T.Group(); h.position.set(x, y, z); parent.add(h);
    h.add(mesh(new T.CylinderGeometry(0.03, 0.03, 0.07, 20), M.steel));
    flange(v3(0, 0.035, 0), v3(0, 1, 0), 0.022, h, 4);
    return { holder: h, kind: "top", mount: v3(0, 0.045, 0) };
  }
  function sideHolder(parent, ang, y) {
    const n = v3(Math.sin(ang), 0, Math.cos(ang));
    const h = new T.Group(); h.position.set(n.x * 0.55, y, n.z * 0.55); h.rotation.y = ang; parent.add(h);
    h.add(at(mesh(cylZ(0.024, 0.06, 20), M.steel), v3(0, 0, 0.02)));
    flange(v3(0, 0, 0.05), v3(0, 0, 1), 0.02, h, 4);
    return { holder: h, kind: "side", mount: v3(0, 0, 0.06) };
  }
  function buildTank(root, slots) { S.tqG = new T.Group(); root.add(S.tqG); }

  /* ---------- desempenho: funde as malhas estáticas (menos draw calls) ----------
     A cena tem ~1600 malhas; cada uma é uma chamada de desenho e a CPU é o gargalo. Aqui, antes do 1º quadro, as malhas
     que nunca se mexem, não são clicáveis e não mudam de material são agrupadas por material e viram poucas malhas grandes
     (a posição de cada uma é "assada" na geometria). Ficam de fora, intactos: peças instaláveis, tudo que é clicável, o que
     anima (bomba, registros, boias, porta, agulhas, água, partículas, conduítes) e materiais que mudam (lâmpadas, bomba quente).
     Os detalhes pequenos vão para grupos próprios para a qualidade Média/Baixa poder escondê-los (menos draw calls e triângulos).
     ?fuse=0 desliga; ?fuse=ab mantém as originais escondidas para comparar (App3D._fuse(false|true)). */
  function mergeMeshList(items, parent, invParent, mode, merged, origs) {
    const buckets = new Map();
    for (const it of items) {
      const m = it.c.material, tier = it.tier || "B";
      const em = m.emissive ? m.emissive.getHex() : 0;
      const key = [m.type, m.color.getHex(), m.metalness ?? 0, m.roughness ?? 1, m.side, m.envMapIntensity ?? 1, m.flatShading ? 1 : 0, m.depthWrite ? 1 : 0, m.polygonOffset ? 1 : 0, em, it.c.renderOrder, tier].join("|");
      let b = buckets.get(key); if (!b) { b = { tier, ro: it.c.renderOrder, m, list: [] }; buckets.set(key, b); }
      b.list.push(it.c);
    }
    const v = new T.Vector3(), nm = new T.Matrix3(), rel = new T.Matrix4(), added = [];
    for (const b of buckets.values()) {
      let nv = 0, ni = 0;
      for (const c of b.list) { const g = c.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0, hasNor = true;
      for (const c of b.list) {
        const g = c.geometry, pa = g.attributes.position, na = g.attributes.normal;
        if (!na) hasNor = false;
        const M = invParent ? rel.multiplyMatrices(invParent, c.matrixWorld) : c.matrixWorld;
        const n = pa.count, flip = M.determinant() < 0;
        if (na) nm.getNormalMatrix(M);
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(pa, i).applyMatrix4(M); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          if (na) { v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z; }
        }
        const cnt = g.index ? g.index.count : n;
        for (let k = 0; k < cnt; k += 3) {
          const a = g.index ? g.index.getX(k) : k, bb = g.index ? g.index.getX(k + 1) : k + 1, cc = g.index ? g.index.getX(k + 2) : k + 2;
          idx[io + k] = vo + a; idx[io + k + 1] = vo + (flip ? cc : bb); idx[io + k + 2] = vo + (flip ? bb : cc);
        }
        vo += n; io += cnt;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      if (hasNor) geo.setAttribute("normal", new T.BufferAttribute(nor, 3));
      geo.setIndex(new T.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo, b.m.clone()); mesh.renderOrder = b.ro; mesh.matrixAutoUpdate = false; mesh.userData.fuse = b.tier;
      parent.add(mesh); merged.push(mesh); added.push(mesh);
      for (const c of b.list) { origs.push(c); if (mode === "ab") c.visible = false; else if (c.parent) c.parent.remove(c); }
    }
    return { buckets: buckets.size, added };
  }
  const visTier = m => !m.userData.fuse || m.userData.fuse === "B" || (m.userData.fuse === "S" && qName !== "baixa") || (m.userData.fuse === "T" && qName === "alta");

  function fuseStatic(mode) {
    const scene = S.scene; if (!scene || mode === "0") return;
    const dynN = new Set(), dynM = new Set();
    const tree = o => { if (o && o.traverse) o.traverse(x => dynN.add(x)); };
    const mats = m => { if (m) (Array.isArray(m) ? m : [m]).forEach(x => dynM.add(x)); };
    (S.clickables || []).forEach(c => tree(c.obj));
    Object.values(S.parts || {}).forEach(tree);
    Object.values(S.slots || {}).forEach(s => { tree(s.ghost); tree(s.holder); });
    [S.pumpG, S.pumpFan, S.lshPivot, S.lslPivot, S.drainLever, S.selRes, S.pgNeedle, S.water, S.tz, S.ltG, S.plc3d, S.vfd].forEach(tree);
    (S.valves || []).forEach(v => { tree(v.g); tree(v.lv); });
    if (S.door) tree(S.door.hinge);
    (S.panelInterior || []).forEach(tree);
    (S.conduits || []).forEach(c => tree(c.g));
    for (const k in (S.drv3d || {})) tree(S.drv3d[k].g);
    for (const k of ["surf", "foam", "amb", "bub", "jet", "jetMesh", "drain", "dropMesh"]) tree(A[k]);
    for (const f of [...(A.suc || []), ...(A.dis || [])]) tree(f.o);
    [S.pumpLamp, S.k1Lamp, S.vyLamp, S.lshLamp, S.lslLamp, S.tzLamp].forEach(mats);
    (S.doorLamps || []).forEach(mats); Object.values(S.coilLamps || {}).forEach(mats); (S.pumpMats || []).forEach(p => mats(p[0])); mats(S.water && S.water.material);
    scene.updateMatrixWorld(true);
    const okMat = m => m && (m.type === "MeshStandardMaterial" || m.type === "MeshBasicMaterial") && !dynM.has(m) && !m.transparent && m.opacity === 1 && !m.map && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.emissiveMap && !m.bumpMap && !m.alphaMap && !m.aoMap && !m.envMap && (!m.emissive || m.emissive.getHex() === 0) && !m.vertexColors && !m.wireframe;
    const items = [], lowHide = [], sph = new T.Sphere();
    const tierOf = r => r < 0.012 ? "T" : r < 0.04 ? "S" : "B";
    const collectFrom = (o, out, skipSet) => {
      for (const c of o.children) {
        if ((skipSet && skipSet.has(c)) || !c.visible || c.isLight || c.isSprite || c.isCamera || c.isCSS2DObject) continue;
        if (c.isMesh) {
          const g = c.geometry, m = c.material;
          if (c.isInstancedMesh || c.isSkinnedMesh || c.children.length || !g || Array.isArray(m) || !g.attributes.position) continue;
          if (g.boundingSphere === null) g.computeBoundingSphere();
          sph.copy(g.boundingSphere).applyMatrix4(c.matrixWorld);
          const r = sph.radius;
          if (okMat(m) && g.attributes.normal && !c.userData.tag && c.layers.mask === 1) out.push({ c, tier: tierOf(r) });
          else if (m && m.transparent && r < 0.04 && !dynM.has(m) && c.layers.mask === 1) lowHide.push(c);
        } else collectFrom(c, out, skipSet);
      }
    };
    collectFrom(scene, items, dynN);
    const merged = [], origs = [];
    const r0 = mergeMeshList(items, scene, null, mode, merged, origs);
    // funde também partes estáticas dentro da bomba (S.pumpG) e do interior do quadro (S.panelInterior)
    if (S.pumpG) {
      const pSkip = new Set(); if (S.pumpFan) S.pumpFan.traverse(x => pSkip.add(x));
      const pItems = []; collectFrom(S.pumpG, pItems, pSkip);
      const invP = new T.Matrix4().copy(S.pumpG.matrixWorld).invert();
      mergeMeshList(pItems, S.pumpG, invP, mode, merged, origs);
    }
    if (S.panel && S.panelInterior && S.panelInterior.length) {
      const iSkip = new Set(); if (S.plc3d) S.plc3d.traverse(x => iSkip.add(x));
      const iItems = []; for (const rootObj of S.panelInterior) collectFrom({ children: [rootObj] }, iItems, iSkip);
      const invPn = new T.Matrix4().copy(S.panel.matrixWorld).invert();
      const rInt = mergeMeshList(iItems, S.panel, invPn, mode, merged, origs);
      for (const m of rInt.added) { m.userData.panelInt = true; S.panelInterior.push(m); }
    }
    // matrizes: o que não se mexe deixa de ser recalculado todo quadro
    const frozen = [];
    const freeze = o => {
      let d = dynN.has(o) || o.isLight || o.isCamera || o.isSprite || o.isCSS2DObject || o === scene;
      for (const c of o.children) if (freeze(c)) d = true;
      if (!d) { o.updateMatrix(); o.matrixAutoUpdate = false; frozen.push(o); }
      return d;
    };
    freeze(scene); scene.updateMatrixWorld(true);
    S.fuse = { merged, origs, lowHide, frozen, on: true, items: items.length, buckets: r0.buckets };
    S.fuseQuality = () => {
      const F = S.fuse; if (!F || !F.on) return;
      for (const m of F.merged) m.visible = visTier(m) && (!m.userData.panelInt || !!S.panelIntVis);
      for (const c of F.lowHide) c.visible = qName !== "baixa";
    };
    S.fuseQuality();
  }

  /* ---------- balão com a % de trabalho da bomba ----------
     Balão em tela (HTML), apontando para a bomba. Posição fixa no espaço 3D (acima da bomba, do lado oposto ao tanque); só muda de tamanho com o zoom. */
  function pumpPct() { const L = S.lvl; return !L || S.pumpBurnt ? 0 : Math.round(clamp(L.motorN || 0, 0, 1) * 100); }
  function makePumpTag(pump) { S.pumpTag = { el: null, last: null, vis: null, px: -1, py: -1, ax: -1, ay: -1, esc: -1, v: new T.Vector3() }; }
  function updatePumpTag() {
    const t = S.pumpTag; if (!t || !S.lvl || !S.wrap || !S.cam) return;
    if (!t.el) {
      t.el = document.createElement("div"); t.el.className = "ptag"; t.el.innerHTML = '<small>BOMBA</small><b></b><i><u></u></i>';
      t.ln = document.createElementNS("http://www.w3.org/2000/svg", "svg"); t.ln.setAttribute("class", "ptagln"); t.ln.innerHTML = '<line x1="0" y1="0" x2="0" y2="0"/><circle r="4.5" cx="0" cy="0"/>';
      S.wrap.appendChild(t.ln); S.wrap.appendChild(t.el); t.b = t.el.querySelector("b"); t.u = t.el.querySelector("u"); t.line = t.ln.querySelector("line"); t.dot = t.ln.querySelector("circle");
      t.el.style.transformOrigin = "50% 100%";
      t.bw = t.el.offsetWidth || 116; t.bh = t.el.offsetHeight || 64;
    }
    const W = S.wrapW || S.wrap.clientWidth, H = S.wrapH || S.wrap.clientHeight;
    const hide = () => { if (t.vis !== false) { t.vis = false; t.el.style.display = t.ln.style.display = "none"; } };
    if (!ready("ln") || !W || !H) { hide(); return; }
    const pct = pumpPct(), key = pct + (S.pumpBurnt ? "q" : "");
    if (key !== t.last) {
      t.last = key; const cor = S.pumpBurnt ? "#E0503C" : pct === 0 ? "#8FA3BC" : pct >= 90 ? "#FFB020" : "#2EE07A";
      t.el.style.setProperty("--c", cor); t.ln.style.setProperty("--c", cor); t.b.textContent = S.pumpBurnt ? "QUEIMADA" : pct + " %"; t.u.style.width = pct + "%";
    }
    const tk = S.water && S.water.parent; if (!S.pumpG || !tk) { hide(); return; }
    const pr = (o, x, y, z) => { t.v.set(x, y, z); o.localToWorld(t.v); t.v.project(S.cam); return { x: (t.v.x * 0.5 + 0.5) * W, y: (-t.v.y * 0.5 + 0.5) * H, z: t.v.z }; };   // o cenário fica dentro de grupos: converte do espaço local para o do mundo
    const a = pr(S.pumpG, 0.27, 0.27, 0);   // corpo da bomba (motor): o balão aponta para ela
    if (a.z > 1 || a.x < 0 || a.x > W || a.y < 0 || a.y > H) { hide(); return; }   // registro atrás da câmera ou fora do quadro: sem balão
    if (t.vis !== true) { t.vis = true; t.el.style.display = t.ln.style.display = ""; }
    // posição FIXA no espaço 3D (0,62 m acima do piso, lado oposto ao tanque: no vão entre o quadro elétrico e a bancada); o tamanho varia com a distância da câmera (zoom)
    const b = pr(S.pumpG, -0.3, 0.62, 0);
    t.v.set(-0.3, 0.62, 0); S.pumpG.localToWorld(t.v); const dist = Math.max(0.3, S.cam.position.distanceTo(t.v)), esc = clamp(4.5 / dist, 0.5, 1.5);
    const bw = t.bw, bh = t.bh, w = bw * esc, h = bh * esc;
    // desvio: se o balão cair sobre o tanque (caixa do tanque na tela), desliza para o lado livre, sem sair do lugar em altura
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const x of [-0.35, 0.35]) for (const y of [0.6, 1.7]) for (const z of [-0.3, 0.3]) { const q = pr(tk, x, y, z); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    let cx = b.x;
    const bate = c => c - w / 2 < x1 + 8 && c + w / 2 > x0 - 8 && b.y - h < y1 + 8 && b.y > y0 - 8;
    if (bate(cx)) { const esq = x0 - 12 - w / 2, dir = x1 + 12 + w / 2, pref = cx < (x0 + x1) / 2 ? [esq, dir] : [dir, esq]; cx = pref.find(c => c - w / 2 >= 6 && c + w / 2 <= W - 6) ?? pref[0]; }
    cx = clamp(cx, w / 2 + 6, Math.max(w / 2 + 6, W - w / 2 - 6));
    const tx = Math.round(cx - bw / 2), ty = Math.round(b.y - bh), ax = Math.round(a.x * 2) / 2, ay = Math.round(a.y * 2) / 2, cxr = Math.round(cx * 2) / 2, byr = Math.round(b.y * 2) / 2, esr = Math.round(esc * 500) / 500;
    if (tx !== t.px || ty !== t.py || esr !== t.esc) {
      t.px = tx; t.py = ty; t.esc = esr;
      t.el.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + esr.toFixed(3) + ")";
    }
    if (cxr !== t.cx || byr !== t.by || ax !== t.ax || ay !== t.ay) {
      t.cx = cxr; t.by = byr; t.ax = ax; t.ay = ay;
      t.line.setAttribute("x1", cxr); t.line.setAttribute("y1", byr); t.line.setAttribute("x2", ax); t.line.setAttribute("y2", ay);
      t.dot.setAttribute("cx", ax); t.dot.setAttribute("cy", ay);
    }
  }

  /* ---------- bomba, linha e tanque de acrílico ---------- */
  function buildLine(root, slots) {
    const pump = new T.Group(); pump.position.set(1.05, 0, -0.95); root.add(pump); S.pumpG = pump; S.pumpBase = pump.position.clone(); makePumpTag(pump);
    const P = (geo, m, p) => { const o = at(mesh(geo, m), p); pump.add(o); return o; };
    // base de perfil (skid)
    const skid = mat(0x4A525C, 0.5, 0.5);
    P(new T.BoxGeometry(0.74, 0.03, 0.3), skid, v3(0.09, 0.03, 0));
    for (const z of [-0.14, 0.14]) P(new T.BoxGeometry(0.74, 0.05, 0.02), skid, v3(0.09, 0.025, z));
    P(new T.BoxGeometry(0.72, 0.004, 0.28), mat(0x8A939C, 0.6, 0.4), v3(0.09, 0.047, 0));
    // motobomba WEG W22: modelo 3D de bomba-weg-azul.js, girado 180° para a sucção ficar à esquerda e o recalque atrás
    const bm = window.BOMBA3D.criar({ T, M, v3, at, canvasTex, mat, mesh, cylX, cylZ });
    bm.objeto.rotation.y = Math.PI; bm.objeto.scale.setScalar(1.5); bm.objeto.position.set(0.22, 0.047, 0); pump.add(bm.objeto);
    bm.controles[0].aplicar(1);   // caixa de ligação com a tampa
    S.pumpFan = bm.eixo;
    S.pumpMats = bm.carcaca.map(m => [m, m.color.clone()]); S.pumpT = 25; S.pumpBurnt = false; S.pumpSmokeT = 0;
    S.clickables = S.clickables || []; S.clickables.push({ obj: pump, tag: 'BOMBA-MOTOR', fn: () => { if (S.pumpBurnt) replacePump(); else tip('<b>Motor da bomba</b> a ' + fmt(S.pumpT || 25, 0) + ' °C. Com o registro fechado ele gira sem vazão e sobreaquece.', ''); } });
    S.pumpLamp = new T.MeshStandardMaterial({ color: 0x224433, emissive: 0x000000 });
    P(new T.SphereGeometry(0.012, 12, 8), S.pumpLamp, v3(0.238, 0.258, 0.135));
    // sucção axial (sai do fundo do tanque de acrílico e entra pela frente da voluta)
    pipeRun([v3(1.7, 0.64, -1.0), v3(1.7, 0.17, -1.0), v3(1.7, 0.17, -0.62), v3(0.72, 0.17, -0.62), v3(0.72, 0.17, -0.95), v3(0.72, 0.7, -0.95), v3(0.9025, 0.7, -0.95), v3(0.9025, 0.49, -0.95)], 0.026, M.water, root, { flangeStart: true, joelho: true });   // chega na união da própria bomba, sem flange
    handValve(root, v3(0.72, 0.17, -0.79), v3(0, 0, -1), 0.026);
    handValve(root, v3(1.02, 0.45, -0.68), v3(0, 0, 1), 0.024);
    // recalque com trecho para a solenoide (VY)
    const Y = 0.45, Z = -0.35, R = 0.024;
    pipeRun([v3(1.02, 0.12, -1.175), v3(1.02, 0.12, -1.25), v3(1.02, Y, -1.25), v3(1.02, Y, Z), v3(1.24, Y, Z)], R, M.water, root, { flangeEnd: true, joelho: true });
    pipe(v3(1.24, Y, Z), v3(2.26, Y, Z), R, M.water, root); openEnd(v3(2.26, Y, Z), v3(1, 0, 0), R, root);
    pipeRun([v3(2.46, Y, Z), v3(2.75, Y, Z), v3(2.75, Y, -1.0), v3(2.75, 0.62, -1.0)], R, M.water, root, { flangeEnd: true }); openEnd(v3(2.46, Y, Z), v3(-1, 0, 0), R, root);
    support(1.6, Z, Y, R, root, "x"); support(2.75, -0.7, Y, R, root, "z");
    pipe(v3(2.75, 0.62, -1.0), v3(2.75, 1.175, -1.0), R, M.water, root);
    handValve(root, v3(2.75, 0.45, -0.85), v3(0, 0, -1), 0.024);
    handValve(root, v3(2.52, 1.4, -1.0), v3(-1, 0, 0), 0.024);
    pipeRun([v3(2.75, 1.175, -1.0), v3(2.75, 1.4, -1.0), v3(2.23, 1.4, -1.0)], R, M.water, root, { flangeEnd: true });
    const inl = (x) => { const h = new T.Group(); h.position.set(x, Y, Z); root.add(h); return { holder: h, kind: "inline", mount: v3(0, 0, 0) }; };
    slots.vy = inl(2.36);
    // tanque de acrílico com tampa
    const ac = new T.Group(); ac.position.set(1.9, 0, -1.0); root.add(ac);
    for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) { ac.add(at(mesh(new T.BoxGeometry(0.04, 0.62, 0.04), M.support), v3(x, 0.31, z))); ac.add(at(mesh(new T.BoxGeometry(0.1, 0.01, 0.1), M.support), v3(x, 0.005, z))); }
    ac.add(at(mesh(new T.BoxGeometry(0.8, 0.03, 0.7), M.support), v3(0, 0.6235, 0)));   // 1,5 mm abaixo do fundo do acrílico (antes as faces coincidiam e cintilavam)
    // acrílico: paredes com espessura (10 mm) e bordas aparentes (MeshStandard leve para GPU integrada)
    const acr = new T.MeshStandardMaterial({ color: 0xE8F3FF, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.14, depthWrite: false });
    const acrEdge = new T.MeshStandardMaterial({ color: 0xBFE0DA, metalness: 0, roughness: 0.1, transparent: true, opacity: 0.5, depthWrite: false });
    const AW = 0.66, AH = 0.9, AD = 0.56, AT = 0.01, AY = 1.09;
    for (const [w, h, d, x, y, z] of [[AW, AH, AT, 0, AY, AD / 2 - AT / 2], [AW, AH, AT, 0, AY, -AD / 2 + AT / 2], [AT, AH, AD - 2 * AT, AW / 2 - AT / 2, AY, 0], [AT, AH, AD - 2 * AT, -AW / 2 + AT / 2, AY, 0], [AW, AT, AD, 0, AY - AH / 2 + AT / 2, 0]])
      { const pm = at(mesh(new T.BoxGeometry(w, h, d), acr, false, false), v3(x, y, z)); pm.renderOrder = 1; ac.add(pm); }
    const eb = (w, h, d, x, y, z) => { const em = at(mesh(new T.BoxGeometry(w, h, d), acrEdge, false, false), v3(x, y, z)); em.renderOrder = 1; ac.add(em); };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) eb(AT * 1.2, AH, AT * 1.2, sx * (AW / 2 - AT / 2), AY, sz * (AD / 2 - AT / 2));
    for (const sy of [-1, 1]) { for (const sz of [-1, 1]) eb(AW, AT * 1.2, AT * 1.2, 0, AY + sy * (AH / 2 - AT / 2), sz * (AD / 2 - AT / 2)); for (const sx of [-1, 1]) eb(AT * 1.2, AT * 1.2, AD, sx * (AW / 2 - AT / 2), AY + sy * (AH / 2 - AT / 2), 0); }
    ac.add(at(mesh(new T.BoxGeometry(0.7, 0.02, 0.6), new T.MeshStandardMaterial({ color: 0xDDEEFF, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false }), false, false), v3(0, 1.55, 0)));
    // bocais passa-parede dentro do tanque: entrada de água (parede direita, y 1,4) e saída da sucção (fundo, x -0,2), ambos ocos
    pipe(v3(0.33, 1.4, 0), v3(0.26, 1.4, 0), 0.024, M.water, ac); openEnd(v3(0.26, 1.4, 0), v3(-1, 0, 0), 0.024, ac);
    pipe(v3(-0.2, 0.64, 0), v3(-0.2, 0.7, 0), 0.026, M.water, ac); openEnd(v3(-0.2, 0.7, 0), v3(0, 1, 0), 0.026, ac);
    S.water = mesh(new T.BoxGeometry(0.636, 1, 0.536), new T.MeshStandardMaterial({ color: 0xDE6FA3, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }), false, false); S.water.renderOrder = 2;
    ac.add(S.water);
    // Régua de nível em %: 0 % no fundo (y 0,65) e 100 % no nível máximo (y 1,53).
    const RY0 = 0.63, RY1 = 1.55, RH = 1024, ppm = RH / (RY1 - RY0), ry = (pct) => RH - (0.65 + 0.88 * pct / 100 - RY0) * ppm;
    ac.add(at(mesh(new T.PlaneGeometry(0.1, RY1 - RY0), new T.MeshBasicMaterial({ map: canvasTex(176, RH, (c, w) => {
      c.fillStyle = "rgba(255,255,255,0.92)"; c.fillRect(0, 0, w, RH);
      c.fillStyle = "#1F2A37"; c.fillRect(0, ry(100), 4, ry(0) - ry(100) + 3);
      c.textBaseline = "middle"; c.textAlign = "left";
      // risquinhos de 1 em 1 % (sem número), marcas de 5 % com número pequeno e de 10 % com número grande
      for (let p = 0; p <= 100; p++) {
        const y = ry(p), big = p % 10 === 0, mid = !big && p % 5 === 0;
        c.fillStyle = p === 50 ? "#E87722" : "#1F2A37";
        if (big) { c.fillRect(0, y - 2, 44, 5); c.font = "bold 40px Arial"; c.fillText(p === 100 ? "100%" : String(p), 52, y + 1); }
        else if (mid) { c.fillRect(0, y - 1, 26, 3); c.fillStyle = "#3A4756"; c.font = "bold 24px Arial"; c.fillText(String(p), 32, y + 1); }
        else { c.fillStyle = "rgba(31,42,55,.7)"; c.fillRect(0, y - 1, 13, 2); }
      }
    }), transparent: true }), false), v3(-0.278, (RY0 + RY1) / 2, 0.281)));
    const wallHolder = (y, x = 0.14) => { const h = new T.Group(); h.position.set(x, y, 0.28); ac.add(h); h.add(at(mesh(cylZ(0.028, 0.012, 20), M.dark), v3(0, 0, 0.006))); return { holder: h, kind: "side", mount: v3(0, 0, 0.012) }; };
    slots.lsh = wallHolder(1.38); slots.lsl = wallHolder(0.8); slots.tsh = wallHolder(1.2, -0.1);
    // bordas da tampa à vista e travessa de inox apoiada nela, parafusada nas pontas: é onde o bocal do PT100 fica fixado
    for (const sz of [-1, 1]) eb(0.7, 0.022, 0.012, 0, 1.55, sz * 0.294);
    for (const sx of [-1, 1]) eb(0.012, 0.022, 0.576, sx * 0.344, 1.55, 0);
    ac.add(at(mesh(new T.BoxGeometry(0.09, 0.012, 0.6), M.steel), v3(-0.12, 1.566, 0)));
    for (const sz of [-1, 1]) {
      ac.add(at(mesh(new T.BoxGeometry(0.09, 0.04, 0.008), M.steel), v3(-0.12, 1.552, sz * 0.304)));   // aba dobrada sobre a borda
      for (const dx of [-0.026, 0.026]) ac.add(at(mesh(new T.CylinderGeometry(0.009, 0.009, 0.008, 6), M.dark), v3(-0.12 + dx, 1.576, sz * 0.272)));
    }
    // PT100 (TE-104 + TT-104) pela tampa
    { const h = new T.Group(); h.position.set(-0.12, 1.56, 0.05); ac.add(h); h.add(at(mesh(new T.CylinderGeometry(0.03, 0.03, 0.04, 20), M.steel), v3(0, 0.02, 0))); flange(v3(0, 0.04, 0), v3(0, 1, 0), 0.022, h, 4);
      slots.te = { holder: h, kind: "top", mount: v3(0, 0.045, 0) };
      slots.tt = { holder: h, kind: "top", mount: v3(0, 0.045 + 0.215, 0), small: true }; }
    // transmissor de pressão de nível LT-101: fundo do tanque, parede direita (4–20 mA, 0–10 kPa → D1110)
    { const lg = new T.Group(); lg.position.set(0.335, 0.74, 0.02); ac.add(lg);
      // tomada na parede (flange e niple), cotovelo para cima e o transmissor de sensor-de-pressao.js em pé
      lg.add(at(mesh(cylX(0.034, 0.012, 24), M.steel), v3(0.006, 0, 0)));
      lg.add(at(mesh(cylX(0.015, 0.032, 20), M.steel), v3(0.027, 0, 0)));
      lg.add(at(mesh(cylX(0.023, 0.016, 6), M.steel), v3(0.045, 0, 0)));
      lg.add(at(mesh(new T.SphereGeometry(0.022, 20, 14), M.steel), v3(0.062, 0, 0)));
      lg.add(at(mesh(new T.CylinderGeometry(0.023, 0.023, 0.026, 6), M.steel), v3(0.062, 0.017, 0)));
      const lt = window.LT3D.criar({ T, v3, at, mat, mesh, cylX }); lt.objeto.position.set(0.062, 0.016, 0); lg.add(lt.objeto);
      S.ltG = lg;
      S.clickables = S.clickables || []; S.clickables.push({ obj: lg, tag: "LT-101", fn: () => tip("<b>LT-101</b>, transmissor de pressão de nível no fundo do tanque: 0–10 kPa = 4–20 mA = 0–2000 contagens no <b>D1110</b> (1 contagem ≈ 0,051 cm).", "") }); }
    // resistência de aquecimento TZ-104: aquecedor tubular flangeado de 3 grampos (hairpins) com aleta helicoidal; ao ligar, o brilho incandescente corre pelo elemento
    { const tz = new T.Group(); tz.position.set(0, 0.74, -0.28); tz.rotation.y = Math.PI; ac.add(tz);
      flange(v3(0, 0, 0.012), v3(0, 0, 1), 0.05, tz, 8);
      tz.add(at(mesh(new T.BoxGeometry(0.13, 0.13, 0.1), M.paint), v3(0, 0, 0.075)));
      gland(tz, v3(0, -0.065, 0.075), v3(0, -1, 0), 0.01);
      const glowTex = canvasTex(256, 8, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#686868"); gr.addColorStop(0.3, "#ffffff"); gr.addColorStop(0.5, "#8c8c8c"); gr.addColorStop(1, "#686868"); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
      glowTex.wrapS = T.RepeatWrapping; glowTex.repeat.set(6, 1); S.tzTex = glowTex;
      S.tzLamp = new T.MeshStandardMaterial({ color: 0x8C9199, metalness: 0.8, roughness: 0.35, emissive: 0x000000, emissiveMap: glowTex });
      const LH = 0.3, RB = 0.012, ZS = -0.05, RT = 0.0058;            // comprimento, meio-afastamento das pernas, início da parte quente
      const hairpin = (th) => {
        const cx = 0.03 * Math.cos(th), cy = 0.03 * Math.sin(th), px = -Math.sin(th), py = Math.cos(th), zb = -(LH - RB), pts = [];
        const leg = (s1, z0, z1) => { for (let i = 0; i <= 8; i++) pts.push(v3(cx + s1 * RB * px, cy + s1 * RB * py, z0 + (z1 - z0) * i / 8)); };
        leg(1, ZS, zb);
        for (let i = 1; i < 18; i++) { const a2 = Math.PI * i / 18; pts.push(v3(cx + px * RB * Math.cos(a2), cy + py * RB * Math.cos(a2), zb - RB * Math.sin(a2))); }
        leg(-1, zb, ZS);
        tz.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, "catmullrom", 0.5), 48, RT, 7, false), S.tzLamp));
        for (const s1 of [1, -1]) {       // terminais frios (sem brilho) e aleta helicoidal em volta de cada perna
          const lx = cx + s1 * RB * px, ly = cy + s1 * RB * py;
          tz.add(at(mesh(cylZ(RT, 0.05, 10), M.steel), v3(lx, ly, -0.025)));
          const hp = []; for (let i = 0; i <= 64; i++) { const t = i / 64, ang = t * 24 * Math.PI * 2, z = ZS + (zb - ZS) * t; hp.push(v3(lx + 0.0092 * Math.cos(ang), ly + 0.0092 * Math.sin(ang), z)); }
          const fin = mesh(new T.TubeGeometry(new T.CatmullRomCurve3(hp), 64, 0.0016, 4, false), S.tzLamp);
          fin.raycast = () => {};
          tz.add(fin);
        }
      };
      for (const th of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) hairpin(th);
      S.tzLight = new T.PointLight(0xFF3A10, 0, 0.9, 2); S.tzLight.position.set(0, 0.0, -0.18); tz.add(S.tzLight);
      S.clickables = S.clickables || []; S.clickables.push({ obj: tz, tag: "TZ-104", fn: () => { if (S.burnt) replaceHeater(); else tip("<b>TZ-104</b>: resistência a " + fmt(S.proc.Th, 0) + " °C (máximo 200 °C). Fora da água ela queima em segundos.", ""); } });
      S.tz = tz; S.tzGlow = 0; }
    // dreno
    pipeRun([v3(0.12, 0.64, 0.14), v3(0.12, 0.4, 0.14), v3(0.12, 0.4, 0.3)], 0.016, M.water, ac);   // a sucção sai em x -0,2 / z 0: o dreno fica do outro lado, sem cruzar
    openEnd(v3(0.12, 0.4, 0.3), v3(0, 0, 1), 0.016, ac); // boca do dreno (oca)
    { const bf = mesh(new T.CircleGeometry(0.0146, 20), M.bore, false, false); bf.rotation.x = -Math.PI / 2; bf.position.set(0.12, 0.641, 0.14); ac.add(bf); } // furo no fundo do tanque (ralo)
    // registro de esfera do dreno (mesmo modelo dos registros da linha): alavanca alinhada = aberto, de través = fechado
    { const vm = ballValve(ac, v3(0.12, 0.4, 0.22), v3(0, 0, 1), 0.016); S.drainLever = vm.lv; vm.lv.rotation.y = Math.PI / 2;
      S.clickables = S.clickables || [];
      S.clickables.push({ obj: vm.g, tag: "DRENO", fn: () => { S.lvl.drain = !S.lvl.drain; renderHud(); tip(S.lvl.drain ? "Registro do dreno <b>aberto</b>: a água sai do tanque." : "Registro do dreno <b>fechado</b>.", ""); } }); }
    S.ac = ac;
  }
  function setWater(L) { const h = Math.max(0.002, 0.88 * L / 100 - 0.001); S.water.scale.y = h; S.water.position.set(0, 0.651 + h / 2, 0); }

  /* ---------- painel com CLP DVP-style ---------- */
  function buildPanel(root) {
    const pn = new T.Group(); pn.position.set(-4.98, 0, -1.2); pn.rotation.y = Math.PI / 2; root.add(pn);
    const cab = mat(0xBFC3AE, 0.12, 0.6);
    // ---------- biblioteca de componentes de quadro elétrico: trilho DIN, canaleta ranhurada, bornes, fonte, etc. ----------
    const steelM = mat(0xC9D0D6, 0.7, 0.35), steelD = mat(0x6C747C, 0.5, 0.5), blkM = mat(0x1B1E22, 0.1, 0.7), whtM = mat(0xF2F3F4, 0.05, 0.55);
    const bx = (p, w, h, d, m, x, y, z) => { const o = mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
    const cyl = (p, r, l, m, x, y, z, seg = 14) => { const o = mesh(cylZ(r, l, seg), m); o.position.set(x, y, z); p.add(o); return o; };
    const decalM = (tex, rough = 0.6) => new T.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const screwHead = (p, x, y, z, r = 0.004) => { cyl(p, r, 0.003, steelD, x, y, z, 12); const s = bx(p, r * 1.5, 0.0009, 0.0008, blkM, x, y, z + 0.0018); s.rotation.z = 0.6; };
    // trilho DIN ômega (35 mm) com furos oblongos e parafusos de fixação
    const rail3d = (p, cx, y, len, screws = []) => {
      const z0 = 0.031;
      for (const s of [-1, 1]) { bx(p, len, 0.004, 0.0015, steelM, cx, y + s * 0.0155, z0); bx(p, len, 0.0015, 0.0075, steelM, cx, y + s * 0.0135, z0 + 0.0035); }
      bx(p, len, 0.027, 0.0015, steelM, cx, y, z0 + 0.0075);
      const n = Math.floor(len / 0.025), im = new T.InstancedMesh(new T.BoxGeometry(0.015, 0.0055, 0.0018), blkM, n), m4 = new T.Matrix4();
      for (let i = 0; i < n; i++) { m4.setPosition(cx - len / 2 + 0.0125 + i * 0.025, y, z0 + 0.0079); im.setMatrixAt(i, m4); }
      p.add(im);
      for (const sx of screws) screwHead(p, sx, y, z0 + 0.0105);
    };
    // canaleta ranhurada (dedos de plástico) com tampas nas pontas
    const ductTex = canvasTex(512, 96, (c, w, h) => {
      // vista de frente: tampa lisa no meio (voltada para a porta) e só os furos/dedos nas bordas de cima e de baixo, por onde entram os fios
      c.fillStyle = "#B6BCC2"; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 28) { c.fillStyle = "#454C52"; c.fillRect(x + 8, 3, 12, 15); c.fillRect(x + 8, h - 18, 12, 15); }
      c.fillStyle = "#8E959C"; c.fillRect(0, 19, w, 2); c.fillRect(0, h - 21, w, 2);
      c.fillStyle = "#CBD0D5"; c.fillRect(0, 22, w, 2);
    });
    // canaleta de PVC cinza-escuro, funda (quase a profundidade dos componentes): tampa lisa na frente e rasgos (dedos) só nas faixas de cima e de baixo, por onde os fios entram
    const ductM = mat(0x666A70, 0.1, 0.72), ductLid = mat(0x7B8087, 0.1, 0.62), slitM = mat(0x2A2D31, 0.1, 0.8), DD = 0.075;
    const slits = (p, n, w, h, x0, y0, dx, dy, z, hor) => { const im = new T.InstancedMesh(new T.BoxGeometry(w, h, 0.002), slitM, n), m4 = new T.Matrix4(); for (let i = 0; i < n; i++) { m4.setPosition(x0 + dx * i, y0 + dy * i, z); im.setMatrixAt(i, m4); } p.add(im); };
    // Canaleta ranhurada: a FRENTE é uma tampa removível totalmente lisa (sem furo). Os rasgos (dedos) ficam só nas paredes laterais
    // (as de cima e de baixo, voltadas para o equipamento), por onde o fio entra na canaleta.
    const notches = (p, n, w, h, d, x0, y0, dx, dy, z) => { const im = new T.InstancedMesh(new T.BoxGeometry(w, h, d), slitM, n), m4 = new T.Matrix4(); for (let i = 0; i < n; i++) { m4.setPosition(x0 + dx * i, y0 + dy * i, z); im.setMatrixAt(i, m4); } p.add(im); };
    const duct3d = (p, cx, y, len) => {
      const H = 0.06, zf = 0.03 + DD, zc = 0.03 + DD / 2;
      bx(p, len, H, DD, ductM, cx, y, zc);
      bx(p, len - 0.004, H - 0.004, 0.004, ductLid, cx, y, zf + 0.002);              // tampa lisa de frente, face inteira, sem furo
      const n = Math.floor((len - 0.02) / 0.016);
      for (const sy of [-1, 1]) notches(p, n, 0.007, 0.0024, DD - 0.012, cx - (n - 1) * 0.008, y + sy * (H / 2), 0.016, 0, zc - 0.001);   // rasgos nas paredes de cima e de baixo
      for (const sx of [-1, 1]) bx(p, 0.004, H + 0.002, DD + 0.002, ductLid, cx + sx * (len / 2 + 0.002), y, zc);          // tampas das pontas
    };
    const vduct3d = (p, cx, y0, y1) => {      // canaleta vertical lateral (moldura do quadro), mesma construção: frente lisa, rasgos nas paredes laterais
      const W = 0.05, L = y1 - y0, cy = (y0 + y1) / 2, zf = 0.03 + DD, zc = 0.03 + DD / 2;
      bx(p, W, L, DD, ductM, cx, cy, zc);
      bx(p, W - 0.004, L - 0.004, 0.004, ductLid, cx, cy, zf + 0.002);
      const n = Math.floor((L - 0.02) / 0.016);
      for (const sx of [-1, 1]) notches(p, n, 0.0024, 0.007, DD - 0.012, cx + sx * (W / 2), cy - (n - 1) * 0.008, 0, 0.016, zc - 0.001);
      for (const sy of [-1, 1]) bx(p, W + 0.002, 0.004, DD + 0.002, ductLid, cx, cy + sy * (L / 2 + 0.002), zc);
    };
    // régua de bornes modulares (cinza/bege, PE amarelo-verde, azul do neutro) com parafuso frontal, entradas de fio, marcador e fim de linha
    const termCols = [0xB1B6BB, 0xE3C93C, 0x4A7FC4, 0x8F959B];
    const termGeo = new T.BoxGeometry(0.0058, 0.05, 0.04), entryGeo = new T.BoxGeometry(0.0034, 0.0075, 0.0012), mkGeo = new T.BoxGeometry(0.0046, 0.0105, 0.0010), scGeo = cylZ(0.0019, 0.002, 10);
    const entryM = mat(0xF08A1C, 0.05, 0.5), mkM = whtM, greenM = mat(0x2EA84F, 0.05, 0.6);
    const terminalStrip = (p, x0, y, kinds) => {
      const P = 0.0062; let x = x0;
      kinds.forEach((k, i) => {
        const w = k === 3 ? 0.004 : 0.0058, cx = x + w / 2;
        const body = mesh(k === 3 ? new T.BoxGeometry(0.004, 0.05, 0.04) : termGeo, mat(termCols[k], 0.05, 0.6)); body.position.set(cx, y, 0.06); p.add(body);
        if (k !== 3) {
          for (const s of [-1, 1]) { const e = mesh(entryGeo, entryM); e.position.set(cx, y + s * 0.0185, 0.0807); p.add(e); const hole = mesh(scGeo, blkM); hole.position.set(cx, y + s * 0.0095, 0.0808); p.add(hole); }
          const m = mesh(mkGeo, mkM); m.position.set(cx, y, 0.0806); p.add(m);
          if (k === 1) { const g = mesh(new T.BoxGeometry(0.0058, 0.012, 0.0012), greenM); g.position.set(cx, y - 0.003, 0.0809); p.add(g); }
        }
        x += (k === 3 ? 0.004 : P);
      });
      bx(p, 0.0062 * 4, 0.0028, 0.0022, steelM, x0 + 0.0062 * 2.2, y + 0.0215, 0.0808);   // ponte (jumper) nos primeiros bornes
    };
    // fonte 24 V: modelo 3D de fonte-24v.js (escala 1,5), alimentada
    const psu = (p, x, y) => {
      const g = new T.Group(); g.position.set(x, y, 0.04); p.add(g);
      const ps = window.PS3D.criar({ T, v3, at, canvasTex, mat, mesh, cylX, cylZ });
      ps.controles[0].aplicar(1);
      ps.objeto.scale.setScalar(1.5); ps.objeto.position.set(0, -0.09, 0.09); g.add(ps.objeto);
      return g;
    };
    // disjuntor modular DIN (estilo Acti9): corpo branco, alavanca escura, parafusos nos bornes e etiqueta amarela
    // barra de terra (PE) com parafusos e fio verde-amarelo
    const earthBar = (p, cx, y) => {
      bx(p, 0.26, 0.014, 0.012, mat(0xB96F32, 0.4, 0.45), cx, y, 0.045);
      for (let i = 0; i < 8; i++) { screwHead(p, cx - 0.105 + i * 0.03, y, 0.0515, 0.0042); cyl(p, 0.0036, 0.004, mat(0xD9C21E, 0.1, 0.5), cx - 0.105 + i * 0.03, y + 0.011, 0.052, 10); }
    };
    // acabamentos externos comuns: guarnição de borracha, aba contra chuva e orelhas de fixação
    const cabinetShell = (p, ycen, hh) => {
      const rim = mat(0xB4B8A3, 0.12, 0.6);
      // dobra da boca do gabinete (para dentro) e ressalto externo em volta da abertura
      for (const sx of [-1, 1]) { bx(p, 0.026, hh, 0.012, rim, sx * 0.417, ycen, 0.314); bx(p, 0.012, hh + 0.012, 0.014, rim, sx * 0.456, ycen, 0.313); }
      for (const sy of [-1, 1]) { bx(p, 0.86, 0.026, 0.012, rim, 0, ycen + sy * (hh / 2 - 0.013), 0.314); bx(p, 0.924, 0.012, 0.014, rim, 0, ycen + sy * (hh / 2 + 0.006), 0.313); }
    };
    // furos da chapa de montagem: parafusos nos cantos
    const plateScrews = (p, ycen) => { for (const sx of [-1, 1]) for (const sy of [-1, 1]) screwHead(p, sx * 0.405, ycen + sy * 0.595, 0.031, 0.0055); };
    cabinetShell(pn, 1.45, 1.3); plateScrews(pn, 1.45); earthBar(pn, -0.2, 0.87);
    vduct3d(pn, -0.395, 0.86, 2.04); vduct3d(pn, 0.395, 0.86, 2.04);
    // caixa aberta (fundo + laterais)
    pn.add(at(mesh(new T.BoxGeometry(0.9, 1.3, 0.02), cab), v3(0, 1.45, 0.01)));
    pn.add(at(mesh(new T.BoxGeometry(0.02, 1.3, 0.32), cab), v3(-0.44, 1.45, 0.16)));
    pn.add(at(mesh(new T.BoxGeometry(0.02, 1.3, 0.32), cab), v3(0.44, 1.45, 0.16)));
    pn.add(at(mesh(new T.BoxGeometry(0.9, 0.02, 0.32), cab), v3(0, 2.09, 0.16)));
    pn.add(at(mesh(new T.BoxGeometry(0.9, 0.02, 0.32), cab), v3(0, 0.81, 0.16)));
    pn.add(at(mesh(new T.BoxGeometry(0.84, 1.24, 0.01), mat(0xD8651B, 0.12, 0.42)), v3(0, 1.45, 0.025)));
    // porta com articulação à direita: abre para a sala (clique na porta). Na face externa: sinaleiros, seletora da resistência, LIGA, DESLIGA e EMERGÊNCIA
    S.clickables = S.clickables || [];
    const hinge = new T.Group(); hinge.position.set(0.45, 1.45, 0.32); hinge.rotation.y = 0; pn.add(hinge);
    S.door = { hinge, open: false, ang: 0 };
    const rrShape = (w, h, r) => { const sh = new T.Shape(), x = -w / 2, y = -h / 2; sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h); sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y); return sh; };
    const doorGeo = new T.ExtrudeGeometry(rrShape(0.91, 1.31, 0.01), { depth: 0.014, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 6 }); doorGeo.translate(0, 0, -0.007);
    const doorM = at(mesh(doorGeo, cab), v3(-0.45, 0, 0)); hinge.add(doorM);
    const DZ = 0.011, DXc = -0.45, dp = (x, y, z = DZ) => v3(DXc + x, y, z);
    S.clickables.push({ obj: doorM, tag: "PORTA", fn: () => { S.door.open = !S.door.open; tip(S.door.open ? "Porta do painel <b>aberta</b>: o CLP e o inversor aparecem. Clique na porta de novo para fechar." : "Porta <b>fechada</b>: use a seletora da resistência, LIGA, DESLIGA e EMERGÊNCIA. Clique na porta (fora dos botões) para abrir.", ""); } });
    // IHM KTP700 (modelo 3D de ihm.js): a tela é redesenhada por drawHmi(); toque nas abas da tela ou nas teclas F1 a F5
    { const hc = document.createElement("canvas"); hc.width = 1044; hc.height = 576;
      const ht = new T.CanvasTexture(hc); ht.colorSpace = T.SRGBColorSpace; ht.anisotropy = 8;
      S.hmi = { c: hc, tex: ht, page: 0, win: 60, ts: 0 };
      S.panelScreen = { tex: ht, canvas: hc, draw() { drawHmi(); } };
      const hg = new T.Group(); hg.position.copy(dp(0, 0.5)); hinge.add(hg); S.hmiG = hg;
      const K = 1.65, ihm = window.IHM3D.criar({ T, v3, at, canvasTex, mat, mesh, cylZ });
      ihm.objeto.scale.setScalar(K); ihm.objeto.position.set(0, -0.079 * K, -0.0135 * K); hg.add(ihm.objeto);
      ihm.usarTela(ht); S.hmiModel = ihm;
      S.clickables.push({ obj: hg, tag: "HMI", fn: (hit) => hmiToque(hit) });
      const rd = mat(0x1A1D21, 0.3, 0.6);
      const port = new T.Object3D(); port.position.set(0.08, -0.11, -0.04); hg.add(port);
      // cabo de comunicação IHM → CLP (RS-485): o caminho fica escondido na canaleta, sem trecho solto na frente dos componentes
      const cabM = new T.MeshStandardMaterial({ color: 0x1B2025, roughness: 0.6 });
      pn.add(at(mesh(new T.BoxGeometry(0.014, 0.016, 0.022), rd), v3(-0.299, 1.83, 0.085)));   // conector no CLP
      S.updateHmiCable = () => {};
      { const cab2 = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([v3(-0.304, 1.598, 0.062), v3(-0.304, 1.6125, 0.07), v3(-0.304, 1.66, 0.088), v3(-0.304, 1.76, 0.092), v3(-0.3, 1.82, 0.09), v3(-0.298, 1.83, 0.085)], false, 'centripetal'), 24, 0.0035, 8, false), cabM); pn.add(cab2); }   // trecho que sai da canaleta e sobe até o CLP
      drawHmi(true); }
    const plate = (txt, x, y, w, col = "#1F2328", fg = "#fff", fs = 34) => hinge.add(at(mesh(new T.PlaneGeometry(w, w * 0.3), new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: canvasTex(200, 60, (c) => { c.fillStyle = col; c.fillRect(0, 0, 200, 60); c.fillStyle = fg; c.font = "bold " + fs + "px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(txt, 100, 32); }) }), false), dp(x, y)));
    const bezel = mat(0x2A2F36, 0.4, 0.5);
    // acabamento simples (gabinete metálico de parede): porta lisa com dobra de retorno e gaxeta preta em anel, fechadura de came de 1/4 de volta, dobradiças pequenas e plaqueta
    { const chrome = mat(0xD3D8DD, 0.8, 0.28), dkM = mat(0x2A2F36, 0.4, 0.5);
      for (const sx of [-1, 1]) hinge.add(at(mesh(new T.BoxGeometry(0.008, 1.314, 0.026), cab), v3(DXc + sx * 0.457, 0, -0.019)));
      for (const sy of [-1, 1]) hinge.add(at(mesh(new T.BoxGeometry(0.914, 0.008, 0.026), cab), v3(DXc, sy * 0.653, -0.019)));
      const gs = rrShape(0.86, 1.24, 0.03); gs.holes.push(new T.Path(rrShape(0.844, 1.224, 0.026).getPoints(10)));
      const gasket = mesh(new T.ExtrudeGeometry(gs, { depth: 0.009, bevelEnabled: false, curveSegments: 8 }), mat(0x15171A, 0.05, 0.9)); gasket.position.set(DXc, 0, -0.0195); hinge.add(gasket);
      const hp = dp(-0.405, 0.05);
      hinge.add(at(mesh(cylZ(0.02, 0.01, 24), dkM), v3(hp.x, hp.y, DZ + 0.005)));
      hinge.add(at(mesh(cylZ(0.013, 0.012, 20), chrome), v3(hp.x, hp.y, DZ + 0.012)));
      hinge.add(at(mesh(new T.BoxGeometry(0.003, 0.016, 0.002), blkM), v3(hp.x, hp.y, DZ + 0.0185)));
      for (const sy of [-0.5, 0, 0.5]) {                          // dobradiças pequenas (tambor + folha)
        const y = 1.45 + sy;
        const b = mesh(new T.CylinderGeometry(0.008, 0.008, 0.08, 14), chrome); b.position.set(0.462, y, 0.324); b.userData.ext = true; pn.add(b);
        { const lf = at(mesh(new T.BoxGeometry(0.03, 0.08, 0.003), chrome), v3(0.446, y, 0.3185)); lf.userData.ext = true; pn.add(lf); }
      }
      const np = canvasTex(256, 128, c => { c.fillStyle = "#C9CED3"; c.fillRect(0, 0, 256, 128); c.strokeStyle = "#7B838B"; c.lineWidth = 4; c.strokeRect(5, 5, 246, 118); c.fillStyle = "#1F2933"; c.font = "bold 28px Arial"; c.textAlign = "center"; c.fillText("QDC-01 · CLP", 128, 40); c.font = "bold 22px Arial"; c.fillText("220 V · 60 Hz · IP54", 128, 72); c.font = "18px Arial"; c.fillText("SENAI · Eletromecânica", 128, 104); });
      hinge.add(at(mesh(new T.PlaneGeometry(0.12, 0.06), decalM(np, 0.35)), dp(0.3, -0.55, DZ + 0.0008)));
    }
    // sinaleiros
    // luz piloto: lente em domo translúcida sem aro preto (só um anel fino cromado) + halo aditivo que se vê de longe quando acesa
    const haloTex = canvasTex(64, 64, (c) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(0.6, "rgba(255,255,255,0.14)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.clearRect(0, 0, 64, 64); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); });
    S.doorLamps = [["LIGADO", 0x2EE07A], ["NÍV. ALTO", 0xE0503C], ["NÍV. BAIXO", 0xFFD21F], ["RESISTÊNCIA", 0xFF8A1F], ["EMERGÊNCIA", 0xF2F3F4]].map(([t, c], i) => {
      const x = -0.34 + i * 0.17, cOn = new T.Color(c), cOff = cOn.clone().multiplyScalar(0.3);
      const m = new T.MeshStandardMaterial({ color: cOff.clone(), emissive: c, emissiveIntensity: 0.05, roughness: 0.22, metalness: 0, transparent: true, opacity: 0.96 });
      hinge.add(at(mesh(cylZ(0.0285, 0.008, 32), new T.MeshStandardMaterial({ color: 0xD3D8DD, metalness: 0.85, roughness: 0.25 })), dp(x, 0.3, DZ + 0.004)));   // anel cromado fino
      hinge.add(at(mesh(cylZ(0.0245, 0.013, 32), m), dp(x, 0.3, DZ + 0.0125)));                                                                         // corpo da lente (reto, como o botão)
      const dome = mesh(new T.SphereGeometry(0.0245, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), m); dome.scale.set(1, 1, 0.2); hinge.add(at(dome, dp(x, 0.3, DZ + 0.019)));   // tampo quase plano, só levemente abaulado
      const hm = new T.MeshBasicMaterial({ map: haloTex, color: c, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
      const halo = mesh(new T.PlaneGeometry(0.2, 0.2), hm, false); halo.renderOrder = 6; hinge.add(at(halo, dp(x, 0.3, DZ + 0.04)));
      m.userData = { cOn, cOff, hm };
      plate(t, x, 0.235, 0.15, "#E8E8E8", "#1F2328", 28); return m;
    });
    // botões: S.btn[nome] = { cap, z0 }
    S.btn = {};
    const pushbtn = (name, txt, x, y, col, big) => {
      const g = new T.Group(); g.position.copy(dp(x, y)); hinge.add(g);
      const chromeB = new T.MeshStandardMaterial({ color: 0xD3D8DD, metalness: 0.85, roughness: 0.25 }), blkB = new T.MeshStandardMaterial({ color: 0x15181C, roughness: 0.5, metalness: 0.2 });
      const cap = new T.Group(); g.add(cap);
      if (big) {   // botão de emergência: cogumelo vermelho sobre plaqueta amarela, base preta
        g.add(at(mesh(cylZ(0.066, 0.004, 40), new T.MeshStandardMaterial({ color: 0xF2C318, roughness: 0.5 })), v3(0, 0, 0.002)));
        g.add(at(mesh(cylZ(0.026, 0.018, 32), blkB), v3(0, 0, 0.013)));      // haste preta de 22 mm (cabeça de 40 mm), mais estreita que a cabeça: ao apertar, o cogumelo não afunda nela
        cap.position.set(0, 0, 0.024);
        const prof = [[0, 0.034], [0.018, 0.0335], [0.031, 0.0305], [0.0405, 0.0235], [0.0435, 0.0155], [0.0415, 0.007], [0.034, 0.002], [0.022, 0.0005], [0, 0.0005]].map(p => new T.Vector2(p[0], p[1]));
        cap.add(mesh(new T.LatheGeometry(prof, 48).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.05, side: T.DoubleSide })));
        cap.add(at(mesh(new T.TorusGeometry(0.036, 0.0012, 6, 48), new T.MeshBasicMaterial({ color: 0xFF8A7A, transparent: true, opacity: 0.35 }), false), v3(0, 0, 0.032)));   // reflexo no topo
      } else {     // botão de comando: anel cromado, colar preto e tampa plana alta com o símbolo I / O
        g.add(at(mesh(cylZ(0.043, 0.008, 36), chromeB), v3(0, 0, 0.004)));
        g.add(at(mesh(cylZ(0.034, 0.014, 32), blkB), v3(0, 0, 0.009)));
        cap.position.set(0, 0, 0.014);
        cap.add(at(mesh(cylZ(0.029, 0.024, 32), new T.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.05 })), v3(0, 0, 0.012)));
        const isI = name === "liga";
        const sy = canvasTex(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = "#fff"; c.lineWidth = 9; c.lineCap = "round"; c.beginPath(); if (isI) { c.moveTo(32, 12); c.lineTo(32, 52); } else c.arc(32, 32, 18, 0, 7); c.stroke(); });
        cap.add(at(mesh(new T.PlaneGeometry(0.036, 0.036), new T.MeshBasicMaterial({ map: sy, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false), v3(0, 0, 0.0245)));
      }
      S.btn[name] = { cap, z0: cap.position.z, g };
      plate(txt, x, y - (big ? 0.1 : 0.068), big ? 0.17 : 0.13, "#E8E8E8", "#1F2328", 30);
      return g;
    };
    const press = (name, on) => { const b = S.btn[name]; if (b) b.cap.position.z = b.z0 - (on ? (name === "emerg" ? 0.006 : 0.012) : 0); };
    const pulse = (name, set) => { press(name, true); set(true); setTimeout(() => { press(name, false); set(false); }, 380); };
    const gl = pushbtn("liga", "LIGA", -0.12, -0.04, 0x1FA64A), gd = pushbtn("desl", "DESLIGA", 0.07, -0.04, 0xC0392B), ge = pushbtn("emerg", "EMERGÊNCIA", 0.31, -0.04, 0xD62718, true);
    S.clickables.push({ obj: gl, tag: "LIGA", fn: () => { const io = window.PLC && PLC.io; pulse("liga", v => { if (io) io.btn.X2 = v; if (window.MD) MD.liga = v; }); } });
    S.clickables.push({ obj: gd, tag: "DESLIGA", fn: () => { const io = window.PLC && PLC.io; pulse("desl", v => { if (io) io.btn.X3 = v; if (window.MD) MD.desl = v; }); } });
    S.clickables.push({ obj: ge, tag: "EMERGENCIA", fn: () => {
      S.ui.emerg = !S.ui.emerg; press("emerg", S.ui.emerg);
      tip(S.ui.emerg ? "<b>EMERGÊNCIA acionada</b>: bomba, válvula e resistência são desenergizadas na hora. O botão fica travado; clique de novo para destravar (rearme)." : "Emergência <b>rearmada</b>. A bancada pode ser ligada de novo.", S.ui.emerg ? "bad" : "");
    } });
    // seletor rotativo de painel (22 mm): aro cromado, colar, botão preto de lateral ranhurada e ponteiro com linha indicadora branca
    const knob3d = (par, z0) => {
      const chrome = mat(0xD3D8DD, 0.8, 0.28), blkK = mat(0x15181C, 0.25, 0.45), grv = mat(0x2C3036, 0.2, 0.55);
      par.add(at(mesh(cylZ(0.046, 0.008, 36), chrome), v3(0, 0, z0 + 0.004)));
      par.add(at(mesh(cylZ(0.039, 0.01, 36), mat(0x23272D, 0.3, 0.5)), v3(0, 0, z0 + 0.011)));
      const lv = new T.Group(); lv.position.set(0, 0, z0 + 0.016); par.add(lv);
      lv.add(at(mesh(new T.CylinderGeometry(0.027, 0.031, 0.024, 32).rotateX(Math.PI / 2), blkK), v3(0, 0, 0.012)));
      const rg = new T.InstancedMesh(new T.BoxGeometry(0.0035, 0.006, 0.02), grv, 20), m4 = new T.Matrix4(), q4 = new T.Quaternion(), zz = new T.Vector3(0, 0, 1), one = new T.Vector3(1, 1, 1);
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; q4.setFromAxisAngle(zz, a - Math.PI / 2); m4.compose(new T.Vector3(Math.cos(a) * 0.0305, Math.sin(a) * 0.0305, 0.012), q4, one); rg.setMatrixAt(i, m4); }
      lv.add(rg);
      lv.add(at(mesh(new T.BoxGeometry(0.02, 0.056, 0.012), blkK), v3(0, 0.016, 0.03)));       // ponteiro (lingueta)
      lv.add(at(mesh(cylZ(0.01, 0.012, 18), blkK), v3(0, 0.044, 0.03)));
      lv.add(at(mesh(new T.BoxGeometry(0.004, 0.05, 0.0015), mat(0xF2F3F4, 0.05, 0.5)), v3(0, 0.02, 0.0365)));   // linha branca
      return lv;
    };
    // seletora da resistência (2 posições): DESL / LIG
    { const g = new T.Group(); g.position.copy(dp(-0.31, -0.04)); hinge.add(g);
      const lv = knob3d(g, 0); S.selRes = lv; lv.rotation.z = 0.6;
      const lp = canvasTex(256, 120, c => { c.fillStyle = "#E8E8E8"; c.fillRect(0, 0, 256, 66); c.fillStyle = "#1F2328"; c.font = "bold 36px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("RESISTÊNCIA", 128, 34); c.fillRect(0, 66, 256, 54); c.fillStyle = "#fff"; c.font = "bold 30px Arial"; c.fillText("DESL ◄   ► LIG", 128, 94); });
      hinge.add(at(mesh(new T.PlaneGeometry(0.16, 0.075), new T.MeshBasicMaterial({ map: lp, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), dp(-0.31, -0.128)));   // uma só plaqueta (antes eram duas sobrepostas e piscavam)
      S.clickables.push({ obj: g, tag: "SELRES", fn: () => {
        S.ui.selRes = !S.ui.selRes; const P = S.proc;
        if (window.PLC && PLC.io) PLC.io.btn.X6 = S.ui.selRes;
        if (!(window.PLC && PLC.run) && P) { P.run = S.ui.selRes; if (P.run && P.trip) { if (P.T > P.lim - 5) { tip("O termostato de segurança ainda está atuado: espere a água esfriar alguns graus para rearmar.", "bad"); P.run = false; S.ui.selRes = false; } else P.trip = false; } }
        tip(S.ui.selRes ? "Seletora da resistência em <b>LIG</b>" + (window.PLC && PLC.run ? ": o sinal chega ao CLP em X6 (o programa decide se liga a resistência)." : ": o termostato mantém a água no setpoint.") : "Seletora da resistência em <b>DESL</b>.", "");
      } }); }
    // trilhos DIN e canaletas
    rail3d(pn, 0, 1.78, 0.78, [-0.37, 0, 0.37]); rail3d(pn, 0, 1.38, 0.78, [-0.37, -0.07, 0.3, 0.37]); rail3d(pn, -0.2, 1.04, 0.32, [-0.35, -0.05]);
    for (const y of [1.97, 1.58, 1.16]) duct3d(pn, 0, y, 0.78);
    // CLP DVP20SX2: modelo 3D de clp-delta-dvp20sx2.js (escala 2:1), já com os fios que seguem para as canaletas
    S.plcModel = window.CLP3D.criar({ T, v3, at, canvasTex, mat, mesh, cylX, cylZ });
    // os dois CLPs ficam no mesmo lugar do trilho; aparece o escolhido na aba CLP
    const plc = new T.Group(); plc.position.set(-0.2, 1.78, 0.04); pn.add(plc);
    plc.add(S.plcModel.objeto);
    S.plc3d = plc;
    S.s7Model = window.S7D.criar({ T, v3, at, canvasTex, mat, mesh, cylX });
    S.s7G = new T.Group(); S.s7G.position.set(0.2, -1.78, -0.04); plc.add(S.s7G);   // dentro do grupo S7 valem as coordenadas do quadro
    S.s7Model.objeto.scale.setScalar(2); S.s7Model.objeto.position.set(-0.2, 1.68, 0.1); S.s7G.add(S.s7Model.objeto);
    drawPlc();
    // Contatores e relés de interface no trilho DIN: as janelas verdes indicam bobinas energizadas.
    S.coilLamps = {};
    const switchgear = (tag, x, y) => {
      const g = new T.Group(); g.position.set(x, y, 0.04); pn.add(g);
      const etiqueta = (larg, yy, zz) => {
        const label = canvasTex(240, 64, c => { c.fillStyle = "#F0CF18"; c.fillRect(0, 0, 240, 64); c.fillStyle = "#111"; c.font = "bold 34px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(tag, 120, 32); });
        g.add(at(mesh(new T.PlaneGeometry(larg, 0.014), new T.MeshBasicMaterial({ map: label, toneMapped: false }), false), v3(0, yy, zz)));
      };
      {
        // modelo 3D de contator.js (escala 1,7: os polos ficam a 24 mm, onde chegam os fios)
        const km = window.KM3D.criar({ T, v3, at, canvasTex, mat, mesh, cylZ });
        km.controles[1].aplicar(0);
        const ocultos = []; km.objeto.traverse(o => { if (!o.visible) ocultos.push(o); }); ocultos.forEach(o => o.parent.remove(o));   // tira o esquema didático
        km.objeto.scale.setScalar(1.7); km.objeto.position.set(0, -0.072, 0.081); g.add(km.objeto);
        const lamp = new T.MeshStandardMaterial({ color: 0x344039, emissive: 0x000000 });
        g.add(at(mesh(new T.BoxGeometry(0.012, 0.008, 0.004), lamp), v3(0.027, -0.012, 0.166)));
        etiqueta(0.1, -0.083, 0.182);
        S.coilLamps[tag] = lamp;
        return g;
      }
    };
    switchgear("K1 · BOMBA", 0.22, 1.78);
    { // disjuntor QM1: modelo 3D de disjuntor.js, na mesma escala dos contatores (1,7), ligado
      const g = new T.Group(); g.position.set(0.01, 1.78, 0.04); pn.add(g);
      const qm = window.QM3D.criar({ T, v3, at, canvasTex, mat, mesh, cylX, cylZ });
      qm.controles[0].aplicar(1);
      qm.objeto.scale.setScalar(1.7); qm.objeto.position.set(0, -0.069, 0.063); g.add(qm.objeto);
      const tg = canvasTex(160, 48, c => { c.fillStyle = "#F0CF18"; c.fillRect(0, 0, 160, 48); c.fillStyle = "#111"; c.font = "bold 28px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("QM1", 80, 25); });
      g.add(at(mesh(new T.PlaneGeometry(0.06, 0.016), new T.MeshBasicMaterial({ map: tg, toneMapped: false }), false), v3(0, -0.083, 0.13)));
    }
    // 5 relés de interface (modelo 3D de rele-de-interface-finder.js), em pé no trilho: bobina em cima, contatos embaixo
    const KAX = [-0.31, -0.278, -0.246, -0.214, -0.182];
    ["KA1 · BOMBA", "KA2 · RES", "KA3", "KA4", "KA5"].forEach((tag, k) => {
      const g = new T.Group(); g.position.set(KAX[k], 1.38, 0.04); pn.add(g);
      const rl = window.KA3D.criar({ T, v3, at, canvasTex, mat, mesh });
      rl.controles[0].aplicar(0);
      rl.objeto.scale.setScalar(1.7);
      rl.objeto.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(v3(0, -1, 0), v3(0, 0, 1), v3(-1, 0, 0)));
      g.add(rl.objeto);
      const lamp = new T.MeshStandardMaterial({ color: 0x38433A, emissive: 0x000000 });
      g.add(at(mesh(new T.BoxGeometry(0.007, 0.007, 0.004), lamp), v3(0, 0.022, 0.147)));
      const tg = canvasTex(128, 48, c => { c.fillStyle = "#F0CF18"; c.fillRect(0, 0, 128, 48); c.fillStyle = "#111"; c.font = "bold 34px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("KA" + (k + 1), 64, 25); });
      const et = mesh(new T.PlaneGeometry(0.034, 0.012), new T.MeshBasicMaterial({ map: tg, toneMapped: false }), false); et.position.set(0, -0.018, 0.147); et.rotation.z = Math.PI / 2; g.add(et);
      S.coilLamps[tag] = lamp;
    });
    switchgear("K2 · RES", 0.08, 1.38);
    S.k1Lamp = S.coilLamps["K1 · BOMBA"];
    // Fiação guiada pelas canaletas: cada fio sai do terminal, desce/sobe reto, entra por um rasgo da canaleta (alinhado aos rasgos),
    // corre escondido dentro dela e sai por outro rasgo até o terminal de destino. Nada atravessa a frente dos equipamentos sem necessidade.
    const wireM = [0x24282D, 0x6B4226, 0x2F8FD6, 0x2F8FD6, 0x6B4226].map(c => mat(c, 0, 0.72));   // preto, marrom e azul como nos quadros reais
    const yelM = mat(0xF4F4F4, 0.05, 0.6), ferM = mat(0xC9CED3, 0.7, 0.3), tieB = mat(0x15181C, 0.1, 0.7);
    const wireEnds = (parent, pts, radius) => {       // ponteira metálica na ponta e marcador amarelo de identificação perto do terminal
      for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
        const a = v3(pts[i][0], pts[i][1], pts[i][2]), dir = v3(pts[j][0], pts[j][1], pts[j][2]).sub(a).normalize();
        const mk = mesh(new T.CylinderGeometry(radius * 1.55, radius * 1.55, 0.008, 8), yelM); mk.position.copy(a).addScaledVector(dir, 0.022); orientY(mk, dir); parent.add(mk);
        const fe = mesh(new T.CylinderGeometry(radius * 1.25, radius * 1.25, 0.008, 8), ferM); fe.position.copy(a).addScaledVector(dir, 0.004); orientY(fe, dir); parent.add(fe);
        const fl = mesh(new T.BoxGeometry(0.0016, 0.012, 0.007), yelM); fl.position.copy(a).addScaledVector(dir, 0.026); fl.position.x += radius * 2.4; parent.add(fl);   // bandeirola de identificação
        const tb = mesh(new T.CylinderGeometry(radius * 1.45, radius * 1.45, 0.0025, 8), tieB); tb.position.copy(a).addScaledVector(dir, 0.062); orientY(tb, dir); parent.add(tb);   // abraçadeira
      }
    };
    const wireOn = (parent, pts, color, radius = 0.0022) => {
      const curve = new T.CatmullRomCurve3(pts.map(p => v3(p[0], p[1], p[2])), false, "centripetal");
      parent.add(mesh(new T.TubeGeometry(curve, Math.max(24, pts.length * 10), radius, 8, false), color, false, false));
      wireEnds(parent, pts, radius);
    };
    const wire = (pts, color, radius) => wireOn(pn, pts, color, radius);
    // geometria dos rasgos das canaletas: passo de 16 mm, rasgos a 21,5 mm do centro (faixas de cima e de baixo)
    // Rasgos nas paredes de cima/baixo da canaleta (passo de 16 mm): o fio chega na vertical, na profundidade do meio da canaleta (z = 0,07), e entra pela parede lateral.
    const SLX0 = -0.368, SLP = 0.016, SLE = 0.03, ZS = 0.07, ZD = 0.062;
    const slx = x => SLX0 + Math.round((x - SLX0) / SLP) * SLP;
    // from/to: +1 = lado de cima da canaleta, -1 = lado de baixo. O fio chega reto ao rasgo, entra, anda escondido e sai por outro rasgo.
    const hop = (xi, xo, yc, from, to) => { const a = slx(xi), b = slx(xo), A = SLE + 0.035; return [[a, yc + from * A, ZS + 0.012], [a, yc + from * SLE, ZS], [a, yc + from * 0.014, ZD], [b, yc + to * 0.014, ZD], [b, yc + to * SLE, ZS], [b, yc + to * A, ZS + 0.012]]; };
    const dip = (xi, yc, from) => { const a = slx(xi), A = SLE + 0.035; return [[a, yc + from * A, ZS + 0.012], [a, yc + from * SLE, ZS], [a, yc + from * 0.014, ZD]]; };   // só entra na canaleta (o fio segue para fora do quadro)
    const land = (x, y, z, dir) => [[x, y + dir * 0.035, z + 0.01], [x, y, z]];        // chegada perpendicular ao terminal (dir +1 = vindo de cima)
    const D1 = 1.97, D2 = 1.58, D3 = 1.16, relayFaceZ = 0.113, controlZ = relayFaceZ, kmZ = 0.172, coilZ = 0.196;
    // bobina do contator: A1 em cima e A2 embaixo, os dois do lado direito
    const bobina = (cx, cy, j) => j ? [[cx + 0.046, cy + 0.05, coilZ], [cx + 0.045, cy - 0.055, coilZ + 0.006], [cx + 0.032, cy - 0.082, coilZ + 0.008], ...land(cx + 0.027, cy - 0.042, coilZ, -1)] : land(cx + 0.026, cy + 0.021, coilZ, 1);
    const phaseMat = [wireM[0], wireM[1], wireM[2]];
    // --- fios do S7-1200: bornes de cima (alimentação e entradas) e de baixo (saídas) para as canaletas
    for (let i = 0; i < 14; i++) {
      const x = -0.2 + 2 * (-48.5 + i * 7.45) / 1000;
      wireOn(S.s7G, [...dip(x, D1, -1).reverse(), ...land(x, 1.88, 0.08, 1)], i < 2 ? wireM[4] : wireM[0], 0.0016);
      if (i < 11) wireOn(S.s7G, [...land(x, 1.68, 0.11, -1).reverse(), ...dip(x, D2, 1)], i < 1 ? wireM[4] : wireM[0], 0.0016);
    }
    syncClp();
    // --- potência: alimentação -> K1 -> motor; derivação -> K2 -> resistência
    [-0.024, 0, 0.024].forEach((dx, i) => {
      const x = 0.22 + dx, k2x = 0.08 + dx, rT = 0.0032;
      const fx = 0.29 + i * 0.016;                       // entrada de K1 vem do alto, pela canaleta de cima
      wire([[fx, 2.10, 0.12], ...hop(fx, x, D1, 1, -1), ...land(x, 1.78 + 0.045, kmZ, 1)], phaseMat[i], rT);
      const xa = 0.32 + i * 0.016, outX = 0.15 + i * 0.02;   // saída de K1: canaleta do meio, desce ao lado da fonte, canaleta de baixo, motor
      wire([...land(x, 1.78 - 0.058, kmZ, -1).reverse(), ...hop(x, xa, D2, 1, -1), ...hop(xa, outX, D3, 1, -1), [outX, 0.89, 0.14], [outX, 0.84, 0.14]], phaseMat[i], rT);
      const fy = 0.20 + i * 0.016, xf = 0.096 + i * 0.016;   // entrada de K2: sai da canaleta de cima, passa pela do meio
      wire([[fy, 2.10, 0.12], ...hop(fy, xf, D1, 1, -1), ...hop(xf, k2x, D2, 1, -1), ...land(k2x, 1.38 + 0.045, kmZ, 1)], phaseMat[i], 0.0028);
      const k2out = 0.21 + i * 0.02;                     // saída de K2: canaleta de baixo, resistência
      wire([...land(k2x, 1.38 - 0.058, kmZ, -1).reverse(), ...hop(k2x, k2out, D3, 1, -1), [k2out, 0.89, 0.14], [k2out, 0.84, 0.14]], phaseMat[i], 0.0028);
    });
    // --- disjuntor QM1: entradas 1-3-5 vêm da canaleta de cima e saídas 2-4-6 descem para a do meio
    [-0.03, 0, 0.03].forEach((dx, i) => {
      const x = 0.01 + dx;
      wire([...dip(x, D1, -1).reverse(), ...land(x, 1.78 + 0.07, 0.096, 1)], phaseMat[i], 0.0032);
      wire([...land(x, 1.78 - 0.067, 0.096, -1).reverse(), ...dip(x, D2, 1)], phaseMat[i], 0.0032);
    });
    // --- fonte 24 V: L, N e PE sobem da canaleta de baixo; +24 V e 0 V vão para a canaleta do meio
    const peM = mat(0x2E9E44, 0.1, 0.6);
    [[-0.0092, phaseMat[1]], [0.0002, phaseMat[2]], [0.0095, peM]].forEach(([dx, m]) => wire([...dip(0.27 + dx, D3, 1).reverse(), ...land(0.27 + dx, 1.38 - 0.078, 0.236, -1)], m, 0.0022));
    [[-0.0178, wireM[4]], [-0.0106, wireM[4]], [-0.0034, wireM[3]], [0.0038, wireM[3]]].forEach(([dx, m]) => wire([...land(0.27 + dx, 1.38 + 0.081, 0.236, 1).reverse(), ...dip(0.27 + dx, D2, -1)], m, 0.0014));
    // --- relés: A1/A2 descem da canaleta do meio; contatos livres (KA3 a KA5) vão para a canaleta de baixo
    KAX.forEach((x, k) => {
      wire([...dip(x, D2, -1).reverse(), ...land(x, 1.38 + 0.064, 0.133, 1)], wireM[3], 0.0012);
      wire([...dip(x, D2, -1).reverse(), ...land(x, 1.38 + 0.078, 0.097, 1)], wireM[4], 0.0012);
      if (k > 1) { wire([...land(x, 1.38 - 0.065, 0.133, -1).reverse(), ...dip(x, D3, 1)], wireM[3], 0.0012); wire([...land(x, 1.38 - 0.082, 0.094, -1).reverse(), ...dip(x, D3, 1)], wireM[4], 0.0012); }
    });
    // --- contatos de KA1/KA2 -> bobinas de K1/K2 (sobem pelas canaletas do meio e de cima, sem cruzar a frente dos contatores)
    [[KAX[0], 0, [0.246, 0.256]], [KAX[1], 1, [0.106, 0.116]]].forEach(([rx, n, coils]) => {
      [0, 1].forEach((j) => {
        const xr = rx, xrun = -0.096 + n * 0.032 + j * 0.016, col = j ? wireM[4] : wireM[3];
        const start = land(xr, 1.38 - (j ? 0.082 : 0.065), j ? 0.094 : 0.133, -1).reverse();   // bornes 14 e 11
        if (!n) wire([...start, ...hop(xr, xrun, D3, 1, 1), ...hop(xrun, 0.064 + j * 0.016, D2, -1, 1), ...hop(0.064 + j * 0.016, coils[j], D1, -1, -1), ...bobina(0.22, 1.78, j)], col, 0.0012);
        else wire([...start, ...hop(xr, xrun, D3, 1, 1), ...hop(xrun, coils[j], D2, -1, -1), ...bobina(0.08, 1.38, j)], col, 0.0012);
      });
    });
    // painel do inversor de frequência, ao lado do painel do CLP
    const dg = new T.Group(); dg.position.set(-1.0, 0, 0); pn.add(dg); S.drvPanel = dg;
    dg.add(at(mesh(new T.BoxGeometry(0.9, 1.3, 0.02), cab), v3(0, 1.45, 0.01)));
    for (const sx of [-1, 1]) dg.add(at(mesh(new T.BoxGeometry(0.02, 1.3, 0.32), cab), v3(sx * 0.44, 1.45, 0.16)));
    for (const y of [2.09, 0.81]) dg.add(at(mesh(new T.BoxGeometry(0.9, 0.02, 0.32), cab), v3(0, y, 0.16)));
    dg.add(at(mesh(new T.BoxGeometry(0.84, 1.24, 0.01), mat(0xD8651B, 0.12, 0.42)), v3(0, 1.45, 0.025)));
    for (const y of [1.97, 1.2]) duct3d(dg, 0, y, 0.78);
    rail3d(dg, 0, 1.6, 0.78, [-0.37, 0.37]); rail3d(dg, -0.03, 0.98, 0.3, [-0.16, 0.1]);
    cabinetShell(dg, 1.45, 1.3); plateScrews(dg, 1.45); earthBar(dg, 0.0, 0.87);
    vduct3d(dg, -0.395, 0.86, 2.04); vduct3d(dg, 0.395, 0.86, 2.04);
    dg.add(at(mesh(new T.PlaneGeometry(0.42, 0.06), new T.MeshBasicMaterial({ map: canvasTex(560, 80, (c) => { c.fillStyle = "#1F2328"; c.fillRect(0, 0, 560, 80); c.fillStyle = "#fff"; c.font = "bold 34px Arial"; c.textAlign = "center"; c.fillText("PAINEL DO INVERSOR", 280, 52); }) }), false), v3(0, 2.17, 0.02)));
    terminalStrip(dg, -0.16, 0.98, [3, 1, 1, 0, 0, 0, 0, 2, 2, 0, 0, 0, 3]);
    S.drv3d = {}; S.clickables = S.clickables || [];
    const DRV_TIP = {
      cfw500: "Inversor <b>CF-500</b> já parametrizado: parte pelo <b>Y0</b> do CLP e a velocidade vem do <b>D1116</b> (4–20 mA, 0 a 60 Hz); se o programa nunca escreve no D1116 ele vai a 60 Hz; depois de escrever (ou com o D1116 no mapa), 0 fica na frequência mínima (3 Hz, ~5 %). Rampas de 10 s (padrão de fábrica).",
    };
    const mkDrive = (key, x, w, h, d) => {
      const g = new T.Group(); g.position.set(x, 1.6, 0.04); dg.add(g);
      g.add(at(mesh(new T.BoxGeometry(w + 0.03, h + 0.02, 0.006), M.alu), v3(0, 0, 0.003)));
      // modelo 3D do inversor (inversor-cfw500.js): origem na base, ampliado para a altura h usada na bancada
      const inv = window.INV3D.criar({ T, v3, at, canvasTex, mat, mesh }), k = h / 0.189, kz = d / 0.15;
      inv.controles[0].aplicar(1);   // com a tampa dos bornes
      inv.objeto.scale.set(k, k, kz); inv.objeto.position.set(0, -h / 2, d / 2 + 0.006); g.add(inv.objeto);
      // cabos de saída do inversor descendo para a canaleta
      for (let k = 0; k < 3; k++) { const wx = x - 0.03 + k * 0.03, z0 = 0.04 + d * 0.6; wireOn(dg, [[wx, 1.6 - h / 2, z0], [wx, 1.6 - h / 2 - 0.03, z0 + 0.012], ...dip(wx, 1.2, 1)], [wireM[0], wireM[1], wireM[2]][k], 0.003); }   // entram por rasgos da canaleta de baixo
      S.drv3d[key] = { g, inv, h };
      const D = window.DRV && window.DRV.list[key]; if (D) inv.mostrar(D.state);
      S.clickables.push({ obj: g, tag: key, fn: (hit, ev) => {
        goView("inversor");
        tip(DRV_TIP[key], "");
      } });
    };
    mkDrive("cfw500", 0, 0.14, 0.353, 0.19);
    S.vfd = S.drv3d.cfw500.g;
    // fonte 24 V e régua de bornes
    psu(pn, 0.27, 1.38);
    terminalStrip(pn, -0.33, 1.04, [3, 1, 1, 0, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3]);
    S.panel = pn;
    { const ih = pn.children.indexOf(hinge); S.panelInterior = pn.children.slice(ih + 1).filter(c => c !== dg && !(c.userData && c.userData.ext)); }   // interior do quadro do CLP: só desenhado com a porta aberta
    // eletrocalha
    // eletrocalha galvanizada suspensa no forro (tirantes) e eletrodutos cinza-escuro até os instrumentos
    const galv = mat(0xB4BCC4, 0.75, 0.38), TY = 2.72;
    const trayX = (x0, x1, z) => { const L = x1 - x0, cx = (x0 + x1) / 2; root.add(at(mesh(new T.BoxGeometry(L, 0.006, 0.2), galv), v3(cx, TY, z))); for (const dz of [-0.1, 0.1]) root.add(at(mesh(new T.BoxGeometry(L, 0.06, 0.006), galv), v3(cx, TY + 0.03, z + dz))); };
    const trayZ = (z0, z1, x) => { const L = z1 - z0, cz = (z0 + z1) / 2; root.add(at(mesh(new T.BoxGeometry(0.2, 0.006, L), galv), v3(x, TY, cz))); for (const dx of [-0.1, 0.1]) root.add(at(mesh(new T.BoxGeometry(0.006, 0.06, L), galv), v3(x + dx, TY + 0.03, cz))); };
    const rodM = mat(0x8A939C, 0.7, 0.4);
    for (const x of [-4.2, -3.2, -2.2, -1.2]) for (const dz of [-0.1, 0.1]) { root.add(at(mesh(new T.CylinderGeometry(0.005, 0.005, 3.2 - TY, 8), rodM), v3(x, (3.2 + TY) / 2, -1.2 + dz))); root.add(at(mesh(new T.BoxGeometry(0.03, 0.01, 0.24), rodM), v3(x, TY - 0.008, -1.2))); }
    for (const x of [-2.9, -1.9, -0.95]) for (const dz of [-0.1, 0.1]) { root.add(at(mesh(new T.CylinderGeometry(0.005, 0.005, 3.2 - TY, 8), rodM), v3(x, (3.2 + TY) / 2, -1.2 + dz))); root.add(at(mesh(new T.BoxGeometry(0.03, 0.01, 0.24), rodM), v3(x, TY - 0.008, -1.2))); }
    // eletrocalha + cabos: os cabos saem do TOPO DO QUADRO (prensa-cabos), sobem pela descida da calha, correm DENTRO da calha lado a lado e saem por baixo (gravidade) sobre cada peça. Entradas das derivações são vãos nas paredes da calha principal (T limpo, sem sobreposição).
    const unid = mat(0x8A939C, 0.8, 0.35), bush = mat(0x2B2F36, 0.3, 0.6), tieM = mat(0xDADDE0, 0.1, 0.6);
    const tieMatD = tieM.clone(); tieMatD.side = T.DoubleSide;
    const CR = 0.0045;                                   // raio do cabo (fino)
    const YT = TY + 0.0075;                              // altura do cabo deitado no fundo da calha
    const ZB = -0.52, XL = { LSH: 2.31, TSH: 2.326, LSL: 2.342, VY: 2.358 };   // faixas do feixe (bancada): quem se separa mais alto fica à esquerda
    const BR = { front: 2.334 + DX, te: 2.03 + DX, tz: 1.9 + DX };            // x (mundo) das derivações
    const RX = -4.897;                                                         // chapa de fundo da descida da calha (mundo)
    // ---- calha principal (fundo + paredes com vãos nas derivações) e descida até o quadro
    { const x0 = -4.9, x1 = 2.55 + DX, W = 0.2, cx = (x0 + x1) / 2, L = x1 - x0;
      root.add(at(mesh(new T.BoxGeometry(L, 0.006, W), galv), v3(cx, TY, -1.2)));
      const wall = (z, gaps) => { let a = x0; const g = gaps.slice().sort((p, q) => p[0] - q[0]); for (const [g0, g1] of [...g, [x1, x1]]) { if (g0 > a) root.add(at(mesh(new T.BoxGeometry(g0 - a, 0.06, 0.006), galv), v3((a + g0) / 2, TY + 0.03, z))); a = g1; } };
      wall(-1.3, [[BR.tz - 0.07, BR.tz + 0.07]]);
      wall(-1.1, [[BR.te - 0.07, BR.te + 0.07], [BR.front - 0.07, BR.front + 0.07]]);
      const H = TY - 2.1;                                     // descida: chapa de fundo + paredes laterais, apoiada no topo do quadro
      root.add(at(mesh(new T.BoxGeometry(0.006, H, W), galv), v3(RX, (TY + 2.1) / 2, -1.2)));
      for (const dz of [-0.1, 0.1]) root.add(at(mesh(new T.BoxGeometry(0.06, H, 0.006), galv), v3(RX + 0.03, (TY + 2.1) / 2, -1.2 + dz)));
      // placa de entrada de cabos no topo do quadro
      root.add(at(mesh(new T.BoxGeometry(0.1, 0.012, 0.26), mat(0x5E656D, 0.3, 0.5)), v3(RX + 0.05, 2.1, -1.2))); }
    const trayBr = (xw, zA, zB2, w) => {                      // derivação: começa no vão da parede da calha principal
      const L = Math.abs(zB2 - zA), cz = (zA + zB2) / 2;
      root.add(at(mesh(new T.BoxGeometry(w, 0.006, L), galv), v3(xw, TY, cz)));
      for (const dx of [-w / 2, w / 2]) { root.add(at(mesh(new T.BoxGeometry(0.006, 0.06, L), galv), v3(xw + dx, TY + 0.03, cz))); root.add(at(mesh(new T.CylinderGeometry(0.005, 0.005, 3.2 - TY, 8), rodM), v3(xw + dx, (3.2 + TY) / 2, zB2))); }
      root.add(at(mesh(new T.BoxGeometry(w + 0.02, 0.01, 0.024), rodM), v3(xw, TY - 0.008, zB2)));
    };
    trayBr(BR.front, -1.1, -0.44, 0.11);        // frente do tanque (boias, termostato, solenoide)
    trayBr(BR.te, -1.1, -0.9, 0.12);            // tampa (TE/TT)
    trayBr(BR.tz, -1.3, -1.5, 0.12);            // atrás do tanque (resistência)
    S.conduits = []; S.cab = {};
    const ZIN = { "VY-01": -1.262, "LSL-101": -1.246, "TSH-104": -1.23, "LSH-101": -1.214, "TZ-104": -1.28, "TE-104": -1.17, "BOMBA": -1.14, "LT-101": -1.2925 };   // faixas dentro da calha (sem cruzamentos)
    // glândulas no topo do quadro (um por cabo)
    for (const t in ZIN) root.add(at(mesh(new T.CylinderGeometry(0.0095, 0.0095, 0.022, 14), bush), v3(RX + 0.0165, 2.117, ZIN[t])));
    const v = (x, y, z) => v3(x, y, z);
    const XR = RX + 0.003 + CR - DX;                          // x (bancada) do cabo na descida
    // trechos reutilizáveis (coordenadas da bancada): sobe pela descida e dobra para dentro da calha; dobra no plano xz; desce
    const arc = (cx, cy, r, a0, a1, f, n = 4) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push(f(cx + r * Math.cos(a), cy + r * Math.sin(a))); } return o; };
    const riseTo = (zi) => [v(XR, 2.1, zi), v(XR, 2.3, zi), v(XR, TY - 0.38, zi), ...arc(XR + 0.11, YT - 0.11, 0.11, Math.PI, Math.PI / 2, (x, y) => v(x, y, zi))];   // sobe e entra deitado na calha
    const turnZ = (xl, zi, dir, rt = 0.1) => { const o = []; for (let i = 0; i <= 4; i++) { const f = (Math.PI / 2) * i / 4; o.push(v(xl - rt + rt * Math.sin(f), YT, zi + dir * (rt - rt * Math.cos(f)))); } return o; };           // curva em planta (+z ou -z)
    const dropAt = (x, zi, rd = 0.06) => [...arc(x - rd, YT - rd, rd, Math.PI / 2, 0, (xx, y) => v(xx, y, zi)), v(x, TY - 0.25, zi)];       // do trilho horizontal para baixo
    const tie = (g, p, dir, sx, sz) => {     // enforca-gato: fita elíptica fina + cabeça e rabicho (sx, sz = escalas locais)
      const o = new T.Group(); o.position.copy(p); o.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize()); g.add(o);
      const band = mesh(new T.CylinderGeometry(1, 1, 0.0035, 18, 1, true), tieMatD); band.scale.set(sx, 1, sz); o.add(band);
      o.add(at(mesh(new T.BoxGeometry(0.0065, 0.0045, 0.0045), tieM), v3(sx, 0, 0)));
      const tail = at(mesh(new T.BoxGeometry(0.011, 0.0009, 0.0022), tieM), v3(sx + 0.007, 0, 0.002)); tail.rotation.y = 0.5; o.add(tail);
    };
    const dispose = g => g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    const makeCable = (tag, ptsBench, o = {}) => {
      S.conduits = S.conduits.filter(c => { if (c.tag === tag) { root.remove(c.g); dispose(c.g); return false; } return true; });
      const pts = ptsBench.map(p => p.clone().add(v3(DX, 0, 0)));
      const curve = new T.CatmullRomCurve3(pts, false, "centripetal"), len = curve.getLength();
      const g = new T.Group(); root.add(g);
      g.add(mesh(new T.TubeGeometry(curve, Math.min(500, Math.max(60, Math.ceil(len / 0.025))), CR, 8, false), M.conduit));
      const e = pts[pts.length - 1], d = curve.getTangent(1).normalize();
      const u2 = new T.Group(); u2.position.copy(e); u2.quaternion.setFromUnitVectors(v3(0, 1, 0), d); g.add(u2);   // conexão rosqueada no prensa-cabo
      u2.add(at(mesh(new T.CylinderGeometry(0.0072, 0.0072, 0.02, 14), unid), v3(0, -0.01, 0)));
      u2.add(at(mesh(new T.CylinderGeometry(0.0088, 0.0088, 0.006, 6), unid), v3(0, -0.002, 0)));
      S.conduits.push({ tag, g, always: !!o.always });
      S.cab[tag] = { samples: curve.getSpacedPoints(Math.max(30, Math.ceil(len / 0.03))).map(p => ({ p })), lane: o.lane, yPeel: o.yPeel == null ? -1 : o.yPeel, zi: ZIN[tag] };
      return g;
    };
    // enforca-gatos só onde há 2 ou mais cabos juntos: na descida, na calha principal e no feixe do tanque; refeitos a cada peça instalada
    const BUNDLE = ["LSH-101", "TSH-104", "LSL-101", "VY-01", "LT-101"];
    const buildBundleTies = () => {
      if (S.bundleTies) { root.remove(S.bundleTies); dispose(S.bundleTies); S.conduits = S.conduits.filter(c => c.g !== S.bundleTies); }
      const g = new T.Group(); root.add(g); S.bundleTies = g; S.conduits.push({ tag: "__ties", g, always: true });
      const vis = Object.keys(ZIN).filter(t => S.cab[t] && (t === "TZ-104" || t === "BOMBA" || t === "LT-101" || S.installed[t])); if (vis.length < 2) return;
      const zs = vis.map(t => ZIN[t]), zlo = Math.min(...zs), zhi = Math.max(...zs), zc = (zlo + zhi) / 2, zw = (zhi - zlo) / 2 + CR + 0.0018;
      for (const y of [2.22, 2.4, 2.58]) tie(g, v(RX + 0.003 + CR, y, zc), v(0, 1, 0), CR + 0.0018, zw);                       // descida
      const xs = vis.map(t => (S.cab[t].lane != null ? S.cab[t].lane : 1.3) + DX);                                                     // fim da faixa comum na calha principal
      for (let x = -4.4; x < 1.2 + DX + 3.65 - 3.65; x += 0.55) { const run = vis.filter(t => (S.cab[t].lane != null ? S.cab[t].lane : (t === "BOMBA" ? 1.3 : t === "TE-104" ? 2.03 : 1.9)) + DX > x + 0.1); if (run.length < 2) continue; const zz = run.map(t => ZIN[t]), a = Math.min(...zz), b = Math.max(...zz); tie(g, v(x, YT, (a + b) / 2), v(1, 0, 0), CR + 0.0018, (b - a) / 2 + CR + 0.0018); }   // calha principal
      const act = BUNDLE.filter(t => S.cab[t] && (t === "LT-101" || S.installed[t])); if (act.length < 2) return;
      for (let yT = 2.5; yT > 0.85; yT -= 0.19) {                                                                                      // feixe vertical da frente
        const run = act.filter(t => S.cab[t].yPeel < yT - 0.06); if (run.length < 2) continue;
        const lanes = run.map(t => S.cab[t].lane), lo = Math.min(...lanes), hi = Math.max(...lanes);
        tie(g, v((lo + hi) / 2 + DX, yT, ZB), v(0, 1, 0), (hi - lo) / 2 + CR + 0.0018, CR + 0.0018);
      }
      g.updateMatrixWorld(true);
      const tItems = [], tMerged = [], tOrigs = [];
      g.traverse(c => { if (c.isMesh && c.geometry && c.geometry.attributes.normal) tItems.push({ c, tier: "B" }); });
      if (tItems.length > 2) {
        const invT = new T.Matrix4().copy(g.matrixWorld).invert();
        mergeMeshList(tItems, g, invT, "1", tMerged, tOrigs);
        for (const c of tOrigs) if (c.geometry) c.geometry.dispose();
      }
    };
    // ponta do cabo = prensa-cabo da peça (posição final, mesmo durante a animação de encaixe)
    const glandOf = (part, pick) => {
      const gl = []; part.traverse(o => { if (o.userData && o.userData.gland === true) gl.push(o); }); const go = pick ? pick(gl) : gl[0]; if (!go) return null;
      const keep = part.position.clone(); if (part.userData.anim) part.position.copy(part.userData.anim.to); part.updateWorldMatrix(true, true);
      const tip = root.worldToLocal(go.localToWorld(v3(0, 0.057, 0))), q = go.getWorldQuaternion(new T.Quaternion()), dir = v3(0, 1, 0).applyQuaternion(q).normalize();
      part.position.copy(keep); part.updateWorldMatrix(true, true);
      return { tip: tip.sub(v3(DX, 0, 0)), dir };
    };
    // frente do tanque: calha principal -> curva em planta para a derivação -> desce em feixe -> abre na altura da peça
    const front = (tag, lane, gl) => {
      const { tip, dir } = gl, down = dir.y < -0.5, yP = down ? tip.y - 0.13 : tip.y, mx = (lane + tip.x) / 2, sag = 0.012 + 0.03 * Math.abs(lane - tip.x), zi = ZIN[tag];
      const tray = [...riseTo(zi), v(lane - 0.6, YT, zi), ...turnZ(lane, zi, +1), v(lane, YT, ZB - 0.14)];
      // curva em perfil (z,y): do trilho horizontal (+z) para descer em ZB
      const bend = []; for (let i = 0; i <= 4; i++) { const a = (Math.PI / 2) * i / 4; bend.push(v(lane, YT - 0.1 + 0.1 * Math.cos(a), ZB - 0.1 + 0.1 * Math.sin(a))); }
      const top = [...tray, ...bend, v(lane, TY - 0.45, ZB), v(lane, yP + 0.34, ZB), v(lane, yP + 0.14, ZB), v(lane - 0.03, yP + 0.03, ZB), v(mx, yP - sag, ZB)];
      const end = down
        ? [v(tip.x + 0.05, yP - 0.004, ZB), v(tip.x + 0.006, yP, ZB - 0.03), v(tip.x, yP + 0.006, tip.z + 0.02), v(tip.x, tip.y - 0.05, tip.z), tip]
        : [v(tip.x + 0.06, yP - 0.004, ZB), v(tip.x + 0.014, yP, ZB - 0.012), v(tip.x, yP, tip.z + 0.045), tip];
      makeCable(tag, [...top, ...end], { lane, yPeel: yP });
    };
    S.rebuildCables = (tag) => {
      const part = S.parts[tag];
      if ((tag === "LSH-101" || tag === "LSL-101" || tag === "TSH-104") && part) { const gl = glandOf(part); if (gl) front(tag, tag === "LSH-101" ? XL.LSH : tag === "LSL-101" ? XL.LSL : XL.TSH, gl); buildBundleTies(); }
      else if ((tag === "TE-104" || tag === "TT-104") && S.parts["TE-104"]) {
        const gl = S.parts["TT-104"] ? glandOf(S.parts["TT-104"]) : glandOf(S.parts["TE-104"]); if (!gl) return;
        const { tip } = gl, x0 = 2.03, z0 = tip.z, zi = ZIN["TE-104"];
        makeCable("TE-104", [...riseTo(zi), v(x0 - 0.6, YT, zi), ...turnZ(x0, zi, +1, 0.05), v(x0, YT, z0 - 0.07), ...dropAtZ(x0, z0), v(x0, tip.y + 0.5, z0), v(x0, tip.y + 0.17, z0), v(x0 - 0.02, tip.y + 0.04, z0), v(x0 - 0.06, tip.y - 0.008, z0), v((x0 + tip.x) / 2, tip.y - 0.012, z0), v(tip.x + 0.05, tip.y - 0.003, z0), tip], { lane: undefined });
        buildBundleTies();
      } else if (tag === "VY-01") buildBundleTies();
    };
    // desce em perfil (z,y) a partir do trilho horizontal que segue em +z
    function dropAtZ(x, zEnd) { const o = []; for (let i = 0; i <= 4; i++) { const a = (Math.PI / 2) * i / 4; o.push(v(x, YT - 0.06 + 0.06 * Math.cos(a), zEnd - 0.06 + 0.06 * Math.sin(a))); } return o; }
    // cabos fixos: resistência TZ-104 (por trás do tanque), motor da bomba e solenoide VY-01
    const tzE = v3(1.9, 0.675, -1.355);
    { const zi = ZIN["TZ-104"], xd = 1.9;       // curva em planta para -z, depois desce pela derivação de trás
      const tt = []; for (let i = 0; i <= 4; i++) { const f = (Math.PI / 2) * i / 4; tt.push(v(xd - 0.07 + 0.07 * Math.sin(f), YT, zi - (0.07 - 0.07 * Math.cos(f)))); }
      const dz = []; for (let i = 0; i <= 4; i++) { const a = (Math.PI / 2) * i / 4; dz.push(v(xd, YT - 0.06 + 0.06 * Math.cos(a), -1.39 - 0.06 * Math.sin(a))); }
      makeCable("TZ-104", [...riseTo(zi), v(xd - 0.6, YT, zi), ...tt, v(xd, YT, -1.37), ...dz, v(xd, TY - 0.25, -1.45), v(xd, 1.6, -1.45), v(xd, 0.9, -1.45), v(xd, 0.66, -1.44), v(xd, 0.545, -1.41), v(xd, 0.56, -1.375), tzE], { always: true }); }
    { const zi = ZIN["BOMBA"], xd = 1.3;        // sai da calha principal para baixo (trajeto clássico até a caixa do motor)
      makeCable("BOMBA", [...riseTo(zi), v(xd - 0.6, YT, zi), ...dropAt(xd, zi), v(1.3, 2.4, -1.16), v(1.28, 1.8, -1.3), v(1.3, 0.6, -1.3), v(1.14, 0.55, -1.2), v(1.12, 0.52, -0.9), v(1.12, 0.19, -0.845), v(1.18, 0.19, -0.845)], { always: true }); }
    { const zi = ZIN["VY-01"], lane = XL.VY;
      const bend = []; for (let i = 0; i <= 4; i++) { const a = (Math.PI / 2) * i / 4; bend.push(v(lane, YT - 0.1 + 0.1 * Math.cos(a), ZB - 0.1 + 0.1 * Math.sin(a))); }
      makeCable("VY-01", [...riseTo(zi), v(lane - 0.6, YT, zi), ...turnZ(lane, zi, +1), v(lane, YT, ZB - 0.14), ...bend, v(lane, TY - 0.45, ZB), v(lane, 1.2, ZB), v(lane, 0.96, ZB), v(lane + 0.002, 0.86, ZB + 0.05), v(2.34, 0.72, -0.36), v(2.305, 0.6, -0.29), v(2.285, 0.515, -0.28), v(2.281, 0.482, -0.31), v(2.281, 0.484, -0.345), v(2.281, 0.506, -0.35)], { lane, yPeel: 0.9 }); }
    // transmissor LT-101: desce no mesmo feixe dos instrumentos da frente, separa-se na altura dele e entra de lado no prensa-cabo
    { const zi = ZIN["LT-101"], lane = 2.374;
      const bend = []; for (let i = 0; i <= 4; i++) { const a = (Math.PI / 2) * i / 4; bend.push(v(lane, YT - 0.1 + 0.1 * Math.cos(a), ZB - 0.1 + 0.1 * Math.sin(a))); }
      makeCable("LT-101", [...riseTo(zi), v(lane - 0.6, YT, zi), ...turnZ(lane, zi, +1), v(lane, YT, ZB - 0.14), ...bend, v(lane, TY - 0.45, ZB), v(lane, 1.3, ZB), v(lane + 0.005, 1.1, ZB), v(2.42, 0.97, -0.62), v(2.45, 0.925, -0.8), v(2.44, 0.907, -0.95), v(2.41, 0.907, -0.98), v(2.384, 0.907, -0.98)], { lane, yPeel: 1.05, always: true }); }
    buildBundleTies();
  }
  // mostra no quadro o CLP escolhido na aba CLP (Delta DVP20SX2 ou Siemens S7-1200)
  function syncClp() {
    if (!S.plcModel || !S.s7G) return;
    const sie = endClp().sie;
    S.plcModel.objeto.visible = !sie; S.s7G.visible = sie; S.plcKey = null;
    const txt = sie ? "<b>CLP S7-1200</b>" : "<b>CLP DVP-SX2</b>";
    document.querySelectorAll(".l3layer b").forEach(b => { if (/^CLP (DVP-SX2|S7-1200)$/.test(b.textContent)) b.outerHTML = txt; });
    drawPlc();
  }
  function drawPlc() {
    if (!S.plcModel) return;
    if (S.panelInterior && S.panelIntVis === false) { S.plcDirty = true; return; }
    if (S.s7G && S.s7G.visible) { S.plcDirty = false; drawS7(); return; }
    const PL = window.PLC, X = [], Y = [], run = !!(PL && PL.run);
    for (let i = 0; i < 8; i++) X.push(!!(PL && PL.io.X[i]));
    for (let i = 0; i < 6; i++) Y.push(!!(PL && PL.io.Y[i]));
    const key = [run, ...X, ...Y].map(Number).join("");
    S.plcDirty = false;
    if (S.plcKey === key) return;
    S.plcKey = key; S.plcModel.mostrar(run, X, Y);
  }
  function drawS7() {
    const PL = window.PLC, I = window.ISP, on = !!(I && I.active), X = [], Y = [], run = !!(PL && PL.run);
    for (let i = 0; i < 14; i++) X.push(on && !!(I.sentX || {})[i]);
    for (let i = 0; i < 10; i++) Y.push(on && !!(I.lastY || [])[i]);
    const key = "s7" + [run, ...X, ...Y].map(Number).join("");
    if (S.plcKey === key) return;
    S.plcKey = key; S.s7Model.mostrar(run, X, Y);
  }

  /* ---------- modelos das peças ---------- */
  function partModel(tag) {
    const g = new T.Group();
    const add = (geo, m, p) => { const o = at(mesh(geo, m), p); g.add(o); return o; };
    if (tag === "TE-104") {
      add(new T.CylinderGeometry(0.009, 0.007, 0.9, 12), M.steel, v3(0, -0.45, 0));
      add(new T.CylinderGeometry(0.024, 0.024, 0.03, 6), M.steel, v3(0, 0.015, 0));
      add(new T.CylinderGeometry(0.011, 0.011, 0.11, 12), M.steel, v3(0, 0.085, 0));
      add(new T.CylinderGeometry(0.02, 0.02, 0.02, 6), M.steel, v3(0, 0.145, 0));
      const head = mat(0x4A4F57, 0.45, 0.45);
      add(new T.CylinderGeometry(0.046, 0.04, 0.06, 32), head, v3(0, 0.185, 0));
      add(new T.CylinderGeometry(0.038, 0.038, 0.004, 32), mat(0x15191E, 0.2, 0.8), v3(0, 0.214, 0));
      add(cylX(0.016, 0.03, 16), head, v3(0.055, 0.185, 0));
      gland(g, v3(0.07, 0.185, 0), v3(1, 0, 0), 0.009);
    } else if (tag === "TT-104") {
      // transmissor de temperatura Smar TT301: módulo de ligação dentro do cabeçote, adaptador sextavado, pescoço e carcaça com display
      add(new T.CylinderGeometry(0.03, 0.03, 0.012, 32), mat(0xF4F6F8, 0.05, 0.5), v3(0, -0.004, 0));
      const ss = mat(0xC4C9CE, 0.85, 0.25);
      add(new T.CylinderGeometry(0.047, 0.047, 0.012, 32), mat(0x4A4F57, 0.45, 0.45), v3(0, 0.006, 0));
      add(new T.CylinderGeometry(0.02, 0.02, 0.016, 6), ss, v3(0, 0.02, 0));
      add(new T.CylinderGeometry(0.013, 0.015, 0.03, 20), ss, v3(0, 0.04, 0));
      S.ttScreen = smarScreen("TT-104", 200); S.ttScreen.draw(["----", "°C"]);
      smarHousing(g, v3(0, 0.094, 0), 0.044, 0.078, S.ttScreen);
      gland(g, v3(0.058, 0.094, -0.0234), v3(1, 0, 0), 0.0075);                       // entrada elétrica lateral do transmissor
    } else if (tag === "TSH-104") {
      add(cylZ(0.009, 0.35, 12), M.steel, v3(0, 0, -0.17));
      add(cylZ(0.022, 0.026, 6), M.steel, v3(0, 0, 0.013));
      add(cylZ(0.05, 0.06, 32), M.paint, v3(0, 0, 0.056));
      add(cylZ(0.052, 0.012, 32), M.dark, v3(0, 0, 0.09));
      add(cylZ(0.02, 0.016, 20), mat(0xB83A2E, 0.2, 0.4), v3(0, 0, 0.102));
      add(new T.BoxGeometry(0.004, 0.03, 0.004), mat(0xffffff, 0, 0.5), v3(0, 0.008, 0.111));
      gland(g, v3(0, -0.05, 0.056), v3(0, -1, 0), 0.008);
      S.tshLamp = new T.MeshStandardMaterial({ color: 0x225533, emissive: 0x1a6b3a, emissiveIntensity: 0.6 });
      add(new T.SphereGeometry(0.008, 12, 8), S.tshLamp, v3(0.034, 0.025, 0.097));
    } else if (tag === "PG") {
      add(cylZ(0.011, 0.05, 12), M.steel, v3(0, 0, 0.025));
      add(cylZ(0.016, 0.014, 6), M.steel, v3(0, 0, 0.012));
      add(cylZ(0.072, 0.035, 48), M.steel, v3(0, 0, 0.075));
      const bez = mesh(new T.TorusGeometry(0.07, 0.006, 10, 48), M.chrome); bez.position.set(0, 0, 0.094); g.add(bez);
      const face = canvasTex(256, 256, (c) => {
        c.fillStyle = "#fff"; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill();
        c.strokeStyle = "#1F2A37"; c.fillStyle = "#1F2A37"; c.textAlign = "center"; c.font = "bold 26px Arial";
        for (let i = 0; i <= 30; i++) { const an = (-225 + i * 9) * Math.PI / 180, big = i % 5 === 0; c.lineWidth = big ? 5 : 2; c.beginPath(); c.moveTo(128 + Math.cos(an) * (big ? 98 : 108), 128 + Math.sin(an) * (big ? 98 : 108)); c.lineTo(128 + Math.cos(an) * 118, 128 + Math.sin(an) * 118); c.stroke(); if (big) c.fillText(i / 5, 128 + Math.cos(an) * 76, 137 + Math.sin(an) * 76); }
        c.fillStyle = "#5B6B80"; c.font = "20px Arial"; c.fillText("bar", 128, 196); c.font = "14px Arial"; c.fillText("cl. 1,6", 128, 216);
      });
      add(new T.CircleGeometry(0.066, 48), new T.MeshStandardMaterial({ map: face, roughness: 0.3 }), v3(0, 0, 0.0935));
      const nd = new T.Group(); nd.position.set(0, 0, 0.096); g.add(nd);
      nd.add(at(mesh(new T.BoxGeometry(0.003, 0.058, 0.002), mat(0x1F2A37, 0.1, 0.5)), v3(0, 0.024, 0)));
      nd.add(mesh(new T.CylinderGeometry(0.005, 0.005, 0.004, 12).rotateX(Math.PI / 2), mat(0x1F2A37)));
      add(new T.CircleGeometry(0.068, 36), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, roughness: 0.05, depthWrite: false }), v3(0, 0, 0.1));
      S.pgNeedle = nd; setNeedle(0);
    } else if (tag === "LSH-101" || tag === "LSL-101") {
      // chave boia horizontal de polipropileno preto: cabeça sextavada + arruela cinza (fixação na parede), rosca com anéis de vedação, rabicho e boia articulada
      const blk = mat(0x1B1D20, 0.1, 0.55), grey = mat(0xBBC0C6, 0.05, 0.5);
      add(new T.CylinderGeometry(0.021, 0.021, 0.014, 6).rotateX(Math.PI / 2), blk, v3(0, 0, -0.007));
      add(cylZ(0.024, 0.005, 28), grey, v3(0, 0, 0.003));
      add(cylZ(0.0125, 0.024, 20), blk, v3(0, 0, 0.017));
      for (const z of [0.012, 0.02]) add(cylZ(0.0138, 0.002, 20), blk, v3(0, 0, z));
      add(new T.BoxGeometry(0.026, 0.026, 0.046), blk, v3(0, 0, 0.052));
      add(new T.BoxGeometry(0.004, 0.012, 0.006), grey, v3(0, 0.0132, 0.052));
      for (const sx of [-1, 1]) add(new T.BoxGeometry(0.003, 0.018, 0.03), blk, v3(sx * 0.0095, 0, -0.03));   // garfo da articulação
      const pv = new T.Group(); pv.position.set(0, 0, -0.03); g.add(pv); S[tag === "LSH-101" ? "lshPivot" : "lslPivot"] = pv;
      pv.add(mesh(cylX(0.0035, 0.026, 10), blk));                                                     // pino
      pv.add(at(mesh(new T.BoxGeometry(0.011, 0.008, 0.07), blk), v3(0, 0, -0.035)));               // haste
      pv.add(at(mesh(new T.BoxGeometry(0.011, 0.016, 0.014), blk), v3(0, 0.004, -0.012)));           // ressalto da articulação
      pv.add(at(mesh(cylZ(0.019, 0.09, 24), blk), v3(0, -0.012, -0.095)));                           // boia cilíndrica
      pv.add(at(mesh(cylZ(0.013, 0.004, 20), mat(0x0B0C0E, 0.1, 0.7)), v3(0, -0.012, -0.141)));      // boca da boia
      gland(g, v3(0, 0, 0.074), v3(0, 0, 1), 0.007);
      g.scale.setScalar(0.7);                                                                           // chave boia 30% menor
      const lamp = new T.MeshStandardMaterial({ color: 0x225533, emissive: 0x1a6b3a, emissiveIntensity: 0.6 });
      add(new T.SphereGeometry(0.005, 12, 8), lamp, v3(0, 0.0145, 0.036));
      S[tag === "LSH-101" ? "lshLamp" : "lslLamp"] = lamp;
    } else if (tag === "VY-01") {
      // modelo 3D de valvula-solenoide.js, com o eixo do corpo no eixo do tubo (entrada à esquerda)
      const vs = window.VY3D.criar({ T, v3, at, canvasTex, mat, mesh, cylX });
      vs.controles[0].aplicar(0);   // sem as gotas ilustrativas: a bancada já tem as setas de fluxo
      vs.objeto.scale.setScalar(1.9); vs.objeto.position.set(0, -0.0264, 0); g.add(vs.objeto);
      for (const s of [-1, 1]) {      // niple e porca de união até a ponta de cada tubo
        add(cylX(0.024, 0.036, 20), M.brass, v3(s * 0.083, 0, 0));
        add(cylX(0.031, 0.016, 6), M.brass, v3(s * 0.098, 0, 0));
      }
      S.vyLamp = new T.MeshStandardMaterial({ color: 0x333333, emissive: 0x000000 });
      add(new T.SphereGeometry(0.007, 12, 8), S.vyLamp, v3(-0.081, 0.148, 0));
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.tag = tag; } });
    return g;
  }
  function setNeedle(bar) { if (S.pgNeedle) S.pgNeedle.rotation.z = -((-225 + clamp(bar, 0, 6) / 6 * 270) + 90) * Math.PI / 180; }

  /* ---------- áreas de encaixe ---------- */
  function makeGhost(id, s) {
    let geo, off;
    if (s.kind === "inline") { geo = new T.BoxGeometry(0.24, 0.2, 0.15); off = v3(0, 0.03, 0); }
    else if (s.kind === "top") { const hgt = id === "te" ? 0.26 : id === "lit" ? 0.15 : s.small ? 0.07 : 0.2; geo = new T.BoxGeometry(s.small ? 0.11 : 0.14, hgt, s.small ? 0.11 : 0.14); off = v3(0, hgt / 2, 0); }
    else { const sm = s.small || id === "lsh" || id === "lsl"; geo = sm ? new T.BoxGeometry(0.12, 0.11, 0.1) : new T.BoxGeometry(0.16, 0.15, 0.16); off = v3(0, 0, sm ? 0.05 : 0.08); }
    const m = mesh(geo, new T.MeshBasicMaterial({ color: 0x48D1FF, transparent: true, opacity: 0.28, depthWrite: false }), false, false);
    m.position.copy(s.mount).add(off);
    m.add(new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: 0x9BEBFF, transparent: true, opacity: 0.9 })));
    m.userData.slot = id; m.renderOrder = 2;
    s.holder.add(m); s.ghost = m;
    m.visible = !SLOTDEF[id].req;
  }

  /* ---------- rótulos ---------- */
  function addLabel(key, parent, pos, html, cls = "") {
    const d = document.createElement("div"); d.className = "l3 " + cls; d.innerHTML = html;
    const o = new T.CSS2DObject(d); o.position.copy(pos); parent.add(o);
    S.labels[key] = { el: d, obj: o };
    syncLabelVis();
    return d;
  }
  const LPOS = { "TE-104": v3(-0.15, 0.12, 0), "TT-104": v3(0, 0.17, 0), "TSH-104": v3(0, 0.12, 0.08), "PG": v3(0, 0.11, 0.08),
    "LSH-101": v3(0.1, 0.05, 0.06), "LSL-101": v3(0.1, 0.05, 0.06), "VY-01": v3(0, 0.22, 0) };

  /* ---------- UI ---------- */
  function tip(html, kind = "") { const t = $("#tip3d"); t.className = "tip3d " + kind; t.innerHTML = `<span class="dica">${kind === "bad" ? "ATENÇÃO" : kind === "ok" ? "CERTO" : "DICA"}</span>${html}`; }
  function renderTray() {
    const tr = $("#tray3d");
    const cards = PARTS.filter(p => !S.installed[p.tag]).map(p => `<button class="pc ${S.sel === p.tag ? "sel" : ""}" data-t="${p.tag}" title="${p.name}"><svg viewBox="0 0 64 64">${ICONS[p.icon]}</svg><span>${p.name}</span><em>${p.label || p.tag}</em></button>`);
    if (!cards.length) cards.push('<div class="small" style="color:var(--muted);padding:6px 2px">Todas as peças foram usadas.</div>');
    const collapsed = $("#box3d").classList.contains("tray-collapsed");
    tr.innerHTML = `<div class="trh"><span>Bancada de Peças</span><button class="tray-toggle" id="trayToggle" aria-expanded="${!collapsed}">${collapsed ? "＋ Expandir" : "− Recolher"}</button></div><div class="trs">${cards.join("")}</div>`;
    $("#trayToggle").onclick = () => {
      const on = $("#box3d").classList.toggle("tray-collapsed");
      $("#trayToggle").textContent = on ? "＋ Expandir" : "− Recolher";
      $("#trayToggle").setAttribute("aria-expanded", String(!on));
      try { localStorage.setItem("nivel-tray3d-collapsed", on ? "1" : "0"); } catch (e) { }
      window.dispatchEvent(new Event("resize"));
    };
    tr.querySelectorAll(".pc[data-t]").forEach(b => b.onclick = () => selectPart(b.dataset.t));
    renderHud(); renderClp();
  }
  function selectPart(tag) {
    S.sel = S.sel === tag ? null : tag;
    const p = PARTS.find(x => x.tag === tag);
    const need = p.slot && SLOTDEF[p.slot].req;
    if (!S.sel) tip("Escolha uma peça na Bancada de Peças e toque na área azul onde ela deve ser instalada.");
    else if (need && !S.installed[PARTS.find(x => x.slot === need).tag]) tip(`<b>${p.name} ${p.tag}</b>: instale primeiro o sensor PT100 para encaixar o transmissor de cabeçote.`);
    else tip(`<b>${p.name}${p.label ? "" : " " + p.tag}</b> selecionado. As áreas azuis piscando marcam os pontos de instalação. Leia a tag e toque no ponto certo.`);
    renderTray();
  }
  const count = grp => PARTS.filter(p => p.grp === grp && S.installed[p.tag]).length;
  const total = grp => PARTS.filter(p => p.grp === grp).length;
  const ready = grp => count(grp) === total(grp);

  function tryInstall(slotId) {
    const p = PARTS.find(x => x.tag === S.sel);
    const sd = SLOTDEF[slotId];
    if (!p) { tip(`Ponto de instalação: <b>${sd.hint}</b>. Escolha uma peça na Bancada de Peças.`); return; }
    if (p.slot === slotId) { install(p, slotId); return; }
    S.errors++; flash(slotId);
    const hint = sd.hint.charAt(0).toLowerCase() + sd.hint.slice(1);
    if (!p.slot) tip(p.other, "bad");
    else if ((p.slot === "lsh" && slotId === "lsl") || (p.slot === "lsl" && slotId === "lsh")) tip(`<b>${p.tag}</b>: a última letra diz o limite, <b>${p.tag[2] === "H" ? "H = alto (high)" : "L = baixo (low)"}</b>. Este ponto fica ${slotId === "lsh" ? "perto do topo: é o lugar da chave de nível alto" : "perto do fundo: é o lugar da chave de nível baixo"}.`, "bad");
    else if (p.slot === "tt") tip("O transmissor de cabeçote vai <b>dentro do cabeçote do sensor PT100</b>, não aqui.", "bad");
    else tip(`<b>${p.name} ${p.tag}</b> não vai aqui. Este ponto é: ${hint}.`, "bad");
  }
  function flash(id) { const g = S.slots[id].ghost; g.material.color.set(0xE0503C); g.userData.flash = 0.6; }
  function install(p, slotId) {
    const s = S.slots[slotId];
    const g = partModel(p.tag);
    const off = s.kind === "side" ? v3(0, 0, 0.35) : v3(0, 0.35, 0);
    g.userData.anim = { from: s.mount.clone().add(off), to: s.mount.clone(), t: 0 };
    g.position.copy(g.userData.anim.from);
    s.holder.add(g); S.parts[p.tag] = g;
    s.ghost.visible = false;
    S.installed[p.tag] = true; S.sel = null;
    if (S.rebuildCables) S.rebuildCables(p.tag);
    for (const k in SLOTDEF) if (SLOTDEF[k].req === slotId && S.slots[k].ghost) S.slots[k].ghost.visible = true;
    addLabel(p.tag, s.holder, s.mount.clone().add(LPOS[p.tag]), `<b>${p.tag}</b><i></i>`);
    const r = window.readTag ? window.readTag(p.tag).text : "";
    tip(`<b>${p.tag}</b> instalado: ${r}.${p.tag === "TE-104" ? " O cabeçote ficou aberto: agora instale o transmissor de cabeçote." : p.tag === "TT-104" ? " Cabeçote fechado." : ""}`, "ok");
    renderTray();
    for (const grp of ["tq", "ln"]) if (ready(grp) && !S.done[grp]) {
      S.done[grp] = true;
      const all = ready("tq") && ready("ln");
      setTimeout(() => tip(all ? `<b>Bancada completa!</b> ${S.errors === 0 ? "Sem nenhum erro." : `Com ${S.errors} tentativa(s) errada(s).`} Opere as malhas no painel ao lado ou programe o CLP no <b>software do CLP</b> (aba <b>CLP</b>). Clique nas boias e no termostato para forçar os contatos.`
        : grp === "tq" ? "<b>Sensores de temperatura montados!</b> Faça a ligação do TT-104 e inicie o aquecimento no painel ao lado."
          : "<b>Tanque e tubulação montados!</b> Agora use o comando direto ou programe o controle de nível no <b>software do CLP</b>.", "ok"), 900);
    }
  }

  /* ---------- ícones de traço (mesmo estilo do botão Eletrodutos) ---------- */
  const ICP = {
    imagem: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4.5v15l12-7.5z"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    max: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    rows: '<rect x="4" y="3.5" width="16" height="4.5" rx="1"/><rect x="4" y="9.75" width="16" height="4.5" rx="1"/><rect x="4" y="16" width="16" height="4.5" rx="1"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
    power: '<path d="M12 3v8"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>',
    flame: '<path d="M12 3c.8 3.6 5 5.2 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.6 2.4-5 .4 1.4 1.3 2.2 2.4 2.2 0-2.6-.9-4.6.2-7.2z"/>',
    drop: '<path d="M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z"/>',
    level: '<path d="M4 4v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4"/><path d="M4 12c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5"/>',
    thermo: '<path d="M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z"/><path d="M12 9v7.5"/>',
    pump: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C11.6 7 13.4 5 16 4.8M13.4 12.8c3.1 1.4 3.8 4 2.9 6.2M10.6 12.8c-2.8 2-5.4 1.2-6.9-.6"/>',
    sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    flow: '<path d="M3 8h13l-3-3M21 16H8l3 3"/>'
  };
  // sala de aula, modo teste: o professor está testando o programa deste grupo na bancada do telão; aqui a bancada só mostra
  function travado() { return !!(window.SALA && SALA.modoTeste && SALA.modoTeste()); }
  const icon = (n, cls) => `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICP[n]}</svg>`;
  window.NivelIcon = icon;

  /* ---------- tendências do supervisório: um gráfico por grandeza (setpoint × valor atual) ----------
     Cada grandeza do painel abre (clique) e mostra o seu gráfico logo abaixo; "Ampliar" abre o mesmo gráfico grande. */
  const TR = { acc: 0, max: 1800, win: 300, t: [], s: {}, big: null, hx: null, drawAcc: 0, pausado: false, fim: 0, real: 0, i1: 0, drag: null };   // amostra a cada 0,5 s · guarda 15 min
  const TRC = { sp: "#9FB3C8", pv: "#F59A3C" };   // setpoint (tracejado) · valor atual (contínuo)
  const TRG = {
    N: { ic: "level", tit: "Nível", un: "%", y: [0, 100], sp: "spN", pv: "pvN", need: "ln", d: 0 },
    T: { ic: "thermo", tit: "Temperatura", un: "°C", y: [0, 120], sp: "spT", pv: "pvT", need: "tq", d: 1, band: "heat", bandTxt: "resistência ligada" },
    B: { ic: "pump", tit: "Bomba (rotação)", un: "%", y: [0, 100], pv: "rot", need: "ln", d: 0 }
  };
  // grandezas que podem ser cruzadas: cor fixa (a mesma em todos os gráficos) e faixa do instrumento (para a escala comum)
  const TRQ = {
    N: { nome: "Nível", col: "#4FA8E8", r: [0, 100], un: "%", pv: "pvN", need: "ln", d: 0 },
    T: { nome: "Temperatura", col: "#F59A3C", r: [0, 200], un: "°C", pv: "pvT", need: "tq", d: 1 },
    B: { nome: "Bomba", col: "#5FD08A", r: [0, 100], un: "%", pv: "rot", need: "ln", d: 0 },
    Q: { nome: "Vazão", col: "#C39BF2", r: [0, 30], un: "L/min", pv: "q", need: "ln", d: 1 }
  };
  const SPCOL = "#F2F5F8";   // setpoint: tracejado claro em todos os gráficos (antes tinha a mesma cor da grandeza e se confundia com o valor atual)
  TR.sel = {};
  S.kvOpen = S.kvOpen || {};   // grandezas abertas no painel
  // valores do processo agora (o que o gráfico registra)
  function trendVals() {
    const L = S.lvl, P = S.proc, ln = ready("ln"), tq = ready("tq") && !!window.__ttWired;
    return {
      spN: ln ? L.spN : null, pvN: ln ? L.L : null,
      spT: tq ? P.sp : null, pvT: tq ? P.T : null, heat: tq ? (P.heat ? 1 : 0) : null,
      rot: ln ? pumpPct() : null, q: ln ? (L.Q || 0) : null
    };
  }
  // F5 não perde o trabalho: a bancada, o gráfico e a conexão com o CLP ficam guardados na sessão da aba. "Reiniciar bancada" apaga e carrega limpa.
  const KEST = "nivel-estado";
  let estadoPronto = false;   // só grava depois de ter lido o estado anterior (senão o carregamento sobrescreveria com a bancada vazia)
  function salvarEstado() {
    if (!estadoPronto || window.__semSalvar || !S.lvl || !S.proc) return;
    const L = S.lvl, P = S.proc, I = window.ISP;
    try {
      sessionStorage.setItem(KEST, JSON.stringify({
        em: Date.now(), agora: performance.now() / 1000,
        lvl: { L: L.L, drain: L.drain, drainPct: L.drainPct, spN: L.spN, av: L.av }, proc: { T: P.T, Th: P.Th, sp: P.sp },
        ui: { emerg: !!S.ui.emerg, selRes: !!S.ui.selRes }, valvulas: (S.valves || []).map(v => !!v.open),
        clp: !!(I && I.active), ganhos: (I && I.ganhos) || null,
        t: TR.t, s: TR.s
      }));
    } catch (e) { }
  }
  function restaurarEstado() {
    let j = null; try { j = JSON.parse(sessionStorage.getItem(KEST) || "null"); } catch (e) { }
    estadoPronto = true;
    if (!j) return;
    try {
      const fora = (Date.now() - j.em) / 1000;
      Object.assign(S.lvl, j.lvl); Object.assign(S.proc, j.proc); Object.assign(S.ui, j.ui);
      if (window.PLC && PLC.io && PLC.io.btn) PLC.io.btn.X6 = !!j.ui.selRes;
      (j.valvulas || []).forEach((o, i) => { if (S.valves && S.valves[i]) S.valves[i].open = o; });
      if (j.t && j.t.length && fora < 900) {
        TR.t = j.t.map(v => v - j.agora - fora + performance.now() / 1000); TR.s = j.s;
        if (fora > 3) { TR.t.push(performance.now() / 1000); for (const k in TR.s) TR.s[k].push(null); }   // muito tempo fora: falha na linha
      }
      renderHud();
      if (window.ISP) { if (j.ganhos) ISP.ganhos = j.ganhos; if (j.clp && !ISP.active) ISP.connect(); }
    } catch (e) { }
  }
  window.addEventListener("pagehide", salvarEstado);
  setInterval(salvarEstado, 2000);
  function trendSample(dt) {
    // desenho ~20 quadros/s só enquanto algum gráfico está aberto: o eixo do tempo anda suave (antes redesenhava 1 vez/s e só ficava fluido com o mouse em cima)
    TR.drawAcc += dt; if (TR.drawAcc >= 0.05) { TR.drawAcc = 0; if (document.querySelector("canvas.trcv")) drawTrends(); }
    // registro: uma amostra a cada 0,5 s (15 min guardados)
    TR.acc += dt; if (TR.acc < 0.5) return; TR.acc = 0;
    const v = trendVals();
    TR.t.push(performance.now() / 1000);
    for (const k in v) (TR.s[k] || (TR.s[k] = [])).push(v[k]);
    while (!TR.pausado && TR.t.length > TR.max) { TR.t.shift(); for (const k in TR.s) TR.s[k].shift(); }   // pausado: guarda tudo para navegar
  }
  // pausar e navegar na linha do tempo (as amostras continuam sendo gravadas; só a janela do gráfico para)
  const trLo = () => TR.t.length ? Math.min(TR.t[0] + TR.win * 0.25, TR.real) : TR.real;
  function trIr(fim) { TR.real = performance.now() / 1000; if (!TR.pausado) { TR.pausado = true; TR.fim = TR.real; } TR.fim = Math.max(trLo(), Math.min(TR.real, fim)); trNavUpd(); drawTrends(); }
  function trPausar(p) { TR.real = performance.now() / 1000; TR.pausado = p; if (p) TR.fim = TR.real; trNavUpd(); drawTrends(); }
  function trNavUpd() {
    const b = document.getElementById("trPause"); if (b) { b.innerHTML = icon(TR.pausado ? "play" : "pause") + (TR.pausado ? "Continuar" : "Pausar"); b.classList.toggle("on", TR.pausado); }
    const l = document.getElementById("trLive"); if (l) l.disabled = !TR.pausado;
    const sl = document.getElementById("trSl"); if (sl && !TR.drag) { const lo = trLo(), sp = TR.real - lo; sl.value = TR.pausado && sp > 0 ? Math.round((TR.fim - lo) / sp * 1000) : 1000; }
    document.querySelectorAll("#trend3d [data-nav]").forEach(x => { x.disabled = false; });
  }
  const navBar = () => `<span class="trnav"><button class="b3" id="trPause" title="Pausar os gráficos para analisar (a gravação continua)">${icon("pause")}Pausar</button><button class="b3 ico" data-nav="-1" title="Voltar no tempo (meia janela)" aria-label="Voltar no tempo">${icon("left")}</button><input type="range" id="trSl" min="0" max="1000" value="1000" title="Linha do tempo: arraste para navegar"><button class="b3 ico" data-nav="1" title="Avançar no tempo (meia janela)" aria-label="Avançar no tempo">${icon("right")}</button><button class="b3" id="trLive" disabled title="Voltar ao tempo real">Ao vivo</button></span>`;
  function wireNav(root) {
    const g = id => root.querySelector(id);
    g("#trPause").onclick = () => trPausar(!TR.pausado);
    g("#trLive").onclick = () => trPausar(false);
    g("#trPng").onclick = trExportar;
    root.querySelectorAll("[data-nav]").forEach(b => b.onclick = () => { TR.real = performance.now() / 1000; trIr((TR.pausado ? TR.fim : TR.real) + (+b.dataset.nav) * TR.win / 2); });
    const sl = g("#trSl"); sl.oninput = () => { TR.drag = "sl"; TR.real = performance.now() / 1000; const lo = trLo(); trIr(lo + (+sl.value) / 1000 * (TR.real - lo)); };
    sl.onchange = () => { TR.drag = null; trNavUpd(); };
    trNavUpd();
  }
  // relatório do estado atual dos gráficos (para analisar o PID depois): imagem PNG ou PDF de uma página com o que está na tela
  const trHora = ms => new Date(ms).toLocaleTimeString("pt-BR");
  function trRelatorio() {
    const box = $("#trend3d"), cs = box ? [...box.querySelectorAll("canvas.trcv")] : []; if (!cs.length) return null;
    drawTrends();
    const W = 1400, M = 30, IW = W - 2 * M, F = "'IBM Plex Sans', system-ui, sans-serif";
    const fimMs = Date.now() - (TR.real - TR.fim) * 1000, iniMs = fimMs - TR.win * 1000, jan = TR.win >= 60 ? fmt(TR.win / 60, TR.win % 60 ? 1 : 0) + " min" : TR.win + " s";
    const secs = cs.map(c => {
      const g = TRG[c.dataset.g], wrap = c.closest(".trc") || box, lg = wrap.querySelector(".trlg");
      const itens = [...lg.querySelectorAll("label.ck")].filter(l => l.querySelector("input").checked).map(l => { const i = l.querySelector("i"); return { txt: l.textContent.trim(), col: i.classList.contains("bd") ? "rgba(255,90,60,.7)" : getComputedStyle(i).borderTopColor, dash: i.classList.contains("sp"), band: i.classList.contains("bd") }; });
      const j = TR.i1 - 1, pv = (TR.s[g.pv] || [])[j], sp = g.sp ? (TR.s[g.sp] || [])[j] : null;
      const val = (sp != null ? "Setpoint " + fmt(sp, 0) + " · " : "") + (pv != null ? "Atual " + fmt(pv, g.d) + " " + g.un : "");
      return { c, g, itens, val, ih: Math.min(520, Math.round(IW * c.height / c.width)) };
    });
    const H = 118 + secs.reduce((t, q) => t + 34 + 28 + q.ih + 26, 0) + 20;
    const o = document.createElement("canvas"); o.width = W; o.height = H; const x = o.getContext("2d");
    x.fillStyle = "#101822"; x.fillRect(0, 0, W, H);
    x.textBaseline = "alphabetic"; x.textAlign = "left"; x.fillStyle = "#FFD3AE"; x.font = "700 28px " + F; x.fillText("NívelWEB · Tendências do processo", M, 46);
    x.fillStyle = "rgba(255,255,255,.85)"; x.font = "15px " + F;
    x.fillText("Gerado em " + new Date().toLocaleString("pt-BR") + " · janela de " + jan + " (" + trHora(iniMs) + " a " + trHora(fimMs) + ") · " + (TR.pausado ? "gráfico pausado" : "ao vivo"), M, 74);
    x.fillStyle = "rgba(255,255,255,.55)"; x.fillText("Valores indicados: instante final da janela.", M, 96);
    let y = 118;
    for (const q of secs) {
      x.fillStyle = "#fff"; x.font = "700 20px " + F; x.fillText(q.g.tit + " (" + q.g.un + ")", M, y + 22);
      x.textAlign = "right"; x.font = "600 16px 'IBM Plex Mono', monospace"; x.fillStyle = "#FFD3AE"; x.fillText(q.val, W - M, y + 22); x.textAlign = "left";
      let lx = M; y += 34 + 14;
      x.font = "14px " + F;
      for (const it of q.itens) {
        if (it.band) { x.fillStyle = it.col; x.fillRect(lx, y - 9, 22, 10); } else { x.strokeStyle = it.col; x.lineWidth = 2.5; x.setLineDash(it.dash ? [6, 4] : []); x.beginPath(); x.moveTo(lx, y - 4); x.lineTo(lx + 22, y - 4); x.stroke(); x.setLineDash([]); }
        x.fillStyle = "rgba(255,255,255,.85)"; x.fillText(it.txt, lx + 28, y); lx += 28 + x.measureText(it.txt).width + 22;
      }
      y += 14;
      x.fillStyle = "rgba(0,0,0,.28)"; x.fillRect(M, y, IW, q.ih); x.drawImage(q.c, M, y, IW, q.ih);
      x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 1; x.strokeRect(M + .5, y + .5, IW - 1, q.ih - 1);
      y += q.ih + 26;
    }
    return o;
  }
  function trBaixar(blob, ext) {
    const d = new Date(), p = n => String(n).padStart(2, "0"), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `tendencias-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function trExportar() {
    const o = trRelatorio(); if (o) o.toBlob(b => b && trBaixar(b, "png"), "image/png");
  }
  const repBar = () => `<span class="trnav"><button class="b3" id="trPng" title="Baixar uma imagem (PNG) dos gráficos como estão agora (use Pausar antes para fixar o momento)">${icon("imagem")}Imagem</button></span>`;
  const winBtns = () => [[60, "1 min"], [300, "5 min"], [900, "15 min"]].map(([s, t]) => `<button class="b3 ${TR.win === s ? "on" : ""}" data-win="${s}">${t}</button>`).join("");
  // legenda com caixas de marcar: setpoint/atual da própria grandeza + outras grandezas para cruzar no mesmo gráfico
  const trSel = k => TR.sel[k] || (TR.sel[k] = { sp: true, pv: true, band: true });
  const legend = k => {
    const g = TRG[k], s = trSel(k), ck = (id, on, sw, txt, tit) => `<label class="ck" title="${tit || ""}"><input type="checkbox" data-ck="${k}:${id}" ${on ? "checked" : ""}>${sw}${txt}</label>`;
    let h = "";
    if (g.sp) h += ck("sp", s.sp, `<i class="sp" style="border-color:${SPCOL}"></i>`, "Setpoint");
    h += ck("pv", s.pv, `<i style="border-color:${TRQ[k].col}"></i>`, "Atual");
    h += ck("max", s.max, `<i style="border-top-style:dotted;border-color:#fff"></i>`, "Máximo", "Linha no maior valor de cada curva marcada, na janela que está na tela");
    h += ck("min", s.min, `<i style="border-top-style:dotted;border-color:#fff"></i>`, "Mínimo", "Linha no menor valor de cada curva marcada, na janela que está na tela");
    if (g.band) h += ck("band", s.band, `<i class="bd"></i>`, g.bandTxt);
    for (const q in TRQ) if (q !== k && ready(TRQ[q].need)) h += ck(q, !!s[q], `<i style="border-color:${TRQ[q].col}"></i>`, TRQ[q].nome, TRQ[q].un === g.un ? "" : `Na escala deste gráfico: ${fmt(TRQ[q].r[0], 0)} a ${fmt(TRQ[q].r[1], 0)} ${TRQ[q].un} ocupa a altura toda. O valor real aparece ao passar o mouse.`);
    return h;
  };
  // bloco do gráfico que fica embaixo da linha da grandeza no painel
  function kvChart(k) {
    const g = TRG[k];
    return `<div class="kvc"><div class="trlg">${legend(k)}<button class="b3 kvbig" data-big="${k}" title="Ver este gráfico grande">${icon("max")}Ampliar</button></div>
      <div class="kvcw"><canvas class="trcv" data-g="${k}"></canvas><div class="trtip"></div></div></div>`;
  }
  function wireCharts(root) {
    root.querySelectorAll("canvas.trcv").forEach(c => {
      c.onpointermove = e => { const r = c.getBoundingClientRect(); TR.hx = { c, x: e.clientX - r.left }; if (TR.drag && TR.drag.c === c && Math.abs(e.clientX - TR.drag.x) > 2) trIr(TR.drag.fim - (e.clientX - TR.drag.x) / TR.drag.w * TR.win); else drawTrends(); };
      c.onpointerleave = () => { TR.hx = null; drawTrends(); };
      // arrastar para os lados navega no tempo (pausa sozinho); roda do mouse muda a largura da janela
      c.onpointerdown = e => { if (e.button) return; TR.real = performance.now() / 1000; c.setPointerCapture(e.pointerId); TR.drag = { c, x: e.clientX, fim: TR.pausado ? TR.fim : TR.real, w: Math.max(50, c.clientWidth - 34) }; c.classList.add("arr"); };
      const solta = () => { if (TR.drag && TR.drag.c === c) { TR.drag = null; c.classList.remove("arr"); trNavUpd(); } };
      c.onpointerup = solta; c.onpointercancel = solta;
      c.addEventListener("wheel", e => { e.preventDefault(); TR.win = Math.max(20, Math.min(900, Math.round(TR.win * (e.deltaY > 0 ? 1.25 : 0.8)))); document.querySelectorAll("#trend3d [data-win]").forEach(b => b.classList.toggle("on", +b.dataset.win === TR.win)); drawTrends(); }, { passive: false });
    });
    root.querySelectorAll("[data-ck]").forEach(b => b.onchange = () => { const [k, id] = b.dataset.ck.split(":"); trSel(k)[id] = b.checked; document.querySelectorAll(`[data-ck="${b.dataset.ck}"]`).forEach(o => { o.checked = b.checked; }); drawTrends(); });
    root.querySelectorAll("[data-big]").forEach(b => b.onclick = e => { e.stopPropagation(); trendBig(b.dataset.big); });
    root.querySelectorAll("[data-win]").forEach(b => b.onclick = () => { TR.win = +b.dataset.win; trendBig(TR.big); });
  }
  function trendBig(k) {
    const box = $("#trend3d"); if (!box) return;
    TR.big = k || null; box.classList.toggle("on", !!k);
    if (!k) { TR.pausado = false; box.innerHTML = ""; return; }
    if (k === "all") {   // todas as grandezas juntas (uma ao lado da outra), cada uma no seu gráfico
      const ks = Object.keys(TRG).filter(q => ready(TRG[q].need));
      box.innerHTML = `<div class="trhd"><b>${icon("chart")}Tendências do processo</b><span class="trwin">${winBtns()}</span>${navBar()}${repBar()}<button class="b3" id="trClose">${icon("x")}Fechar</button></div>
        <div class="trgrid n${ks.length}">${ks.map(q => `<div class="trc"><div class="trt"><b>${icon(TRG[q].ic)}${TRG[q].tit}</b> <span>(${TRG[q].un})</span></div><div class="trlg">${legend(q)}</div>
          <div class="kvcw big"><canvas class="trcv" data-g="${q}"></canvas><div class="trtip"></div></div>
          <div class="trft"><button class="b3" data-big="${q}" title="Ver só este gráfico">${icon("max")}Expandir</button></div></div>`).join("") || `<div class="small">Monte a bancada para ver as tendências.</div>`}</div>`;
    } else {
      const g = TRG[k];
      box.innerHTML = `<div class="trhd"><b>${icon(g.ic)}${g.tit} <span>(${g.un})</span></b><span class="trwin">${winBtns()}</span>${navBar()}${repBar()}<button class="b3" id="trClose">${icon("x")}Fechar</button></div>
        <div class="trlg">${legend(k)}<span class="trv"></span></div>
        <div class="kvcw big"><canvas class="trcv" data-g="${k}"></canvas><div class="trtip"></div></div>
        <div class="trft"><button class="b3" data-big="all" title="Voltar a ver todos os gráficos juntos">${icon("rows")}Ver todos os gráficos</button></div>`;
    }
    $("#trClose").onclick = () => { TR.pausado = false; TR.drag = null; trendBig(null); };
    wireCharts(box); wireNav(box);
    drawTrends();
  }
  function drawTrends() {
    const cs = document.querySelectorAll("canvas.trcv"); if (!cs.length) return;
    TR.real = performance.now() / 1000; if (!TR.pausado) TR.fim = TR.real; else TR.fim = Math.max(trLo(), Math.min(TR.real, TR.fim));
    const now = TR.fim, t0 = now - TR.win;
    let i0 = 0; while (i0 < TR.t.length && TR.t[i0] < t0) i0++;
    let i1 = TR.t.length; while (i1 > i0 && TR.t[i1 - 1] > now) i1--;
    TR.i1 = i1;
    const live = TR.pausado ? null : trendVals();   // valor de agora: a linha vai até o "agora" sem esperar a próxima amostra
    cs.forEach(c => drawChart(c, TRG[c.dataset.g], now, t0, i0, live));
    const bv = document.querySelector("#trend3d .trv");
    if (bv && TRG[TR.big]) { const g = TRG[TR.big], pv = TR.s[g.pv] || [], sp = g.sp ? TR.s[g.sp] || [] : null, last = pv[i1 - 1];
      bv.textContent = last == null ? "" : (TR.pausado ? "Pausado · " : "") + (sp && sp[i1 - 1] != null ? "Setpoint " + fmt(sp[i1 - 1], 0) + " · " : "") + "Atual " + fmt(last, g.d) + " " + g.un; }
  }
  function drawChart(c, g, now, t0, i0, live) {
    const W = c.clientWidth, H = c.clientHeight; if (!W || !H || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), big = !!c.closest(".big");
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const ok = ready(g.need) && (g.need !== "tq" || !!window.__ttWired), n1 = TR.i1;
    const sp = g.sp ? TR.s[g.sp] || [] : null, pv = TR.s[g.pv] || [];
    // escala Y fixa, mas cresce se o valor passar (temperatura até 200 °C)
    let y1 = g.y[1]; for (let i = i0; i < n1; i++) { const a = pv[i], b = sp ? sp[i] : null; if (a != null && a > y1) y1 = a; if (b != null && b > y1) y1 = b; }
    if (y1 > g.y[1]) y1 = Math.ceil(y1 / 20) * 20;
    const fs = big ? 12 : 10, pl = big ? 36 : 28, pr = 6, pt = 6, pb = big ? 18 : 15, w = W - pl - pr, h = H - pt - pb;
    const X = t => pl + (t - t0) / TR.win * w, Y = v => pt + h - (v - g.y[0]) / (y1 - g.y[0]) * h;
    x.font = fs + "px 'IBM Plex Sans', system-ui, sans-serif"; x.textBaseline = "middle"; x.textAlign = "right";
    const ny = big ? 4 : 2;
    for (let k = 0; k <= ny; k++) { const v = g.y[0] + (y1 - g.y[0]) * k / ny, yy = Y(v); x.strokeStyle = "rgba(255,255,255,.13)"; x.lineWidth = 1; x.beginPath(); x.moveTo(pl, yy); x.lineTo(pl + w, yy); x.stroke(); x.fillStyle = "rgba(255,255,255,.78)"; x.fillText(fmt(v, 0), pl - 4, yy); }
    x.textAlign = "center"; x.textBaseline = "top";
    const step = big ? (TR.win <= 60 ? 15 : TR.win <= 300 ? 60 : 180) : TR.win / 2;
    for (let s = 0; s <= TR.win; s += step) { const xx = pl + w - s / TR.win * w; x.textAlign = s === 0 ? "right" : s === TR.win ? "left" : "center"; x.fillStyle = "rgba(255,255,255,.78)"; const sa = s + (TR.real - now); x.fillText(sa < 0.5 ? "agora" : "-" + (TR.pausado ? Math.floor(sa / 60) + ":" + String(Math.round(sa % 60) % 60).padStart(2, "0") : s >= 60 ? fmt(s / 60, s % 60 ? 1 : 0) + " min" : s + " s"), xx, pt + h + 3); }
    if (!ok) { x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "rgba(255,255,255,.6)"; x.fillText(g.need === "tq" ? "Ligue o TT-104 ao CLP para medir" : "Monte o tanque e a tubulação", pl + w / 2, pt + h / 2); return; }
    const k = c.dataset.g, sel = trSel(k), col = TRQ[k].col;
    // outras grandezas marcadas: mesma unidade = valor direto; unidade diferente = posição dentro da faixa do instrumento
    const extra = Object.keys(TRQ).filter(q => q !== k && sel[q] && ready(TRQ[q].need)).map(q => {
      const Q = TRQ[q], raw = TR.s[Q.pv] || [], same = Q.un === g.un;
      const map = v => v == null ? null : same ? v : g.y[0] + (v - Q.r[0]) / (Q.r[1] - Q.r[0]) * (y1 - g.y[0]);
      return { q, Q, raw, val: raw.map(map), now: live ? map(live[Q.pv]) : null };
    });
    x.save(); x.beginPath(); x.rect(pl, pt - 2, w, h + 4); x.clip();
    if (g.band && sel.band) { const bd = TR.s[g.band] || []; x.fillStyle = "rgba(255,90,60,.22)"; for (let i = Math.max(i0, 1); i < n1; i++) if (bd[i]) { const a = X(TR.t[i - 1]), b = X(TR.t[i]); x.fillRect(a, pt, b - a + 0.5, h); } }
    const line = (arr, col, dash, vNow) => { x.strokeStyle = col; x.lineWidth = big ? 2.6 : 2; x.setLineDash(dash || []); x.lineJoin = "round"; x.beginPath(); let pen = false; for (let i = i0; i < n1; i++) { const v = arr[i]; if (v == null) { pen = false; continue; } const px = X(TR.t[i]), py = Y(v); if (pen) x.lineTo(px, py); else { x.moveTo(px, py); pen = true; } } if (pen && vNow != null) x.lineTo(X(now), Y(vNow)); x.stroke(); x.setLineDash([]); };
    for (const e of extra) { x.globalAlpha = 0.9; line(e.val, e.Q.col, null, e.now); x.globalAlpha = 1; }
    if (sp && sel.sp) line(sp, SPCOL, [7, 5], live ? live[g.sp] : null);
    if (sel.pv) line(pv, col, null, live ? live[g.pv] : null);
    x.restore();
    // máximo e mínimo de cada curva marcada, na janela que está na tela (linha pontilhada com o valor real)
    if (sel.max || sel.min) {
      const curvas = extra.map(e => ({ nome: e.Q.nome, col: e.Q.col, val: e.val, raw: e.raw, now: live ? live[e.Q.pv] : null, nowY: e.now, un: e.Q.un, d: e.Q.d }));
      if (sel.pv) curvas.unshift({ nome: "", col, val: pv, raw: pv, now: live ? live[g.pv] : null, nowY: live ? live[g.pv] : null, un: g.un, d: g.d });
      const usados = [];
      for (const cv of curvas) {
        let mn = null, mx = null;
        const ver = (y, v) => { if (y == null || v == null) return; if (!mn || y < mn.y) mn = { y, v }; if (!mx || y > mx.y) mx = { y, v }; };
        for (let i = i0; i < n1; i++) ver(cv.val[i], cv.raw[i]); ver(cv.nowY, cv.now);
        for (const [on, m, rot] of [[sel.max, mx, "máx"], [sel.min, mn, "mín"]]) {
          if (!on || !m) continue;
          const yy = Y(m.y), txt = (cv.nome ? cv.nome + " " : "") + rot + " " + fmt(m.v, cv.d) + " " + cv.un;
          x.strokeStyle = cv.col; x.lineWidth = big ? 1.6 : 1.2; x.setLineDash([2, 4]); x.beginPath(); x.moveTo(pl, yy); x.lineTo(pl + w, yy); x.stroke(); x.setLineDash([]);
          x.font = "600 " + fs + "px 'IBM Plex Mono', monospace"; x.textAlign = "left"; x.textBaseline = "middle";
          const tw = x.measureText(txt).width + 8, th = fs + 6;
          let tx = pl + 6, ty = Math.max(pt, Math.min(pt + h - th, rot === "máx" ? yy - th - 1 : yy + 1));
          while (usados.some(u => tx < u.x + u.w && tx + tw > u.x && ty < u.y + u.h && ty + th > u.y) && tx + tw * 2 < pl + w) tx += tw + 6;   // rótulos não ficam um sobre o outro
          usados.push({ x: tx, y: ty, w: tw, h: th });
          x.fillStyle = "rgba(14,22,32,.85)"; x.fillRect(tx, ty, tw, th); x.fillStyle = cv.col; x.fillText(txt, tx + 4, ty + th / 2 + 0.5);
        }
      }
    }
    // cursor do mouse: linha vertical e valores daquele instante
    const tip = c.parentNode.querySelector(".trtip");
    if (TR.hx && TR.hx.c === c && TR.hx.x >= pl && TR.hx.x <= pl + w && n1) {
      const tt = t0 + (TR.hx.x - pl) / w * TR.win; let j = i0, best = 1e9; for (let i = i0; i < n1; i++) { const d = Math.abs(TR.t[i] - tt); if (d < best) { best = d; j = i; } }
      if (best < 2) {
        const px = X(TR.t[j]); x.strokeStyle = "rgba(255,255,255,.6)"; x.lineWidth = 1; x.beginPath(); x.moveTo(px, pt); x.lineTo(px, pt + h); x.stroke();
        const dot = (v, cc) => { if (v == null) return; x.fillStyle = cc; x.strokeStyle = "#141E2A"; x.lineWidth = 2; x.beginPath(); x.arc(px, Y(v), 4.5, 0, 7); x.fill(); x.stroke(); };
        for (const e of extra) dot(e.val[j], e.Q.col);
        if (sel.pv) dot(pv[j], col);
        const ago = Math.round(TR.real - TR.t[j]), sw = cc => `<i style="background:${cc}"></i>`;
        tip.innerHTML = `<b>${ago < 1 ? "agora" : "há " + ago + " s"}</b>${sp && sel.sp && sp[j] != null ? `<span>${sw(SPCOL)}Setpoint ${fmt(sp[j], 0)} ${g.un}</span>` : ""}${sel.pv ? `<span>${sw(col)}${TRQ[k].nome} ${pv[j] == null ? "–" : fmt(pv[j], g.d) + " " + g.un}</span>` : ""}`
          + extra.map(e => `<span>${sw(e.Q.col)}${e.Q.nome} ${e.raw[j] == null ? "–" : fmt(e.raw[j], e.Q.d) + " " + e.Q.un}</span>`).join("");
        tip.style.display = "block"; tip.style.left = Math.max(0, Math.min(px + 10, W - 150)) + "px";
      } else tip.style.display = "none";
    } else if (tip) tip.style.display = "none";
  }

  // sala de aula: nome do grupo que comanda a malha na bancada do telão
  const salaNm = m => { const SL = window.SALA; if (!SL || SL.role !== "prof" || !SL.link[m]) return ""; return "CLP do " + SL.nomePc(SL.link[m]) + " (sala)"; };
  function renderHud() {
    const h = $("#h3d");
    let html = `<div class="hudtop"><b>Painel do processo</b><span><button class="b3" id="hudTrend" title="Abrir os gráficos de tendência (setpoint e valor atual)">${icon("chart")}Gráficos</button><button class="b3 ico" id="hudHide" title="Ocultar o painel" aria-label="Ocultar o painel">${icon("x")}</button></span></div>`;
    const tq = ready("tq"), ln = ready("ln"), Ld = S.lvl, P0 = S.proc, clp0 = !!PLCo().run;
    const trv = travado();
    { const SL = window.SALA, mm = SL && SL.minhasMalhas ? SL.minhasMalhas() : []; if (mm.length) html += trv
      ? `<div class="kvst lock3">${icon("lock")}<span><b>Modo teste: o professor está testando o programa do grupo na bancada do telão.</b> Aqui você acompanha: o tanque, os setpoints, o dreno, os botões e a emergência seguem a bancada de lá. Os comandos voltam quando o professor sair da bancada.</span></div>`
      : `<div class="kvst" style="background:rgba(46,139,122,.25);border:1px solid rgba(127,224,194,.45);border-radius:8px;padding:6px 8px;margin:0 0 8px">${icon("chart")}<b>Ligado ao telão</b> (${mm.map(m => m === "nivel" ? "nível" : "temperatura").join(" e ")}): o tanque, os setpoints e as entradas do CLP vêm da bancada do professor. Os botões do painel valem aqui e lá.</div>`; }
    // modo teste: o setpoint aparece com cadeado, sem caixa para digitar
    const spLock = (v, un, t) => `<span class="spbox lock" title="${t}: quem muda é o professor, no telão">${icon("lock")}<b>${v}</b><em>${un}</em></span>`;
    // 1) valores principais: setpoint (caixa para digitar) ao lado do valor atual
    if (tq || ln) {
      html += `<div class="kv3"><div class="kvh"><span></span><span>Setpoint</span><span>Atual</span></div>`;
      // cada grandeza: linha (clique no nome abre/fecha o gráfico dela logo abaixo)
      const kv = (k, nome, tag, sp, pvId) => { const o = !!S.kvOpen[k]; return `<div class="kvq ${o ? "open" : ""}"><div class="kvr"><button class="kvn" data-kv="${k}" aria-expanded="${o}" title="${o ? "Fechar" : "Abrir"} o gráfico de ${nome.toLowerCase()}">${nome}<i>${tag}</i></button>${sp}<b class="kvv" id="${pvId}">–</b></div>${o ? kvChart(k) : ""}</div>`; };
      if (ln && trv) html += kv("N", "Nível", "LT-101", spLock(Ld.spN, "%", "Nível desejado"), "pvN");
      if (tq && trv) html += kv("T", "Temperatura", "TT-104", spLock(P0.sp, "°C", "Temperatura desejada"), "pvT");
      if (ln && !trv) html += kv("N", "Nível", "LT-101", `<label class="spbox" title="Nível desejado (0 a 100 %). O CLP recebe em ${endClp().spN || "um registrador do mapa de E/S"}, na mesma escala do nível (LT-101)"><input type="number" id="b4sp" min="0" max="100" step="1" value="${Ld.spN}"><em>%</em><span class="spst"><button type="button" tabindex="-1" data-st="1" aria-label="Aumentar">▴</button><button type="button" tabindex="-1" data-st="-1" aria-label="Diminuir">▾</button></span></label>`, "pvN");
      if (tq && !trv) html += kv("T", "Temperatura", "TT-104", `<label class="spbox" title="Temperatura desejada (30 a 200 °C). O CLP recebe em ${endClp().spT || "um registrador do mapa de E/S"} (10 contagens = 1 °C)"><input type="number" id="b3sp" min="30" max="200" step="1" value="${P0.sp}"><em>°C</em><span class="spst"><button type="button" tabindex="-1" data-st="1" aria-label="Aumentar">▴</button><button type="button" tabindex="-1" data-st="-1" aria-label="Diminuir">▾</button></span></label>`, "pvT");
      if (ln) html += kv("B", "Bomba", "rotação", `<span class="spbox none" title="A rotação da bomba é a saída do controle: não tem setpoint próprio">–</span>`, "pvB");
      html += `</div><div class="kvst" id="hudSt"></div>`;
    } else html += `<div class="small">Monte a bancada (bandeja abaixo) para ver os setpoints e os valores do processo.</div>`;
    // 2) comandos (modo teste: só o estado, com cadeado)
    if ((tq || ln) && trv) html += `<div class="sec3"><div class="lock3 lin">${icon("lock")}<span>Comandos com o professor · dreno <b>${Ld.drain ? "aberto " + Ld.drainPct + " %" : "fechado"}</b>${S.ui.emerg ? ' · <b class="al">EMERGÊNCIA acionada</b>' : ""}</span></div></div>`;
    else if (tq || ln) {
      html += `<div class="sec3">`;
      if (ln) html += `<div id="mdCtl"></div>`;
      html += `<div class="row3">`;
      if (ln && !clp0 && !window.MD) html += `<button class="b3 pri" id="b4pump">${icon("power")}${Ld.pump ? "Desligar bomba" : "Ligar bomba"}</button>`;
      if (tq && !clp0) html += `<button class="b3 pri" id="b3run">${icon("flame")}${P0.run ? "Desligar resistência" : "Aquecer"}</button>`;
      html += `<button class="b3 ${Ld.drain ? "on" : ""}" id="b4drain">${icon("drop")}${Ld.drain ? "Fechar dreno" : "Abrir dreno"}</button>`;
      if (ln) html += `<button class="b3 pri" id="b4repl" style="display:none">Substituir bomba</button>`;
      if (tq) html += `<button class="b3 pri" id="b3repl" style="display:none">Substituir resistência</button>`;
      html += `</div>
        <label class="small drn3" for="b4drainPct">Abertura do dreno <b id="b4drainPctVal">${Ld.drainPct}%</b><input type="range" id="b4drainPct" min="0" max="100" step="5" value="${Ld.drainPct}" title="Controla a vazão de saída quando o dreno está aberto"></label>`;
      if (ln) html += `<div class="row3"><button class="b3" id="b4goClp" title="Conexão com o CLP e mapa de entradas e saídas">${icon("chip")}Configurar o CLP</button></div>`;
      html += `</div>`;
    }
    // 3) detalhes (recolhido): sinais, registros do CLP, chaves e alarmes
    if (tq || ln) {
      const wired = !!window.__ttWired, isp = !!(window.ISP && ISP.active);
      html += `<div class="sec3"><details id="detBox" ${S.detOpen ? "open" : ""}><summary class="hh" style="cursor:pointer">Detalhes (sinais e registros)</summary>`;
      if (ln) html += `<div class="small" style="margin-top:6px">Nível: <b>${salaNm("nivel") || (isp ? "programa no software do CLP" : clp0 ? "CLP em RUN" : "simulação sem programa")}</b></div><table class="t3" id="t4"></table>`;
      if (tq) html += `<div class="small" style="margin-top:8px">Temperatura: ${wired ? "TT-104 ligado ao CLP ✔" : "TT-104 sem ligação (o CLP lê 0 mA)"} · comando <b>${salaNm("temp") || (clp0 ? "CLP" + (endClp().res ? " (" + endClp().res + ")" : "") : "local (TIC-104)")}</b></div><table class="t3" id="t3"></table>`;
      html += `</details></div>`;
    }
    if (!trv) html += `<div class="sec3"><details id="profBox" ${S.profOpen ? "open" : ""}><summary class="hh" style="cursor:pointer">Professor (erros injetados)</summary>
        ${tq ? `<div class="row3"><button class="b3 ${P0.stuck ? "on" : ""}" id="b3stuck" title="Simula o relé da resistência colado: aquece sem parar">Relé colado</button></div>` : ""}
        <label class="small" style="display:block;margin-top:8px">Erro de zero do TT-104 (temperatura): <b id="b3zt"></b></label>
        <input type="range" id="b3zero" min="-10" max="10" step="0.5" value="${ttZero}" style="width:100%">
        <div class="row3"><button class="b3" id="b3cal">Calibrar TT-104</button></div>
        <label class="small" style="display:block;margin-top:8px">Erro de zero do LT-101 (nível, cm): <b id="b4zt"></b></label>
        <input type="range" id="b4zero" min="-10" max="10" step="0.5" value="${ltZero}" style="width:100%">
        <div class="row3"><button class="b3" id="b4cal">Calibrar LT-101</button></div></details></div>`;
    h.innerHTML = html;
    $("#hudHide").onclick = () => setHud(false);
    $("#hudTrend").onclick = () => trendBig(TR.big === "all" ? null : "all");
    h.querySelectorAll("[data-kv]").forEach(b => b.onclick = () => { const k = b.dataset.kv; S.kvOpen[k] = !S.kvOpen[k]; renderHud(); });
    wireCharts(h);
    { const db = $("#detBox"); if (db) db.ontoggle = () => { S.detOpen = db.open; if (db.open) updateReadings(); }; }
    // caixas de setpoint: valem ao confirmar (Enter, Tab ou clicar fora); setas do teclado/roda mudam de 1 em 1
    const spBox = (id, apply) => { const i = $(id); if (!i) return; i.onchange = () => { apply(i); updateReadings(); };
      i.parentNode.querySelectorAll("[data-st]").forEach(b => { b.onpointerdown = e => e.preventDefault(); b.onclick = e => { e.preventDefault(); if (+b.dataset.st > 0) i.stepUp(); else i.stepDown(); apply(i); updateReadings(); }; }); i.onkeydown = e => { if (e.key === "Enter") i.blur(); e.stopPropagation(); }; };
    spBox("#b4sp", i => { S.lvl.spN = clamp(Math.round(+i.value || 0), 0, 100); i.value = S.lvl.spN; });
    spBox("#b3sp", i => { api.setSp(clamp(+i.value || 30, 30, 200)); i.value = S.proc.sp; });
    { const pb = $("#profBox"); if (pb) pb.ontoggle = () => { S.profOpen = pb.open; };
      const z3 = $("#b3zero"); if (z3) z3.oninput = e => setTtZero(+e.target.value);
      const c3 = $("#b3cal"); if (c3) c3.onclick = () => { setTtZero(0); z3.value = 0; tip("TT-104 <b>calibrado</b>: o erro de zero voltou a 0 °C.", ""); };
      const z4 = $("#b4zero"); if (z4) z4.oninput = e => setLtZero(+e.target.value);
      const c4 = $("#b4cal"); if (c4) c4.onclick = () => { setLtZero(0); z4.value = 0; tip("LT-101 <b>calibrado</b>: o erro de zero voltou a 0 cm.", ""); }; }
    { const bdn = $("#b4drain"); if (bdn) bdn.onclick = () => { S.lvl.drain = !S.lvl.drain; renderHud(); };
      const bd = $("#b4drainPct"); if (bd) bd.oninput = e => { S.lvl.drainPct = +e.target.value; const v = $("#b4drainPctVal"); if (v) v.textContent = S.lvl.drainPct + "%"; }; }
    if (ready("tq")) {
      const br =$("#b3run"); if (br) br.onclick = () => { const P = S.proc; P.run = !P.run; if (P.run && P.trip) { if (P.T > P.lim - 5 || P.P > P.plim - 0.15) { tip("A proteção ainda está atuada: espere o TQ-01 esfriar alguns graus para rearmar.", "bad"); P.run = false; } else P.trip = false; } S.ui.selRes = P.run; renderHud(); };
      { const bs = $("#b3stuck"); if (bs) bs.onclick = () => { S.proc.stuck = !S.proc.stuck; renderHud(); }; }
      { const rp = $("#b3repl"); if (rp) rp.onclick = () => replaceHeater(); }
    }
    if (ready("ln")) {
      if (window.MD) MD.renderCtl($("#mdCtl"));
      const bp = $("#b4pump");
      if (bp) bp.onclick = () => { const L = S.lvl; if (!L.pump && L.trip) { if (L.L >= 80) { tip("O <b>LSH-101</b> ainda está atuado: o nível precisa baixar de 80% para religar a bomba. Abra o dreno.", "bad"); return; } L.trip = false; } L.pump = !L.pump; renderHud(); };
      const br4 = $("#b4repl"); if (br4) br4.onclick = () => replacePump();
      const bg = $("#b4goClp"); if (bg) bg.onclick = () => { if (window.show) window.show("clpcfg"); };
    }
    renderClpTab();
    updateReadings();
    drawTrends();
  }

  /* ---------- aba CLP: modo de comando, partida/inversor, conexão com o software do CLP e mapa de E/S ---------- */
  function renderClpTab() {
    const md = document.getElementById("cfgMd"), dv = document.getElementById("cfgDrv"), ip = document.getElementById("cfgIsp");
    if (!ip) return;
    if (window.ISP) ISP.render(ip);
    if (md && window.MD) MD.render(md, true);   // cartões antigos (modo de comando / partida) saíram da aba CLP
    if (!dv) return;
    const DV = window.DRV;
    dv.innerHTML = `<div class="small">Partida da bomba: <b>${DV ? DV.names[DV.sel] : "Direta (K1)"}</b></div>
      <div class="small">${DV && DV.sel !== "direta" ? "CF-500 já parametrizado: parte pela saída " + (endClp().bomba || "da bomba") + " do CLP e a velocidade vem " + (endClp().ref ? "do " + endClp().ref : "do registrador de referência") + " (4–20 mA); sem essa referência vai a 60 Hz." : "Para usar o CF-500, escolha <b>CLP + inversor</b> no modo de comando."}</div>`;
  }

  /* ---------- integração com o CLP programável (app-clp.js) ---------- */
  const RAW = 2000, RAO = 4000; // DVP-SX2: AI 4–20 mA → 0..2000 · AO 4–20 mA → 0..4000
  const PLCo = () => window.PLC;
  // nomes dos endereços conforme o CLP escolhido na aba CLP (Delta ou Siemens) e o mapa de E/S do aluno
  function endClp() {
    const I = window.ISP, c = (I && I.cfg) || { x: {}, y: {} }, sie = c.tipo === "rede";
    const reg = (k, delta) => sie ? (c[k] != null ? "HR[" + c[k] + "]" : "") : "D" + (c[k] != null ? c[k] : delta);
    const out = (k, delta) => c.y[k] != null && I.nomeY ? I.nomeY(c.y[k]) : (sie ? "" : delta);
    return { sie, nome: sie ? "Siemens (TIA Portal)" : "Delta (ISPSoft)",
      nivel: reg("dLevel", 1110), spN: reg("dSpN", 201), temp: reg("dTemp", 1111), spT: reg("dSp", 200), ref: reg("dRef", 1116),
      bomba: out("BOMBA", "Y0"), res: out("RES", "Y4") };
  }
  const regTxt = (nome, v) => nome ? nome + " = " + v : "registrador não mapeado";
  function plcInputs() {
    const io = PLCo().io, L = S.lvl;
    io.X[0] = L.L <= 17;                                                           // LSL: boia desce (nível baixo) abaixo de ~17 % (posição da chave)
    io.X[1] = L.L >= 83 ? true : L.L <= 81 ? false : io.X[1];                      // LSH: boia sobe (nível alto) a partir de ~83 %
    const P = S.proc, ttOk = ready("tq") && !!window.__ttWired;
    io.D[1110] = ltInfo(L.L).counts;                                               // LT-101: 0–10 kPa → 0..2000
    io.D[1111] = ttOk ? Math.round(clamp(Tm(P), 0, 200) / 200 * RAW) : 0;          // 10 contagens = 1 °C
    io.X[5] = ready("tq") && (P.T >= P.lim ? true : P.T <= P.lim - 5 ? false : io.X[5]); // TSH-104
    if (S.force.LSL != null) io.X[0] = !S.force.LSL; if (S.force.LSH != null) io.X[1] = S.force.LSH; if (S.force.TSH != null) io.X[5] = S.force.TSH;
    io.D[200] = Math.round(P.sp * 10);                                             // SP na escala do TT-104
    io.D[201] = lvlSpCounts();                                                     // SP de nível (painel), mesma escala do D1110
    io.D[222] = Math.round(L.av * RAO / 100);
  }
  function plcCycle(dt) { if (!window.PLC) return; plcInputs(); const AD = window.DRV && window.DRV.active(); PLCo().io.X[7] = !!(AD && AD.faulted);
    const SL = window.SALA; if (SL && SL.remoto && SL.remoto(dt, PLCo().io)) return;   // professor: as saídas vêm dos CLPs dos grupos (sala de aula)
    if (SL && SL.entradas) SL.entradas(PLCo().io);                                     // grupo ligado ao telão: as entradas do CLP vêm da bancada do professor
    if (window.ISP && ISP.active) { ISP.cycle(dt, PLCo().io); return; } PLCo().scan(dt); }
  // inversor (CFW500): roda em tempo real (as rampas valem em segundos de verdade).
  // Só o inversor selecionado (modo CLP + inversor) recebe o comando (Y0 → borne 02 / LI1 / DI1) e a referência (D1116 → AI) e gira o motor.
  function stepDrive(dt) {
    const DV = window.DRV, L = S.lvl; if (!DV || !L) return;
    const PL = PLCo(), clp = !!(PL && PL.run);
    const AA = S.aaTest;   // ensaio do auto ajuste: a bancada assume o comando e a referência da bomba
    const cmd = !S.ui.emerg && (AA ? true : clp ? !!PL.io.Y[0] : !!L.pump);                                   // Y0 (ou botão local) fecha a entrada de partida
    let ai = clp ? (PL.aoUsed() ? clamp((PL.io.D[1116] || 0) / RAO, 0, 1) : clamp(L.fvCmd / 100, 0, 1)) : null;   // AO CH0 do CLP (D1116) → entrada 4–20 mA
    const refDoAluno = !!(window.ISP && ISP.active && (ISP.cfg.dRef != null || ISP.refVista)) || !!(window.SALA && SALA.refRemota && SALA.refRemota());   // sala de aula: a referência vem do CLP do grupo (mesma regra do computador dele)   // o programa do aluno manda a referência (D1116): 0 = frequência mínima do CFW500 (3 Hz, ~5 %), sem forçar 100 %
    if (clp && ai != null && !refDoAluno && !((PL.io.D[1116] || 0) > 0)) ai = 1;   // parâmetros automáticos: se o programa não manda velocidade (D1116 = 0), o inversor vai a 100 % (60 Hz) para encher o tanque
    if (AA) ai = clamp(AA.u / 100, 0, 1);
    else if (clp && ai != null) {   // detector do tipo de controle: observa a referência de velocidade que o CLP escreve (qualquer marca)
      const C = S.tipoCtl || (S.tipoCtl = { t: 0, b: [] }); C.t += dt;
      if (C.t >= 0.25) { C.t = 0; C.b.push({ k: performance.now(), on: cmd, v: ai }); const lim = performance.now() - 20000; while (C.b.length && C.b[0].k < lim) C.b.shift(); }
    }
    const sel = DV.sel;
    S.vfdT = (S.vfdT || 0) + dt; const pt = S.vfdT > 0.15; if (pt) S.vfdT = 0;
    for (const k in DV.list) {
      const D = DV.list[k], on = k === sel, r = D.step(dt, { di02: on && cmd, di1: on && cmd, ai: on ? ai : null });
      if (on) { L.motorN = Math.abs(r.n); L.motorDir = r.n < 0 ? -1 : 1; }
      const o = S.drv3d && S.drv3d[k]; if (o && pt) o.inv.mostrar(D.state);
    }
  }
  function setHud(on) {
    S.hudOn = on; S.wrap.classList.toggle("hud-off", !on); try { localStorage.setItem("nivel-hud3d", on ? "1" : "0"); } catch (e) { }
    if (on && S.proc) updateReadings();
  }
  function renderClp() { if (window.PLC && PLCo().refresh) PLCo().refresh(); }

  // texto da boia: posição (levantada/baixa) e, com o software do CLP conectado, o contato escolhido na aba CLP (NA/NF) e o valor enviado ao CLP
  function floatTxt(k, up, alarm) {
    const m = window.ISP && ISP.active && ISP.cfg && ISP.cfg.x[k], pos = up ? "levantada" : "baixa";
    let t = "boia " + pos;
    if (m && m.n != null) { const closed = !!(ISP.sentX && ISP.sentX[m.n]); t += " · contato " + (m.nf ? "NF" : "NA") + " " + (closed ? "fechado" : "aberto") + " (" + ISP.nomeX(m.n) + " = " + (closed ? 1 : 0) + ")"; }
    return alarm ? "<span class='al'>" + t + "</span>" : t;
  }
  function syncLabelVis() {
    let any = false;
    for (const k in S.labels) {
      const l = S.labels[k], hot = S.hot === k, al = !!l.lastAlarm;
      const v = S.labelMode === "full" ? true : S.labelMode === "compact" ? (hot || al || (!l.el.classList.contains("pre") && !l.el.classList.contains("tank"))) : hot;
      if (l.obj.visible !== v) l.obj.visible = v;
      if (v) any = true;
    }
    S.anyLabelVis = any;
  }
  function updateReadings() {
    const P = S.proc, L = S.lvl;
    let visChanged = false;
    // valores do painel: só mexe no DOM quando muda; ok = atual perto do setpoint (verde)
    const setTxt = (id, t, ok) => { const e = $(id); if (!e) return; if (e.textContent !== t) e.textContent = t; e.classList.toggle("ok", !!ok); };
    const setHtml = (id, h) => { const e = $(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } };
    const lab = (k, txt, alarm) => {
      const l = S.labels[k]; if (!l) return;
      if (l.lastTxt !== txt) { l.lastTxt = txt; (l.sub || (l.sub = l.el.querySelector("i"))).textContent = txt; }
      const al = !!alarm;
      if (l.lastAlarm !== al) { l.lastAlarm = al; l.el.classList.toggle("alarm", al); visChanged = true; }
    };
    { const q = ltInfo(S.lvl ? S.lvl.L : 0);
      if (S.ltScreen) S.ltScreen.draw([fmt(q.cm), "LT-101 cm"]);
      if (S.lvRefScreen) S.lvRefScreen.draw([fmt(q.cmReal), "PADRÃO cm"]);
      lab("LT-101", fmt(q.cm) + " cm · " + fmt(q.mA, 2) + " mA");
      const z4 = $("#b4zt"); if (z4) { const zt = (ltZero > 0 ? "+" : "") + fmt(ltZero) + " cm" + (ltZero === 0 ? " (calibrado)" : " = " + ltErro() + " (descalibrado)"); if (z4.textContent !== zt) z4.textContent = zt; } }
    if (S.refScreen && P) { S.refScreen.draw([fmt(P.T), "PADRÃO °C"]); }
    if (P && ready("tq")) {
      const wired = !!window.__ttWired;
      const mA = wired ? 4 + 16 * clamp(Tm(P), 0, 200) / 200 : 0;
      if (S.hudOn) {
        const z = $("#b3zt"); if (z) { const zt = (ttZero > 0 ? "+" : "") + fmt(ttZero) + " °C" + (ttZero === 0 ? " (calibrado)" : " = " + ttErro() + " (descalibrado)"); if (z.textContent !== zt) z.textContent = zt; }
        const t3 = $("#t3");
        setTxt("#pvT", fmt(P.T) + " °C", Math.abs(P.T - P.sp) <= 2);   // valor real do processo
        if (t3 && S.detOpen) {
          const h3 = `
        <tr><td><b>Padrão (real)</b></td><td>${fmt(P.T)} °C</td><td>referência</td></tr>
        <tr><td><b>TT-104 (lido)</b></td><td>${wired ? fmt(Tm(P)) + " °C" : "FALHA"}</td><td>${fmt(mA, 2)} mA · erro ${ttErro()}</td></tr>
        <tr><td><b>Resistência</b></td><td colspan="2">${S.burnt ? "<span class='al'>QUEIMADA: substituir</span>" : fmt(P.Th, 0) + " °C (máx. 200)"}</td></tr>
        <tr><td><b>${window.PLC && window.PLC.run ? "CLP " + endClp().res : "TIC-104"}</b></td><td>SP ${P.sp} °C</td><td>${regTxt(endClp().spT, Math.round(P.sp * 10))}</td></tr>
        <tr><td><b>Saída</b></td><td>${P.trip ? "bloqueado" : P.heat ? "aquecendo" : "parado"}</td></tr>
        <tr><td><b>TSH-104</b></td><td colspan="2">${P.trip === "tsh" ? "<span class='al'>ATUOU a " + P.lim + " °C</span>" : "vigiando (" + P.lim + " °C)"}</td></tr>`;
          if (t3._last !== h3) { t3._last = h3; t3.innerHTML = h3; }
        }
        { const rb = $("#b3repl"); if (rb) rb.style.display = S.burnt ? "" : "none"; }
        { const rb4 = $("#b4repl"); if (rb4) rb4.style.display = S.pumpBurnt ? "" : "none"; }
      }
      lab("TT-104", wired ? fmt(Tm(P)) + " °C · " + fmt(mA, 2) + " mA" : "0 mA · sem ligação", !wired);
      lab("TZ-104", S.burnt ? "QUEIMADA" : fmt(P.Th, 0) + " °C", S.burnt);
      lab("PG", fmt(P.P, 1) + " bar");
      lab("TSH-104", S.force.TSH != null ? "FORÇADO " + (S.force.TSH ? "atuado" : "livre") : (P.trip === "tsh" ? "ATUOU" : "OK"), S.force.TSH != null || P.trip === "tsh");
      if (S.ttScreen) S.ttScreen.draw([wired ? fmt(Tm(P)) : "----", "°C"]);
      setNeedle(P.P);
      S.panelScreen.draw(wired ? ["TIC-104", `PV ${fmt(Tm(P))} · SP ${P.sp} °C`] : ["TIC-104", "FALHA TT-104"], "#1F2A37");
    }
    if (window.DRV) for (const k in window.DRV.list) { const D = window.DRV.list[k], s = D.state; lab("VFD-" + k, D.faulted ? "FALHA" : (window.DRV.sel === k ? "⚡ bomba · " : "") + fmt(s.outF, 1) + " Hz · " + fmt(s.I, 2) + " A", D.faulted); }
    if (L && ready("ln")) {
      const PL = { X: PLCo().io.X };
      if (S.hudOn) {
        const t4 = $("#t4"), pn = L.L;   // valor real do processo
        setTxt("#pvN", fmt(pn, 0) + " %", Math.abs(pn - L.spN) <= 2);
        setTxt("#pvB", pumpPct() + " %", null);
        { const st = [];
          st.push(S.pumpBurnt ? "<span class='al'>bomba queimada</span>" : L.pumpOn ? "bomba <b>ligada</b> · vazão " + fmt(L.Q || 0, 1) + " L/min" : "bomba desligada");
          if (ready("tq")) st.push(S.burnt ? "<span class='al'>resistência queimada</span>" : P.trip ? "<span class='al'>resistência bloqueada</span>" : P.heat ? "resistência <b>aquecendo</b>" : "resistência desligada");
          if (L.drain) st.push("dreno aberto");
          setHtml("#hudSt", st.join(" · ")); }
        { const rb4 = $("#b4repl"); if (rb4) rb4.style.display = S.pumpBurnt ? "" : "none"; }
        if (t4 && S.detOpen) {
          const q4 = ltInfo(L.L), d1110 = PLCo().io.D[1110], E = endClp();
          const h4 = `
        <tr><td><b>CLP</b></td><td colspan="2">${E.nome}</td></tr>
        <tr><td><b>Nível padrão (real)</b></td><td>${fmt(q4.cmReal)} cm</td><td>referência</td></tr>
        <tr><td><b>LT-101 (lido)</b></td><td>${fmt(q4.cm)} cm · ${fmt(q4.kPa, 2)} kPa</td><td>${fmt(q4.mA, 2)} mA · ${regTxt(E.nivel, d1110)} · erro ${ltErro()}</td></tr>
        <tr><td><b>Setpoint${E.spN ? " (" + E.spN + ")" : ""}</b></td><td>${L.spN} % · ${fmt(LVL_CM * L.spN / 100, 0)} cm</td><td>${regTxt(E.spN, PLCo().io.D[201])}</td></tr>
        <tr><td><b>Rotação da bomba</b></td><td>${pumpPct()} %</td><td>${regTxt(E.ref, PLCo().io.D[1116] || 0)}</td></tr>
        <tr><td><b>VY-01</b></td><td colspan="2">${L.vy ? "aberta (bobina energizada)" : "fechada"}</td></tr>
        <tr><td><b>Bomba</b></td><td colspan="2">${fmt(S.pumpT || 25, 0)} °C ${S.blocked ? "<span class='al'>REGISTRO FECHADO</span>" : ""}${S.thermalTrip ? " <span class='al'>RELÉ TÉRMICO</span>" : ""}${S.pumpBurnt ? " <span class='al'>QUEIMADA</span>" : ""}</td></tr>
        <tr><td><b>LSH-101</b></td><td colspan="2">${floatTxt("LSH", !!PL.X[1], L.trip || PL.X[1])}</td></tr>
        <tr><td><b>LSL-101</b></td><td colspan="2">${floatTxt("LSL", !PL.X[0], PL.X[0])}</td></tr>`;
          if (t4._last !== h4) { t4._last = h4; t4.innerHTML = h4; }
        }
      }
      lab("VY-01", L.vy ? "aberta" : "fechada");
      lab("LSH-101", S.force.LSH != null ? "FORÇADA " + (S.force.LSH ? "▲" : "▼") : (L.trip || PL.X[1] ? "ATUOU" : "OK"), S.force.LSH != null || L.trip || PL.X[1]);
      lab("LSL-101", S.force.LSL != null ? "FORÇADA " + (S.force.LSL ? "▲" : "▼") : (PL.X[0] ? "ALARME" : "OK"), S.force.LSL != null || PL.X[0]);
      drawPlc();
    }
    if (visChanged) syncLabelVis();
    renderClp();
  }
  function replaceHeater() {
    if (!S.burnt) { tip("A resistência está <b>boa</b>: não precisa substituir.", ""); return; }
    const P = S.proc;
    if (P.cmdOn) { tip("Antes de trocar, <b>desenergize a resistência</b>: seletora em DESL (ou emergência acionada) e relé não colado.", "bad"); return; }
    S.burnt = false; S.smokeT = 0; P.Th = P.T; P.burnT = 0;
    tip("<b>Resistência nova instalada.</b> Confira se há água cobrindo ela antes de ligar de novo.", "ok"); updateReadings();
  }
  function stepProc(dt) {
    const P = S.proc;
    if (S.espelho && S.espelho.T != null) P.T = S.espelho.T;   // grupo ligado ao telão: a temperatura acompanha a bancada do professor
    const wired = !!window.__ttWired;
    const PL = window.PLC, clp = !!(PL && PL.run);
    let ctrl = false;
    if (!clp && window.MD) ctrl = MD.heat(P);
    else if (!clp && P.run && wired) { const e = P.sp - P.T; ctrl = e > 1 ? true : e < -1 ? false : P.ctrl; }
    P.ctrl = ctrl;
    if (S.force.TSH === true) P.trip = "tsh"; else if (S.force.TSH === false) { if (P.trip === "tsh") P.trip = false; } else if (!P.trip && P.T >= P.lim) P.trip = "tsh";
    if (clp && P.trip && S.force.TSH !== true && P.T <= P.lim - 5 && P.P <= P.plim - 0.15) P.trip = false; // rearme automático no comando pelo CLP
    const cmd = !S.ui.emerg && (clp ? PL.io.Y[4] : (P.run && ctrl));
    P.cmdOn = !P.trip && (P.stuck || cmd);   // comando de aquecimento energizado (mesmo com a resistência queimada)
    P.heat = P.cmdOn && !S.burnt;
    // água: menos água esquenta mais depressa; a 100 °C ferve (não passa disso) e evapora devagar
    const Lw = S.lvl ? S.lvl.L : 40, sub = Lw > 16;   // resistência coberta pela água
    const rate = P.heat && sub ? 1.6 * 40 / Math.max(Lw, 8) * clamp((P.Th - P.T) / 35, 0, 1) : 0;   // vai diminuindo ao se aproximar da temperatura da resistência (200 °C)
    P.T += (rate - 0.01 * (P.T - 25)) * dt;
    if (P.T > 200) P.T = 200;
    if (P.heat && sub && P.T >= 98 && S.lvl) S.lvl.L = Math.max(0, S.lvl.L - 0.25 * dt * clamp((P.T - 95) / 10, 0, 1));   // acima de ~100 °C: fervura e evaporação
    // elemento da resistência (máx. 200 °C): seca = sobe rápido e queima; molhada acompanha a água
    if (P.heat && !sub) P.Th = Math.min(200, P.Th + 45 * dt);
    else { const tg = P.heat ? Math.min(200, P.T + 35) : (sub ? P.T : 25); P.Th += (tg - P.Th) * Math.min(1, dt * (P.heat ? 1.5 : 0.25)); }
    if (P.heat && !sub && P.Th >= 200) { P.burnT += dt; if (P.burnT > 1.2 && !S.burnt) { S.burnt = true; S.smokeT = 18; P.heat = false; tip("<b>RESISTÊNCIA QUEIMADA!</b> Ela ficou ligada sem água e passou de 200 °C. Desligue o comando e <b>substitua a resistência</b> (botão no painel ou clique nela).", "bad"); } } else P.burnT = 0;
    if (S.burnt) S.smokeT = Math.max(0, (S.smokeT || 0) - dt); else S.smokeT = 0;
    P.smoke = S.burnt ? clamp(S.smokeT / 18, 0, 1) : (P.heat && !sub ? clamp((P.Th - 110) / 90, 0, 1) * 0.6 : 0);   // resistência seca esquentando ou queimada: solta fumaça
    P.boil = sub ? Math.max(clamp((P.Th - 95) / 45, 0, 1), clamp((P.T - 90) / 10, 0, 1) * 0.85) * (P.heat ? 1 : 0.35) : 0;   // intensidade das bolhas na resistência
    P.P = Math.max(0, (P.T - 25) * 0.035);
    // cor pela temperatura do elemento (60 → 200 °C); queimada = preta
    { const g = S.burnt ? 0 : clamp((P.Th - 60) / 140, 0, 1); S.tzGlow = g;
      if (S.burnt) { S.tzLamp.color.setHex(0x1c1816); S.tzLamp.emissive.setHex(0x000000); S.tzLamp.emissiveIntensity = 0; }
      else { S.tzLamp.color.setRGB(0.55 + 0.45 * g, 0.57 - 0.45 * g, 0.6 - 0.55 * g); S.tzLamp.emissive.setRGB(1, 0.1 + 0.55 * g * g, 0.02 + 0.4 * g * g * g); S.tzLamp.emissiveIntensity = 7 * g; }
      if (S.tzLight) S.tzLight.intensity = 3.6 * g; }
    if (S.tshLamp) { S.tshLamp.emissive.setHex(P.trip === "tsh" ? 0xE0503C : 0x1a6b3a); S.tshLamp.emissiveIntensity = P.trip === "tsh" ? 5 : 0.6; }
  }
  // IHM da porta do quadro: páginas Processo (F1), Nível (F2), Temperatura (F3), Controle (F4) e Alarmes (F5). Desenho em 480x288 sobre o canvas em dobro.
  const HMI_PG = ["PROCESSO", "NÍVEL", "TEMPER.", "CONTROLE", "ALARMES"];
  function hmiToque(hit) {
    const h = S.hmi; if (!h) return;
    const ir = p => { h.page = p; if (S.hmiModel) S.hmiModel.marcarTecla(p); drawHmi(true); };
    if (!hit || !hit.point || !S.hmiModel) return ir((h.page + 1) % HMI_PG.length);
    const q = S.hmiModel.objeto.worldToLocal(hit.point.clone());   // metros do modelo: tela de 157,6 × 87 mm
    const x = (q.x - 0.00103 + 0.0788) / 0.1576 * 480, y = (0.084 + 0.0435 - q.y) / 0.087 * 288;
    if (Math.abs(q.y - 0.019) < 0.01) { const f = Math.round((q.x / 0.0005132 + 233.5 - 101) / 38.75); if (f >= 0 && f < HMI_PG.length) return ir(f); }   // teclas F1 a F5
    const b = (h.botoes || []).find(b => x >= b.x && x <= b.x + b.w && y >= b.y - 4 && y <= b.y + b.h + 4);
    if (b) { b.fn(); drawHmi(true); return; }
    if (x < 0 || x > 480 || y < 0 || y > 288) tip("IHM: toque nas abas da tela ou nas teclas <b>F1 a F5</b> para trocar de página. A vista <b>IHM</b> aproxima a câmera.", "");
  }
  function drawHmi(force) {
    const h = S.hmi; if (!h) return; const now = performance.now(); if (!force && now - h.ts < 250) return;
    const L = S.lvl, P = S.proc, o = S.outs || {}, emerg = !!(S.ui && S.ui.emerg);
    const lvl = L ? clamp(L.L, 0, 100) : 0, T0 = P ? P.T : 25, sp = P ? P.sp : 60, wired = !!window.__ttWired, pv = P ? (wired ? Tm(P) : null) : null, blink = Math.floor(now / 500) % 2 === 0;
    const alarms = [];
    if (emerg) alarms.push("EMERGÊNCIA ACIONADA"); if (P && P.trip === "tsh") alarms.push("TSH-104 ATUOU (" + P.lim + " °C)"); if (S.burnt) alarms.push("RESISTÊNCIA QUEIMADA"); if (S.pumpBurnt) alarms.push("BOMBA QUEIMADA"); if (S.thermalTrip) alarms.push("RELÉ TÉRMICO ATUOU"); if (L && L.trip) alarms.push("LSH-101 ATUOU"); if (P && !wired) alarms.push("FALHA TT-104");
    h.ts = now;
    h.log = h.log || []; h.ativos = h.ativos || [];
    for (const al of alarms) if (!h.ativos.includes(al)) { h.log.unshift({ hora: new Date().toLocaleTimeString("pt-BR"), txt: al }); h.log.length = Math.min(h.log.length, 20); }
    h.ativos = alarms.slice();
    const g = h.c.getContext("2d"), W = 480, H = 288;
    g.setTransform(h.c.width / W, 0, 0, h.c.height / H, 0, 0);
    const rr = (x, y, w, hh, r, fill, stroke) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); } };
    const txt = (s, x, y, size, col, al = "left", bold = true) => { g.font = (bold ? "bold " : "") + size + "px Arial"; g.fillStyle = col; g.textAlign = al; g.textBaseline = "middle"; g.fillText(s, x, y); };
    h.botoes = [];
    const botao = (x, y, w, hh, rot, on, fn, size = 12) => { rr(x, y, w, hh, 4, on ? "#E87722" : "#26384A", on ? "#FFB070" : "#3D5670"); txt(rot, x + w / 2, y + hh / 2 + 1, size, on ? "#fff" : "#CFE3F5", "center"); h.botoes.push({ x, y, w, h: hh, fn }); };
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#14202C"); bg.addColorStop(1, "#0B121A"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = "#1E3A5F"; g.fillRect(0, 0, W, 30); g.fillStyle = "#E87722"; g.fillRect(0, 30, W, 2);
    txt(["VISÃO GERAL DO PROCESSO", "TENDÊNCIA DO NÍVEL", "TENDÊNCIA DA TEMPERATURA", "CONTROLE DE NÍVEL", "ALARMES"][h.page], 10, 15, 14, "#FFFFFF");
    txt(new Date().toLocaleTimeString("pt-BR"), W - 10, 15, 14, "#CFE3F5", "right");
    if (alarms.length) { rr(W - 150, 5, 62, 20, 4, blink ? "#D62718" : "#7A1A12"); txt("ALARME", W - 119, 15, 12, "#fff", "center"); }
    HMI_PG.forEach((nm, i) => botao(6 + i * 71, 256, 68, 26, nm, h.page === i, () => { h.page = i; if (S.hmiModel) S.hmiModel.marcarTecla(i); }, 11));
    txt(emerg ? "EMERGÊNCIA" : (window.PLC && PLC.run ? "CLP EM RUN" : "SEM PROGRAMA"), W - 8, 269, 11, emerg ? "#FF6A5A" : "#7FE3A0", "right");
    const trava = travado();
    // gráfico com o mesmo histórico dos gráficos do painel (até 15 min)
    const grafico = (px, py, pw, ph, max, linhas) => {
      rr(px, py, pw, ph, 4, "#0A0F15", "#2D4358");
      for (let i = 0; i <= 4; i++) { const y = py + ph * (1 - i / 4); g.strokeStyle = "#1E2C3A"; g.lineWidth = 1; g.beginPath(); g.moveTo(px, y); g.lineTo(px + pw, y); g.stroke(); txt(String(Math.round(max * i / 4)), px - 5, y, 10, "#9FB4C8", "right"); }
      const t = TR.t, fim = t.length ? t[t.length - 1] : 0;
      for (const [chave, cor, traco] of linhas) {
        const s = TR.s[chave]; if (!s) continue;
        g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip(); g.strokeStyle = cor; g.lineWidth = 2; g.setLineDash(traco ? [6, 4] : []); g.beginPath();
        let aberto = false;
        for (let i = 0; i < t.length; i++) { const v = s[i]; if (v == null || fim - t[i] > h.win) { aberto = false; continue; } const x = px + pw * (1 - (fim - t[i]) / h.win), y = py + ph * (1 - clamp(v / max, 0, 1)); aberto ? g.lineTo(x, y) : g.moveTo(x, y); aberto = true; }
        g.stroke(); g.restore();
      }
    };
    const janelas = () => [[60, "1 min"], [300, "5 min"], [900, "15 min"]].forEach(([s, r], i) => botao(300 + i * 58, 229, 54, 21, r, h.win === s, () => { h.win = s; }, 11));
    const passo = (x, y, rot, fn) => botao(x, y, 46, 28, rot, false, () => { if (trava) return tip("🔒 <b>Modo teste</b>: o setpoint é do professor, no telão.", ""); fn(); renderHud(); }, 14);
    if (h.page === 0) {
      // tanque
      const tx = 22, ty = 50, tw = 120, th = 168;
      const k = clamp((T0 - 25) / 75, 0, 1), wc = `rgb(${Math.round(46 + 170 * k)},${Math.round(134 - 40 * k)},${Math.round(214 - 150 * k)})`;
      rr(tx, ty, tw, th, 6, "#0A0F15", null);
      g.save(); rr(tx, ty, tw, th, 6); g.clip(); g.fillStyle = wc; const wh = th * lvl / 100; g.fillRect(tx, ty + th - wh, tw, wh); g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(tx, ty + th - wh, tw, 2);
      g.strokeStyle = o.res ? "#FF9A3C" : "#6A7682"; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 8; i++) { const x = tx + 18 + i * 10.5, y = ty + th - 14 - (i % 2 ? 10 : 0); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.restore();
      rr(tx, ty, tw, th, 6, null, "#9FB4C8");
      for (const [pc, nm, on] of [[83, "LSH", lvl >= 83], [17, "LSL", lvl >= 17]]) { const y = ty + th * (1 - pc / 100); g.strokeStyle = "rgba(255,255,255,0.35)"; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(tx, y); g.lineTo(tx + tw, y); g.stroke(); g.setLineDash([]);
        g.beginPath(); g.arc(tx + tw + 12, y, 6, 0, 7); g.fillStyle = nm === "LSH" ? (on ? "#FF5A4A" : "#46515C") : (on ? "#4CD27A" : "#E0A21F"); g.fill(); txt(nm, tx + tw + 22, y, 11, "#9FB4C8"); }
      txt(Math.round(lvl) + " %", tx + tw / 2, ty + th / 2 - 8, 26, "#fff", "center");
      txt("NÍVEL", tx + tw / 2, ty + th / 2 + 14, 11, "#CFE3F5", "center");
      // bomba e válvula de entrada, dreno
      const flow = !!(o.pump && o.vy);
      g.strokeStyle = flow ? "#3FA0F0" : "#46515C"; g.lineWidth = 6; g.beginPath(); g.moveTo(tx + tw + 70, ty + 50); g.lineTo(tx + tw, ty + 50); g.stroke();
      g.beginPath(); g.arc(tx + tw + 88, ty + 50, 17, 0, 7); g.fillStyle = o.pump ? "#2EBE62" : "#3A4652"; g.fill(); g.strokeStyle = "#CFE3F5"; g.lineWidth = 2; g.stroke(); txt("B", tx + tw + 88, ty + 50, 17, "#fff", "center");
      rr(tx + tw + 36, ty + 43, 14, 14, 3, o.vy ? "#2EBE62" : "#7A3A33");
      g.strokeStyle = L && L.drain ? "#3FA0F0" : "#46515C"; g.lineWidth = 6; g.beginPath(); g.moveTo(tx + tw, ty + th - 12); g.lineTo(tx + tw + 70, ty + th - 12); g.stroke();
      txt("DRENO " + (L && L.drain ? "ABERTO" : "FECHADO"), tx + tw + 12, ty + th + 2, 10, "#9FB4C8");
      // temperatura
      const cx = 268, cw = 202;
      rr(cx, 40, cw, 82, 8, "#101A25", "#2D4358"); txt("TT-104  TEMPERATURA", cx + 10, 54, 11, "#9FB4C8");
      txt(pv == null ? "---" : fmt(pv) + " °C", cx + 12, 90, 38, pv != null && pv > sp + 2 ? "#FF8A5A" : "#7FF0A8");
      txt("SP " + fmt(sp, 0) + " °C", cx + cw - 12, 104, 14, "#FFC070", "right");
      rr(cx + 10, 108, cw - 20, 6, 3, "#26384A"); const bw = (cw - 20); rr(cx + 10, 108, Math.max(4, bw * clamp((pv == null ? 0 : pv) / 200, 0, 1)), 6, 3, "#E87722"); g.fillStyle = "#FFFFFF"; g.fillRect(cx + 10 + bw * clamp(sp / 200, 0, 1) - 1, 104, 2, 14);
      // nível
      const q = ltInfo(L ? L.L : 0);
      rr(cx, 130, cw, 52, 8, "#101A25", "#2D4358"); txt("LT-101  NÍVEL", cx + 10, 144, 11, "#9FB4C8");
      txt(fmt(q.cm) + " cm", cx + 12, 166, 22, "#8FD0FF"); txt(fmt(q.mA, 1) + " mA", cx + cw - 12, 166, 14, "#CFE3F5", "right");
      // estado das saídas
      [["BOMBA", o.pump], ["VY-01", o.vy], ["RESIST.", o.res]].forEach(([nm, on], i) => { const x = cx + i * 68; rr(x, 190, 64, 22, 11, "#101A25", "#2D4358"); g.beginPath(); g.arc(x + 12, 201, 5, 0, 7); g.fillStyle = on ? "#4CF08A" : "#46515C"; g.fill(); txt(nm, x + 21, 201, 11, on ? "#fff" : "#7F8E9C"); });
      // alarme
      const a0 = alarms[0]; rr(cx, 220, cw, 28, 6, a0 ? (blink ? "#B3281A" : "#6E1A12") : "#10301E", a0 ? "#FF6A5A" : "#2D7A4A"); txt(a0 || "SEM ALARMES", cx + cw / 2, 234, 13, "#fff", "center");
    } else if (h.page === 1) {
      grafico(36, 62, 432, 160, 100, [["rot", "#5FD08A"], ["spN", "#F2F5F8", true], ["pvN", "#4FA8E8"]]);
      txt("— NÍVEL " + Math.round(lvl) + " %", 36, 47, 12, "#4FA8E8"); txt("- - SP " + (L ? L.spN : 0) + " %", 160, 47, 12, "#F2F5F8"); txt("— BOMBA " + pumpPct() + " %", 272, 47, 12, "#5FD08A");
      txt("SETPOINT", 36, 240, 11, "#9FB4C8");
      passo(100, 226, "− 5", () => { if (L) L.spN = clamp(L.spN - 5, 0, 100); }); passo(150, 226, "+ 5", () => { if (L) L.spN = clamp(L.spN + 5, 0, 100); });
      janelas();
    } else if (h.page === 2) {
      grafico(36, 62, 432, 160, 200, [["spT", "#F2F5F8", true], ["pvT", "#F59A3C"]]);
      txt("— TEMPERATURA " + (pv == null ? "---" : fmt(pv) + " °C"), 36, 47, 12, "#F59A3C"); txt("- - SP " + fmt(sp, 0) + " °C", 236, 47, 12, "#F2F5F8"); txt(o.res ? "RESISTÊNCIA LIGADA" : "resistência desligada", 468, 47, 11, o.res ? "#FF9A3C" : "#9FB4C8", "right");
      txt("SETPOINT", 36, 240, 11, "#9FB4C8");
      passo(100, 226, "− 5", () => { if (P) P.sp = clamp(P.sp - 5, 30, 200); }); passo(150, 226, "+ 5", () => { if (P) P.sp = clamp(P.sp + 5, 30, 200); });
      janelas();
    } else if (h.page === 3) {
      const E = endClp(), spN = L ? L.spN : 0, erro = spN - lvl, rot = pumpPct();
      const barra = (x, nome, v, cor, txtV, reg) => { rr(x, 58, 46, 130, 5, "#0A0F15", "#2D4358"); const hh = 126 * clamp(v / 100, 0, 1); g.fillStyle = cor; g.fillRect(x + 2, 186 - hh, 42, hh); txt(nome, x + 23, 47, 12, "#9FB4C8", "center"); txt(txtV, x + 23, 202, 14, "#fff", "center"); txt(reg || "—", x + 23, 217, 10, "#7F95AA", "center"); };
      barra(18, "SP", spN, "#C9D3DE", spN + " %", E.spN);
      barra(78, "PV", lvl, "#4FA8E8", Math.round(lvl) + " %", E.nivel);
      barra(138, "SAÍDA", rot, "#5FD08A", rot + " %", E.ref);
      rr(204, 40, 264, 180, 8, "#101A25", "#2D4358");
      const gz = window.ISP && ISP.ganhos;
      [["CLP", E.nome], ["Comando", window.ISP && ISP.active ? "programa no software do CLP" : window.PLC && PLC.run ? "CLP em RUN" : "sem programa"], ["Erro (SP − PV)", (erro > 0 ? "+" : "") + fmt(erro) + " %"], ["Bomba", (o.pump ? "ligada" : "desligada") + " · " + fmt(L && L.Q || 0) + " L/min"], ["Válvula VY-01", o.vy ? "aberta" : "fechada"], ["Ganho Kp", gz ? fmt(gz.kp, 2) : "no programa"], ["Ti / Td", gz ? fmt(gz.ti) + " s / " + fmt(gz.td) + " s" : "no programa"]]
        .forEach(([k, v], i) => { txt(k, 214, 56 + i * 24, 11, "#9FB4C8", "left", false); txt(v, 458, 56 + i * 24, 12, "#fff", "right"); });
      txt("SETPOINT", 18, 240, 11, "#9FB4C8");
      passo(82, 226, "− 5", () => { if (L) L.spN = clamp(L.spN - 5, 0, 100); }); passo(132, 226, "+ 5", () => { if (L) L.spN = clamp(L.spN + 5, 0, 100); });
    } else {
      txt("ATIVOS", 14, 45, 12, "#9FB4C8");
      if (!alarms.length) { rr(12, 54, 456, 28, 6, "#10301E", "#2D7A4A"); txt("SEM ALARMES ATIVOS", 240, 68, 13, "#fff", "center"); }
      alarms.slice(0, 3).forEach((al, i) => { rr(12, 54 + i * 32, 456, 28, 6, blink ? "#B3281A" : "#6E1A12", "#FF6A5A"); txt(al, 240, 68 + i * 32, 13, "#fff", "center"); });
      txt("HISTÓRICO (mais recente primeiro)", 14, 158, 12, "#9FB4C8");
      if (!h.log.length) txt("nenhuma ocorrência", 14, 178, 12, "#7F95AA", "left", false);
      h.log.slice(0, 5).forEach((r, i) => { txt(r.hora, 14, 176 + i * 15, 11, "#FFC070"); txt(r.txt, 90, 176 + i * 15, 11, "#fff", "left", false); });
    }
    h.tex.needsUpdate = true;
  }
  // sinaleiros e animação da porta/botões
  function updateDoor(PL) {
    const L = S.lvl, P = S.proc, blink = Math.floor(performance.now() / 350) % 2 === 0;
    const on = [L.pumpOn && !S.ui.emerg, L.trip || PL.io.X[1], PL.io.X[0], !!(P && P.heat), S.ui.emerg ? blink : !!(P && P.trip)];
    if (S.doorLamps) S.doorLamps.forEach((m, i) => { const u = m.userData, a = on[i]; m.emissiveIntensity = a ? 3.2 : 0.05; m.color.copy(a ? u.cOn : u.cOff); u.hm.opacity += ((a ? 0.85 : 0) - u.hm.opacity) * 0.35; });
    drawHmi();
    if (S.selRes) S.selRes.rotation.z = S.ui.selRes ? -0.6 : 0.6;
    if (S.drainLever) S.drainLever.rotation.y += ((L.drain ? 0 : Math.PI / 2) - S.drainLever.rotation.y) * 0.25;
  }
  // clicar no sensor: automático → forçado atuado → forçado livre → automático
  const FKEY = { "LSH-101": "LSH", "LSL-101": "LSL", "TSH-104": "TSH" };
  function cycleForce(tag) {
    const k = FKEY[tag], cur = S.force[k]; S.force[k] = cur == null ? true : cur === true ? false : null;
    const v = S.force[k], fl = k !== "TSH";
    const txt = v == null ? "volta ao <b>automático</b> (segue a água)" : fl ? (v ? "<b>FORÇADA para cima</b> (água acima do ponto: contato fechado)" : "<b>FORÇADA para baixo</b> (água abaixo do ponto)") : (v ? "<b>FORÇADO atuado</b> (temperatura alta, contato do termostato aberto)" : "<b>FORÇADO livre</b> (nunca atua, mesmo quente)");
    tip("<b>" + tag + "</b> " + txt + ". Clique de novo para trocar.", v == null ? "" : "bad");
    updateReadings();
  }
  function releaseForce() { S.force.LSL = S.force.LSH = S.force.TSH = null; }
  function stepLevel(dt) {
    const L = S.lvl, PL = PLCo();
    if (S.espelho && S.espelho.L != null) L.L = S.espelho.L;   // grupo ligado ao telão: o nível acompanha a bancada do professor
    let pumpCmd, vyCmd;
    if (PL.run) {
      pumpCmd = PL.io.Y[0]; vyCmd = PL.io.Y[1]; L.trip = false; L.pump = false;
      if (PL.io.X[1] && pumpCmd && !L.lshMsg) { L.lshMsg = true; tip("<b>LSH-101 atuado (X1 = 1)</b>, mas a bomba continua ligada: o programa não usa o X1 para proteger. Coloque um contato NF de X1 na rede do Y0.", "bad"); }
      if (!PL.io.X[1]) L.lshMsg = false;
    } else {
      if (window.MD) { MD.emerg = S.ui.emerg; MD.level(L, PL.io, dt); }
      else if (L.L >= 83 && L.pump) { L.trip = true; L.pump = false; renderHud(); tip("<b>LSH-101 atuou!</b> Nível alto: a chave desligou a bomba e a VY-01 fechou. É intertravamento: protege contra transbordar.", "bad"); }
      pumpCmd = L.pump; vyCmd = L.pump;
      // no comando local, a VY-01 também abre quando o motor gira pelo inversor (partida pela tecla verde da IHM)
      if (window.DRV && window.DRV.sel !== "direta" && (L.motorN || 0) > 0.03 && !L.trip) vyCmd = true;
    }
    if (pumpCmd && !vyCmd) { if (!L.deadMsg) { L.deadMsg = true; tip("Bomba ligada (Y0) com a <b>VY-01 fechada</b> (Y1 = 0): não há vazão. Ligue o Y1 junto com o Y0.", "bad"); } } else L.deadMsg = false;
    if (S.aaTest) { pumpCmd = true; vyCmd = true; L.trip = false; }   // ensaio do auto ajuste
    if (S.thermalTrip || S.pumpBurnt) { pumpCmd = false; vyCmd = false; if (window.MD) MD.k1 = false; }
    if (S.ui.emerg) { pumpCmd = false; vyCmd = false; if (window.MD) MD.k1 = false; }
    S.outs = { pump: !!pumpCmd, vy: !!vyCmd, res: !!(S.proc && S.proc.heat) && !S.ui.emerg };   // saídas do CLP representadas na gaveta CLP
    L.fv = 100;   // válvula manual do processo sempre aberta: a vazão varia só pela rotação da bomba
    L.vy = vyCmd;
    // DIRETA = contator K1 (60 Hz na hora) · INVERSOR = rotação vem do CF-500 (stepDrive)
    const dsel = window.DRV ? window.DRV.sel : "direta", inv = dsel !== "direta";
    if (!inv) { const al = pumpCmd ? 1 : 0, n0 = L.motorN || 0; L.motorN = Math.abs(al - n0) < 0.01 ? al : n0 + (al - n0) * Math.min(1, dt * 1.6); L.motorDir = 1; }   // partida direta: o rotor ganha velocidade em ~2 s (inércia), sem pular de 0 a 100 %
    L.pumpOn = (L.motorN || 0) > 0.03;
    if (S.pumpBurnt) { L.motorN = 0; L.pumpOn = false; }
    const blocked = !!(S.valves && S.valves.some(x => !x.open)); S.blocked = blocked;
    const nEff = clamp(L.motorN || 0, 0, 1.25) * (L.motorDir < 0 ? 0.25 : 1);   // vazão ∝ rotação (lei de afinidade); ao contrário, a centrífuga entrega pouco
    L.Q = vyCmd && L.pumpOn && !blocked ? 16 * L.fv / 100 * nEff : 0;   // bomba: 16 L/min no máximo (80 % da vazão máxima do dreno, 20 L/min): com o dreno 100 % aberto ela nunca alcança 80 % de nível (fica em ~64 %); com o dreno em 80 % ou menos ela alcança, devagar
    // vazão real nunca é uma reta: ondulação pequena (~±0,5 %) em torno do valor, como turbulência e pulsação da bomba
    L.qn = (L.qn || 0) + ((Math.random() * 2 - 1) - (L.qn || 0)) * Math.min(1, dt * 3);
    L.qd = (L.qd || 0) + ((Math.random() * 2 - 1) - (L.qd || 0)) * Math.min(1, dt * 0.35);   // deriva lenta da vazão (~±1,5 %; total com a ondulação ~±2 %): bomba e tubulação nunca entregam exatamente o mesmo valor
    if (L.Q > 0) L.Q = Math.max(0, L.Q * (1 + 0.033 * L.qn + 0.36 * L.qd + 0.002 * Math.sin(performance.now() / 1000 * 2.3)));
    L.nzf = (L.nzf || 0) + ((Math.random() * 2 - 1) * 0.16 - (L.nzf || 0)) * Math.min(1, dt * 2.5);   // ruído fino de medição do LT-101 (~±0,1 cm)
    L.nzs = (L.nzs || 0) + ((Math.random() * 2 - 1) - (L.nzs || 0)) * Math.min(1, dt * 0.18);   // ondulação lenta da superfície (marolas): a leitura passeia alguns % em volta do valor
    L.nz = L.nzf + 14 * L.nzs;
    // bomba com registro fechado: gira sem vazão e sobreaquece; no inversor dispara falha de sobrecarga, na partida direta atua o relé térmico
    if (L.pumpOn && blocked) S.pumpT += 1.1 * nEff * dt; else S.pumpT += (25 - S.pumpT) * Math.min(1, 0.025 * dt);
    if (S.pumpT >= 70 && !S.pumpWarn) { S.pumpWarn = true; tip("<b>Bomba sobreaquecendo!</b> Ela está girando com o registro fechado, sem vazão. Abra o registro ou desligue a bomba.", "bad"); } else if (S.pumpT < 55) S.pumpWarn = false;
    if (S.pumpT >= 90) {
      if (inv) { const D0 = window.DRV.list[dsel]; if (L.pumpOn && D0 && !D0.faulted && D0.trip) { D0.trip(); S.pumpBurnt = true; S.pumpSmokeT = 20; tip("<b>Falha no inversor " + window.DRV.names[dsel] + "!</b> Sobrecarga: a <b>bomba queimou</b> por trabalhar com o registro fechado (sem vazão, sem refrigeração). Abra o registro, <b>substitua a bomba</b> e resete a falha no inversor.", "bad"); } }
      else if (pumpCmd && !S.thermalTrip) { S.thermalTrip = true; S.pumpBurnt = true; S.pumpSmokeT = 20; tip("<b>Relé térmico atuou e a bomba queimou!</b> Ela trabalhou com o registro fechado, sem vazão e sem refrigeração. Abra o registro e <b>substitua a bomba</b>.", "bad"); }
    }
    if (S.pumpT < 50) S.thermalTrip = false;
    // dreno: até 20 L/min (100 % aberto, tanque cheio), cai com √nível. A bomba a 100 % dá 30 L/min = 1,5× o dreno máximo:
    // qualquer setpoint é alcançável com qualquer abertura, com folga para o PID (antes o dreno ia a 60 L/min e, aberto acima de 50 %, o nível empacava abaixo do setpoint)
    // dreno: a saída nunca é fixa (entupimento parcial, ar na tubulação) e leva alguns segundos para estabilizar quando a abertura ou o nível mudam
    L.dd = (L.dd || 0) + ((Math.random() * 2 - 1) - (L.dd || 0)) * Math.min(1, dt * 0.2);
    const outAlvo = (L.drain ? 20 * clamp(L.drainPct, 0, 100) / 100 : 0) * Math.sqrt(Math.max(L.L, 0) / 100) * (1 + 0.2 * L.dd);   // dreno fechado = sem saída
    L.outL = (L.outL == null ? outAlvo : L.outL) + (outAlvo - (L.outL == null ? outAlvo : L.outL)) * Math.min(1, dt / 5 / 4);
    const out = Math.max(0, L.outL);
    // física da bancada (vale para qualquer CLP): a água leva ~2,5 s (tempo real) para percorrer a tubulação até o tanque (atraso) e a vazão sobe/desce com inércia (~2 s); o dt de stepLevel vem multiplicado por 5, por isso dt/5; por isso um controle agressivo passa do ponto e oscila
    { const agora = performance.now(); L.qlag = (L.qlag == null ? L.Q : L.qlag) + (L.Q - (L.qlag == null ? L.Q : L.qlag)) * Math.min(1, dt / 5 / 2); (L.qbuf = L.qbuf || []).push({ t: agora, q: L.qlag }); while (L.qbuf.length > 1 && L.qbuf[1].t <= agora - 2500) L.qbuf.shift(); L.Qd = L.qbuf[0].q; }
    L.L = clamp(L.L + (L.Qd - out) / 60 / 300 * 100 * dt * 6, 0, 100);   // ×6: tempo acelerado (bomba a 100 % enche de 0 a 100 % em ~100 s)
    if (L.L >= 99.5 && L.Q > 0) { if (!L.overMsg) { L.overMsg = true; tip("<b>Transbordou!</b> O tanque de acrílico encheu até a borda. Nada desligou a bomba: use o LSH-101 (X1, contato NF) como proteção no programa.", "bad"); } } else if (L.L < 95) L.overMsg = false;
    setWater(L.L);
    S.pumpLamp.emissive.setHex(L.pumpOn ? 0x2EE07A : 0); S.pumpLamp.emissiveIntensity = L.pumpOn ? 3 : 0;
    const k1 = pumpCmd && !inv; S.k1Lamp.emissive.setHex(k1 ? 0x2EE07A : 0); S.k1Lamp.emissiveIntensity = k1 ? 3 : 0;
    const coils = S.coilLamps || {}, setCoil = (tag, on) => { const m = coils[tag]; if (m) { m.emissive.setHex(on ? 0x2EE07A : 0); m.emissiveIntensity = on ? 3 : 0; } };
    setCoil("KA1 · BOMBA", PL.run && dsel === "direta" && pumpCmd);
    setCoil("KA2 · RES", PL.run && PL.io.Y[4] && !S.ui.emerg);
    setCoil("K2 · RES", !!S.proc.heat && !S.ui.emerg);
    updateDoor(PL);
    if (S.vyLamp) { S.vyLamp.emissive.setHex(vyCmd ? 0xFFB020 : 0); S.vyLamp.emissiveIntensity = vyCmd ? 3 : 0; }
    if (S.lshLamp) { const on = L.trip || PL.io.X[1]; S.lshLamp.emissive.setHex(on ? 0xE0503C : 0x1a6b3a); S.lshLamp.emissiveIntensity = on ? 5 : 0.6; }
    if (S.lslLamp) { const on = PL.io.X[0]; S.lslLamp.emissive.setHex(on ? 0xE0503C : 0x1a6b3a); S.lslLamp.emissiveIntensity = on ? 5 : 0.6; }
  }

  /* ---------- animações das variáveis ---------- */
  const A = { t: 0, flowDist: 0, pumpW: 0, thermal: false, bubbles: [], steam: [], bubAcc: 0, steamAcc: 0 };
  function texArrow() {
    const c = document.createElement("canvas"); c.width = 64; c.height = 64; const g = c.getContext("2d");
    g.strokeStyle = "rgba(240,130,185,1)"; g.lineWidth = 9; // setas na cor do fluido (rosa) g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(14, 46); g.lineTo(32, 22); g.lineTo(50, 46); g.stroke();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function texStreak() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 32; const g = c.getContext("2d");
    g.fillStyle = "rgba(255,255,255,0.8)"; g.fillRect(0, 0, 128, 32); // base neutra: a cor vem do material (fluido rosa)
    for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(255,255,255," + (0.2 + Math.random() * 0.6) + ")"; g.fillRect(Math.random() * 128, Math.random() * 32, 6 + Math.random() * 20, 1 + Math.random() * 2); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function texPuff() {
    const c = document.createElement("canvas"); c.width = 64; c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.5, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function flowSleeves(parent, runs, r) {
    const list = [], R = r * 3.2, base = texArrow();
    for (const pts of runs) {
      const n = pts.length, dirs = [];
      for (let i = 0; i < n - 1; i++) dirs.push(new T.Vector3().subVectors(pts[i + 1], pts[i]).normalize());
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i].clone(), b = pts[i + 1].clone();
        if (i > 0) a.addScaledVector(dirs[i], R);
        if (i < n - 2) b.addScaledVector(dirs[i], -R);
        const len = a.distanceTo(b); if (len < 0.03) continue;
        const tex = base.clone(); tex.needsUpdate = true; tex.repeat.set(3, len / 0.11);
        const m = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
        const o = mesh(new T.CylinderGeometry(r * 1.2, r * 1.2, len, 18, 1, true), m, false, false);
        o.position.copy(a).addScaledVector(new T.Vector3().subVectors(b, a), 0.5); orientY(o, new T.Vector3().subVectors(b, a));
        o.renderOrder = 3; o.visible = false; parent.add(o); list.push({ o, tex, m });
      }
    }
    return list;
  }
  function initAnims(root) {
    // superfície da água (malha com ondas)
    const sg = new T.PlaneGeometry(0.636, 0.536, 36, 30).rotateX(-Math.PI / 2);
    A.surfBase = sg.attributes.position.array.slice();
    A.surf = mesh(sg, new T.MeshStandardMaterial({ color: 0xD4639A, transparent: true, opacity: 0.34, roughness: 0.04, metalness: 0.2, depthWrite: false, side: T.DoubleSide }), false, false);
    A.surf.renderOrder = 4; S.ac.add(A.surf);
    // jato de entrada
    A.jetTex = texStreak(); A.jetMat = new T.MeshStandardMaterial({ map: A.jetTex, color: 0xE07FAD, transparent: true, opacity: 0.88, roughness: 0.1, depthWrite: false });
    A.jet = null; A.jetKey = ""; A.jetAnchorY = null; A.jetP = []; A.jetAcc = 0;
    A.jetMesh = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), new T.MeshStandardMaterial({ color: 0xE07FAD, transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false }), 140);
    A.jetMesh.count = 0; A.jetMesh.renderOrder = 5; A.jetMesh.frustumCulled = false; S.ac.add(A.jetMesh);
    // bolhas
    A.bub = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), new T.MeshStandardMaterial({ color: 0xFFF3FA, transparent: true, opacity: 0.88, roughness: 0.05, emissive: 0x553344, emissiveIntensity: 0.35 }), 420);
    A.bub.count = 0; A.bub.renderOrder = 5; A.bub.frustumCulled = false; S.ac.add(A.bub);   // sem isso a esfera de culling (calculada com poucas bolhas) escondia as bolhas com o zoom perto
    // gotas (respingo do jato, ebulição e dreno): pool fixo de 96, mesma cor das bolhas
    A.drops = []; A.dropAcc = 0; A.dropAcc2 = 0; A.sl = 0; A.prevQ = 0; A.prevDrain = false;
    A.dropMesh = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), new T.MeshStandardMaterial({ color: 0xF8D6E6, transparent: true, opacity: 0.8, roughness: 0.05, depthWrite: false }), 96);
    A.dropMesh.count = 0; A.dropMesh.renderOrder = 6; A.dropMesh.frustumCulled = false; S.ac.add(A.dropMesh);
    // dreno: filete balístico que sai do cano, cai no piso e cai no ralo
    A.drainTex = texStreak(); A.drainMat = new T.MeshStandardMaterial({ map: A.drainTex, color: 0xE07FAD, transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false });
    A.drainG = streamGeo(); A.drain = mesh(A.drainG, A.drainMat, false, false); A.drain.renderOrder = 5; A.drain.frustumCulled = false; A.drain.visible = false; S.ac.add(A.drain);
    S.ac.add(at(mesh(new T.BoxGeometry(0.16, 0.006, 0.32), mat(0x5A6068, 0.6, 0.4), false), v3(0.12, 0.003, 0.52)));
    for (let i = 0; i < 6; i++) S.ac.add(at(mesh(new T.BoxGeometry(0.14, 0.008, 0.008), mat(0x2B2F36), false), v3(0.12, 0.007, 0.39 + i * 0.05)));
    // setas de fluxo na tubulação
    A.suc = flowSleeves(S.bench, [
      [v3(1.7, 0.64, -1.0), v3(1.7, 0.17, -1.0), v3(1.7, 0.17, -0.62), v3(0.72, 0.17, -0.62), v3(0.72, 0.17, -0.95), v3(0.72, 0.7, -0.95), v3(0.9025, 0.7, -0.95), v3(0.9025, 0.49, -0.95)]], 0.026);
    A.dis = flowSleeves(S.bench, [
      [v3(1.02, 0.12, -1.175), v3(1.02, 0.12, -1.25), v3(1.02, 0.45, -1.25), v3(1.02, 0.45, -0.35), v3(1.24, 0.45, -0.35)],
      [v3(1.46, 0.45, -0.35), v3(1.74, 0.45, -0.35)], [v3(1.98, 0.45, -0.35), v3(2.26, 0.45, -0.35)],
      [v3(2.46, 0.45, -0.35), v3(2.75, 0.45, -0.35), v3(2.75, 0.45, -1.0), v3(2.75, 0.62, -1.0)],
      [v3(2.75, 1.175, -1.0), v3(2.75, 1.4, -1.0), v3(2.23, 1.4, -1.0)]], 0.024);
    A.flowAll = [...A.suc, ...A.dis]; A.flowOp = 0;
    // vapor
    const puff = texPuff();
    for (let i = 0; i < 30; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: puff, transparent: true, opacity: 0, depthWrite: false, color: 0x7F8C99 })); sp.visible = false; root.add(sp); A.steam.push({ sp, life: 1 }); }
    A.smoke = [];
    for (let i = 0; i < 80; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: puff, transparent: true, opacity: 0, depthWrite: false, color: 0x22201F })); sp.visible = false; root.add(sp); A.smoke.push({ sp, life: 1 }); }
  }
  const NJS = 28, MJS = 7;
  function streamGeo() {
    const g = new T.BufferGeometry(), n = (NJS + 1) * (MJS + 1), uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i <= NJS; i++) for (let m = 0; m <= MJS; m++) { uv[(i * (MJS + 1) + m) * 2] = i / NJS * 3; uv[(i * (MJS + 1) + m) * 2 + 1] = m / MJS; }
    for (let i = 0; i < NJS; i++) for (let m = 0; m < MJS; m++) { const p0 = i * (MJS + 1) + m, p1 = p0 + 1, p2 = p0 + MJS + 1, p3 = p2 + 1; idx.push(p0, p2, p1, p1, p2, p3); }
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  // filete que sai na horizontal (hx,hz) com velocidade vh e cai sob gravidade; afina, ondula e abre em leque no impacto
  function fillStream(g, o) {
    const P3 = g.attributes.position.array, lx = -o.hz, lz = o.hx;
    for (let i = 0; i <= NJS; i++) {
      const u = i / NJS, tt = o.te * u, px = o.x + o.hx * o.vh * tt, pz = o.z + o.hz * o.vh * tt, py = o.y - 1.6 * tt * tt;
      const w = o.wob * u * Math.sin(u * 13 - o.ph * 0.6), r = o.r0 * (1 - 0.3 * u) * (1 + 0.9 * Math.pow(u, 10)) * (1 + 0.2 * Math.sin(u * 22 - o.ph) * u + 0.1 * Math.sin(u * 9 - o.ph * 0.7));
      let tx = o.hx * o.vh, ty = -3.2 * tt, tz = o.hz * o.vh; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const bx = ty * lz, by = tz * lx - tx * lz, bz = -ty * lx;                      // B = T x L
      for (let m = 0; m <= MJS; m++) { const a = m / MJS * 6.2832, c = Math.cos(a) * r, sn = Math.sin(a) * r, k = (i * (MJS + 1) + m) * 3;
        P3[k] = px + (w + c) * lx + sn * bx; P3[k + 1] = py + sn * by; P3[k + 2] = pz + (w + c) * lz + sn * bz; }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _sc = new T.Vector3(), _p = new T.Vector3(), _v3 = new T.Vector3(), _yUp = new T.Vector3(0, 1, 0);
  const _pumpHotColor = new T.Color(0xD2461C), _pumpCharColor = new T.Color(0x2B2623);
  const _jetPts = []; for (let i = 0; i <= 10; i++) _jetPts.push(new T.Vector3());
  const jetCurve = (q, ty) => {
    const g = 3.2, te = Math.sqrt(2 * Math.max(1.4 - ty, 0.02) / g), vx = Math.min(0.3 + 0.9 * q / 30, 0.5 / te);
    for (let i = 0; i <= 10; i++) {
      const tt = te * i / 10;
      _jetPts[i].set(0.31 - vx * tt, 1.4 - 0.5 * g * tt * tt, 0);
    }
    return _jetPts;
  };
  function stepAnims(dt) {
    A.t += dt; const t = A.t;
    if (S.panelInterior && S.door) { const vis = S.door.open || S.door.ang > 0.03; if (S.panelIntVis !== vis) { S.panelIntVis = vis; for (const o of S.panelInterior) o.visible = vis && visTier(o); if (vis && S.plcDirty) drawPlc(); } }
    for (const vv of (S.valves || [])) vv.lv.rotation.y += ((vv.open ? 0 : Math.PI / 2) - vv.lv.rotation.y) * Math.min(1, dt * 8);
    if (S.pumpMats && ((S.pumpT || 25) > 35.1 || S.pumpBurnt || A.pumpHot)) { const k = clamp(((S.pumpT || 25) - 35) / 55, 0, 1); A.pumpHot = k > 0 || S.pumpBurnt; for (const [m, c0] of S.pumpMats) { m.color.copy(c0).lerp(_pumpHotColor, k); if (S.pumpBurnt) { m.color.copy(_pumpCharColor); m.emissiveIntensity = 0; } else { m.emissive.setRGB(0.9 * k, 0.18 * k, 0.02 * k); m.emissiveIntensity = 0.6 * k; } } }
    { const kp = S.pumpBurnt ? clamp((S.pumpSmokeT || 0) / 20, 0, 1) : ((S.pumpT || 25) > 70 ? clamp(((S.pumpT || 25) - 70) / 20, 0, 1) * 0.6 : 0);
      if (S.pumpBurnt) S.pumpSmokeT = Math.max(0, (S.pumpSmokeT || 0) - dt);
      A.smokeAccP = (A.smokeAccP || 0) + dt * kp * 14;
      while (A.smokeAccP > 1 && S.pumpG) { A.smokeAccP--; const p = A.smoke.find(x => x.life >= 1); if (!p) break; _p.set(0.27 + (Math.random() - 0.5) * 0.1, 0.34, (Math.random() - 0.5) * 0.08); S.pumpG.localToWorld(_p); p.life = 0; p.sp.position.copy(_p); p.vx = (Math.random() - 0.5) * 0.05; p.vz = (Math.random() - 0.5) * 0.05; p.s0 = 0.05 + Math.random() * 0.04; } }
    if (A.qSeen !== qName) {
      A.qSeen = qName;
      if (qName === "baixa") { if (A.surf) { const pa = A.surf.geometry.attributes.position.array; for (let i = 1; i < pa.length; i += 3) pa[i] = 0; A.surf.geometry.attributes.position.needsUpdate = true; A.surf.geometry.computeVertexNormals(); } drawPcScreen(0); }
    }
    A.pcT = (A.pcT || 0) + dt; if (A.pcT > QUAL[qName].pc) { A.pcT = 0; if (S.cam && _p.set(-3.0, 1.4, -3.45).sub(S.cam.position).dot(S.cam.getWorldDirection(_v3)) > 0) drawPcScreen(t); }
    if (S.door) { const tg = S.door.open ? 1.75 : 0; S.door.ang += (tg - S.door.ang) * Math.min(1, dt * 3.5); S.door.hinge.rotation.y = S.door.ang; if (S.updateHmiCable && Math.abs(S.door.ang - (S.hmiAng == null ? -9 : S.hmiAng)) > 0.002) { S.hmiAng = S.door.ang; S.updateHmiCable(); } }
    if (S.conduits) { const condVis = S.showCond !== false && qName !== "baixa"; for (const c of S.conduits) { const v = condVis && (c.always || !!S.installed[c.tag]); if (c.g.visible !== v) c.g.visible = v; } }   // qualidade Baixa: sem os cabos dos eletrodutos (muitos triângulos)
    const L = S.lvl, P = S.proc;
    const Q = ready("ln") ? L.Q : 0, pumpOn = ready("ln") && L.pumpOn;
    const topY = 0.65 + 0.88 * L.L / 100;
    // ---- superfície com ondas e ondulação no ponto de impacto
    const submerged = topY >= 1.38, jetOn = Q > 0.2 && !submerged;
    // A trajetória é ancorada ao nível no início do fluxo; com vazão constante, não acompanha a subida da superfície.
    if (jetOn && A.jetAnchorY == null) A.jetAnchorY = topY;
    if (!jetOn) A.jetAnchorY = null;
    const jpts = jetOn ? jetCurve(Q, topY) : null;
    const ix = submerged ? 0.3 : jpts ? jpts[10].x : 0.17, iz = 0;
    const surfVis = L.L > 0.5;
    A.surf.visible = surfVis;
    if (surfVis) {
      A.surf.position.set(0, topY + 0.002, 0);
      const pos = A.surf.geometry.attributes.position, base = A.surfBase;
      const amp = 0.0015 + 0.005 * Q / 30 + (L.drain ? 0.0015 : 0) + 0.0045 * (S.proc ? S.proc.boil : 0), rip = Q > 0.2 ? 0.007 * (0.4 + Q / 30) : 0;
      const dQ = Math.abs(Q - A.prevQ) / 30 + (!!L.drain !== A.prevDrain ? 0.25 : 0); A.prevQ = Q; A.prevDrain = !!L.drain;
      A.sl = Math.min(1.5, A.sl * Math.exp(-0.55 * dt) + dQ * 1.2);
      const sA = 0.0045 * A.sl + 0.0008 * Q / 30, c1 = Math.cos(t * 5.2), c2 = Math.cos(t * 7.6 + 1), c3 = Math.sin(t * 3.1);
      const wvq = QUAL[qName].wv, doWave = wvq > 0 && ((A.wvN = (A.wvN || 0) + 1) % wvq) === 0;
      if (doWave) {
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3], z = base[i * 3 + 2];
          const d = Math.hypot(x - ix, z - iz);
          pos.array[i * 3 + 1] = amp * (0.5 * Math.sin(x * 23 + t * 2.6) + 0.3 * Math.sin(z * 29 - t * 2.1) + 0.2 * Math.sin((x + z) * 41 + t * 3.7))
            + rip * Math.sin(d * 70 - t * 10) * Math.exp(-d * 9)
            + sA * (Math.cos(x * 4.9) * c1 + 0.6 * Math.cos(z * 5.8) * c2 + 0.4 * Math.sin(x * 9.8) * Math.cos(z * 5.8) * c3);
        }
        pos.needsUpdate = true; A.surf.geometry.computeVertexNormals();
      }
    }
    // ---- jato de entrada
    const dropAdd = (x, y, z, vx, vy, vz, r, kind) => { let d = A.drops.find(q => !q.on); if (!d) { if (A.drops.length >= 96) return; d = {}; A.drops.push(d); } Object.assign(d, { on: true, x, y, z, vx, vy, vz, r, kind }); };
    // microbolhas em suspensão: dão a sensação de líquido diluído/turvo; circulam mais rápido com a vazão
    if (!A.amb) { A.amb = new T.InstancedMesh(new T.SphereGeometry(1, 5, 4), new T.MeshStandardMaterial({ color: 0xF8D6E6, transparent: true, opacity: 0.4, roughness: 0.1, depthWrite: false }), 110); A.amb.renderOrder = 4; A.amb.frustumCulled = false; S.ac.add(A.amb);
      A.ambP = []; for (let i = 0; i < 110; i++) A.ambP.push({ x: (Math.random() - 0.5) * 0.58, y: Math.random(), z: (Math.random() - 0.5) * 0.48, r: 0.0011 + Math.random() * 0.0016, v: 0.008 + Math.random() * 0.022, ph: Math.random() * 6.28 }); }
    { const nA = L.L > 4 ? Math.min(Math.round(110 * qpf()), Math.floor(L.L * 1.6)) : 0, hh = Math.max(0.01, topY - 0.7), fl = 1 + Q / 12 + (L.drain ? 0.5 : 0); let na = 0;
      for (let i = 0; i < nA; i++) { const p = A.ambP[i];
        p.y += p.v * fl * dt / hh; if (p.y > 1) { p.y -= 1; p.x = (Math.random() - 0.5) * 0.58; p.z = (Math.random() - 0.5) * 0.48; }
        p.x += Math.sin(t * 0.7 + p.ph) * 0.012 * fl * dt + (Q > 0.2 ? -0.01 * Q / 30 * dt : 0); p.z += Math.cos(t * 0.6 + p.ph * 1.7) * 0.012 * fl * dt;
        if (p.x < -0.29) p.x = 0.29; else if (p.x > 0.29) p.x = -0.29; if (p.z < -0.24) p.z = 0.24; else if (p.z > 0.24) p.z = -0.24;
        _m4.compose(_p.set(p.x, 0.7 + p.y * hh, p.z), _q.identity(), _sc.set(p.r, p.r, p.r)); A.amb.setMatrixAt(na++, _m4); }
      A.amb.count = na; if (na) A.amb.instanceMatrix.needsUpdate = true; }
    // espuma de bolhas no ponto de impacto (some sozinha): esconde o encontro do filete com a água
    if (!A.foam) { A.foam = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), new T.MeshStandardMaterial({ color: 0xF8D6E6, transparent: true, opacity: 0.6, roughness: 0.05, depthWrite: false }), 90); A.foam.count = 0; A.foam.renderOrder = 6; A.foam.frustumCulled = false; S.ac.add(A.foam); A.foamP = []; A.foamAcc = 0; }
    if (jetOn && L.L > 0.5) { A.foamAcc += dt * qpf() * (18 + 50 * Q / 30); while (A.foamAcc > 1) { A.foamAcc--; let f = A.foamP.find(z => !z.on); if (!f) { if (A.foamP.length >= 90) break; f = {}; A.foamP.push(f); }
      const a = Math.random() * 6.28, d = Math.random() * 0.03 * (0.6 + Q / 30); Object.assign(f, { on: true, x: ix + Math.cos(a) * d, z: iz + Math.sin(a) * d, vx: Math.cos(a) * 0.02, vz: Math.sin(a) * 0.02, life: 0, max: 0.8 + Math.random() * 1.2, r: 0.003 + Math.random() * 0.005 }); } }
    const bo0 = S.proc ? S.proc.boil : 0;
    if (bo0 > 0.15 && L.L > 17) { A.foamAcc2 = (A.foamAcc2 || 0) + dt * qpf() * 70 * bo0; while (A.foamAcc2 > 1) { A.foamAcc2--; let f = A.foamP.find(z => !z.on); if (!f) { if (A.foamP.length >= 90) break; f = {}; A.foamP.push(f); } Object.assign(f, { on: true, x: (Math.random() - 0.5) * 0.14, z: -0.26 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 0.03, vz: (Math.random() - 0.5) * 0.03, life: 0, max: 0.35 + Math.random() * 0.7, r: 0.003 + Math.random() * 0.006 }); } }
    if (S.tzTex) S.tzTex.offset.x -= dt * (0.15 + 1.6 * (S.tzGlow || 0));
    let nf = 0;
    for (const f of A.foamP) { if (!f.on) continue; f.life += dt; if (f.life >= f.max || topY >= 1.38) { f.on = false; continue; }
      f.x = Math.max(-0.3, Math.min(0.3, f.x + f.vx * dt)); f.z = Math.max(-0.25, Math.min(0.25, f.z + f.vz * dt)); const k = Math.sin(Math.PI * f.life / f.max), rr = f.r * (0.4 + k);
      _m4.compose(_p.set(f.x, topY + 0.003, f.z), _q.identity(), _sc.set(rr * 1.3, rr * 0.45, rr * 1.3)); A.foam.setMatrixAt(nf++, _m4); }
    A.foam.count = nf; if (nf) A.foam.instanceMatrix.needsUpdate = true;
    // Jato de entrada: filete fino e translúcido, deformado a cada quadro (ondulação que desce, afinamento, estrangulamento) + gotas satélite esparsas.
    const NJ = 28, MJ = 7;
    if (!A.jetG) {
      const g = new T.BufferGeometry(), n = (NJ + 1) * (MJ + 1), uv = new Float32Array(n * 2), idx = [];
      for (let i = 0; i <= NJ; i++) for (let m = 0; m <= MJ; m++) { uv[(i * (MJ + 1) + m) * 2] = i / NJ * 3; uv[(i * (MJ + 1) + m) * 2 + 1] = m / MJ; }
      for (let i = 0; i < NJ; i++) for (let m = 0; m < MJ; m++) { const p0 = i * (MJ + 1) + m, p1 = p0 + 1, p2 = p0 + MJ + 1, p3 = p2 + 1; idx.push(p0, p2, p1, p1, p2, p3); }
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setIndex(idx);
      A.jetG = g; A.jet = mesh(g, A.jetMat, false, false); A.jet.renderOrder = 5; A.jet.frustumCulled = false; A.jet.visible = false; S.ac.add(A.jet);
      A.jetMat.opacity = 0.5;
    }
    let vx0 = 0, te0 = 0;
    if (jetOn) {
      te0 = Math.sqrt(2 * Math.max(1.4 - topY, 0.02) / 3.2); vx0 = Math.min(0.3 + 0.9 * Q / 30, 0.5 / te0);
      const P3 = A.jetG.attributes.position.array, r0 = 0.0055 + 0.0055 * Q / 30, ph = t * 20;
      for (let i = 0; i <= NJ; i++) {
        const u = i / NJ, tt = te0 * u, cx = 0.31 - vx0 * tt, cy = 1.4 - 1.6 * tt * tt;
        const wob = 0.0035 * u * Math.sin(u * 13 - ph * 0.6) * (0.4 + Q / 30), r = r0 * (1 - 0.35 * u) * (1 + 0.9 * Math.pow(u, 10)) * (1 + 0.22 * Math.sin(u * 22 - ph) * u + 0.1 * Math.sin(u * 9 - ph * 0.7));
        let tx = -vx0, ty = -3.2 * tt; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;   // tangente; normal no plano = (ty, -tx), outra normal = z
        for (let m = 0; m <= MJ; m++) { const a = m / MJ * 6.2832, c = Math.cos(a) * r, sn = Math.sin(a) * r, o = (i * (MJ + 1) + m) * 3;
          P3[o] = cx + ty * sn; P3[o + 1] = cy - tx * sn; P3[o + 2] = wob + c; }
      }
      A.jetG.attributes.position.needsUpdate = true; A.jetG.computeVertexNormals(); A.jetG.computeBoundingSphere();
      A.jet.visible = true; A.jetTex.offset.x -= dt * (2.5 + 3 * Q / 30);
      A.jetAcc += dt * qpf() * (45 + 70 * Q / 30);
      while (A.jetAcc > 1) { A.jetAcc--; let p = A.jetP.find(z => !z.on); if (!p) { if (A.jetP.length >= 140) break; p = {}; A.jetP.push(p); }
        const u = 0.25 + 0.75 * Math.random(), tt = te0 * u; Object.assign(p, { on: true, x: 0.31 - vx0 * tt, y: 1.4 - 1.6 * tt * tt, z: (Math.random() - 0.5) * 0.008, vx: -vx0 + (Math.random() - 0.5) * 0.12, vy: -3.2 * tt + (Math.random() - 0.3) * 0.12, vz: (Math.random() - 0.5) * 0.14, r: 0.0016 + 0.0016 * Math.random() }); }
    } else if (A.jet) A.jet.visible = false;
    let nj = 0; const Y = _yUp;
    for (const p of A.jetP) { if (!p.on) continue;
      p.vy -= 3.2 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y <= topY || p.x < -0.31) { p.on = false; continue; }
      const sp = Math.hypot(p.vx, p.vy, p.vz) || 1; _v3.set(p.vx / sp, p.vy / sp, p.vz / sp); _q.setFromUnitVectors(Y, _v3);
      _m4.compose(_p.set(p.x, p.y, p.z), _q, _sc.set(p.r, p.r * (1.1 + sp * 0.5), p.r)); A.jetMesh.setMatrixAt(nj++, _m4); }
    A.jetMesh.count = nj; if (nj) A.jetMesh.instanceMatrix.needsUpdate = true;
    // ---- bolhas
    if (Q > 0.2) { A.bubAcc += dt * qpf() * (14 + Q * 3.2); while (A.bubAcc > 1) { A.bubAcc--; let b = A.bubbles.find(x => !x.on); if (!b) { if (A.bubbles.length >= 420) break; b = {}; A.bubbles.push(b); }
      Object.assign(b, { on: true, x: ix + (Math.random() - 0.5) * 0.1, z: iz + (Math.random() - 0.5) * 0.1, y: (submerged ? 1.4 : topY) - 0.01 - Math.random() * 0.2, v: -(0.03 + 0.22 * Math.random() * (0.3 + Q / 30)), vt: 0.05 + Math.random() * 0.14, r: 0.0022 + Math.random() * Math.random() * 0.0085, vx: -0.05 - Math.random() * 0.1 * Q / 30, vz: (Math.random() - 0.5) * 0.08, ph: Math.random() * 6.28 }); } }
    const bo = S.proc ? S.proc.boil : 0;
    if (bo > 0.02) { A.boilAcc = (A.boilAcc || 0) + dt * qpf() * (14 + 330 * bo); while (A.boilAcc > 1) { A.boilAcc--; let b = A.bubbles.find(x => !x.on); if (!b) { if (A.bubbles.length >= 420) break; b = {}; A.bubbles.push(b); }
      { const th = Math.PI / 2 + (Math.floor(Math.random() * 3)) * Math.PI * 2 / 3 - 0.0, rr = 0.03 + (Math.random() - 0.5) * 0.04; Object.assign(b, { on: true, x: rr * Math.cos(th) * 1.0 + (Math.random() - 0.5) * 0.02, z: -0.26 + Math.random() * 0.3, y: 0.74 + rr * Math.sin(th) + Math.random() * 0.02, v: 0.16 + Math.random() * 0.3, vt: 0, r: 0.0036 + Math.random() * Math.random() * 0.013 * (0.5 + bo), vx: 0, vz: 0, ph: Math.random() * 6.28 }); } } }
    // gotas: pool fixo (96); kind 0 = dentro do tanque (cai na superfície), 1 = respingo do ralo no piso
    let n = 0;
    for (const b of A.bubbles) { if (!b.on) continue;
      const k = Math.exp(-1.5 * dt); b.vx *= k; b.vz *= k;                       // deriva do jato some com o tempo
      if (b.vt) b.v += (b.vt - b.v) * Math.min(1, dt * 1.6);
      b.y += b.v * (1 + 0.5 * b.r * 100) * dt;                                      // bolhas maiores sobem mais rápido
      b.x += b.vx * dt + Math.cos(t * 6 + b.ph) * 0.0012; b.z += b.vz * dt + Math.sin(t * 5.3 + b.ph) * 0.0012;
      if (b.x < -0.3) { b.x = -0.3; b.vx = 0; } else if (b.x > 0.3) { b.x = 0.3; b.vx = 0; } if (b.z < -0.25) { b.z = -0.25; b.vz = 0; } else if (b.z > 0.25) { b.z = 0.25; b.vz = 0; }
      if (b.y >= topY) { b.on = false; if (b.r > 0.005 && Math.random() < 0.5) dropAdd(b.x, topY, b.z, (Math.random() - 0.5) * 0.08, 0.18 + Math.random() * 0.2, (Math.random() - 0.5) * 0.08, 0.0018, 0); continue; }
      if (b.y < 0.68) { b.on = false; continue; }
      const w = 1 + 0.15 * Math.sin(t * 9 + b.ph);                                  // leve oscilação de forma
      _m4.compose(_p.set(b.x, b.y, b.z), _q, _sc.set(b.r * w, b.r / w, b.r * w)); A.bub.setMatrixAt(n++, _m4); if (n >= 420) break; }
    A.bub.count = n; if (n) A.bub.instanceMatrix.needsUpdate = true;
    // respingo no ponto de impacto do jato
    if (jetOn && L.L > 0.5) { A.dropAcc += dt * qpf() * (8 + 40 * Q / 30); while (A.dropAcc > 1) { A.dropAcc--; const a = Math.random() * 6.28, sp = 0.05 + Math.random() * 0.12 * (0.5 + Q / 30);
      dropAdd(ix + Math.cos(a) * 0.01, topY, iz + Math.sin(a) * 0.01, Math.cos(a) * sp - 0.05, 0.35 + Math.random() * 0.55 * (0.5 + Q / 30), Math.sin(a) * sp, 0.0015 + Math.random() * 0.0025, 0); } }
    // ebulição solta salpicos finos
    if (bo > 0.3 && L.L > 20) { A.dropAcc2 += dt * 25 * bo; while (A.dropAcc2 > 1) { A.dropAcc2--; dropAdd((Math.random() - 0.5) * 0.12, topY, -0.26 + Math.random() * 0.3, (Math.random() - 0.5) * 0.1, 0.25 + Math.random() * 0.35, (Math.random() - 0.5) * 0.1, 0.0015 + Math.random() * 0.002, 0); } }
    let nd = 0;
    for (const d of A.drops) { if (!d.on) continue;
      d.vy -= 4 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.kind === 0 ? (d.y < topY || d.y > 1.5 || d.x < -0.31 || d.x > 0.31 || d.z < -0.26 || d.z > 0.26) : d.y < 0.005) { d.on = false; continue; }
      _m4.compose(_p.set(d.x, d.y, d.z), _q, _sc.set(d.r, d.r * (1 + Math.min(1.2, Math.abs(d.vy) * 0.8)), d.r)); A.dropMesh.setMatrixAt(nd++, _m4); }
    A.dropMesh.count = nd; if (nd) A.dropMesh.instanceMatrix.needsUpdate = true;
    // ---- dreno: filete balístico (vazão = abertura × raiz do nível), gotas satélite e respingo no ralo do piso
    const fD = L.drain ? clamp(L.drainPct, 0, 100) / 100 * Math.sqrt(Math.max(L.L, 0) / 100) : 0, drainOn = fD > 0.02 && L.L > 1;
    A.drain.visible = drainOn;
    if (drainOn) {
      const vh = 0.18 + 0.55 * fD, te = Math.sqrt(2 * 0.384 / 3.2), lz = 0.31 + vh * te;
      if (qName !== "baixa" || (A.drnN = (A.drnN || 0) + 1) % 8 === 1) fillStream(A.drainG, { x: 0.12, y: 0.39, z: 0.31, hx: 0, hz: 1, vh, te, r0: 0.005 + 0.008 * fD, wob: 0.003 * (0.4 + fD), ph: t * 20 });
      A.drainTex.offset.x -= dt * (2.5 + 3 * fD);
      A.dropAcc3 = (A.dropAcc3 || 0) + dt * qpf() * (10 + 30 * fD);
      while (A.dropAcc3 > 1) { A.dropAcc3--;
        if (Math.random() < 0.7) { const a = Math.random() * 6.28, sp = 0.05 + Math.random() * 0.12 * (0.5 + fD); dropAdd(0.12 + Math.cos(a) * 0.01, 0.008, lz, Math.cos(a) * sp, 0.25 + Math.random() * 0.45 * (0.5 + fD), Math.sin(a) * sp * 0.8, 0.0015 + Math.random() * 0.0025, 1); }
        else { const u = 0.3 + 0.7 * Math.random(), tt = te * u; dropAdd(0.12, 0.39 - 1.6 * tt * tt, 0.31 + vh * tt, (Math.random() - 0.5) * 0.1, -3.2 * tt, vh + (Math.random() - 0.5) * 0.1, 0.0015 + Math.random() * 0.0015, 1); } }
    }
    // ---- setas de fluxo
    const speed = 0.2 + 1.3 * Q / 30; if (Q > 0.2) A.flowDist += speed * dt;
    const op = Q > 0.2 ? Math.min(0.9, 0.35 + Q / 30) : 0;
    if (op > 0 || A.flowOp > 0.02) {
      A.flowOp += (op - A.flowOp) * Math.min(1, dt * 4);
      const vis = A.flowOp > 0.02, offY = -A.flowDist / 0.11;
      for (const f of A.flowAll) { f.m.opacity = A.flowOp; f.o.visible = vis; f.tex.offset.y = offY; }
    }
    // ---- motor: partida/parada suaves e vibração
    // com inversor, a rotação já vem com a rampa; na partida direta, o motor sobe rápido
    const invM = !!window.DRV && window.DRV.sel !== "direta", mN = invM ? clamp(L.motorN || 0, 0, 1.25) : (pumpOn ? 1 : 0);
    A.pumpW += (mN - A.pumpW) * Math.min(1, dt * (invM ? 8 : pumpOn ? 1.6 : 0.8));
    if (S.pumpFan && A.pumpW > 0.001) S.pumpFan.rotation.x += dt * 55 * A.pumpW * (invM && L.motorDir < 0 ? -1 : 1);
    if (S.pumpG) { if (A.pumpW > 0.001) { const v = 0.0009 * A.pumpW; S.pumpG.position.set(S.pumpBase.x + (Math.random() - 0.5) * v, S.pumpBase.y + (Math.random() - 0.5) * v, S.pumpBase.z + (Math.random() - 0.5) * v); A.pumpVib = true; } else if (A.pumpVib) { S.pumpG.position.copy(S.pumpBase); A.pumpVib = false; } }
    // ---- boias seguem a água
    // a boia acompanha o contato (X1/X0) que o CLP e o comando direto leem: sobe junto com ele, sem folga entre o desenho e a chave elétrica
    const tilt = (pv, up) => { if (!pv) return; const target = up ? 0.1 : -0.85; pv.rotation.x += (target - pv.rotation.x) * Math.min(1, dt * 5); };
    // X1 = LSH atuado (boia em cima) · X0 = LSL em alarme (boia embaixo); o forcar do painel ja esta embutido nos dois
    { const io = PLCo().io; tilt(S.lshPivot, !!io.X[1]); tilt(S.lslPivot, !io.X[0]); }
    // ---- temperatura: vapor pelo respiro
    const hot = ready("tq") ? clamp((P.T - 55) / 30, 0, 1) : 0;
    A.steamAcc += dt * hot * 9;
    while (A.steamAcc > 1) { A.steamAcc--; const p = A.steam.find(x => x.life >= 1); if (!p) break; p.life = 0; p.sp.position.set(1.95 + DX, 1.6, -1.0); p.vx = 0.04 + Math.random() * 0.05; p.vz = (Math.random() - 0.5) * 0.04; p.s0 = 0.05 + Math.random() * 0.04; }
    for (const p of A.steam) {
      if (p.life >= 1) { p.sp.visible = false; continue; }
      p.life += dt / 2.6; p.sp.visible = true;
      p.sp.position.x += p.vx * dt; p.sp.position.z += p.vz * dt; p.sp.position.y += (0.18 + 0.12 * p.life) * dt;
      const sc = p.s0 + p.life * 0.35; p.sp.scale.set(sc, sc, sc);
      p.sp.material.opacity = Math.sin(Math.PI * Math.min(1, p.life)) * (0.4 + 0.35 * hot);
    }
    // ---- fumaça escura (resistência queimada ou muito quente e seca)
    { const k = S.proc ? S.proc.smoke || 0 : 0; A.smokeAcc = (A.smokeAcc || 0) + dt * k * 12;
      while (A.smokeAcc > 1) { A.smokeAcc--; const p = A.smoke.find(x => x.life >= 1); if (!p) break; _p.set((Math.random() - 0.5) * 0.12, 1.58, -0.2 + (Math.random() - 0.5) * 0.18); S.ac.localToWorld(_p); p.life = 0; p.sp.position.copy(_p); p.vx = (Math.random() - 0.5) * 0.06; p.vz = (Math.random() - 0.5) * 0.06; p.s0 = 0.06 + Math.random() * 0.05; }
      for (const p of A.smoke) { if (p.life >= 1) { p.sp.visible = false; continue; } p.life += dt / 3.4; p.sp.visible = true; p.sp.position.x += p.vx * dt; p.sp.position.z += p.vz * dt; p.sp.position.y += (0.2 + 0.18 * p.life) * dt; const sc = p.s0 + p.life * 0.5; p.sp.scale.set(sc, sc, sc); p.sp.material.opacity = Math.sin(Math.PI * Math.min(1, p.life)) * 0.6; } }
    // ---- visão térmica do TQ-01
    { const tk = A.thermal && ready("tq") ? Math.round(clamp((P.T - 20) / 75, 0, 1) * 100) : -1;
      if (A.waterTherm !== tk) { A.waterTherm = tk; if (tk >= 0) S.water.material.color.setHSL(0.66 * (1 - tk / 100), 0.9, 0.55); else S.water.material.color.setHex(0xDE6FA3); } }
  }

  /* ---------- câmera ---------- */
  const VIEWS = {
    geral: { p: v3(-0.6, 2.7, 4.4), t: v3(-2.8, 1.0, -0.8) },
    topo: { p: v3(-1.1, 2.7, 0.2), t: v3(-1.5, 1.5, -1.0) },
    lateral: { p: v3(-1.5, 1.6, 1.7), t: v3(-1.5, 1.0, -1.0) },
    acrilico: { p: v3(-0.90, 1.8, 1.25), t: v3(-1.45, 1.0, -0.8) },
    tubulacao: { p: v3(-1.50, 1.25, 1.15), t: v3(-1.55, 0.38, -0.4) },
    painel: { p: v3(-3.6, 1.75, -0.95), t: v3(-4.85, 1.65, -1.25) },
    clp: { p: v3(-4.42, 1.8, -1.0), t: v3(-4.95, 1.78, -1.0) },
    inversor: { p: v3(-3.85, 1.65, -0.2), t: v3(-4.96, 1.55, -0.2) },
    dreno: { p: v3(-1.2, 0.7, 0.15), t: v3(-1.63, 0.28, -0.62) },
  };
  // obstáculos (coordenadas do mundo): caixas [xmin, xmax, zmin, zmax, ytopo] e cilindros [x, z, raio, ytopo]
  const ROOM = { x0: -4.82, x1: 4.82, z0: -3.85, z1: 4.82, y0: 0.25, y1: 3.0 };
  const BOXES = [
    [-1.98, -1.02, -1.48, -0.52, 1.75], [-2.68, -1.85, -1.18, -0.72, 0.45], [-0.8, -0.5, -1.12, -0.88, 1.45],
    [-4.12, -2.48, -4.0, -3.05, 2.15], [1.98, 4.22, -4.0, -3.33, 1.8], [3.88, 4.62, -2.88, -1.72, 1.75],
    [4.38, 5.0, -1.25, 5.0, 3.2], [-5.0, -4.38, 0.95, 5.0, 3.2], [-5.0, -4.62, -1.7, -0.7, 2.15], [-2.55, -2.15, -3.6, -3.2, 0.7],
  ];
  const CYLS = [];
  function clampCam() {
    const p = S.cam.position, t = S.ctl.target, m = 0.14;
    t.x = clamp(t.x, ROOM.x0 + 0.2, ROOM.x1 - 0.2); t.z = clamp(t.z, ROOM.z0 + 0.2, ROOM.z1 - 0.2); t.y = clamp(t.y, 0.1, 2.9);
    p.x = clamp(p.x, ROOM.x0, ROOM.x1); p.z = clamp(p.z, ROOM.z0, ROOM.z1); p.y = clamp(p.y, ROOM.y0, ROOM.y1);
    for (const [x0, x1, z0, z1, top] of BOXES) {
      if (p.y > top + m) continue;
      if (p.x > x0 - m && p.x < x1 + m && p.z > z0 - m && p.z < z1 + m) {
        const d = [[p.x - (x0 - m), "x", x0 - m], [(x1 + m) - p.x, "x", x1 + m], [p.z - (z0 - m), "z", z0 - m], [(z1 + m) - p.z, "z", z1 + m], [(top + m) - p.y, "y", top + m]];
        const lim = { x: [ROOM.x0, ROOM.x1], z: [ROOM.z0, ROOM.z1], y: [ROOM.y0, ROOM.y1] };
        const ok = d.filter(([, ax, v]) => v >= lim[ax][0] && v <= lim[ax][1]).sort((a, b) => a[0] - b[0]);
        if (ok.length) { const [, ax, v] = ok[0]; p[ax] = v; }
      }
    }
    for (const [cx, cz, rad, top] of CYLS) {
      if (p.y > top + m) continue;
      const dx = p.x - cx, dz = p.z - cz, dd = Math.hypot(dx, dz), R = rad + m;
      if (dd < R) { if (dd < 1e-4) { p.z = cz + R; } else { p.x = cx + dx / dd * R; p.z = cz + dz / dd * R; } }
    }
    p.x = clamp(p.x, ROOM.x0, ROOM.x1); p.z = clamp(p.z, ROOM.z0, ROOM.z1);
  }
  // vista de perto da IHM, calculada com a porta fechada
  function vistaIhm() {
    const d = S.door.hinge, r = d.rotation.y; d.rotation.y = 0; d.updateWorldMatrix(true, true);
    const t = S.hmiG.localToWorld(v3(0, 0, 0)), p = S.hmiG.localToWorld(v3(0, 0, 0.62));
    d.rotation.y = r; d.updateWorldMatrix(true, true); return { p, t };
  }
  function goView(k) { const v = k === "ihm" && S.hmiG ? vistaIhm() : VIEWS[k]; if (k === "ihm") S.door.open = false; if (S.door) { if (k === "clp" || k === "inversor") S.door.open = true; else if (k === "painel") S.door.open = false; } S.tw = { p0: S.cam.position.clone(), t0: S.ctl.target.clone(), p1: v.p.clone(), t1: v.t.clone(), k: 0 }; }

  /* ---------- inicialização ---------- */
  function init(wrap) {
    let renderer;
    try { renderer = new T.WebGLRenderer({ antialias: qName === "alta" }); }
    catch (e) { $("#load3d").textContent = "Este computador não conseguiu iniciar o 3D (WebGL). Atualize o navegador ou o driver de vídeo."; return; }
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.12; // Neutral: preserva as cores (canos verdes, fluido rosa, azul/laranja)
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.className = "c3d";
    wrap.prepend(renderer.domElement);
    const lr = new T.CSS2DRenderer(); lr.domElement.className = "l3layer"; wrap.appendChild(lr.domElement);
    const scene = new T.Scene(); scene.background = new T.Color(0xE9EDF1);
    const cam = new T.PerspectiveCamera(42, 1, 0.03, 60);
    cam.position.copy(VIEWS.geral.p);
    const ctl = new T.OrbitControls(cam, renderer.domElement);
    ctl.target.copy(VIEWS.geral.t); ctl.enableDamping = true; ctl.minDistance = 0.35; ctl.maxDistance = 7.5; ctl.maxPolarAngle = Math.PI * 0.495;
    ctl.addEventListener("start", () => { S.tw = null; });
    // andar com o teclado: W A S D ou setas (frente/trás/lados), Q/E ou PageUp/PageDown (sobe/desce), Shift = mais rápido
    const KEYS = new Set();
    const KMAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", KeyE: "u", PageUp: "u", KeyQ: "d", PageDown: "d" };
    const typing = () => { const a = document.activeElement; return a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable); };
    window.addEventListener("keydown", e => {
      if (typing()) return;
      if (e.key === "Shift") { S.fast = true; return; }
      const k = KMAP[e.code]; if (!k || !wrap.offsetParent || e.ctrlKey || e.altKey || e.metaKey) return;
      const ov = document.querySelector(".ovl3d.on"); if (ov) return;          // janela aberta (PT100, IHM ampliada): não anda
      KEYS.add(k); S.fast = e.shiftKey; S.tw = null; e.preventDefault();
    });
    window.addEventListener("keyup", e => {
      if (e.key === "Shift") S.fast = false;
      const k = KMAP[e.code]; if (k) KEYS.delete(k);
      S.fast = e.shiftKey;
    });
    window.addEventListener("blur", () => { KEYS.clear(); S.fast = false; });
    const _walkFwd = new T.Vector3(), _walkRight = new T.Vector3(), _walkMv = new T.Vector3();
    S.walk = (dt) => {
      if (!KEYS.size) return;
      const fwd = _walkFwd.subVectors(ctl.target, cam.position); fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      const right = _walkRight.set(-fwd.z, 0, fwd.x), mv = _walkMv.set(0, 0, 0);
      if (KEYS.has("f")) mv.add(fwd); if (KEYS.has("b")) mv.sub(fwd);
      if (KEYS.has("r")) mv.add(right); if (KEYS.has("l")) mv.sub(right);
      if (KEYS.has("u")) mv.y += 1; if (KEYS.has("d")) mv.y -= 1;
      if (mv.lengthSq() === 0) return;
      mv.normalize().multiplyScalar((S.fast ? 2.6 : 1.2) * dt);
      cam.position.add(mv); ctl.target.add(mv);
      if (ctl.target.y < 0.1) { const d = 0.1 - ctl.target.y; ctl.target.y += d; cam.position.y += d; }
    };
    // modo câmera livre: clique do SCROLL (botão do meio) trava o mouse (olhar com o mouse + WASD); outro clique ou ESC solta
    const lookUi = document.createElement("div");
    lookUi.style.cssText = "position:absolute;inset:0;pointer-events:none;display:none;z-index:6";
    lookUi.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;opacity:.7"><i style="position:absolute;left:6px;top:0;width:2px;height:14px;background:#fff;box-shadow:0 0 2px #000"></i><i style="position:absolute;left:0;top:6px;width:14px;height:2px;background:#fff;box-shadow:0 0 2px #000"></i></div>';
    wrap.appendChild(lookUi);
    S.look = null;
    const lookDir = new T.Vector3();
    const lookSync = () => { lookDir.set(Math.sin(S.look.yaw) * Math.cos(S.look.pitch), Math.sin(S.look.pitch), -Math.cos(S.look.yaw) * Math.cos(S.look.pitch)); ctl.target.copy(cam.position).add(lookDir); };
    S.lookStep = () => { if (!S.look) return false; lookSync(); cam.lookAt(ctl.target); return true; };
    const lookOn = () => {
      if (S.look || !renderer.domElement.requestPointerLock) return;
      try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
    };
    const lookOff = () => { if (document.pointerLockElement === renderer.domElement) { try { document.exitPointerLock(); } catch (e) { } } };
    S.lookExit = lookOff;
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement === renderer.domElement) {
        const d = new T.Vector3().subVectors(ctl.target, cam.position).normalize();
        S.look = { yaw: Math.atan2(d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1)) };
        S.tw = null; ctl.enabled = false; ctl.maxPolarAngle = Math.PI * 0.9; lookUi.style.display = "block"; const lb = document.getElementById("lookBanner"); if (lb) lb.style.display = "block";
      } else if (S.look) {
        lookSync(); S.look = null; ctl.enabled = true; lookUi.style.display = "none"; const lb = document.getElementById("lookBanner"); if (lb) lb.style.display = "none"; KEYS.clear();
      }
    });
    document.addEventListener("mousemove", e => {
      if (!S.look) return;
      S.look.yaw += e.movementX * 0.0022;
      S.look.pitch = clamp(S.look.pitch - e.movementY * 0.0022, -1.5, 1.5);
    });
    S.lookOn = lookOn;
    Object.assign(S, { renderer, lr, scene, cam, ctl, wrap });

    scene.add(new T.HemisphereLight(0xffffff, 0x9A9690, 1.35));
    const sun = new T.DirectionalLight(0xfff8f0, 1.45); sun.position.set(2.5, 7.5, 3.5); sun.castShadow = false;
    scene.add(sun);
    // (o ponto de luz de preenchimento ficava a 20 cm do forro e fazia um círculo claro; a luz ambiente subiu um pouco no lugar)
    const win = new T.DirectionalLight(0xEAF2FF, 0.8); win.position.set(0, 2.2, -6); win.target.position.set(0, 0.8, 2); scene.add(win); scene.add(win.target);

    Object.assign(M, {
      steel: mat(0xC9D1DA, 0.85, 0.28), tank: mat(0xC9D1DA, 0.85, 0.28), water: mat(0x2E8B3E, 0.25, 0.42), steam: mat(0xF2F3F4, 0.2, 0.45), conduit: mat(0x4A4F57, 0.35, 0.5), dark: mat(0x6B7684, 0.7, 0.45), paint: mat(0x8A949F, 0.4, 0.6), alu: mat(0xC2CAD3, 0.75, 0.38),
      blue: mat(0x2F6DB5, 0.3, 0.45), blueDark: mat(0x1E3A5F, 0.3, 0.5),
      housing: mat(0xE3D4B4, 0.15, 0.5), housingDark: mat(0xCDBD98, 0.2, 0.5),
      flange: mat(0xB6BFC9, 0.85, 0.32), bore: mat(0x06080A, 0.1, 0.95, { side: T.DoubleSide }), bolt: mat(0x5A6370, 0.8, 0.35), weld: mat(0xA9B2BC, 0.8, 0.5),
      support: mat(0x58626E, 0.5, 0.55), base: mat(0x3B434D, 0.5, 0.6), gland: mat(0x2B2F36, 0.3, 0.6), cable: mat(0x6E7782, 0.1, 0.8),
      chrome: mat(0xE6EBF0, 1, 0.12), castIron: mat(0x55606C, 0.6, 0.5), brass: mat(0xB08D57, 0.75, 0.35),
    });
    buildRoom(scene);
    const root = new T.Group(); scene.add(root);
    const bench = new T.Group(); bench.position.x = DX; root.add(bench); S.bench = bench;
    buildTank(bench, S.slots);
    buildLine(bench, S.slots);
    buildPanel(root);
    for (const id in SLOTDEF) makeGhost(id, S.slots[id]);
    initAnims(root);
    addLabel("LT-101", S.ltG, v3(0.07, 0.25, 0), "<b>LT-101</b><i></i>", "pre");
    addLabel("TZ-104", S.tz, v3(0, 0.15, 0.1), "<b>TZ-104</b><i>resistência</i>", "pre");
    addLabel("CLP", S.plc3d, v3(0, 0.2, 0.1), (endClp().sie ? "<b>CLP S7-1200</b>" : "<b>CLP DVP-SX2</b>") + "<i>TIC-104 e malha de nível</i>", "pre");
    addLabel("TQAC", S.ac, v3(0.42, 1.25, 0.1), "<b>Tanque</b><i>nível e temperatura</i>", "tank");
    addLabel("ROTA", S.bench, v3(2.82, 1.15, -0.9), "<b>Rotâmetro</b><i>indicação local</i>", "pre");
    addLabel("BOMBA", S.bench, v3(1.3, 0.42, -0.95), "<b>Bomba</b>", "pre");
    for (const [k, n] of [["cfw500", "CF-500"]]) addLabel("VFD-" + k, S.drv3d[k].g, v3(0, S.drv3d[k].h / 2 + 0.06, 0.12), `<b>${n}</b><i></i>`, "pre");
    if (window.DRV) { let hq = 0; const hudSoon = () => { if (hq) return; hq = setTimeout(() => { hq = 0; try { if (S.hudOn) renderHud(); } catch (e) { } }, 40); };   // vários avisos seguidos viram uma única atualização do painel
      window.DRV.onChange(() => { hudSoon(); }); for (const k in window.DRV.list) window.DRV.list[k].onChange(hudSoon); }
    S.proc = { T: 25, Th: 25, burnT: 0, P: 0, sp: 60, lim: 180, plim: 2.2, run: false, stuck: false, trip: false, heat: false, ctrl: false };
    S.lvl = { L: 0, Q: 0, fv: 100, fvCmd: 100, pump: false, pumpOn: false, vy: false, trip: false, drain: true, drainPct: 60, av: 50, spN: 50 };
    setWater(S.lvl.L);

    const ray = new T.Raycaster(), ndc = new T.Vector2();
    let down = null;
    const SMALL = /^(REG-\d+|DRENO|LIGA|DESLIGA|EMERGENCIA|SELRES)$/, PAD = 30, bbox = new Map(), tv = new T.Vector3();
    function nearSmall(e, r, firstHit) {
      const px = e.clientX - r.left, py = e.clientY - r.top; let best = null, bd = 1e9;
      for (const c of S.clickables || []) {
        if (!SMALL.test(c.tag)) continue;
        let v = true; for (let o = c.obj; o; o = o.parent) if (!o.visible) { v = false; break; } if (!v) continue;
        let b = bbox.get(c); if (!b) { b = new T.Box3().setFromObject(c.obj); if (b.isEmpty()) continue; bbox.set(c, b); }
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = false;
        for (let i = 0; i < 8; i++) {
          tv.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam);
          if (tv.z > 1) { behind = true; break; }
          const sx = (tv.x + 1) / 2 * r.width, sy = (1 - tv.y) / 2 * r.height; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
        }
        if (behind || px < x0 - PAD || px > x1 + PAD || py < y0 - PAD || py > y1 + PAD) continue;
        b.getCenter(tv); if (cam.position.distanceTo(tv) > firstHit + 0.35) continue;   // escondido atrás de outro objeto
        const d = Math.hypot(px - (x0 + x1) / 2, py - (y0 + y1) / 2); if (d < bd) { bd = d; best = c; }
      }
      return best;
    }
    window.addEventListener("scroll", () => { S.canvasRect = null; }, { passive: true });
    const pick = (e, fresh = false) => {
      const r = (fresh || !S.canvasRect) ? (S.canvasRect = renderer.domElement.getBoundingClientRect()) : S.canvasRect;
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      const ghosts = []; for (const k in S.slots) { const g = S.slots[k].ghost; if (g && g.visible) ghosts.push(g); }
      const hitsG = ghosts.length ? ray.intersectObjects(ghosts, false) : [];
      const partsList = []; for (const k in S.parts) partsList.push(S.parts[k]);
      const hitsP = partsList.length ? ray.intersectObjects(partsList, true) : [];
      const cl = S.clickables || [], clObjs = cl.map(c => c.obj), hitsC = clObjs.length ? ray.intersectObjects(clObjs, true) : [];
      // área de clique ampliada: botões, seletoras e registros pegam o clique se o ponteiro estiver a até PAD px do contorno deles na tela
      const near = nearSmall(e, r, Math.min(hitsG.length ? hitsG[0].distance : 1e9, hitsP.length ? hitsP[0].distance : 1e9, hitsC.length ? hitsC[0].distance : 1e9));
      if (near) return { click: near, hit: {} };
      if (hitsC.length && (!hitsG.length || hitsC[0].distance < hitsG[0].distance) && (!hitsP.length || hitsC[0].distance < hitsP[0].distance)) {
        let o = hitsC[0].object; while (o && !cl.find(c => c.obj === o)) o = o.parent;
        const c = cl.find(x => x.obj === o); if (c) return { click: c, hit: hitsC[0] };
      }
      if (hitsG.length && (!hitsP.length || hitsG[0].distance < hitsP[0].distance + 0.05)) return { slot: hitsG[0].object.userData.slot };
      if (hitsP.length) return { part: hitsP[0].object.userData.tag };
      return null;
    };
    renderer.domElement.addEventListener("pointerdown", e => { S.canvasRect = null; if (e.button === 1) e.preventDefault(); down = [e.clientX, e.clientY, performance.now()]; });
    renderer.domElement.addEventListener("pointerup", e => {
      if (e.button === 1 && e.pointerType === "mouse") { down = null; if (S.look) lookOff(); else lookOn(); return; }
      if (S.look) { down = null; return; }
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) { down = null; return; }
      const holdMs = performance.now() - down[2]; down = null;
      const h = pick(e, true);
      if (!h) return;
      // modo teste: botões, chaves, dreno, boias e peças ficam com o professor (etiquetas e IHM continuam respondendo)
      if (travado() && ((h.click && !/^(LT-101|HMI|PORTA)$/.test(h.click.tag)) || h.slot || (!h.click && /^(LSH-101|LSL-101|TSH-104)$/.test(h.part || "")))) { tip("🔒 <b>Modo teste</b>: o professor está testando o programa do grupo na bancada do telão. Aqui a bancada só mostra o que acontece lá.", "bad"); return; }
      if (h.click) { h.click.fn(h.hit, { clientX: e.clientX, clientY: e.clientY, holdMs }); return; }
      if (h.slot) tryInstall(h.slot);
      else if (h.part && (h.part === "LSH-101" || h.part === "LSL-101" || h.part === "TSH-104")) cycleForce(h.part);
      else if (h.part) {
        const r = window.readTag ? window.readTag(h.part).text : h.part;
        tip(`<b>${h.part}</b>: ${r}.`);
      }
    });
    let lastHoverT = 0, pendingHoverEvt = null, lastHX = -1, lastHY = -1;
    function applyHoverPick(e) {
      if (!e || e.buttons || S.tw) return;
      if (e.clientX === lastHX && e.clientY === lastHY) return;
      lastHX = e.clientX; lastHY = e.clientY;
      const h = pick(e, false);
      const cur = h ? "pointer" : "grab";
      if (renderer.domElement.style.cursor !== cur) renderer.domElement.style.cursor = cur;
      const hot = h && h.part ? h.part : h && h.click ? h.click.tag : null;
      if (hot !== S.hot) { if (S.hot && S.labels[S.hot]) S.labels[S.hot].el.classList.remove("hot"); S.hot = hot; if (hot && S.labels[hot]) S.labels[hot].el.classList.add("hot"); syncLabelVis(); }
      for (const k in S.slots) { const g = S.slots[k].ghost; if (g) g.userData.hover = h && h.slot === g.userData.slot; }
    }
    renderer.domElement.addEventListener("pointermove", e => {
      if (e.buttons) return;
      const now = performance.now();
      if (now - lastHoverT >= 66) {
        lastHoverT = now;
        applyHoverPick(e);
      } else {
        pendingHoverEvt = e;
      }
    });
    document.querySelectorAll("#v3d-views [data-view]").forEach(b => b.onclick = () => goView(b.dataset.view));
    let hudPref = true; try { const hp = localStorage.getItem("nivel-hud3d"); hudPref = hp === null ? window.innerWidth > 760 : hp !== "0"; } catch (e) { }
    setHud(hudPref);
    const hs = $("#h3dShow"); if (hs) hs.onclick = () => setHud(true);
    const bth = $("#b3therm"); if (bth) bth.onclick = () => { A.thermal = !A.thermal; bth.classList.toggle("on", A.thermal); if (A.thermal) tip("<b>Visão térmica</b>: a água do tanque fica azul quando frio e vai para o vermelho conforme a temperatura sobe.", ""); };
    const LM = { compact: "🏷 Rótulos: compactos", full: "🏷 Rótulos: completos", off: "🏷 Rótulos: ocultos" }, ORDER = ["compact", "full", "off"];
    const setMode = m => { S.labelMode = m; wrap.classList.remove("lab-compact", "lab-full", "lab-off"); wrap.classList.add("lab-" + m); const b = $("#b3labels"); if (b) b.textContent = LM[m]; syncLabelVis(); };
    setMode("off");   // rótulos só aparecem ao passar o mouse sobre o instrumento (e clicar mostra a explicação)
    const bl = $("#b3labels"); if (bl) bl.onclick = () => setMode(ORDER[(ORDER.indexOf(S.labelMode) + 1) % 3]);
    // botão: mostrar/esconder as conexões elétricas (eletrodutos)
    try { S.showCond = localStorage.getItem("nivel-cond3d") !== "0"; } catch (e) { S.showCond = true; }
    const bc = $("#b3cond"), setCond = v => { S.showCond = v; if (bc) { bc.setAttribute("aria-checked", v ? "true" : "false"); bc.title = v ? "Ocultar os eletrodutos" : "Mostrar os eletrodutos"; } try { localStorage.setItem("nivel-cond3d", v ? "1" : "0"); } catch (e) { } };
    setCond(S.showCond); if (bc) bc.onclick = () => setCond(!S.showCond);

    new ResizeObserver(resize).observe(wrap);
    resize();
    $("#load3d").style.display = "none";
    renderTray();
    tip("Escolha uma peça na Bancada de Peças, leia a tag e toque na área azul onde ela deve ser instalada. Arraste para girar, use a roda ou dois dedos para aproximar. <b>Clique do scroll</b> liga/desliga a câmera livre (mouse olha). Teclado: <b>W A S D</b> ou <b>setas</b> para andar, <b>Q/E</b> para descer/subir (Shift = mais rápido).");
    const clock = new T.Clock();
    let acc = 0;
    // ---- barra de desempenho (sempre visível): FPS + botão ⓘ (detalhes: quadro, pior e melhor) + qualidade Alta / Média / Baixa
    const perf = { n: 0, t0: performance.now(), worst: 0, best: 1e9, low: 0, lastTip: -1e9, det: false };
    perf.el = document.createElement("div"); perf.el.id = "perf3d";
    perf.el.innerHTML = '<b id="pfFps">-- FPS</b><span class="pfq" title="Qualidade gráfica. Média: menos resolução e menos partículas. Baixa: água simplificada (sem ondas, bolhas e espuma), monitor do fundo parado e resolução mínima — mais FPS"><button data-q="alta">Alta</button><button data-q="media">Média</button><button data-q="baixa">Baixa</button></span><button id="pfHide" title="Ocultar a barra de desempenho (FPS e qualidade), para ela não cobrir os gráficos">Ocultar ▴</button>';
    const lkb = document.createElement("div"); lkb.id = "lookBanner";
    lkb.textContent = "Câmera livre · mova o mouse e use WASD · clique do scroll ou ESC para sair";
    perf.el.appendChild(lkb);
    wrap.appendChild(perf.el);
    // ocultar a barra (fica só uma aba pequena no alto; clique nela para voltar); a escolha fica salva
    const perfOcultar = off => { perf.el.classList.toggle("off", off); perf.el.title = off ? "Mostrar a barra de desempenho (FPS)" : ""; try { localStorage.setItem("nivel-perf-off", off ? "1" : "0"); } catch (e) { } };
    perf.el.querySelector("#pfHide").onclick = e => { e.stopPropagation(); perfOcultar(true); };
    perf.el.addEventListener("click", () => { if (perf.el.classList.contains("off")) perfOcultar(false); });
    try { if (localStorage.getItem("nivel-perf-off") === "1") perfOcultar(true); } catch (e) { }
    perf.apply = () => { perf.el.querySelectorAll("[data-q]").forEach(b => b.classList.toggle("on", b.dataset.q === qName)); };
    function applyQuality(q, savePref = true) {
      if (!QUAL[q]) return; qName = q;
      if (savePref) { qAuto = false; try { localStorage.setItem("nivel-q3d", q); } catch (e) { } }
      resize(); perf.low = 0; perf.n = 0; perf.t0 = performance.now(); perf.apply(); if (S.fuseQuality) S.fuseQuality();
    }
    const setQuality = q => applyQuality(q, true);
    perf.el.querySelectorAll("[data-q]").forEach(b => b.onclick = () => setQuality(b.dataset.q));
    perf.apply(); S.setQuality = setQuality;
    perf.tick = (frameMs) => {
      perf.n++; perf.worst = Math.max(perf.worst, frameMs); perf.best = Math.min(perf.best, frameMs);
      const now = performance.now();
      if (now - perf.t0 >= 500) {
        const sec = (now - perf.t0) / 1000, fps = perf.n / sec, fe = perf.el.querySelector("#pfFps");
        fe.textContent = fps.toFixed(0) + " FPS"; fe.style.color = fps >= 50 ? "#2EE07A" : fps >= 30 ? "#FFB020" : "#FF6B5B";
        perf.low = fps < 24 ? perf.low + 1 : 0;
        if (perf.low >= 6 && qName !== "baixa") {
          if (qAuto) { applyQuality(qName === "alta" ? "media" : "baixa", false); }
          if (now - perf.lastTip > 60000) { perf.lastTip = now; tip("<b>Desempenho baixo</b> (" + fps.toFixed(0) + " FPS). Qualidade ajustada para melhorar a fluidez; escolha <b>Alta</b>, <b>Média</b> ou <b>Baixa</b> ao lado do FPS.", ""); }
        }
        perf.n = 0; perf.t0 = now; perf.worst = 0; perf.best = 1e9;
      }
    };
    S.perf = perf; let lastFrame = performance.now();
    function loop() {
      requestAnimationFrame(loop);
      const fNow = performance.now(), frameMs = fNow - lastFrame; lastFrame = fNow;
      const dt = Math.min(clock.getDelta(), 0.1);
      if (!wrap.offsetParent) {   // outra aba aberta (ex.: CLP): só a simulação e a comunicação seguem rodando
        if (ready("tq") || ready("ln")) plcCycle(dt * 5);
        if (ready("tq")) stepProc(dt * 5);
        stepDrive(dt);
        if (ready("ln")) stepLevel(dt * 5);
        if (window.MD) MD.refresh(dt);
        trendSample(dt);   // os gráficos continuam registrando com outra aba do app aberta
        return;
      }
      if (S.walk) S.walk(dt);
      if (S.tw) { S.tw.k = Math.min(1, S.tw.k + dt * 1.6); const k = 1 - Math.pow(1 - S.tw.k, 3); cam.position.lerpVectors(S.tw.p0, S.tw.p1, k); ctl.target.lerpVectors(S.tw.t0, S.tw.t1, k); if (S.tw.k >= 1) S.tw = null; }
      if (pendingHoverEvt) {
        const hNow = performance.now();
        if (hNow - lastHoverT >= 66) {
          lastHoverT = hNow;
          const ev = pendingHoverEvt; pendingHoverEvt = null;
          applyHoverPick(ev);
        }
      }
      if (S.look) { clampCam(); S.lookStep(); } else { ctl.update(); clampCam(); }
      const tt = fNow / 1000;
      for (const k in S.slots) {
        const g = S.slots[k].ghost; if (!g || !g.visible) continue;
        if (g.userData.flash > 0) { g.userData.flash -= dt; if (g.userData.flash <= 0) g.material.color.set(0x48D1FF); }
        g.material.opacity = S.sel ? 0.22 + 0.2 * (0.5 + 0.5 * Math.sin(tt * 6)) : g.userData.hover ? 0.45 : 0.24;
      }
      for (const k in S.parts) { const a = S.parts[k].userData.anim; if (a && a.t < 1) { a.t = Math.min(1, a.t + dt * 2.2); const v = 1 - Math.pow(1 - a.t, 3); S.parts[k].position.lerpVectors(a.from, a.to, v); } }
      if (ready("tq") || ready("ln")) plcCycle(dt * 5);
      if (ready("tq")) stepProc(dt * 5);
      stepDrive(dt);
      if (ready("ln")) stepLevel(dt * 5);
      if (window.MD) MD.refresh(dt);
      stepAnims(dt);
      trendSample(dt);
      { const eb = document.getElementById("pvB"); if (eb && S.hudOn && ready("ln")) { const tb = pumpPct() + " %"; if (eb.textContent !== tb) eb.textContent = tb; } }   // rotação da bomba a cada quadro: passa por todos os valores (o resto das leituras atualiza a cada 250 ms)
      acc += dt; if (acc > 0.25) { acc = 0; updateReadings(); }
      const pT1 = performance.now();
      renderer.render(scene, cam);
      // rótulos 3D: só recalcula quando há rótulo visível e câmera/janela mudam (ou a cada 250 ms)
      if (S.anyLabelVis || S.lrWasVis) {
        S.lrWasVis = S.anyLabelVis;
        const P = S.lrPrev || (S.lrPrev = new Float32Array(11)), C = S.lrCur || (S.lrCur = new Float32Array(11)), q = cam.quaternion, ps = cam.position;
        C[0] = ps.x; C[1] = ps.y; C[2] = ps.z; C[3] = q.x; C[4] = q.y; C[5] = q.z; C[6] = q.w; C[7] = cam.fov; C[8] = cam.aspect; C[9] = S.wrapW || 0; C[10] = S.wrapH || 0;
        let ch = false;
        for (let i = 0; i < 11; i++) if (Math.abs(P[i] - C[i]) > 1e-5) { ch = true; P[i] = C[i]; }
        if (ch || !S.anyLabelVis || fNow - (S.lrT || 0) > 250) { S.lrT = fNow; lr.render(scene, cam); }
      }
      updatePumpTag();
      perf.tick(frameMs, pT1 - fNow, performance.now() - pT1);
      dc += dt; if (dc > 0.15) { dc = 0; if (S.anyLabelVis) declutter(); }
    }
    // Segundo plano: com a janela escondida o navegador para a animação (e o gráfico ficava com um buraco).
    // Um relógio num Worker, que não é freado, mantém a simulação, a troca com o CLP e o registro dos gráficos no mesmo ritmo.
    let ultFundo = performance.now();
    const fundo = () => {
      const now = performance.now(), parado = now - lastFrame > 400;
      let resta = parado ? Math.min(2, (now - Math.max(ultFundo, lastFrame)) / 1000) : 0; ultFundo = now;
      while (resta > 0.001) {   // passos de no máximo 0,1 s, com a mesma escala de tempo da animação
        const dt = Math.min(0.1, resta); resta -= dt;
        if (ready("tq") || ready("ln")) plcCycle(dt * 5);
        if (ready("tq")) stepProc(dt * 5);
        stepDrive(dt);
        if (ready("ln")) stepLevel(dt * 5);
        if (window.MD) MD.refresh(dt);
        trendSample(dt);
      }
    };
    try { new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 100)"], { type: "text/javascript" }))).onmessage = fundo; } catch (e) { setInterval(fundo, 100); }
    let dc = 0;
    const wp = new T.Vector3();
    function declutter() {
      const items = [];
      for (const k in S.labels) {
        const l = S.labels[k], el = l.el;
        if (el.style.display === "none" || el.offsetParent === null) continue;
        l.obj.getWorldPosition(wp);
        const pr = (el.classList.contains("alarm") ? 0 : el.classList.contains("hot") ? 1 : 2) * 1000 + wp.distanceTo(cam.position);
        items.push({ el, pr, rc: el.getBoundingClientRect() });
      }
      items.sort((a, b) => a.pr - b.pr);
      const kept = [];
      for (const it of items) {
        const a = it.rc, pad = 2;
        const overlap = kept.some(b => a.left < b.right + pad && b.left < a.right + pad && a.top < b.bottom + pad && b.top < a.bottom + pad);
        const vis = overlap ? "hidden" : "";
        if (it.el.style.visibility !== vis) it.el.style.visibility = vis;
        if (!overlap) kept.push(a);
      }
    }
    fuseStatic((location.search.match(/[?&]fuse=(\w+)/) || [])[1]);   // desempenho: ver fuseStatic
    loop();
  }
  function resize() {
    if (!S.renderer) return;
    const w = S.wrap.clientWidth, h = S.wrap.clientHeight; if (!w || !h) return;
    S.wrapW = w; S.wrapH = h; S.canvasRect = null;
    const dpr = window.devicePixelRatio || 1, maxDpr = qName === "alta" ? dpr : 1, ratio = Math.max(0.3, Math.min(maxDpr, QUAL[qName].h / h));   // nunca mais pixels que o limite da qualidade (1080 / 720 / 480 de altura)
    S.renderer.setPixelRatio(ratio); S.renderer.setSize(w, h); S.lr.setSize(w, h);
    S.cam.aspect = w / h; S.cam.updateProjectionMatrix();
  }
  function reset() {
    releaseForce(); S.ui.emerg = false; S.ui.selRes = false;
    for (const tag in S.parts) { const g = S.parts[tag]; g.parent.remove(g); }
    for (const p of PARTS) { const l = S.labels[p.tag]; if (l) { l.obj.parent.remove(l.obj); l.el.remove(); delete S.labels[p.tag]; } }
    S.parts = {}; S.installed = {}; S.errors = 0; S.sel = null; S.done = {};
    for (const vv of (S.valves || [])) vv.open = true; S.pumpT = 25; S.thermalTrip = false; S.pumpWarn = false; S.pumpBurnt = false; S.pumpSmokeT = 0;
    if (S.rebuildCables) S.rebuildCables("VY-01");   // apaga os enforca-gatos do feixe
    for (const k of ["pitScreen", "pgNeedle", "tshLamp", "pshLamp", "lshLamp", "lslLamp", "fitScreen", "fvMark", "vyLamp", "litScreen", "lshPivot", "lslPivot"]) S[k] = null;
    for (const id in SLOTDEF) S.slots[id].ghost.visible = !SLOTDEF[id].req;
    S.burnt = false; Object.assign(S.proc, { T: 25, Th: 25, burnT: 0, P: 0, run: false, stuck: false, trip: false, heat: false, ctrl: false });
    Object.assign(S.lvl, { L: 0, Q: 0, motorN: 0, motorDir: 1, fv: 100, fvCmd: 100, pump: false, pumpOn: false, vy: false, trip: false, drain: true, drainPct: 60 });
    if (window.PLC) window.PLC.reset();
    setWater(0); S.tzGlow = 0; S.tzLamp.emissive.setHex(0); S.tzLamp.emissiveIntensity = 0; if (S.tzLight) S.tzLight.intensity = 0; S.pumpLamp.emissive.setHex(0); S.k1Lamp.emissive.setHex(0); for (const m of Object.values(S.coilLamps || {})) { m.emissive.setHex(0); m.emissiveIntensity = 0; }
    S.panelScreen.draw(["HMI", "aguardando"], "#1F2A37"); drawPlc();
    renderTray(); tip("Montagem reiniciada. Escolha uma peça na Bancada de Peças.");
  }

  const api = {
    setSp(v) { S.proc.sp = clamp(Math.round(+v || 60), 20, 200); const i = $("#b3sp"); if (i && document.activeElement !== i) i.value = S.proc.sp; updateReadings(); },
    setValveReq(v) { S.lvl.av = clamp(Math.round(+v || 0), 0, 100); updateReadings(); },
  };
  window.App3D = {
    restaurarEstado,
    releaseForce, force: S.force, _S: S, get outs() { return S.outs; },
    setTtZero, ttZero: () => ttZero, setLtZero, ltZero: () => ltZero, _lt: () => ltInfo(S.lvl.L), replaceHeater, burnt: () => S.burnt, _bub: () => (A.bub ? A.bub.count : 0), _smoke: () => A.smoke.filter(p => p.life < 1).length, _setProc: (o) => Object.assign(S.proc, o),
    _click(tag) { const c = (S.clickables || []).find(x => x.tag === tag); if (c) c.fn({}, {}); return !!c; },
    setSp: (v) => api.setSp(v), ui: S.ui, setValveReq: (v) => api.setValveReq(v), showHud: (on) => setHud(on !== false),
    start(wrap) { if (!started) { started = true; init(wrap); } else { resize(); renderHud(); renderClp(); } },
    _state: S,
    refreshHud() { if (S.renderer) { syncClp(); renderHud(); } },
    espelho(v) { S.espelho = v || null; },
    // sala de aula: painel igual ao do telão (emergência, seletora, LIGA/DESLIGA apertados, dreno e setpoints)
    painel(v) {
      const prs = (n, on) => { const b = S.btn && S.btn[n]; if (b) b.cap.position.z = b.z0 - (on ? (n === "emerg" ? 0.006 : 0.012) : 0); };
      let hud = false;
      if (v.emerg != null && S.ui.emerg !== !!v.emerg) { S.ui.emerg = !!v.emerg; prs("emerg", S.ui.emerg); hud = true; }
      if (v.selRes != null && S.ui.selRes !== !!v.selRes) { S.ui.selRes = !!v.selRes; if (window.PLC && PLC.io) PLC.io.btn.X6 = S.ui.selRes; }
      if (v.liga != null) prs("liga", !!v.liga);
      if (v.desl != null) prs("desl", !!v.desl);
      if (v.drain != null && S.lvl && (S.lvl.drain !== !!v.drain || (v.drainPct != null && S.lvl.drainPct !== +v.drainPct))) { S.lvl.drain = !!v.drain; if (v.drainPct != null) S.lvl.drainPct = clamp(Math.round(+v.drainPct || 0), 0, 100); hud = true; }
      if (v.spN != null && S.lvl && S.lvl.spN !== +v.spN) { S.lvl.spN = clamp(Math.round(+v.spN || 0), 0, 100); hud = true; }
      if (v.sp != null && S.proc && S.proc.sp !== +v.sp) { S.proc.sp = clamp(Math.round(+v.sp || 60), 20, 200); hud = true; }
      // descalibração injetada pelo professor no telão: os transmissores daqui medem com o mesmo erro (sem gravar no navegador do aluno)
      if (v.ltZero != null && ltZero !== +v.ltZero) { ltZero = Math.max(-10, Math.min(10, +v.ltZero || 0)); if (S.proc) updateReadings(); }
      if (v.ttZero != null && ttZero !== +v.ttZero) { ttZero = Math.max(-10, Math.min(10, +v.ttZero || 0)); if (S.proc) updateReadings(); }
      if (hud && S.renderer) renderHud();
    },
    estado() { return { ln: ready("ln"), tq: ready("tq"), wired: !!window.__ttWired, L: S.lvl ? S.lvl.L : 0, T: S.proc ? S.proc.T : 25, Q: S.lvl ? S.lvl.Q || 0 : 0, rot: pumpPct(), heat: !!(S.proc && S.proc.heat), drain: !!(S.lvl && S.lvl.drain), drainPct: S.lvl ? S.lvl.drainPct : 0 }; },
    renderClpTab,
    _anim(dt) { stepAnims(dt); return A; },
    _clamp() { clampCam(); return S.cam.position.toArray().map(v => +v.toFixed(2)); },
    plant() { const L = S.lvl, P = S.proc; return { L: L.L, Q: L.Q, fv: L.fv, drain: L.drain, drainPct: L.drainPct, spN: L.spN, motorN: L.motorN, sp: P ? P.sp : 60, T: P ? P.T : 25, av: L.av, fvCmd: L.fvCmd, Pbar: P ? P.P : 0, tq: ready("tq"), ln: ready("ln"), wired: !!window.__ttWired }; },
    ensaioBomba(u) { S.aaTest = u == null ? null : { u: clamp(+u || 0, 0, 100) }; if (u == null) S.tipoCtl = null; },
    ensaioPronto() { const sel = window.DRV ? window.DRV.sel : "direta"; if (!ready("ln")) return { ok: false, motivo: "Monte a bancada de nível (tanque e linha) na aba Bancada 3D." }; if (sel === "direta") return { ok: false, motivo: "A bancada está em \"Simular sem programa\" (partida direta: a bomba só liga e desliga). Desligue esse botão na aba Bancada 3D para a bomba voltar a partir pelo inversor." }; if (S.pumpBurnt) return { ok: false, motivo: "A bomba está queimada: substitua-a antes do ensaio." }; return { ok: true }; },
    tipoControle() { const C = S.tipoCtl; if (!C || C.b.length < 8) return { tipo: "sem" }; const on = C.b.filter(x => x.on); if (on.length < 8) return { tipo: "parada" }; let mn = 9, mx = -9, mud = 0, ant = null; on.forEach(x => { mn = Math.min(mn, x.v); mx = Math.max(mx, x.v); if (ant != null && Math.abs(x.v - ant) > 0.004) mud++; ant = x.v; }); const meio = on.some(x => x.v > 0.06 && x.v < 0.97);   // referência em valor intermediário = analógico, mesmo estável (PID já no setpoint não varia mais)
      return ((mx - mn > 0.04 && mud >= 3) || meio) ? { tipo: "analogico", ref: Math.round(mn * 100) + "–" + Math.round(mx * 100) } : { tipo: "onoff", ref: Math.round(mx * 100) }; },
    setLvlSp(v) { S.lvl.spN = clamp(Math.round(+v || 0), 0, 100); const i = $("#b4sp"); if (i) { i.value = S.lvl.spN; i.oninput && i.oninput({ target: i }); } updateReadings(); },
    pumpPct: () => pumpPct(),
    _fuse(on) { const F = S.fuse; if (!F) return false; F.on = !!on; F.merged.forEach(m => m.visible = on); F.origs.forEach(o => o.visible = !on); if (on) S.fuseQuality(); return true; },
    setDrain(v, pct) { S.lvl.drain = !!v; if (pct != null) S.lvl.drainPct = clamp(Math.round(+pct || 0), 0, 100); renderHud(); },
    setFv(v) { S.lvl.fvCmd = clamp(+v || 0, 0, 100); updateReadings(); },
    ready: () => ready("ln"),
    autoInstall() { for (const p of PARTS) if (p.slot && !S.installed[p.tag]) { S.sel = p.tag; install(p, p.slot); const a = S.parts[p.tag].userData.anim; a.t = 1; S.parts[p.tag].position.copy(a.to); } },
    view(k) { goView(k); },
    _tick(dt) { if (ready("tq") || ready("ln")) plcCycle(dt); if (ready("tq")) stepProc(dt); stepDrive(dt); if (ready("ln")) stepLevel(dt); if (window.MD) MD.refresh(dt); trendSample(dt); updateReadings(); },
    trends(k) { trendBig(k === false ? null : k || "all"); return TR; },
  };
})();
