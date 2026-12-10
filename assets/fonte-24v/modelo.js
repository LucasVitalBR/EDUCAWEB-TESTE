/* Fonte chaveada Schneider Electric ABL8REM24050 (24 V CC, 5 A), modelada de 1 prancha com várias vistas.
   Unidade: metro; origem: centro, face de baixo; frente (bornes e LED) em +Z, trilho DIN atrás, etiqueta na lateral -X.
   55 × 120 × 120 mm (L × A × P), conforme anúncios de distribuidores; detalhes estimados pela prancha. Funcionamento simplificado. */
Biblioteca.registrar({
  id: "fonte-24v",
  nome: "Fonte Schneider ABL8REM24050 · 24 V 5 A",
  conexoes: [
    { nome: "Entrada L · N · terra (100 a 240 V~)", pos: [0, 0.0095, 0.066] },
    { nome: "Saída +24 V (1, 2)", pos: [-0.0105, 0.1127, 0.066] },
    { nome: "Saída 0 V (3 a 6)", pos: [0.0085, 0.1127, 0.066] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylX, cylZ } = kit;
    const g = new T.Group(), PI = Math.PI;
    const W = 0.055, H = 0.12, D = 0.12, ZF = D / 2;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const bloco = (x0, x1, y0, y1, z0, z1, m) => add(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m, v3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    const corpo = mat(0x46484D, 0.35, 0.55), corpoEsc = mat(0x36383C, 0.3, 0.6), alu = mat(0xB9BCBF, 0.85, 0.35), aco = mat(0xC7C9CB, 0.9, 0.28), preto = mat(0x121315, 0.05, 0.5), furo = mat(0x050506, 0, 0.9), latao = mat(0xB59A55, 0.8, 0.4);
    const texto = (c, s, x, y, px, cor = "#F2F2F2", alinha = "center", peso = "bold", max) => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y, max); };
    const adesivo = (w, h, W2, H2, desenhar, x, y, z, transp = true) => add(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(W2, H2, desenhar), transparent: transp, depthWrite: !transp, roughness: 0.55 }), v3(x, y, z));
    // posições medidas na vista frontal da prancha (pixels)
    const X = px => (px - 197.5) / 229 * W, Y = py => (485 - py) / 453 * H;

    /* ---------- caixa metálica e cantoneiras de alumínio ---------- */
    add(new T.RoundedBoxGeometry(W, H - 0.001, D, 2, 0.0015), corpo, v3(0, H / 2, 0));
    bloco(-W / 2 - 0.0002, W / 2 + 0.0002, H - 0.0036, H + 0.0001, ZF - 0.012, ZF + 0.0003, alu);
    for (const s of [-1, 1]) bloco(s * W / 2 - 0.0016, s * W / 2 + 0.0004, H - 0.0036, H + 0.0002, -ZF + 0.002, ZF - 0.012, alu);

    /* ---------- bornes: saída em cima (6) e entrada embaixo (3) ---------- */
    const regua = (px0, px1, py0, py1, xs, py) => {
      add(new T.RoundedBoxGeometry(X(px1) - X(px0), Y(py0) - Y(py1), 0.009, 2, 0.001), preto, v3((X(px0) + X(px1)) / 2, (Y(py0) + Y(py1)) / 2, ZF + 0.0035));
      for (const px of xs) {
        add(cylZ(0.0022, 0.001, 18), furo, v3(X(px), Y(py), ZF + 0.0079));
        add(cylZ(0.0017, 0.0016, 16), aco, v3(X(px), Y(py), ZF + 0.008));
        add(new T.BoxGeometry(0.0028, 0.0005, 0.0003), furo, v3(X(px), Y(py), ZF + 0.0089));
        add(new T.BoxGeometry(0.0005, 0.0028, 0.0003), furo, v3(X(px), Y(py), ZF + 0.0089));
      }
      for (let i = 0; i < xs.length - 1; i++) bloco(X((xs[i] + xs[i + 1]) / 2) - 0.0003, X((xs[i] + xs[i + 1]) / 2) + 0.0003, Y(py1) + 0.001, Y(py0) - 0.001, ZF + 0.0078, ZF + 0.0086, preto);
    };
    regua(133, 263, 42, 77, [148, 168, 188, 208, 228, 248], 59);
    regua(154, 243, 428, 471, [172, 198, 224], 449);

    /* ---------- inscrições da frente ---------- */
    const faixa = (py0, py1, W2, desenhar) => {
      const h = Y(py0) - Y(py1), H2 = Math.round(W2 * (py1 - py0) / 229);
      return adesivo(W, h, W2, H2, c => { c.save(); c.scale(W2 / 229, H2 / (py1 - py0)); c.translate(-83, -py0); desenhar(c); c.restore(); }, 0, (Y(py0) + Y(py1)) / 2, ZF + 0.0003);
    };
    faixa(80, 120, 458, c => {
      ["+1", "+2", "–3", "–4", "–5", "–6"].forEach((s, i) => texto(c, s, 148 + i * 20, 91, 11.5));
      texto(c, "24 V ⎓ 5 A", 198, 110, 11.5);
    });
    faixa(298, 428, 458, c => {
      texto(c, "Schneider", 198, 311, 18); texto(c, "Electric", 214, 325, 12);
      c.strokeStyle = "#F2F2F2"; c.lineWidth = 2; c.beginPath(); c.ellipse(187, 324, 3.5, 6, 0.5, 0, 7); c.stroke(); c.beginPath(); c.moveTo(180, 328); c.lineTo(194, 320); c.stroke();
      texto(c, "ABL8REM24050", 198, 343, 11.5);
      ["100 - 240 V~", "1,3 - 0,6 A", "50 / 60 Hz"].forEach((s, i) => texto(c, s, 198, 372 + i * 12, 10.5));
      texto(c, "L", 172, 416, 14); texto(c, "N", 198, 416, 14);
      c.lineWidth = 1.3; c.beginPath(); c.arc(224, 416, 7, 0, 7); c.moveTo(224, 411); c.lineTo(224, 416); c.moveTo(219, 416); c.lineTo(229, 416); c.moveTo(221, 419); c.lineTo(227, 419); c.stroke();
    });
    // visor/etiqueta quadrada
    bloco(X(178), X(220), Y(293), Y(251), ZF - 0.0002, ZF + 0.0004, mat(0x9EA0A2, 0.2, 0.4));

    /* ---------- painel verde: ajuste de tensão e LED ---------- */
    bloco(X(229), X(305), Y(213), Y(144), ZF - 0.0002, ZF + 0.0006, mat(0x108A3C, 0.05, 0.45));
    adesivo(X(305) - X(229), Y(144) - Y(213), 304, 276, c => {
      c.save(); c.scale(4, 4); c.translate(-229, -144);
      c.strokeStyle = "#fff"; c.lineWidth = 5; c.beginPath(); c.arc(267, 166, 13, PI * 1.08, PI * 1.92); c.stroke();
      texto(c, "24V ⎓", 243, 171, 9); texto(c, "+", 284, 168, 14); texto(c, "–", 252, 197, 14); texto(c, "⎓", 288, 198, 11);
      c.restore();
    }, (X(229) + X(305)) / 2, (Y(144) + Y(213)) / 2, ZF + 0.0007);
    add(cylZ(0.0024, 0.0018, 20), aco, v3(X(267), Y(166), ZF + 0.0012));
    add(new T.BoxGeometry(0.0034, 0.0006, 0.0003), furo, v3(X(267), Y(166), ZF + 0.0022)).rotation.z = 0.6;
    const matLed = new T.MeshStandardMaterial({ color: 0x0B4D1C, emissive: 0x000000, roughness: 0.25 });
    const led = add(new T.SphereGeometry(0.0021, 16, 10), matLed, v3(X(267), Y(197), ZF + 0.0006)); led.userData.movel = true;

    /* ---------- topo: chapa perfurada em colmeia ---------- */
    const colmeia = canvasTex(256, 512, (c, w, h) => {
      c.fillStyle = "#5B5E63"; c.fillRect(0, 0, w, h);
      const r = 13;
      for (let j = 0; j < 19; j++) for (let i = 0; i < 9; i++) {
        const x = 24 + i * 26 + (j % 2) * 13, y = 22 + j * 23; if (x > w - 14 || y > 430) continue;
        const amarelo = x > 140 && y > 190 && y < 290, cobre = x < 90 && y > 50 && y < 130;
        c.fillStyle = amarelo ? "#C7AE2E" : cobre ? "#5A3318" : "#0B0C0E";
        c.beginPath(); for (let k = 0; k < 6; k++) { const a = PI / 6 + k * PI / 3, px = x + Math.cos(a) * r * 0.86, py = y + Math.sin(a) * r * 0.86; k ? c.lineTo(px, py) : c.moveTo(px, py); } c.closePath(); c.fill();
      }
      c.fillStyle = "#0B0C0E"; c.fillRect(50, 458, 160, 22); c.fillStyle = "#1F7A45"; for (let i = 0; i < 6; i++) c.fillRect(62 + i * 25, 464, 12, 10);
    });
    add(new T.PlaneGeometry(W - 0.005, D - 0.008), new T.MeshStandardMaterial({ map: colmeia, metalness: 0.4, roughness: 0.5 }), v3(0, H + 0.0004, -0.001)).rotation.x = -PI / 2;

    /* ---------- fundo: duas colunas de rasgos e parafusos ---------- */
    for (let i = 0; i < 16; i++) for (const x of [-0.0085, 0.0085]) bloco(x - 0.005, x + 0.005, -0.0002, 0.0006, -0.044 + i * 0.0056, -0.0418 + i * 0.0056, furo);
    for (const x of [-0.022, 0.022]) for (const z of [-0.047, 0.047]) add(new T.CylinderGeometry(0.0022, 0.0022, 0.001, 16), aco, v3(x, 0, z));

    /* ---------- laterais: etiqueta, parafuso e rasgos ---------- */
    const etiqueta = adesivo(0.066, 0.064, 512, 496, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = "#F4F4F2"; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill();
      c.save(); c.scale(w / 166, h / 162);
      texto(c, "Schneider", 10, 15, 17, "#111", "left"); texto(c, "Electric", 38, 28, 11, "#111", "left");
      texto(c, "ABL8REM24050", 10, 40, 11, "#111", "left");
      texto(c, "Power supply / Fonte de alimentação", 10, 55, 8.5, "#222", "left", "", 146);
      c.fillStyle = "#555"; c.fillRect(10, 47, 146, 0.7); c.fillRect(10, 63, 146, 0.7);
      ["Input: 100 - 240 V~ 1,3 - 0,6 A", "50 / 60 Hz", "Output: 24 V ⎓ 5 A"].forEach((s, i) => texto(c, s, 10, 72 + i * 13 + (i === 2 ? 3 : 0), 8.5, "#222", "left", "", 146));
      texto(c, "CE  EAC  UK CA", 10, 130, 17, "#111", "left", "bold", 98); texto(c, "Made in China", 10, 150, 8, "#222", "left", "");
      c.strokeStyle = "#111"; c.lineWidth = 1.6; c.strokeRect(122, 122, 12, 18); c.beginPath(); c.moveTo(116, 118); c.lineTo(140, 144); c.moveTo(140, 118); c.lineTo(116, 144); c.stroke(); c.fillStyle = "#111"; c.fillRect(116, 148, 24, 4);
      c.restore();
    }, -W / 2 - 0.0003, 0.063, -0.012);
    etiqueta.rotation.y = -PI / 2;
    for (const s of [-1, 1]) {
      for (const y of [0.012, 0.108]) bloco(s * W / 2 - 0.0002, s * W / 2 + 0.0002, y - 0.0028, y + 0.0028, 0.049, 0.0515, furo);
    }
    add(cylX(0.0042, 0.001, 20), corpoEsc, v3(-W / 2 - 0.0001, 0.074, 0.049));
    add(cylX(0.0027, 0.0014, 16), aco, v3(-W / 2 - 0.0003, 0.074, 0.049));
    add(new T.BoxGeometry(0.0004, 0.0038, 0.0007), furo, v3(-W / 2 - 0.0011, 0.074, 0.049));

    /* ---------- traseira: chapa e trava do trilho DIN com mola ---------- */
    bloco(-0.0128, 0.0128, 0.034, 0.084, -ZF - 0.0016, -ZF, alu);
    for (const [x, y] of [[-0.0094, 0.074], [0.0094, 0.074], [0, 0.0435]]) add(cylZ(0.0023, 0.001, 16), corpoEsc, v3(x, y, -ZF - 0.002));
    for (const x of [-0.0115, 0.0115]) bloco(x - 0.0025, x + 0.0025, 0.007, 0.035, -ZF - 0.0045, -ZF, alu);
    bloco(-0.0095, 0.0095, 0.007, 0.015, -ZF - 0.004, -ZF - 0.001, alu);
    bloco(-0.007, 0.007, 0.001, 0.008, -ZF - 0.003, -ZF - 0.001, alu);
    bloco(-0.0045, 0.0045, 0.017, 0.033, -ZF - 0.0006, -ZF + 0.0002, furo);
    for (let i = 0; i < 8; i++) add(new T.TorusGeometry(0.0031, 0.0006, 6, 18).rotateX(PI / 2), latao, v3(0, 0.0185 + i * 0.0019, -ZF - 0.0022));
    for (const x of [-0.0205, 0.0205]) { add(cylZ(0.0027, 0.0012, 16), aco, v3(x, 0.0835, -ZF - 0.0004)); for (const y of [0.004, 0.115]) bloco(x - 0.004, x + 0.004, y - 0.003, y + 0.003, -ZF - 0.0015, -ZF, corpoEsc); }

    return {
      objeto: g,
      controles: [{ id: "alimentada", nome: "Alimentada (LED de 24 V)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { matLed.color.set(v > 0 ? 0x4CFF70 : 0x0B4D1C); matLed.emissive.set(v > 0 ? 0x2BEA55 : 0x000000); } }],
    };
  },
});
