/* Biblioteca de assets 3D. Ordem de carga: vendor/three-bundle.js, lib/kit.js, lib/biblioteca.js, modelo.js de cada peça.
   Uso num cenário:  const peca = Biblioteca.criar("fv-102-hiter"); cena.add(peca.objeto);
                     peca.controle("abertura", 50);  peca.animar(dt) a cada quadro. */
(function () {
  "use strict";
  const T = window.THREE, defs = {};

  /* Junta as malhas fixas de mesmo material (menos chamadas de desenho). Partes com userData.movel, texturas e transparências ficam separadas. */
  function otimizar(raiz) {
    raiz.updateMatrixWorld(true);
    const grupos = new Map();
    (function visita(o) {
      if (o.userData.movel) return;
      const m = o.material;
      if (o.isMesh && m && !m.map && !m.transparent) {
        const chave = [m.type, m.color.getHex(), m.metalness, m.roughness, m.side, m.emissive ? m.emissive.getHex() : 0, o.castShadow].join("|");
        if (!grupos.has(chave)) grupos.set(chave, []);
        grupos.get(chave).push(o);
      }
      o.children.forEach(visita);
    })(raiz);
    const inversa = raiz.matrixWorld.clone().invert();
    for (const lista of grupos.values()) {
      if (lista.length < 2 || lista.some(o => o.children.length)) continue;
      const pos = [], nor = [], uv = [], idx = [];
      for (const o of lista) {
        const geo = o.geometry.clone().applyMatrix4(inversa.clone().multiply(o.matrixWorld));
        const n = geo.attributes.position.count, inicio = pos.length / 3;
        for (let i = 0; i < n; i++) {
          const p = geo.attributes.position, q = geo.attributes.normal, t = geo.attributes.uv;
          pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) idx.push(inicio + geo.index.getX(i));
        else for (let i = 0; i < n; i++) idx.push(inicio + i);
        geo.dispose();
      }
      const junta = new T.BufferGeometry();
      junta.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      junta.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
      junta.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      junta.setIndex(idx);
      const malha = new T.Mesh(junta, lista[0].material);
      malha.castShadow = lista[0].castShadow; malha.receiveShadow = true;
      lista.forEach(o => { o.removeFromParent(); o.geometry.dispose(); });
      raiz.add(malha);
    }
    return raiz;
  }

  window.Biblioteca = {
    registrar(def) { defs[def.id] = def; },
    tem: id => !!defs[id],
    criar(id, opcoes = {}) {
      const def = defs[id];
      if (!def) throw new Error("Peça não carregada: " + id);
      const r = def.criar(window.Kit), controles = r.controles || [];
      if (opcoes.otimizar !== false) otimizar(r.objeto);
      controles.forEach(c => c.aplicar(c.valor));
      return {
        id, nome: def.nome, objeto: r.objeto, conexoes: def.conexoes || [], controles,
        controle(nome, v) { const c = controles.find(x => x.id === nome); if (c) { c.valor = v; c.aplicar(v); } },
        animar: r.animar || (() => { }),
        api: r,                                   // funções extras da peça (ex.: usarTela da IHM)
      };
    },
  };
})();
