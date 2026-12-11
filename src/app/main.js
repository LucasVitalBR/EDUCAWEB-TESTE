import { Simulador } from '../sim/inversor.js';
import { criarCena } from './cena.js';
import { Grafico } from './grafico.js';
import { HMI } from '../hmi/hmi.js';
import { PARAMETROS, GRUPOS, codigo, valor } from '../hmi/parametros.js';
import { DESCRICAO } from '../hmi/descricoes.js';
import { iniciarComparativo } from './comparativo-ui.js';
import { criarInversor3D } from './inversor3d.js';
import { iniciarLigacoes } from './ligacoes-ui.js';
import { comandar, emRemoto } from '../sim/ligacoes.js';
import { criarTelas } from './telas.js';
import { montarGuia } from './guia.js';

const $ = (id) => document.getElementById(id);
const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');

const sim = new Simulador();
const cena = criarCena($('cv'));
const graf = new Grafico($('gr'));

// ---------- registros ----------
const logEl = $('log');
function log(msg) {
  const d = document.createElement('div');
  d.textContent = `[${sim.t.toFixed(1).padStart(6)} s] ${msg}`;
  logEl.prepend(d);
  while (logEl.children.length > 200) logEl.lastChild.remove();
}
log('Simulador iniciado (modo Escalar V/f).');

