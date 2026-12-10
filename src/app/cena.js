// Cena 3D: britador de mandíbulas acionado por motor WEG e correias (peça da biblioteca de assets).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { criarPeca } from './assets.js';
import { criarAlimentacao } from './alimentacao.js';
import { criarSala, animarSala } from './sala.js';

export function criarCena(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = .5;
  scene.background = new THREE.Color(0xe9edf1);
  const camera = new THREE.PerspectiveCamera(34, 1, .5, 300);
  const ctl = new OrbitControls(camera, canvas);
  // limites para a câmera não sair do laboratório
  ctl.enableDamping = true; ctl.minDistance = 4.5; ctl.maxDistance = 20;   // 20 unidades ≈ 4,5 m: a câmera não passa das paredes
  ctl.minPolarAngle = Math.PI * .3; ctl.maxPolarAngle = Math.PI * .49; ctl.minAzimuthAngle = -.8; ctl.maxAzimuthAngle = .8;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9690, .75));
  const sol = new THREE.DirectionalLight(0xfff8f0, 1.25);
  sol.position.set(8, 24, 14); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0005;
  Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, far: 80 }); scene.add(sol);

  const ESC = 4.4;             // unidades da cena por metro (sala)
  const AMPLIA = .72;          // britador menor que o PE-400×600 de referência, para caber folgado na sala
  const sala = criarSala(); sala.scale.setScalar(ESC); scene.add(sala);

  const peca = criarPeca('triturador-de-pedra');
  const conjunto = new THREE.Group(); conjunto.scale.setScalar(ESC * AMPLIA); conjunto.add(peca.objeto); scene.add(conjunto);

  const material = criarAlimentacao(peca.objeto);   // esteira de alimentação e pedras que entram na moega

  // enquadramento pelo tamanho real do conjunto
  conjunto.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(conjunto);
  conjunto.position.x = -(caixa.min.x + caixa.max.x) / 2;
  const centro = caixa.getCenter(new THREE.Vector3()), tam = caixa.getSize(new THREE.Vector3());
  centro.x = 0;
  ctl.target.copy(centro);
  let enquadrado = false;
  function enquadra() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = Math.max(tam.y / 2 / t, tam.x / 2 / (t * camera.aspect)) * 1.02 + tam.z / 2;
    camera.position.copy(centro).add(new THREE.Vector3(-.26, .27, 1).normalize().multiplyScalar(Math.min(d, ctl.maxDistance)));
    ctl.update();
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (!enquadrado) { enquadra(); enquadrado = true; }
    }
  }

  // vistas do menu (como as da bancada de nível): alvo em metros no referencial da peça, direção e distância (m)
  const VISTAS = {
    motor: { p: [-.7, .85, .05], dir: [-.95, .35, 1], d: 2.4 },
    correias: { p: [-.15, 1.0, .56], dir: [-.05, .2, 1], d: 2.6 },
    triturador: { p: [.55, 1.1, 0], dir: [.25, .4, 1], d: 3.6 },
    esteira: { p: [2.3, .6, 0], dir: [.4, .45, 1], d: 3.2 },
  };
  let anim = null;
  function vista(nome) {
    const v = VISTAS[nome];
    let alvo, pos;
    if (!v) {   // vista geral
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const d = Math.max(tam.y / 2 / t, tam.x / 2 / (t * camera.aspect)) * 1.02 + tam.z / 2;
      alvo = centro.clone(); pos = centro.clone().add(new THREE.Vector3(-.26, .27, 1).normalize().multiplyScalar(Math.min(d, ctl.maxDistance)));
    } else {
      alvo = conjunto.localToWorld(new THREE.Vector3(...v.p));
      pos = alvo.clone().add(new THREE.Vector3(...v.dir).normalize().multiplyScalar(Math.max(ctl.minDistance + .5, v.d * ESC * AMPLIA)));
    }
    anim = { t: 0, p0: camera.position.clone(), a0: ctl.target.clone(), p1: pos, a1: alvo };
  }
  function passoVista(dt) {
    if (!anim) return;
    anim.t = Math.min(1, anim.t + dt / .9);
    const k = anim.t < .5 ? 2 * anim.t * anim.t : 1 - Math.pow(-2 * anim.t + 2, 2) / 2;
    camera.position.lerpVectors(anim.p0, anim.p1, k); ctl.target.lerpVectors(anim.a0, anim.a1, k);
    if (anim.t >= 1) anim = null;
  }
  canvas.addEventListener('pointerdown', () => { anim = null; });

  let tempo = 0;
  return {
    vista,
    soltarPedraGrande: (n) => material.soltarPedraGrande(n),
    // wm: rad/s mecânico do motor; carga 0..1; vib: 0..1 (travamento)
    atualiza(dt, wm, carga, vib) {
      resize();
      tempo += dt; animarSala(tempo);
      peca.controle('vel', Math.min(1.2, Math.abs(wm) / 185));   // 1 = rotação nominal (mostrada em câmera lenta)
      peca.animar(dt);
      const entraram = material.atualiza(dt, { alimentando: Math.abs(wm) > 15 && !vib, vel: Math.abs(wm) / 185, carga });
      const sh = ((carga > .05 ? carga * .006 : 0) * Math.min(1, Math.abs(wm) / 20) + vib * .04) / (ESC * AMPLIA);
      peca.objeto.position.set((Math.random() - .5) * sh, 0, (Math.random() - .5) * sh);
      passoVista(dt); ctl.update(); renderer.render(scene, camera);
      return entraram;
    },
  };
}
