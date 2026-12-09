/* CLP Siemens SIMATIC S7-1200, CPU 1214C DC/DC/DC, modelado de 1 prancha com várias vistas.
   Unidade: metro; origem: centro, face de baixo; frente em +Z, trilho DIN atrás, dados impressos na lateral +X.
   110 × 100 × 75 mm (L × A × P). Rótulos dos LEDs seguem a CPU 1214C (14 DI e 10 DQ), pois na prancha estão ilegíveis.
   Funcionamento simplificado: os LEDs acendem em sequência; saídas só em RUN. Sem lógica de programa. */
window.S7D = ({
  id: "clp-s7-1200",
  nome: "CLP Siemens S7-1200 · CPU 1214C DC/DC/DC",
  conexoes: [
    { nome: "Alimentação e entradas (bornes de cima)", pos: [0, 0.1, -0.012] },
    { nome: "Saídas (bornes de baixo)", pos: [0, 0, -0.012] },
    { nome: "Trilho DIN 35 mm", pos: [0, 0.05, -0.03] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylX } = kit;
    const g = new T.Group(), PI = Math.PI, mm = 0.001;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    // bloco em milímetros
    const bloco = (x0, x1, y0, y1, z0, z1, m) => add(new T.BoxGeometry((x1 - x0) * mm, (y1 - y0) * mm, (z1 - z0) * mm), m, v3((x0 + x1) / 2 * mm, (y0 + y1) / 2 * mm, (z0 + z1) / 2 * mm));
    const corpo = mat(0x4A5563, 0.08, 0.55), claro = mat(0x5C6775, 0.08, 0.5), escuro = mat(0x3F4954, 0.08, 0.6), furo = mat(0x0A0C0F, 0, 0.85), visor = mat(0x0B0D10, 0.3, 0.18), aco = mat(0xBFC2C5, 0.85, 0.32);
    // posições medidas na vista frontal da prancha (pixels → mm)
    const X = px => (px - 241) * 0.2607, Y = py => (474 - py) * 0.2445;
    const texto = (c, s, x, y, px, cor = "#EEF1F4", alinha = "center", peso = "bold", max) => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y, max); };
    const adesivo = (w, h, W, H, desenhar, p) => add(new T.PlaneGeometry(w * mm, h * mm), new T.MeshStandardMaterial({ map: canvasTex(W, H, desenhar), transparent: true, depthWrite: false, roughness: 0.55 }), v3(p[0] * mm, p[1] * mm, p[2] * mm));
    // adesivo desenhado nas coordenadas da prancha
    const impresso = (x0, y0, x1, y1, z, res, desenhar) => {
      const W = Math.min(512, Math.round((x1 - x0) * res)), H = Math.min(512, Math.round((y1 - y0) * res));
      return adesivo(X(x1) - X(x0), Y(y0) - Y(y1), W, H, c => { c.save(); c.scale(W / (x1 - x0), H / (y1 - y0)); c.translate(-x0, -y0); desenhar(c); c.restore(); }, [(X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, z]);
    };
    // perfil lateral (z, y) estendido na largura
    const lateral = (pontos, largura, m, x = 0) => {
      const geo = new T.ExtrudeGeometry(new T.Shape(pontos.map(([z, y]) => new T.Vector2(z * mm, y * mm))), { depth: (largura - 1) * mm, bevelEnabled: true, bevelThickness: 0.5 * mm, bevelSize: 0.4 * mm, bevelSegments: 1 });
      return add(geo.rotateY(-PI / 2).translate((largura - 1) / 2 * mm, 0, 0), m, v3(x * mm, 0, 0));
    };

    /* ---------- corpo: frente com o alto arredondado e rebaixo do trilho atrás ---------- */
    lateral([[-37.5, 1], [-37.5, 32], [-30, 32], [-30, 68], [-37.5, 68], [-37.5, 99], [10, 99.6], [19, 98.8], [27, 96.5], [33, 92.5], [36.5, 87], [36.5, 61], [34, 61], [34, 30], [37, 30], [37.5, 2], [35, 0.5], [-35, 0.5]], 110, corpo);

    /* ---------- tampa escura dos bornes, na curva do alto ---------- */
    const curva = [[36.9, 89], [33.6, 93.2], [27.4, 97.3], [19.2, 99.7], [11, 100.5]];
    const fita = [...curva, ...curva.slice().reverse().map(([z, y]) => [z - 1, y - 1.4])];
    lateral(fita, 94, visor, -1);
    for (let i = 0; i < 13; i++) add(new T.CylinderGeometry(1.5 * mm, 1.5 * mm, 0.5 * mm, 14), escuro, v3((-42 + i * 6.9) * mm, 100.05 * mm, 15 * mm));

    /* ---------- grade dos bornes: em cima (atrás) e embaixo ---------- */
    for (let i = 0; i < 14; i++) {
      const x = -48.5 + i * 7.45;
      for (const [z0, z1] of [[-34, -23], [-17, -3]]) { bloco(x - 2.6, x + 2.6, 99.9, 100.6, z0, z1, furo); bloco(x - 1.6, x + 1.6, 100.3, 100.8, z0 + 2, z0 + 5, escuro); }
      for (const [z0, z1] of [[-26, -9], [-3, 20]]) bloco(x - 2.4, x + 2.4, -0.1, 0.8, z0, z1, furo);
    }
    for (const x of [-30, -4, 22]) bloco(x - 0.6, x + 0.6, 99.8, 101.4, -37, 4, corpo);

    /* ---------- faixa central: LEDs, tampa do cartão e dobradiças ---------- */
    bloco(-55, 55, 30.2, 60.8, 33.5, 37, escuro);
    bloco(X(31), X(100), Y(345), Y(228), 36.5, 37.8, claro);
    bloco(X(103), X(240), Y(345), Y(228), 36.5, 37.4, claro);
    bloco(X(243), X(451), Y(354), Y(228), 36.5, 37.8, claro);
    for (const py of [229, 333]) for (const [a, b] of [[32, 99], [244, 450]]) {
      add(cylX(1.6 * mm, (X(b) - X(a)) * mm, 18), claro, v3((X(a) + X(b)) / 2 * mm, Y(py) * mm, 38 * mm));
      for (const px of [a, b]) add(cylX(2 * mm, 1.6 * mm, 18), escuro, v3(X(px) * mm, Y(py) * mm, 38 * mm));
    }

    /* ---------- LEDs ---------- */
    const luz = (cor, brilho) => new T.MeshStandardMaterial({ color: cor, emissive: brilho, roughness: 0.3 });
    const apagado = luz(0x15191E, 0x000000), verde = luz(0x55FF74, 0x22D448), ambar = luz(0xFFC233, 0xD98E00);
    const led = (px, py) => { const o = add(new T.BoxGeometry(1.7 * mm, 1.7 * mm, 0.7 * mm), apagado, v3(X(px) * mm, Y(py) * mm, 38 * mm)); o.userData.movel = true; return o; };
    const xa = i => 262 + i * 11, xb = i => 362 + i * 11;
    const entradas = [...Array(8).keys()].map(i => led(xa(i), 242)).concat([...Array(6).keys()].map(i => led(xb(i), 242)));
    const saidas = [...Array(8).keys()].map(i => led(xa(i), 346)).concat([...Array(2).keys()].map(i => led(xb(i), 346)));
    const [ledRun] = [led(60, 242), led(72, 242), led(83, 242)];

    /* ---------- inscrições da frente ---------- */
    impresso(48, 118, 138, 150, 37.1, 5, c => { c.fillStyle = "#0F8F98"; c.fillRect(55, 123, 77, 21); texto(c, "SIEMENS", 93.5, 134.5, 15, "#fff", "center", "900", 70); });
    impresso(330, 120, 440, 165, 37.1, 4.5, c => { texto(c, "SIMATIC", 357, 135, 16, "#EEF1F4", "left"); texto(c, "S7-1200", 357, 153, 16, "#EEF1F4", "left"); });
    impresso(44, 246, 98, 322, 37.95, 6, c => {
      ["RUN / STOP", "ERROR", "MAINT"].forEach((s, i) => { c.save(); c.translate([60, 72, 83][i], 250); c.rotate(PI / 2); texto(c, s, 0, 0, 8, "#EEF1F4", "left"); c.restore(); });
    });
    const dados = c => {
      c.strokeStyle = "#EEF1F4"; c.lineWidth = 1;
      const grupo = (x0, n, nome, y, acima) => {
        const x1 = x0 + (n - 1) * 11;
        c.beginPath(); const yb = acima ? y - 7 : y + 7; c.moveTo(x0 - 5, yb); c.lineTo(x0 - 5, y + (acima ? -1 : 1) * -1); c.moveTo(x0 - 5, acima ? y + 6 : y - 6); c.lineTo(x1 + 5, acima ? y + 6 : y - 6); c.stroke();
        for (let i = 0; i < n; i++) texto(c, "." + i, x0 + i * 11, y, 7.5);
        texto(c, nome, x0 - 4, acima ? y + 14 : y - 14, 9.5, "#EEF1F4", "left");
      };
      grupo(262, 8, "DI a", 257, true); grupo(362, 6, "DI b", 257, true);
      grupo(262, 8, "DQ a", 318, false); grupo(362, 2, "DQ b", 318, false);
      texto(c, "CPU 1214C", 430, 285, 10.5, "#EEF1F4", "right"); texto(c, "DC/DC/DC", 430, 297, 10.5, "#EEF1F4", "right");
    };
    impresso(250, 248, 350, 340, 37.95, 5, dados); impresso(350, 248, 440, 340, 37.95, 5, dados);   // dois adesivos para o texto ficar nítido

    /* ---------- lateral direita: identificação ---------- */
    adesivo(40, 66, 310, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      texto(c, "SIEMENS", 18, 30, 38, "#EEF1F4", "left", "900");
      ["SIMATIC S7-1200", "CPU 1214C", "DC/DC/DC", "6ES7 214-1AG40-0XB0"].forEach((s, i) => texto(c, s, 18, 72 + i * 32, 25, "#EEF1F4", "left", "", 284));
      c.fillStyle = "#EEF1F4"; c.fillRect(18, 330, 62, 62);
      c.fillStyle = "#4A5563"; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i * 5 + j * 3 + i * j) % 3 === 0) c.fillRect(21 + i * 7, 333 + j * 7, 6, 6);
      texto(c, "CE", 18, 436, 46, "#EEF1F4", "left", "");
      c.strokeStyle = "#EEF1F4"; c.lineWidth = 3; c.strokeRect(118, 416, 24, 34); c.beginPath(); c.moveTo(108, 408); c.lineTo(152, 456); c.moveTo(152, 408); c.lineTo(108, 456); c.stroke();
      texto(c, "Made in Germany", 18, 484, 22, "#EEF1F4", "left", "");
    }, [55.15, 49, 8]).rotation.y = PI / 2;
    for (const s of [-1, 1]) {
      bloco(s * 55 - 0.15, s * 55 + 0.15, 8, 92, -21.4, -20.8, furo);
      for (const [y, z] of [[6, -33], [24, -33], [76, -33], [94, -33]]) bloco(s * 55 - 0.2, s * 55 + 0.2, y - 3, y + 3, z - 2, z + 2, furo);
      bloco(s * 55 - 1, s * 55 + 1, 42, 54, 29, 34, escuro);
    }
    bloco(-55.2, -54.9, 44, 53, -6, -2, furo);

    /* ---------- traseira: orelhas de fixação, nervuras e trava do trilho ---------- */
    for (const x of [-38, 38]) { bloco(x - 8, x + 8, 76, 99, -39, -37.5, claro); bloco(x - 3.5, x + 3.5, 82, 93, -39.2, -38.8, furo); }
    for (let i = 0; i < 6; i++) { const x = -45 + i * 18; bloco(x - 0.7, x + 0.7, 2, 30, -38.5, -37.5, claro); }
    for (const y of [2, 18, 30, 70]) bloco(-52, 52, y - 0.7, y + 0.7, -38.5, -37.5, claro);
    for (const x of [-50, 50]) for (const y of [6, 26, 72, 95]) bloco(x - 2.6, x + 2.6, y - 2.6, y + 2.6, -38.7, -38.3, furo);
    add(new T.TorusGeometry(2.8 * mm, 0.7 * mm, 8, 20), escuro, v3(0, 50 * mm, -30.2 * mm));
    bloco(-7, 7, 0, 33, -40, -38.5, aco);
    bloco(-3, 3, 24, 34, -40.2, -39.8, furo);
    bloco(-2.5, 2.5, 8, 15, -40.2, -39.8, furo);
    bloco(-8, 8, -1, 2, -41, -37.5, aco);

    /* ---------- estado ---------- */
    const estado = { alimentado: 0, run: 1, di: 0, dq: 0 };
    const atualizar = () => {
      const on = estado.alimentado > 0, rodando = on && estado.run > 0;
      ledRun.material = !on ? apagado : rodando ? verde : ambar;
      entradas.forEach((o, i) => { o.material = on && i < estado.di ? verde : apagado; });
      saidas.forEach((o, i) => { o.material = rodando && i < estado.dq ? verde : apagado; });
    };
    const controle = (id, nome, chave, max, valor) => ({ id, nome, min: 0, max, passo: 1, valor, aplicar: v => { estado[chave] = v; atualizar(); } });

    return {
      objeto: g,
      mostrar(run, X, Y) {   // usado pela bancada: acende cada LED conforme o estado real de entradas e saídas
        ledRun.material = run ? verde : ambar;
        entradas.forEach((o, i) => { o.material = X[i] ? verde : apagado; });
        saidas.forEach((o, i) => { o.material = Y[i] ? verde : apagado; });
      },
      controles: [
        controle("alimentado", "Alimentado (24 V)", "alimentado", 1, 0),
        controle("modoRun", "Modo RUN (desmarcado: STOP)", "run", 1, 1),
        controle("entradas", "Entradas acionadas (DI)", "di", 14, 0),
        controle("saidas", "Saídas acionadas (DQ)", "dq", 10, 0),
      ],
    };
  },
});
