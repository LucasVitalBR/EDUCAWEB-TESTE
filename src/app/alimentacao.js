// Alimentação do britador: esteira que chega por trás (−Z) e despeja pedras na moega.
// Coordenadas em metros, no referencial da peça "triturador-de-pedra" (moega: topo y=1,79; x 0,22..1,2; z ±0,47).
import * as THREE from 'three';

const G = 9.8;
const MX = 0.75;                      // linha da esteira (x), sobre o centro da moega
const Z0 = -1.75, Z1 = -0.25;         // início (carga) e fim (despejo) da esteira
const Y0 = 1.6, Y1 = 2.1;             // alturas da lona no início e no fim
const YENTRA = 1.70;                  // abaixo disso a pedra já está dentro da moega

function texturaLona(L) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#1B1C1D'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = '#2E3032'; x.lineWidth = 6; x.beginPath(); x.moveTo(4, 10); x.lineTo(32, 40); x.lineTo(60, 10); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, L / 0.2);
  return t;
}

export function criarAlimentacao(pai) {
  const g = new THREE.Group(); pai.add(g);
  const azul = new THREE.MeshStandardMaterial({ color: 0x1D3F7A, metalness: .45, roughness: .42 });
  const cinza = new THREE.MeshStandardMaterial({ color: 0x7C8288, metalness: .6, roughness: .45 });
  const amarelo = new THREE.MeshStandardMaterial({ color: 0xF2B300, metalness: .3, roughness: .48 });
  const pedraMat = new THREE.MeshStandardMaterial({ color: 0x8A8378, metalness: .05, roughness: .95 });
  const caixa = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); return o; };

  // esteira inclinada ao longo de Z
  const L = Math.hypot(Z1 - Z0, Y1 - Y0), ang = Math.atan2(Y1 - Y0, Z1 - Z0);
  const yNa = (z) => Y0 + (z - Z0) * Math.tan(ang);
  const lona = texturaLona(L);
  const lonaMat = new THREE.MeshStandardMaterial({ map: lona, roughness: .85, metalness: .02 });
  const zm = (Z0 + Z1) / 2, ym = (Y0 + Y1) / 2;
  caixa(.5, .01, L, lonaMat, MX, ym - .005, zm, -ang);
  caixa(.5, .01, L, lonaMat, MX, ym - .115, zm, -ang);
  for (const s of [-1, 1]) caixa(.03, .08, L + .16, azul, MX + s * .29, ym - .06, zm, -ang);          // longarinas
  for (const s of [-1, 1]) caixa(.016, .08, .9, cinza, MX + s * .23, yNa(Z0 + .55) + .04, Z0 + .55, -ang);   // guias de borracha
  // tambores com a correia dando a volta neles, eixos e mancais nas longarinas
  const borracha = new THREE.MeshStandardMaterial({ color: 0x1B1C1D, roughness: .85, metalness: .02 });
  const cil = (r, l, m, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 24).rotateZ(Math.PI / 2), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  for (const z of [Z0, Z1]) {
    const y = yNa(z) - .06;
    cil(.06, .5, borracha, MX, y, z);              // correia envolvendo o tambor
    cil(.055, .54, cinza, MX, y, z);               // tambor (aparece nas pontas)
    cil(.018, z === Z0 ? .82 : .7, cinza, MX, y, z);   // eixo (no pé entra no redutor)
    for (const s of [-1, 1]) caixa(.05, .07, .09, azul, MX + s * .325, y, z);   // mancais
  }
  // pés: no pé da esteira, no meio e na cabeça (ao lado da moega, fora do volante), com travessas e mãos-francesas
  const pes = [Z0 + .1, (Z0 + Z1) / 2 - .3, -.8];
  for (const z of pes) {
    const yt = yNa(z) - .1;
    for (const s of [-1, 1]) { caixa(.05, yt, .05, azul, MX + s * .31, yt / 2, z); caixa(.12, .012, .12, azul, MX + s * .31, .006, z); }
    caixa(.62, .04, .04, azul, MX, yt * .45, z);                                                     // travessa
  }
  for (const s of [-1, 1]) {   // mão-francesa entre os pés do meio e da cabeça
    const za = pes[1], zb = pes[2], ya = .25, yb = yNa(zb) - .14, d = Math.hypot(zb - za, yb - ya);
    caixa(.03, .03, d, azul, MX + s * .31, (ya + yb) / 2, (za + zb) / 2, -Math.atan2(yb - ya, zb - za));
  }
  // motorredutor de coroa e sem-fim (peça "motoredutor" da biblioteca) com o eixo oco no eixo do tambor do pé;
  // o motor fica ao longo da esteira, por fora da longarina, e um braço de torção trava a caixa na estrutura
  const mr = window.Biblioteca.criar('motoredutor'); mr.objeto.name = 'motoredutor';
  { const yT = yNa(Z0) - .06;
    mr.objeto.position.set(MX + .43, yT - .07, Z0); mr.objeto.rotation.y = -Math.PI / 2; g.add(mr.objeto);
    caixa(.12, .02, .02, azul, MX + .385, yT - .05, Z0 + .075);                                      // braço de torção: da caixa…
    caixa(.03, .05, .02, azul, MX + .33, yT - .03, Z0 + .075); }                                     // …até a longarina
  let velMr = 0;
  // bica de descarga: começa logo abaixo do tambor da cabeça, presa nas longarinas, e desce até dentro da moega
  const B0 = [Z1 + .02, Y1 - .13], B1 = [Z1 + .34, 1.8];   // ~30°: a pedra vence o atrito e escorrega
  const angB = Math.atan2(B0[1] - B1[1], B1[0] - B0[0]), LB = Math.hypot(B1[0] - B0[0], B1[1] - B0[1]);
  const yBica = (z) => B0[1] - (z - B0[0]) * Math.tan(angB);
  const bm = [(B0[0] + B1[0]) / 2, (B0[1] + B1[1]) / 2];
  caixa(.48, .012, LB, amarelo, MX, bm[1], bm[0], angB);                                               // chapa do fundo
  for (const s of [-1, 1]) {
    caixa(.012, .14, LB, amarelo, MX + s * .245, bm[1] + .065, bm[0], angB);                           // abas laterais
    caixa(.03, .03, .16, azul, MX + s * .27, Y1 - .1, Z1 - .02);                                       // orelhas presas na longarina
  }

  // pedras (reaproveitadas em um conjunto fixo)
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const lista = [];
  for (let i = 0; i < 70; i++) {
    const o = new THREE.Mesh(geo, pedraMat); o.castShadow = true; o.visible = false; g.add(o);
    lista.push({ o, livre: true });
  }
  const nova = (p) => {
    const it = lista.find((q) => q.livre); if (!it) return;
    Object.assign(it, { livre: false, vy: 0, vz: 0, rx: Math.random() * 3, fase: 0, s: 1, tam: 1 }, p);
    it.o.scale.setScalar(.055 * it.s); it.o.visible = true;
  };

  let fila = 0, acEntra = 0;
  return {
    soltarPedraGrande(n = 1) { fila += n; },
    velMotor: () => velMr,                       // 0..1: rotação do motorredutor (para o inversor U3 do painel)
    // devolve os tamanhos das pedras que entraram na moega neste quadro
    atualiza(dt, { alimentando, carga }) {
      dt = Math.min(dt, .05);
      const v = alimentando ? .45 : 0;
      lona.offset.y -= v * dt / .2;
      velMr += ((alimentando ? 1 : 0) - velMr) * Math.min(1, dt * 1.5); mr.controle('vel', velMr); mr.animar(dt);
      const entraram = [];
      if (alimentando) {
        acEntra += dt * (1 + 9 * carga);
        while (acEntra >= 1) { acEntra -= 1; nova({ x: MX + (Math.random() - .5) * .3, z: Z0 + .3 + Math.random() * .2 }); }
      }
      if (!alimentando) fila = 0;     // parado ou travado: não há como soltar
      // pedras grandes, todas juntas, chegam à moega praticamente ao mesmo tempo e somam o esforço
      for (let k = 0; k < fila; k++) nova({ x: MX + (k % 2 - .5) * .2, z: Z1 - .25 - Math.floor(k / 2) * .3, s: 2.8, tam: 4 });
      fila = 0;
      for (const p of lista) {
        if (p.livre) continue;
        const r = .055 * p.s;
        if (p.fase === 0) {                          // transportada
          p.z += v * Math.cos(ang) * dt; p.y = yNa(p.z) + r * .8;
          if (p.z >= Z1) { p.fase = 1; p.vz = v * Math.cos(ang) || .1; p.vy = v * Math.sin(ang); }
        } else if (p.fase === 1) {                   // voa da cabeça até a bica
          p.vy -= G * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 4;
          if (p.z > B0[0] && p.y - r * .8 <= yBica(p.z)) { p.fase = 2; p.u = p.vz * Math.cos(angB) + Math.max(0, -p.vy) * Math.sin(angB) * .4; }
        } else if (p.fase === 2) {                   // escorrega na bica (gravidade menos atrito)
          p.u = Math.max(.05, p.u + G * (Math.sin(angB) - .3 * Math.cos(angB)) * dt);
          p.z += p.u * Math.cos(angB) * dt; p.y = yBica(p.z) + r * .8; p.rx += p.u * dt / r;
          if (p.z >= B1[0]) { p.fase = 3; p.vz = p.u * Math.cos(angB); p.vy = -p.u * Math.sin(angB); }
        } else {                                     // cai da ponta da bica para dentro da moega
          p.vy -= G * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 6;
          if (p.y < YENTRA) { entraram.push(p.tam ?? p.s ** 3); p.livre = true; p.o.visible = false; continue; }
        }
        p.o.position.set(p.x, p.y, p.z); p.o.rotation.set(p.rx, p.rx * .7, 0);
      }
      return entraram;
    },
  };
}
