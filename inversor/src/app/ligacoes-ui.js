// Tela de ligações: esquema elétrico com simbologia de comando (contatos 13/14, lâmpada, potenciômetro).
import { Ligacoes, ATIVIDADES, gabarito, NUMERO, verificar } from '../sim/ligacoes.js';

import { Potencia } from '../sim/potencia.js';
import { criarTelaPotencia } from './potencia-ui.js';

const NS = 'http://www.w3.org/2000/svg';
const CORES = ['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f', '#5d4037', '#ad1457'];

export function iniciarLigacoes({ sim, tecla, estado, log, porta, foto, fotoModulo }) {
  let imagemModulo = null;
  const $ = (id) => document.getElementById(id);
  const lig = new Ligacoes();
  const svg = $('lgSvg');
  let sel = null, aberta = false, assinatura = '', atividade = 'dois';

  // centros dos parafusos no módulo 3D (mesmos pixels usados no modelo)
  const IMPARES = [100, 213, 327, 440, 555, 668, 782, 893], PARES = [205, 312, 418, 520, 625, 730, 835, 938];
  const pos = {};
  for (const [b, n] of Object.entries(NUMERO)) pos[b] = n % 2 ? [IMPARES[(n - 1) / 2], 665] : [PARES[n / 2 - 1], 910];
  pos['R1:3'] = [1330, 110]; pos['R1:1'] = [1330, 330]; pos['R1:2'] = [1480, 220];
  pos['H1:X1'] = [1760, 130]; pos['H1:X2'] = [1760, 310];
  // até 8 contatos, em duas linhas de quatro
  const lugar = (i) => [1330 + (i % 4) * 220, i < 4 ? 500 : 850];
  function posicionaContatos() {
    for (const k of Object.keys(pos)) if (/^S\d/.test(k)) delete pos[k];
    lig.ids.forEach((s, i) => { const [x, y] = lugar(i); pos[`${s}:13`] = [x, y]; pos[`${s}:14`] = [x, y + 170]; });
  }
  const noInversor = (id) => id in NUMERO;

  // roteamento em "canaletas": cada fio tem sua faixa embaixo e sua subida ao lado do componente
  function rota(a, b, i) {
    const faixa = 1105 + (i % 16) * 18;
    const ponta = (id) => {                       // trecho do borne até a faixa
      const [x, y] = pos[id];
      if (noInversor(id)) {
        if (NUMERO[id] % 2 === 0) return [[x, y], [x, faixa]];
        const meio = x < 160 ? 155 : x + (x < 500 ? 38 : 50);   // passa entre os parafusos de baixo
        return [[x, y], [x, 790], [meio, 790], [meio, faixa]];
      }
      const canal = id === 'R1:2' ? x + 45 : x - 92 - (i % 7) * 9;
      return [[x, y], [canal, y], [canal, faixa]];
    };
    const pts = [...ponta(a), ...ponta(b).reverse()];
    // cantos arredondados
    let d = `M${pts[0]}`;
    for (let k = 1; k < pts.length - 1; k++) {
      const p = pts[k], perto = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, r = Math.min(14, n / 2); return [p[0] + (dx / n) * r, p[1] + (dy / n) * r]; };
      d += ` L${perto(pts[k - 1])} Q${p} ${perto(pts[k + 1])}`;
    }
    return d + ` L${pts.at(-1)}`;
  }

  const el = (tag, a = {}, pai = svg, txt) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; pai.appendChild(e); return e; };
  const texto = (x, y, t, cls = '', anc = 'middle') => el('text', { x, y, class: cls, 'text-anchor': anc }, svg, t);
  const traco = (d, cls = 'sim') => el('path', { d, class: cls });

  function podeMexer() {
    if (sim.estado === 'operando' || sim.estado === 'parando') { aviso('Pare o motor antes de alterar a fiação (abra S1).'); return false; }
    return true;
  }
  const aviso = (t) => { $('lgMsg').textContent = t; };

  function desenha() {
    const e = estado(), ch = lig.chaves;
    svg.innerHTML = '';
    posicionaContatos();
    el('rect', { x: 20, y: 1090, width: 2040, height: 300, rx: 14, class: 'canaleta' });
    imagemModulo ??= fotoModulo();
    el('image', { href: imagemModulo, x: 0, y: 0, width: 1115, height: 1030 });
    texto(2065, 440, e.girando ? `Motor: ${Math.abs(e.rpm)} rpm ${e.rpm >= 0 ? '↻' : '↺'}` : 'Motor: parado', 'forte', 'end');

    const funcao = {};
    for (const [, s, rotulo] of ATIVIDADES[atividade].entradas) funcao[s] = rotulo;
    lig.ids.forEach((s, i) => {
      const [x, y] = lugar(i), nf = lig.tipo[s] === 'NF', pulso = lig.acao[s] === 'pulso', fechado = lig.fechado(s);
      traco(`M${x} ${y} V${y + 45}`); traco(`M${x} ${y + 125} V${y + 170}`);
      if (nf) traco(`M${x} ${y + 45} H${x + 34}`);
      const px = nf ? (fechado ? x + 26 : x - 28) : (fechado ? x : x - 36), py = nf ? y + 28 : (fechado ? y + 43 : y + 55);
      traco(`M${x} ${y + 125} L${px} ${py}`, fechado ? 'sim on' : 'sim');
      const mx = (x + px) / 2, atu = x - 62, cy = y + 85;
      traco(`M${atu} ${cy} H${mx}`, 'tracej');
      if (pulso) traco(`M${atu + 12} ${cy - 18} H${atu} V${cy + 18} H${atu + 12}`);
      else { traco(`M${atu} ${cy - 20} V${cy + 20} M${atu} ${cy - 20} h-10 M${atu} ${cy + 20} h10`); traco(`M${atu + 20} ${cy} l9 12 l9 -12`); }
      texto(x + 20, y - 4, nf ? '11' : '13', 'num', 'start'); texto(x + 20, y + 194, nf ? '12' : '14', 'num', 'start');
      texto(x - 10, y - 62, `−${s}`, 'forte'); texto(x - 10, y - 30, funcao[s] || (pulso ? 'Pulsador' : 'Retenção'), 'rot');
      const alvo = el('rect', { x: x - 80, y: y + 25, width: 125, height: 120, class: 'alvo', 'data-chave': s });
      if (pulso) alvo.onpointerdown = (ev) => {
        if (ev.shiftKey) { lig.chaves[s] = !lig.chaves[s]; forcar(); return; }   // trava o botão (para acionar dois ao mesmo tempo)
        lig.chaves[s] = true; forcar(); addEventListener('pointerup', () => { lig.chaves[s] = false; forcar(); }, { once: true });
      };
      else alvo.onclick = () => { lig.chaves[s] = !lig.chaves[s]; forcar(); };
      const botao = (bx, w, rotulo, cls, acao, dica) => {
        const g = el('g', { class: cls, 'data-tipo': s });
        el('rect', { x: bx, y: y + 205, width: w, height: 40, rx: 8 }, g);
        el('text', { x: bx + w / 2, y: y + 233, 'text-anchor': 'middle' }, g, rotulo);
        el('title', {}, g, dica);
        g.onclick = () => { if (podeMexer()) { acao(); sel = null; forcar(); } };
      };
      botao(x - 70, 88, `${lig.tipo[s]} ⇄`, 'tipo', () => { lig.tipo[s] = nf ? 'NA' : 'NF'; }, 'Trocar entre NA e NF');
      botao(x + 26, 40, '✕', 'tipo apaga', () => lig.removerContato(s), 'Retirar este contato');
    });
    // −R1: potenciômetro
    traco('M1330 110 V150 M1330 290 V330'); el('rect', { x: 1305, y: 150, width: 50, height: 140, class: 'cx' });
    const yc = 290 - 140 * lig.pot;
    traco(`M1480 220 H1425 V${yc} H1360`); traco(`M1357 ${yc} l20 -10 v20 z`, 'cheio');
    texto(1300, 100, '3', 'num'); texto(1300, 355, '1', 'num'); texto(1490, 200, '2', 'num');
    texto(1400, 45, `−R1  ${Math.round(lig.pot * 100)} %`, 'forte'); texto(1400, 390, 'roda do mouse', 'rot');
    const pr = el('rect', { x: 1290, y: 150, width: 130, height: 140, class: 'alvo' });
    const girar = (d) => { lig.pot = Math.max(0, Math.min(1, Math.round((lig.pot + d) * 100) / 100)); forcar(); };
    pr.onwheel = (ev) => { ev.preventDefault(); girar(-Math.sign(ev.deltaY) * 0.05); };
    pr.onclick = () => girar(lig.pot >= 1 ? -1 : 0.1);
    // −H1: sinaleiro
    traco('M1760 130 V178 M1760 262 V310'); el('circle', { cx: 1760, cy: 220, r: 42, class: e.lampada ? 'lamp on' : 'lamp' });
    traco('M1730 190 L1790 250 M1790 190 L1730 250');
    texto(1785, 120, 'X1', 'num', 'start'); texto(1785, 335, 'X2', 'num', 'start');
    texto(1760, 60, '−H1', 'forte'); texto(1760, 390, 'Sinaleiro', 'rot');

    // fios e bornes
    lig.fios.forEach(([a, b], i) => {
      const d = rota(a, b, i), g = el('g', { class: 'fio' });
      el('path', { d, stroke: CORES[i % CORES.length], class: 'cabo' }, g);
      el('path', { d, class: 'pega' }, g);
      el('title', {}, g, `${a} → ${b} (clique para remover)`);
      g.onclick = () => { if (!sel && podeMexer()) { lig.remover(i); forcar(); } };
    });
    for (const id in pos) {
      const [x, y] = pos[id];
      const di = /^DI(\d)$/.exec(id), parafuso = noInversor(id);
      const ligado = lig.fios.some((f) => f.includes(id));
      const c = el('circle', { cx: x, cy: y, r: parafuso ? 40 : 16, class: 'borne' + (parafuso ? ' parafuso' : '') + (ligado ? ' usado' : '') + (sel === id ? ' sel' : '') + (di && e.di[di[1] - 1] ? ' vivo' : ''), 'data-id': id });
      if (parafuso) el('title', {}, c, `Borne ${NUMERO[id]} · ${id === 'GND2' ? 'GND' : id}`);
    }
    if (sel && !pos[sel]) sel = null;
    if (sel) { previa = el('path', { class: 'previa', stroke: CORES[lig.fios.length % CORES.length] }); mover(); }
  }

  // ---------- puxar o fio: arrastar de um borne e soltar no outro (ou clicar nos dois) ----------
  let previa = null, mouse = null, inicio = null;
  const ponto = (ev) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  // borne mais próximo do cursor (com folga, para não exigir pontaria)
  const perto = ([x, y]) => {
    let id = null, menor = 55;
    for (const k in pos) { const d = Math.hypot(pos[k][0] - x, pos[k][1] - y); if (d < menor) { menor = d; id = k; } }
    return id;
  };
  function mover() {
    if (!sel || !previa) return;
    const alvo = mouse && perto(mouse), destino = alvo && alvo !== sel ? pos[alvo] : mouse || pos[sel];
    previa.setAttribute('d', `M${pos[sel]} L${alvo && alvo !== sel ? pos[alvo] : destino}`);
    svg.querySelectorAll('.borne').forEach((c) => c.classList.toggle('mira', c.dataset.id === alvo && alvo !== sel));
  }
  function concluir(destino) {
    if (destino && destino !== sel && podeMexer()) { lig.ligar(sel, destino); aviso(''); }
    sel = null; previa = null; inicio = null; forcar();
  }
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) { if (sel) concluir(null); return; }
    mouse = ponto(ev);
    const id = perto(mouse);
    if (sel) { ev.preventDefault(); concluir(id); return; }   // segundo clique (clique fora cancela)
    if (!id || !podeMexer()) return;
    ev.preventDefault(); sel = id; inicio = mouse; forcar();
  });
  addEventListener('pointermove', (ev) => { if (aberta && sel) { mouse = ponto(ev); mover(); } });
  addEventListener('pointerup', (ev) => {
    if (!sel || !inicio) return;
    const p = ponto(ev), arrastou = Math.hypot(p[0] - inicio[0], p[1] - inicio[1]) > 25;
    inicio = null;
    if (arrastou) concluir(perto(p));     // soltou: liga no borne, ou descarta se soltou no vazio
  });
  addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && sel) concluir(null); });
  svg.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const potencia = new Potencia();
  const telaPot = criarTelaPotencia($('lgSvgPot'), potencia, { aviso: (t) => aviso(t), mudou: () => forcar(), rpm: () => estado().rpm, foto });
  const naPotencia = () => atividade === 'potencia';

  function painel() {
    const e = estado(), p = potencia.avaliar();
    if (naPotencia()) {
      const linha = (n, v, on) => `<tr><td><i class="${on ? 'on' : ''}"></i>${n}</td><td>${v}</td></tr>`;
      $('lgEst').innerHTML = linha('Disjuntor −Q1', potencia.q1 ? 'ligado' : 'desligado', potencia.q1) + linha('Alimentação', p.alimentado ? '3 fases' : 'incompleta', p.alimentado)
        + linha('Saída p/ motor', p.motorOk ? 'completa' : 'incompleta', p.motorOk) + linha('Aterramento', p.terra ? 'ok' : 'faltando', p.terra)
        + linha('Motor', `${e.rpm} rpm`, e.girando);
      $('lgAlerta').textContent = p.erro ? '⚠ ' + p.erro : '';
      return;
    }
    const li = (n, v, on) => `<tr><td><i class="${on ? 'on' : ''}"></i>${n}</td><td>${v}</td></tr>`;
    $('lgEst').innerHTML = li('Comando', e.remoto ? 'REMOTO' : 'LOCAL', e.remoto)
      + ['DI1', 'DI2', 'DI3', 'DI4'].map((n, i) => li(n, e.di[i] ? 'ativa' : 'inativa', e.di[i])).join('')
      + li('AI1', e.volts.toFixed(1).replace('.', ',') + ' V', e.volts > 0)
      + (e.fonteRef === 8 ? li('Velocidade', `P0${124 + e.velocidade}`, true) : '')
      + (e.fonteRef === 7 ? li('Ref. E.P.', sim.refHz.toFixed(1).replace('.', ',') + ' Hz', true) : '')
      + li('Relé R1', e.rele ? 'atracado' : 'repouso', e.rele)
      + li('Inversor', e.status, e.girando)
      + li('Frequência', e.hz.toFixed(1).replace('.', ',') + ' Hz', e.girando);
    $('lgAlerta').textContent = !p.pronto ? '⚠ Potência não está pronta (veja a aplicação Ligação de potência).' : e.curto ? '⚠ Curto-circuito na fonte: entradas sem tensão. Remova o fio.' : '';
    $('lgRem').textContent = e.remoto ? 'LOC/REM: REMOTO' : 'LOC/REM: LOCAL';
  }

  const forcar = () => { assinatura = ''; atualiza(); };
  function atualiza() {
    if (!aberta) return;
    const e = estado();
    const nova = [potencia.q1, potencia.fios.length, e.di.join(), e.velocidade, e.lampada, e.girando, Math.round(e.rpm / 10), sel, lig.pot, JSON.stringify(lig.chaves), JSON.stringify(lig.tipo), lig.ids.join(), atividade, lig.fios.length].join('|');
    if (nova !== assinatura) { assinatura = nova; if (naPotencia()) telaPot.desenha(); else desenha(); }
    painel();
  }

  let pedido = 0;
  const mostrar = (v) => { aberta = v; $('lig').classList.toggle('on', v); $('bLig').classList.toggle('on', v); $('bOper').classList.toggle('on', !v); forcar(); };
  // primeiro a tampa do inversor abre, depois a tela aparece
  const abrir = (v) => {
    const meu = ++pedido;
    if (!v) { porta(false); mostrar(false); return; }
    porta(true, () => { if (meu === pedido) mostrar(true); });
  };
  $('bLig').onclick = () => { if (!aberta) { $('cFechar').click(); abrir(true); } };
  $('bOper').addEventListener('click', () => { abrir(false); $('cFechar').click(); });
  $('bComp').addEventListener('click', () => { abrir(false); $('bOper').classList.remove('on'); $('bComp').classList.add('on'); });
  $('cFechar').addEventListener('click', () => { $('bComp').classList.remove('on'); $('bOper').classList.add('on'); });
  $('lgFechar').onclick = () => abrir(false);
  $('lgRem').onclick = () => { tecla('locrem'); forcar(); };
  $('lgVer').onclick = () => {
    const m = naPotencia() ? potencia.verificar() : verificar(lig, sim.io, estado().remoto, atividade);
    $('lgMsg').innerHTML = m.length ? '<b>A corrigir:</b><ul>' + m.map((x) => `<li>${x}</li>`).join('') + '</ul>' : `<b class="ok">✔ Montagem correta!</b> ${naPotencia() ? 'Com −Q1 ligado o inversor fica pronto.' : 'Agora acione os contatos.'}`;
    log(m.length ? `Verificação das ligações: ${m.length} pendência(s).` : 'Verificação das ligações: correta.');
  };
  $('lgGab').onclick = () => { if (naPotencia()) { potencia.gabarito(); aviso('Ligações feitas. Ligue −Q1.'); forcar(); return; } if (!podeMexer()) return; if (atividade === 'livre') { aviso('A montagem livre não tem gabarito.'); return; } lig.montar(atividade); gabarito(atividade).forEach(([a, b]) => lig.ligar(a, b)); sel = null; forcar(); };
  $('lgLimpa').onclick = () => { if (naPotencia()) { potencia.limpar(); telaPot.cancelar(); aviso(''); forcar(); return; } if (!podeMexer()) return; lig.limpar(); sel = null; aviso(''); forcar(); };

  // atividade e contatos
  const roteiro = () => {
    const pw = naPotencia();
    $('lgSvg').style.display = pw ? 'none' : ''; $('lgSvgPot').style.display = pw ? '' : 'none';
    for (const id of ['lgBotao', 'lgChave']) $(id).style.display = pw ? 'none' : '';
    const passos = pw ? ['Com −Q1 desligado, ligue a rede em R, S, T e PE.', 'Ligue U, V, W e PE ao motor.', 'Verificar, ligue −Q1 e comande o motor.', 'Experimente trocar duas fases na saída e depois na entrada.'] : ATIVIDADES[atividade].passos;
    $('lgPassos').innerHTML = passos.map((p) => `<li>${p}</li>`).join('');
  };
  $('lgAtiv').innerHTML = Object.entries(ATIVIDADES).map(([k, a]) => `<option value="${k}">${a.nome}</option>`).join('');
  $('lgAtiv').onchange = (ev) => {
    if (!podeMexer()) { ev.target.value = atividade; return; }
    atividade = ev.target.value; sel = null; aviso('');
    if (atividade !== 'livre') lig.montar(atividade);      // livre aproveita o que já está montado
    roteiro(); forcar(); log(`Atividade: ${ATIVIDADES[atividade].nome}.`);
  };
  const novo = (acao) => { if (!podeMexer()) return; if (!lig.adicionarContato(acao)) aviso('Limite de 8 contatos.'); forcar(); };
  $('lgBotao').onclick = () => novo('pulso');
  $('lgChave').onclick = () => novo('retencao');
  // abas: comando (I/O) e potência; trocar de aba não mexe nos fios
  let comando = 'dois';
  const aba = (pw) => {
    if (pw === naPotencia()) return;
    if (pw) { comando = atividade; atividade = 'potencia'; } else atividade = comando;
    sel = null; telaPot.cancelar(); aviso('');
    $('abaIO').classList.toggle('on', !pw); $('abaPot').classList.toggle('on', pw); $('lgApl').style.display = pw ? 'none' : '';
    roteiro(); forcar();
  };
  $('abaIO').onclick = () => aba(false);
  $('abaPot').onclick = () => aba(true);
  roteiro();

  return { lig, potencia, atualiza, abrir };
}
