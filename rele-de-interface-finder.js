/* Relé de interface Finder MasterBASIC (série 39, 6,2 mm) com relé 34.51 de 12 V, modelado de 1 prancha com várias vistas.
   Unidade: metro; origem: centro, face de baixo; face com os dados em +Z (como na "vista frontal" da prancha).
   Largura de 6,2 mm da série; contorno e demais medidas estimados pela prancha (94 mm de comprimento). Funcionamento simplificado. */
window.KA3D = ({
  id: "rele-de-interface-finder",
  nome: "Relé de interface Finder MasterBASIC · 12 V",
  conexoes: [
    { nome: "A1 (bobina)", pos: [-0.0364, 0.0545, 0] },
    { nome: "A2 (bobina)", pos: [-0.0443, 0.0332, 0] },
    { nome: "14 (NA)", pos: [0.0372, 0.0545, 0] },
    { nome: "11 (comum)", pos: [0.0469, 0.0302, 0] },
    { nome: "12 (NF)", pos: [0.0469, 0.0079, 0] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh } = kit;
    const g = new T.Group(), PI = Math.PI, E = 0.0062;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const azul = mat(0x0F65BC, 0.05, 0.5), azulEsc = mat(0x0B4F97, 0.05, 0.55), preto = mat(0x141517, 0.05, 0.55), furo = mat(0x05080C, 0, 0.9);

    // posições medidas na vista frontal da prancha (pixels)
    const X = px => (px - 277) * 0.000197, Y = py => (505 - py) * 0.000195;
    const texto = (c, s, x, y, px, alinha = "center", peso = "bold", cor = "#FFFFFF", max) => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y, max); };
    // adesivo transparente desenhado nas coordenadas da prancha
    const adesivo = (x0, y0, x1, y1, z, desenhar, res) => {
      const w = X(x1) - X(x0), h = Y(y0) - Y(y1), W = Math.min(512, Math.round((x1 - x0) * res)), H = Math.min(512, Math.round((y1 - y0) * res));
      const m = new T.MeshStandardMaterial({ map: canvasTex(W, H, c => { c.save(); c.scale(W / (x1 - x0), H / (y1 - y0)); c.translate(-x0, -y0); desenhar(c); c.restore(); }), transparent: true, depthWrite: false, roughness: 0.55 });
      return add(new T.PlaneGeometry(w, h), m, v3((X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, z));
    };
    const bloco = (x0, y0, x1, y1, z0, z1, m) => add(new T.BoxGeometry(X(x1) - X(x0), Y(y0) - Y(y1), z1 - z0), m, v3((X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, (z0 + z1) / 2));

    /* ---------- corpo azul, com o contorno em degraus ---------- */
    const contorno = [[138, 72], [418, 72], [418, 180], [460, 182], [466, 215], [466, 262], [440, 268], [440, 315], [512, 318], [515, 350], [495, 356], [495, 372], [515, 378], [515, 440], [495, 446], [515, 452], [515, 488], [500, 490], [330, 490], [325, 483], [215, 483], [210, 490], [190, 490], [190, 502], [62, 502], [52, 494], [52, 400], [78, 395], [78, 378], [52, 372], [52, 300], [60, 292], [100, 290], [104, 262], [92, 258], [92, 182], [138, 178]];
    const forma = new T.Shape(contorno.map(([x, y]) => new T.Vector2(X(x), Y(y))));
    add(new T.ExtrudeGeometry(forma, { depth: E - 0.0006, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0003, bevelSegments: 1 }), azul, v3(0, 0, -E / 2 + 0.0003));
    // pequenos recortes quadrados nas bordas das duas faces e frisos entre os degraus
    for (const [x, y] of [[148, 84], [400, 84], [106, 192], [150, 192], [405, 105], [66, 306], [110, 306], [452, 332], [500, 332], [66, 440], [105, 494], [150, 476], [350, 476], [482, 460], [482, 400], [400, 192]])
      for (const s of [-1, 1]) bloco(x - 4, y - 5, x + 4, y + 5, s * E / 2 - 0.00015, s * E / 2 + 0.0001, furo);
    add(new T.CylinderGeometry(0.0012, 0.0012, E + 0.0002, 14), furo, v3(X(385), Y(167), 0)).rotation.x = PI / 2;
    add(new T.CylinderGeometry(0.0012, 0.0012, E + 0.0002, 14), furo, v3(X(190), Y(402), 0)).rotation.x = PI / 2;
    // entradas dos fios nas pontas (faces estreitas)
    for (const [px, py] of [[92, 222], [52, 340], [466, 222], [515, 400], [515, 470], [52, 440]]) {
      const s = px < 277 ? -1 : 1;
      add(new T.BoxGeometry(0.0006, 0.0046, 0.0038), furo, v3(X(px) + s * 0.0001, Y(py), 0));
      add(new T.BoxGeometry(0.0007, 0.0016, 0.0022), mat(0x9AA0A6, 0.8, 0.35), v3(X(px) + s * 0.00015, Y(py) - 0.001, 0));
    }

    /* ---------- relé preto encaixado, trava superior, LED e trava do trilho ---------- */
    bloco(221, 74, 362, 161, -E / 2 - 0.0002, E / 2 + 0.0002, preto);
    adesivo(222, 76, 360, 160, E / 2 + 0.00025, c => {
      const logo = (x, y, r) => { c.strokeStyle = "#fff"; c.lineWidth = 2.4; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x - r * 0.45, y + r * 0.6); c.lineTo(x - r * 0.45, y - r * 0.2); c.lineTo(x + r * 0.5, y - r * 0.2); c.moveTo(x, y + r * 0.6); c.lineTo(x, y - r * 0.55); c.stroke(); };
      logo(238, 93, 9); texto(c, "finder", 251, 94, 19, "left"); texto(c, "G42", 338, 93, 13);
      texto(c, "34.51.7.012.0010", 229, 113, 11.5, "left");
      c.strokeStyle = "#fff"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(332, 105); c.lineTo(342, 118); c.lineTo(322, 118); c.closePath(); c.stroke(); c.beginPath(); c.arc(300, 131, 8, 0, 7); c.stroke(); texto(c, "RINA", 332, 132, 12);
      texto(c, "12V ⎓   6A 250V~", 233, 150, 13, "left");
    }, 3.7);
    const trava = mat(0x1B1C1F, 0.05, 0.6);
    bloco(364, 50, 416, 74, -0.0038, 0.0038, trava);
    for (const x of [366, 386, 406]) bloco(x - 1, 38, x + 9, 52, -0.0038, 0.0038, trava);
    for (const x of [380, 400]) bloco(x - 3, 54, x + 3, 66, 0.0036, 0.0039, furo);
    bloco(38, 456, 70, 504, -E / 2 - 0.0001, E / 2 + 0.0001, trava);
    bloco(44, 470, 54, 492, E / 2, E / 2 + 0.0004, furo);
    bloco(174, 68, 218, 82, -E / 2, E / 2, azul);
    const matLed = new T.MeshStandardMaterial({ color: 0x1F8F3A, emissive: 0x000000, roughness: 0.25 });
    const led = add(new T.SphereGeometry(0.0022, 16, 10, 0, PI * 2, 0, PI / 2), matLed, v3(X(196), Y(68), 0)); led.userData.movel = true;

    /* ---------- face com os dados ---------- */
    adesivo(182, 176, 400, 322, E / 2 + 0.00035, c => {
      c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.arc(240, 196, 13, 0, 7); c.stroke(); c.beginPath(); c.moveTo(234, 204); c.lineTo(234, 193); c.lineTo(247, 193); c.moveTo(240, 204); c.lineTo(240, 187); c.stroke();
      texto(c, "finder", 257, 197, 26, "left"); texto(c, "MasterBASIC", 298, 222, 16);
      c.lineWidth = 1; c.strokeRect(186, 240, 208, 62); c.beginPath(); c.moveTo(232, 240); c.lineTo(232, 302); c.moveTo(314, 240); c.lineTo(314, 302); c.moveTo(186, 258); c.lineTo(394, 258); c.stroke();
      texto(c, "UN DC", 209, 249, 10); texto(c, "INTERFACE", 273, 249, 10); texto(c, "RELÉ", 354, 249, 10);
      ["6V", "12V", "24V"].forEach((v, i) => { const y = 266 + i * 13, n = ["006", "012", "024"][i]; texto(c, v, 209, y, 9.5); texto(c, "39.01.0." + n + ".0060", 273, y, 9, "center", "bold", "#fff", 78); texto(c, "34.51.7." + n + ".0010", 354, y, 9, "center", "bold", "#fff", 76); });
      texto(c, "SOCKET  93.01.7.024", 186, 314, 11, "left");
    }, 2.35);
    adesivo(182, 326, 400, 395, E / 2 + 0.00035, c => {
      c.strokeStyle = "#fff"; c.lineWidth = 1; c.strokeRect(186, 329, 208, 62); c.beginPath(); c.moveTo(232, 329); c.lineTo(232, 391); c.moveTo(314, 329); c.lineTo(314, 391); c.moveTo(186, 347); c.lineTo(394, 347); c.stroke();
      texto(c, "UN DC", 209, 338, 10); texto(c, "INTERFACE", 273, 338, 10); texto(c, "SSR", 354, 338, 10);
      ["6V", "12V", "24V"].forEach((v, i) => { const y = 355 + i * 13, n = ["006", "012", "024"][i]; texto(c, v, 209, y, 9.5); texto(c, "39.70.7." + n + ".xxxx", 273, y, 9, "center", "bold", "#fff", 78); texto(c, "34.81.7." + n + ".xxxx", 354, y, 9, "center", "bold", "#fff", 76); });
    }, 2.35);
    adesivo(122, 396, 440, 474, E / 2 + 0.00035, c => {
      const selo = (x, y, r, s, t) => { c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); texto(c, s, x, y + 1, t); };
      selo(146, 416, 13, "ⱷ", 18); texto(c, "6A 250V", 147, 443, 10); selo(200, 418, 13, "CSA", 9);
      texto(c, "c", 233, 420, 11); texto(c, "ЯL", 254, 415, 25); texto(c, "us", 283, 420, 12); texto(c, "E191728", 258, 434, 9);
      selo(322, 410, 12, "UK", 10); texto(c, "CE", 228, 454, 22); texto(c, "Made in EU", 273, 454, 11);
      ["IND. CONT. EQ. 17RZ", "38 SERIES ONLY WITH", "34 SERIES RELAY"].forEach((s, i) => texto(c, s, 313, 434 + i * 13, 11, "left", "bold", "#fff", 122));
    }, 1.65);
    // símbolos dos bornes, à esquerda e à direita
    const traco = (c, pontos) => { c.strokeStyle = "#fff"; c.lineWidth = 1.6; c.beginPath(); pontos.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
    const ponto = (c, x, y) => { c.strokeStyle = "#fff"; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.stroke(); };
    adesivo(64, 205, 182, 405, E / 2 + 0.0004, c => {
      texto(c, "A1", 122, 223, 14); ponto(c, 122, 238); traco(c, [[127, 238], [170, 238], [170, 292], [164, 286]]);
      texto(c, "COIL", 141, 318, 12); texto(c, "A2", 82, 328, 14); ponto(c, 82, 342); traco(c, [[87, 342], [130, 342], [130, 390], [124, 384]]); texto(c, "RINA", 157, 392, 13);
    }, 2.4);
    adesivo(398, 205, 520, 485, E / 2 + 0.0004, c => {
      texto(c, "14", 447, 222, 14); ponto(c, 447, 235); traco(c, [[402, 235], [442, 235]]); texto(c, "NO", 448, 250, 13);
      texto(c, "11(13+)", 478, 366, 11.5); ponto(c, 479, 379); traco(c, [[438, 432], [438, 379], [474, 379]]); traco(c, [[433, 424], [438, 434], [443, 424]]); texto(c, "COM", 481, 392, 12);
      traco(c, [[452, 462], [458, 468], [483, 468]]); ponto(c, 488, 468); texto(c, "12", 488, 454, 14); texto(c, "NC", 488, 479, 11);
    }, 1.85);
    // marca em relevo atrás
    const verso = canvasTex(256, 96, (c, w, h) => { c.fillStyle = "#0F65BC"; c.fillRect(0, 0, w, h); c.strokeStyle = "#5C9BD9"; c.lineWidth = 4; c.strokeRect(5, 5, w - 10, h - 10); c.beginPath(); c.arc(44, 48, 19, 0, 7); c.stroke(); texto(c, "finder", 150, 50, 44, "center", "bold", "#5C9BD9"); });
    add(new T.PlaneGeometry(0.027, 0.0101), new T.MeshStandardMaterial({ map: verso, roughness: 0.5 }), v3(X(272), Y(290), -E / 2 - 0.0002)).rotation.y = PI;
    bloco(200, 88, 376, 160, -E / 2 - 0.0001, -E / 2 + 0.0001, azulEsc);

    /* ---------- marcador do contato fechado ---------- */
    const matSinal = new T.MeshBasicMaterial({ color: 0x39FF6A, toneMapped: false });
    const sinal = add(new T.CircleGeometry(0.0013, 18), matSinal, v3(0, 0, E / 2 + 0.0007)); sinal.userData.movel = true;
    const energizar = ligado => {
      matLed.color.set(ligado ? 0x4CFF70 : 0x1F8F3A); matLed.emissive.set(ligado ? 0x2BEA55 : 0x000000);
      sinal.position.set(X(ligado ? 422 : 470), Y(ligado ? 235 : 468), E / 2 + 0.0007);
    };

    return {
      objeto: g,
      controles: [{ id: "bobina", nome: "Bobina energizada (A1-A2)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => energizar(v > 0) }],
    };
  },
});
