// Laboratório de eletromecânica: mesmo fundo da bancada de controle de nível (copiado de controle-nivel-simples/app-3d.js, buildRoom).
// Unidades em metros; quem chama aplica a escala.
import * as T from 'three';

const v3 = (x, y, z) => new T.Vector3(x, y, z);
function at(o, p) { o.position.copy(p); return o; }
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const mat = (color, metal = 0.2, rough = 0.6, extra = {}) => new T.MeshStandardMaterial(Object.assign({ color, metalness: Math.min(metal, 0.35), roughness: Math.max(rough, 0.4) }, extra));
function mesh(geo, m, cast = false, recv = false) { const o = new T.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = recv; return o; }
function pipe(a, b, r, m, parent) {
  const d = new T.Vector3().subVectors(b, a);
  const o = mesh(new T.CylinderGeometry(r, r, d.length(), 16), m);
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize()); parent.add(o);
}

export function criarSala() {
  const g = new T.Group();
  buildRoom(g);
  g.getObjectByProperty('type', 'Mesh').receiveShadow = true;   // piso
  return g;
}

function buildRoom(scene) {
  const RX = 5, RZ0 = -4, RZ1 = 5, RH = 3.2;
  // Piso granitina leve: mantém a referência visual de chão com textura procedural de baixa resolução.
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#CFCAC2"; g.fillRect(0, 0, w, h);
    const cols = ["#8E8A84", "#6F6B66", "#A9A39A", "#E8E4DC", "#B8B0A3", "#5E5A55", "#D9D3C8"];
    for (let k = 0; k < 5200; k++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; const sz = Math.random() < 0.85 ? 1 + Math.random() * 2 : 2 + Math.random() * 4; g.globalAlpha = 0.3 + Math.random() * 0.5; g.fillRect(Math.random() * w, Math.random() * h, sz, sz * (0.6 + Math.random() * 0.8)); }
    g.globalAlpha = 1; g.strokeStyle = "#9C968D"; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  }, [10, 9]);
  const floor = mesh(new T.PlaneGeometry(RX * 2, RZ1 - RZ0), mat(0xffffff, 0, 0.8, { map: floorTex }), false, false);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (RZ0 + RZ1) / 2); scene.add(floor);
  // paredes brancas
  const wall = mat(0xF3F4F5, 0.0, 0.85);
  const back = mesh(new T.PlaneGeometry(RX * 2, RH), wall, false, true); back.position.set(0, RH / 2, RZ0); scene.add(back);
  const left = mesh(new T.PlaneGeometry(RZ1 - RZ0, RH), wall, false, true); left.rotation.y = Math.PI / 2; left.position.set(-RX, RH / 2, (RZ0 + RZ1) / 2); scene.add(left);
  const right = mesh(new T.PlaneGeometry(RZ1 - RZ0, RH), wall, false, true); right.rotation.y = -Math.PI / 2; right.position.set(RX, RH / 2, (RZ0 + RZ1) / 2); scene.add(right);
  // forro com luminárias de LED
  const ceil = mesh(new T.PlaneGeometry(RX * 2, RZ1 - RZ0), mat(0xF7F7F6, 0, 0.9), false, true);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, RH, (RZ0 + RZ1) / 2); scene.add(ceil);
  const ledM = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.6 });
  for (const x of [-2.6, 0, 2.6]) for (const z of [-2.4, 0.4, 3.2]) {
    scene.add(at(mesh(new T.BoxGeometry(0.62, 0.02, 0.62), mat(0xDADDE0, 0.3, 0.5), false), v3(x, RH - 0.01, z)));
    scene.add(at(mesh(new T.PlaneGeometry(0.56, 0.56).rotateX(Math.PI / 2), ledM, false, false), v3(x, RH - 0.022, z)));
  }
  // rodapé de granito
  const skirt = mat(0x8F8C86, 0.05, 0.4);
  scene.add(at(mesh(new T.BoxGeometry(RX * 2, 0.08, 0.02), skirt, false), v3(0, 0.04, RZ0 + 0.01)));
  scene.add(at(mesh(new T.BoxGeometry(0.02, 0.08, RZ1 - RZ0), skirt, false), v3(-RX + 0.01, 0.04, (RZ0 + RZ1) / 2)));
  scene.add(at(mesh(new T.BoxGeometry(0.02, 0.08, RZ1 - RZ0), skirt, false), v3(RX - 0.01, 0.04, (RZ0 + RZ1) / 2)));
  // janelas com caixilho azul
  const blue = mat(0x1E4FB4, 0.35, 0.45), glass = new T.MeshBasicMaterial({ color: 0xDDE7F1 }); // céu claro sem emissão: não estoura o brilho (bloom)
  const windowAt = (cx) => {
    const W = 2.0, H = 1.95, y0 = 0.95, z = RZ0 + 0.02;
    scene.add(at(mesh(new T.PlaneGeometry(W, H), glass, false, false), v3(cx, y0 + H / 2, z)));
    const bar = (w, h, x, y) => scene.add(at(mesh(new T.BoxGeometry(w, h, 0.05), blue, false), v3(x, y, z + 0.02)));
    bar(W + 0.08, 0.07, cx, y0); bar(W + 0.08, 0.07, cx, y0 + H); bar(0.07, H, cx - W / 2, y0 + H / 2); bar(0.07, H, cx + W / 2, y0 + H / 2); bar(0.05, H, cx, y0 + H / 2);
    for (let i = 1; i < 10; i++) bar(W, 0.025, cx, y0 + i * H / 10);
    scene.add(at(mesh(new T.BoxGeometry(W + 0.2, 0.03, 0.12), mat(0xE6E7E8, 0.05, 0.5), false), v3(cx, y0 - 0.03, z + 0.06)));
  };
  windowAt(-1.55); windowAt(1.75);
  // ar-condicionado
  const ac = new T.Group(); ac.position.set(0.1, 3.0, RZ0 + 0.13); scene.add(ac);
  ac.add(mesh(new T.BoxGeometry(1.0, 0.26, 0.22), mat(0xFAFAFA, 0.05, 0.4)));
  ac.add(at(mesh(new T.BoxGeometry(0.92, 0.04, 0.02), mat(0xD8DADC, 0.1, 0.5)), v3(0, -0.09, 0.11)));
  // placa ELETROMECÂNICA
  scene.add(at(mesh(new T.PlaneGeometry(0.42, 0.1), new T.MeshStandardMaterial({ map: canvasTex(420, 100, c => { c.fillStyle = "#2E9A4E"; c.fillRect(0, 0, 420, 100); c.fillStyle = "#fff"; c.font = "bold 36px Arial"; c.textAlign = "center"; c.fillText("ELETROMECÂNICA", 210, 64); }), roughness: 0.5 }), false), v3(0.1, 2.22, RZ0 + 0.012)));
  // caixas elétricas e eletroduto azul
  const box = (x, y, w, h) => { scene.add(at(mesh(new T.BoxGeometry(w, h, 0.14), mat(0xD9D9D6, 0.15, 0.55)), v3(x, y, RZ0 + 0.07))); scene.add(at(mesh(new T.BoxGeometry(0.06, 0.03, 0.02), mat(0x555A60)), v3(x + w * 0.3, y, RZ0 + 0.15))); };
  box(-0.25, 1.25, 0.36, 0.42); box(0.75, 1.25, 0.26, 0.32);
  const cond = mat(0x6FA9E0, 0.1, 0.45);
  pipe(v3(0.3, 1.0, RZ0 + 0.04), v3(0.3, 2.75, RZ0 + 0.04), 0.018, cond, scene);
  pipe(v3(-0.6, 0.95, RZ0 + 0.04), v3(1.1, 0.95, RZ0 + 0.04), 0.016, cond, scene);
  pipe(v3(-0.25, 0.95, RZ0 + 0.04), v3(-0.25, 1.04, RZ0 + 0.04), 0.014, cond, scene);
  scene.add(at(mesh(new T.BoxGeometry(0.12, 0.07, 0.05), mat(0x2F6DB5, 0.2, 0.5)), v3(-0.55, 0.92, RZ0 + 0.04)));
  // armários brancos (fundo, à direita)
  const white = mat(0xCDD2D8, 0.05, 0.42), handle = mat(0x2B2F36, 0.5, 0.4);
  const cabinet = (x, z, w, h, d, doors, rotY = 0) => {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
    g.add(at(mesh(new T.BoxGeometry(w, h, d), white), v3(0, h / 2 + 0.03, 0)));
    g.add(at(mesh(new T.BoxGeometry(w * 0.96, 0.03, d * 0.9), mat(0x9AA0A6)), v3(0, 0.015, 0)));
    for (let i = 1; i < doors; i++) g.add(at(mesh(new T.BoxGeometry(0.004, h * 0.98, 0.004), mat(0xC9CCCF)), v3(-w / 2 + i * w / doors, h / 2 + 0.03, d / 2 + 0.002)));
    if (doors === 2) for (const sx of [-1, 1]) g.add(at(mesh(new T.BoxGeometry(0.012, 0.14, 0.02), handle), v3(sx * 0.04, h * 0.62, d / 2 + 0.01)));
    return g;
  };
  cabinet(2.55, RZ0 + 0.32, 1.05, 1.65, 0.55, 2);
  cabinet(3.75, RZ0 + 0.32, 0.8, 1.55, 0.55, 2);
  // paredes de armários embutidos nas laterais
  const wardrobe = (x, z0, z1, rot) => { const len = z1 - z0, n = Math.round(len / 0.9); const g = new T.Group(); g.position.set(x, 0, (z0 + z1) / 2); g.rotation.y = rot; scene.add(g);
    g.add(at(mesh(new T.BoxGeometry(len, 2.9, 0.6), white), v3(0, 1.48, 0)));
    g.add(at(mesh(new T.BoxGeometry(len, 0.08, 0.58), mat(0x8F8C86, 0.05, 0.4)), v3(0, 0.04, 0)));
    for (let i = 1; i < n; i++) g.add(at(mesh(new T.BoxGeometry(0.006, 2.85, 0.006), mat(0xC5C9CD)), v3(-len / 2 + i * len / n, 1.5, 0.302)));
    for (let i = 0; i < n; i++) g.add(at(mesh(new T.BoxGeometry(len / n * 0.96, 0.006, 0.006), mat(0xD5D8DB)), v3(-len / 2 + (i + 0.5) * len / n, 2.25, 0.302)));
  };
  wardrobe(RX - 0.3, -1.2, RZ1, -Math.PI / 2);
  wardrobe(-RX + 0.3, 1.0, RZ1, Math.PI / 2);
  // bancada didática de alumínio (fundo, à esquerda)
  const alu = mat(0xC9CED4, 0.7, 0.35), top = mat(0x3B4048, 0.2, 0.6);
  const tb = new T.Group(); tb.position.set(-3.3, 0, RZ0 + 0.55); scene.add(tb);
  const post = (x, z, h, y0 = 0.08) => tb.add(at(mesh(new T.BoxGeometry(0.04, h, 0.04), alu), v3(x, y0 + h / 2, z)));
  for (const x of [-0.72, 0.72]) for (const z of [-0.33, 0.33]) post(x, z, 0.8);
  for (const x of [-0.72, 0.72]) post(x, -0.33, 1.2, 0.88);
  tb.add(at(mesh(new T.BoxGeometry(1.5, 0.03, 0.72), top), v3(0, 0.88, 0)));
  tb.add(at(mesh(new T.BoxGeometry(1.48, 0.02, 0.7), mat(0x2B2F36, 0.2, 0.7)), v3(0, 0.12, 0)));
  tb.add(at(mesh(new T.BoxGeometry(1.48, 0.04, 0.04), alu), v3(0, 2.08, -0.33)));
  for (const x of [-0.7, 0.7]) for (const z of [-0.3, 0.3]) tb.add(at(mesh(new T.CylinderGeometry(0.035, 0.035, 0.03, 16).rotateZ(Math.PI / 2), mat(0x3B4048)), v3(x, 0.04, z)));
  const panelTex = canvasTex(740, 600, (c) => {
    c.fillStyle = "#EEF0F2"; c.fillRect(0, 0, 740, 600);
    c.strokeStyle = "#C3C8CE"; c.lineWidth = 3; for (const y of [120, 250, 420]) { c.beginPath(); c.moveTo(0, y); c.lineTo(740, y); c.stroke(); }
    for (let i = 0; i < 3; i++) { c.fillStyle = "#fff"; c.fillRect(150 + i * 150, 10, 110, 100); c.strokeStyle = "#555"; c.strokeRect(150 + i * 150, 10, 110, 100); c.beginPath(); c.arc(205 + i * 150, 95, 60, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); c.beginPath(); c.moveTo(205 + i * 150, 95); c.lineTo(185 + i * 150, 45); c.strokeStyle = "#B83A2E"; c.stroke(); }
    for (let i = 0; i < 3; i++) { c.fillStyle = "#DDE1E5"; c.fillRect(30 + i * 230, 140, 200, 100); c.fillStyle = "#2B2F36"; c.fillRect(110 + i * 230, 160, 60, 70); c.fillStyle = "#5B6B80"; c.fillRect(40 + i * 230, 160, 50, 60); }
    c.fillStyle = "#2B2F36"; for (let i = 0; i < 4; i++) c.fillRect(150 + i * 70, 280, 50, 110);
    c.fillStyle = "#5B6B80"; c.fillRect(30, 280, 90, 110);
    c.fillStyle = "#B83A2E"; c.beginPath(); c.arc(60, 500, 26, 0, 7); c.fill(); c.fillStyle = "#E8C21C"; c.beginPath(); c.arc(60, 500, 36, 0, 7); c.globalCompositeOperation = "destination-over"; c.fill(); c.globalCompositeOperation = "source-over";
    const btn = [["#B83A2E", 150], ["#2E8B4A", 210], ["#E87722", 270], ["#2F6DB5", 330]]; btn.forEach(([col, x]) => { c.fillStyle = col; c.beginPath(); c.arc(x, 500, 16, 0, 7); c.fill(); });
    for (let i = 0; i < 18; i++) { c.fillStyle = i % 3 === 0 ? "#B83A2E" : i % 3 === 1 ? "#1F2A37" : "#2F6DB5"; c.beginPath(); c.arc(420 + (i % 9) * 34, 470 + Math.floor(i / 9) * 50, 8, 0, 7); c.fill(); }
  });
  tb.add(at(mesh(new T.PlaneGeometry(1.4, 1.14), new T.MeshStandardMaterial({ map: panelTex, roughness: 0.6 }), false), v3(0, 1.48, -0.31)));
  tb.add(at(mesh(new T.BoxGeometry(1.42, 1.16, 0.02), mat(0xDADDE0, 0.1, 0.6)), v3(0, 1.48, -0.33)));
  const mon = new T.Group(); mon.position.set(0.35, 1.25, -0.05); tb.add(mon);
  mon.add(at(mesh(new T.BoxGeometry(0.42, 0.27, 0.025), mat(0x1F2328, 0.3, 0.4)), v3(0, 0.08, 0)));
  mon.add(at(mesh(new T.PlaneGeometry(0.39, 0.24), new T.MeshStandardMaterial({ color: 0x0E1622, emissive: 0x16304F, emissiveIntensity: 0.6 }), false), v3(0, 0.08, 0.013)));
  mon.add(at(mesh(new T.BoxGeometry(0.03, 0.2, 0.03), mat(0x2B2F36)), v3(0, -0.12, -0.05)));
  tb.add(at(mesh(new T.BoxGeometry(0.42, 0.02, 0.15), mat(0x1F2328)), v3(0.2, 0.9, 0.15)));
  // caixa de acrílico com motor embaixo
  tb.add(at(mesh(new T.BoxGeometry(0.62, 0.38, 0.5), new T.MeshPhysicalMaterial({ color: 0xE6F0F8, transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false }), false, false), v3(-0.1, 0.33, 0)));
  tb.add(at(mesh(new T.CylinderGeometry(0.08, 0.08, 0.2, 24).rotateZ(Math.PI / 2), mat(0x2F5FA0, 0.4, 0.4)), v3(-0.1, 0.25, 0)));
  tb.add(at(mesh(new T.CylinderGeometry(0.07, 0.07, 0.07, 24).rotateZ(Math.PI / 2), mat(0x1F2328, 0.4, 0.5)), v3(0.5, 0.2, 0.15)));
  // cone
  const cone = new T.Group(); cone.position.set(-2.35, 0, RZ0 + 0.6); scene.add(cone);
  cone.add(at(mesh(new T.BoxGeometry(0.34, 0.03, 0.34), mat(0x1F2328, 0.1, 0.8)), v3(0, 0.015, 0)));
  cone.add(at(mesh(new T.ConeGeometry(0.12, 0.6, 28, 1, true), mat(0xF26A21, 0.1, 0.5)), v3(0, 0.33, 0)));
  for (const y of [0.25, 0.4]) cone.add(at(mesh(new T.CylinderGeometry(0.12 - y * 0.17, 0.12 - (y - 0.05) * 0.17, 0.06, 28, 1, true), mat(0xF4F4F4, 0.1, 0.4)), v3(0, y + 0.03, 0)));
  // carrinho com motores (fundo, à direita)
  const cart = new T.Group(); cart.position.set(4.25, 0, -2.3); cart.rotation.y = -Math.PI / 2; scene.add(cart);
  for (const x of [-0.5, 0.5]) for (const z of [-0.3, 0.3]) cart.add(at(mesh(new T.BoxGeometry(0.035, 0.82, 0.035), alu), v3(x, 0.47, z)));
  cart.add(at(mesh(new T.BoxGeometry(1.06, 0.03, 0.66), white), v3(0, 0.88, 0)));
  cart.add(at(mesh(new T.BoxGeometry(1.04, 0.02, 0.64), white), v3(0, 0.2, 0)));
  for (const x of [-0.25, 0.1]) { cart.add(at(mesh(new T.CylinderGeometry(0.075, 0.075, 0.18, 24).rotateZ(Math.PI / 2), mat(0x2F6DB5, 0.4, 0.4)), v3(x, 0.3, 0.05))); }
  cart.add(at(mesh(new T.BoxGeometry(0.03, 0.8, 0.6), white), v3(0.5, 1.3, 0)));
  for (let i = 0; i < 10; i++) cart.add(at(mesh(new T.CylinderGeometry(0.018, 0.018, 0.01, 12).rotateZ(Math.PI / 2), mat([0xB83A2E, 0x2E8B4A, 0xE8C21C, 0x1F2328][i % 4])), v3(0.48, 1.15 + Math.floor(i / 5) * 0.2, -0.2 + (i % 5) * 0.1)));
}
