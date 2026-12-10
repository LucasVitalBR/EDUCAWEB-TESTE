/* Disjuntor tripolar Steck SD, modelado de 1 prancha com várias vistas (sem manual).
   Unidade: metro; origem: centro, face de baixo; frente em +Z, trilho DIN atrás. 54 × 81 mm (três módulos de 18 mm); profundidade estimada em 77 mm com a alavanca.
   Corrente nominal e curva não aparecem na prancha e não foram colocadas. Funcionamento simplificado (só a alavanca). */
Biblioteca.registrar({
  id: "disjuntor",
  nome: "Disjuntor Steck SD · tripolar",
  conexoes: [
    { nome: "Entrada 1 · 3 · 5", pos: [0, 0.081, -0.004] },
    { nome: "Saída 2 · 4 · 6", pos: [0, 0.0004, -0.004] },
    { nome: "Trilho DIN 35 mm", pos: [0, 0.04, -0.028] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylX, cylZ } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const bloco = (x0, x1, y0, y1, z0, z1, m, pai = g) => add(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m, v3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), pai);
    const branco = mat(0xC2C4C6, 0.02, 0.6), brancoEsc = mat(0xA9ABAE, 0.02, 0.65), vermelho = mat(0xC81119, 0.05, 0.42), aco = mat(0xB4B7BA, 0.85, 0.3), latao = mat(0xA98A3C, 0.8, 0.4), preto = mat(0x141416, 0.05, 0.8);
    const texto = (c, s, x, y, px, cor = "#151515", alinha = "center", peso = "bold") => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y); };
    const adesivo = (w, h, k, desenhar, transp = true) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(Math.min(512, Math.round(w * k)), Math.min(512, Math.round(h * k)), desenhar), transparent: transp, depthWrite: !transp, roughness: 0.55 }));

    /* ---------- três polos: perfil lateral com o encaixe do trilho DIN ---------- */
    const perfil = new T.Shape([[-0.035, 0.002], [-0.035, 0.022], [-0.028, 0.022], [-0.028, 0.058], [-0.035, 0.058], [-0.035, 0.079], [-0.029, 0.081], [0.016, 0.081], [0.016, 0.0646], [0.035, 0.0646], [0.035, 0.0152], [0.016, 0.0152], [0.016, 0.0004], [-0.029, 0.0004]].map(p => new T.Vector2(...p)));
    const geoPolo = new T.ExtrudeGeometry(perfil, { depth: 0.0169, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0003, bevelSegments: 1 }).rotateY(-PI / 2).translate(0.00845, 0, 0);
    const XP = [-0.0178, 0, 0.0178];
    for (const x of XP) add(geoPolo.clone(), branco, v3(x, 0, 0));
    bloco(-0.0268, 0.0268, 0.001, 0.0805, -0.029, 0.012, brancoEsc);                      // miolo que aparece nas juntas

    /* ---------- bornes: parafusos na frente, entradas dos cabos em cima e embaixo ---------- */
    for (const x of XP) for (const y of [0.0742, 0.0076]) {
      add(cylZ(0.0056, 0.0014, 24), brancoEsc, v3(x, y, 0.0168));
      add(cylZ(0.0045, 0.0012, 24), preto, v3(x, y, 0.0172));
      add(cylZ(0.0038, 0.002, 20), aco, v3(x, y, 0.0172));
      for (const a of [PI / 4, -PI / 4]) add(new T.BoxGeometry(0.0055, 0.0011, 0.0005), preto, v3(x, y, 0.0184)).rotation.z = a;
    }
    for (const x of XP) for (const [y, s] of [[0.0814, 1], [0, -1]]) {
      add(new T.BoxGeometry(0.0098, 0.0006, 0.0105), preto, v3(x, y, -0.004));
      add(new T.BoxGeometry(0.0076, 0.0006, 0.003), aco, v3(x, y + s * 0.0003, -0.0015));
      add(new T.BoxGeometry(0.0076, 0.0006, 0.0018), aco, v3(x, y + s * 0.0003, -0.0066));
    }

    /* ---------- frente: marca, dados e esquema ---------- */
    bloco(-0.0269, 0.0269, 0.0372, 0.0646, 0.0345, 0.0357, branco);
    const frente = adesivo(0.0528, 0.027, 9600, (c, w, h) => {
      c.clearRect(0, 0, w, h); const k = w / 528; c.save(); c.scale(k, k);
      c.font = "900 52px Arial"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillStyle = "#C81119"; c.fillText("STECK", 12, 36, 178); c.fillRect(204, 14, 318, 40);
      texto(c, "SD", 18, 90, 34, "#151515", "left"); texto(c, "3P", 150, 90, 34, "#151515", "left");
      ["400V~", "50/60Hz", "NBR NM 60898", "3000A"].forEach((s, i) => texto(c, s, 18, 140 + i * 31, 27, "#151515", "left"));
      c.strokeStyle = "#151515"; c.lineWidth = 3.5;
      [262, 296, 330].forEach((x, i) => {
        texto(c, String(2 * i + 1), x, 134, 30); texto(c, String(2 * i + 2), x, 242, 30);
        c.beginPath(); c.moveTo(x, 152); c.lineTo(x, 174); c.moveTo(x - 12, 178); c.lineTo(x, 204); c.lineTo(x, 224); c.moveTo(x - 6, 168); c.lineTo(x + 6, 180); c.moveTo(x + 6, 168); c.lineTo(x - 6, 180); c.stroke();
      });
      c.setLineDash([6, 5]); c.beginPath(); c.moveTo(250, 192); c.lineTo(320, 192); c.stroke(); c.restore();
    });
    frente.position.set(0, 0.0509, 0.03585); g.add(frente);

    /* ---------- divisórias brancas entre as alavancas ---------- */
    for (const x of [-0.0264, -0.0089, 0.0089, 0.0264]) add(new T.RoundedBoxGeometry(x > -0.02 && x < 0.02 ? 0.0034 : 0.0017, 0.0222, 0.0085, 2, 0.0008), branco, v3(x, 0.0263, 0.0374));

    /* ---------- alavancas vermelhas unidas pela barra ---------- */
    const alavanca = new T.Group(); alavanca.position.set(0, 0.028, 0.0305); alavanca.userData.movel = true; g.add(alavanca);
    const curso = 0.95;   // giro da alavanca ao ligar
    const letreiro = (s, x, ang) => {
      const o = adesivo(0.0125, 0.0052, 12000, (c, w, h) => { c.clearRect(0, 0, w, h); texto(c, s, w / 2, h / 2 + 1, h * 0.72, "#FFFFFF"); });
      o.position.set(x, Math.sin(-ang) * 0.00995, Math.cos(ang) * 0.00995); o.rotation.x = ang; alavanca.add(o);
    };
    for (const x of XP) {
      add(cylX(0.0097, 0.0138, 36), vermelho, v3(x, 0, 0), alavanca);
      add(new T.BoxGeometry(0.0125, 0.0062, 0.0125), vermelho, v3(x, -0.0078, 0.0058), alavanca).rotation.x = 0.62;
      letreiro("0-OFF", x, 0); letreiro("I-ON", x, curso + 0.55);
    }
    add(new T.RoundedBoxGeometry(0.0538, 0.0068, 0.0072, 3, 0.0016), vermelho, v3(0, -0.0092, 0.0125), alavanca);
    for (const x of XP) add(new T.BoxGeometry(0.0042, 0.0022, 0.0006), preto, v3(x, -0.0092, 0.0162), alavanca);

    /* ---------- laterais: rebites e marca em relevo; traseira: travas do trilho ---------- */
    for (const s of [-1, 1]) {
      for (const [z, y] of [[0.029, 0.058], [0.029, 0.0214], [-0.0232, 0.0732], [-0.0232, 0.0062]]) {
        add(cylX(0.0021, 0.0008, 16), latao, v3(s * 0.0271, y, z)); add(cylX(0.001, 0.001, 12), preto, v3(s * 0.0272, y, z));
      }
      const relevo = adesivo(0.026, 0.0085, 12000, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = "#9A9C9F"; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); texto(c, "STECK", w / 2, h / 2 + 2, h * 0.6, "#8F9194"); });
      relevo.position.set(s * 0.02722, 0.041, -0.002); relevo.rotation.y = s * PI / 2; g.add(relevo);
    }
    for (const x of XP) {
      bloco(x - 0.0058, x + 0.0058, 0.001, 0.021, -0.0372, -0.035, branco);
      bloco(x - 0.0022, x + 0.0022, 0.004, 0.019, -0.0376, -0.0372, preto);
      bloco(x - 0.0008, x + 0.0008, 0.004, 0.017, -0.0382, -0.0376, branco);
    }

    return {
      objeto: g,
      controles: [{ id: "ligado", nome: "Ligado (I-ON)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { alavanca.rotation.x = v > 0 ? -curso : 0; } }],
    };
  },
});
