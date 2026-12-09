// Esteira de alimentação, esteira de saída, caçamba e pedras em movimento (apenas visual).
// Coordenadas em metros, no mesmo referencial da peça "bancada-correias" (tremonha em x=0,52; z=-0,145).
import * as THREE from 'three';

const mat = (color, roughness = .6, metalness = .2) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const aco = mat(0x56616d), borracha = 0x23262b, amarelo = mat(0xe9b91e, .5), metal = mat(0xb8bdc4, .3, .8);
const G = 4.5;   // gravidade reduzida para a queda ser visível

function texturaCorreia(comprimento) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 16;
  const g = c.getContext('2d'); g.fillStyle = '#25282e'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#4a505a'; g.fillRect(0, 0, 10, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(comprimento / .09, 1);
  return t;
}

function esteira(pai, x0, x1, y, z, larg) {
  const g = new THREE.Group(); pai.add(g);
  const comp = x1 - x0, xm = (x0 + x1) / 2;
  const add = (geo, m, x, yy, zz) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, zz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const tex = texturaCorreia(comp);
  const topo = new THREE.MeshStandardMaterial({ map: tex, roughness: .85 }), lado = mat(borracha, .85, 0);
  add(new THREE.BoxGeometry(comp, .02, larg), [lado, lado, topo, lado, lado, lado], xm, y - .01, z);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(comp, .05, .018), amarelo, xm, y - .012, z + s * (larg / 2 + .012));
  const rolos = [x0, x1].map((x) => {
    const r = new THREE.Group(); r.position.set(x, y - .035, z); g.add(r);
    const cil = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, larg + .06, 18), metal); cil.rotation.x = Math.PI / 2; r.add(cil);
    for (const s of [-1, 1]) { const marca = new THREE.Mesh(new THREE.BoxGeometry(.01, .045, .006), aco); marca.position.z = s * (larg / 2 + .035); r.add(marca); }
    return r;
  });
  // pernas até o chão
  for (const x of [x0 + comp * .35, x1 - .06]) for (const s of [-1, 1]) add(new THREE.BoxGeometry(.03, y - .04, .03), aco, x, (y - .04) / 2, z + s * (larg / 2));
  return {
    // v em m/s; negativo = transporta para -x
    anda(dt, v) { tex.offset.x -= (v * dt) / .09; rolos.forEach((r) => { r.rotation.z -= (v * dt) / .032; }); },
  };
}

