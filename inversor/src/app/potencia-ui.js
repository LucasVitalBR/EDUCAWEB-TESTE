// Tela da ligação de potência (mesmo gesto da tela de comando: arrastar ou clicar nos dois bornes).
import { REDE, ENTRADA, SAIDA, MOTOR } from '../sim/potencia.js';

const NS = 'http://www.w3.org/2000/svg';
const COR = { L1: '#111111', L2: '#8d5a2b', L3: '#9aa3ad', PE: '#3cc23c' };
const ROTULO = { R: 'R/L1', S: 'S/L2', T: 'T/L3', PEe: 'PE', U: 'U/T1', V: 'V/T2', W: 'W/T3', PEs: 'PE', PEm: 'PE' };

export function criarTelaPotencia(svg, pot, { aviso, mudou, rpm, foto }) {
  let retrato = null;
  const pos = {};
  [REDE, ENTRADA, SAIDA, MOTOR].forEach((grupo, g) => grupo.forEach((id, i) => { pos[id] = [260 + i * 190, [200, 500, 780, 1100][g]]; }));
  let sel = null, mouse = null, inicio = null, previa = null;
  const el = (tag, a = {}, pai = svg, txt) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; pai.appendChild(e); return e; };
  const texto = (x, y, t, cls = '', anc = 'middle') => el('text', { x, y, class: cls, 'text-anchor': anc }, svg, t);
  const cor = (a, b) => (/^PE/.test(a) || /^PE/.test(b) ? COR.PE : [COR.L1, COR.L2, COR.L3][Math.max(0, ['U', 'V', 'W', 'R', 'S', 'T'].indexOf(/^[RSTUVW]$/.test(a) ? a : b)) % 3]);

  function desenha() {
    const e = pot.avaliar(); svg.innerHTML = '';
    texto(200, 80, 'REDE 3~ 380 V', 'forte', 'start');
    el('rect', { x: 200, y: 110, width: 700, height: 110, rx: 12, class: 'cx' });
    el('rect', { x: 200, y: 450, width: 700, height: 380, rx: 12, class: 'cx' });
    retrato ??= foto();
    el('image', { href: retrato, x: 495, y: 548, width: 105, height: 190 });
    texto(325, 650, '−U1  CFW500', 'forte'); texto(325, 700, e.energizado ? 'ENERGIZADO' : 'sem alimentação', 'rot');
    el('circle', { cx: 550, cy: 1270, r: 130, class: 'cx' }); texto(550, 1265, 'M 3~', 'forte'); texto(550, 1310, `${rpm()} rpm`, 'rot');
    el('rect', { x: 200, y: 1065, width: 700, height: 80, rx: 12, class: 'cx' });
    texto(940, 1115, '−M1 · caixa de ligação (Y, 380 V)', 'rot', 'start');
    const q = el('g', { class: 'tipo', 'data-q1': 1 });
    el('rect', { x: 950, y: 115, width: 360, height: 100, rx: 12 }, q);
    el('text', { x: 1130, y: 178, 'text-anchor': 'middle' }, q, pot.q1 ? '−Q1 LIGADO' : '−Q1 DESLIGADO');
    q.onclick = () => { const erro = pot.alternarQ1(); aviso(erro ? `⚠ ${erro}` : ''); sel = null; mudou(); };
    pot.fios.forEach(([a, b], i) => {
      const [ax, ay] = pos[a], [bx, by] = pos[b], meio = (ay + by) / 2 + ((i % 8) - 4) * 22 + (ay === by ? 90 : 0);
      const d = `M${ax} ${ay} V${meio} H${bx} V${by}`, g = el('g', { class: 'fio' });
      el('path', { d, stroke: cor(a, b), class: 'cabo' }, g); el('path', { d, class: 'pega' }, g);
      g.onclick = () => { if (sel) return; if (pot.q1) { aviso('Desligue −Q1 antes de mexer na potência.'); return; } pot.remover(i); mudou(); };
    });
    for (const id in pos) {
      const [x, y] = pos[id];
      el('circle', { cx: x, cy: y, r: 22, class: 'borne' + (sel === id ? ' sel' : ''), 'data-id': id });
      const acima = REDE.includes(id) || ENTRADA.includes(id);
      texto(x + 34, y + (acima ? -26 : 48), ROTULO[id] || id, 'num', 'start');
    }
    previa = sel ? el('path', { class: 'previa', stroke: '#e07b00' }) : null; mover();
  }
  const ponto = (ev) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  const perto = ([x, y]) => Object.keys(pos).find((k) => Math.hypot(pos[k][0] - x, pos[k][1] - y) < 50) || null;
  const mover = () => { if (sel && previa) previa.setAttribute('d', `M${pos[sel]} L${mouse || pos[sel]}`); };
  const concluir = (destino) => { if (destino && destino !== sel) pot.ligar(sel, destino); sel = null; inicio = null; mudou(); };
  svg.addEventListener('pointerdown', (ev) => {
    mouse = ponto(ev); const id = perto(mouse);
    if (sel) { ev.preventDefault(); concluir(id); return; }
    if (!id) return;
    if (pot.q1) { aviso('Desligue −Q1 antes de mexer na potência.'); return; }
    ev.preventDefault(); sel = id; inicio = mouse; aviso(''); desenha();
  });
  addEventListener('pointermove', (ev) => { if (sel) { mouse = ponto(ev); mover(); } });
  addEventListener('pointerup', (ev) => {
    if (!sel || !inicio) return;
    const p = ponto(ev), arrastou = Math.hypot(p[0] - inicio[0], p[1] - inicio[1]) > 25; inicio = null;
    if (arrastou) concluir(perto(p));
  });
  addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && sel) concluir(null); });
  return { desenha, cancelar: () => { sel = null; } };
}