// ---------- comandos ----------
const refEl = $('fRef');
function setRef(v) {
  v = Math.max(sim.fMin, Math.min(sim.fMax, Math.round(v * 10) / 10));
  sim.refHz = v; refEl.value = v; $('fVal').value = fmt(v) + ' Hz'; if (document.activeElement !== $('spHz')) $('spHz').value = v;
}
let emergencia = false;   // botão de emergência da porta do painel (com trava)
function ligar() {
  if (emergencia) { log('Ligar bloqueado: botão de EMERGÊNCIA do painel acionado — destrave-o.'); return; }
  if (sim.estado === 'falha') { log('Ligar bloqueado: há falha ativa — use Reset.'); return; }
  if (sim.refHz <= 0) { log('Referência em 0 Hz: aumente a referência.'); }
  sim.ligar(); log(`Comando LIGAR (ref ${fmt(sim.refHz)} Hz, acel ${sim.tAcel} s)`);
}
function parar() { if (sim.autoajuste !== null) { sim.parar(); log('Autoajuste interrompido.'); return; } if (sim.estado === 'operando') { sim.parar(); log(`Comando PARAR (desacel ${sim.tDesac} s)`); } }
function reset() {
  if (sim.estado === 'falha') { sim.reset(); sim.travado = false; marcaTrava(); log('Falha resetada.'); }
  else log('Reset: nenhuma falha ativa.');
}
// quando a origem do comando são os bornes, o teclado e o painel não atuam
function bloqueado(oque) {
  const r = remoto(), io = sim.io;
  const b = oque === 'partida' ? (r ? io.p227 : io.p224) === 1 : r;
  if (b) { const m = 'Comando pelos bornes: use a tela Ligações.'; log(m); $('aviso').textContent = m; }
  return b;
}
$('bLigar').onclick = () => { if (!bloqueado('partida')) ligar(); }; $('bParar').onclick = () => { if (!bloqueado('partida')) parar(); }; $('bReset').onclick = reset;
// botões da porta do painel de acionamentos (vista 3D)
cena.aoComando((c, v) => {
  if (c === 'liga') { log('LIGA na porta do painel.'); $('bLigar').click(); }
  else if (c === 'desliga') { log('DESLIGA na porta do painel.'); $('bParar').click(); }
  else if (c === 'emerg') { emergencia = v; if (v) { log('EMERGÊNCIA acionada no painel: motor parando.'); if (sim.estado === 'operando' || sim.autoajuste !== null) sim.parar(); } else log('Emergência destravada.'); }
  else if (c === 'ihm-liga') { log('LIGA pela IHM do painel.'); $('bLigar').click(); }
  else if (c === 'ihm-desliga') { log('DESLIGA pela IHM do painel.'); $('bParar').click(); }
  else if (c === 'ihm-reset') { log('RESET pela IHM do painel.'); $('bReset').click(); }
  else if (c === 'ihm-ref+' || c === 'ihm-ref-') setRef(sim.refHz + (c === 'ihm-ref+' ? 5 : -5));
  else if (c === 'ihm-horario' || c === 'ihm-anti') { const v = c === 'ihm-horario' ? 1 : -1; if (v !== sim.sentido) setSentido(v); }
  else if (c === 'porta') log(v ? 'Porta do painel aberta.' : 'Porta do painel fechada.');
});
refEl.oninput = () => setRef(+refEl.value);
$('spHz').onchange = (e) => setRef(+String(e.target.value).replace(',', '.') || 0);
$('fMenos').onclick = () => setRef(sim.refHz - 0.5);
$('fMais').onclick = () => setRef(sim.refHz + 0.5);
$('tAc').onchange = (e) => { sim.tAcel = Math.max(.5, +e.target.value || 10); log(`Rampa de aceleração = ${sim.tAcel} s`); };
$('tDe').onchange = (e) => { sim.tDesac = Math.max(.5, +e.target.value || 10); log(`Rampa de desaceleração = ${sim.tDesac} s`); };
document.querySelectorAll('input[name=dir]').forEach((r) => r.onchange = () => setSentido(+r.value));
function setSentido(v) {
  if (bloqueado('giro')) { document.querySelector(`input[name=dir][value="${sim.sentido}"]`).checked = true; return; }
  const rpm = Math.abs(sim.leitura().rpm);
  if (sim.estado === 'operando' && rpm > 30) {   // inverte por rampa: desacelera, troca o sentido e acelera
    sim.inverter(v); document.querySelector(`input[name=dir][value="${sim.sentido}"]`).checked = true;
    if (v !== sim.sentido) log(`Inversão para ${v > 0 ? 'horário' : 'anti-horário'} por rampa.`); return;
  }
  sim.sentidoNovo = null; sim.sentido = v; document.querySelector(`input[name=dir][value="${v}"]`).checked = true;
  log(`Sentido de giro: ${v > 0 ? 'horário' : 'anti-horário'}`);
}
function setCarga(v) { v = Math.max(0, Math.min(150, Math.round(v))); sim.carga = v / 100; $('carga').value = v; $('cargaV').textContent = v + ' %'; if (document.activeElement !== $('spCarga')) $('spCarga').value = v; }
$('carga').oninput = (e) => setCarga(+e.target.value);
$('spCarga').onchange = (e) => setCarga(+e.target.value || 0);
const icTrava = $('bTrava').querySelector('svg').outerHTML;
function marcaTrava() { $('bTrava').innerHTML = icTrava + (sim.travado ? 'Liberar travamento' : 'Simular travamento'); $('bTrava').classList.toggle('on', sim.travado); }
$('bTrava').onclick = () => {
  sim.travado = !sim.travado;
  marcaTrava();
  log(sim.travado ? 'Triturador TRAVADO (material preso).' : 'Travamento liberado.');
};