function pedras(pai, n, raio, cor) {
  const geo = new THREE.DodecahedronGeometry(raio, 0);
  const m = new THREE.InstancedMesh(geo, mat(cor, .92, .02), n);
  m.frustumCulled = false; m.castShadow = true; pai.add(m);
  const vivos = [], livres = [...Array(n).keys()], o = new THREE.Object3D();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < n; i++) m.setMatrixAt(i, zero);
  return {
    nova(p) { if (!livres.length) return; vivos.push({ id: livres.pop(), s: .7 + Math.random() * .6, rx: Math.random() * 6, ry: Math.random() * 6, vx: 0, vy: 0, ...p }); },
    passo(fn) {
      for (let k = vivos.length - 1; k >= 0; k--) {
        const p = vivos[k];
        if (fn(p) === false) { m.setMatrixAt(p.id, zero); livres.push(p.id); vivos.splice(k, 1); continue; }
        o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx, p.ry, 0); o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(p.id, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

export function criarMaterial(pai) {
  const g = new THREE.Group(); pai.add(g);
  // mesma ampliação do motor e do triturador (ver modelo da bancada); PISO = altura do chão nestas coordenadas
  const AMP = 1.3, desce = 0.45 - AMP * 0.64, PISO = -desce / AMP;
  g.scale.setScalar(AMP); g.position.y = desce;
  const ENTRADA = { x0: .72, x1: 2.35, y: 1.86, z: -.145 };
  const SAIDA = { x0: .93, x1: 2.45, y: .62, z: -.12 };
  const alim = esteira(g, ENTRADA.x0, ENTRADA.x1, ENTRADA.y, ENTRADA.z, .3);
  const desc = esteira(g, SAIDA.x0, SAIDA.x1, SAIDA.y, SAIDA.z, .32);

  // moega no início da esteira de alimentação
  const moega = new THREE.Mesh(new THREE.CylinderGeometry(.17, .08, .17, 4, 1, true), new THREE.MeshStandardMaterial({ color: 0x85939f, side: THREE.DoubleSide, roughness: .5 }));
  moega.rotation.y = Math.PI / 4; moega.position.set(ENTRADA.x1 - .13, 2.0, ENTRADA.z); g.add(moega);

  // caçamba de destino
  const CX = 2.68;
  const parede = (w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), amarelo); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };
  parede(.42, .02, .42, CX, PISO + .01, SAIDA.z);
  for (const s of [-1, 1]) { parede(.02, .16, .42, CX + s * .2, PISO + .09, SAIDA.z); parede(.42, .16, .02, CX, PISO + .09, SAIDA.z + s * .2); }
  const monte = new THREE.Mesh(new THREE.ConeGeometry(.19, .15, 14, 3), mat(0x8f877b, .95, 0));
  monte.position.set(CX, PISO + .02, SAIDA.z); monte.scale.set(1, .01, 1); g.add(monte);

  const brutas = pedras(g, 90, .028, 0x9c958a);
  const britadas = pedras(g, 260, .012, 0xa8a093);
  let fila = 0;   // pedras grandes a soltar de uma só vez
  let acEntra = 0, acSai = 0, interno = 0, sobra = 0, noMonte = 0;

  return {
    soltarPedraGrande(n = 1) { fila += n; },
    // devolve os tamanhos das pedras que entraram na tremonha neste quadro
    // alimentando: triturador girando e sem travamento; vel: 0..1 da rotação nominal; carga: 0..1,1
    atualiza(dt, { alimentando, vel, carga }) {
      dt = Math.min(dt, .05);
      const entraram = [];
      // esteiras: a de saída continua alguns segundos para esvaziar
      if (alimentando) sobra = 4; else sobra = Math.max(0, sobra - dt);
      const vE = alimentando ? .28 : 0, vS = sobra > 0 ? .4 : 0;
      alim.anda(dt, -vE); desc.anda(dt, vS);

      if (alimentando) {
        acEntra += dt * (1 + 9 * carga);
        while (acEntra >= 1) {
          acEntra -= 1;
          brutas.nova({ x: ENTRADA.x1 - .13 + (Math.random() - .5) * .08, y: ENTRADA.y + .025, z: ENTRADA.z + (Math.random() - .5) * .13, fase: 0 });
        }
      }
      if (!alimentando) fila = 0;   // parado ou travado: não há como soltar
      // todas juntas, num monte: chegam à tremonha praticamente ao mesmo tempo e somam o esforço
      for (let k = 0; k < fila; k++) {
        const coluna = k % 4;   // 2 x 2 por camada
        brutas.nova({ x: 1.0 + (coluna % 2) * .1 + (Math.random() - .5) * .02, y: ENTRADA.y + .06 + Math.floor(k / 4) * .11, z: ENTRADA.z + (coluna < 2 ? -.065 : .065), s: 2.8, tam: 4, fase: 0 });
      }
      fila = 0;
      brutas.passo((p) => {
        if (p.fase === 0) {
          p.x -= vE * dt;
          if (p.x <= ENTRADA.x0) { p.fase = 1; p.vx = -.28; }
        } else {
          p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rx += dt * 7;
          if (p.y < 1.52) { interno++; entraram.push(p.tam ?? p.s ** 3); return false; }   // entrou na tremonha
        }
        return true;
      });

      // britagem: o que entrou sai em pedaços menores, mais rápido quanto maior a rotação
      if (alimentando && interno > 0) {
        acSai += dt * (3 + 27 * carga) * Math.min(1, vel);
        while (acSai >= 1 && interno > 0) {
          acSai -= 1; interno -= .34;
          britadas.nova({ x: .97, y: .74, z: SAIDA.z + (Math.random() - .5) * .15, vx: .12 + Math.random() * .14, fase: 0 });
        }
      }
      britadas.passo((p) => {
        if (p.fase === 0) {                    // cai da calha na esteira
          p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y <= SAIDA.y + .01) { p.y = SAIDA.y + .01; p.fase = 1; }
        } else if (p.fase === 1) {             // transportada
          p.x += vS * dt;
          if (p.x >= SAIDA.x1) { p.fase = 2; p.vx = .34; p.vy = 0; }
        } else {                               // cai na caçamba
          p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rx += dt * 8;
          if (p.y < PISO + .03 + .13 * Math.min(1, noMonte / 600)) { noMonte++; return false; }
        }
        return true;
      });
      if (noMonte > 900) noMonte = 0;          // caçamba trocada
      const h = Math.max(.01, Math.min(1, noMonte / 600));
      monte.scale.y = h; monte.position.y = PISO + .02 + .075 * h;
      return entraram;
    },
  };
}
