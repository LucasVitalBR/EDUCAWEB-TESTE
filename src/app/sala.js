// Laboratório de eletromecânica: o MESMO cenário da Bancada de Nível 3D (NívelWEB, BUILD 253, app-3d.js):
// buildRoom, buildRealBench, wegMotor e o monitor animado, copiados sem alteração de geometria.
// Unidades em metros; quem chama aplica a escala. Para atualizar, copie de novo os mesmos trechos do NívelWEB.
import * as T from 'three';

const v3 = (x, y, z) => new T.Vector3(x, y, z);
const S = {};   // estado do monitor animado da bancada do fundo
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
  // parede da frente (antes não existia: aparecia o fundo branco do cenário). Mural desenhado no código.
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


export function criarSala() {
  const g = new T.Group();
  buildRoom(g);
  g.traverse((o) => { if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && Math.abs(o.rotation.x + Math.PI / 2) < 1e-6) o.receiveShadow = true; });   // piso recebe sombra
  return g;
}
// anima a tela do computador da bancada do fundo (chamar no laço, com o tempo em segundos)
let ultimo = -1;
export function animarSala(t) { if (t - ultimo < 0.1) return; ultimo = t; drawPcScreen(t); }
