/* IHM Siemens SIMATIC HMI KTP700 Basic (7", teclas F1 a F8), modelada de 1 prancha com várias vistas.
   Unidade: metro; origem: centro, face de baixo; tela em +Z.
   Frente 214 × 158 mm, corte do painel 197 × 141 mm e profundidade 39 mm (dados publicados do KTP700 Basic); detalhes estimados pela prancha.
   As telas são um exemplo didático simples, não são do equipamento. */
Biblioteca.registrar({
  id: "ihm",
  nome: "IHM Siemens SIMATIC KTP700 Basic · 7 pol.",
  conexoes: [
    { nome: "Alimentação 24 V CC", pos: [0.05, 0, -0.008] },
    { nome: "Rede PROFINET", pos: [-0.03, 0, -0.008] },
    { nome: "Fixação no painel (corte 197 × 141 mm)", pos: [0, 0.079, 0.0125] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylZ } = kit;
    const g = new T.Group(), PI = Math.PI, mm = 0.001;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const bloco = (x0, x1, y0, y1, z0, z1, m) => add(new T.BoxGeometry((x1 - x0) * mm, (y1 - y0) * mm, (z1 - z0) * mm), m, v3((x0 + x1) / 2 * mm, (y0 + y1) / 2 * mm, (z0 + z1) / 2 * mm));
    const placa = (w, h, d, r, m, y, z) => add(new T.RoundedBoxGeometry(w * mm, h * mm, d * mm, 2, r * mm), m, v3(0, y * mm, z * mm));
    const cinza = mat(0x8D8A86, 0.05, 0.55), cinzaEsc = mat(0x7B7874, 0.05, 0.6), furo = mat(0x0B0C0D, 0, 0.85), borracha = mat(0x151515, 0, 0.7), azul = mat(0x6E7C93, 0.05, 0.4), vidro = mat(0x14171C, 0.3, 0.15), tecla = mat(0x8C99AD, 0.05, 0.35);
    // posições medidas na vista frontal da prancha (pixels → mm)
    const X = px => (px - 233.5) * 0.5132, Y = py => (418 - py) * 0.5;
    const texto = (c, s, x, y, px, cor = "#fff", alinha = "center", peso = "bold", max) => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y, max); };
    const adesivo = (w, h, W, H, desenhar, p) => add(new T.PlaneGeometry(w * mm, h * mm), new T.MeshStandardMaterial({ map: canvasTex(W, H, desenhar), transparent: true, depthWrite: false, roughness: 0.5 }), v3(p[0] * mm, p[1] * mm, p[2] * mm));
    const impresso = (x0, y0, x1, y1, z, res, desenhar) => {
      const W = Math.min(512, Math.round((x1 - x0) * res)), H = Math.min(512, Math.round((y1 - y0) * res));
      return adesivo(X(x1) - X(x0), Y(y0) - Y(y1), W, H, c => { c.save(); c.scale(W / (x1 - x0), H / (y1 - y0)); c.translate(-x0, -y0); desenhar(c); c.restore(); }, [(X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, z]);
    };

    /* ---------- moldura, vedação e caixa traseira ---------- */
    placa(214, 158, 6, 2.4, cinza, 79, 16.5);
    placa(208, 152, 2, 0.8, borracha, 79, 12.6);
    placa(196, 140, 33, 2, cinza, 79, -3);

    /* ---------- frente: película, tela e teclas ---------- */
    bloco(X(55), X(413), Y(397), Y(108), 19, 19.8, azul);
    bloco(X(80), X(391), Y(339), Y(161), 19.6, 20.1, vidro);
    impresso(60, 116, 170, 150, 20, 4.4, c => { c.fillStyle = "#0F8F98"; c.fillRect(82, 123, 72, 19); texto(c, "SIEMENS", 118, 133, 14, "#fff", "center", "900", 66); });
    impresso(290, 118, 404, 148, 20, 4.4, c => texto(c, "SIMATIC HMI", 398, 133, 15, "#fff", "right", "", 100));
    const xTecla = i => 101 + i * 38.75;
    for (let i = 0; i < 8; i++) add(new T.RoundedBoxGeometry(13.4 * mm, 13 * mm, 1.4 * mm, 2, 0.6 * mm), tecla, v3(X(xTecla(i)) * mm, Y(380) * mm, 20 * mm));
    impresso(82, 352, 392, 366, 20, 1.65, c => { for (let i = 0; i < 8; i++) texto(c, "F" + (i + 1), xTecla(i) - 9, 359, 11); });
    const marcaTecla = add(new T.PlaneGeometry(9 * mm, 1.8 * mm), new T.MeshBasicMaterial({ color: 0x35E0FF, toneMapped: false }), v3(0, Y(389) * mm, 20.9 * mm)); marcaTecla.userData.movel = true;

    /* ---------- tela de exemplo (redesenhada conforme os controles) ---------- */
    const estado = { ligada: 1, tela: 1, nivel: 60 }, historico = Array(40).fill(60);
    const texTela = canvasTex(512, 285, () => { });
    const desenharTela = () => {
      const c = texTela.image.getContext("2d"), n = estado.nivel, alto = n > 85, baixo = n < 15;
      c.fillStyle = "#DDE2E8"; c.fillRect(0, 0, 512, 285);
      c.fillStyle = "#1E3A5F"; c.fillRect(0, 0, 512, 34);
      texto(c, ["Visão geral", "Tendência do nível", "Alarmes"][estado.tela - 1], 12, 18, 18, "#fff", "left");
      if (alto || baixo) { c.fillStyle = "#E8A21A"; c.fillRect(392, 6, 110, 22); texto(c, "ALARME", 447, 18, 14, "#111"); }
      if (estado.tela === 1) {
        c.strokeStyle = "#3B4452"; c.lineWidth = 4; c.strokeRect(60, 55, 130, 190);
        c.fillStyle = "#2C8BE0"; c.fillRect(62, 243 - n * 1.86, 126, n * 1.86);
        texto(c, "TQ-01", 125, 264, 15, "#222");
        texto(c, "Nível", 330, 78, 18, "#3B4452"); texto(c, n + " %", 330, 122, 52, "#111");
        c.fillStyle = baixo ? "#9AA3AF" : "#1EA65A"; c.beginPath(); c.arc(270, 200, 22, 0, 7); c.fill(); texto(c, "M", 270, 201, 20);
        texto(c, baixo ? "Bomba parada" : "Bomba ligada", 305, 201, 18, "#222", "left");
      } else if (estado.tela === 2) {
        c.strokeStyle = "#B4BCC8"; c.lineWidth = 1;
        for (let v = 0; v <= 100; v += 25) { const y = 250 - v * 1.9; c.beginPath(); c.moveTo(50, y); c.lineTo(490, y); c.stroke(); texto(c, String(v), 42, y, 12, "#3B4452", "right"); }
        c.strokeStyle = "#1F6FD0"; c.lineWidth = 3; c.beginPath(); historico.forEach((v, i) => { const x = 50 + i * 440 / 39, y = 250 - v * 1.9; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
        texto(c, "%", 20, 48, 13, "#3B4452");
      } else {
        const linha = (y, s, cor) => { c.fillStyle = cor; c.fillRect(20, y, 472, 40); texto(c, s, 34, y + 21, 17, "#111", "left"); };
        if (alto) linha(60, "Nível alto no TQ-01 (acima de 85 %)", "#F4C04B");
        else if (baixo) linha(60, "Nível baixo no TQ-01 (abaixo de 15 %)", "#F4C04B");
        else linha(60, "Nenhum alarme ativo", "#BFE3C6");
      }
      texTela.needsUpdate = true;
    };
    const tela = add(new T.PlaneGeometry((X(389) - X(82)) * mm, (Y(163) - Y(337)) * mm), new T.MeshBasicMaterial({ map: texTela, toneMapped: false }), v3(X(235.5) * mm, Y(250) * mm, 20.2 * mm)); tela.userData.movel = true;

    /* ---------- traseira: etiqueta, grade e parafusos ---------- */
    const ZT = -19.6;
    adesivo(78, 41, 512, 270, (c, w, h) => {
      c.fillStyle = "#F4F4F2"; c.fillRect(0, 0, w, h);
      texto(c, "SIEMENS", 190, 28, 38, "#111", "center", "900");
      c.fillStyle = "#111"; c.fillRect(20, 66, 74, 74); c.fillStyle = "#F4F4F2"; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i * 7 + j * 3 + i * j) % 3 === 0) c.fillRect(23 + i * 7.7, 69 + j * 7.7, 7, 7);
      ["SIMATIC HMI", "6AV2 123-2GB03-0AX0", "KTP700 Basic PN", "DC 24 V ⎓"].forEach((s, i) => texto(c, s, 110, 75 + i * 32, 22, "#222", "left", "", 240));
      texto(c, "EAC CE", 368, 90, 38, "#111", "left", "bold", 124);
      c.strokeStyle = "#111"; c.lineWidth = 4; c.beginPath(); c.moveTo(430, 130); c.lineTo(458, 178); c.lineTo(402, 178); c.closePath(); c.stroke();
      texto(c, "Made in China", 110, 240, 22, "#222", "left", "");
    }, [46, 111, ZT]).rotation.y = PI;
    for (let i = 0; i < 18; i++) bloco(-47 + i * 5.5 - 1.1, -47 + i * 5.5 + 1.1, 21, 36, ZT, -19.3, furo);
    bloco(-62, 62, 9, 17, -20.2, -19, cinzaEsc);
    add(cylZ(2.6 * mm, 0.6 * mm, 18), cinzaEsc, v3(0, 72 * mm, ZT * mm)); add(cylZ(1 * mm, 0.8 * mm, 12), furo, v3(0, 72 * mm, ZT * mm));
    for (const x of [-72, -22, 22, 72]) { bloco(x - 4, x + 4, 140, 147, -20.4, -19.4, cinzaEsc); add(cylZ(1.8 * mm, 0.6 * mm, 14), furo, v3(x * mm, 143.5 * mm, -20.4 * mm)); }
    for (const x of [-80, 80]) add(cylZ(3 * mm, 0.8 * mm, 14), furo, v3(x * mm, 15 * mm, ZT * mm));

    /* ---------- aletas de ventilação nas laterais, em cima e embaixo ---------- */
    for (const s of [-1, 1]) {
      for (let i = 0; i < 15; i++) {
        const y = 24 + i * 7.6;
        bloco(s * 98 - 0.15, s * 98 + 0.15, y, y + 3.4, -19, -8, furo);                  // rasgo na lateral
        bloco(s * 92 - 5, s * 92 + 5, y, y + 3.4, ZT, -19.3, furo);                      // continuação atrás
      }
      for (const y of [96, 74]) bloco(s * 98 - 0.2, s * 98 + 0.2, y, y + 8, 0, 7, furo);
      bloco(s * 98 - 0.2, s * 98 + 0.2, 28, 62, 0.5, 6, furo);
    }
    for (let i = 0; i < 28; i++) {
      const x = -86 + i * 6.35;
      if (Math.abs(x) < 6) continue;
      bloco(x - 1.4, x + 1.4, 148.8, 149.15, -19, -7, furo);
      bloco(x - 1.4, x + 1.4, 140, 147, ZT, -19.3, furo);
    }
    for (const x of [-80, -42, 0, 42, 80]) bloco(x - 3, x + 3, 148.8, 149.2, 0, 6, furo);
    for (const x of [-61, -21, 21, 61]) bloco(x - 11, x + 11, 148.8, 149.2, 1.5, 4.5, furo);
    for (let i = 0; i < 20; i++) bloco(-66 + i * 7 - 1.4, -66 + i * 7 + 1.4, 8.85, 9.2, -19, -6, furo);
    for (const x of [-86, 86]) bloco(x - 2.2, x + 2.2, 8.8, 9.2, -6, 8, furo);

    /* ---------- estado ---------- */
    const atualizar = () => {
      tela.visible = marcaTecla.visible = estado.ligada > 0;
      marcaTecla.position.x = X(xTecla(estado.tela - 1)) * mm;
      desenharTela();
    };
    atualizar();

    return {
      objeto: g,
      // usado pela bancada: a tela passa a mostrar a textura do processo e a marca acompanha a tecla F da página
      usarTela(tex) { tela.material.map = tex; tela.material.needsUpdate = true; },
      marcarTecla(i) { marcaTecla.position.x = X(xTecla(i)) * mm; },
      controles: [
        { id: "ligada", nome: "IHM ligada", min: 0, max: 1, passo: 1, valor: 1, aplicar: v => { estado.ligada = v; atualizar(); } },
        { id: "tela", nome: "Tela (teclas F1 a F3)", min: 1, max: 3, passo: 1, valor: 1, aplicar: v => { estado.tela = Math.round(v); atualizar(); } },
        { id: "nivel", nome: "Nível do tanque (%)", min: 0, max: 100, passo: 1, valor: 60, aplicar: v => { if (v !== estado.nivel) { historico.push(v); historico.shift(); } estado.nivel = v; atualizar(); } },
      ],
    };
  },
});
