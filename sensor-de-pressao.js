/* Transmissor de pressão industrial com carcaça verde-azulada (tipo 2088), modelado de 1 prancha com várias vistas (sem marca visível, sem manual).
   Unidade: metro; origem: face de baixo da rosca de processo; eixo vertical em Y; prensa-cabo em +X, tampão lateral em -X.
   Medidas estimadas pelas proporções da prancha, considerando a carcaça com 76 mm de diâmetro. */
window.LT3D = ({
  id: "sensor-de-pressao",
  nome: "Transmissor de pressão industrial · carcaça tipo 2088",
  conexoes: [
    { nome: "Conexão ao processo (rosca)", pos: [0, 0, 0] },
    { nome: "Cabo de sinal (prensa-cabo)", pos: [0.083, 0.151, 0] },
  ],
  criar(kit) {
    const { T, v3, at, mat, mesh, cylX } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, m, p, pai = g) => { const o = at(mesh(geo, m), p); pai.add(o); return o; };
    const torno = (pontos, m, n = 40) => add(new T.LatheGeometry(pontos.map(p => new T.Vector2(...p)), n), m, v3(0, 0, 0));
    const verde = mat(0x175D66, 0.22, 0.55), verdeEsc = mat(0x10434B, 0.22, 0.6), inox = mat(0xC4C1B9, 0.9, 0.34), inoxEsc = mat(0x9A968D, 0.9, 0.42);
    const preto = mat(0x18191B, 0.1, 0.55), furo = mat(0x050506, 0, 0.9);

    /* ---------- rosca de processo, com chanfro e furo da tomada de pressão ---------- */
    const passo = 0.0026, rosca = [[0.006, 0], [0.0158, 0], [0.0175, 0.0025]];
    for (let y = 0.0035; y < 0.033; y += passo) rosca.push([0.0172, y], [0.019, y + passo * 0.45], [0.019, y + passo * 0.6], [0.0172, y + passo]);
    rosca.push([0.0172, 0.0375], [0.0195, 0.0385], [0.0195, 0.0405]);
    add(new T.LatheGeometry(rosca.map(p => new T.Vector2(...p)), 32).toNonIndexed(), inox, v3(0, 0, 0)).geometry.computeVertexNormals();
    add(new T.CylinderGeometry(0.006, 0.006, 0.012, 20, 1, true), furo, v3(0, 0.006, 0)).material.side = T.DoubleSide;
    add(new T.CircleGeometry(0.006, 20), furo, v3(0, 0.011, 0)).rotation.x = PI / 2;

    /* ---------- sextavado e haste de inox ---------- */
    const hex = new T.Shape([0, 1, 2, 3, 4, 5].map(i => new T.Vector2(Math.cos(i * PI / 3) * 0.0305, Math.sin(i * PI / 3) * 0.0305)));
    add(new T.ExtrudeGeometry(hex, { depth: 0.0195, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 }).rotateX(-PI / 2), inox, v3(0, 0.042, 0));
    torno([[0.0215, 0.063], [0.0222, 0.0645], [0.021, 0.066], [0.021, 0.0955]], inox);

    /* ---------- carcaça: colo, corpo arredondado e tampa roscada com oito ressaltos ---------- */
    torno([[0.0001, 0.0945], [0.0255, 0.0945], [0.027, 0.096], [0.027, 0.105], [0.0255, 0.1065], [0.027, 0.108], [0.0315, 0.113], [0.0352, 0.121], [0.0362, 0.13], [0.0372, 0.172], [0.0385, 0.1735], [0.0385, 0.1765], [0.036, 0.177]], verde, 48);
    add(new T.CylinderGeometry(0.0366, 0.0366, 0.0014, 48), furo, v3(0, 0.1773, 0));
    torno([[0.036, 0.1778], [0.0388, 0.179], [0.0388, 0.194], [0.0372, 0.196], [0.033, 0.1962], [0.0315, 0.1952], [0.0001, 0.1952]], verde, 48);
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * PI * 2, grupo = new T.Group(); grupo.rotation.y = a; g.add(grupo);
      add(new T.RoundedBoxGeometry(0.0125, 0.0145, 0.0045, 2, 0.0014), verde, v3(0, 0.1872, 0.0388), grupo);
      add(new T.RoundedBoxGeometry(0.0115, 0.003, 0.0095, 2, 0.0012), verde, v3(0, 0.1958, 0.034), grupo);
    }

    /* ---------- boca lateral com tampão redondo (-X) ---------- */
    const Y = 0.151;
    add(cylX(0.0168, 0.018, 32), verde, v3(-0.041, Y, 0));
    add(cylX(0.018, 0.005, 32), verde, v3(-0.0485, Y, 0));
    add(new T.TorusGeometry(0.0122, 0.0009, 8, 32).rotateY(PI / 2), verdeEsc, v3(-0.0511, Y, 0));
    add(cylX(0.0115, 0.0014, 32), verde, v3(-0.0512, Y, 0));
    for (const [y, z] of [[-0.0082, 0.0068], [-0.0082, -0.0068]]) { add(cylX(0.0019, 0.0012, 10), inoxEsc, v3(-0.0521, Y + y, z)); add(new T.BoxGeometry(0.0005, 0.0006, 0.0026), furo, v3(-0.0528, Y + y, z)); }
    for (const y of [-0.0105, 0.0105]) add(new T.BoxGeometry(0.0012, 0.0022, 0.006), verdeEsc, v3(-0.0514, Y + y, 0));

    /* ---------- boca do cabo e prensa-cabo preto (+X) ---------- */
    add(cylX(0.0178, 0.02, 32), verde, v3(0.042, Y, 0));
    add(cylX(0.019, 0.0035, 32), verde, v3(0.0515, Y, 0));
    add(cylX(0.0148, 0.0045, 28), preto, v3(0.055, Y, 0));
    add(cylX(0.0182, 0.01, 6), preto, v3(0.062, Y, 0));
    add(cylX(0.0165, 0.013, 24), preto, v3(0.0735, Y, 0));
    for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; add(new T.BoxGeometry(0.012, 0.0022, 0.0022), preto, v3(0.0735, Y + Math.cos(a) * 0.0166, Math.sin(a) * 0.0166)).rotation.x = a; }
    add(cylX(0.0135, 0.004, 28), preto, v3(0.0815, Y, 0));
    add(new T.TorusGeometry(0.0095, 0.0025, 8, 28).rotateY(PI / 2), preto, v3(0.0832, Y, 0));
    add(cylX(0.0062, 0.001, 20), furo, v3(0.0838, Y, 0));

    return { objeto: g, controles: [] };
  },
});
