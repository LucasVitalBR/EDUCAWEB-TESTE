/* Bancada didática de acionamento por correias com inversor Schneider Altivar em painel separado, motor WEG e triturador (1 imagem de simulador, tela de conceito, sem manual).
   Unidade: metro; origem: centro da bancada, no chão; frente em +Z. Todas as medidas foram estimadas pela imagem, sem escala conhecida. */
Biblioteca.registrar({
  id: "bancada-correias",
  nome: "Bancada didática WEG · acionamento por correias com inversor Schneider Altivar",
  conexoes: [
    { nome: "Eixo do motor", pos: [-0.28, 0.86, 0.3] },
    { nome: "Caixa de ligação do motor", pos: [-0.28, 1.07, -0.07] },
    { nome: "Inversor Altivar (painel)", pos: [-1.13, 0.96, 0.27] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, mt, p, pai = g) => { const o = at(mesh(geo, mt), p); pai.add(o); return o; };
    const caixa = (w, h, d, mt, x, y, z, pai) => add(new T.BoxGeometry(w, h, d), mt, v3(x, y, z), pai);
    const cilZ = (r, z0, z1, mt, x, y, pai = g, n = 32) => { const o = add(new T.CylinderGeometry(r, r, z1 - z0, n), mt, v3(x, y, (z0 + z1) / 2), pai); o.rotation.x = PI / 2; return o; };
    const texto = (c, s, x, y, px, cor = "#222", alinha = "center", peso = "bold") => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y); };
    const placa = (w, h, x, y, z, desenhar, k = 1000, pai = g, transp = false) => {
      const W = Math.min(512, Math.round(w * k)), H = Math.min(512, Math.round(h * k));
      return add(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(W, H, c => desenhar(c, W, H)), roughness: 0.55, transparent: transp }), v3(x, y, z), pai);
    };

    const aco = mat(0x56616D, 0.15, 0.55), acoClaro = mat(0x6A7784, 0.15, 0.5), amarelo = mat(0xE9B91E, 0.2, 0.5), prata = mat(0xC6CAD0, 0.55, 0.4),
      azul = mat(0x1553A8, 0.3, 0.42), azulEsc = mat(0x0F3E80, 0.3, 0.45), preto = mat(0x16181B, 0.2, 0.6), ferro = mat(0x47525D, 0.2, 0.5), cinzaTri = mat(0x75838F, 0.1, 0.5),
      metal = mat(0xB8BDC4, 0.8, 0.3), vermelho = mat(0xD1262B, 0.1, 0.4), verde = mat(0x1FA347, 0.1, 0.4);

    /* ---------- estrutura da bancada (mais baixa e larga, para o conjunto ampliado) ---------- */
    const TOPO = 0.45, AMP = 1.3;      // altura do tampo e ampliação de motor, correia e triturador
    caixa(2.6, 0.04, 1.15, aco, -0.1, TOPO - 0.02, -0.1, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      caixa(0.08, 0.38, 0.08, aco, -0.1 + sx * 1.23, 0.22, -0.1 + sz * 0.5, g);
      caixa(0.13, 0.03, 0.13, amarelo, -0.1 + sx * 1.23, 0.015, -0.1 + sz * 0.5, g);
    }
    for (const sz of [-1, 1]) caixa(2.46, 0.05, 0.05, acoClaro, -0.1, 0.14, -0.1 + sz * 0.5, g);
    for (const sx of [-1, 1]) caixa(0.05, 0.05, 1.0, acoClaro, -0.1 + sx * 1.23, 0.14, -0.1, g);
    caixa(2.6, 0.18, 0.02, ferro, -0.1, 0.32, 0.465, g);   // avental frontal
    // placa de identificação
    placa(0.46, 0.15, -0.1, 0.32, 0.4765, (c, w, h) => { c.fillStyle = "#D2D5DA"; c.fillRect(0, 0, w, h); texto(c, "BANCADA DIDÁTICA", w / 2, h * 0.28, h * 0.19); texto(c, "Acionamento por Correias", w / 2, h * 0.54, h * 0.15, "#1B1F24", "center", ""); texto(c, "(Alta Carga)", w / 2, h * 0.78, h * 0.15, "#1B1F24", "center", ""); }, 1000);
    const matLiga = mat(0x1FA347, 0.1, 0.4);   // sem botões na bancada; mantido para o controle "run"
    const nMaquina = g.children.length;        // daqui em diante: peças que serão ampliadas

    /* ---------- motor trifásico WEG, eixo ao longo de Z ---------- */
    const MX = -0.76, MY = 0.88;
    caixa(0.5, 0.04, 0.7, ferro, MX, 0.66, -0.05, g);
    for (const sx of [-1, 1]) for (const sz of [-0.28, 0.18]) { add(new T.CylinderGeometry(0.014, 0.014, 0.02, 6), metal, v3(MX + sx * 0.21, 0.69, sz)); add(new T.CylinderGeometry(0.008, 0.008, 0.008, 6), preto, v3(MX + sx * 0.21, 0.7, sz)); }
    // corpo detalhado, copiado da peça "motor-weg" (carcaça aletada, placa, tampas, caixa de ligação e olhal), ampliado e girado para o eixo apontar para a frente
    const ESC = 1.65, motor = new T.Group();
    motor.position.set(MX, MY - 0.1 * ESC, -0.037); motor.rotation.y = -PI / 2; motor.scale.setScalar(ESC); g.add(motor);
    for (const sz of [-1, 1]) caixa(0.07, 0.036, 0.36, ferro, MX + sz * 0.165, 0.697, -0.06, g);   // réguas sob os pés
    (function (g) {
      const AY = 0.1;
      const caixa = (w, h, d, mt, x, y, z, pai = g) => add(new T.BoxGeometry(w, h, d), mt, v3(x, y, z), pai);
      const add = (geo, mt, p, pai = g) => { const o = at(mesh(geo, mt), p); pai.add(o); return o; };
      const cilX = (r, x0, x1, mt, y = AY, z = 0, pai = g, n = 28) => { const o = add(new T.CylinderGeometry(r, r, x1 - x0, n), mt, v3((x0 + x1) / 2, y, z), pai); o.rotation.z = PI / 2; return o; };
      const azul = mat(0x1D56AB, 0.3, 0.38), azulEsc = mat(0x143F85, 0.3, 0.42), aco = mat(0xCDD1D6, 0.8, 0.3), ferro = mat(0x3A3D42, 0.5, 0.42), preto = mat(0x131416, 0.1, 0.6);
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

    })(motor);
    cilZ(0.022, 0.17, 0.3, metal, MX, MY, g, 20);
    caixa(0.008, 0.005, 0.07, preto, MX, MY + 0.022, 0.235, g);
    // cabo que sai do prensa-cabo e segue para o painel
    add(new T.TubeGeometry(new T.CatmullRomCurve3([v3(MX, 1.128, 0.065), v3(MX - 0.03, 1.135, 0.125), v3(MX - 0.17, 1.14, 0.09), v3(MX - 0.22, 1.06, -0.05), v3(MX - 0.2, MY + 0.05, -0.2)]), 28, 0.009, 8), preto, v3(0, 0, 0));

    /* ---------- polia do motor, polia do triturador e correia ---------- */
    const CX = 0.5, CY = 1.0, R1 = 0.11, R2 = 0.19, ZP = 0.2, LARG = 0.09;
    function polia(x, y, R) {
      const p = new T.Group(); p.position.set(x, y, ZP); p.userData.movel = true; g.add(p);
      const ferroP = mat(0x30363D, 0.5, 0.45);
      cilZ(R, 0, LARG, ferroP, 0, 0, p, 48);
      for (const z of [0.015, 0.03, 0.045, 0.06, 0.075]) cilZ(R * 1.03, z - 0.003, z + 0.003, ferro, 0, 0, p, 48);
      cilZ(R * 0.9, LARG, LARG + 0.004, mat(0x23282D, 0.4, 0.5), 0, 0, p, 40);
      cilZ(R * 0.3, LARG, LARG + 0.016, mat(0x4A525B, 0.6, 0.4), 0, 0, p, 24);
      cilZ(R * 0.09, LARG + 0.016, LARG + 0.026, metal, 0, 0, p, 12);
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; cilZ(R * 0.13, LARG, LARG + 0.005, preto, Math.sin(a) * R * 0.6, Math.cos(a) * R * 0.6, p, 14); }
      caixa(R * 0.12, R * 0.5, 0.006, metal, 0, R * 0.52, LARG + 0.006, p);   // marca para ver o giro
      return p;
    }
    const poliaM = polia(MX, MY, R1), poliaC = polia(CX, CY, R2);
    (function correia() {
      const c1 = { x: MX, y: MY }, c2 = { x: CX, y: CY }, r1 = R1 - 0.005, r2 = R2 - 0.005, t = 0.012;
      const dx = c2.x - c1.x, dy = c2.y - c1.y, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx), a = Math.acos((r2 - r1) / d);
      const contorno = (k) => {
        const pts = [], N = 28;
        for (let i = 0; i <= N; i++) { const ang = th - a + (2 * a) * i / N; pts.push(new T.Vector2(c2.x + (r2 + k) * Math.cos(ang), c2.y + (r2 + k) * Math.sin(ang))); }
        for (let i = 0; i <= N; i++) { const ang = th + a + (2 * PI - 2 * a) * i / N; pts.push(new T.Vector2(c1.x + (r1 + k) * Math.cos(ang), c1.y + (r1 + k) * Math.sin(ang))); }
        return pts;
      };
      const forma = new T.Shape(contorno(t)); forma.holes.push(new T.Path(contorno(0)));
      add(new T.ExtrudeGeometry(forma, { depth: 0.06, bevelEnabled: false }), mat(0x1F2326, 0.1, 0.65), v3(0, 0, ZP + 0.015));
    })();

    /* ---------- triturador: carcaça fundida bipartida, flanges parafusadas, mancal, gargalo, tremonha com aro, calha de saída e pedras ---------- */
    const pedra = mat(0x9C958A, 0.02, 0.92), pedraEsc = mat(0x7F786D, 0.02, 0.95);
    const sorte = i => { const s = Math.sin(i * 91.37) * 43758.5453; return s - Math.floor(s); };   // "aleatório" que se repete igual
    const pedras = (n, x, y, z, dx, dy, dz, base) => {
      for (let i = 0; i < n; i++) {
        const k = base + i, o = add(new T.DodecahedronGeometry(0.012 + sorte(k) * 0.016, 0), i % 3 ? pedra : pedraEsc,
          v3(x + (sorte(k + 1) - 0.5) * dx, y + sorte(k + 2) * dy, z + (sorte(k + 3) - 0.5) * dz));
        o.rotation.set(sorte(k + 4) * 3, sorte(k + 5) * 3, sorte(k + 6) * 3); o.scale.y = 0.7 + sorte(k + 7) * 0.4;
      }
    };
    const sextavado = (x, y, z, r = 0.009) => cilZ(r, z, z + 0.01, metal, x, y, g, 6);                     // cabeça de parafuso voltada para a frente
    const porca = (x, y, z, r = 0.01) => add(new T.CylinderGeometry(r, r, 0.012, 6), metal, v3(x, y, z));  // porca voltada para cima
    const TCX = 0.52;
    // base chumbada
    caixa(0.62, 0.03, 0.64, ferro, TCX, 0.655, -0.12, g);
    for (const sx of [-1, 1]) for (const z of [-0.4, 0.16]) { porca(TCX + sx * 0.27, 0.678, z, 0.017); porca(TCX + sx * 0.27, 0.69, z, 0.008); }
    // carcaça com os ombros chanfrados e cantos arredondados
    const perfilCarcaca = new T.Shape([[0.30, 0.685], [0.74, 0.685], [0.765, 0.73], [0.765, 1.12], [0.685, 1.27], [0.355, 1.27], [0.275, 1.12], [0.275, 0.73]].map(p => new T.Vector2(...p)));
    add(new T.ExtrudeGeometry(perfilCarcaca, { depth: 0.44, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 2 }), cinzaTri, v3(0, 0, -0.366));
    // flange que divide a carcaça (abertura para manutenção), com parafusos na frente e na lateral
    caixa(0.525, 0.024, 0.49, ferro, TCX, 1.12, -0.146, g);
    for (let x = 0.29; x <= 0.76; x += 0.066) sextavado(x, 1.12, 0.099);
    for (let z = -0.36; z <= 0.07; z += 0.086) { const o = add(new T.CylinderGeometry(0.009, 0.009, 0.012, 6), metal, v3(0.787, 1.12, z)); o.rotation.z = PI / 2; }
    // nervuras e flanges laterais parafusadas
    for (const x of [0.292, 0.748]) { caixa(0.024, 0.37, 0.02, ferro, x, 0.912, 0.095, g); for (const y of [0.76, 0.85, 0.97, 1.07]) sextavado(x, y, 0.105, 0.007); }
    for (const z of [-0.3, -0.15, 0.0]) caixa(0.016, 0.34, 0.02, cinzaTri, 0.782, 0.9, z, g);
    // porta de inspeção na lateral direita, com dobradiças e fecho
    caixa(0.012, 0.16, 0.2, ferro, 0.78, 0.97, -0.22, g);
    for (const y of [0.92, 1.02]) add(new T.CylinderGeometry(0.009, 0.009, 0.04, 8), metal, v3(0.792, y, -0.325));
    add(new T.BoxGeometry(0.014, 0.012, 0.045), amarelo, v3(0.793, 0.97, -0.14));
    // mancal do eixo com flange redonda parafusada, e tampa de inspeção
    cilZ(0.092, 0.085, 0.108, ferro, CX, CY, g, 32);
    cilZ(0.062, 0.108, 0.17, ferro, CX, CY, g, 28);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; sextavado(CX + Math.cos(a) * 0.077, CY + Math.sin(a) * 0.077, 0.108, 0.0075); }
    cilZ(0.03, 0.17, 0.3, metal, CX, CY, g, 20);
    cilZ(0.04, 0.09, 0.108, ferro, 0.355, 0.79, g, 24); cilZ(0.018, 0.108, 0.116, metal, 0.355, 0.79, g, 12);
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; sextavado(0.355 + Math.cos(a) * 0.03, 0.79 + Math.sin(a) * 0.03, 0.108, 0.0045); }
    // mãos francesas (reforços triangulares) na base
    for (const [x, s] of [[0.285, -1], [0.755, 1]]) {
      const tri = new T.Shape([new T.Vector2(0, 0), new T.Vector2(s * 0.055, 0), new T.Vector2(0, 0.12)]);
      for (const z of [0.07, -0.37]) add(new T.ExtrudeGeometry(tri, { depth: 0.018, bevelEnabled: false }), ferro, v3(x, 0.67, z));
    }
    // olhais de içamento nos ombros
    for (const x of [0.31, 0.73]) for (const z of [0.05, -0.34]) {
      add(new T.CylinderGeometry(0.012, 0.016, 0.03, 10), ferro, v3(x, 1.215, z));
      add(new T.TorusGeometry(0.024, 0.007, 8, 18), metal, v3(x, 1.25, z));
    }
    // gargalo de alimentação entre duas flanges
    caixa(0.34, 0.026, 0.38, ferro, TCX, 1.297, -0.145, g);
    caixa(0.28, 0.085, 0.32, cinzaTri, TCX, 1.35, -0.145, g);
    caixa(0.34, 0.024, 0.38, ferro, TCX, 1.404, -0.145, g);
    for (const y of [1.317, 1.423]) for (const x of [-0.145, -0.05, 0.05, 0.145]) for (const z of [-0.315, 0.025]) porca(TCX + x, y, z, 0.008);
    // tremonha com aro, reforços nos cantos e pedras dentro
    const matTrem = mat(0x85939F, 0.15, 0.5); matTrem.side = T.DoubleSide;
    const tremonha = add(new T.CylinderGeometry(0.345, 0.185, 0.27, 4, 1, true), matTrem, v3(TCX, 1.551, -0.145)); tremonha.rotation.y = PI / 4;
    for (const s of [-1, 1]) { caixa(0.515, 0.024, 0.027, ferro, TCX, 1.692, -0.145 + s * 0.244, g); caixa(0.027, 0.024, 0.515, ferro, TCX + s * 0.244, 1.692, -0.145, g); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = v3(TCX + sx * 0.131, 1.418, -0.145 + sz * 0.131), b = v3(TCX + sx * 0.244, 1.686, -0.145 + sz * 0.244), d = b.clone().sub(a);
      const o = add(new T.CylinderGeometry(0.009, 0.009, d.length(), 8), ferro, a.clone().addScaledVector(d, 0.5)); o.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
    }
    caixa(0.26, 0.01, 0.26, pedraEsc, TCX, 1.5, -0.145, g);
    pedras(42, TCX, 1.505, -0.145, 0.27, 0.07, 0.27, 10);
    // calha de saída inclinada, com o material triturado
    const calha = new T.Group(); calha.position.set(0.88, 0.75, -0.12); calha.rotation.z = -0.28; g.add(calha);
    caixa(0.24, 0.012, 0.22, ferro, 0, 0, 0, calha);
    for (const s of [-1, 1]) caixa(0.24, 0.06, 0.012, cinzaTri, 0, 0.032, s * 0.11, calha);
    caixa(0.03, 0.15, 0.24, ferro, 0.782, 0.77, -0.12, g);
    for (let i = 0; i < 34; i++) { const o = add(new T.DodecahedronGeometry(0.008 + sorte(i + 200) * 0.01, 0), i % 3 ? pedra : pedraEsc, v3((sorte(i + 201) - 0.5) * 0.22, 0.012 + sorte(i + 202) * 0.012, (sorte(i + 203) - 0.5) * 0.19), calha); o.rotation.set(sorte(i + 204) * 3, sorte(i + 205) * 3, 0); }

    /* ---------- grade de proteção amarela ao fundo ---------- */
    const grade = new T.Group(); grade.userData.movel = true; g.add(grade); grade.position.set(-0.3, 0, -0.09);
    for (const x of [-0.62, 0.2]) caixa(0.04, 0.9, 0.04, amarelo, x, 1.09, -0.43, grade);
    for (const y of [0.66, 1.54]) caixa(0.86, 0.04, 0.04, amarelo, -0.21, y, -0.43, grade);
    for (let i = 1; i < 14; i++) caixa(0.004, 0.84, 0.004, amarelo, -0.62 + i * 0.0586, 1.1, -0.43, grade);
    for (let i = 1; i < 14; i++) caixa(0.82, 0.004, 0.004, amarelo, -0.21, 0.67 + i * 0.062, -0.43, grade);

    const maquina = new T.Group(); maquina.userData.movel = true;
    for (const o of g.children.slice(nMaquina)) maquina.add(o);
    maquina.scale.setScalar(AMP); maquina.position.y = TOPO - AMP * 0.64; g.add(maquina);

    /* CÓPIA ADAPTADA para o simulador: sem o pedestal com o inversor; polias e sinaleiro são comandados pelo simulador. */
    return {
      objeto: g,
      controles: [
        { id: "angulo", nome: "Ângulo do motor (rad)", min: -1e9, max: 1e9, passo: 0.01, valor: 0, aplicar: v => { poliaM.rotation.z = -v; poliaC.rotation.z = -v * R1 / R2; } },
        { id: "run", nome: "Sinal LIGA", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { matLiga.emissive.set(0x2BFF6A).multiplyScalar(v ? 0.8 : 0); } },
      ],
    };
  },
});
