/* Cópia de "Projeto geração de imagens 3D/assets/motoredutor/motoredutor" (09/12/2026), com o controle "vel" para o simulador impor a rotação. */
/* Motorredutor de coroa e rosca sem-fim (caixa tipo NMRV/W050) com motor WEG 0,75 kW em flange B14, modelado de 1 prancha com várias vistas (sem cotas).
   Unidade: metro. Origem no chão, sob o eixo de saída; eixo do motor (e da rosca) ao longo de X, ventilador em +X; eixo de saída oco ao longo de Z.
   Placa de identificação no lado +Z do motor; logotipo em relevo no lado −Z. Medidas estimadas pelo porte (caixa ~130 mm, motor carcaça 80).
   A prancha mostra flange de saída também na vista frontal; aqui a flange fica só na face +Z (como nas vistas lateral e em perspectiva) e tampa redonda na −Z. */
Biblioteca.registrar({
  id: "motoredutor",
  nome: "Motorredutor coroa e sem-fim tipo NMRV 050 · motor WEG 0,75 kW",
  conexoes: [
    { nome: "Eixo de saída oco (Ø 25 mm)", pos: [0, 0.07, 0.075] },
    { nome: "Caixa de ligação do motor", pos: [0.22, 0.26, 0] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const grupo = (pai = g) => { const o = new T.Group(); o.userData.movel = true; pai.add(o); return o; };
    const caixa = (x0, x1, y0, y1, z0, z1, m, pai = g, r = 0.004) => add(new T.RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, Math.min(r, (x1 - x0) / 2.1, (y1 - y0) / 2.1, (z1 - z0) / 2.1)), m, v3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), pai);
    const cilX = (r, x0, x1, m, y, z = 0, pai = g, n = 40) => add(new T.CylinderGeometry(r, r, x1 - x0, n).rotateZ(PI / 2), m, v3((x0 + x1) / 2, y, z), pai);
    const cilZ = (r, z0, z1, m, x, y, pai = g, n = 40) => add(new T.CylinderGeometry(r, r, z1 - z0, n).rotateX(PI / 2), m, v3(x, y, (z0 + z1) / 2), pai);

    const casca = mat(0x1F4FB0, 0.35, 0.4, { transparent: true }), azul = mat(0x1F4FB0, 0.35, 0.4), azulEsc = mat(0x173E8C, 0.35, 0.45),
      alu = mat(0xC5CAD0, 0.75, 0.3), aco = mat(0xB8BDC3, 0.85, 0.28), escuro = mat(0x2A2D33, 0.4, 0.5), bronze = mat(0xB0803A, 0.8, 0.35), preto = mat(0x111214, 0.2, 0.6);
    const est = { ligado: 0, corte: 0, relacao: 30, ang: 0, vel: 0, velExt: -1 };   // velExt >= 0: rotação imposta pelo simulador
    const YS = 0.07, YM = 0.12;                 // altura do eixo de saída e do eixo do motor/rosca (distância entre centros 50 mm)

    /* ---------- caixa de redução (carcaça com nervuras) ---------- */
    const carcaca = grupo();
    caixa(-0.065, 0.065, 0.0, 0.16, -0.06, 0.06, casca, carcaca, 0.008);
    for (const s of [-1, 1]) {                                                                              // nervuras em grade nas faces laterais
      for (const x of [-0.04, 0, 0.04]) caixa(x - 0.004, x + 0.004, 0.005, 0.155, s * 0.06, s * 0.068, casca, carcaca, 0.002);
      for (const y of [0.03, 0.13]) caixa(-0.062, 0.062, y - 0.004, y + 0.004, s * 0.06, s * 0.068, casca, carcaca, 0.002);
      for (const x of [-0.05, 0.05]) for (const y of [0.015, 0.145]) { cilZ(0.008, s * 0.06, s * 0.071, casca, x, y, carcaca, 16); cilZ(0.005, s * 0.071, s * 0.075, alu, x, y, carcaca, 6); }
    }
    for (const x of [-0.045, 0.045]) for (const z of [-0.04, 0.04]) { add(new T.CylinderGeometry(0.006, 0.006, 0.004, 6), alu, v3(x, 0.162, z), carcaca); add(new T.CylinderGeometry(0.006, 0.006, 0.004, 6), alu, v3(x, -0.0, z), carcaca); }
    add(new T.CylinderGeometry(0.018, 0.018, 0.006, 24), casca, v3(0, 0.163, 0), carcaca);                    // bujão de óleo no topo
    add(new T.CylinderGeometry(0.008, 0.008, 0.006, 6), alu, v3(0, 0.168, 0), carcaca);
    // extremidade da rosca (−X) com tampa redonda
    cilX(0.032, -0.075, -0.065, casca, YM, 0, carcaca); cilX(0.022, -0.079, -0.075, alu, YM, 0, carcaca, 24);
    // face −Z: tampa redonda (lado oposto à flange)
    cilZ(0.05, -0.075, -0.068, casca, 0, YS, carcaca); cilZ(0.03, -0.08, -0.075, casca, 0, YS, carcaca); cilZ(0.0135, -0.081, -0.079, escuro, 0, YS, carcaca, 24);
    // face +Z: flange de saída de alumínio com 4 orelhas e furo do eixo oco
    cilZ(0.042, 0.068, 0.08, alu, 0, YS, carcaca);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, cx = Math.cos(a) * 0.058, cy = YS + Math.sin(a) * 0.058;
      cilZ(0.011, 0.068, 0.078, alu, cx, cy, carcaca, 20); cilZ(0.0055, 0.078, 0.0785, escuro, cx, cy, carcaca, 12);
      const o = add(new T.BoxGeometry(0.022, 0.03, 0.01), alu, v3(Math.cos(a) * 0.045, YS + Math.sin(a) * 0.045, 0.073), carcaca); o.rotation.z = a + PI / 2; }
    cilZ(0.028, 0.08, 0.083, escuro, 0, YS, carcaca);

    /* ---------- dentro: rosca sem-fim (aço) e coroa (bronze) ---------- */
    const rosca = grupo(); rosca.position.set(0, YM, 0);
    cilX(0.01, -0.075, 0.08, aco, 0, 0, rosca, 20);
    const hel = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * PI * 2 * 6; hel.push(v3(-0.045 + t * 0.09, Math.cos(a) * 0.016, Math.sin(a) * 0.016)); }
    add(new T.TubeGeometry(new T.CatmullRomCurve3(hel), 240, 0.0045, 6), aco, v3(0, 0, 0), rosca);
    const coroa = grupo(); coroa.position.set(0, YS, 0);
    const dentes = (() => { const s = new T.Shape(), n = 30, R = 0.043, r = 0.038; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * PI * 2, rr = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      const h = new T.Path(); h.absarc(0, 0, 0.0135, 0, PI * 2, true); s.holes.push(h); return new T.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false }); })();
    add(dentes, bronze, v3(0, 0, -0.012), coroa);
    // eixo oco de saída com rasgo de chaveta (gira com a coroa)
    const oco = (() => { const s = new T.Shape(); s.absarc(0, 0, 0.0175, 0, PI * 2); const h = new T.Path(); h.absarc(0, 0, 0.0125, 0, PI * 2, true); s.holes.push(h);
      return new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 24 }); })();
    add(oco, aco, v3(0, 0, -0.078), coroa);
    add(new T.BoxGeometry(0.006, 0.004, 0.16), aco, v3(0.0135, 0, 0.002), coroa);                                 // chaveta (mostra o giro)

    /* ---------- flange de entrada e motor WEG ---------- */
    cilX(0.05, 0.065, 0.09, casca, YM, 0, carcaca); cilX(0.07, 0.09, 0.108, azul, YM, 0); cilX(0.063, 0.108, 0.12, azulEsc, YM, 0);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; cilX(0.006, 0.104, 0.112, alu, YM + Math.sin(a) * 0.062, Math.cos(a) * 0.062, g, 6); }
    const XM0 = 0.12, XM1 = 0.33, RM = 0.074;
    cilX(RM, XM0, XM1, azul, YM, 0, g, 48);
    for (let d = 0; d < 360; d += 12) { const a = d * PI / 180; if (d > 60 && d < 120) continue;                  // aletas (topo livre para a caixa de ligação)
      if (d > 345 || d < 15) continue; const o = add(new T.BoxGeometry(XM1 - XM0 - 0.024, 0.008, 0.014).translate(0, 0, RM + 0.003), azul, v3((XM0 + XM1) / 2, YM, 0)); o.rotation.x = -a; }
    cilX(RM + 0.006, XM1 - 0.012, XM1, azul, YM, 0); cilX(RM + 0.004, XM0, XM0 + 0.01, azul, YM, 0);
    // placa de identificação (lado +Z)
    caixa(0.165, 0.285, YM - 0.042, YM + 0.042, RM - 0.012, RM + 0.006, azul, g, 0.003);
    const placa = canvasTex(512, 320, (c, w, h) => { c.fillStyle = "#15171A"; c.fillRect(0, 0, w, h); c.strokeStyle = "#C9CDD2"; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = "#E8EAEC"; c.textBaseline = "middle"; c.font = "bold 26px Arial";
      [["Gearless S1", 24, 34], ["IP 55", 250, 34], ["Cl. B", 400, 34], ["TYPE: NMRV050", 24, 82], ["RPM 1400", 250, 82], ["PH 3", 400, 82]].forEach(([t, x, y]) => c.fillText(t, x, y));
      c.font = "24px Arial"; const col = [40, 160, 280, 400]; [["Y", "Hz", "kW", "A"], ["220", "60", "0.75", "3.4"], ["380", "60", "0.75", "1.95"]].forEach((l, i) => l.forEach((t, j) => c.fillText(t, col[j], 140 + i * 56)));
      c.strokeStyle = "#8A8F96"; c.lineWidth = 2; for (const y of [58, 108, 168, 224]) { c.beginPath(); c.moveTo(14, y); c.lineTo(w - 14, y); c.stroke(); } });
    add(new T.PlaneGeometry(0.11, 0.07), new T.MeshStandardMaterial({ map: placa, roughness: 0.4, metalness: 0.4 }), v3(0.225, YM, RM + 0.0065));
    // logotipo WEG em relevo (lado −Z)
    caixa(0.17, 0.27, YM - 0.045, YM + 0.045, -RM - 0.012, -RM + 0.01, azul, g, 0.004);
    const logo = canvasTex(256, 256, (c, w, h) => { c.fillStyle = "#1F4FB0"; c.fillRect(0, 0, w, h); c.strokeStyle = "#4C7AD0"; c.lineWidth = 10; c.strokeRect(70, 90, 116, 76); c.fillStyle = "#4C7AD0"; c.font = "900 56px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("WEG", 128, 130); });
    add(new T.PlaneGeometry(0.09, 0.08).rotateY(PI), new T.MeshStandardMaterial({ map: logo, roughness: 0.45, metalness: 0.35 }), v3(0.22, YM, -RM - 0.0125));
    for (const [x, y] of [[0.178, -0.037], [0.262, -0.037], [0.178, 0.037], [0.262, 0.037]]) cilZ(0.004, -RM - 0.015, -RM - 0.012, alu, x, YM + y, g, 8);
    // caixa de ligação com dois prensa-cabos voltados para +Z
    caixa(0.165, 0.285, YM + RM - 0.01, YM + RM + 0.05, -0.05, 0.05, azul, g, 0.006);
    caixa(0.16, 0.29, YM + RM + 0.05, YM + RM + 0.062, -0.055, 0.055, azul, g, 0.005);
    for (const x of [0.17, 0.28]) for (const z of [-0.045, 0.045]) add(new T.CylinderGeometry(0.004, 0.004, 0.004, 8), alu, v3(x, YM + RM + 0.064, z));
    for (const x of [0.2, 0.25]) { cilZ(0.013, 0.05, 0.062, azul, x, YM + RM + 0.022, g, 20); cilZ(0.008, 0.062, 0.064, escuro, x, YM + RM + 0.022, g, 16); }
    // tampa do ventilador (+X) com grade e logotipo
    // casca fechada (perfil na ordem certa para as faces apontarem para fora, e dupla face para não ficar oca/transparente), aberta só na grade da frente
    const azulDuplo = azul.clone(); azulDuplo.side = T.DoubleSide;
    add(new T.LatheGeometry([[0.083, 0], [0.082, 0.06], [0.07, 0.095], [0.05, 0.106]].map(([r, h]) => new T.Vector2(r, h)), 48).rotateZ(-PI / 2), azulDuplo, v3(XM1, YM, 0));
    add(new T.CircleGeometry(0.084, 48).rotateY(PI / 2), mat(0x0C1226, 0.2, 0.8), v3(XM1 + 0.0045, YM, 0));                  // fundo escuro atrás da ventoinha
    // ventoinha de plástico preso na ponta traseira do eixo (gira com o motor)
    const ventoinha = grupo(); ventoinha.position.set(XM1 + 0.055, YM, 0);
    const plastico = mat(0x1A1C20, 0.1, 0.6); plastico.side = T.DoubleSide;
    cilX(0.016, -0.012, 0.012, plastico, 0, 0, ventoinha, 20);
    for (let i = 0; i < 9; i++) { const o = add(new T.BoxGeometry(0.03, 0.06, 0.003).translate(0, 0.045, 0), plastico, v3(0, 0, 0), ventoinha); o.rotation.x = i / 9 * PI * 2; o.rotateY(0.45); }
    add(new T.TorusGeometry(0.073, 0.003, 6, 40).rotateY(PI / 2), plastico, v3(0, 0, 0), ventoinha);
    cilX(0.084, XM1 - 0.004, XM1 + 0.004, azul, YM, 0);                                                      // aro de encaixe da tampa
    const grade = canvasTex(256, 256, (c, w, h) => { c.fillStyle = "#1F4FB0"; c.fillRect(0, 0, w, h); c.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const x = 30 + i * 22, y = 30 + j * 22; if (Math.hypot(x + 8 - 128, y + 8 - 128) < 100 && !(Math.abs(y + 8 - 128) < 22 && Math.abs(x + 8 - 128) < 50)) c.fillRect(x, y, 15, 15); }
      c.globalCompositeOperation = "source-over"; c.fillStyle = "#1F4FB0"; c.fillRect(70, 104, 116, 50); c.fillStyle = "#E8ECF4"; c.fillRect(82, 112, 92, 34); c.fillStyle = "#1F4FB0"; c.font = "900 28px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("WEG", 128, 130); });
    add(new T.CircleGeometry(0.051, 40).rotateY(PI / 2), new T.MeshStandardMaterial({ map: grade, roughness: 0.5, metalness: 0.3, alphaTest: 0.5, side: T.DoubleSide }), v3(XM1 + 0.106, YM, 0));

    /* ---------- funcionamento ---------- */
    const atualizar = () => {
      casca.opacity = est.corte ? 0.18 : 1; casca.depthWrite = !est.corte;
      g.userData.rpmSaida = est.ligado ? Math.round(1400 / est.relacao) : 0;
    };
    atualizar();
    const ctl = (id, nome, chave, min, max, passo, valor) => ({ id, nome, min, max, passo, valor, aplicar: v => { est[chave] = +v; atualizar(); } });
    return {
      objeto: g,
      controles: [
        ctl("ligado", "Ligado", "ligado", 0, 1, 1, 0),
        ctl("corte", "Carcaça transparente (ver coroa e sem-fim)", "corte", 0, 1, 1, 0),
        ctl("relacao", "Relação de redução (i)", "relacao", 5, 100, 5, 30),
        ctl("vel", "Rotação imposta (−1 = livre)", "velExt", -1, 2, 0.01, -1),
      ],
      animar(dt) {
        dt = Math.min(dt, 0.1);
        if (est.velExt >= 0) est.vel = est.velExt; else est.vel += ((est.ligado ? 1 : 0) - est.vel) * Math.min(1, dt * 1.5);
        const w = est.vel * 2 * PI * 1.2;                                                                       // rosca em câmera lenta: 1,2 volta/s
        rosca.rotation.x += w * dt; ventoinha.rotation.x += w * dt; coroa.rotation.z -= w * dt / est.relacao;
      },
    };
  },
});
