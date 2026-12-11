// Cena 3D: britador de mandíbulas acionado por motor WEG e correias (peça da biblioteca de assets).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { criarPeca } from './assets.js';
import { criarAlimentacao } from './alimentacao.js';
import { criarSala, animarSala } from './sala.js';
import { criarPainel, criarEletrodutos } from './painel.js';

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
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 300);
  const ctl = new OrbitControls(camera, canvas);
  // câmera livre como na bancada de nível: gira 360°, aproxima até 0,35 m, afasta até 7,5 m e arrasta (botão direito);
  // clampCam() só impede de sair da sala ou entrar nos móveis e no britador
  ctl.enableDamping = true; ctl.screenSpacePanning = true; ctl.maxPolarAngle = Math.PI * .495;
  ctl.zoomToCursor = true; ctl.zoomSpeed = 1.4;   // a roda aproxima do ponto apontado pelo mouse

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9690, .75));
  const sol = new THREE.DirectionalLight(0xfff8f0, 1.25);
  sol.position.set(8, 24, 14); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0005;
  Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, far: 80 }); scene.add(sol);

  const ESC = 4.4;             // unidades da cena por metro (sala)
  const AMPLIA = .72;          // britador menor que o PE-400×600 de referência, para caber folgado na sala
  const sala = criarSala(); sala.scale.setScalar(ESC); scene.add(sala);
  ctl.minDistance = .35 * ESC; ctl.maxDistance = 7.5 * ESC;
  const D_GERAL = 4.5 * ESC;   // distância da vista geral (cabe na sala)

  const peca = criarPeca('triturador-de-pedra');
  const conjunto = new THREE.Group(); conjunto.scale.setScalar(ESC * AMPLIA); conjunto.add(peca.objeto); scene.add(conjunto);

  const material = criarAlimentacao(peca.objeto);

  // painel de acionamentos na parede do fundo: um inversor por motor, disjuntores, contatores e CLP
  const painel = criarPainel(); painel.objeto.position.set(-5, 0, -1.0); painel.objeto.rotation.y = Math.PI / 2; sala.add(painel.objeto);   // parede esquerda, entre a bancada e os armários   // esteira de alimentação e pedras que entram na moega

  // enquadramento pelo tamanho real do conjunto
  conjunto.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(conjunto);
  conjunto.position.x = -(caixa.min.x + caixa.max.x) / 2;
  const centro = caixa.getCenter(new THREE.Vector3()), tam = caixa.getSize(new THREE.Vector3());
  centro.x = 0;

  // eletrodutos do painel até a caixa de ligação de cada motor (britador, esteira de brita, alimentação)
  { conjunto.updateMatrixWorld(true); painel.objeto.updateMatrixWorld(true);
    const naSala = (o, x, y, z) => o.localToWorld(new THREE.Vector3(x, y, z)).divideScalar(ESC);
    const mr = []; conjunto.traverse(o => { if (o.name === 'motoredutor') mr.push(naSala(o, .22, .26, 0)); });
    mr.sort((a, b) => b.x - a.x);                                     // esteira de brita (+X) e alimentação
    const motores = [naSala(peca.objeto, -.65, 1.22, .19), ...mr];
    const saidas = painel.saidas.map(p => painel.objeto.localToWorld(p.clone()).divideScalar(ESC));
    sala.add(criarEletrodutos(saidas, motores)); }
  ctl.target.copy(centro);
  let enquadrado = false;
  function enquadra() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = Math.max(tam.y / 2 / t, tam.x / 2 / (t * camera.aspect)) * 1.02 + tam.z / 2;
    camera.position.copy(centro).add(new THREE.Vector3(-.26, .27, 1).normalize().multiplyScalar(Math.min(d, D_GERAL)));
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
    if (nome === 'ihmpainel') {   // tela da IHM da porta, de perto (fecha a porta)
      painel.abrir(false); [alvo, pos] = painel.focoIHM(.62);
    } else if (nome === 'painel') {   // painel de acionamentos na parede: de frente, um pouco de cima
      painel.objeto.updateMatrixWorld(true);
      alvo = painel.objeto.localToWorld(new THREE.Vector3(0, 1.3, .2));
      const frente = painel.objeto.localToWorld(new THREE.Vector3(.12, 1.55, 1.2)).sub(alvo).normalize();
      pos = alvo.clone().add(frente.multiplyScalar(3.3 * ESC));
    } else if (!v) {   // vista geral
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const d = Math.max(tam.y / 2 / t, tam.x / 2 / (t * camera.aspect)) * 1.02 + tam.z / 2;
      alvo = centro.clone(); pos = centro.clone().add(new THREE.Vector3(-.26, .27, 1).normalize().multiplyScalar(Math.min(d, D_GERAL)));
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
  // clique no painel de acionamentos (porta, LIGA, DESLIGA, EMERGÊNCIA): só conta se o mouse quase não andou
  { const ray = new THREE.Raycaster(), p = new THREE.Vector2(); let ini = null;
    const acerta = (e) => { const r = canvas.getBoundingClientRect(); p.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(p, camera); return ray.intersectObject(painel.objeto, true).find(h => h.object.visible); };
    canvas.addEventListener('pointerdown', (e) => { ini = e.button === 0 ? [e.clientX, e.clientY] : null; });
    canvas.addEventListener('pointerup', (e) => { if (!ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 5) return; ini = null; const h = acerta(e); if (h) painel.clique(h); });
    let tMov = 0;
    canvas.addEventListener('pointermove', (e) => { if (e.buttons || performance.now() - tMov < 80) return; tMov = performance.now(); let o = acerta(e)?.object; while (o && !o.userData.acao) o = o.parent; canvas.style.cursor = o ? 'pointer' : ''; }); }
  ctl.addEventListener('start', () => { anim = null; });

  // limites da câmera (em metros da sala, como no clampCam da bancada de nível)
  const SALA = { x0: -4.82, x1: 4.82, z0: -3.85, z1: 4.82, y0: .25, y1: 3.0 };
  const MOVEIS = [   // [x0, x1, z0, z1, topo]: bancada real, armários, bancada SOMA, guarda-roupas, cone
    [-4.12, -2.48, -4.0, -3.05, 2.15], [1.98, 4.22, -4.0, -3.33, 1.8], [3.88, 4.62, -2.88, -1.72, 1.75],
    [4.38, 5.0, -1.25, 5.0, 3.2], [-5.0, -4.38, 0.95, 5.0, 3.2], [-2.55, -2.15, -3.6, -3.2, 0.7],
    [-5.0, -4.66, -1.62, -0.38, 2.12], [-4.7, -3.55, -2.12, -1.55, 2.12],   // painel de acionamentos e a porta aberta
  ];
  // britador, esteira de brita e esteira de alimentação (coordenadas da peça → sala)
  const pecaParaSala = (x, y, z) => conjunto.localToWorld(new THREE.Vector3(x, y, z)).divideScalar(ESC);
  conjunto.updateMatrixWorld(true);
  for (const [a, b, c, d, t] of [[-1.1, 1.25, -.68, .68, 1.85], [1.1, 3.5, -.36, .36, .8], [.4, 1.15, -1.8, -.2, 2.2], [3.3, 4.2, -.5, .5, .05]]) {
    const p = pecaParaSala(a, t, c), q = pecaParaSala(b, 0, d);
    MOVEIS.push([Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.z, q.z), Math.max(p.z, q.z), p.y]);
  }
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  function clampCam() {
    const p = camera.position.clone().divideScalar(ESC), t = ctl.target.clone().divideScalar(ESC), m = .14;
    t.x = lim(t.x, SALA.x0 + .2, SALA.x1 - .2); t.z = lim(t.z, SALA.z0 + .2, SALA.z1 - .2); t.y = lim(t.y, .1, 2.9);
    p.x = lim(p.x, SALA.x0, SALA.x1); p.z = lim(p.z, SALA.z0, SALA.z1); p.y = lim(p.y, SALA.y0, SALA.y1);
    for (const [x0, x1, z0, z1, topo] of MOVEIS) {
      if (p.y > topo + m || !(p.x > x0 - m && p.x < x1 + m && p.z > z0 - m && p.z < z1 + m)) continue;
      const op = [[p.x - (x0 - m), "x", x0 - m], [(x1 + m) - p.x, "x", x1 + m], [p.z - (z0 - m), "z", z0 - m], [(z1 + m) - p.z, "z", z1 + m], [(topo + m) - p.y, "y", topo + m]]
        .filter(([, e, v]) => v >= SALA[e + "0"] && v <= SALA[e + "1"]).sort((A, B) => A[0] - B[0]);
      if (op.length) p[op[0][1]] = op[0][2];
    }
    camera.position.copy(p.multiplyScalar(ESC)); ctl.target.copy(t.multiplyScalar(ESC));
  }

  // andar com o teclado como na bancada de nível: W A S D ou setas, Q/E ou PageUp/PageDown sobe/desce, Shift = mais rápido
  const TECLAS = new Set(), MAPA = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", KeyE: "u", PageUp: "u", KeyQ: "d", PageDown: "d" };
  let rapido = false;
  const digitando = () => { const a = document.activeElement; return a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable); };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Shift") { rapido = true; return; }
    const k = MAPA[e.code];
    if (!k || digitando() || !canvas.offsetParent || e.ctrlKey || e.altKey || e.metaKey) return;
    if (document.getElementById("inv")?.classList.contains("zoom")) return;   // IHM ampliada: as setas são da IHM
    TECLAS.add(k); rapido = e.shiftKey; anim = null; e.preventDefault();
  });
  window.addEventListener("keyup", (e) => { if (e.key === "Shift") rapido = false; const k = MAPA[e.code]; if (k) TECLAS.delete(k); });
  window.addEventListener("blur", () => TECLAS.clear());
  function anda(dt) {
    if (!TECLAS.size) return;
    const v = (rapido ? 3.2 : 1.4) * ESC * dt, fr = new THREE.Vector3().subVectors(ctl.target, camera.position).setY(0).normalize(), la = new THREE.Vector3(-fr.z, 0, fr.x), d = new THREE.Vector3();
    if (TECLAS.has("f")) d.add(fr); if (TECLAS.has("b")) d.sub(fr); if (TECLAS.has("r")) d.add(la); if (TECLAS.has("l")) d.sub(la);
    if (TECLAS.has("u")) d.y += 1; if (TECLAS.has("d")) d.y -= 1;
    if (d.lengthSq()) { d.normalize().multiplyScalar(v); camera.position.add(d); ctl.target.add(d); }
  }

  let tempo = 0, sentidoPeca = 1;
  return {
    vista,
    aoComando: (fn) => painel.aoComando(fn),
    abrirPainel: (v) => painel.abrir(v),
    soltarPedraGrande: (n) => material.soltarPedraGrande(n),
    // wm: rad/s mecânico do motor; carga 0..1; vib: 0..1 (travamento)
    atualiza(dt, wm, carga, vib, el = {}) {
      resize();
      tempo += dt; animarSala(tempo);
      peca.controle('vel', Math.min(1.2, Math.abs(wm) / 185));   // 1 = rotação nominal (mostrada em câmera lenta)
      if (Math.abs(wm) > .5 && Math.sign(wm) !== sentidoPeca) { sentidoPeca = Math.sign(wm); peca.controle('sentido', sentidoPeca); }   // sentido real do eixo (inclui fases trocadas na saída)
      peca.animar(dt);
      const entraram = material.atualiza(dt, { alimentando: Math.abs(wm) > 15 && !vib, vel: Math.abs(wm) / 185, carga });
      const sh = ((carga > .05 ? carga * .006 : 0) * Math.min(1, Math.abs(wm) / 20) + vib * .04) / (ESC * AMPLIA);
      peca.objeto.position.set((Math.random() - .5) * sh, 0, (Math.random() - .5) * sh);
      painel.atualiza({ dt, energizado: !!el.energizado, falha: !!el.falha, rodando: Math.abs(wm) > 5, hzBrita: 60 * Math.min(1, Math.abs(wm) / 185), hzAlim: 60 * material.velMotor(), rpm: Math.abs(el.rpm || 0), corrente: el.corrente || 0, carga: el.carga || 0, ref: el.ref || 0, hz: Math.abs(el.hz || 0), estado: el.estado, sentido: el.sentido, alarme: el.alarme });
      passoVista(dt); anda(Math.min(dt, .05)); ctl.update(); clampCam(); renderer.render(scene, camera);
      return entraram;
    },
  };
}
