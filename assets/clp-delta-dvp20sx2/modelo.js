/* CLP Delta DVP20SX2 · extraído da Bancada de Instrumentação e refeito a partir de 5 fotos do equipamento real.
   Unidade: metro da cena (2:1); origem: no centro da traseira do CLP; frente em +Z. */
Biblioteca.registrar({
  id: "clp-delta-dvp20sx2",
  nome: "CLP Delta DVP20SX2",
  conexoes: [
    { nome: "Fixação no trilho", pos: [0, 0, 0] },
    { nome: "Feixe dos bornes (saída por trás)", pos: [0.09, 0.185, 0.0] },
    { nome: "RS-485 (borne inferior)", pos: [0.008, -0.116, 0.06] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh, cylX, cylZ } = kit;
    const g = new T.Group();
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const cx = (x, y, z, w, h, d, m) => add(new T.BoxGeometry(w, h, d), m, v3(x, y, z));
    const PW = 0.16, PH = 0.2, PD = 0.11;
    const corpo = mat(0xE3E2DC, 0.05, 0.55), sombra = mat(0xC9C8C1, 0.05, 0.6), cinza = mat(0xA8ADB2, 0.1, 0.55), escuro = mat(0x2B2E33, 0.2, 0.5);
    // posições na face em pixels de um quadro 512 × 640 (medidas das fotos)
    const P = (px, py, z = PD) => v3((px / 512 - 0.5) * PW, (0.5 - py / 640) * PH, z);

    /* ---------- corpo com aletas de ventilação ---------- */
    cx(0, 0, PD / 2, PW, PH, PD, corpo);
    for (let i = 0; i < 7; i++) { const z = 0.014 + i * 0.0135; for (const y of [-1, 1]) cx(0, y * (PH / 2 + 0.0015), z, PW - 0.012, 0.003, 0.006, sombra); cx(PW / 2 + 0.0015, 0, z, 0.003, PH - 0.02, 0.006, sombra); }
    cx(-PW / 2 - 0.007, 0, PD / 2, 0.014, PH * 0.97, PD * 0.92, sombra);
    for (let i = 0; i < 6; i++) cx(-PW / 2 - 0.0148, 0, 0.02 + i * 0.014, 0.002, PH * 0.6, 0.006, corpo);
    for (const x of [-0.045, 0.045]) { cx(x, PH / 2 + 0.007, PD * 0.55, 0.026, 0.012, 0.028, corpo); }
    // presilha do trilho DIN na lateral direita
    cx(PW / 2 + 0.009, 0.012, 0.022, 0.013, 0.09, 0.026, cinza);
    for (const y of [-0.03, 0.012, 0.054]) cx(PW / 2 + 0.017, y, 0.022, 0.006, 0.016, 0.034, cinza);
    // etiqueta de patrimônio na lateral esquerda
    add(new T.PlaneGeometry(0.045, 0.085).rotateY(-Math.PI / 2), new T.MeshStandardMaterial({ map: canvasTex(128, 240, (c) => {
      c.fillStyle = "#F1F1EE"; c.fillRect(0, 0, 128, 240); c.save(); c.translate(100, 120); c.rotate(Math.PI / 2); c.fillStyle = "#17191C"; c.textAlign = "center"; c.font = "bold 28px Arial"; c.fillText("SENAI", 0, 0); c.restore();
      c.fillStyle = "#17191C"; for (let y = 14, i = 0; y < 226; i++) { const h = 2 + (i * 7) % 4; c.fillRect(24, y, 52, h); y += h + 2 + (i % 3); } }), roughness: 0.6 }), v3(-PW / 2 - 0.0162, -0.03, 0.06));

    /* ---------- face impressa ---------- */
    const estado = { run: false, io: { X: [], Y: [] } };
    const tela = document.createElement("canvas"); tela.width = 512; tela.height = 640;
    const tex = new T.CanvasTexture(tela); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    function desenha() {
      const c = tela.getContext("2d"), { X } = estado.io, Y = estado.io.Y;
      c.fillStyle = "#E3E2DC"; c.fillRect(0, 0, 512, 640);
      c.fillStyle = "#45484E"; c.textAlign = "left"; c.textBaseline = "middle"; c.font = "bold 34px Arial"; c.fillText("DVP20SX2", 24, 18);
      const led = (x, y, on, cor, r = 8) => { c.fillStyle = on ? cor : "#77797B"; c.beginPath(); c.arc(x, y, r * 1.05, 0, 7); c.fill(); };
      c.font = "20px Arial";
      [["POWER", true], ["RUN", estado.run], ["ERROR", false], ["USB", false], ["RS-232", false], ["RS-485", false]].forEach(([t, on], i) => { const y = [43, 70, 96, 123, 160, 186][i]; led(38, y, on, "#2FD06A"); c.fillStyle = "#45484E"; c.fillText(t, 56, y + 1); });
      for (const [t, x, w] of [["IN", 40, 36], ["OUT", 126, 46]]) { c.fillStyle = "#34373C"; c.fillRect(x, 220, w, 20); c.fillStyle = "#fff"; c.font = "bold 16px Arial"; c.fillText(t, x + 7, 231); }
      c.font = "20px Arial";
      for (let i = 0; i < 8; i++) { const y = 251 + i * 24.7; led(46, y, X[i], "#2FD06A", 6); c.fillStyle = "#45484E"; c.fillText(i, 60, y + 1); led(88, y, X[i], "#2FD06A", 5); if (i < 6) { led(132, y, Y[i], "#FF8A2D", 6); c.fillStyle = "#45484E"; c.fillText(i, 146, y + 1); } else led(140, y, false, "", 4); if (i < 4) led(168, y, Y[i], "#FF8A2D", 5); }
      const coluna = (nomes, x, y0, y1) => { const passo = (y1 - y0) / nomes.length; c.textAlign = "right"; nomes.forEach((n, i) => c.fillText(n, x, y0 + passo * (i + 0.5))); c.textAlign = "left"; };
      c.fillStyle = "#45484E"; c.font = "18px Arial";
      coluna(["V0+", "I0 +", "VI0−", "V1+", "I1 +", "VI1−", "V2+", "I2 +", "VI2−"], 236, 28, 262);
      coluna(["V3+", "I3 +", "VI3−", "FE", "VO0", "IO0", "VO1", "IO1", "AG"], 236, 282, 516);
      coluna(["S/S", "X0", "X1", "X2", "X3", "X4", "X5", "X6", "X7"], 414, 28, 262);
      coluna(["C0", "Y0", "Y1", "Y2", "•", "C1", "Y3", "Y4", "Y5"], 414, 282, 516);
      c.strokeStyle = "#45484E"; c.lineWidth = 2;
      const colchete = (x, y0, y1) => { c.beginPath(); c.moveTo(x + 12, y0); c.lineTo(x, y0); c.lineTo(x, y1); c.lineTo(x + 12, y1); c.stroke(); };
      colchete(178, 41, 360); colchete(178, 399, 503);
      for (const [t, y] of [["A/D", 190], ["D/A", 441]]) { c.fillStyle = "#34373C"; c.fillRect(152, y - 11, 46, 22); c.fillStyle = "#fff"; c.font = "bold 15px Arial"; c.fillText(t, 160, y + 1); }
      c.fillStyle = "#1D1F23"; c.fillRect(78, 470, 30, 54); c.fillStyle = "#8D9095"; c.fillRect(85, 478, 12, 38);
      c.strokeStyle = "#45484E"; c.lineWidth = 3; c.beginPath(); c.moveTo(52, 520); c.lineTo(52, 476); c.moveTo(40, 492); c.lineTo(52, 504); c.lineTo(64, 488); c.stroke();
      c.fillStyle = "#45484E"; c.font = "bold 16px Arial"; c.fillText("RUN", 136, 466); c.fillText("STOP", 132, 530);
      c.fillStyle = "#23252A"; c.beginPath(); c.ellipse(154, 497, 13, 20, 0, 0, 7); c.fill(); c.fillStyle = "#B83A2E"; c.fillRect(147, estado.run ? 481 : 497, 14, 16);
      for (const [x, n] of [[105, 0], [158, 1]]) { c.strokeStyle = "#45484E"; c.lineWidth = 3; c.beginPath(); c.arc(x, 573, 24, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.fillStyle = "#2F6DB5"; c.beginPath(); c.arc(x, 575, 14, 0, 7); c.fill(); c.fillStyle = "#E8C21C"; c.fillRect(x - 8, 573, 16, 4); c.fillRect(x - 2, 567, 4, 16); c.fillStyle = "#45484E"; c.font = "16px Arial"; c.fillText(n, x - 4, 612); }
      c.fillStyle = "#34373C"; c.fillRect(54, 618, 26, 20); c.fillStyle = "#fff"; c.font = "bold 16px Arial"; c.fillText("R", 61, 629);
      tex.needsUpdate = true;
    }
    add(new T.PlaneGeometry(PW, PH), new T.MeshStandardMaterial({ map: tex, roughness: 0.55 }), v3(0, 0, PD + 0.0006));
    // conector serial mini-DIN de 8 pinos: caixa preta saliente com a tomada redonda à esquerda e a ranhura de encaixe à direita (como nas fotos)
    const din = P(255, 566, PD + 0.002), dy = P(255, 566).y - 0.0022, pretoDin = mat(0x0C0D0F, 0.1, 0.8);
    cx(din.x, dy, din.z + 0.0025, 0.031, 0.028, 0.007, escuro);
    cx(din.x + 0.0118, dy, din.z + 0.0064, 0.006, 0.022, 0.002, pretoDin);
    const sx = din.x - 0.0032;
    add(new T.TorusGeometry(0.0118, 0.0016, 8, 28), cinza, v3(sx, dy, din.z + 0.0066));
    add(cylZ(0.0108, 0.002, 28), pretoDin, v3(sx, dy, din.z + 0.0058));
    for (let k = 0; k < 8; k++) { const a = Math.PI * 0.75 + k / 7 * Math.PI * 1.5; add(cylZ(0.0011, 0.001, 6), cinza, v3(sx + Math.cos(a) * 0.0062, dy + Math.sin(a) * 0.0062, din.z + 0.0068)); }
    add(cylZ(0.0024, 0.0012, 8), cinza, v3(sx, dy + 0.0082, din.z + 0.0068));   // lingueta de guia da tomada

    /* ---------- bornes verdes destacáveis: parafusos na lateral esquerda, fios entrando pela direita ---------- */
    const verde = mat(0x74C98A, 0.05, 0.5), D = 0.03;
    const lateral = (aberturas) => new T.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(96, 384, (c) => {
      c.fillStyle = "#6BC081"; c.fillRect(0, 0, 96, 384);
      for (let i = 0; i < 9; i++) { const y = 21 + i * 42.6; c.fillStyle = "#4E9C63"; c.fillRect(0, y - 21, 96, 3);
        if (aberturas) { c.fillStyle = "#16321F"; c.fillRect(30, y - 12, 34, 25); }
        else { c.fillStyle = "#2E6B41"; c.beginPath(); c.arc(48, y, 16, 0, 7); c.fill(); c.fillStyle = "#B9BEC3"; c.beginPath(); c.arc(48, y, 11, 0, 7); c.fill(); c.strokeStyle = "#454A50"; c.lineWidth = 4; c.beginPath(); c.moveTo(41, y - 6); c.lineTo(55, y + 6); c.stroke(); } }
    }) });
    const frente = new T.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(64, 384, (c) => { c.fillStyle = "#7DD093"; c.fillRect(0, 0, 64, 384); for (let i = 0; i <= 9; i++) { c.fillStyle = "#5BAF72"; c.fillRect(0, i * 42.6 - 1, 64, 2); } c.fillStyle = "#68BE7F"; c.fillRect(38, 0, 5, 384); }) });
    const dir = lateral(true), esq = lateral(false);
    // duas colunas retas e as mesmas duas alturas; as legendas da face usam exatamente estas faixas
    const BLOCOS = [[246, 28, 262], [246, 282, 516], [424, 28, 262], [424, 282, 516]].map(([x0, y0, y1]) => ({ x0, x1: x0 + 80, y0, y1 }));
    const preto = mat(0x131416, 0.25, 0.28), ponteira = mat(0xE6E4DC, 0.1, 0.5);
    BLOCOS.forEach((b, bi) => {
      const c = P((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), w = (b.x1 - b.x0) / 512 * PW, h = (b.y1 - b.y0) / 640 * PH, direita = c.x + w / 2;
      add(new T.BoxGeometry(w, h, D), [dir, esq, verde, verde, frente, verde], v3(c.x, c.y, PD + D / 2));
      cx(c.x - w * 0.12, c.y + h / 2 + 0.0035, PD + D * 0.4, w * 0.6, 0.007, D * 0.7, verde);
      cx(c.x - w * 0.12, c.y - h / 2 - 0.0035, PD + D * 0.4, w * 0.6, 0.007, D * 0.7, verde);
      // um fio preto por borne: sai na horizontal pela direita e sobe em arco até o feixe que vai para trás
      const colunaEsquerda = bi < 2;
      for (let n = 0; n < 9; n++) {
        const y = c.y + h / 2 - h * (21 + n * 42.6) / 384, z = PD + D * 0.55, k = bi * 9 + n;
        add(cylX(0.0026, 0.006, 7), ponteira, v3(direita + 0.0028, y, z));
        const ruido = (m) => ((k * 37) % m) / m - 0.5;
        const fim = v3(0.088 + ruido(7) * 0.022, 0.185 + ruido(5) * 0.012, 0.012 + ruido(11) * 0.024);
        const caminho = new T.CurvePath(), saida = v3(direita + 0.0058, y, z), reto = v3(direita + 0.0064, y, z);
        caminho.add(new T.LineCurve3(saida, reto));
        if (colunaEsquerda) {
          // sobe pelo vão entre as colunas, sem tocar os bornes da direita (entradas X e saídas Y),
          // e só vai para o feixe depois de passar o topo deles; os de baixo passam pela frente dos de cima
          const m = bi * 9 + n, xv = 0.029 + (m % 6) * 0.00115, zv = z + 0.004 + m * 0.0011;
          const sobe = v3(xv, y + 0.007, zv), topo = v3(xv, 0.103, zv);
          caminho.add(new T.CubicBezierCurve3(reto, v3(xv, y, z), v3(xv, y, zv), sobe));
          caminho.add(new T.LineCurve3(sobe, topo));
          caminho.add(new T.CubicBezierCurve3(topo, v3(xv, 0.15, zv), v3(0.062 + ruido(9) * 0.012, 0.198, zv * 0.55), fim));
        } else {
          const p1 = v3(direita + 0.034 + n * 0.0012, y - 0.004, z + 0.004);
          const p2 = v3(0.125 + ruido(9) * 0.026, 0.13 + y * 0.4, PD + 0.012 + ruido(8) * 0.02);
          caminho.add(new T.CubicBezierCurve3(reto, p1, p2, fim));
        }
        add(new T.TubeGeometry(caminho, 30, 0.0013, 5, false), preto, v3(0, 0, 0));
      }
    });
    // feixe amarrado que segue para trás da placa
    const feixe = new T.CatmullRomCurve3([v3(0.088, 0.185, 0.012), v3(0.096, 0.197, -0.002), v3(0.094, 0.188, -0.028)]);
    add(new T.TubeGeometry(feixe, 12, 0.016, 10, false), preto, v3(0, 0, 0));
    add(new T.TorusGeometry(0.017, 0.0022, 6, 20), ponteira, v3(0.0955, 0.196, -0.004)).rotation.x = 1.0;

    /* ---------- borne RS-485 embaixo, com o cabo ---------- */
    cx(0.008, -PH / 2 - 0.009, 0.062, 0.03, 0.016, 0.022, verde);
    const tubo = (pts, r, m, seg = 24) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => v3(...p))), seg, r, 6, false), m, v3(0, 0, 0));
    const capa = mat(0xD8D2C0, 0.05, 0.55);
    tubo([[0.003, -0.116, 0.064], [0.004, -0.128, 0.068], [0.013, -0.138, 0.07]], 0.0011, mat(0xC9302A, 0.1, 0.5), 10);
    tubo([[0.013, -0.116, 0.064], [0.015, -0.128, 0.069], [0.015, -0.139, 0.07]], 0.0011, mat(0xE8861C, 0.1, 0.5), 10);
    tubo([[0.014, -0.137, 0.07], [0.04, -0.156, 0.07], [0.085, -0.17, 0.055], [0.125, -0.168, 0.025]], 0.0048, capa);

    desenha();
    const materiaisFios = [preto, ponteira];
    return {
      objeto: g,
      controles: [
        { id: "fios", nome: "Fios ligados", min: 0, max: 1, passo: 1, valor: 1, aplicar: (v) => { for (const m of materiaisFios) m.visible = v > 0; } },
        { id: "run", nome: "CLP em RUN", min: 0, max: 1, passo: 1, valor: 0, aplicar: (v) => { estado.run = v > 0; desenha(); } },
        { id: "es", nome: "Entradas e saídas acesas", min: 0, max: 1, passo: 1, valor: 0, aplicar: (v) => { estado.io = { X: Array(8).fill(v > 0), Y: Array(6).fill(v > 0) }; desenha(); } },
      ],
    };
  },
});
