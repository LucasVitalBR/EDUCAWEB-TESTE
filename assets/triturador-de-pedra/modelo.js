/* Cópia de "Projeto geração de imagens 3D/assets/triturados/triturador-de-pedra" (09/12/2026), com o controle "vel" para o simulador impor a rotação. */
/* Britador de mandíbulas tipo PE (triturador de pedra), modelado de 1 prancha com várias vistas (sem cotas e sem marca).
   Unidade: metro. Origem no chão, no centro da base; frente do britador (mandíbula fixa e descarga) em +X; motor em −X; Y para cima.
   Corpo amarelo com chapas laterais nervuradas e moega; eixo excêntrico em Z com dois volantes (o do lado +Z tem canais de correia);
   motor WEG (corpo copiado da peça motor-weg) ligado por 3 correias em V com protetor de tela; base azul em perfil I sobre pés altos (0,45 m). Por baixo, grade de descarga
   inclinada com bandeja e laterais leva toda a brita para a esteira da frente (+X), sem acúmulo no chão.
   Funcionamento: o excêntrico sobe e desce o topo da mandíbula móvel; a placa de articulação (toggle) apoia a parte de baixo,
   que vai e vem contra a mandíbula fixa. A abertura de saída é regulada pelo calço atrás da placa de articulação.
   Medidas estimadas (porte de um PE-400×600): base 2,1 × 0,9 m, volantes Ø 0,9 m, altura até a moega 1,34 m.
   Velocidade mostrada reduzida (1,5 golpes/s) para dar para ver; um britador real deste porte trabalha perto de 275 rpm. */