// modo de controle (só troca com o motor parado)
const NOMES = { escalar: 'Escalar V/f', vetorial: 'VVW' };
// curvas do manual (cap. 9): linear = padrão de fábrica; quadrática = nota "P0136 = 0; P0144 = 11,1 % e P0143 = 44,4 %"
const CURVAS = { linear: [3, 33.3, 66.7], quadratica: [0, 11.1, 44.4] };
const INFO_MODO = {
  linear: 'Aplicações básicas, sem regulação de velocidade; vários motores no mesmo inversor.',
  quadratica: 'Bombas centrífugas e ventiladores (torque quadrático). Num triturador falta torque na partida.',
  ajustada: 'Curva alterada pelos parâmetros P0136 a P0147.',
  vetorial: 'Melhor regulação e torque em baixa rotação. Faça o STARTUP (P0399–P0407) e o autoajuste P0408.',
};
function curvaAtual() {
  if (sim.modo === 'vetorial') return 'vetorial';
  const c = sim.curva, padrao = c.p142 === 100 && c.p145 === 60 && c.p146 === 40 && c.p147 === 20;
  return Object.keys(CURVAS).find((k) => padrao && [sim.boostPct, c.p144, c.p143].every((v, i) => Math.abs(v - CURVAS[k][i]) < 0.05)) ?? 'ajustada';
}
$('modo').onchange = (e) => {
  const v = e.target.value, novo = v === 'vetorial' ? 'vetorial' : 'escalar';
  if (sim.estado !== 'pronto') { log('Modo e curva V/f só mudam com o motor parado.'); $('aviso').textContent = 'Pare o motor para mudar o modo.'; e.target.value = curvaAtual(); return; }
  sim.setModo(novo);
  if (CURVAS[v]) { [sim.boostPct, sim.curva.p144, sim.curva.p143] = CURVAS[v]; Object.assign(sim.curva, { p142: 100, p145: 60, p146: 40, p147: 20 }); }
  $('stModo').textContent = NOMES[novo]; log('Modo de controle: ' + e.target.selectedOptions[0].text);
};

$('bPedra').onclick = () => {
  if (Math.abs(sim.leitura().rpm) < 150 || sim.travado) { log('Pedra grande: só com o triturador girando.'); return; }
  const n = +$('qPedras').value;
  cena.soltarPedraGrande(n); log(n === 1 ? 'Pedra grande na esteira.' : `${n} pedras grandes juntas na esteira.`);
};
$('qPedras').oninput = (e) => { $('qPedrasV').textContent = e.target.value; };

