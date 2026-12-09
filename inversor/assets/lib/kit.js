/* Kit comum da biblioteca: funções e materiais copiados de bancada-instrumentacao/app-3d.js (BUILD 20261115-23).
   Requer vendor/three-bundle.js carregado antes. */
(function () {
  "use strict";
  const T = window.THREE;
  const M = {};
  const v3 = (x, y, z) => new T.Vector3(x, y, z);
  function at(o, p, sc) { o.position.copy(p); if (sc) o.scale.copy(sc); return o; }
  function canvasTex(w, h, draw, rep) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  function mat(color, metal = 0.2, rough = 0.6, extra = {}) { return new T.MeshStandardMaterial(Object.assign({ color, metalness: metal, roughness: rough }, extra)); }
  function mesh(geo, m, cast = true, recv = true) { const o = new T.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = recv; return o; }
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
  function elbow(corner, d1, d2, R, r, m, parent) {
    const u = d2.clone().negate(), z = new T.Vector3().crossVectors(u, d1);
    const C = corner.clone().addScaledVector(d1, -R).addScaledVector(d2, R);
    const o = mesh(new T.TorusGeometry(R, r, 16, 18, Math.PI / 2), m);
    o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(u, d1, z));
    o.position.copy(C); parent.add(o);
    weld(corner.clone().addScaledVector(d1, -R), d1, r, parent);
    weld(corner.clone().addScaledVector(d2, R), d2, r, parent);
  }
  function weld(p, dir, r, parent) {
    const ring = mesh(new T.TorusGeometry(r * 1.02, r * 0.12, 8, 24), M.weld, false);
    ring.quaternion.setFromUnitVectors(v3(0, 0, 1), dir); ring.position.copy(p); parent.add(ring);
  }
  function pipeRun(pts, r, m, parent, opt = {}) {
    const R = opt.bend || r * 3.2, n = pts.length;
    const dirs = []; for (let i = 0; i < n - 1; i++) dirs.push(new T.Vector3().subVectors(pts[i + 1], pts[i]).normalize());
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i].clone(), b = pts[i + 1].clone();
      if (i > 0) a.addScaledVector(dirs[i], R);
      if (i < n - 2) b.addScaledVector(dirs[i], -R);
      pipe(a, b, r, m, parent);
    }
    for (let i = 1; i < n - 1; i++) elbow(pts[i], dirs[i - 1], dirs[i], R, r, m, parent);
    if (opt.flangeStart) flange(pts[0], dirs[0], r, parent);
    if (opt.flangeEnd) flange(pts[n - 1], dirs[n - 2], r, parent);
  }
  function flange(p, dir, r, parent, bolts = 6) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize()); parent.add(g);
    const R = r * 2.3;
    for (const y of [-0.009, 0.009]) g.add(at(mesh(new T.CylinderGeometry(R, R, 0.014, 32), M.flange), v3(0, y, 0)));
    for (let i = 0; i < bolts; i++) {
      const a = i / bolts * Math.PI * 2 + Math.PI / bolts;
      g.add(at(mesh(new T.CylinderGeometry(r * 0.22, r * 0.22, 0.05, 6), M.bolt), v3(Math.cos(a) * R * 0.78, 0, Math.sin(a) * R * 0.78)));
    }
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
    return { tex: t, canvas: c, draw(lines, bg = "#CFE3C9") {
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
    return { tex: t, canvas: c, draw(lines) {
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
    for (const sg of [1, -1]) {
      const z = c.z + sg * (len / 2 + 0.011);
      g.add(at(mesh(cylZ(r * 1.08, 0.022, 40), blue), v3(c.x, c.y, z)));
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; g.add(at(mesh(new T.BoxGeometry(0.004, 0.004, 0.02), blueD), v3(c.x + Math.cos(a) * r * 1.085, c.y + Math.sin(a) * r * 1.085, z))); }
      g.add(at(mesh(new T.TorusGeometry(r * 0.9, r * 0.07, 10, 40), blue), v3(c.x, c.y, z + sg * 0.011)));
    }
    const zf = c.z + len / 2 + 0.0225;
    if (scr) g.add(at(mesh(new T.CircleGeometry(r * 0.7, 40), new T.MeshBasicMaterial({ map: scr.tex })), v3(c.x, c.y, zf)));
    g.add(at(mesh(new T.CircleGeometry(r * 0.84, 40), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0, clearcoat: 1, depthWrite: false })), v3(c.x, c.y, zf + 0.001)));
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
  function handValve(parent, p, dir, r) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(v3(1, 0, 0), dir.clone().normalize()); parent.add(g);
    const body = mat(0x59616B, 0.6, 0.45), wheel = mat(0xE8A21C, 0.35, 0.45);
    g.add(at(mesh(new T.SphereGeometry(r * 1.9, 24, 14), body), v3(0, 0, 0), v3(1.25, 1, 1)));
    g.add(mesh(cylX(r * 1.3, r * 5.2, 20), body));
    for (const x of [-r * 2.6, r * 2.6]) g.add(at(mesh(cylX(r * 1.75, r * 0.5, 6), body), v3(x, 0, 0)));
    g.add(at(mesh(new T.CylinderGeometry(r * 1.0, r * 1.3, r * 2.6, 16), body), v3(0, r * 2.6, 0)));
    g.add(at(mesh(new T.CylinderGeometry(r * 1.4, r * 1.4, r * 0.5, 6), body), v3(0, r * 4.0, 0)));
    g.add(at(mesh(new T.CylinderGeometry(r * 0.3, r * 0.3, r * 3.2, 10), M.chrome), v3(0, r * 5.4, 0)));
    const w = new T.Group(); w.position.set(0, r * 6.6, 0); g.add(w);
    w.add(mesh(new T.TorusGeometry(r * 2.7, r * 0.32, 10, 28).rotateX(Math.PI / 2), wheel));
    for (let i = 0; i < 3; i++) { const sp = mesh(new T.BoxGeometry(r * 5.2, r * 0.35, r * 0.45), wheel); sp.rotation.y = i * Math.PI / 3; w.add(sp); }
    w.add(mesh(new T.CylinderGeometry(r * 0.7, r * 0.7, r * 0.7, 12), wheel));
    return g;
  }


    Object.assign(M, {
      steel: mat(0xC9D1DA, 0.85, 0.28), tank: mat(0xC9D1DA, 0.85, 0.28), water: mat(0x2E8B3E, 0.25, 0.42), steam: mat(0xF2F3F4, 0.2, 0.45), conduit: mat(0x4A4F57, 0.35, 0.5), dark: mat(0x6B7684, 0.7, 0.45), paint: mat(0x8A949F, 0.4, 0.6), alu: mat(0xC2CAD3, 0.75, 0.38),
      blue: mat(0x2F6DB5, 0.3, 0.45), blueDark: mat(0x1E3A5F, 0.3, 0.5),
      housing: mat(0xE3D4B4, 0.15, 0.5), housingDark: mat(0xCDBD98, 0.2, 0.5),
      flange: mat(0xB6BFC9, 0.85, 0.32), bolt: mat(0x5A6370, 0.8, 0.35), weld: mat(0xA9B2BC, 0.8, 0.5),
      support: mat(0x58626E, 0.5, 0.55), base: mat(0x3B434D, 0.5, 0.6), gland: mat(0x2B2F36, 0.3, 0.6), cable: mat(0x6E7782, 0.1, 0.8),
      chrome: mat(0xE6EBF0, 1, 0.12), castIron: mat(0x55606C, 0.6, 0.5), brass: mat(0xB08D57, 0.75, 0.35),
    });

  window.Kit = { T, M, v3, at, canvasTex, mat, mesh, cylX, cylZ, orientY, pipe, elbow, weld, pipeRun, flange, support, screen, smarScreen, smarHousing, gland, g_spiral, handValve };
})();
