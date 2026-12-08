/* Motobomba com motor WEG W22 e cabeçote de plástico preto, modelada a partir de fotos.
   Unidade: metro (aproximado); origem: no piso, sob o motor; eixo em X; sucção à direita (+X); recalque para a frente (+Z);
   caixa de ligação atrás (-Z). Proporções estimadas das fotos (carcaça 63). Rotor solto, bomba NEMO e bancada não entram. */
window.BOMBA3D = ({
  id: "bomba-weg-azul",
  nome: "Motobomba WEG W22 0,5 cv · cabeçote preto",
  conexoes: [
    { nome: "Sucção (tubo vertical)", pos: [0.245, 0.297, 0] },
    { nome: "Recalque (união frontal)", pos: [0.167, 0.049, 0.15] },
    { nome: "Entrada de força (prensa-cabo)", pos: [0.062, 0.095, -0.07] },
    { nome: "Fixação da base", pos: [0.05, 0.025, 0.07] },
  ],
  criar(kit) {
    const { T, M, v3, at, canvasTex, mat, mesh, cylX, cylZ } = kit;
    const g = new T.Group();
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const cil = (r, h, s = 18) => new T.CylinderGeometry(r, r, h, s);
    const azul = mat(0x3C7CC0, 0.25, 0.42), azulEsc = mat(0x32699F, 0.25, 0.5);
    const plast = mat(0x17181A, 0.12, 0.5), furo = mat(0x070708, 0, 0.9);
    const inox = mat(0xB5AFA5, 0.85, 0.38), polido = mat(0xDDDFE0, 0.95, 0.18), zinco = mat(0xC4C1B6, 0.8, 0.35);
    const ferro = mat(0x3A2C24, 0.55, 0.7), creme = mat(0xE6DFC9, 0.05, 0.55);
    const Y = 0.12; // altura do eixo

    /* ---------- base de aço e pés do motor ---------- */
    const DESCE = 0.021;   // a chapa tem 24 mm; tudo o que fica sobre ela é baixado esse tanto no fim
    const base = new T.Group(); g.add(base);
    add(new T.RoundedBoxGeometry(0.148, 0.024, 0.168, 2, 0.003), ferro, v3(-0.006, 0.012, 0), base);
    for (const x of [-0.062, 0.05]) for (const z of [-0.07, 0.07]) { add(cil(0.0095, 0.0016, 16), zinco, v3(x, 0.0244, z), base); add(cil(0.0055, 0.002, 12), furo, v3(x, 0.025, z), base); }
    for (const x of [-0.04, 0.028]) add(new T.BoxGeometry(0.008, 0.003, 0.15), ferro, v3(x, 0.0015, 0), base);
    for (const z of [-0.056, 0.056]) {
      add(new T.BoxGeometry(0.108, 0.01, 0.028), azul, v3(-0.006, 0.05, z));
      add(new T.BoxGeometry(0.07, 0.03, 0.012), azul, v3(-0.006, 0.066, z * 0.78));
      for (const x of [-0.048, 0.036]) { add(cil(0.0085, 0.003, 14), zinco, v3(x, 0.0565, z * 1.04)); add(cil(0.0058, 0.006, 6), zinco, v3(x, 0.0605, z * 1.04)); }
    }

    /* ---------- motor: carcaça aletada, tampa do ventilador e tampa dianteira ---------- */
    add(cylX(0.053, 0.118, 28), azul, v3(-0.006, Y, 0));
    // perfil da aleta: base reta e cantos de cima arredondados, com as bordas suavizadas
    const perfilAleta = new T.Shape();
    perfilAleta.moveTo(-0.0556, -0.0085); perfilAleta.lineTo(0.0556, -0.0085); perfilAleta.lineTo(0.0545, -0.003); perfilAleta.quadraticCurveTo(0.052, 0.0082, 0.038, 0.0082);
    perfilAleta.lineTo(-0.038, 0.0082); perfilAleta.quadraticCurveTo(-0.052, 0.0082, -0.0545, -0.003); perfilAleta.closePath();
    const geoAleta = new T.ExtrudeGeometry(perfilAleta, { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -0.0014).rotateX(Math.PI / 2);
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      if (s < -0.8 || (c < -0.3 && s > 0.35) || (c < -0.8 && Math.abs(s) < 0.65)) continue; // livre: pés, plaqueta e caixa de ligação
      const aleta = add(geoAleta.clone(), i % 2 ? azul : azulEsc, v3(-0.006, Y + s * 0.0592, c * 0.0592));
      aleta.rotation.x = Math.atan2(-s, c);
    }
    add(cylX(0.058, 0.004, 28), preto(), v3(-0.067, Y, 0));
    // tampa do ventilador (perfil girado em torno do eixo X)
    const capa = new T.LatheGeometry([[0.0001, 0], [0.041, 0], [0.053, 0.004], [0.061, 0.014], [0.065, 0.03], [0.0645, 0.074], [0.0615, 0.076]].map(p => new T.Vector2(...p)), 32).rotateZ(-Math.PI / 2);
    add(capa, azul, v3(-0.142, Y, 0));
    // grade de furos quadrados na traseira e parafuso central
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const y = i * 0.0092, z = j * 0.0092; if ((i || j) && Math.hypot(y, z) < 0.04) add(new T.BoxGeometry(0.0016, 0.0064, 0.0064), furo, v3(-0.1422, Y + y, z)); }
    add(cylX(0.0045, 0.003, 12), zinco, v3(-0.1432, Y, 0));
    for (const [y, z] of [[-0.03, 0.0555], [0.058, 0.0245], [-0.028, -0.056]]) {
      const n = v3(0, y, z).normalize(), p = v3(-0.084, Y + n.y * 0.0642, n.z * 0.0642);
      const cab = add(cil(0.0052, 0.003, 12), zinco, p); cab.quaternion.setFromUnitVectors(v3(0, 1, 0), n);
    }
    const rabisco = canvasTex(96, 64, (c) => { c.clearRect(0, 0, 96, 64); c.fillStyle = "#14161A"; c.font = "italic 40px 'Comic Sans MS', cursive"; c.textAlign = "center"; c.fillText("B3", 48, 46); });
    add(new T.PlaneGeometry(0.022, 0.015), new T.MeshStandardMaterial({ map: rabisco, transparent: true, depthWrite: false }), v3(-0.104, Y - 0.014, 0.0628)).rotation.x = 0.22;
    // tampa dianteira e flange de acoplamento
    add(cylX(0.059, 0.022, 28), azul, v3(0.063, Y, 0));
    add(cylX(0.066, 0.011, 32), azul, v3(0.0795, Y, 0));
    for (const y of [-0.046, 0.046]) for (const z of [-0.052, 0.052]) add(cylX(0.0135, 0.0108, 16), azul, v3(0.0795, Y + y, z));
    add(cylX(0.06, 0.008, 24), azulEsc, v3(0.072, Y, 0));
    for (const [y, z] of [[0.04, 0.044], [-0.04, 0.044], [0.04, -0.044], [-0.04, -0.044]]) {
      add(cylX(0.0028, 0.128, 8), M.bolt, v3(-0.004, Y + y, z));
      add(cylX(0.0055, 0.008, 6), zinco, v3(0.064, Y + y, z));
    }

    /* ---------- plaqueta WEG (virada para cima e para trás) ---------- */
    const suporte = new T.Group(); suporte.position.set(-0.008, Y, 0); suporte.rotation.x = -0.74; g.add(suporte);
    add(new T.BoxGeometry(0.09, 0.012, 0.056), azul, v3(0, 0.0575, 0), suporte);
    const placa = canvasTex(512, 300, (c) => {
      c.fillStyle = "#0E0F10"; c.fillRect(0, 0, 512, 300); c.strokeStyle = "#D9D3BD"; c.fillStyle = "#D9D3BD"; c.lineWidth = 2; c.strokeRect(10, 8, 492, 284);
      c.textAlign = "left"; c.font = "bold italic 40px Arial"; c.fillText("weg", 40, 44); c.font = "bold 30px Arial"; c.fillText("W22", 128, 42); c.font = "13px Arial"; c.fillText("1PHAM10 1007868949", 320, 38);
      const linhas = ["3~  kW(HP-cv) 0.37(0.50)   FRAME 63", "V  220/380          A  1.86/1.08", "RPM 3340  Hz 60  SF 1.15  Ip/In 4.3  PF 0.79", "NEMA Eff 66.0%  AMB 40°C  INS F  ΔT 80K", "DES N   IP55   DUTY S1     ALT 1000 m.a.s.l."];
      c.font = "bold 17px Arial"; linhas.forEach((t, i) => { c.fillText(t, 24, 74 + i * 25); c.fillRect(20, 80 + i * 25, 472, 1); });
      c.font = "bold 15px Arial";
      for (const [x, simbolo] of [[40, "Δ"], [200, "Y"]]) {
        c.fillText(simbolo, x - 18, 245); ["W2 U2 V2", "U1 V1 W1", "L1 L2 L3"].forEach((t, i) => t.split(" ").forEach((s, k) => c.fillText(s, x + k * 45, 212 + i * 26)));
        for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + 10 + k * 45, 218, 4, 0, 7); c.stroke(); }
      }
      c.fillText("6203-ZZ", 380, 220); c.fillText("6201-ZZ", 380, 242); c.font = "bold 13px Arial"; c.fillText("POLYREX EM-ESSO", 350, 264); c.font = "bold 28px Arial"; c.fillText("CE", 236, 288);
      for (const [x, y] of [[22, 20], [490, 20], [22, 280], [490, 280]]) { c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); }
    });
    const folha = new T.PlaneGeometry(0.082, 0.048).rotateX(-Math.PI / 2).rotateY(Math.PI);
    add(folha, new T.MeshStandardMaterial({ map: placa, metalness: 0.3, roughness: 0.4 }), v3(0, 0.0638, 0), suporte);

    /* ---------- caixa de ligação lateral, bornes e prensa-cabo (sem cabos externos, a pedido da equipe) ---------- */
    const CY = Y - 0.004;
    add(new T.RoundedBoxGeometry(0.086, 0.07, 0.034, 2, 0.006), azul, v3(-0.012, CY, -0.065));
    const bornes = new T.Group(); bornes.userData.movel = true; g.add(bornes);
    add(new T.BoxGeometry(0.072, 0.056, 0.002), furo, v3(-0.012, CY, -0.0828), bornes);
    add(new T.BoxGeometry(0.056, 0.03, 0.006), mat(0xD9A21E, 0.1, 0.45), v3(-0.012, CY, -0.0855), bornes);
    for (let i = 0; i < 4; i++) for (const y of [-0.0075, 0.0075]) {
      const x = -0.032 + i * 0.0133;
      add(cylZ(0.0042, 0.003, 12), polido, v3(x, CY + y, -0.0895), bornes);
      add(new T.BoxGeometry(0.0056, 0.0011, 0.0006), furo, v3(x, CY + y, -0.0912), bornes);
    }
    for (const x of [-0.044, 0.02]) add(cylZ(0.003, 0.002, 10), zinco, v3(x, CY - 0.02, -0.084), bornes);
    const tampa = new T.Group(); tampa.userData.movel = true; tampa.position.set(-0.012, CY, -0.09); g.add(tampa);
    add(new T.RoundedBoxGeometry(0.096, 0.08, 0.017, 2, 0.007), azul, v3(0, 0, 0), tampa);
    for (const x of [-0.04, 0.04]) for (const y of [-0.031, 0.031]) add(cylZ(0.0048, 0.003, 12), zinco, v3(x, y, -0.009), tampa);
    const relevo = canvasTex(256, 192, (c) => {
      c.clearRect(0, 0, 256, 192); c.strokeStyle = "#8EC0EE"; c.lineWidth = 9; c.strokeRect(44, 44, 168, 104);
      c.lineWidth = 12; c.beginPath(); for (const x of [70, 88, 106]) { c.moveTo(x, 66); c.lineTo(x, 130); } c.moveTo(64, 124); c.lineTo(112, 124); c.stroke();
      c.lineWidth = 10; c.beginPath(); c.moveTo(122, 96); c.lineTo(152, 96); c.lineTo(152, 80); c.lineTo(127, 80); c.lineTo(127, 112); c.lineTo(154, 112); c.moveTo(196, 80); c.lineTo(166, 80); c.lineTo(166, 110); c.lineTo(192, 110); c.moveTo(192, 78); c.lineTo(192, 132); c.lineTo(164, 132); c.stroke();
    });
    add(new T.PlaneGeometry(0.056, 0.042), new T.MeshStandardMaterial({ map: relevo, transparent: true, depthWrite: false }), v3(0, 0, -0.0088), tampa).rotation.y = Math.PI;
    add(cylX(0.016, 0.012, 6), creme, v3(0.037, CY, -0.07));
    add(cylX(0.0125, 0.016, 16), creme, v3(0.051, CY, -0.07));
    add(cylX(0.0075, 0.0015, 16), furo, v3(0.0595, CY, -0.07)); // entrada de cabo, vazia

    /* ---------- cabeçote da bomba (plástico preto) ---------- */
    const arco = (r, l, x, ini, ang) => add(new T.CylinderGeometry(r, r, l, 28, 1, true, ini, ang).rotateZ(Math.PI / 2), mat(0x17181A, 0.12, 0.5, { side: T.DoubleSide }), v3(x, Y, 0));
    arco(0.062, 0.012, 0.091, 0, Math.PI * 2);
    arco(0.06, 0.032, 0.113, Math.PI * 0.82, Math.PI * 1.36); // janela aberta no topo
    arco(0.062, 0.012, 0.135, 0, Math.PI * 2);
    for (const z of [-0.0585, 0.0585]) add(new T.BoxGeometry(0.052, 0.006, 0.006), plast, v3(0.113, Y, z));
    const eixo = new T.Group(); eixo.userData.movel = true; eixo.position.set(0.11, Y, 0); g.add(eixo);
    add(cylX(0.012, 0.075, 16), M.chrome, v3(0, 0, 0), eixo); add(cylX(0.019, 0.018, 16), M.dark, v3(0.006, 0, 0), eixo); add(new T.BoxGeometry(0.03, 0.005, 0.006), zinco, v3(-0.012, 0.0125, 0), eixo);
    // flange quadrado e voluta
    for (const y of [-0.046, 0.046]) for (const z of [-0.052, 0.052]) add(cylX(0.0135, 0.0185, 16), plast, v3(0.151, Y + y, z));
    add(cylX(0.073, 0.018, 32), plast, v3(0.151, Y, 0));
    add(cylX(0.067, 0.022, 32), plast, v3(0.17, Y, 0));
    add(cylX(0.05, 0.008, 28), plast, v3(0.184, Y, 0));
    add(new T.TorusGeometry(0.058, 0.0035, 8, 36).rotateY(Math.PI / 2), plast, v3(0.181, Y, 0));
    // quatro tirantes com porcas: rosca usinada (perfil em dente, mesmo metal da haste), haste lisa depois dela
    const passo = 0.0018, fios = 24, inicio = 0.087, fim = inicio + fios * passo;
    const perfil = [new T.Vector2(0.0001, 0)];
    for (let i = 0; i < fios; i++) {
      perfil.push(new T.Vector2(0.0044, i * passo), new T.Vector2(0.0056, (i + 0.4) * passo), new T.Vector2(0.0056, (i + 0.6) * passo));
    }
    perfil.push(new T.Vector2(0.0044, fios * passo), new T.Vector2(0.0001, fios * passo));
    const rosca = new T.LatheGeometry(perfil, 8).toNonIndexed().rotateZ(-Math.PI / 2);
    rosca.computeVertexNormals(); // arestas vivas nos filetes
    for (const [y, z] of [[0.046, 0.052], [-0.046, 0.052], [0.046, -0.052], [-0.046, -0.052]]) {
      // a haste atravessa a flange do motor e é presa por porca e arruela dos dois lados
      add(cylX(0.0052, inicio - 0.06, 12), zinco, v3((inicio + 0.06) / 2, Y + y, z));
      for (const x of [0.0732, 0.0858]) add(cylX(0.009, 0.0022, 16), zinco, v3(x, Y + y, z));
      add(cylX(0.0085, 0.008, 6), zinco, v3(0.068, Y + y, z));
      add(rosca.clone(), zinco, v3(inicio, Y + y, z));
      add(cylX(0.0052, 0.1705 - fim, 12), zinco, v3((fim + 0.1705) / 2, Y + y, z));
      add(cylX(0.009, 0.003, 16), zinco, v3(0.161, Y + y, z));
      add(cylX(0.0082, 0.014, 6), zinco, v3(0.1695, Y + y, z));
    }

    /* ---------- conexões da tubulação (proporções tiradas das fotos: tubo ø31, uniões ø58 a ø66 mm) ---------- */
    // porca sextavada com as quinas chanfradas, deitada no eixo "x", "y" ou "z"
    const porca = (R, h, m, p, eixo) => {
      const hex = new T.Shape([0, 1, 2, 3, 4, 5].map(i => new T.Vector2(Math.cos(i * Math.PI / 3) * (R - 0.0022), Math.sin(i * Math.PI / 3) * (R - 0.0022))));
      const geo = new T.ExtrudeGeometry(hex, { depth: h - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }).translate(0, 0, -(h - 0.004) / 2);
      if (eixo === "x") geo.rotateY(Math.PI / 2); if (eixo === "y") geo.rotateX(-Math.PI / 2);
      return add(geo, m, p);
    };
    const anelY = (R, t, m, y) => add(new T.TorusGeometry(R, t, 8, 28).rotateX(Math.PI / 2), m, v3(0.245, y, 0));
    const fiosY = (y0, n) => { for (let i = 0; i < n; i++) anelY(0.0155, 0.0007, inox, y0 + i * 0.0022); };

    /* ---------- sucção axial: niple, cotovelo, tubo vertical e união ---------- */
    add(cylX(0.025, 0.016, 24), plast, v3(0.195, Y, 0));
    porca(0.0215, 0.012, inox, v3(0.209, Y, 0), "x");
    add(cylX(0.0165, 0.008, 20), inox, v3(0.218, Y, 0));
    add(cylX(0.0212, 0.006, 24), inox, v3(0.223, Y, 0));
    add(new T.TorusGeometry(0.023, 0.0188, 16, 16, Math.PI / 2).rotateZ(-Math.PI / 2), inox, v3(0.222, Y + 0.023, 0));
    add(cil(0.0215, 0.007, 24), inox, v3(0.245, Y + 0.025, 0));
    porca(0.031, 0.021, inox, v3(0.245, Y + 0.038, 0), "y"); anelY(0.0215, 0.0022, inox, Y + 0.0488);
    add(cil(0.0155, 0.108, 24), inox, v3(0.245, Y + 0.101, 0));
    fiosY(Y + 0.0515, 3); fiosY(Y + 0.1465, 3);
    add(cil(0.0195, 0.01, 24), inox, v3(0.245, Y + 0.157, 0));
    porca(0.029, 0.022, inox, v3(0.245, Y + 0.172, 0), "y");
    add(cil(0.0245, 0.011, 28), polido, v3(0.245, Y + 0.1875, 0));
    anelY(0.0195, 0.0048, polido, Y + 0.1925);
    add(cil(0.0148, 0.002, 20), furo, v3(0.245, Y + 0.1935, 0)); anelY(0.013, 0.001, inox, Y + 0.1945);
    const marca = (txt) => new T.MeshStandardMaterial({ map: canvasTex(128, 48, (c) => { c.clearRect(0, 0, 128, 48); c.fillStyle = "#4A453D"; c.textAlign = "center"; c.font = "bold 26px Arial"; c.fillText(txt, 64, 33); }), transparent: true, depthWrite: false });
    add(new T.PlaneGeometry(0.026, 0.0095), marca("150-3/4"), v3(0.2365, Y + 0.0072, 0.0195));

    /* ---------- recalque: saída lateral e união ---------- */
    const rx = 0.167, ry = Y - 0.05;
    add(cylZ(0.0255, 0.056, 24), plast, v3(rx, ry, 0.062));
    add(new T.SphereGeometry(0.028, 20, 12), plast, v3(rx, ry, 0.04));
    add(cylZ(0.0275, 0.009, 24), plast, v3(rx, ry, 0.088));
    add(cylZ(0.0215, 0.012, 24), inox, v3(rx, ry, 0.098));
    porca(0.034, 0.026, inox, v3(rx, ry, 0.114), "z");
    add(cylZ(0.0265, 0.012, 28), polido, v3(rx, ry, 0.132));
    add(new T.TorusGeometry(0.0215, 0.0048, 10, 28), polido, v3(rx, ry, 0.1385));
    add(cylZ(0.017, 0.002, 24), furo, v3(rx, ry, 0.1415));
    add(new T.TorusGeometry(0.0125, 0.0028, 8, 24), plast, v3(rx, ry, 0.1422));
    add(new T.PlaneGeometry(0.024, 0.009), marca("RJ-304"), v3(rx, ry + 0.0297, 0.114)).rotation.x = -Math.PI / 2;

    for (const o of g.children) if (o !== base) o.position.y -= DESCE;

    function preto() { return mat(0x1D2733, 0.2, 0.6); }

    let ligado = false;
    return {
      objeto: g,
      eixo: eixo,                   // a bancada gira o eixo com a velocidade da bomba
      carcaca: [azul, azulEsc],     // a bancada muda a cor quando o motor esquenta
      controles: [{ id: "tampaCaixa", nome: "Tampa da caixa de ligação", min: 0, max: 1, passo: 1, valor: 1, aplicar: (v) => { tampa.visible = v > 0; bornes.visible = !(v > 0); } }, { id: "ligada", nome: "Motor ligado (eixo visível na janela)", min: 0, max: 1, passo: 1, valor: 0, aplicar: (v) => { ligado = v > 0; } }],
      animar: (dt) => { if (ligado) eixo.rotation.x += dt * 12; },
    };
  },
});