// teclado do inversor 3D
const hmi = new HMI(sim, (m) => { log(m); $('aviso').textContent = m; });
sim.carregaFabrica(60);   // como um inversor novo (a referência inicial da tela é ajustada para 60 Hz abaixo)
let teclaRem = false;
let refAntesJog = null;
const remoto = () => emRemoto(sim.io, teclaRem);
function tecla(k) {
  $('aviso').textContent = '';
  if (k === 'up' || k === 'down' || k === 'menu' || k === 'back') { hmi.tecla(k); sincroniza(); return; }
  if (k === 'locrem') {
    if (sim.io.p220 < 2) { $('aviso').textContent = 'P0220 fixa a origem: a tecla LOC/REM não atua.'; return; }
    teclaRem = !teclaRem; const m = remoto() ? 'REMOTO: comandos pelos bornes (tela Ligações).' : 'LOCAL: comandos pelo teclado do inversor.'; log(m); $('aviso').textContent = m; return;
  }
  if (k === 'jog') {   // manual: com o motor parado, acelera até P0122 enquanto a tecla estiver pressionada
    if (remoto()) { $('aviso').textContent = 'JOG pela IHM só em LOCAL.'; return; }
    if (bloqueado('partida')) return;
    if (sim.estado !== 'pronto' && sim.estado !== 'parando') { $('aviso').textContent = 'JOG só com o motor parado.'; return; }
    refAntesJog = sim.refHz; sim.refHz = sim.jogHz; sim.ligar(); log(`JOG: ${fmt(sim.jogHz)} Hz`); return;
  }
  if (k === 'jogSolta') { if (refAntesJog !== null) { sim.parar(); sim.refHz = refAntesJog; refAntesJog = null; log('JOG liberado.'); } return; }
  // manual: com o inversor em falha, a tecla vermelha (Parar) faz o reset da falha (em LOCAL ou REMOTO)
  if (k === 'stop' && sim.estado === 'falha') { reset(); hmi.falhaVista = false; sincroniza(); $('aviso').textContent = 'Falha resetada pela tecla Parar da IHM.'; return; }
  if (k === 'start' && bloqueado('partida')) return;
  if (k === 'stop' && bloqueado('partida')) return;
  if (k === 'dir' && bloqueado('giro')) return;
  if (k === 'start') ligar();
  else if (k === 'stop') parar();
  else if (k === 'dir') setSentido(-sim.sentido);
}
// mantém o painel da tela igual aos parâmetros
function sincroniza() {
  refEl.min = sim.fMin; refEl.max = sim.fMax;
  if (+refEl.value !== sim.refHz) refEl.value = sim.refHz;
  $('fVal').value = fmt(sim.refHz) + ' Hz';
  if (document.activeElement !== $('tAc')) $('tAc').value = sim.tAcel;
  if (document.activeElement !== $('tDe')) $('tDe').value = sim.tDesac;
  if (document.activeElement !== $('modo')) $('modo').value = curvaAtual();
  $('modoInfo').textContent = sim.configErro ? 'CONF: curva V/f inválida (P0136 a P0147). O motor não parte.' : INFO_MODO[curvaAtual()];
  $('stModo').textContent = NOMES[sim.modo];
  listaParametros();
}
// lista consultável com todos os parâmetros da tabela do manual
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let assinaturaPar = '';
const abertos = new Set();
function listaParametros() {
  const termo = $('parBusca').value.trim().toLowerCase(), soSim = $('parSim').checked;
  const vis = PARAMETROS.filter((p) => (!soSim || !p.nao) && (!termo || `${codigo(p)} ${p.nome} ${p.grupos.join(' ')}`.toLowerCase().includes(termo)));
  const nova = termo + soSim + vis.map((p) => (p.nao ? '' : valor(p, sim))).join();
  if (nova === assinaturaPar) return;
  assinaturaPar = nova;
  $('parCont').textContent = `${vis.length} de ${PARAMETROS.length}`;
  $('tblPar').innerHTML = vis.map((p) => `<details data-n="${p.n}"${abertos.has(p.n) ? ' open' : ''}><summary><b>${codigo(p)}</b><span>${esc(p.nome)}${p.ro ? ' (leitura)' : ''}</span><em class="${p.nao ? '' : 'sim'}">${p.nao ? 'consulta' : `${valor(p, sim)} ${p.un}`}</em></summary><pre class="ficha">${esc(p.ficha || 'Sem ficha na tabela.')}</pre></details>`).join('');
}
$('parBusca').oninput = listaParametros; $('parSim').onchange = listaParametros;
$('tblPar').addEventListener('toggle', (e) => { const n = +e.target.dataset.n; if (e.target.open) abertos.add(n); else abertos.delete(n); }, true);
const inv3d = criarInversor3D($('cvInv'), tecla);

