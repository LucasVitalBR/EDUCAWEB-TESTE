/* Motor de indução trifásico WEG IE3, 4,0 kW (5,5 cv), carcaça 100L, com polia de duas canaletas (1 imagem de catálogo, sem manual).
   Unidade: metro; origem: centro da base; eixo ao longo de X (ponta do eixo e polia em +X); placa de identificação voltada para +Z. Medidas da carcaça 100L estimadas. */
Biblioteca.registrar({
  id: "motor-weg",
  nome: "Motor trifásico WEG IE3 4 kW (5,5 cv) carcaça 100L · com polia",
  conexoes: [
    { nome: "Ponta do eixo", pos: [0.215, 0.1, 0] },
    { nome: "Caixa de ligação (U, V, W)", pos: [-0.02, 0.27, 0] },
    { nome: "Entrada do cabo", pos: [0.05, 0.25, 0] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh } = kit;
    const g = new T.Group(), PI = Math.PI, AY = 0.1;
    const add = (geo, mt, p, pai = g) => { const o = at(mesh(geo, mt), p); pai.add(o); return o; };
    const caixa = (w, h, d, mt, x, y, z, pai = g) => add(new T.BoxGeometry(w, h, d), mt, v3(x, y, z), pai);
    const cilX = (r, x0, x1, mt, y = AY, z = 0, pai = g, n = 32) => { const o = add(new T.CylinderGeometry(r, r, x1 - x0, n), mt, v3((x0 + x1) / 2, y, z), pai); o.rotation.z = PI / 2; return o; };
    const azul = mat(0x1D56AB, 0.3, 0.38), azulEsc = mat(0x143F85, 0.3, 0.42), aco = mat(0xCDD1D6, 0.8, 0.3), ferro = mat(0x3A3D42, 0.5, 0.42), preto = mat(0x131416, 0.1, 0.6), prata = mat(0xC9CCD1, 0.6, 0.35);
    const texto = (c, s, x, y, px, cor = "#222", alinha = "left", peso = "") => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y); };

    /* corpo com aletas */
    const X0 = -0.16, X1 = 0.085;
    cilX(0.088, X0, X1, azul, AY, 0, g, 48);
    // aletas longitudinais grossas e juntas, como na carcaça de ferro fundido da referência (passam por trás da placa)
    for (let d = 0; d < 360; d += 7) {
      const a = d * PI / 180, ang = Math.min(d, 360 - d);
      if (ang < 30 || (d > 118 && d < 242)) continue;
      const o = caixa(0.222, 0.021, 0.0068, azulEsc, (X0 + X1) / 2 - 0.004, AY + Math.cos(a) * 0.0985, Math.sin(a) * 0.0985); o.rotation.x = a;
    }
    for (const s of [-1, 1]) { const o = caixa(0.2, 0.022, 0.006, azulEsc, -0.03, AY + Math.cos(0.62) * 0.1, s * Math.sin(0.62) * 0.1); o.rotation.x = s * 0.62; }   // aletas grandes do topo
    // placa de identificação sobre uma área plana
    caixa(0.13, 0.092, 0.0215, azul, -0.045, AY + 0.008, 0.1035);
    const placa = new T.MeshStandardMaterial({ map: canvasTex(512, 350, (c, w, h) => {
      c.fillStyle = "#D4D7DB"; c.fillRect(0, 0, w, h); c.strokeStyle = "#8A8E94"; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
      c.fillStyle = "#1D56AB"; c.fillRect(18, 16, 78, 52); c.fillStyle = "#fff"; c.font = "900 34px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("WEG", 57, 44);
      texto(c, "Motor de Indução Trifásico", 112, 30, 28, "#222", "left", "bold"); texto(c, "carcaça 100L", 112, 62, 28, "#222", "left", "bold");
      const linhas = [["3~", "60 Hz", "IP55", "S1"], ["Potência:", "4,0 kW (5,5 cv)"], ["Tensão:", "220/380 V"], ["Corrente:", "15,2/8,8 A"], ["Rotação:", "1760 rpm"], ["Cos φ:  0,84", "Rend.: 87,5 %"], ["IEC 60034-1", "IE3"]];
      c.strokeStyle = "#8A8E94"; c.lineWidth = 2;
      linhas.forEach((l, i) => { const y = 100 + i * 36; c.beginPath(); c.moveTo(14, y - 18); c.lineTo(w - 14, y - 18); c.stroke(); l.forEach((t, j) => texto(c, t, 22 + j * (l.length === 4 ? 112 : 170), y, 24, "#222", "left", j === 0 ? "bold" : "")); });
      c.fillStyle = "#222"; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i * 7 + j * 13 + i * j) % 3 === 0) c.fillRect(w - 104 + i * 8, h - 86 + j * 8, 7, 7);
    }), roughness: 0.35, metalness: 0.5 });
    add(new T.PlaneGeometry(0.117, 0.08), placa, v3(-0.045, AY + 0.011, 0.1146));
    for (const [x, y] of [[-0.099, 0.044], [0.009, 0.044], [-0.099, -0.026], [0.009, -0.026]]) { const o = add(new T.CylinderGeometry(0.0022, 0.0022, 0.003, 8), aco, v3(x, AY + y, 0.1155)); o.rotation.x = PI / 2; }
    // pés (dois de cada lado) e furos de fixação
    for (const sz of [-1, 1]) for (const x of [-0.085, 0.055]) {
      caixa(0.07, 0.062, 0.05, azul, x, 0.04, sz * 0.086);
      caixa(0.012, 0.05, 0.04, azul, x, 0.045, sz * 0.101);
      caixa(0.09, 0.014, 0.07, azul, x, 0.007, sz * 0.1);
      const f = add(new T.CylinderGeometry(0.0075, 0.0075, 0.014, 14), preto, v3(x, 0.012, sz * 0.108)); f.scale.y = 0.4;
    }
    caixa(0.17, 0.02, 0.17, azul, -0.015, 0.062, 0);   // base entre os pés

    /* tampa traseira com ventilação (carcaça do ventilador) */
    const perfil = [[0.0001, 0.0], [0.1, 0.0], [0.103, 0.012], [0.103, 0.06], [0.098, 0.078], [0.07, 0.088], [0.0001, 0.09]];
    const cob = add(new T.LatheGeometry(perfil.map(([r, h]) => new T.Vector2(r, h)), 48), azul, v3(X0, AY, 0)); cob.geometry.rotateZ(PI / 2);   // o cobertor cresce para -X
    for (let i = 0; i < 7; i++) for (const sz of [-1, 1]) caixa(0.05, 0.0065, 0.004, preto, X0 - 0.04, AY - 0.045 + i * 0.0155, sz * 0.1025);
    const parafusoCob = add(new T.CylinderGeometry(0.008, 0.008, 0.008, 12), aco, v3(X0 - 0.052, AY, 0.104)); parafusoCob.rotation.x = PI / 2;

    /* tampa dianteira (lado do eixo): nervuras radiais, cubo e parafusos */
    cilX(0.1, X1, X1 + 0.012, azul, AY, 0, g, 48);
    cilX(0.093, X1 + 0.012, X1 + 0.034, azul, AY, 0, g, 48);
    for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; const r = 0.063; const o = caixa(0.02, 0.05, 0.004, azulEsc, X1 + 0.034, AY + Math.cos(a) * r, Math.sin(a) * r); o.rotation.x = a; }
    cilX(0.03, X1 + 0.034, X1 + 0.05, azulEsc, AY, 0, g, 28);
    cilX(0.021, X1 + 0.05, X1 + 0.058, ferro, AY, 0, g, 24);
    for (const a of [PI / 4, 3 * PI / 4, 5 * PI / 4, 7 * PI / 4]) { cilX(0.006, X1 + 0.01, X1 + 0.027, aco, AY + Math.cos(a) * 0.097, Math.sin(a) * 0.097, g, 10); cilX(0.0085, X1 + 0.027, X1 + 0.033, aco, AY + Math.cos(a) * 0.097, Math.sin(a) * 0.097, g, 6); }

    /* eixo, chaveta, polia de duas canaletas e porca (giram) */
    const gira = new T.Group(); gira.position.set(0, AY, 0); gira.userData.movel = true; g.add(gira);
    cilX(0.014, X1 + 0.058, 0.215, aco, 0, 0, gira, 24);
    caixa(0.05, 0.005, 0.008, ferro, 0.165, 0.0135, 0, gira);
    const pol = new T.Group(); gira.add(pol);
    const PX = 0.135, PL = 0.049;
    // polia de duas canaletas em V: perfil de revolução (raio, posição ao longo do eixo) com os rasgos da correia, flanges finas, face da frente rebaixada e cubo, como na imagem
    const perfilPolia = [[0.016, 0], [0.074, 0], [0.078, 0.0015], [0.078, 0.003],
      [0.06, 0.008], [0.06, 0.012], [0.078, 0.017], [0.078, 0.02],
      [0.06, 0.025], [0.06, 0.029], [0.078, 0.034], [0.078, 0.039], [0.0765, 0.0415], [0.067, 0.0415],
      [0.062, 0.0365], [0.036, 0.0365], [0.034, 0.045], [0.024, 0.045], [0.024, 0.049], [0.016, 0.049]];
    const ferroDuplo = ferro.clone(); ferroDuplo.side = T.DoubleSide;
    const corpoPolia = add(new T.LatheGeometry(perfilPolia.map(([r, x]) => new T.Vector2(r, x)), 64), ferroDuplo, v3(PX, 0, 0), pol); corpoPolia.geometry.rotateZ(-PI / 2);
    for (const x of [0.0105, 0.027]) { const t = add(new T.TorusGeometry(0.0605, 0.0009, 6, 64), mat(0x4A4E54, 0.6, 0.4), v3(PX + x, 0, 0), pol); t.rotation.y = PI / 2; }   // brilho do fundo da canaleta
    cilX(0.052, PX + PL, PX + PL + 0.003, mat(0x2B2E32, 0.5, 0.45), 0, 0, pol, 40);
    cilX(0.018, PX + PL + 0.003, PX + PL + 0.016, aco, 0, 0, pol, 6);       // porca sextavada
    cilX(0.022, PX + PL + 0.003, PX + PL + 0.006, aco, 0, 0, pol, 28);       // arruela
    cilX(0.007, PX + PL + 0.016, PX + PL + 0.026, aco, 0, 0, pol, 14);
    caixa(0.004, 0.012, 0.006, aco, PX + PL + 0.005, 0.048, 0, pol);          // marca para ver o giro

    /* caixa de ligação, tampa com a marca em relevo e prensa-cabo */
    caixa(0.1, 0.02, 0.1, azul, -0.02, AY + 0.1, 0);
    caixa(0.126, 0.065, 0.11, azul, -0.02, AY + 0.135, 0);
    caixa(0.138, 0.012, 0.122, azul, -0.02, AY + 0.172, 0);
    const marca = new T.MeshStandardMaterial({ map: canvasTex(256, 128, (c, w, h) => { c.fillStyle = "#1D56AB"; c.fillRect(0, 0, w, h); c.strokeStyle = "#6C9BDB"; c.lineWidth = 6; c.strokeRect(24, 14, w - 48, h - 28); c.fillStyle = "#6C9BDB"; c.font = "900 66px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("WEG", w / 2, h / 2 + 4); }), roughness: 0.4, metalness: 0.3 });
    const topo = add(new T.PlaneGeometry(0.085, 0.045), marca, v3(-0.02, AY + 0.1785, 0)); topo.rotation.x = -PI / 2;
    for (const [x, z] of [[-0.075, 0.052], [0.035, 0.052], [-0.075, -0.052], [0.035, -0.052]]) add(new T.CylinderGeometry(0.0045, 0.0045, 0.004, 8), aco, v3(x, AY + 0.1795, z));
    const prensa = cilX(0.019, 0.042, 0.062, preto, AY + 0.15, 0, g, 18); caixa(0.016, 0.034, 0.034, preto, 0.044, AY + 0.15, 0);
    cilX(0.013, 0.062, 0.07, mat(0x090A0B, 0.1, 0.7), AY + 0.15, 0, g, 14);
    // degraus fundidos no topo da carcaça (como na referência)
    caixa(0.075, 0.012, 0.11, azul, -0.115, AY + 0.098, 0);
    caixa(0.05, 0.008, 0.09, azul, -0.1, AY + 0.108, 0);
    // olhal de içamento
    caixa(0.03, 0.016, 0.03, azul, -0.115, AY + 0.112, 0);
    const olhal = add(new T.TorusGeometry(0.019, 0.0055, 8, 24), azul, v3(-0.115, AY + 0.138, 0)); olhal.rotation.y = 0;

    /* funcionamento (simplificado) */
    const estado = { ligado: 0, rev: 0, vel: 0 };
    return {
      objeto: g,
      controles: [
        { id: "ligado", nome: "Ligado (gira eixo e polia)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { estado.ligado = +v; } },
        { id: "polia", nome: "Polia", min: 0, max: 1, passo: 1, valor: 1, aplicar: v => { pol.visible = v > 0; } },
      ],
      animar(dt) {
        dt = Math.min(dt, 0.1);
        const alvo = estado.ligado ? 1 : 0; estado.vel += (alvo - estado.vel) * Math.min(1, dt * 1.2);
        estado.rev += estado.vel * 0.6 * 2 * PI * dt;   // câmera lenta: 0,6 volta por segundo a plena rotação (1760 rpm)
        gira.rotation.x = estado.rev;
      },
    };
  },
});
