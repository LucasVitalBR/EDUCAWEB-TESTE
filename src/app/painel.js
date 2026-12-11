// Painel elétrico de parede no padrão do quadro do NívelWEB (gabinete bege, placa de montagem laranja, canaletas
// ranhuradas, trilhos DIN e porta articulada), com peças da Biblioteca 3D: um inversor CFW500 por motor, disjuntores,
// contatores, fonte 24 V, CLP Delta e régua de bornes. Unidade: metro da sala; origem no piso, encostada na parede; frente em +Z.
import * as THREE from 'three';
import { criarPeca } from './assets.js';

const T = THREE, v3 = (x, y, z) => new T.Vector3(x, y, z);
const mat = (c, metal = .2, rough = .6, extra = {}) => new T.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough, ...extra });
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

export const PAINEL = { W: 1.2, H: 1.5, Y: 1.35, D: .32 };   // largura, altura, centro e profundidade do gabinete

export function criarPainel() {
  const { W, H, Y, D } = PAINEL, X = W / 2, pn = new T.Group();
  const bx = (w, h, d, m, x, y, z, p = pn) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
  const cab = mat(0xBFC3AE, .12, .6), rim = mat(0xB4B8A3, .12, .6), steel = mat(0xC9D0D6, .7, .35), blk = mat(0x1B1E22, .1, .7);
  const ductM = mat(0x666A70, .1, .72), ductLid = mat(0x7B8087, .1, .62), slitM = mat(0x2A2D31, .1, .8), DD = .075;

  // gabinete: fundo, laterais, teto e piso, placa de montagem laranja e a dobra da boca
  bx(W, H, .02, cab, 0, Y, .01);
  for (const s of [-1, 1]) bx(.02, H, D, cab, s * (X - .01), Y, D / 2);
  for (const s of [-1, 1]) bx(W, .02, D, cab, 0, Y + s * (H / 2 - .01), D / 2);
  bx(W - .06, H - .06, .01, mat(0xD8651B, .12, .42), 0, Y, .025);
  for (const s of [-1, 1]) { bx(.026, H, .012, rim, s * (X - .033), Y, D - .006); bx(.012, H + .012, .014, rim, s * (X + .006), Y, D - .007); }
  for (const s of [-1, 1]) { bx(W - .04, .026, .012, rim, 0, Y + s * (H / 2 - .033), D - .006); bx(W + .024, .012, .014, rim, 0, Y + s * (H / 2 + .006), D - .007); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const p = new T.Mesh(new T.CylinderGeometry(.0055, .0055, .003, 12).rotateX(Math.PI / 2), steel); p.position.set(sx * (X - .06), Y + sy * (H / 2 - .06), .031); pn.add(p); }
  // orelhas de fixação na parede (parafusadas)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { bx(.05, .04, .004, steel, sx * (X + .02), Y + sy * (H / 2 - .1), .004); const p = new T.Mesh(new T.CylinderGeometry(.007, .007, .006, 10).rotateX(Math.PI / 2), mat(0x6C747C, .5, .5)); p.position.set(sx * (X + .03), Y + sy * (H / 2 - .1), .008); pn.add(p); }

  // trilho DIN ômega de 35 mm com furos oblongos
  const trilho = (cx, y, len) => {
    for (const s of [-1, 1]) { bx(len, .004, .0015, steel, cx, y + s * .0155, .031); bx(len, .0015, .0075, steel, cx, y + s * .0135, .0345); }
    bx(len, .027, .0015, steel, cx, y, .0385);
    const n = Math.floor(len / .025), im = new T.InstancedMesh(new T.BoxGeometry(.015, .0055, .0018), blk, n), m4 = new T.Matrix4();
    for (let i = 0; i < n; i++) { m4.setPosition(cx - len / 2 + .0125 + i * .025, y, .0389); im.setMatrixAt(i, m4); }
    pn.add(im);
  };
  // canaleta ranhurada: frente lisa (tampa) e rasgos nas paredes por onde entram os fios
  const rasgos = (n, w, h, d, x0, y0, dx, dy, z) => { const im = new T.InstancedMesh(new T.BoxGeometry(w, h, d), slitM, n), m4 = new T.Matrix4(); for (let i = 0; i < n; i++) { m4.setPosition(x0 + dx * i, y0 + dy * i, z); im.setMatrixAt(i, m4); } pn.add(im); };
  const canaleta = (cx, y, len) => {
    const h = .06, zc = .03 + DD / 2;
    bx(len, h, DD, ductM, cx, y, zc); bx(len - .004, h - .004, .004, ductLid, cx, y, .03 + DD + .002);
    const n = Math.floor((len - .02) / .016);
    for (const s of [-1, 1]) rasgos(n, .007, .0024, DD - .012, cx - (n - 1) * .008, y + s * h / 2, .016, 0, zc - .001);
  };
  const canaletaV = (cx, y0, y1) => {
    const w = .05, L = y1 - y0, cy = (y0 + y1) / 2, zc = .03 + DD / 2;
    bx(w, L, DD, ductM, cx, cy, zc); bx(w - .004, L - .004, .004, ductLid, cx, cy, .03 + DD + .002);
    const n = Math.floor((L - .02) / .016);
    for (const s of [-1, 1]) rasgos(n, .0024, .007, DD - .012, cx + s * w / 2, cy - (n - 1) * .008, 0, .016, zc - .001);
  };
  const YA = 1.83, YB = 1.37, YC = .84;                      // trilhos: proteção e comando, inversores, contatores e bornes
  for (const y of [2.0, 1.66, 1.06]) canaleta(0, y, W - .2);
  for (const s of [-1, 1]) canaletaV(s * (X - .055), Y - H / 2 + .03, Y + H / 2 - .03);
  trilho(0, YA, W - .2); trilho(0, YB, W - .2); trilho(0, YC, W - .2);

  // coloca uma peça da biblioteca com a traseira no trilho, centrada em (x, y)
  const KD = 1.8;                                            // peças ampliadas como no quadro do NívelWEB (legíveis de longe)
  const montar = (id, x, y, k = KD, z0 = .04, opc) => {
    const p = criarPeca(id, opc), o = p.objeto; o.scale.setScalar(k); pn.add(o);
    pn.updateMatrixWorld(true); const b = new T.Box3().setFromObject(o), inv = new T.Matrix4().copy(pn.matrixWorld).invert(); b.applyMatrix4(inv);
    o.position.x += x - (b.min.x + b.max.x) / 2; o.position.y += y - (b.min.y + b.max.y) / 2; o.position.z += z0 - b.min.z;
    p.caixa = b.translate(v3(x - (b.min.x + b.max.x) / 2, y - (b.min.y + b.max.y) / 2, z0 - b.min.z)); return p;
  };
  // plaqueta amarela de identificação
  const tag = (txt, x, y, z, w = .07) => { const m = new T.Mesh(new T.PlaneGeometry(w, w * .26), new T.MeshBasicMaterial({ map: tex(256, 66, (c, cw) => { c.fillStyle = '#F0CF18'; c.fillRect(0, 0, 256, 66); c.fillStyle = '#111'; c.font = 'bold 40px Arial'; c.font = `bold ${Math.min(40, 40 * (cw - 16) / c.measureText(txt).width)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, cw / 2, 35); }), toneMapped: false })); m.position.set(x, y, z); pn.add(m); };

  // fios: tubinhos do terminal até a canaleta
  const fioM = [0x24282D, 0x6B4226, 0x8A8F96].map(c => mat(c, 0, .72));
  const fio = (pts, m, r = .0024) => { const o = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => v3(...p))), 12, r, 6), m); pn.add(o); };
  const descer = (x0, yDe, yAte, z, passo = .016, n = 3) => { for (let k = 0; k < n; k++) { const x = x0 + (k - (n - 1) / 2) * passo; fio([[x, yDe, z], [x, yDe + Math.sign(yAte - yDe) * .02, z + .006], [x, yAte, .08]], fioM[k % 3]); } };

  // linha A: disjuntor geral, disjuntores dos três inversores, fonte 24 V e CLP
  const disj = [['QM0', -.46], ['QM1', -.35], ['QM2', -.24], ['QM3', -.13]].map(([t, x]) => {
    const p = montar('disjuntor', x, YA); p.controle('ligado', 1); tag(t, x, p.caixa.min.y - .012, .06, .06);
    descer(x, p.caixa.max.y - .005, 2.0 - .03, p.caixa.max.z - .03); descer(x, p.caixa.min.y + .005, 1.66 + .03, p.caixa.max.z - .03);
    return p;
  });
  const fonte = montar('fonte-24v', .02, YA); tag('TF1 24 V', .02, fonte.caixa.min.y - .012, .06, .08);
  const clp = montar('clp-delta-dvp20sx2', .3, YA, 1); tag('CLP', .3, clp.caixa.min.y - .012, .06, .06);

  // linha B: um inversor por motor
  const inversores = [['U1 · BRITADOR', -.3], ['U2 · ESTEIRA BRITA', 0], ['U3 · ALIMENTAÇÃO', .3]].map(([t, x]) => {
    bx(.17, .37, .006, mat(0xC9CDD1, .7, .35), x, YB, .033);                       // chapa de fixação
    const p = montar('inversor-de-frequencia-weg', x, YB, KD, .036);
    const { io, tampa } = p.objeto.userData; if (io) io.visible = false; if (tampa) tampa.visible = true;
    tag(t, x, p.caixa.max.y + .02, .07, .16);
    descer(x, p.caixa.min.y + .01, 1.06 + .03, p.caixa.min.z + .1, .03);
    return p;
  });

  // linha C: contatores de entrada de cada inversor e régua de bornes dos motores
  const contatores = [['K1', -.42], ['K2', -.31], ['K3', -.2]].map(([t, x]) => {
    const p = criarPeca('contator', { otimizar: false });
    const ocultos = []; p.objeto.traverse(o => { if (!o.visible) ocultos.push(o); }); ocultos.forEach(o => o.parent.remove(o));   // tira o esquema didático
    p.objeto.scale.setScalar(KD); pn.add(p.objeto);
    pn.updateMatrixWorld(true); const b = new T.Box3().setFromObject(p.objeto).applyMatrix4(new T.Matrix4().copy(pn.matrixWorld).invert());
    p.objeto.position.x += x - (b.min.x + b.max.x) / 2; p.objeto.position.y += YC - (b.min.y + b.max.y) / 2; p.objeto.position.z += .04 - b.min.z;
    tag(t, x, YC - (b.max.y - b.min.y) / 2 - .012, .06, .05);
    descer(x, YC + (b.max.y - b.min.y) / 2 - .005, 1.06 - .03, .04 + (b.max.z - b.min.z) - .03);
    return p;
  });
  { // régua de bornes X1: U V W PE de cada motor
    const cores = [0xB1B6BB, 0xB1B6BB, 0xB1B6BB, 0xE3C93C], x0 = -.02;
    for (let m = 0; m < 3; m++) for (let k = 0; k < 4; k++) {
      const x = x0 + (m * 4 + k) * .0125 + m * .012;
      bx(.011, .09, .07, mat(cores[k], .05, .6), x, YC, .075);
      bx(.006, .013, .002, mat(0xF08A1C, .05, .5), x, YC + .03, .111); bx(.006, .013, .002, mat(0xF08A1C, .05, .5), x, YC - .03, .111);
      if (k === 3) bx(.011, .02, .002, mat(0x2EA84F, .05, .6), x, YC, .111);
      fio([[x, YC + .045, .09], [x, YC + .07, .095], [x, 1.06 - .03, .08]], fioM[k === 3 ? 2 : k]);
    }
    tag('X1 · MOTORES', x0 + .08, YC - .062, .06, .12);
  }
  { // barra de terra
    bx(.3, .014, .012, mat(0xB96F32, .4, .45), .25, .7, .04);
    for (let i = 0; i < 8; i++) { const p = new T.Mesh(new T.CylinderGeometry(.0042, .0042, .004, 10).rotateX(Math.PI / 2), mat(0x6C747C, .5, .5)); p.position.set(.13 + i * .034, .7, .048); pn.add(p); }
  }

  // porta com dobradiça à direita, como a do quadro do NívelWEB: clique na porta para abrir e fechar.
  // Na face externa: plaqueta, IHM KTP700, sinaleiros, LIGA, DESLIGA e EMERGÊNCIA (botões da bancada de nível)
  const porta = new T.Group(); porta.position.set(X, Y, D); pn.add(porta);
  const DZ = .016, dp = (x, y, z = DZ) => v3(-X + x, y, z);                       // coordenadas a partir do centro da porta
  const cylZ = (r, l, s = 24) => new T.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2);
  const em = (geo, m, p, pai = porta) => { const o = new T.Mesh(geo, m); o.position.copy(p); o.castShadow = true; pai.add(o); return o; };
  const folha = bx(W, H, .016, cab, -X, 0, .008, porta); folha.userData.acao = 'porta';
  { // gaxeta preta só em anel na borda interna (antes era uma chapa inteira e o lado de dentro da porta ficava todo preto)
    const g = .022, m = mat(0x15171A, .05, .9), z = -.004;
    for (const s of [-1, 1]) { bx(W - .1, g, .008, m, -X, s * (H / 2 - .05), z, porta); bx(g, H - .1, .008, m, -X + s * (X - .05), 0, z, porta); }
    for (const s of [-1, 1]) { bx(W, .008, .026, cab, -X, s * (H / 2 - .004), -.013, porta); bx(.008, H, .026, cab, -X + s * (X - .004), 0, -.013, porta); }   // dobra de retorno
  }
  const etiqueta = (txt, x, y, w, fundo = '#E8E8E8', cor = '#1F2328', fs = 30) => em(new T.PlaneGeometry(w, w * .3), new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, map: tex(200, 60, (c) => { c.fillStyle = fundo; c.fillRect(0, 0, 200, 60); c.fillStyle = cor; c.font = `bold ${fs}px Arial`; c.font = `bold ${Math.min(fs, fs * 184 / c.measureText(txt).width)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 100, 32); }) }), dp(x, y, DZ + .0008));
  { const placa = em(new T.PlaneGeometry(.5, .08), new T.MeshBasicMaterial({ map: tex(600, 96, (c) => { c.fillStyle = '#1F2328'; c.fillRect(0, 0, 600, 96); c.fillStyle = '#fff'; c.font = 'bold 40px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PAINEL DE ACIONAMENTOS', 300, 50); }) }), dp(0, .62, DZ + .0008)); placa.userData.acao = 'porta'; }

  // IHM Siemens KTP700 (mesmo modelo da bancada de nível) com a tela do processo de britagem
  const telaC = document.createElement('canvas'); telaC.width = 960; telaC.height = 530;
  const telaT = new T.CanvasTexture(telaC); telaT.colorSpace = T.SRGBColorSpace; telaT.anisotropy = 8;
  const ihm = criarPeca('ihm'), KI = 1.65; ihm.objeto.scale.setScalar(KI);
  ihm.objeto.position.copy(dp(0, .3 - .079 * KI, DZ - .0135 * KI)); porta.add(ihm.objeto);
  ihm.api.usarTela(telaT); ihm.objeto.traverse(o => { o.userData.acao = 'ihm'; });

  // sinaleiros: lente em domo com anel cromado e halo quando aceso
  const haloT = tex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(.6, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const cromo = mat(0xD3D8DD, .85, .25);
  const lampadas = [['ENERGIZADO', 0x2EE07A], ['OPERANDO', 0xFFD21F], ['FALHA', 0xE0503C]].map(([t, c], i) => {
    const x = -.2 + i * .2, cOn = new T.Color(c), cOff = cOn.clone().multiplyScalar(.3);
    const m = new T.MeshStandardMaterial({ color: cOff.clone(), emissive: c, emissiveIntensity: .05, roughness: .22, metalness: 0, transparent: true, opacity: .96 });
    em(cylZ(.0285, .008, 32), cromo, dp(x, .02, DZ + .004)); em(cylZ(.0245, .013, 32), m, dp(x, .02, DZ + .0125));
    const domo = em(new T.SphereGeometry(.0245, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), m, dp(x, .02, DZ + .019)); domo.scale.set(1, 1, .2);
    const hm = new T.MeshBasicMaterial({ map: haloT, color: c, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const halo = em(new T.PlaneGeometry(.2, .2), hm, dp(x, .02, DZ + .04)); halo.castShadow = false; halo.renderOrder = 6; halo.raycast = () => {};
    m.userData = { cOn, cOff, hm }; etiqueta(t, x, -.045, .15, '#E8E8E8', '#1F2328', 28); return m;
  });

  // botões: LIGA (verde, I), DESLIGA (vermelho, O) e EMERGÊNCIA (cogumelo com trava)
  const botoes = {};
  const botao = (nome, txt, x, y, cor, grande) => {
    const g = new T.Group(); g.position.copy(dp(x, y)); porta.add(g);
    const preto = mat(0x15181C, .2, .5), cap = new T.Group(); g.add(cap);
    if (grande) {
      em(cylZ(.066, .004, 40), mat(0xF2C318, 0, .5), v3(0, 0, .002), g);
      em(cylZ(.026, .018, 32), preto, v3(0, 0, .013), g);
      cap.position.set(0, 0, .024);
      const prof = [[0, .034], [.018, .0335], [.031, .0305], [.0405, .0235], [.0435, .0155], [.0415, .007], [.034, .002], [.022, .0005], [0, .0005]].map(p => new T.Vector2(p[0], p[1]));
      em(new T.LatheGeometry(prof, 48).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: cor, roughness: .22, metalness: .05, side: T.DoubleSide }), v3(0, 0, 0), cap);
    } else {
      em(cylZ(.043, .008, 36), cromo, v3(0, 0, .004), g); em(cylZ(.034, .014, 32), preto, v3(0, 0, .009), g);
      cap.position.set(0, 0, .014);
      em(cylZ(.029, .024, 32), mat(cor, .05, .3), v3(0, 0, .012), cap);
      const liga = nome === 'liga', sim = tex(64, 64, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); if (liga) { c.moveTo(32, 12); c.lineTo(32, 52); } else c.arc(32, 32, 18, 0, 7); c.stroke(); });
      em(new T.PlaneGeometry(.036, .036), new T.MeshBasicMaterial({ map: sim, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), v3(0, 0, .0245), cap);
    }
    g.traverse(o => { o.userData.acao = nome; });
    botoes[nome] = { cap, z0: cap.position.z, curso: grande ? .006 : .012 };
    etiqueta(txt, x, y - (grande ? .1 : .068), grande ? .17 : .13);
  };
  botao('liga', 'LIGA', -.2, -.25, 0x1F9E48); botao('desliga', 'DESLIGA', 0, -.25, 0xC62018); botao('emerg', 'EMERGÊNCIA', .22, -.25, 0xD21F1A, true);
  const aperta = (nome, on) => { const b = botoes[nome]; if (b) b.cap.position.z = b.z0 - (on ? b.curso : 0); };

  // fechadura de 1/4 de volta e plaqueta de dados
  { const p = dp(-.52, 0); em(cylZ(.02, .01, 24), mat(0x2A2F36, .4, .5), v3(p.x, p.y, DZ + .005)).userData.acao = 'porta'; em(cylZ(.013, .012, 20), cromo, v3(p.x, p.y, DZ + .012)).userData.acao = 'porta';
    em(new T.BoxGeometry(.003, .016, .002), blk, v3(p.x, p.y, DZ + .0185)); }
  { const np = em(new T.PlaneGeometry(.12, .06), new T.MeshBasicMaterial({ map: tex(256, 128, (c) => { c.fillStyle = '#C9CED3'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#7B838B'; c.lineWidth = 4; c.strokeRect(5, 5, 246, 118); c.fillStyle = '#1F2933'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.fillText('QDA-01 · BRITAGEM', 128, 40); c.font = 'bold 22px Arial'; c.fillText('380 V · 60 Hz · IP54', 128, 72); c.font = '18px Arial'; c.fillText('SENAI · Eletromecânica', 128, 104); }) }), dp(.38, -.6, DZ + .0008)); np.userData.acao = 'porta'; }
  // dobradiças (tambor e folha) no lado direito
  for (const sy of [-.5, 0, .5]) { bx(.03, .08, .003, cromo, X - .016, Y + sy, D - .0015); const b = new T.Mesh(new T.CylinderGeometry(.008, .008, .08, 14), cromo); b.position.set(X + .002, Y + sy, D + .004); pn.add(b); }

  // tela da IHM (960 × 530): abas F1 Geral, F2 Comando, F3 Gráfico e F4 Alarmes; toque nas abas, nos botões da tela ou nas teclas F
  const txt = (c, s, x, y, px, cor = '#111', al = 'left', peso = 'bold') => { c.fillStyle = cor; c.font = `${peso} ${px}px Arial`; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); };
  const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const ABAS = ['Geral', 'Comando', 'Gráfico', 'Alarmes'];
  let pagina = 0, toques = [], ult = null, alvoToque = null, tToque = 0;
  const hist = [], JAN = 60;                                 // últimos 60 s, uma amostra a cada 0,5 s
  const alarmes = []; let antesAl = '';                      // histórico de alarmes (entrada e saída)
  const relogio = () => { const d = new Date(); return d.toTimeString().slice(0, 8); };
  const botaoTela = (c, id, x, y, w, h, rot, fundo, cor = '#fff', ativo = true) => {
    const ap = alvoToque === id && performance.now() - tToque < 220;
    c.fillStyle = ativo ? fundo : '#B9C1CC'; c.fillRect(x, y + (ap ? 3 : 0), w, h); c.fillStyle = 'rgba(0,0,0,.25)'; if (!ap) c.fillRect(x, y + h - 5, w, 5);
    txt(c, rot, x + w / 2, y + h / 2 + (ap ? 3 : 0), Math.min(30, h * .42), ativo ? cor : '#6B7686', 'center');
    toques.push({ id, x, y, w, h });
  };
  const estadoTxt = (s) => s.emerg ? ['EMERGÊNCIA', '#E04040'] : s.falha ? ['FALHA', '#E04040'] : !s.energizado ? ['SEM ENERGIA', '#6B7686']
    : s.estado === 'operando' ? (s.hz < s.ref - .2 ? ['ACELERANDO', '#E08A1E'] : ['OPERANDO', '#1EA65A']) : s.estado === 'parando' ? ['DESACELERANDO', '#E08A1E'] : ['PRONTO', '#6B7686'];
  function desenhaTela(s) {
    const c = telaC.getContext('2d'); toques = [];
    c.fillStyle = '#DDE2E8'; c.fillRect(0, 0, 960, 530);
    // abas
    c.fillStyle = '#1E3A5F'; c.fillRect(0, 0, 960, 62);
    ABAS.forEach((a, i) => { const x = 6 + i * 170, on = i === pagina; c.fillStyle = on ? '#DDE2E8' : '#2C4D78'; c.fillRect(x, 8, 164, 54); txt(c, `F${i + 1} ${a}`, x + 82, 36, 25, on ? '#1E3A5F' : '#fff', 'center'); toques.push({ id: 'aba' + i, x, y: 0, w: 164, h: 62 }); });
    const [st, cor] = estadoTxt(s); c.fillStyle = cor; c.fillRect(698, 12, 250, 40); txt(c, st, 823, 33, st.length > 11 ? 21 : 25, '#fff', 'center');
    const y0 = 74;
    if (pagina === 0) {
      const linhas = [['U1 · Britador', s.hzBrita, `${Math.round(s.rpm)} rpm · ${fmt(s.corrente)} A · carga ${Math.round(s.carga)} %`], ['U2 · Esteira de brita', s.hzBrita, s.hzBrita > .1 ? 'transportando' : 'parada'], ['U3 · Alimentação', s.hzAlim, s.hzAlim > .1 ? 'alimentando a moega' : 'parada']];
      linhas.forEach(([nome, hz, info], i) => {
        const y = y0 + 6 + i * 128, on = hz > .1;
        c.fillStyle = '#fff'; c.fillRect(20, y, 920, 114); c.strokeStyle = '#B4BCC8'; c.lineWidth = 2; c.strokeRect(20, y, 920, 114);
        c.fillStyle = on ? '#1EA65A' : '#9AA3AF'; c.beginPath(); c.arc(66, y + 57, 28, 0, 7); c.fill(); txt(c, 'M', 66, y + 58, 28, '#fff', 'center');
        txt(c, nome, 112, y + 34, 28, '#1E3A5F'); txt(c, info, 112, y + 82, 23, '#3B4452', 'left', '');
        txt(c, fmt(hz) + ' Hz', 900, y + 46, 46, '#111', 'right');
        c.fillStyle = '#D5DBE3'; c.fillRect(620, y + 86, 280, 12); c.fillStyle = '#2C8BE0'; c.fillRect(620, y + 86, 280 * Math.min(1, hz / 60), 12);
      });
      txt(c, `Referência ${fmt(s.ref)} Hz · sentido ${s.sentido < 0 ? 'anti-horário' : 'horário'}`, 24, 505, 23, '#3B4452', 'left', '');
      txt(c, 'F2 para comandar pela IHM', 936, 505, 22, '#3B4452', 'right', '');
    } else if (pagina === 1) {
      // mostradores do britador
      [['Frequência', fmt(s.hz) + ' Hz'], ['Rotação', Math.round(s.rpm) + ' rpm'], ['Corrente', fmt(s.corrente) + ' A'], ['Carga', Math.round(s.carga) + ' %']].forEach(([n, v], i) => {
        const x = 20 + i * 232; c.fillStyle = '#fff'; c.fillRect(x, y0 + 6, 220, 104); c.strokeStyle = '#B4BCC8'; c.lineWidth = 2; c.strokeRect(x, y0 + 6, 220, 104);
        txt(c, n, x + 14, y0 + 32, 22, '#3B4452', 'left', ''); txt(c, v, x + 206, y0 + 78, 38, '#111', 'right');
      });
      const pode = s.energizado && !s.emerg;
      botaoTela(c, 'liga', 20, 200, 290, 110, 'I  LIGA', '#1F9E48', '#fff', pode && !s.falha);
      botaoTela(c, 'desliga', 335, 200, 290, 110, 'O  DESLIGA', '#C62018', '#fff', s.energizado);
      botaoTela(c, 'reset', 650, 200, 290, 110, 'RESET', '#E8A21A', '#111', s.energizado && s.falha);
      // referência e sentido
      c.fillStyle = '#fff'; c.fillRect(20, 330, 450, 150); c.strokeStyle = '#B4BCC8'; c.strokeRect(20, 330, 450, 150);
      txt(c, 'Referência', 38, 356, 22, '#3B4452', 'left', '');
      botaoTela(c, 'ref-', 38, 380, 100, 84, '−5', '#2C4D78', '#fff', s.energizado);
      txt(c, fmt(s.ref) + ' Hz', 245, 424, 42, '#111', 'center');
      botaoTela(c, 'ref+', 352, 380, 100, 84, '+5', '#2C4D78', '#fff', s.energizado);
      c.fillStyle = '#fff'; c.fillRect(490, 330, 450, 150); c.strokeStyle = '#B4BCC8'; c.strokeRect(490, 330, 450, 150);
      txt(c, 'Sentido de giro', 508, 356, 22, '#3B4452', 'left', '');
      botaoTela(c, 'horario', 508, 380, 200, 84, 'Horário', s.sentido >= 0 ? '#EE7A10' : '#8C99AD', '#fff', s.energizado);
      botaoTela(c, 'anti', 722, 380, 200, 84, 'Anti-horário', s.sentido < 0 ? '#EE7A10' : '#8C99AD', '#fff', s.energizado);
      txt(c, s.emerg ? 'Emergência acionada: destrave o botão da porta para ligar' : s.falha ? 'Falha ativa: toque em RESET' : 'Toque nos botões da tela', 480, 508, 22, s.emerg || s.falha ? '#C62018' : '#3B4452', 'center', '');
    } else if (pagina === 2) {
      // tendência em dois gráficos (últimos 60 s): em cima a frequência e a referência (Hz); embaixo a carga (%) e a corrente (A, eixo da direita)
      const gx = 76, gw = 800, gh = 160, a = hist[hist.length - 1] || { r: 0, f: 0, i: 0, c: 0 };
      const fMax = Math.max(60, Math.ceil(Math.max(0, ...hist.map(h => Math.max(h.f, h.r))) / 15) * 15), iMax = Math.max(15, Math.ceil(Math.max(0, ...hist.map(h => h.i)) / 15) * 15);
      const grafico = (gy, esq, dir, series, legenda, nd = 4) => {
        c.fillStyle = '#fff'; c.fillRect(gx, gy, gw, gh); c.strokeStyle = '#C9D1DB'; c.lineWidth = 1;
        for (let k = 0; k <= nd; k++) { const y = gy + gh - k / nd * gh; c.beginPath(); c.moveTo(gx, y); c.lineTo(gx + gw, y); c.stroke();
          txt(c, fmt(k / nd * esq[0], 0), gx - 8, y, 17, esq[1], 'right', ''); if (dir) txt(c, fmt(k / nd * dir[0], 0), gx + gw + 8, y, 17, dir[1], 'left', ''); }
        for (const [k, cor, max, tr] of series) { c.strokeStyle = cor; c.lineWidth = 3.5; c.setLineDash(tr || []); c.beginPath();
          hist.forEach((h, i) => { const x = gx + gw - (hist.length - 1 - i) * .5 / JAN * gw, y = gy + gh - Math.min(1, Math.max(0, h[k] / max)) * gh; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.setLineDash([]); }
        let x = gx; for (const [n, cor] of legenda) { c.fillStyle = cor; c.fillRect(x, gy - 22, 26, 8); txt(c, n, x + 34, gy - 18, 20, '#1F2328', 'left', ''); x += 34 + c.measureText(n).width + 34; }
      };
      grafico(y0 + 36, [fMax, '#1F6FD0'], null, [['r', '#8C99AD', fMax, [10, 8]], ['f', '#1F6FD0', fMax]],
        [[`Frequência ${fmt(a.f)} Hz`, '#1F6FD0'], [`Referência ${fmt(a.r)} Hz`, '#8C99AD']]);
      grafico(y0 + 250, [150, '#1EA65A'], [iMax, '#B04A12'], [['c', '#1EA65A', 150], ['i', '#E0702A', iMax]],
        [[`Carga ${Math.round(a.c)} %`, '#1EA65A'], [`Corrente ${fmt(a.i)} A (eixo à direita)`, '#E0702A']], 3);
      for (let t = 0; t <= JAN; t += 10) { const x = gx + gw - t / JAN * gw; txt(c, t ? `-${t} s` : 'agora', x, y0 + 250 + gh + 18, 16, '#3B4452', 'center', ''); }
    } else {
      const ativos = [];
      if (s.emerg) ativos.push('Botão de EMERGÊNCIA acionado na porta do painel');
      if (s.falha) ativos.push(`Falha no inversor U1 · britador${s.alarme ? ' — ' + s.alarme : ''}`);
      if (!s.energizado) ativos.push('Painel sem energia (disjuntor ou contator desligado)');
      txt(c, 'Alarmes ativos', 24, y0 + 22, 24, '#1E3A5F');
      (ativos.length ? ativos : ['Nenhum alarme ativo']).slice(0, 3).forEach((a, i) => { const y = y0 + 42 + i * 56; c.fillStyle = ativos.length ? '#F4C04B' : '#BFE3C6'; c.fillRect(20, y, 920, 48); txt(c, a, 36, y + 25, 22, '#111', 'left', ''); });
      txt(c, 'Histórico', 24, 312, 24, '#1E3A5F');
      c.fillStyle = '#fff'; c.fillRect(20, 330, 920, 186);
      alarmes.slice(0, 5).forEach(([h, m, on], i) => { const y = 350 + i * 36; txt(c, h, 36, y, 20, '#3B4452', 'left', ''); c.fillStyle = on ? '#E04040' : '#1EA65A'; c.fillRect(150, y - 9, 18, 18); txt(c, m, 182, y, 20, '#111', 'left', ''); });
      if (!alarmes.length) txt(c, 'Sem registros', 36, 350, 20, '#6B7686', 'left', '');
    }
    telaT.needsUpdate = true;
  }
  // toque na IHM: ponto do clique em mm no modelo → tecla F ou coordenada da tela
  const mmX = px => (px - 233.5) * .5132, mmY = py => (418 - py) * .5;
  function toqueIHM(ponto) {
    if (!ult || !ult.energizado) return;
    const p = ihm.objeto.worldToLocal(ponto.clone()).multiplyScalar(1000);
    if (Math.abs(p.y - mmY(380)) < 9) { const i = Math.round((p.x / .5132 + 233.5 - 101) / 38.75); if (i >= 0 && i < ABAS.length) irPagina(i); return; }
    const u = (p.x - mmX(82)) / (mmX(389) - mmX(82)) * 960, v = (mmY(163) - p.y) / (mmY(163) - mmY(337)) * 530;
    const t = toques.find(b => u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h); if (!t) return;
    if (t.id.startsWith('aba')) { irPagina(+t.id.slice(3)); return; }
    alvoToque = t.id; tToque = performance.now(); comando('ihm-' + t.id); antesTela = ''; setTimeout(() => { antesTela = ''; }, 240);
  }
  const irPagina = (i) => { pagina = i; ihm.api.marcarTecla(i); antesTela = ''; };

  // abrir/fechar a porta com animação
  let aberta = false, ang = 0, emerg = false, comando = () => {};
  const ABERTA = 1.95;

  // estado: energia, inversores, contatores, CLP e sinaleiros
  const lcdBrita = { principal: '0.0', unidade: 'Hz', rem: true }, lcdAlim = { principal: '0.0', unidade: 'Hz', rem: true };
  inversores[1].objeto.userData.lcd = () => lcdBrita; inversores[2].objeto.userData.lcd = () => lcdAlim;
  let antes = '', antesTela = '', tTela = 0, tHist = 0;
  return {
    objeto: pn,
    saidas: [-.06, 0, .06].map(x => v3(x, Y + H / 2, .16)),   // prensa-cabos no teto, um por inversor
    get aberta() { return aberta; },
    abrir(v = !aberta) { aberta = v; },
    // ponto no centro da tela da IHM e ponto à frente dela (com a porta fechada), em coordenadas do mundo
    focoIHM(dist) { const r = porta.rotation.y; porta.rotation.y = 0; porta.updateMatrixWorld(true); const a = porta.localToWorld(dp(0, .3)), b = porta.localToWorld(dp(0, .32, DZ + dist)); porta.rotation.y = r; porta.updateMatrixWorld(true); return [a, b]; },
    aoComando(fn) { comando = fn; },
    // clique num objeto do painel: porta, botões ou IHM. Devolve true se o clique foi do painel.
    clique(hit) {
      let o = hit.object; while (o && !o.userData.acao) o = o.parent;
      const a = o?.userData.acao; if (!a) return false;
      if (a === 'porta') { aberta = !aberta; comando('porta', aberta); }
      else if (a === 'emerg') { emerg = !emerg; aperta('emerg', emerg); comando('emerg', emerg); }
      else if (a === 'liga' || a === 'desliga') { aperta(a, true); setTimeout(() => aperta(a, false), 180); comando(a); }
      else if (a === 'ihm') toqueIHM(hit.point);
      return true;
    },
    atualiza({ energizado, falha, rodando, hzBrita, hzAlim, rpm = 0, corrente = 0, carga = 0, ref = 0, hz = 0, estado = 'pronto', sentido = 1, alarme = null, dt = .016 }) {
      ang += ((aberta ? ABERTA : 0) - ang) * Math.min(1, dt * 3.5); porta.rotation.y = ang;
      ult = { energizado, falha, emerg, rodando, hzBrita, hzAlim, rpm, corrente, carga, ref, hz, estado, sentido, alarme };
      // histórico para a tela de gráfico (como o painel de gráficos: referência é 0 com o motor parado)
      tHist += dt; if (tHist >= .5) { tHist = 0; hist.push({ r: estado === 'operando' ? ref : 0, f: hz, i: corrente, c: carga }); if (hist.length > JAN * 2 + 1) hist.shift(); if (pagina === 2) antesTela = ''; }
      const kAl = [emerg, falha && (alarme || 'falha'), energizado].join();
      if (kAl !== antesAl) {
        const [e0, f0, n0] = antesAl ? antesAl.split(',') : ['false', 'false', 'true'];
        if (String(emerg) !== e0) alarmes.unshift([relogio(), emerg ? 'Emergência acionada' : 'Emergência destravada', emerg]);
        if (String(falha && (alarme || 'falha')) !== f0) alarmes.unshift([relogio(), falha ? 'Falha no U1' + (alarme ? ' — ' + alarme : '') : 'Falha resetada', !!falha]);
        if (String(energizado) !== n0) alarmes.unshift([relogio(), energizado ? 'Painel energizado' : 'Painel sem energia', !energizado]);
        antesAl = kAl; if (alarmes.length > 20) alarmes.length = 20;
      }
      // tela da IHM: no máximo 5 vezes por segundo e só quando algo muda
      tTela += dt;
      if (tTela > .2) { tTela = 0; const k = [pagina, energizado, falha, emerg, estado, sentido, hz.toFixed(1), hzBrita.toFixed(1), hzAlim.toFixed(1), Math.round(rpm), corrente.toFixed(1), Math.round(carga), ref, alarmes.length].join();
        if (k !== antesTela) { antesTela = k; ihm.controle('ligada', energizado ? 1 : 0); ihm.api.marcarTecla(pagina); if (energizado) desenhaTela(ult); } }
      const ap = { apagado: true };
      Object.assign(lcdBrita, energizado ? { apagado: false, principal: hzBrita.toFixed(1), run: hzBrita > .1, barra: hzBrita / 60 } : ap);
      Object.assign(lcdAlim, energizado ? { apagado: false, principal: hzAlim.toFixed(1), run: hzAlim > .1, barra: hzAlim / 60 } : ap);
      inversores.forEach(p => p.objeto.userData.desenhar?.());
      const chave = [energizado, falha, rodando, emerg, hzBrita > .1, hzAlim > .1].join();
      if (chave === antes) return; antes = chave;
      contatores.forEach(p => p.controle('bobina', energizado ? 1 : 0));
      fonte.controle('alimentada', energizado ? 1 : 0);
      clp.controle('run', energizado ? 1 : 0); clp.controle('es', energizado && (rodando || hzAlim > .1) ? 1 : 0);
      [energizado, rodando, falha || emerg].forEach((on, i) => { const m = lampadas[i], u = m.userData; m.emissiveIntensity = on ? 3.2 : .05; m.color.copy(on ? u.cOn : u.cOff); u.hm.opacity = on ? .85 : 0; });
    },
  };
}

// Eletrocalha galvanizada suspensa no forro e eletrodutos cinza-escuro: sobem do teto do painel até a calha,
// correm por ela e descem na vertical até a caixa de ligação de cada motor. Tudo em metros da sala.
export function criarEletrodutos(saidas, motores, { y = 2.75, z = -1.0, forro = 3.2 } = {}) {
  const g = new T.Group(), galv = mat(0xB9C0C6, .75, .35), cond = mat(0x3A3E44, .2, .55), R = .016;
  const tubo = (a, b, r = R, m = cond) => { const d = b.clone().sub(a), o = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 14), m); o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); };
  const curva = (p) => { const o = new T.Mesh(new T.SphereGeometry(R * 1.25, 14, 10), cond); o.position.copy(p); g.add(o); };
  const linha = (pts) => { for (let i = 1; i < pts.length; i++) tubo(pts[i - 1], pts[i]); pts.slice(1, -1).forEach(curva); };
  const box = (w, h, d, x, yy, zz, m = galv) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, yy, zz); o.castShadow = true; g.add(o); };
  const xs = [...saidas.map(p => p.x), ...motores.map(p => p.x)], x0 = Math.min(...xs) - .1, x1 = Math.max(...xs) + .15, L = x1 - x0, cx = (x0 + x1) / 2;
  box(L, .006, .2, cx, y, z); for (const s of [-1, 1]) box(L, .06, .006, cx, y + .03, z + s * .1);   // fundo e abas da calha
  for (let x = x0 + .3; x < x1; x += 1.2) { for (const s of [-1, 1]) tubo(v3(x, y, z + s * .085), v3(x, forro, z + s * .085), .005, galv); box(.03, .02, .24, x, y - .013, z); }   // tirantes e perfilados
  saidas.forEach((p, i) => { linha([p, v3(p.x, y - .006, p.z)]); });                                    // do prensa-cabos do painel até a calha
  motores.forEach((m, i) => {
    const yc = y - .07 - i * .045;                                                                      // cada eletroduto num nível (não se cruzam)
    linha([v3(m.x, y - .006, z), v3(m.x, yc, z), v3(m.x, yc, m.z), v3(m.x, m.y + .05, m.z)]);
    const bu = new T.Mesh(new T.CylinderGeometry(R * 1.5, R * 1.5, .04, 14), mat(0x24272B, .2, .6)); bu.position.set(m.x, m.y + .03, m.z); g.add(bu);   // prensa-cabo/bucha na caixa de ligação
  });
  return g;
}