// vista aproximada para parametrização
const painelInv = $('inv');
function aproxima(v) {
  if (painelInv.classList.contains('zoom') === v) return;
  painelInv.classList.toggle('zoom', v); inv3d.perto(v); if (v) ajudaPar();
}
const NOME_GRUPO = { NET: 'redes de comunicação', HMI: 'configuração da IHM', SPLC: 'SoftPLC', STARTUP: 'start-up orientado', PARAM: 'todos os parâmetros', READ: 'somente leitura', MODIF: 'alterados em relação à fábrica', BASIC: 'aplicação básica', MOTOR: 'motor e controle', 'I/O': 'entradas, saídas e comandos' };
function ajudaPar() {
  const n = hmi.nivel, p = n === 3 ? hmi.editando : n === 2 ? hmi.atual : null;
  const onde = ['Monitoração', 'Escolha do grupo', 'Escolha do parâmetro', 'Alterando o valor'][n];
  const dica = ['MENU entra nos grupos. ▲▼ ajustam a referência.', '▲▼ troca o grupo · MENU entra · BACK volta', '▲▼ troca o parâmetro · MENU edita · BACK volta', '▲▼ muda o valor · MENU salva · BACK cancela'][n];
  const g = GRUPOS[hmi.grupo];
  const html = `<div class="et">${onde}</div>` + (p ? `<b>${codigo(p)}</b><div class="funcao"><strong>${esc(p.nome)}</strong>${DESCRICAO[p.n] ? `<p>${esc(DESCRICAO[p.n])}</p>` : '<p>Sem descrição extraída: consulte o manual.</p>'}</div><div>${p.nao ? 'Não simulado: consulta apenas.' : `Valor atual: ${valor(p, sim)} ${p.un}`}</div>${p.ficha ? `<pre class="ficha">${esc(p.ficha)}</pre>` : ''}` : n ? `<b>${g}</b><div>${NOME_GRUPO[g]}</div>` : '') + `<div class="dica">${dica}</div><div class="av">${$('aviso').textContent}</div>`;
  if ($('parInfo').innerHTML !== html) $('parInfo').innerHTML = html;
}
inv3d.aoAproximar(() => aproxima(true));
$('parFechar').onclick = () => aproxima(false);
$('parForm').onsubmit = (e) => {
  e.preventDefault();
  const m = /^\s*p?\s*(\d{1,4})\s*$/i.exec($('parIr').value), ok = m && hmi.irPara(+m[1]);
  $('parErro').textContent = ok ? '' : 'Parâmetro não encontrado no manual. Ex.: 100 ou P0100.';
  if (ok) { $('parIr').value = ''; $('parIr').blur(); ajudaPar(); }
};

window.addEventListener('keydown', (e) => {
  if (!painelInv.classList.contains('zoom')) return;
  if (e.target.id === 'parIr' || e.target.id === 'parIrBtn') { if (e.key === 'Escape') e.target.blur(); return; }   // digitando o número
  const k = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'menu', Backspace: 'back' }[e.key];
  if (e.key === 'Escape') aproxima(false);
  else if (k) { e.preventDefault(); document.activeElement?.blur(); tecla(k); ajudaPar(); }
});


// ligações dos bornes
const mem = {};
let bornes;
const pw = () => telaLig.potencia.avaliar();
const estadoBornes = () => {
  const l = sim.leitura();
  return { ...bornes, remoto: remoto(), rpm: Math.round(l.rpm * pw().sequencia), hz: l.fSaida, girando: Math.abs(l.rpm) > 5, status: sim.estado === 'falha' ? sim.alarme.slice(0, 5) : sim.estado };
};
const telaLig = iniciarLigacoes({ sim, tecla, estado: estadoBornes, log, porta: (v, fim) => inv3d.porta(v, fim), foto: () => inv3d.foto(), fotoModulo: () => inv3d.fotoBornes(), tela: (v) => mostraTela?.(v ? 'lig' : 'oper') });
inv3d.aoClicarBornes(() => { aproxima(false); telaLig.abrir(true); });
const aplicaBornes = (dt) => { bornes = comandar(sim, telaLig.lig, remoto(), mem, dt ?? 0); };
aplicaBornes();

