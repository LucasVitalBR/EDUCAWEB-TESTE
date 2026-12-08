/* Inversor de frequência WEG CFW500 (imagem de catálogo em estúdio, sem manual): corpo azul-acinzentado, IHM com display amarelo-esverdeado,
   aba de fixação com dois furos de chave no topo, ventilação nas laterais e no topo, tampa inferior com a marca e parafuso de aterramento.
   Unidade: metro; origem: centro, na ponta do parafuso de aterramento; frente em +Z. Dimensões do tamanho A (IP20) pelo guia da WEG: 75 × 189 × 150 mm (L × A × P), furos de fixação a 50 mm (horizontal) e 175 mm (vertical). */
window.INV3D = ({
  id: "inversor-de-frequencia-weg",
  nome: "Inversor de frequência WEG CFW500 · modelo de catálogo",
  conexoes: [{ nome: "Aterramento (parafuso)", pos: [-0.026, 0.0, 0.045] }, { nome: "Aba de fixação", pos: [0.0, 0.182, -0.065] }, { nome: "Bornes de controle (DI1)", pos: [-0.029, 0.041, 0.08] }],
  criar(kit) {
    const { T, v3, at, canvasTex, mat, mesh } = kit;
    const g = new T.Group(), PI = Math.PI;
    const add = (geo, mt, p, pai = g) => { const o = at(mesh(geo, mt), p); pai.add(o); return o; };
    const caixa = (w, h, d, mt, x, y, z) => add(new T.BoxGeometry(w, h, d), mt, v3(x, y, z));
    const texto = (c, s, x, y, px, cor = "#222", alinha = "center", peso = "bold") => { c.fillStyle = cor; c.font = peso + " " + px + "px Arial"; c.textAlign = alinha; c.textBaseline = "middle"; c.fillText(s, x, y); };
    const placa = (w, h, x, y, z, desenhar, k = 7000, transp = true) => {
      const W = Math.min(512, Math.round(w * k)), H = Math.min(512, Math.round(h * k));
      return add(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(W, H, c => desenhar(c, W, H)), roughness: 0.5, transparent: transp }), v3(x, y, z));
    };
    const azul = mat(0xAEB9D2, 0.03, 0.55), azulEsc = mat(0x97A3C0, 0.03, 0.6), fenda = mat(0x2E3446, 0.03, 0.8), marinho = mat(0x142A5E, 0.1, 0.45), metal = mat(0xB9BDC4, 0.85, 0.28);
    const W = 0.075, D = 0.15, YB = 0.013, YT = 0.163, FZ = D / 2, DY = YT - 0.152, YM = YT - 0.0806 / 2;   // 75 x 189 x 150 mm no total, com a aba e o parafuso

    /* corpo, tampa inferior e aba de fixação */
    add(new T.RoundedBoxGeometry(W, YT - YB, D, 3, 0.004), azul, v3(0, (YT + YB) / 2, 0));
    const tampa = new T.Group(); tampa.userData.movel = true; g.add(tampa);
    add(new T.RoundedBoxGeometry(W - 0.001, 0.0694, 0.005, 2, 0.002), azul, v3(0, 0.0477, FZ + 0.0015), tampa);       // tampa dos bornes, um pouco à frente (retirável)
    add(new T.BoxGeometry(0.016, 0.0012, 0.001), azulEsc, v3(0, 0.079, FZ + 0.0042), tampa);                           // rebaixo para puxar a tampa
    add(new T.BoxGeometry(0.012, 0.0012, 0.001), azulEsc, v3(0, 0.0766, FZ + 0.0042), tampa);
    // aba de fixação: chapa traseira com os dois furos de chave vazados e uma parede curva de cada lado
    const aba = new T.Shape(); aba.moveTo(-W / 2, YT - 0.003); aba.lineTo(W / 2, YT - 0.003); aba.lineTo(W / 2, 0.186); aba.quadraticCurveTo(W / 2, 0.189, W / 2 - 0.003, 0.189);
    aba.lineTo(-W / 2 + 0.003, 0.189); aba.quadraticCurveTo(-W / 2, 0.189, -W / 2, 0.186); aba.closePath();
    for (const x of [-0.025, 0.025]) {      // furos a 50 mm um do outro, como no manual
      const f = new T.Path(); f.moveTo(x - 0.0026, 0.1778); f.lineTo(x - 0.0026, 0.1832); f.absarc(x, 0.1832, 0.0026, PI, 0, true); f.lineTo(x + 0.0026, 0.1778); f.absarc(x, 0.173, 0.0055, 1.078, PI - 1.078, true); aba.holes.push(f);
    }
    add(new T.ExtrudeGeometry(aba, { depth: 0.006, bevelEnabled: false, curveSegments: 14 }), azul, v3(0, 0, -FZ));
    const parede = new T.Shape(); parede.moveTo(-FZ + 0.005, YT - 0.002); parede.lineTo(-FZ + 0.005, 0.1885); parede.lineTo(-FZ + 0.011, 0.1885);
    parede.quadraticCurveTo(-FZ + 0.016, YT + 0.002, -0.022, YT + 0.0003); parede.lineTo(-0.022, YT - 0.002); parede.closePath();
    for (const x0 of [-W / 2 + 0.0035, W / 2]) { const geo = new T.ExtrudeGeometry(parede, { depth: 0.0035, bevelEnabled: false }); geo.rotateY(-PI / 2); geo.translate(x0, 0, 0); add(geo, azul, v3(0, 0, 0)); }
    caixa(0.019, 0.016, 0.0016, azulEsc, 0, 0.1785, -FZ + 0.0066); caixa(0.011, 0.0028, 0.001, fenda, 0, 0.1825, -FZ + 0.0076);   // trava central
    add(new T.RoundedBoxGeometry(W - 0.001, 0.0806, 0.003, 2, 0.0035), azul, v3(0, YM, FZ + 0.0006));   // módulo da IHM, um pouco à frente do corpo

    /* ventilação do topo: fileira de fendas atrás e três frisos na frente */
    for (let i = 0; i < 12; i++) { const o = caixa(0.0026, 0.0012, 0.04, fenda, -0.0297 + i * 0.0054, YT + 0.0003, -0.037); o.rotation.y = 0.04; }
    for (let i = 0; i < 12; i++) caixa(0.0024, 0.0012, 0.012, fenda, -0.0297 + i * 0.0054, YT + 0.0003, -0.002);
    for (let i = 0; i < 3; i++) { caixa(0.06 - i * 0.004, 0.0012, 0.0024, azulEsc, -0.002, YT + 0.0005, 0.033 + i * 0.009); caixa(0.058 - i * 0.004, 0.0006, 0.0008, fenda, -0.002, YT + 0.0013, 0.0347 + i * 0.009); }
    /* laterais: dois grupos de fendas verticais interrompidas por travessas, vinco da tampa e encaixe */
    for (const sd of [-1, 1]) {
      const x = sd * (W / 2 + 0.0001);
      for (const [z0, n] of [[-0.05, 6], [0.012, 7]]) for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) caixa(0.0008, 0.0128, 0.0027, fenda, x, 0.0855 + j * 0.0151 - Math.max(0, i - n + 3) * 0.0008, z0 + i * 0.0061);
      caixa(0.0006, 0.0007, 0.062, azulEsc, x, 0.0828, 0.044); caixa(0.0006, 0.07, 0.0007, azulEsc, x, 0.048, 0.0125);   // vinco da tampa dos bornes
      caixa(0.0008, 0.011, 0.007, fenda, x, 0.043, -0.05); caixa(0.001, 0.009, 0.0035, azulEsc, x, 0.043, -0.0485);       // encaixe lateral
      caixa(0.0006, 0.15, 0.0008, azulEsc, x, 0.088, -0.064);
    }
    /* traseira: nervuras e trava metálica do trilho DIN */
    for (const x of [-0.0355, -0.012, 0.012, 0.0355]) caixa(0.002, 0.148, 0.0016, azulEsc, x, 0.088, -FZ - 0.0007);
    for (let i = 0; i < 7; i++) caixa(0.073, 0.0018, 0.0014, azulEsc, 0, 0.022 + i * 0.023, -FZ - 0.0006);
    caixa(0.015, 0.052, 0.0016, metal, 0, 0.035, -FZ - 0.0016); caixa(0.011, 0.009, 0.0018, metal, 0, 0.007, -FZ - 0.0017); caixa(0.004, 0.011, 0.0006, fenda, 0, 0.043, -FZ - 0.0026);
    /* embaixo: bornes de força, grade do ventilador e parafuso de aterramento */
    for (let i = 0; i < 4; i++) { caixa(0.0125, 0.003, 0.017, fenda, -0.0215 + i * 0.0143, YB - 0.0008, 0.046); add(new T.CylinderGeometry(0.003, 0.003, 0.0008, 10), metal, v3(-0.0215 + i * 0.0143, YB - 0.0025, 0.046)); }
    add(new T.CylinderGeometry(0.027, 0.027, 0.0008, 32), fenda, v3(0, YB - 0.0001, -0.028));
    for (const raio of [0.027, 0.019, 0.011]) add(new T.TorusGeometry(raio, 0.0011, 6, 32), azul, v3(0, YB - 0.0009, -0.028)).rotation.x = PI / 2;
    for (let i = 0; i < 4; i++) add(new T.BoxGeometry(0.054, 0.0012, 0.0017), azul, v3(0, YB - 0.001, -0.028)).rotation.y = i * PI / 4;
    add(new T.CylinderGeometry(0.0034, 0.0034, 0.014, 14), metal, v3(-0.029, 0.006, 0.02));
    add(new T.CylinderGeometry(0.0055, 0.0055, 0.0025, 6), metal, v3(-0.029, 0.0112, 0.02));

    /* IHM: moldura azul-marinho, teclas e display, desenhados com as formas e posições da imagem real (coordenadas em pixels do recorte da IHM, 850 x 1100) */
    const ES = 0.0000698, HWm = 850 * ES, HHm = 1100 * ES;      // metros por pixel do recorte; tamanho da moldura
    add(new T.RoundedBoxGeometry(0.067, 0.0788, 0.004, 3, 0.0045), marinho, v3(0, YM, FZ + 0.0008));
    const ZT = FZ + 0.0031;
    // letras dos displays de sete segmentos (inclinadas, como no LCD)
    const SEG = { "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg", "P": "abefg", "F": "aefg", " ": "" };
    function seg7(c, ch, x, y, w, h, t) {
      const L = (cx, cy, hor, len) => { // um segmento em forma de hexágono alongado
        c.beginPath();
        if (hor) { c.moveTo(cx - len / 2, cy); c.lineTo(cx - len / 2 + t / 2, cy - t / 2); c.lineTo(cx + len / 2 - t / 2, cy - t / 2); c.lineTo(cx + len / 2, cy); c.lineTo(cx + len / 2 - t / 2, cy + t / 2); c.lineTo(cx - len / 2 + t / 2, cy + t / 2); }
        else { c.moveTo(cx, cy - len / 2); c.lineTo(cx + t / 2, cy - len / 2 + t / 2); c.lineTo(cx + t / 2, cy + len / 2 - t / 2); c.lineTo(cx, cy + len / 2); c.lineTo(cx - t / 2, cy + len / 2 - t / 2); c.lineTo(cx - t / 2, cy - len / 2 + t / 2); }
        c.closePath(); c.fill();
      };
      const on = SEG[ch] || "", hL = w - t * 0.3, vL = h / 2 - t * 0.3, x0 = x + w / 2, ym = y + h / 2;
      c.save(); c.transform(1, 0, -0.14, 1, 0.14 * ym, 0);
      if (on.includes("a")) L(x0, y + t / 2, true, hL); if (on.includes("g")) L(x0, ym, true, hL); if (on.includes("d")) L(x0, y + h - t / 2, true, hL);
      if (on.includes("f")) L(x + t / 2, y + h / 4 + t * 0.1, false, vL); if (on.includes("b")) L(x + w - t / 2, y + h / 4 + t * 0.1, false, vL);
      if (on.includes("e")) L(x + t / 2, y + h * 3 / 4 - t * 0.1, false, vL); if (on.includes("c")) L(x + w - t / 2, y + h * 3 / 4 - t * 0.1, false, vL);
      c.restore();
    }
    const pastilha = (c, x, y, ra, rb, cor) => { // botão redondo: aro claro e miolo colorido
      const gr = c.createRadialGradient(x - ra * 0.3, y - ra * 0.3, ra * 0.2, x, y, ra); gr.addColorStop(0, "#FFFFFF"); gr.addColorStop(1, "#DADDE3");
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, ra, 0, 7); c.fill(); c.fillStyle = cor; c.beginPath(); c.arc(x, y, rb, 0, 7); c.fill();
    };
    placa(HWm, HHm, 0, YM, ZT + 0.0008, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.save(); c.scale(w / 850, h / 1100); c.translate(-10, -10);
      c.fillStyle = "#12295F"; c.beginPath(); c.roundRect(10, 10, 850, 1100, [60, 60, 150, 150]); c.fill();                       // moldura azul-marinho
      c.fillStyle = "#8F949C"; c.beginPath(); c.roundRect(46, 86, 758, 520, 16); c.fill();                                        // aro cinza do display
      c.fillStyle = "#BDC1C9"; c.beginPath(); c.roundRect(22, 598, 826, 512, [10, 10, 160, 160]); c.fill();                        // fundo cinza das teclas
      const tecla = (x, y, wd, ht, raios, l1, l2, y1, y2) => {
        const gr = c.createLinearGradient(0, y, 0, y + ht); gr.addColorStop(0, "#D6D8DD"); gr.addColorStop(1, "#B8BBC2");
        c.fillStyle = gr; c.strokeStyle = "#E9EBEF"; c.lineWidth = 4; c.beginPath(); c.roundRect(x, y, wd, ht, raios); c.fill(); c.stroke();
        c.fillStyle = "#55595F"; c.font = "bold 46px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(l1, x + wd / 2, y1); c.fillText(l2, x + wd / 2, y2);
      };
      tecla(70, 640, 200, 160, [16, 16, 64, 16], "BACK", "ESC", 690, 740);
      tecla(607, 598, 196, 154, [16, 16, 16, 64], "MENU", "ENTER", 654, 698);
      // oval de rolagem com as setas
      const og = c.createRadialGradient(400, 700, 20, 437, 765, 160); og.addColorStop(0, "#F5F6F8"); og.addColorStop(1, "#D2D5DA");
      c.fillStyle = og; c.strokeStyle = "#F1F2F5"; c.lineWidth = 6; c.beginPath(); c.arc(437, 765, 152, 0, 7); c.fill(); c.stroke();
      c.fillStyle = "#DADCE0"; c.strokeStyle = "#B6B9C0"; c.lineWidth = 3;
      c.beginPath(); c.roundRect(315, 640, 244, 108, [70, 70, 14, 14]); c.fill(); c.stroke(); c.beginPath(); c.roundRect(315, 794, 244, 108, [14, 14, 70, 70]); c.fill(); c.stroke();
      c.fillStyle = "#0E1013"; c.beginPath(); c.moveTo(446, 668); c.lineTo(482, 718); c.lineTo(410, 718); c.fill(); c.beginPath(); c.moveTo(410, 822); c.lineTo(482, 822); c.lineTo(446, 873); c.fill();
      // botões redondos
      pastilha(c, 160, 893, 78, 62, "#12295F"); c.strokeStyle = "#fff"; c.lineWidth = 13; c.lineCap = "round";
      c.beginPath(); c.arc(160, 893, 30, 3.5, 5.9); c.stroke(); c.beginPath(); c.arc(160, 893, 30, 0.36, 2.76); c.stroke(); c.lineCap = "butt";
      c.fillStyle = "#fff"; c.beginPath(); c.moveTo(196, 868); c.lineTo(196, 900); c.lineTo(168, 884); c.closePath(); c.fill(); c.beginPath(); c.moveTo(124, 918); c.lineTo(124, 886); c.lineTo(152, 902); c.closePath(); c.fill();
      pastilha(c, 278, 1003, 72, 58, "#12295F"); c.fillStyle = "#fff"; c.font = "bold 35px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("LOC", 278, 976); c.fillText("REM", 278, 1021);
      pastilha(c, 443, 1030, 74, 62, "#12295F"); c.fillStyle = "#fff"; c.font = "bold 40px Arial"; c.fillText("JOG", 443, 1031);
      pastilha(c, 600, 972, 74, 60, "#D9262C"); c.strokeStyle = "#fff"; c.lineWidth = 13; c.beginPath(); c.arc(600, 972, 27, 0, 7); c.stroke();
      pastilha(c, 722, 845, 74, 60, "#1F9E41"); c.fillStyle = "#fff"; c.beginPath(); c.roundRect(711, 812, 23, 66, 4); c.fill();
      c.restore();
    }, 6900);
    // display LCD (a imagem do display é refeita sempre que o valor muda)
    const tela = document.createElement("canvas"); tela.width = 362; tela.height = 240;
    const tex = new T.CanvasTexture(tela); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    add(new T.PlaneGeometry(725 * ES, 480 * ES), new T.MeshBasicMaterial({ map: tex, toneMapped: false }), v3(-7.5 * ES, YM + 210 * ES, ZT + 0.0012));

    /* tampa inferior com a marca e o aviso */
    const marcaTampa = placa(W - 0.006, 0.0694, 0, 0.0477, FZ + 0.0041, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      // desenho em coordenadas de 750 x 694 (proporção da tampa)
      c.save(); c.scale(w / 750, h / 694);
      const cinza = "#3A3D45";
      // logotipo: quadro com as letras "weg" em traços grossos
      c.strokeStyle = cinza; c.lineWidth = 8; c.strokeRect(62, 66, 160, 112);
      c.lineWidth = 11; c.lineJoin = "miter"; c.lineCap = "butt";
      c.beginPath(); for (const x of [84, 99, 114]) { c.moveTo(x, 84); c.lineTo(x, 160); } c.moveTo(78.5, 155); c.lineTo(119.5, 155); c.stroke();
      c.lineWidth = 9; c.beginPath(); c.moveTo(128, 122); c.lineTo(162, 122); c.lineTo(162, 108); c.lineTo(133, 108); c.lineTo(133, 140); c.lineTo(165, 140); c.stroke();
      c.beginPath(); c.moveTo(208, 108); c.lineTo(177, 108); c.lineTo(177, 138); c.lineTo(204, 138); c.moveTo(204, 106); c.lineTo(204, 162); c.lineTo(174, 162); c.stroke();
      c.fillStyle = cinza; c.textBaseline = "middle"; c.textAlign = "left";
      c.font = "bold 76px Arial"; c.fillText("CFW500", 300, 106, 385);
      c.font = "bold 34px Arial"; c.fillText("VECTOR INVERTER", 334, 166, 352);
      // aviso de choque e textos em três idiomas
      c.lineWidth = 7; c.lineJoin = "round"; c.beginPath(); c.moveTo(108, 342); c.lineTo(164, 436); c.lineTo(52, 436); c.closePath(); c.stroke();
      c.beginPath(); c.moveTo(118, 372); c.lineTo(96, 404); c.lineTo(114, 402); c.lineTo(98, 428); c.lineTo(126, 392); c.lineTo(108, 394); c.closePath(); c.fill();
      c.font = "26px Arial";
      [["REMOVE TERMINAL COVER ONLY 10 MIN. AFTER", 330], ["POWER HAS BEEN DISCONNECTED.", 360], ["READ THE INSTRUCTION MANUAL.", 390], ["SOLAMENTE RETIRE LA TAPA FRONTAL LUEGO", 448], ["DE 10 MIN. DE DESENERGIZADO EL EQUIPO.", 478], ["LEA EL MANUAL DE INSTRUCIONES.", 508], ["SOMENTE REMOVA A TAMPA FRONTAL 10 MIN.", 566], ["APÓS A DESENERGIZAÇÃO.", 596], ["LEIA O MANUAL DE INSTRUÇÕES.", 626]].forEach(([t, y]) => c.fillText(t, 214, y, 505));
      c.font = "bold 29px Arial"; [["WARNING", 490], ["ATENCIÓN", 546], ["ATENÇÃO", 602]].forEach(([t, y]) => c.fillText(t, 38, y, 160));
      c.restore();
    }, 6800);
    tampa.add(marcaTampa);

    /* ---------- bornes de controle (I/O), visíveis sem a tampa; posições em pixels do print enviado pela equipe ---------- */
    const io = new T.Group(); io.userData.movel = true; g.add(io);
    const EP = 0.0000632;                                          // metros por pixel do print
    const X = px => (px - 560) * EP, Y = py => 0.0822 - (py - 15) * EP;
    const cinzaIO = mat(0xA9AFC4, 0.05, 0.55), cinzaRegua = mat(0xBFC5D8, 0.05, 0.5), verdeBorne = mat(0x4E9F2F, 0.05, 0.5), verdeEsc = mat(0x2F6A1C, 0.05, 0.6), furo = mat(0x0A0B0D, 0, 0.9), metalBorne = mat(0xD3D6DA, 0.45, 0.35);
    const bloco = (x0, y0, x1, y1, z0, z1, mt) => add(new T.BoxGeometry((x1 - x0) * EP, (y1 - y0) * EP, z1 - z0), mt, v3(X((x0 + x1) / 2), Y((y0 + y1) / 2), (z0 + z1) / 2), io);
    const disco = (px, py, r, z0, z1, mt, n = 20) => { const o = add(new T.CylinderGeometry(r * EP, r * EP, z1 - z0, n), mt, v3(X(px), Y(py), (z0 + z1) / 2), io); o.rotation.x = PI / 2; return o; };
    const adesivo = (x0, y0, x1, y1, z, desenhar, transp) => {
      const o = placa((x1 - x0) * EP, (y1 - y0) * EP, X((x0 + x1) / 2), Y((y0 + y1) / 2), z, (c, w, h) => { c.save(); c.scale(w / (x1 - x0), h / (y1 - y0)); c.translate(-x0, -y0); desenhar(c); c.restore(); }, 8400, transp);
      io.add(o); return o;
    };
    bloco(45, 15, 1075, 1105, FZ - 0.001, FZ + 0.0008, cinzaIO);
    // etiqueta com a tabela dos bornes e as chaves DIP
    bloco(122, 42, 1068, 450, FZ + 0.0006, FZ + 0.0014, cinzaRegua);
    adesivo(130, 50, 1060, 440, FZ + 0.00145, c => {
      c.fillStyle = "#F7F7F2"; c.fillRect(130, 50, 930, 390); c.strokeStyle = "#0A0A0A"; c.lineWidth = 5;
      const nomes = (lista, x0, y, alt) => lista.forEach((s, i) => { const x = x0 + i * 69; c.strokeRect(x, y, 69, alt); c.save(); c.translate(x + 35, y + alt / 2); c.rotate(-PI / 2); texto(c, s, 0, 0, s.length > 5 ? 27 : 33, "#0A0A0A", "center", "bold"); c.restore(); });
      const numeros = (lista, x0, y) => { c.fillStyle = "#0A0A0A"; c.fillRect(x0, y, lista.length * 69, 66); lista.forEach((s, i) => texto(c, s, x0 + i * 69 + 35, y + 35, 44, "#fff")); };
      nomes(["DI1", "DI2", "DI3", "DI4", "+24V", "DO1-NO", "DO1-C", "DO1-NC"], 174, 57, 124);
      numeros(["1", "3", "5", "7", "9", "11", "13", "15"], 174, 181);
      numeros(["2", "4", "6", "8", "10", "12", "14", "16"], 201, 250);
      nomes(["AO1", "GND", "AI1", "+10V", "DO2", "A(-)", "B(+)", "GND"], 201, 316, 110);
      texto(c, "DIP", 920, 98, 74, "#0A0A0A");
      c.strokeRect(808, 148, 182, 184);
      [["V", "AI1", "mA", false], ["mA", "AO1", "V", true], ["", "A(-)", "On", false], ["", "B(+)", "On", false]].forEach(([esq, nome, dir, direita], i) => {
        const y = 172 + i * 45;
        texto(c, esq, 800, y, 32, "#0A0A0A", "right"); texto(c, nome, 818, y, 31, "#0A0A0A", "left"); texto(c, dir, 998, y, 32, "#0A0A0A", "left");
        c.strokeRect(908, y - 16, 72, 32); c.fillStyle = "#0A0A0A"; c.fillRect(direita ? 946 : 916, y - 10, 26, 20); c.fillStyle = "#F7F7F2"; c.fillRect(direita ? 953 : 923, y - 4, 12, 8);
      });
    }, false);
    // duas fileiras de bornes verdes, cada uma sob a sua régua numerada
    const fileira = (yRegua0, yRegua1, numeros, xs, y0, y1, x0, x1, yParafuso, raio) => {
      bloco(50, yRegua0, 1072, yRegua1, FZ + 0.0006, FZ + 0.0042, cinzaRegua);
      adesivo(50, yRegua0, 1072, yRegua1, FZ + 0.00425, c => { numeros.forEach(([n, x]) => { texto(c, n, x + 2, (yRegua0 + yRegua1) / 2 + 3, 52, "#F4F6FC", "center", ""); texto(c, n, x, (yRegua0 + yRegua1) / 2, 52, "#7C849E", "center", ""); }); }, true);
      bloco(x0, y1 - 8, x1, y1 + 14, FZ + 0.0006, FZ + 0.002, furo);
      bloco(x0, y0, x1, y1 - 8, FZ + 0.0006, FZ + 0.003, verdeBorne);
      bloco(x0, y1 - 30, x1, y1 - 8, FZ + 0.003, FZ + 0.0035, verdeEsc);
      xs.forEach((x, i) => {
        disco(x, yParafuso, raio + 6, FZ + 0.003, FZ + 0.0033, verdeEsc);
        disco(x, yParafuso, raio, FZ + 0.003, FZ + 0.0042, metalBorne);
        const giro = [0.5, -0.1, 0.35, 0.05, -0.45, 0.6, 0.15, -0.3][i];
        for (const a of [0, PI / 2]) { const f = add(new T.BoxGeometry(raio * 1.35 * EP, raio * 0.3 * EP, 0.0002), furo, v3(X(x), Y(yParafuso), FZ + 0.00425), io); f.rotation.z = giro + a; }
        if (i < xs.length - 1) disco((x + xs[i + 1]) / 2, y0 + 20, 9, FZ + 0.003, FZ + 0.0036, verdeBorne, 10);
      });
    };
    fileira(510, 596, [["1", 112], ["3", 225], ["5", 337], ["7", 448], ["9", 560], ["11", 672], ["13", 782], ["15", 892], ["17", 1008]], [100, 213, 327, 440, 555, 668, 782, 893], 610, 738, 46, 950, 665, 42);
    fileira(762, 852, [["2", 152], ["4", 268], ["6", 383], ["8", 498], ["10", 615], ["12", 730], ["14", 845], ["16", 962]], [205, 312, 418, 520, 625, 730, 835, 938], 866, 982, 150, 996, 910, 38);
    // furos de passagem dos cabos e nervuras laterais
    for (const x of [338, 513, 680, 848, 1012]) { disco(x, 1050, 55, FZ + 0.0006, FZ + 0.0011, cinzaRegua, 24); disco(x, 1050, 44, FZ + 0.0006, FZ + 0.0014, furo, 24); }
    for (const x of [990, 1055]) bloco(x - 9, 600, x + 9, 745, FZ + 0.0006, FZ + 0.003, cinzaRegua);

    /* funcionamento (simplificado) */
    const estado = { ligado: 1, run: 0, ref: 60, hz: 0, horario: 1, rampa: 5, mostrado: "" };
    function desenhar() {
      const v = estado.hz.toFixed(1), chave = [estado.ligado, v, estado.horario, estado.run, estado.falha || 0].join("|");
      if (chave === estado.mostrado) return; estado.mostrado = chave;
      const c = tela.getContext("2d"), w = tela.width, h = tela.height;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
      c.save(); c.scale(w / 725, h / 480); c.translate(-65, -110);   // coordenadas em pixels do recorte da IHM: janela do display de 65,110 até 790,590
      const gr = c.createLinearGradient(0, 110, 0, 590); gr.addColorStop(0, estado.ligado ? "#DCEB12" : "#737C4E"); gr.addColorStop(1, estado.ligado ? "#CADF0C" : "#5F6942"); c.fillStyle = gr; c.fillRect(65, 110, 725, 480);
      if (!estado.ligado) { c.restore(); tex.needsUpdate = true; return; }
      c.fillStyle = "#0B0F02"; c.strokeStyle = "#0B0F02"; c.textBaseline = "middle"; c.textAlign = "left";
      c.font = "bold 40px Arial"; c.fillText("PARAM", 80, 190); c.fillText("LOC", 248, 180);
      // seta de giro (sentido) e RUN
      c.lineWidth = 9; c.lineCap = "round"; c.beginPath(); if (estado.horario) { c.arc(282, 292, 22, 3.45, 6.0); } else { c.arc(282, 292, 22, 3.42, 5.97); } c.stroke(); c.lineCap = "butt";
      c.beginPath(); if (estado.horario) { c.moveTo(306, 280); c.lineTo(310, 300); c.lineTo(292, 292); } else { c.moveTo(258, 280); c.lineTo(254, 300); c.lineTo(272, 292); } c.closePath(); c.fill();
      if (estado.run) { c.font = "bold 36px Arial"; c.fillText("RUN", 330, 278); }
      // P0002 e o valor em sete segmentos, como no LCD real
      (estado.falha ? "F" + String(estado.falha).padStart(4, "0") : "P0002").split("").forEach((ch, i) => seg7(c, ch, 442 + i * 63, 170, 52, 100, 11));
      const dig = v.replace(".", "").padStart(3, " ").slice(-3).split(""), xs = [410, 500, 606];
      dig.forEach((ch, i) => seg7(c, ch, xs[i], 320, 74, 164, 17));
      c.fillRect(584, 466, 17, 17);
      c.font = "bold 36px Arial"; c.fillText("Hz", 708, 355);
      // escala do gráfico de barras (0, 50, 100): a barra cheia vai até o valor e o resto fica pontilhado
      const p = Math.min(100, estado.hz / 120 * 100), xv = pc => pc <= 50 ? 258 + pc * (470 - 258) / 50 : 470 + (pc - 50) * (735 - 470) / 50, yb = x => 576 - (x - 100) * 0.011;
      c.font = "bold 34px Arial"; c.textAlign = "center"; c.fillText("0", 258, 548); c.fillText("50", 470, 538); c.fillText("100", 722, 520);
      [258, 470, 735].forEach(x => c.fillRect(x - 3, yb(x) - 20, 6, 24));
      const fim = p > 0 ? xv(p) : 258;
      for (let x = 105; x < fim; x += 26) { c.fillRect(x, yb(x) - 4, Math.min(22, fim - x), 8); }
      for (let x = Math.max(fim + 10, 258); x < 745; x += 17) { const r = 5 - (x - 258) / 130; c.beginPath(); c.arc(x, yb(x), Math.max(1.8, r), 0, 7); c.fill(); }
      c.restore(); tex.needsUpdate = true;
    }
    desenhar();
    return {
      objeto: g,
      // a bancada manda o estado do inversor simulado (frequência, marcha, sentido, falha)
      mostrar(s) { estado.hz = s.outF; estado.run = s.run ? 1 : 0; estado.horario = s.dir < 0 ? 0 : 1; estado.falha = s.fault; desenhar(); },
      controles: [
        { id: "tampaBornes", nome: "Tampa dos bornes (desmarque para ligar)", min: 0, max: 1, passo: 1, valor: 1, aplicar: v => { tampa.visible = +v > 0; io.visible = !(+v > 0); } },
        { id: "energia", nome: "Energizado", min: 0, max: 1, passo: 1, valor: 1, aplicar: v => { estado.ligado = +v; if (!v) estado.hz = 0; desenhar(); } },
        { id: "run", nome: "Ligar (RUN)", min: 0, max: 1, passo: 1, valor: 0, aplicar: v => { estado.run = +v; desenhar(); } },
        { id: "ref", nome: "Referência (Hz)", min: 0, max: 60, passo: 0.5, valor: 60, aplicar: v => { estado.ref = +v; } },
        { id: "rampa", nome: "Rampa (s)", min: 1, max: 20, passo: 1, valor: 5, aplicar: v => { estado.rampa = +v; } },
        { id: "sentido", nome: "Sentido horário", min: 0, max: 1, passo: 1, valor: 1, aplicar: v => { estado.horario = +v; desenhar(); } },
      ],
      animar(dt) {
        if (!estado.ligado) return;
        const alvo = estado.run ? estado.ref : 0, passo = 60 / estado.rampa * Math.min(dt, 0.1);   // rampa de 0 a 60 Hz no tempo escolhido
        if (estado.hz !== alvo) { estado.hz = Math.abs(alvo - estado.hz) <= passo ? alvo : estado.hz + Math.sign(alvo - estado.hz) * passo; desenhar(); }
      },
    };
  },
});
