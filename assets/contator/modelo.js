/* Contator tripolar WEG CWBS25 com auxiliares 1NA + 1NF, modelado de 1 prancha com várias vistas.
   Unidade: metro; origem: centro da base, face de baixo; frente em +Z. 45 × 85 × 93 mm (L × A × P): medidas publicadas pela WEG para o tamanho CWB25 a 38 com bobina CA;
   detalhes estimados pela prancha. Funcionamento simplificado. */
Biblioteca.registrar({
  id: "contator",
  nome: "Contator WEG CWBS25 · 3 polos + 1NA 1NF",
  conexoes: [
    { nome: "Entrada de força 1L1 3L2 5L3", pos: [0, 0.081, 0.018] },
    { nome: "Saída para o motor 2T1 4T2 6T3", pos: [0, 0.002, 0.018] },
    { nome: "Bobina A1 / A2", pos: [0.015, 0.0545, 0.045] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylZ } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const bloco = (x0, x1, y0, y1, z0, z1, m, pai = g) => add(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m, v3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), pai);
    const claro = mat(0x95A6CB, 0.02, 0.6), claroEsc = mat(0x7C8CB3, 0.02, 0.65), preto = mat(0x191A1D, 0.05, 0.55), pretoEsc = mat(0x08090A, 0, 0.85);
    const azul = mat(0x123E85, 0.08, 0.45), aco = mat(0x9FB0B4, 0.85, 0.32), latao = mat(0xB9A468, 0.8, 0.4);
    const texto = (c, s, x, y, px, cor = "#17181B", peso = "bold") => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, x, y); };

    // posições medidas na vista frontal da prancha (pixels)
    const X = px => (px - 205) * 0.0001667, Y = py => (490 - py) * 0.0001848;
    const rotulo = (s, px, py, z, larg = 0.011, alt = 0.0045) => add(new T.PlaneGeometry(larg, alt), new T.MeshStandardMaterial({
      map: canvasTex(Math.round(larg * 12000), Math.round(alt * 12000), (c, w, h) => texto(c, s, w / 2, h / 2 + 1, h * 0.76)), transparent: true, depthWrite: false, roughness: 0.6 }), v3(X(px), Y(py), z));

    /* ---------- base preta: chapa de fixação com furos de chave e corpo traseiro ---------- */
    const chapa = new T.Shape();
    chapa.moveTo(-0.0225, 0.002); chapa.quadraticCurveTo(-0.0225, 0, -0.0205, 0); chapa.lineTo(0.0205, 0); chapa.quadraticCurveTo(0.0225, 0, 0.0225, 0.002);
    chapa.lineTo(0.0225, 0.083); chapa.quadraticCurveTo(0.0225, 0.085, 0.0205, 0.085); chapa.lineTo(-0.0205, 0.085); chapa.quadraticCurveTo(-0.0225, 0.085, -0.0225, 0.083); chapa.closePath();
    for (const x of [-0.017, 0.017]) {
      const alto = new T.Path(); alto.moveTo(x - 0.0013, 0.0803); alto.absarc(x, 0.0825, 0.0013, PI, 0, true); alto.lineTo(x + 0.0013, 0.0803); alto.absarc(x, 0.0785, 0.0024, 1.0, PI - 1.0, true); chapa.holes.push(alto);
      const baixo = new T.Path(); baixo.absellipse(x, 0.0052, 0.0017, 0.0033, 0, PI * 2, true); chapa.holes.push(baixo);
    }
    add(new T.ExtrudeGeometry(chapa, { depth: 0.008, bevelEnabled: false, curveSegments: 8 }), preto, v3(0, 0, -0.0465));
    // grade de nervuras e canal do trilho DIN, atrás
    for (const x of [-0.0125, 0, 0.0125]) for (const [y0, y1] of [[0.003, 0.023], [0.062, 0.073]]) bloco(x - 0.0006, x + 0.0006, y0, y1, -0.0477, -0.0465, preto);
    for (const y of [0.0105, 0.023, 0.062, 0.073]) bloco(-0.0215, 0.0215, y - 0.0006, y + 0.0006, -0.0477, -0.0465, preto);
    for (const x of [-0.0145, 0.0145]) bloco(x - 0.0006, x + 0.0006, 0.025, 0.06, -0.0477, -0.0465, preto);
    add(cylZ(0.0028, 0.0006, 20), pretoEsc, v3(0, 0.044, -0.0467));
    // corpo traseiro com os degraus vistos de lado
    bloco(-0.0215, 0.0215, 0.005, 0.08, -0.0385, -0.007, preto);
    for (const s of [-1, 1]) {
      for (const [y, h] of [[0.066, 0.008], [0.019, 0.008]]) { bloco(s * 0.0215 - 0.0006, s * 0.0215 + 0.0006, y - h / 2, y + h / 2, -0.034, -0.008, pretoEsc); }
      for (const y of [0.0765, 0.0525, 0.0325, 0.0085]) bloco(s * 0.022 - 0.0008, s * 0.022 + 0.0008, y - 0.0018, y + 0.0018, -0.0385, -0.014, preto);
    }

    /* ---------- parte clara: patamar dos bornes de força e bloco central saliente ---------- */
    add(new T.RoundedBoxGeometry(0.045, 0.0806, 0.037, 2, 0.0012), claro, v3(0, 0.0415, 0.0115));
    add(new T.RoundedBoxGeometry(0.045, 0.0522, 0.016, 2, 0.0014), claro, v3(0, (Y(150) + Y(432)) / 2, 0.036));
    // divisórias entre os bornes
    for (const x of [-0.0221, -0.0072, 0.0072, 0.0221]) for (const [y0, y1] of [[Y(148), 0.0818], [0.0012, Y(434)]]) bloco(x - 0.0008, x + 0.0008, y0, y1, 0.029, 0.034, claro);
    for (const x of [-0.0221, X(150), X(240), 0.0221]) bloco(x - 0.0007, x + 0.0007, Y(205), Y(150), 0.044, 0.0455, claro);
    // detalhes laterais: encaixe em "T" preto e janela de etiqueta
    for (const s of [-1, 1]) {
      bloco(s * 0.0225 - 0.0004, s * 0.0225 + 0.0004, 0.0368, 0.0508, -0.007, -0.0022, preto);
      bloco(s * 0.0225 - 0.0004, s * 0.0225 + 0.0004, 0.0418, 0.0458, -0.003, 0.0052, preto);
      bloco(s * 0.0225 - 0.0002, s * 0.0225 + 0.0002, 0.058, 0.067, 0.02, 0.0225, claroEsc);
    }

    /* ---------- bornes com parafuso (fenda cruzada) ---------- */
    const borne = (px, py, z, r = 0.0033) => {
      add(cylZ(r + 0.001, 0.0006, 20), pretoEsc, v3(X(px), Y(py), z + 0.0002));
      add(cylZ(r, 0.0016, 20), aco, v3(X(px), Y(py), z + 0.0006));
      for (const a of [PI / 4, -PI / 4]) add(new T.BoxGeometry(r * 1.45, r * 0.3, 0.0004), pretoEsc, v3(X(px), Y(py), z + 0.0015)).rotation.z = a;
    };
    for (const px of [120, 203, 287]) { borne(px, 117, 0.03); borne(px, 445, 0.03, 0.0031); }
    for (const px of [120, 180, 295]) { borne(px, 194, 0.044, 0.0029); borne(px, 393, 0.044, 0.0029); }
    ["1L1", "3L2", "5L3"].forEach((s, i) => rotulo(s, [120, 203, 287][i], 82, 0.0302));
    ["2T1", "4T2", "6T3"].forEach((s, i) => rotulo(s, [120, 203, 287][i], 477, 0.0302));
    [["13NO", 120, 164], ["21NC", 181, 164], ["A1+", 297, 164], ["14NO", 122, 423], ["22NC", 181, 423], ["A2–", 295, 423]].forEach(([s, x, y]) => rotulo(s, x, y, 0.0442, 0.0095, 0.004));
    // entradas dos fios em cima e embaixo, com a pinça de aperto
    for (const px of [120, 203, 287]) for (const [y, s] of [[0.0819, 1], [0.0011, -1]]) {
      add(new T.BoxGeometry(0.0095, 0.0006, 0.011), pretoEsc, v3(X(px), y, 0.018));
      add(new T.BoxGeometry(0.007, 0.0006, 0.0035), latao, v3(X(px), y + s * 0.0003, 0.0165));
    }

    /* ---------- centro: etiqueta, janela do núcleo, marca e bloco azul ---------- */
    bloco(X(172), X(246), Y(283), Y(227), 0.044, 0.0452, claroEsc);
    bloco(X(178), X(240), Y(262), Y(234), 0.045, 0.0458, claro);
    rotulo("CWBS25", 209, 266, 0.0461, 0.0125, 0.0034);
    bloco(X(172), X(246), Y(322), Y(283), 0.043, 0.0442, pretoEsc);
    const nucleo = new T.Group(); nucleo.userData.movel = true; g.add(nucleo);
    bloco(X(177), X(241), Y(318), Y(287), 0.0435, 0.0462, preto, nucleo);
    const marca = canvasTex(256, 160, (c, w, h) => {
      c.clearRect(0, 0, w, h); const k = "#3A3D45"; c.strokeStyle = k; c.lineWidth = 11; c.strokeRect(18, 14, 220, 132);
      c.lineWidth = 17; c.beginPath(); for (const x of [50, 72, 94]) { c.moveTo(x, 42); c.lineTo(x, 122); } c.moveTo(41.5, 114); c.lineTo(102.5, 114); c.stroke();
      c.lineWidth = 13; c.beginPath(); c.moveTo(114, 82); c.lineTo(157, 82); c.lineTo(157, 62); c.lineTo(121, 62); c.lineTo(121, 104); c.lineTo(160, 104);
      c.moveTo(214, 62); c.lineTo(176, 62); c.lineTo(176, 100); c.lineTo(208, 100); c.moveTo(208, 56); c.lineTo(208, 126); c.lineTo(172, 126); c.stroke();
    });
    add(new T.PlaneGeometry(0.0085, 0.0053), new T.MeshStandardMaterial({ map: marca, transparent: true, depthWrite: false }), v3(X(209), Y(349), 0.0443));
    bloco(X(104), X(118), Y(372), Y(215), 0.044, 0.0452, claro);
    rotulo("CWBS25", 87, 292, 0.0442, 0.016, 0.0044).rotation.z = PI / 2;
    add(new T.RoundedBoxGeometry(X(335) - X(265), Y(218) - Y(380), 0.0045, 2, 0.001), azul, v3(X(300), (Y(218) + Y(380)) / 2, 0.0457));
    bloco(X(268), X(332), Y(243), Y(238), 0.0476, 0.0482, pretoEsc);

    /* ---------- esquema didático dos contatos (opcional) ---------- */
    const quadro = document.createElement("canvas"); quadro.width = 512; quadro.height = 256;
    const tex = new T.CanvasTexture(quadro); tex.colorSpace = T.SRGBColorSpace;
    const esquema = add(new T.PlaneGeometry(0.11, 0.055), new T.MeshBasicMaterial({ map: tex, toneMapped: false, side: T.DoubleSide }), v3(0, 0.122, 0.02));
    esquema.userData.movel = true;
    function desenhar(ligado) {
      const c = quadro.getContext("2d"); c.fillStyle = "#FFFFFF"; c.fillRect(0, 0, 512, 256); c.strokeStyle = "#1B2A44"; c.lineWidth = 5; c.strokeRect(3, 3, 506, 250);
      texto(c, ligado ? "BOBINA ENERGIZADA" : "BOBINA DESENERGIZADA", 256, 28, 26, ligado ? "#0F7A34" : "#1B2A44");
      const contato = (x, de, para, nf) => {
        const fechado = nf ? !ligado : ligado, cor = fechado ? "#0F9A41" : "#C4262B";
        c.strokeStyle = cor; c.lineWidth = 7; c.beginPath(); c.moveTo(x, 78); c.lineTo(x, 112); c.moveTo(x, 160); c.lineTo(x, 196);
        c.moveTo(x, 160); c.lineTo(fechado ? x : x - 24, 112); c.stroke();
        if (nf) { c.beginPath(); c.moveTo(x, 112); c.lineTo(x + 16, 112); c.stroke(); }
        texto(c, de, x, 62, 24); texto(c, para, x, 216, 24);
      };
      contato(56, "1", "2"); contato(126, "3", "4"); contato(196, "5", "6"); contato(292, "13", "14"); contato(362, "21", "22", true);
      c.strokeStyle = ligado ? "#0F9A41" : "#555"; c.lineWidth = 7; c.strokeRect(424, 112, 56, 48); c.beginPath(); c.moveTo(452, 78); c.lineTo(452, 112); c.moveTo(452, 160); c.lineTo(452, 196); c.stroke();
      texto(c, "A1", 452, 62, 24); texto(c, "A2", 452, 216, 24);
      texto(c, "força", 126, 240, 20, "#555", ""); texto(c, "NA", 292, 240, 20, "#555", ""); texto(c, "NF", 362, 240, 20, "#555", ""); texto(c, "bobina", 452, 240, 20, "#555", "");
      tex.needsUpdate = true;
    }
    desenhar(false);

    return {
      objeto: g,
      controles: [
        { id: "bobina", nome: "Bobina energizada (A1-A2)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { nucleo.position.z = v > 0 ? -0.0026 : 0; desenhar(v > 0); } },
        { id: "esquema", nome: "Mostrar contatos", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { esquema.visible = v > 0; } },
      ],
    };
  },
});