// ---------- laço principal ----------
const filt = { i: 0, c: 0 };
let desenhado = false;
window.addEventListener('resize', () => { desenhado = false; });
let ultimo = performance.now(), tAmostra = 0, tUI = 0, estadoAnt = sim.estado;
function quadro(agora) {
  const dt = Math.max(0, Math.min(0.25, (agora - ultimo) / 1000)); ultimo = agora;
  aplicaBornes(dt);
  // sem alimentação ou sem motor completo não há saída
  const p = pw();
  if (!p.energizado) sim.subtensao();
  sim.semMotor = !p.pronto;
  if (!p.pronto && (sim.estado === 'operando' || sim.estado === 'parando')) { sim.estado = 'pronto'; sim.fSaida = 0; sim.vetor.reset(); }
  sim.step(dt);
  const l = sim.leitura();
  l.rpm *= p.sequencia;   // fases trocadas na saída invertem o giro do eixo
  // filtro de leitura (como o display de um inversor real): suaviza o transitório de magnetização
  const a = 1 - Math.exp(-dt / 0.3);
  filt.i += a * (l.corrente - filt.i); filt.c += a * (l.cargaPct - filt.c);
  l.corrente = filt.i; l.cargaPct = filt.c;

  if (sim.estado !== estadoAnt) {
    if (sim.estado === 'falha') log(`FALHA: ${sim.alarme}`);
    if (estadoAnt === 'parando' && sim.estado === 'pronto') log('Motor parado (pronto).');
    estadoAnt = sim.estado;
  }

  tAmostra += dt;
  if (tAmostra >= 0.1) { tAmostra = 0; graf.add({ t: sim.t, r: sim.estado === 'operando' ? sim.refHz : 0, f: Math.abs(l.fSaida), i: l.corrente, c: l.cargaPct }); }

  tUI += dt;
  if (tUI >= 0.05) { tUI = 0; atualizaUI(l); if ($('trend3d').classList.contains('on')) graf.desenha(); telaLig.atualiza(); }

  const pedras = cena.atualiza(dt, sim.x[4] * p.sequencia, sim.carga, sim.travado && sim.estado !== 'falha' ? 1 : 0, { energizado: p.energizado, falha: sim.estado === 'falha', rpm: l.rpm, corrente: l.corrente, carga: l.cargaPct, ref: sim.refHz, hz: l.fSaida, estado: sim.estado, sentido: sim.sentido, alarme: sim.alarme });
  if ($('cImpacto').checked) pedras.forEach((t) => sim.impacto(t));
  requestAnimationFrame(quadro);
}

