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
  for (const z of [Z0, Z1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .54, 20).rotateZ(Math.PI / 2), cinza); r.position.set(MX, yNa(z) - .06, z); g.add(r); }
  // pés (as duas últimas colunas ficam fora da moega)
  for (const z of [Z0 + .1, (Z0 + Z1) / 2 - .3]) for (const s of [-1, 1]) caixa(.05, yNa(z) - .1, .05, azul, MX + s * .31, (yNa(z) - .1) / 2, z);
  // motorredutor no início da esteira
  // redutor no eixo do tambor e motor WEG deitado para trás (−Z), apoiado num console
  {
    const azulM = new THREE.MeshStandardMaterial({ color: 0x1E4FA0, metalness: .4, roughness: .4 });
    const preto = new THREE.MeshStandardMaterial({ color: 0x1A1B1C, metalness: .4, roughness: .55 });
    const mr = new THREE.Group(); mr.position.set(MX + .39, yNa(Z0) - .06, Z0); g.add(mr);
    const peca = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; mr.add(o); return o; };
    peca(new THREE.CylinderGeometry(.022, .022, .14, 12).rotateZ(Math.PI / 2), cinza, -.06, 0, 0);          // ponta de eixo
    peca(new THREE.BoxGeometry(.11, .17, .17), azulM, 0, -.005, 0);                                        // redutor
    peca(new THREE.CylinderGeometry(.068, .068, .24, 28).rotateX(Math.PI / 2), azulM, 0, -.01, -.21);     // motor
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const o = peca(new THREE.BoxGeometry(.006, .012, .2), azulM, Math.sin(a) * .072, -.01 + Math.cos(a) * .072, -.22); o.rotation.z = -a; }   // aletas
    peca(new THREE.CylinderGeometry(.072, .07, .06, 28).rotateX(Math.PI / 2), preto, 0, -.01, -.36);      // tampa do ventilador
    peca(new THREE.BoxGeometry(.09, .05, .1), azulM, 0, .08, -.22);                                         // caixa de ligação
    const yb = -(yNa(Z0) - .06);                                                                            // chão no referencial do grupo
    peca(new THREE.BoxGeometry(.05, yNa(Z0) - .2, .05), azul, 0, (yb + -.14) / 2, -.22);                    // coluna do console até o chão
    peca(new THREE.BoxGeometry(.14, .025, .4), azul, 0, -.15, -.18);                                         // console
  }
  // bica de despejo sobre a moega
  caixa(.5, .01, .3, amarelo, MX, Y1 - .07, Z1 + .2, .5);
  for (const s of [-1, 1]) caixa(.01, .14, .3, amarelo, MX + s * .25, Y1 - .02, Z1 + .2, .5);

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
    // devolve os tamanhos das pedras que entraram na moega neste quadro
    atualiza(dt, { alimentando, carga }) {
      dt = Math.min(dt, .05);
      const v = alimentando ? .45 : 0;
      lona.offset.y -= v * dt / .2;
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
          if (p.z >= Z1) { p.fase = 1; p.vz = v * Math.cos(ang) || .3; p.vy = 0; }
        } else {                                     // cai na moega
          p.vy -= G * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz *= .97; p.rx += dt * 7;
          if (p.y < YENTRA) { entraram.push(p.tam ?? p.s ** 3); p.livre = true; p.o.visible = false; continue; }
        }
        p.o.position.set(p.x, p.y, p.z); p.o.rotation.set(p.rx, p.rx * .7, 0);
      }
      return entraram;
    },
  };
}