Biblioteca.registrar({
  id: "triturador-de-pedra",
  nome: "Britador de mandíbulas tipo PE · triturador de pedra",
  conexoes: [
    { nome: "Entrada de pedra (moega)", pos: [0.7, 1.79, 0] },
    { nome: "Saída de brita (esteira da direita)", pos: [3.4, 0.62, 0] },
    { nome: "Motor WEG (caixa de ligação)", pos: [-0.65, 1.22, 0.19] },
  ],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const grupo = (pai = g) => { const o = new T.Group(); o.userData.movel = true; pai.add(o); return o; };
    const caixa = (x0, x1, y0, y1, z0, z1, m, pai = g, r = 0.006) => add(new T.RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, Math.min(r, (x1 - x0) / 2.1, (y1 - y0) / 2.1, (z1 - z0) / 2.1)), m, v3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), pai);
    const torno = (pts, s = 40) => new T.LatheGeometry(pts.map(([r, h]) => new T.Vector2(r, h)), s);
    const quad = (a, b, c, d, m, pai = g) => { const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); geo.computeVertexNormals(); return add(geo, m, v3(0, 0, 0), pai); };

    /* ---------- materiais ---------- */
    const amarelo = mat(0xF2B300, 0.3, 0.48), amareloL = mat(0xF2B300, 0.3, 0.48, { side: T.DoubleSide }), azul = mat(0x1D3F7A, 0.45, 0.42),
      azulMotor = mat(0x1E4FA0, 0.4, 0.4), preto = mat(0x1A1B1C, 0.4, 0.55), borr = mat(0x111111, 0.02, 0.85), aco = mat(0xAEB3B8, 0.85, 0.3),
      manganes = mat(0x4E5257, 0.7, 0.55), zinco = mat(0xC9CDD1, 0.85, 0.28), pedra = mat(0x8A8378, 0.05, 0.95), brita = mat(0x9C968C, 0.05, 0.95);
    const telaTex = canvasTex(32, 32, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = "#F2B300"; c.fillRect(0, 0, w, 6); c.fillRect(0, 0, 6, h); }, [28, 28]);
    const tela = new T.MeshStandardMaterial({ map: telaTex, alphaTest: 0.5, side: T.DoubleSide, metalness: 0.3, roughness: 0.5 });
    const cheekMat = mat(0xF2B300, 0.3, 0.48, { transparent: true });                                      // chapa lateral do lado +Z (fica transparente no corte)

    const est = { ligado: 0, abertura: 80, corte: 0, protetor: 1, pedras: 1, th: 0, vel: 0, velExt: -1, sentido: 1 };   // sentido: 1 = horário, −1 = anti-horário (motor, polias e eixo excêntrico)   // velExt >= 0: rotação imposta pelo simulador (1 = 1,5 golpes/s)

    /* ---------- base em perfil I ---------- */
    const perfilI = (x0, x1, z, h = 0.18, b = 0.12) => { const y0 = 0.06; caixa(x0, x1, y0, y0 + 0.016, z - b / 2, z + b / 2, azul, g, 0.003); caixa(x0, x1, y0 + h - 0.016, y0 + h, z - b / 2, z + b / 2, azul, g, 0.003); caixa(x0, x1, y0, y0 + h, z - 0.008, z + 0.008, azul, g, 0.002); };
    for (const z of [-0.45, 0.45]) perfilI(-1.05, 1.05, z);
    for (const x of [-1.0, -0.38, 0.15, 0.98]) caixa(x - 0.04, x + 0.04, 0.08, 0.22, -0.39, 0.39, azul, g, 0.004);
    for (const z of [-0.45, 0.45]) for (const x of [-0.95, 0.05, 0.95]) {
      caixa(x - 0.08, x + 0.08, 0, 0.012, z - 0.09, z + 0.09, azul, g, 0.003);                              // sapata
      caixa(x - 0.05, x + 0.05, 0.012, 0.06, z - 0.06, z + 0.06, azul, g, 0.003);
      for (const dx of [-0.055, 0.055]) add(new T.CylinderGeometry(0.009, 0.009, 0.014, 6), zinco, v3(x + dx, 0.019, z + Math.sign(z) * 0.065));
    }
    for (const x of [-0.82, -0.48]) caixa(x - 0.04, x + 0.04, 0.24, 0.3, -0.08, 0.5, azul, g, 0.004);     // trilhos do motor (esticador)

    /* ---------- corpo amarelo ---------- */
    caixa(0.9, 0.96, 0.24, 1.0, -0.35, 0.35, amarelo, g, 0.008);                                            // parede da frente
    caixa(0.14, 0.2, 0.24, 0.82, -0.35, 0.35, amarelo, g, 0.008);                                           // parede de trás
    caixa(0.14, 0.3, 0.95, 1.0, -0.35, 0.35, amarelo, g, 0.006);                                            // tampa de trás
    caixa(0.12, 0.98, 0.24, 1.02, -0.35, -0.31, amarelo, g, 0.008);                                         // chapa lateral −Z
    const cheek = caixa(0.12, 0.98, 0.24, 1.02, 0.31, 0.35, cheekMat, g, 0.008); cheek.userData.movel = true;   // chapa lateral +Z
    for (const s of [-1, 1]) {
      const pai = s > 0 ? grupo() : g;
      for (const x of [0.2, 0.56, 0.9]) caixa(x - 0.02, x + 0.02, 0.24, 0.98, s * 0.35, s * 0.39, s > 0 ? cheekMat : amarelo, pai, 0.004);   // nervuras
      caixa(0.12, 0.98, 0.5, 0.53, s * 0.35, s * 0.4, s > 0 ? cheekMat : amarelo, pai, 0.004);
      caixa(0.12, 0.98, 0.24, 0.27, s * 0.35, s * 0.42, s > 0 ? cheekMat : amarelo, pai, 0.004);
      for (const [x, y] of [[0.3, 0.4], [0.45, 0.4], [0.7, 0.4], [0.3, 0.68], [0.7, 0.68], [0.75, 0.88]]) add(new T.CylinderGeometry(0.014, 0.014, 0.014, 6).rotateX(PI / 2), zinco, v3(x, y, s * 0.358), pai);
      // mancal do eixo excêntrico
      caixa(0.28, 0.52, 0.84, 1.06, s * 0.35, s * 0.46, s > 0 ? cheekMat : amarelo, pai, 0.012);
      for (const dx of [-0.09, 0.09]) for (const dy of [-0.08, 0.08]) add(new T.CylinderGeometry(0.012, 0.012, 0.02, 6).rotateX(PI / 2), zinco, v3(0.4 + dx, 0.95 + dy, s * 0.465), pai);
      if (s > 0) cheek.userData.extra = pai;
    }
    // moega (funil) com aba e nervuras
    const b = [[0.42, 1.0, -0.31], [0.92, 1.0, -0.31], [0.92, 1.0, 0.31], [0.42, 1.0, 0.31]], t = [[0.22, 1.34, -0.47], [1.2, 1.34, -0.47], [1.2, 1.34, 0.47], [0.22, 1.34, 0.47]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(b[i], b[j], t[j], t[i], amareloL); }
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, A = v3(...t[i]), B = v3(...t[j]), d = B.clone().sub(A), o = add(new T.BoxGeometry(d.length() + 0.05, 0.03, 0.05), amarelo, A.clone().add(B).multiplyScalar(0.5)); o.rotation.y = -Math.atan2(d.z, d.x); }
    for (const f of [0.3, 0.7]) for (const [i, j] of [[0, 1], [3, 2]]) { const P = (k) => v3(...b[k]).lerp(v3(...t[k]), 0), Q = (k) => v3(...t[k]);
      const A = P(i).lerp(P(j), f), B = Q(i).lerp(Q(j), f); A.z += Math.sign(A.z) * 0.005; B.z += Math.sign(B.z) * 0.005;
      const d = B.clone().sub(A), o = add(new T.BoxGeometry(0.03, d.length(), 0.03), amarelo, A.clone().add(B).multiplyScalar(0.5)); o.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize()); }

    /* ---------- mandíbulas ---------- */
    const dentes = (L, w = 0.56, n = 9, h = 0.028) => { const s = new T.Shape(); s.moveTo(-w / 2, 0); for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * w / n; s.lineTo(x0 + w / n * 0.5, h); s.lineTo(x0 + w / n, 0); } s.lineTo(w / 2, -0.02); s.lineTo(-w / 2, -0.02); return new T.ExtrudeGeometry(s, { depth: L, bevelEnabled: false }); };
    // fixa: dentes apontando para −X, de (0.83,0.97) até (0.77,0.33)
    const fixa = new T.Group(); fixa.position.set(0.86, 0.98, 0); g.add(fixa);
    fixa.rotation.z = -Math.atan2(0.06, 0.65);
    add(dentes(0.66).applyMatrix4(new T.Matrix4().makeBasis(v3(0, 0, 1), v3(-1, 0, 0), v3(0, -1, 0))), manganes, v3(-0.03, 0, 0), fixa);   // largura em Z, dentes para −X, comprimento para baixo
    // móvel (biela): topo no excêntrico, base apoiada na placa de articulação
    const S0 = [0.4, 0.95], E = 0.018, qLocal = [-0.1, -0.62];
    const movel = grupo();
    caixa(-0.14, 0.0, -0.66, 0.02, -0.28, 0.28, amarelo, movel, 0.012);
    for (const z of [-0.2, 0, 0.2]) caixa(-0.18, -0.13, -0.6, -0.05, z - 0.02, z + 0.02, amarelo, movel, 0.004);
    add(new T.CylinderGeometry(0.105, 0.105, 0.6, 28).rotateX(PI / 2), amarelo, v3(0, 0, 0), movel);           // caixa do mancal excêntrico
    add(dentes(0.64).applyMatrix4(new T.Matrix4().makeBasis(v3(0, 0, -1), v3(1, 0, 0), v3(0, -1, 0))), manganes, v3(0.02, -0.02, 0), movel);   // dentes para +X
    // excêntrico e eixo (giram)
    const eixo = grupo(); eixo.position.set(S0[0], S0[1], 0);
    add(new T.CylinderGeometry(0.05, 0.05, 1.3, 20).rotateX(PI / 2), aco, v3(0, 0, 0), eixo);
    add(new T.CylinderGeometry(0.075, 0.075, 0.58, 24).rotateX(PI / 2), aco, v3(E, 0, 0), eixo);
    // placa de articulação (toggle) e calço de regulagem
    const toggle = add(new T.BoxGeometry(1, 0.03, 0.5), manganes, v3(0, 0, 0)); toggle.userData.movel = true;
    const calco = caixa(0.2, 0.26, 0.28, 0.4, -0.26, 0.26, preto, g, 0.004); calco.userData.movel = true;
    // volantes: −Z liso, +Z com canais de correia
    const volanteGeo = (() => { const s = new T.Shape(); s.absarc(0, 0, 0.4, 0, PI * 2); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, h = new T.Path(); h.absarc(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.075, 0, PI * 2, true); s.holes.push(h); } return new T.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1, curveSegments: 16 }); })();
    const volantes = [];
    for (const s of [-1, 1]) {
      const v = grupo(eixo); v.position.set(0, 0, s * 0.56); volantes.push(v);
      add(volanteGeo, amarelo, v3(0, 0, -0.02), v);
      add(new T.CylinderGeometry(0.1, 0.1, 0.12, 24).rotateX(PI / 2), amarelo, v3(0, 0, 0), v);
      add(new T.CylinderGeometry(0.035, 0.035, 0.135, 6).rotateX(PI / 2), preto, v3(0, 0, 0), v);
      const aro = s > 0 ? torno([[0.395, -0.05], [0.45, -0.05], [0.45, -0.042], [0.43, -0.033], [0.45, -0.025], [0.45, -0.008], [0.43, 0], [0.45, 0.008], [0.45, 0.025], [0.43, 0.033], [0.45, 0.042], [0.45, 0.05], [0.395, 0.05]], 64)
        : torno([[0.395, -0.045], [0.445, -0.045], [0.45, -0.04], [0.45, 0.04], [0.445, 0.045], [0.395, 0.045]], 64);
      add(aro.rotateX(PI / 2), preto, v3(0, 0, 0), v);
    }

    /* ---------- motor, polia e correias ---------- */
    const MX = -0.65, MY = 0.47, PZ = 0.56, RP = 0.1, RV = 0.44;
    // motor: corpo copiado da peça "motor-weg" (WEG IE3 carcaça 100L: aletas, placa, tampas, caixa de ligação e olhal),
    // ampliado 1,7× e girado para o eixo apontar para +Z; os pés caem sobre os trilhos do esticador. Ajustes no motor-weg não se propagam.
    const ESC = 1.7, motor = new T.Group(); motor.position.set(MX, 0.3, 0.227); motor.rotation.y = -PI / 2; motor.scale.setScalar(ESC); g.add(motor);
    (function (g) {
      const AY = 0.1;
      const add = (geo, mt, p, pai = g) => { const o = at(mesh(geo, mt), p); pai.add(o); return o; };
      const caixa = (w, h, d, mt, x, y, z, pai = g) => add(new T.BoxGeometry(w, h, d), mt, v3(x, y, z), pai);
      const cilX = (r, x0, x1, mt, y = AY, z = 0, pai = g, n = 32) => { const o = add(new T.CylinderGeometry(r, r, x1 - x0, n), mt, v3((x0 + x1) / 2, y, z), pai); o.rotation.z = PI / 2; return o; };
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
    add(new T.CylinderGeometry(0.024, 0.024, 0.14, 16).rotateX(PI / 2), aco, v3(MX, MY, 0.53));                // ponta do eixo até a polia
    const polia = grupo(); polia.position.set(MX, MY, PZ);
    add(torno([[0.03, -0.05], [RP, -0.05], [RP, -0.042], [RP - 0.02, -0.033], [RP, -0.025], [RP, -0.008], [RP - 0.02, 0], [RP, 0.008], [RP, 0.025], [RP - 0.02, 0.033], [RP, 0.042], [RP, 0.05], [0.03, 0.05]], 32).rotateX(PI / 2), preto, v3(0, 0, 0), polia);
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; add(new T.BoxGeometry(0.012, 0.05, 0.02), aco, v3(Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0.045), polia).rotation.z = a; }
    // correias em V: envoltória das duas polias
    const envolt = (c1, r1, c2, r2, n = 48, manter = () => true) => { const p = []; for (const [k, c, r] of [[0, c1, r1], [1, c2, r2]]) for (let i = 0; i < n; i++) { const a = i / n * PI * 2, q = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; if (k === 0 || manter(q)) p.push(q); }
      p.sort((A, B) => A[0] - B[0] || A[1] - B[1]); const cr = (o, a, b2) => (a[0] - o[0]) * (b2[1] - o[1]) - (a[1] - o[1]) * (b2[0] - o[0]); const lo = [], hi = [];
      for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
      for (const q of p.slice().reverse()) { while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
      return lo.slice(0, -1).concat(hi.slice(0, -1)); };
    const correias = grupo();                                                                                  // grupo próprio: some no corte
    const cam = envolt([MX, MY], RP - 0.008, S0, RV - 0.008);
    for (const dz of [-0.033, 0, 0.033]) add(new T.TubeGeometry(new T.CatmullRomCurve3(cam.map(([x, y]) => v3(x, y, PZ + dz)), true), 200, 0.009, 6, true), borr, v3(0, 0, 0), correias);
    // a tela envolve as correias, a polia do motor e o volante inteiro
    const D = Math.hypot(S0[0] - MX, S0[1] - MY), ux = (S0[0] - MX) / D, uy = (S0[1] - MY) / D;
    const gc = envolt([MX, MY], RP + 0.07, S0, RV + 0.06, 64), forma = new T.Shape(); gc.forEach(([x, y], i) => i ? forma.lineTo(x, y) : forma.moveTo(x, y));
    const protetor = grupo();                                                                                  // grupo próprio: liga/desliga inteiro
    add(new T.ExtrudeGeometry(forma, { depth: 0.14, bevelEnabled: false }), tela, v3(0, 0, PZ - 0.07), protetor);
    for (const [x, y0] of [[MX - 0.12, 0.3], [-0.2, 0.3]]) { const yb = Math.min(...gc.filter(([px]) => Math.abs(px - x) < 0.05).map(([, py]) => py), 0.5); add(new T.BoxGeometry(0.03, Math.max(0.02, yb - y0), 0.03), amarelo, v3(x, (yb + y0) / 2, PZ - 0.06), protetor); }
    const bordaP = gc.map(([x, y]) => v3(x, y, PZ + 0.07)); add(new T.TubeGeometry(new T.CatmullRomCurve3(bordaP, true, "catmullrom", 0.02), 160, 0.008, 6, true), amarelo, v3(0, 0, 0), protetor);
    add(new T.TubeGeometry(new T.CatmullRomCurve3(bordaP.map(p => v3(p.x, p.y, PZ - 0.07)), true, "catmullrom", 0.02), 160, 0.008, 6, true), amarelo, v3(0, 0, 0), protetor);

    /* ---------- pedras: monte apoiado na moega e pilhas presas entre as mandíbulas ---------- */
    const pedras = new T.Group(); g.add(pedras);
    const sorteio = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const pedraGeo = new T.DodecahedronGeometry(1, 0);
    for (let k = 0; k < 3; k++) {                                                                          // camadas encostadas umas nas outras e nas paredes
      const y = 1.05 + k * 0.075, f = Math.max(0, (y - 0.07 - 1.0) / 0.34),   // largura da moega na base da pedra (as paredes são inclinadas)
        x0 = 0.42 - 0.2 * f, x1 = 0.92 + 0.28 * f, hz = 0.31 + 0.16 * f;
      for (let x = x0 + 0.1; x < x1 - 0.09; x += 0.112) for (let z = -hz + 0.1; z < hz - 0.09; z += 0.112) {   // folga do raio da pedra até a chapa
        if (k === 2 && sorteio() < 0.5) continue;
        const r = 0.05 + sorteio() * 0.02, o = add(pedraGeo, pedra, v3(x + (sorteio() - 0.5) * 0.03, y + (sorteio() - 0.5) * 0.02, z + (sorteio() - 0.5) * 0.03), pedras);
        o.scale.set(r * 1.1, r * 0.85, r * 1.05); o.rotation.set(sorteio() * 3, sorteio() * 3, 0);
      }
    }
    const xm = (y) => 0.47 + (0.95 - y) / 0.62 * 0.24, xf = (y) => 0.83 - (0.95 - y) / 0.62 * 0.06;
    const yCunha = (r) => 0.95 - (0.38 - 1.8 * r) / 0.484;                                                 // altura em que a pedra fica presa entre as faces
    const camara = grupo(pedras), faixas = [-0.17, 0, 0.17].map(z => ({ z, lista: [] }));
    for (const fx of faixas) for (let i = 0; i < 5; i++) { const o = add(pedraGeo, pedra, v3(0, 0, 0), camara); o.rotation.set(sorteio() * 3, sorteio() * 3, 0); o.userData = { r: 0.045 + i * 0.018 + sorteio() * 0.01, j: sorteio() * 6 }; fx.lista.push(o); }
    const arrumar = (vib) => { for (const fx of faixas) { let topo = -1; fx.lista.forEach((o, i) => { const u = o.userData; let y = yCunha(u.r); if (i > 0) y = Math.max(y, topo + u.r * 0.9);
      topo = y + u.r * 0.9; o.position.set((xm(y) + xf(y)) / 2 + (i ? 0 : vib * Math.sin(u.j + est.th)), y, fx.z + Math.sin(u.j) * 0.03); o.scale.setScalar(u.r); }); } };
    arrumar(0);

    /* ---------- máquina sobre pés altos; esteira de brita por baixo ---------- */
    const HP = 0.45, maq = new T.Group(); maq.position.y = HP; [...g.children].forEach(c => maq.add(c)); g.add(maq);
    for (const z of [-0.45, 0.45]) {
      for (const x of [-0.95, 0.05, 0.95]) { caixa(x - 0.05, x + 0.05, 0.012, HP, z - 0.05, z + 0.05, azul, g, 0.004); caixa(x - 0.1, x + 0.1, 0, 0.012, z - 0.1, z + 0.1, azul, g, 0.003);
        for (const dx of [-0.07, 0.07]) add(new T.CylinderGeometry(0.009, 0.009, 0.014, 6), zinco, v3(x + dx, 0.019, z + Math.sign(z) * 0.07)); }
      for (const [xa, xb] of [[-0.9, 0.0], [0.1, 0.9]]) { const A = v3(xa, 0.08, z), B = v3(xb, HP - 0.05, z), d = B.clone().sub(A), o = add(new T.BoxGeometry(0.04, d.length(), 0.04), azul, A.clone().add(B).multiplyScalar(0.5)); o.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize()); }
    }
    caixa(-0.99, -0.91, 0.12, 0.18, -0.45, 0.45, azul, g, 0.004);                                           // travessa de trás (a esteira passa pela frente)
    /* grade de descarga com bandeja e esteira: toda a brita (graúda e fina) vai para a esteira da frente (+X), sem cair no chão */
    const VB = 0.6, cinza = mat(0x7C8288, 0.6, 0.45), texturas = [];
    const motoredutores = [];                                                                            // motorredutores das esteiras (animados junto)
    const criarEsteira = (p0, rotY, Lh, sobe, ladoMotor = 1) => {          // p0: ponto de carga; rotY: direção (0 = +X, PI/2 = −Z); Lh: comprimento na horizontal
      const ang = Math.atan2(sobe, Lh), L = Math.hypot(Lh, sobe), ux = Math.cos(rotY), uz = -Math.sin(rotY), lx = Math.sin(rotY), lz = Math.cos(rotY);
      const fora = new T.Group(); fora.position.set(...p0); fora.rotation.y = rotY; g.add(fora);
      const e = new T.Group(); e.rotation.z = ang; fora.add(e);
      const tex = canvasTex(64, 64, (c, w, h) => { c.fillStyle = "#1B1C1D"; c.fillRect(0, 0, w, h); c.strokeStyle = "#2E3032"; c.lineWidth = 6; c.beginPath(); c.moveTo(10, 4); c.lineTo(40, 32); c.lineTo(10, 60); c.stroke(); }, [L / 0.2, 2]); texturas.push(tex);
      const lona = new T.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 });
      add(new T.BoxGeometry(L, 0.01, 0.5), lona, v3(L / 2, -0.005, 0), e).userData.movel = true;
      add(new T.BoxGeometry(L, 0.01, 0.5), lona, v3(L / 2, -0.115, 0), e).userData.movel = true;
      for (const s of [0, L]) add(new T.CylinderGeometry(0.055, 0.055, 0.54, 20).rotateX(PI / 2), cinza, v3(s, -0.06, 0), e);
      for (let s = 0.3; s < L - 0.1; s += 0.33) add(new T.CylinderGeometry(0.03, 0.03, 0.5, 12).rotateX(PI / 2), cinza, v3(s, -0.035, 0), e);
      for (const z of [-0.29, 0.29]) caixa(-0.08, L + 0.08, -0.1, -0.02, z - 0.015, z + 0.015, azul, e, 0.003);
      for (const z of [-0.23, 0.23]) caixa(0.1, 0.75, 0.0, 0.07, z - 0.008, z + 0.008, cinza, e, 0.002);        // guias de borracha no ponto de carga
      // motorredutor de coroa e sem-fim (peça "motoredutor" da biblioteca) com o eixo oco no eixo do tambor; motor voltado para trás, ao longo da esteira
      const mrP = Biblioteca.criar("motoredutor", { otimizar: false }); motoredutores.push(mrP);
      const mt = mrP.objeto; mt.name = "motoredutor"; mt.position.set(L, -0.06 - 0.07, 0.4 * ladoMotor); mt.rotation.y = ladoMotor > 0 ? PI : 0; e.add(mt);
      add(new T.CylinderGeometry(0.0125, 0.0125, 0.16, 12).rotateX(PI / 2), aco, v3(L, -0.06, 0.33 * ladoMotor), e);          // eixo do tambor entrando no redutor
      const zb = [0.3 * ladoMotor, 0.345 * ladoMotor].sort((p, q) => p - q);
      caixa(L - 0.1, L - 0.075, -0.135, -0.05, zb[0], zb[1], azul, e, 0.003);                                                  // braço de torção até a longarina
      for (const s of [0.15, L / 2, L - 0.1]) { const h = s * Math.cos(ang), xw = p0[0] + ux * h, zw = p0[2] + uz * h, yt = p0[1] + s * Math.sin(ang) - 0.1;
        for (const o of [-0.31, 0.31]) caixa(xw + lx * o - 0.025, xw + lx * o + 0.025, 0, yt, zw + lz * o - 0.025, zw + lz * o + 0.025, azul, g, 0.003);
        if (yt > 0.3) add(new T.BoxGeometry(0.04, 0.04, 0.62), azul, v3(xw, yt - 0.23, zw)).rotation.y = rotY; }
      return { e, L, p0, ux, uz, lx, lz, Lh, ang, fim: [p0[0] + ux * Lh, p0[2] + uz * Lh] };
    };
    const sNa = (b, x, z) => (x - b.p0[0]) * b.ux + (z - b.p0[2]) * b.uz;
    const yNa = (b, x, z) => b.p0[1] + sNa(b, x, z) * Math.tan(b.ang) + 0.012;
    const estDir = criarEsteira([1.15, 0.25, 0], 0, 2.25, 0.37, 1);
    /* leito de brita sobre a esteira: um monte contínuo (mais alto no meio da lona), com textura de pedrisco
       que anda junto com a lona. A altura de cada trecho vem da brita que cai da peneira e é levada pela esteira:
       com o britador parado o monte fica parado; ao voltar, ele anda e descarrega no poço. */
    const leito = (() => {
      const b = estDir, NS = 120, NW = 15, LW = 0.21, ds = b.L / (NS - 1), h = new Float32Array(NS), hn = new Float32Array(NS);
      const gx = canvasTex(512, 512, (c, w, hh) => {                  // pedrisco: pedras irregulares de vários tons e tamanhos, com luz e sombra
        let sem = 7; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
        c.fillStyle = "#5F5A52"; c.fillRect(0, 0, w, hh);
        for (let k = 0; k < 2600; k++) {
          const x = rnd() * w, y = rnd() * hh, r = 3 + rnd() * rnd() * 13, n = 5 + Math.floor(rnd() * 4), tom = 95 + rnd() * 90, a0 = rnd() * 6.3;
          for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, hh], [0, -hh]]) {
            if (x + dx < -20 || x + dx > w + 20 || y + dy < -20 || y + dy > hh + 20) continue;
            const pts = []; for (let j = 0; j < n; j++) { const a = a0 + j / n * 6.283, rr = r * (0.7 + rnd() * 0.45); pts.push([x + dx + Math.cos(a) * rr, y + dy + Math.sin(a) * rr * 0.85]); }
            const caminho = (ox, oy) => { c.beginPath(); pts.forEach(([px, py], j) => j ? c.lineTo(px + ox, py + oy) : c.moveTo(px + ox, py + oy)); c.closePath(); };
            caminho(1.6, 2.2); c.fillStyle = "rgba(20,18,16,.55)"; c.fill();                                      // sombra
            caminho(0, 0); const t = Math.round(tom); c.fillStyle = `rgb(${t},${t - 4},${t - 11})`; c.fill();          // pedra
            c.fillStyle = `rgba(255,252,240,${0.10 + rnd() * 0.12})`; c.beginPath(); c.ellipse(x + dx - r * .25, y + dy - r * .25, r * .45, r * .3, a0, 0, 6.3); c.fill();   // brilho
          }
        }
      }, [b.L / 0.3, 2 * LW / 0.3]);
      const pos = new Float32Array(NS * NW * 3), uv = new Float32Array(NS * NW * 2), idx = [];
      for (let i = 0; i < NS; i++) for (let j = 0; j < NW; j++) { const k = i * NW + j; uv[k * 2] = i / (NS - 1); uv[k * 2 + 1] = j / (NW - 1); pos[k * 3] = i * ds; pos[k * 3 + 2] = -LW + j / (NW - 1) * 2 * LW; }
      for (let i = 0; i < NS - 1; i++) for (let j = 0; j < NW - 1; j++) { const a = i * NW + j, c2 = a + NW; idx.push(a, a + 1, c2, a + 1, c2 + 1, c2); }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("uv", new T.BufferAttribute(uv, 2)); geo.setIndex(idx);
      const m = new T.MeshStandardMaterial({ map: gx, bumpMap: gx, bumpScale: 2.2, roughness: 0.95, metalness: 0.02, color: 0xC8C2B6 });
      const malha = new T.Mesh(geo, m); malha.userData.movel = true; malha.castShadow = malha.receiveShadow = true; malha.frustumCulled = false; b.e.add(malha);
      const perfil = new Float32Array(NW); for (let j = 0; j < NW; j++) { const z = -1 + j / (NW - 1) * 2; perfil[j] = Math.pow(Math.max(0, 1 - z * z), 0.75); }
      const ruido = (a, z) => Math.sin(a * 41.3 + z * 17.1) * 0.5 + Math.sin(a * 97.7 - z * 53.9) * 0.3 + Math.sin(a * 211.9 + z * 131.3) * 0.2;
      let anda = 0;
      return {
        // ds: quanto a lona andou (m); carga: 0..1 de brita caindo no ponto de carga
        atualiza(dt, dsLona, carga) {
          anda += dsLona;
          if (dsLona > 0) { const d = dsLona / ds; for (let i = 0; i < NS; i++) { const x = i - d, i0 = Math.floor(x), f = x - i0; hn[i] = i0 < 0 ? 0 : i0 >= NS - 1 ? 0 : h[i0] * (1 - f) + h[i0 + 1] * f; } h.set(hn); }
          const H = 0.07 * carga;                                         // altura do monte no regime (7 cm no meio da lona)
          for (let i = 0; i < NS; i++) { const s = i * ds; if (s > 0.04 && s < 0.42) { const w = Math.min(1, (s - 0.04) / 0.25); h[i] += (H * w - h[i]) * Math.min(1, dt * 5); } }
          for (let i = 0; i < NS; i++) { const hi = Math.max(h[i - 1] || 0, h[i], h[i + 1] || 0) * 0.5 + h[i] * 0.5, s = i * ds;
            for (let j = 0; j < NW; j++) { const k = i * NW + j, z = -1 + j / (NW - 1) * 2, r = ruido(s - anda, z);
              pos[k * 3 + 1] = hi > 0.002 ? hi * perfil[j] * (0.86 + 0.14 * r) + 0.002 : -0.004; } }
          geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
          gx.offset.x = -anda / 0.3;
          malha.visible = est.pedras > 0;
        },
        alturaFim: () => h[NS - 4],
      };
    })();
    // peneira inclinada sob a saída: os grãos graúdos escorregam para a esteira da direita, os finos caem pela tela
    const PN = [0.45, 0.47, 1.2, 0.38], yPen = (x) => PN[1] + (x - PN[0]) / (PN[2] - PN[0]) * (PN[3] - PN[1]);
    const peneira = new T.Group(); peneira.position.set((PN[0] + PN[2]) / 2, (PN[1] + PN[3]) / 2, 0); peneira.rotation.z = Math.atan2(PN[3] - PN[1], PN[2] - PN[0]); peneira.userData.movel = true; g.add(peneira);
    const LP = Math.hypot(PN[2] - PN[0], PN[3] - PN[1]), grade = canvasTex(32, 32, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = "#9AA0A6"; c.fillRect(0, 0, w, 7); c.fillRect(0, 0, 7, h); }, [LP / 0.03, 0.56 / 0.03]);
    add(new T.PlaneGeometry(LP, 0.56).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: grade, alphaTest: 0.5, side: T.DoubleSide, metalness: 0.6, roughness: 0.4 }), v3(0, 0, 0), peneira);
    add(new T.BoxGeometry(LP, 0.006, 0.58), amarelo, v3(0, -0.035, 0), peneira);                                 // bandeja fechada: os finos que passam pela grade também descem para a esteira
    for (const z of [-0.29, 0.29]) caixa(-LP / 2, LP / 2, -0.04, 0.16, z - 0.01, z + 0.01, amarelo, peneira, 0.003);
    caixa(-LP / 2 - 0.02, -LP / 2, -0.04, 0.16, -0.29, 0.29, amarelo, peneira, 0.003);
    for (const [x, z] of [[PN[0] + 0.05, 0.31], [PN[0] + 0.05, -0.31], [PN[2] - 0.05, 0.31], [PN[2] - 0.05, -0.31]]) caixa(x - 0.015, x + 0.015, yPen(x) - 0.03, 0.5, z - 0.015, z + 0.015, cinza, g, 0.003);   // tirantes até a base
    const britaG = new T.Group(); g.add(britaG); britaG.userData.movel = true;
    // grade de piso: a brita cai num poço coberto por grade, sem acumular no chão
    const GX = 3.75, GW = 0.8, GD = 0.9;
    caixa(GX - GW / 2, GX + GW / 2, 0, 0.003, -GD / 2, GD / 2, mat(0x0B0C0D, 0, 1), g, 0.001);                                    // fundo escuro do poço
    const gradePiso = canvasTex(32, 32, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = "#5E646A"; c.fillRect(0, 0, w, 9); c.fillRect(0, 0, 4, h); }, [GW / 0.04, GD / 0.04]);
    add(new T.PlaneGeometry(GW, GD).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: gradePiso, alphaTest: 0.5, side: T.DoubleSide, metalness: 0.6, roughness: 0.45 }), v3(GX, 0.008, 0));
    for (const s of [-1, 1]) { caixa(GX - GW / 2 - 0.04, GX + GW / 2 + 0.04, 0, 0.012, s * GD / 2, s * (GD / 2 + 0.04), amarelo, g, 0.002);   // cantoneira com faixa amarela
      caixa(s * GW / 2 + GX, s * (GW / 2 + 0.04) + GX, 0, 0.012, -GD / 2, GD / 2, amarelo, g, 0.002); }
    const fino = mat(0x6E6860, 0.05, 0.95);
    // brita em InstancedMesh: pedriscos pequenos e arredondados (icosaedro achatado, cada um com proporção própria),
    // muitos grãos com poucas chamadas de desenho para a esteira sair cheia
    const britaGeo = new T.IcosahedronGeometry(0.0068, 1), graos = [], ySaida = 0.33 + HP, NG = 5200;
    const VAZAO = 900;                                         // grãos por segundo na rotação nominal (enche a esteira toda)
    let emitir = 0, prox = 0, cargaLeito = 0;
    const nFino = Math.round(NG / 3), imG = new T.InstancedMesh(britaGeo, brita, NG - nFino), imF = new T.InstancedMesh(britaGeo, fino, nFino);
    for (const im of [imG, imF]) { im.frustumCulled = false; im.castShadow = true; im.userData.movel = true; im.instanceMatrix.setUsage(T.DynamicDrawUsage); britaG.add(im); }
    const mG = new T.Matrix4(), qG = new T.Quaternion(), eG = new T.Euler(), sG = new T.Vector3(), pG = new T.Vector3(), zero = new T.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < NG; i++) { const f = i < nFino, k = 0.8 + sorteio() * 0.45;
      graos.push({ im: f ? imF : imG, i: f ? i : i - nFino, k, sx: 0.85 + sorteio() * 0.4, sy: 0.6 + sorteio() * 0.25, sz: 0.85 + sorteio() * 0.35, rx: sorteio() * 3, ry: sorteio() * 3, f: "espera", visible: false });
      (f ? imF : imG).setMatrixAt(f ? i : i - nFino, zero); }

    /* ---------- cinemática do britador ---------- */
    const Bnom = [0.243, 0.3185], LT = 0.3007, LJ = Math.hypot(...qLocal), angQ = Math.atan2(qLocal[1], qLocal[0]);
    let Qprev = [0.543, 0.3385];
    const posicionar = () => {
      const th = est.th, Pt = [S0[0] + E * Math.cos(th), S0[1] + E * Math.sin(th)];
      const B = [Bnom[0] + (0.08 - est.abertura / 1000), Bnom[1]];
      const dx = B[0] - Pt[0], dy = B[1] - Pt[1], d = Math.hypot(dx, dy), a = (LJ * LJ - LT * LT + d * d) / (2 * d), h = Math.sqrt(Math.max(0, LJ * LJ - a * a));
      const mx = Pt[0] + a * dx / d, my = Pt[1] + a * dy / d, sols = [[mx + h * dy / d, my - h * dx / d], [mx - h * dy / d, my + h * dx / d]];
      const Q = sols.sort((A, Bq) => Math.hypot(A[0] - Qprev[0], A[1] - Qprev[1]) - Math.hypot(Bq[0] - Qprev[0], Bq[1] - Qprev[1]))[0]; Qprev = Q;
      movel.position.set(Pt[0], Pt[1], 0); movel.rotation.z = Math.atan2(Q[1] - Pt[1], Q[0] - Pt[0]) - angQ;
      toggle.position.set((Q[0] + B[0]) / 2, (Q[1] + B[1]) / 2, 0); toggle.scale.x = Math.hypot(Q[0] - B[0], Q[1] - B[1]); toggle.rotation.z = Math.atan2(Q[1] - B[1], Q[0] - B[0]);
      calco.scale.x = Math.max(0.2, (B[0] - 0.2) / 0.06);
      calco.position.x = (0.2 + B[0]) / 2;
      eixo.rotation.z = th;
      g.userData.aberturaSaida_mm = est.abertura;
    };
    const atualizar = () => {
      const c = !!est.corte;
      cheekMat.opacity = c ? 0.12 : 1; cheekMat.depthWrite = !c;
      volantes[1].visible = !c; protetor.visible = !!est.protetor && !c; correias.visible = !c;
      pedras.visible = britaG.visible = !!est.pedras;
      posicionar();
    };
    atualizar();
    const ctl = (id, nome, chave, min, max, passo, valor) => ({ id, nome, min, max, passo, valor, aplicar: v => { est[chave] = +v; atualizar(); } });
    return {
      objeto: g,
      controles: [
        ctl("ligado", "Ligado", "ligado", 0, 1, 1, 0),
        ctl("abertura", "Abertura de saída (mm)", "abertura", 40, 120, 5, 80),
        ctl("corte", "Corte lateral (ver as mandíbulas)", "corte", 0, 1, 1, 0),
        ctl("protetor", "Protetor das correias", "protetor", 0, 1, 1, 1),
        ctl("pedras", "Pedras e brita", "pedras", 0, 1, 1, 1),
        ctl("vel", "Rotação imposta (−1 = livre)", "velExt", -1, 2, 0.01, -1),
        ctl("sentido", "Sentido de giro (1 horário, −1 anti-horário)", "sentido", -1, 1, 2, 1),
      ],
      animar(dt) {
        dt = Math.min(dt, 0.1);
        if (est.velExt >= 0) est.vel = est.velExt; else est.vel += ((est.ligado ? 1 : 0) - est.vel) * Math.min(1, dt * 1.2);
        const w = est.vel * 2 * PI * 1.5;
        const ws = w * (est.sentido < 0 ? -1 : 1); est.th -= ws * dt; polia.rotation.z -= ws * dt * RV / RP;   // as esteiras têm motores próprios: não invertem
        posicionar();
        motoredutores.forEach(m => { m.controle("vel", est.vel); m.animar(dt); });
        texturas.forEach(t => t.offset.x -= est.vel * VB * dt / 0.2); peneira.position.y = (PN[1] + PN[3]) / 2 + Math.sin(est.th * 4) * 0.004 * est.vel;
        cargaLeito += ((est.pedras && est.vel > 0.05 ? 1 : 0) - cargaLeito) * Math.min(1, dt * 0.8);
        leito.atualiza(dt, est.vel * VB * dt, cargaLeito);
        if (!est.pedras) return;
        const ab = est.abertura / 1000;
        if (est.vel > 0.05) for (const fx of faixas) { const u = fx.lista[0].userData; u.r -= dt * 0.025 * est.vel;   // a pedra de baixo vai sendo esmagada
          if (1.8 * u.r < ab || u.r < 0.02) { const o = fx.lista.shift(); o.userData = { r: 0.1 + sorteio() * 0.025, j: sorteio() * 6 }; fx.lista.push(o); } }
        arrumar(0.004 * est.vel);
        // vazão contínua: solta grãos num ritmo constante (proporcional à rotação), sem ondas e sem esteira vazia
        // passo 7 (primo com 5200) ao escolher o próximo grão: mistura finos e graúdos
        if (est.vel > 0.05) { emitir += VAZAO * est.vel * dt;
          for (let n = 0; emitir >= 1 && n < NG; n++) { const u = graos[prox]; prox = (prox + 7) % NG; if (u.f !== "espera") continue; emitir -= 1;
            Object.assign(u, { f: "cai", x: 0.73 + (sorteio() - 0.5) * ab, y: ySaida, z: (sorteio() - 0.5) * 0.44, vy: 0, alvo: "peneira" }); }
          emitir = Math.min(emitir, 2); }
        for (const u of graos) {
          if (u.f === "espera") { if (u.visible) { u.visible = false; u.im.setMatrixAt(u.i, zero); } continue; }
          u.visible = true;
          if (u.f === "cai") { u.vy -= 9.8 * dt; u.y += u.vy * dt;
            const yA = u.alvo === "peneira" ? yPen(u.x) + 0.01 : yNa(u.alvo, u.x, u.z);
            if (u.y <= yA) { if (u.alvo === "peneira") { u.y = yA; u.f = "escorrega"; } else { u.y = yA; u.f = "esteira"; } } }
          else if (u.f === "escorrega") { u.x += 0.5 * dt; u.y = yPen(u.x) + 0.01; if (u.x > PN[2]) { u.f = "cai"; u.alvo = estDir; u.vy = 0; } }
          else if (u.f === "esteira") { const b = u.alvo, c = Math.cos(b.ang); u.x += est.vel * VB * c * b.ux * dt; u.z += est.vel * VB * c * b.uz * dt; u.y = yNa(b, u.x, u.z); if (sNa(b, u.x, u.z) > b.Lh) { u.f = "voa"; u.y += 0.025 + sorteio() * 0.04; u.vx = VB * c * b.ux; u.vz = VB * c * b.uz; u.vy = VB * Math.sin(b.ang); } }
          else if (u.f === "voa") { u.x += u.vx * dt; u.z += u.vz * dt; u.vy -= 9.8 * dt; u.y += u.vy * dt; if (u.y < 0.012) u.f = "espera"; }
          if (u.f === "espera") continue;
          if (u.f === "esteira") { if (u.visible) { u.visible = false; u.im.setMatrixAt(u.i, zero); } continue; }   // no leito: o monte de brita representa o material
          u.visible = true; u.rx += dt * 6;
          u.im.setMatrixAt(u.i, mG.compose(pG.set(u.x, u.y - 0.006 + 0.0068 * u.k * u.sy, u.z), qG.setFromEuler(eG.set(u.f === "esteira" ? 0 : u.rx, u.ry, 0)), sG.set(u.k * u.sx, u.k * u.sy, u.k * u.sz))); }
        imG.instanceMatrix.needsUpdate = imF.instanceMatrix.needsUpdate = true;
      },
    };
  },
});
