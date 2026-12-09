// CFW500 3D (peça da biblioteca) com LCD vivo e teclas clicáveis sobre a frente.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { criarPeca } from './assets.js';

// regiões das teclas em pixels do recorte da IHM do modelo (850 x 1100)
const TECLAS = [
  { k: 'back', r: [70, 640, 270, 800] }, { k: 'menu', r: [607, 598, 803, 752] },
  { k: 'up', r: [315, 640, 559, 752] }, { k: 'down', r: [315, 780, 559, 902] },
  { k: 'dir', c: [160, 893, 78] }, { k: 'locrem', c: [278, 1003, 74] }, { k: 'jog', c: [443, 1030, 76] },
  { k: 'stop', c: [600, 972, 76] }, { k: 'start', c: [722, 845, 76] },
];
const dentro = (t, x, y) => t.c ? Math.hypot(x - t.c[0], y - t.c[1]) <= t.c[2] : x >= t.r[0] && x <= t.r[2] && y >= t.r[1] && y <= t.r[3];

export function criarInversor3D(canvas, aoPressionar) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555560, 0.9));
  const sol = new THREE.DirectionalLight(0xffffff, 1.2); sol.position.set(0.6, 0.8, 1.2); scene.add(sol);

  const peca = criarPeca('inversor-de-frequencia-weg');
  scene.add(peca.objeto);
  const { tampa, io, ihm, desenhar: redesenharLcd, largura, frente: fz } = peca.objeto.userData;
  const caixa = new THREE.Box3().setFromObject(peca.objeto);
  const centro = caixa.getCenter(new THREE.Vector3()), tam = caixa.getSize(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 10);

  // tampa dos bornes com dobradiça à esquerda; os bornes só aparecem com ela aberta
  const dobradica = new THREE.Group(); dobradica.position.set(-largura / 2, 0, fz); tampa.parent.add(dobradica);
  tampa.position.set(largura / 2, 0, -fz); dobradica.add(tampa);
  io.visible = false;
  let aberta = false, anim = 0, clicouBornes = () => {};
  function porta(abrir, fim) {
    aberta = abrir; cancelAnimationFrame(anim);
    const de = dobradica.rotation.y, para = abrir ? -1.85 : 0, t0 = performance.now();
    if (abrir) io.visible = true;
    const passo = (agora) => {
      const k = Math.min(1, Math.max(0, (agora - t0) / 700));
      dobradica.rotation.y = de + (para - de) * k * k * (3 - 2 * k); desenha();
      if (k < 1) anim = requestAnimationFrame(passo);
      else { io.visible = abrir; desenha(); fim?.(); }
    };
    anim = requestAnimationFrame(passo);
  }

  let ultima = '';
  const ray = new THREE.Raycaster(), p = new THREE.Vector2();
  let perto = false, aproximar = () => {};
  function acerto(ev) {
    const b = canvas.getBoundingClientRect();
    p.set(((ev.clientX - b.left) / b.width) * 2 - 1, -((ev.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    return ray.intersectObject(peca.objeto, true).find((h) => h.object.visible && h.object.parent.visible);
  }
  function tecla(ev) {
    const hit = acerto(ev);
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) {
      if (o === tampa) return 'tampa';
      if (o === io) return 'bornes';
    }
    // o display fica à frente da IHM: usa a interseção com a placa das teclas
    const t = ray.intersectObject(ihm, false)[0];
    if (!t) return null;
    const x = t.uv.x * 850 + 10, y = (1 - t.uv.y) * 1100 + 10;
    return TECLAS.find((k) => dentro(k, x, y))?.k ?? null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    const k = tecla(e);
    if (k === 'tampa') porta(!aberta);
    else if (k === 'bornes') clicouBornes();
    else if (k) {
      aoPressionar(k);
      if (k === 'jog') {   // JOG atua só enquanto a tecla está pressionada
        const solta = () => { for (const ev of ['pointerup', 'pointercancel', 'blur']) removeEventListener(ev, solta); aoPressionar('jogSolta'); };
        for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, solta);
      }
    } else if (!perto && acerto(e)) aproximar();   // clique no display ou na carcaça aproxima
  });
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = tecla(e) ? 'pointer' : (!perto && acerto(e) ? 'zoom-in' : 'default'); });

  const ANGULO = 0.14;   // vista fixa, levemente de lado para manter o volume
  function desenha() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    if (perto) {   // de frente, enquadrando só a IHM
      const b = new THREE.Box3().setFromObject(ihm), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
      const dz = Math.max(s.y / 2 / t, s.x / 2 / (t * camera.aspect)) * 1.08;
      camera.position.set(c.x, c.y, b.max.z + dz); camera.lookAt(c);
      renderer.render(scene, camera); return;
    }
    const largura3q = tam.x * 0.99 + tam.z * 0.14;
    const d = Math.max(tam.y / 2 / t, largura3q / 2 / (t * camera.aspect)) * 1.01;
    camera.position.set(centro.x + d * Math.sin(ANGULO), centro.y + d * 0.05, centro.z + d * Math.cos(ANGULO) + tam.z / 2);
    camera.lookAt(centro.x, centro.y, centro.z);
    renderer.render(scene, camera);
  }
  // retrato do modelo para a tela de potência
  function foto() {
    const tampaY = dobradica.rotation.y, io0 = io.visible;
    const cam = new THREE.PerspectiveCamera(24, 0.55, 0.01, 10), t = Math.tan(THREE.MathUtils.degToRad(12));
    const d = tam.y / 2 / t * 1.08;
    cam.position.set(centro.x + d * Math.sin(0.35), centro.y + d * 0.08, centro.z + d * Math.cos(0.35) + tam.z / 2); cam.lookAt(centro);
    dobradica.rotation.y = 0; io.visible = false;
    renderer.setSize(330, 600, false); renderer.render(scene, cam);
    const url = canvas.toDataURL('image/png');
    dobradica.rotation.y = tampaY; io.visible = io0; desenha();
    return url;
  }

  // vista de frente do módulo de E/S, na mesma escala em pixels usada pela tela de ligações
  function fotoBornes(larg = 1115, alt = 1030) {
    const EP = 0.0000632, x0 = (0 - 560) * EP, x1 = (larg - 560) * EP, y0 = 0.0822 + 15 * EP, y1 = 0.0822 - (alt - 15) * EP;
    const cam = new THREE.OrthographicCamera(x0, x1, y0, y1, 0.01, 2); cam.position.set(0, 0, 1);
    const io0 = io.visible, t0 = tampa.visible, pr = renderer.getPixelRatio();
    io.visible = true; tampa.visible = false;
    renderer.setPixelRatio(1); renderer.setSize(larg, alt, false); renderer.render(scene, cam);
    const url = canvas.toDataURL('image/png');
    io.visible = io0; tampa.visible = t0; renderer.setPixelRatio(pr); desenha();
    return url;
  }

  return {
    fotoBornes,
    desenha,
    foto,
    porta,
    aoAproximar: (f) => { aproximar = f; },
    perto(v) { perto = v; desenha(); },
    aoClicarBornes: (f) => { clicouBornes = f; },
    teclaEm: (x, y) => tecla({ clientX: x, clientY: y }),
    // e: campos do display (ver HMI.display) + run, rem, sentido
    lcd(e) {
      const chave = JSON.stringify(e);
      if (chave === ultima) return false;
      ultima = chave; window.__lcd = e; redesenharLcd(); return true;
    },
  };
}