function atualizaUI(l) {
  const rpm = Math.round(l.rpm);
  $('mV').textContent = Math.round(l.tensaoLinha);
  $('mI').textContent = fmt(l.corrente);
  $('mF').textContent = fmt(l.fSaida);
  $('mN').textContent = rpm;
  $('mC').textContent = Math.round(l.cargaPct);
  $('mI').className = 'kvv' + (l.corrente > 1.5 * sim.m.iNom ? ' bad' : l.corrente > 1.1 * sim.m.iNom ? ' warn' : '');
  $('mC').className = 'kvv' + (l.cargaPct > 105 ? ' bad' : l.cargaPct > 90 ? ' warn' : '');
  $('mF').className = 'kvv' + (sim.estado === 'operando' && Math.abs(Math.abs(l.fSaida) - sim.refHz) < 0.2 ? ' ok' : '');
  $('tgHz').textContent = fmt(Math.abs(l.fSaida)); $('tgHzB').style.width = Math.min(100, Math.abs(l.fSaida) / sim.fMax * 100) + '%';
  $('tgRpm').textContent = Math.abs(rpm); $('tgRpmB').style.width = Math.min(100, Math.abs(rpm) / 1980 * 100) + '%';

  const mudou = inv3d.lcd(!pw().energizado ? { apagado: true } : { ...hmi.display(), run: sim.estado === 'operando' || sim.estado === 'parando' || sim.autoajuste !== null, rem: remoto(), sentido: sim.sentido });
  if (mudou || !desenhado) { inv3d.desenha(); desenhado = $('cvInv').clientWidth > 0; }
  sincroniza();
  if (painelInv.classList.contains('zoom')) ajudaPar();
  refEl.disabled = $('fMenos').disabled = $('fMais').disabled = $('spHz').disabled = bornes.fonteRef !== 0;
  $('bLigar').disabled = $('bParar').disabled = bornes.porDI;
  document.querySelectorAll('input[name=dir]').forEach((r) => { r.disabled = remoto(); });
  const pelosBornes = [bornes.porDI && 'liga/para', bornes.fonteRef !== 0 && 'frequência', remoto() && bornes.fonteGiro === 4 && 'sentido'].filter(Boolean);
  $('origem').textContent = (remoto() ? 'REMOTO' : 'LOCAL') + (pelosBornes.length ? ` · pelos bornes: ${pelosBornes.join(', ')}` : ' · painel e teclado');
  $('origem').className = pelosBornes.length ? 'bornes' : '';
  $('barC').parentElement.parentElement.className = 'ptag' + (l.cargaPct > 105 ? ' bad' : l.cargaPct > 90 ? ' warn' : '');
  document.querySelector(`input[name=dir][value="${sim.sentido}"]`).checked = true;

  let st = 'Pronto', cor = '#e0b400';
  if (sim.estado === 'operando') {
    const dif = sim.refHz - l.rampaHz;
    st = Math.abs(dif) < 0.2 ? 'Operando' : dif > 0 ? 'Acelerando' : 'Desacelerando'; cor = '#2edb55';
  } else if (sim.estado === 'parando') { st = 'Desacelerando'; cor = '#2edb55'; }
  else if (sim.estado === 'falha') { st = 'Falha'; cor = '#ff3b3b'; }
  $('stTxt').textContent = st; $('led').style.background = cor; $('led').style.boxShadow = `0 0 10px ${cor}`;
  $('perfil').textContent = sim.carga < .4 ? 'Carga Leve' : sim.carga < .7 ? 'Carga Média' : sim.carga <= 1 ? 'Carga Pesada' : 'Sobrecarga';
  $('alTxt').textContent = sim.alarme ? `FALHA: ${sim.alarme}` : sim.limCorrente ? 'Limitando a corrente (P0135)' : sim.alarmeIxt ? 'ALARME: A0046 sobrecarga no motor' : sim.ixt > 0.02 ? `Sobrecarga Ixt ${Math.round(sim.ixt * 100)} %` : sim.travado ? 'Sem alarmes (travado)' : 'Sem alarmes';
  $('alTxt').style.color = sim.alarme ? '#FF8A78' : sim.ixt > 0.02 ? '#FFB25A' : ''; $('alIc').textContent = sim.alarme ? '⚠' : '✔';

  const c = Math.min(110, l.cargaPct);
  $('barC').style.width = Math.min(100, c) + '%'; $('barT').textContent = Math.round(l.cargaPct) + ' %';

  const slip = Math.abs(l.fSaida) > 1 ? (1 - Math.abs(l.rpm) / (120 * l.fSaida / sim.m.polos)) * 100 : 0;
  $('tbl').innerHTML = [
    ['Estado', sim.estado], ['Tensão de saída', fmt(l.tensaoLinha, 0) + ' V'], ['Corrente', fmt(l.corrente, 1) + ' A'],
    ['Modo', NOMES[sim.modo]], ['Frequência de saída', fmt(l.fSaida) + ' Hz'], ['Velocidade de referência', Math.round(l.rpmRef) + ' rpm'], ['Erro de velocidade', Math.round(l.rpmRef - l.rpm) + ' rpm'], ['Rotação', rpm + ' rpm'], ['Escorregamento', fmt(slip, 2) + ' %'],
    ['Torque', fmt(l.torque, 1) + ' N·m'], ['Potência mecânica', fmt(l.potenciaMecanica / 1000, 2) + ' kW'],
    ['Potência elétrica (aprox.)', fmt(l.potenciaEletrica / 1000, 2) + ' kW'],
  ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
}

iniciarComparativo();
iniciarTelas();
setRef(60);
requestAnimationFrame(quadro);
window.__sim = sim;
window.__tecla = tecla;
window.__inv = inv3d;   // útil para depuração no console


// ---------- telas, menu da bancada 3D, painel do processo, gráficos e IHM ----------
var mostraTela;   // var: recebe o valor em iniciarTelas(), chamada antes desta linha
function iniciarTelas() {
  const t = criarTelas({ cena, graf, telaLig, aproxima, log, redesenhaIhm: () => { desenhado = false; } });
  mostraTela = t.mostra;
  montarGuia($('v-guia'), { ir: t.ir });
  t.inicio();
}
