/* Válvula solenoide ACE CREW de latão, 2/2 vias com diafragma e conector DIN, modelada de 1 prancha com várias vistas (sem manual).
   Unidade: metro; origem: centro, no piso sob o corpo; eixo da tubulação em X (entrada -X, saída +X, conforme a seta da base); etiqueta em +Z.
   Medidas estimadas pelas proporções, considerando o corpo com 72 mm de comprimento. Funcionamento ilustrativo: normalmente fechada (suposto). */
window.VY3D = ({
  id: "valvula-solenoide",
  nome: "Válvula solenoide ACE CREW · latão 2/2 vias",
  conexoes: [
    { nome: "Entrada", pos: [-0.036, 0.0139, 0] },
    { nome: "Saída", pos: [0.036, 0.0139, 0] },
    { nome: "Alimentação da bobina (conector DIN)", pos: [-0.04, 0.044, 0] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylX } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const cil = (r, h, m, x, y, z, n = 24, pai = g) => add(new T.CylinderGeometry(r, r, h, n), m, v3(x, y, z), pai);
    const latao = mat(0xCBA648, 0.85, 0.36), lataoEsc = mat(0xA9862F, 0.85, 0.42), inox = mat(0xC9C8C3, 0.9, 0.3), preto = mat(0x151618, 0.1, 0.5), pretoEsc = mat(0x0A0A0B, 0.05, 0.7), furo = mat(0x1A1408, 0.4, 0.7);

    /* ---------- corpo: câmara, dutos e as duas bocas roscadas ---------- */
    add(cylX(0.0128, 0.058, 32), latao, v3(0, 0.0139, 0));
    const camara = cil(0.0235, 0.019, latao, 0, 0.0115, 0, 36); camara.scale.z = 1.06;
    add(new T.SphereGeometry(0.0225, 32, 12, 0, PI * 2, PI / 2, PI / 2), latao, v3(0, 0.004, 0)).scale.set(1, 0.17, 1.06);
    cil(0.0085, 0.006, latao, 0, 0.003, 0.0185);                                     // ressalto frontal inferior
    for (const s of [-1, 1]) {
      add(new T.RoundedBoxGeometry(0.0165, 0.0275, 0.0295, 4, 0.0075), latao, v3(s * 0.0277, 0.0139, 0));
      add(new T.CircleGeometry(0.0102, 28), furo, v3(s * 0.03602, 0.0139, 0)).rotation.y = s * PI / 2;
      add(new T.TorusGeometry(0.0108, 0.0011, 8, 32).rotateY(PI / 2), latao, v3(s * 0.036, 0.0139, 0));
      for (const [r, dx] of [[0.0093, 0.00015], [0.0079, 0.0002], [0.0065, 0.00025]]) add(new T.TorusGeometry(r, 0.00045, 6, 28).rotateY(PI / 2), lataoEsc, v3(s * (0.036 + dx), 0.0139, 0));
      for (const z of [-0.0192, 0.0192]) cil(0.0028, 0.003, inox, s * 0.0238, 0.019, z, 12);     // pontas dos parafusos
    }
    // nervuras curvas em relevo na frente e atrás do corpo, das bocas até a câmara
    for (const s of [-1, 1]) for (const lado of [-1, 1]) add(new T.TubeGeometry(new T.CatmullRomCurve3([v3(lado * 0.021, 0.0205, s * 0.0148), v3(lado * 0.012, 0.015, s * 0.0222), v3(0, 0.0095, s * 0.0248), v3(-lado * 0.011, 0.0055, s * 0.0226)]), 14, 0.0019, 8), latao, v3(0, 0, 0));
    // seta do sentido do fluxo, na base
    const seta = new T.Shape([[-0.013, -0.003], [0.003, -0.003], [0.003, -0.007], [0.013, 0], [0.003, 0.007], [0.003, 0.003], [-0.013, 0.003]].map(p => new T.Vector2(...p)));
    add(new T.ExtrudeGeometry(seta, { depth: 0.0008, bevelEnabled: false }).rotateX(PI / 2), lataoEsc, v3(0, 0.0004, 0));

    /* ---------- tampa do diafragma: dois flanges com cantos arredondados, junta e quatro parafusos allen ---------- */
    const a = 0.0238, b = 0.0195, R = 0.0072;
    const flange = new T.Shape();
    flange.absarc(-a, -b, R, PI, PI * 1.5, false); flange.quadraticCurveTo(0, -b - R + 0.0025, a, -b - R);
    flange.absarc(a, -b, R, PI * 1.5, PI * 2, false); flange.quadraticCurveTo(a + R - 0.0035, 0, a + R, b);
    flange.absarc(a, b, R, 0, PI / 2, false); flange.quadraticCurveTo(0, b + R - 0.0025, -a, b + R);
    flange.absarc(-a, b, R, PI / 2, PI, false); flange.quadraticCurveTo(-a - R + 0.0035, 0, -a - R, -b);
    const placaF = (h, m, y, escala = 1) => add(new T.ExtrudeGeometry(flange, { depth: h - 0.0012, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1, curveSegments: 8 }).rotateX(-PI / 2).scale(escala, 1, escala), m, v3(0, y + 0.0006, 0));
    placaF(0.0055, latao, 0.0195);
    placaF(0.0016, pretoEsc, 0.025, 0.985);
    placaF(0.0055, latao, 0.0264);
    add(new T.LatheGeometry([[0.026, 0.0318], [0.0245, 0.0345], [0.019, 0.0355], [0.0178, 0.0395], [0.0155, 0.0415], [0.0001, 0.0418]].map(p => new T.Vector2(...p)), 40), latao, v3(0, 0, 0));
    for (const x of [-a, a]) for (const z of [-b, b]) {
      cil(0.0058, 0.0012, inox, x, 0.0325, z);
      cil(0.0047, 0.0075, inox, x, 0.0368, z);
      cil(0.0023, 0.0004, pretoEsc, x, 0.04062, z, 6);
    }

    /* ---------- haste do núcleo ---------- */
    cil(0.0112, 0.0062, inox, 0, 0.0448, 0, 6);
    cil(0.0093, 0.003, inox, 0, 0.0492, 0);

    /* ---------- bobina preta, porca superior e etiqueta ---------- */
    add(new T.RoundedBoxGeometry(0.047, 0.0445, 0.037, 3, 0.003), preto, v3(0.001, 0.0728, 0));
    cil(0.0118, 0.0022, inox, 0, 0.096, 0);
    cil(0.0105, 0.0058, inox, 0, 0.0998, 0, 6);
    cil(0.0055, 0.0025, inox, 0, 0.1037, 0);
    add(new T.TorusGeometry(0.0034, 0.0007, 8, 20).rotateX(PI / 2), inox, v3(0, 0.105, 0));
    const etiqueta = canvasTex(384, 230, (c, w, h) => {
      c.fillStyle = "#F4F3EF"; c.fillRect(0, 0, w, h);
      c.lineJoin = "miter"; c.lineCap = "butt";
      // monograma: "A" vermelho e "C" cinza
      c.strokeStyle = "#6E7378"; c.lineWidth = 24; c.beginPath(); c.arc(222, 82, 55, 0.75, 2 * Math.PI - 0.75); c.stroke();
      c.strokeStyle = "#F4F3EF"; c.lineWidth = 42; c.beginPath(); c.moveTo(92, 160); c.lineTo(158, 26); c.lineTo(212, 142); c.stroke();
      c.strokeStyle = "#D5401F"; c.lineWidth = 28; c.beginPath(); c.moveTo(92, 156); c.lineTo(158, 30); c.lineTo(212, 142); c.stroke();
      c.lineWidth = 17; c.beginPath(); c.moveTo(66, 118); c.lineTo(178, 104); c.stroke();
      c.fillStyle = "#D5401F"; c.font = "bold 54px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("ACE CREW", w / 2, 195, w - 30);
    });
    add(new T.PlaneGeometry(0.0345, 0.0207), new T.MeshStandardMaterial({ map: etiqueta, roughness: 0.45 }), v3(0.0005, 0.07, 0.01862));

    /* ---------- conector DIN lateral com prensa-cabo ---------- */
    add(new T.RoundedBoxGeometry(0.0095, 0.028, 0.028, 2, 0.0015), pretoEsc, v3(-0.0262, 0.077, 0));          // base sobre a bobina
    add(new T.RoundedBoxGeometry(0.025, 0.027, 0.026, 3, 0.0025), preto, v3(-0.0425, 0.0775, 0));
    for (let i = 0; i < 6; i++) add(new T.BoxGeometry(0.0009, 0.019, 0.0006), pretoEsc, v3(-0.0425 + i * 0.0019, 0.0775, 0.01315));
    cil(0.0102, 0.006, preto, -0.0415, 0.0613, 0);
    cil(0.0095, 0.012, preto, -0.0415, 0.0527, 0);
    cil(0.0102, 0.006, preto, -0.0415, 0.0467, 0, 8);
    cil(0.0045, 0.0006, pretoEsc, -0.0415, 0.0434, 0);
    add(cylX(0.0034, 0.0012, 16), inox, v3(-0.0552, 0.0785, 0));
    for (let i = 0; i < 2; i++) add(new T.BoxGeometry(0.0004, i ? 0.0045 : 0.0008, i ? 0.0008 : 0.0045), pretoEsc, v3(-0.0559, 0.0785, 0));

    /* ---------- fluxo ilustrativo (aparece com a bobina energizada) ---------- */
    const fluxo = new T.Group(); fluxo.userData.movel = true; g.add(fluxo);
    const agua = new T.MeshStandardMaterial({ color: 0x2F8FE0, emissive: 0x1B5E9E, roughness: 0.3, transparent: true, opacity: 0.85 });
    const gotas = [];
    for (let i = 0; i < 10; i++) { const o = add(new T.ConeGeometry(0.003, 0.008, 10).rotateZ(-PI / 2), agua, v3(0, 0.0139, 0), fluxo); o.userData.movel = true; gotas.push(o); }
    const posicionar = (fase) => gotas.forEach((o, i) => { const s = i < 5 ? -1 : 1, t = ((i % 5) / 5 + fase) % 1; o.position.x = s < 0 ? -0.08 + t * 0.042 : 0.039 + t * 0.042; });

    let ligada = false, fase = 0;
    posicionar(0);
    return {
      objeto: g,
      controles: [{ id: "energizada", nome: "Bobina energizada (válvula aberta)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { ligada = v > 0; fluxo.visible = ligada; } }],
      animar: dt => { if (ligada) { fase = (fase + Math.min(dt, 0.1) * 0.7) % 1; posicionar(fase); } },
    };
  },
});
