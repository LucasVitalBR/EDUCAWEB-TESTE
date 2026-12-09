import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulador } from '../src/sim/inversor.js';

const perto = (v, alvo, tol, msg) =>
  assert.ok(Math.abs(v - alvo) <= tol, `${msg}: obtido ${v.toFixed(2)}, esperado ${alvo} ± ${tol}`);

function regime(carga, ref = 60, t = 25) {
  const s = new Simulador();
  s.carga = carga; s.refHz = ref;
  s.ligar(); s.run(t);
  return { s, l: s.leitura() };
}

test('plena carga a 60 Hz bate com a placa: ~1760 rpm, ~8,8 A, ~4 kW', () => {
  const { l } = regime(1.0);
  perto(l.rpm, 1760, 8, 'rpm');
  perto(l.corrente, 8.8, 0.5, 'corrente');
  perto(l.potenciaMecanica / 1000, 4, 0.2, 'potência mecânica kW');
  perto(l.tensaoLinha, 380, 1, 'tensão');
});

test('a vazio: rotação ≈ síncrona e corrente baixa (só magnetização)', () => {
  const { l } = regime(0);
  perto(l.rpm, 1800, 5, 'rpm');
  assert.ok(l.corrente < 0.6 * 8.8, `corrente a vazio ${l.corrente.toFixed(1)} A`);
});

test('escorregamento cresce com a carga', () => {
  const r0 = regime(0.25).l.rpm, r1 = regime(0.5).l.rpm, r2 = regime(1.0).l.rpm;
  assert.ok(r0 > r1 && r1 > r2, `${r0} > ${r1} > ${r2}`);
});

test('relação V/f: a 30 Hz a tensão é ~metade (com boost)', () => {
  const { l } = regime(0.5, 30);
  perto(l.tensaoLinha, 380 * 0.5, 2, 'tensão a 30 Hz');
  perto(l.rpm, 900, 25, 'rpm a 30 Hz');
});

test('rampa de aceleração respeitada: em 2,5 s com rampa de 5 s (até 66 Hz) a saída é 33 Hz', () => {
  const s = new Simulador(); s.carga = 0.5; s.ligar(); s.run(2.5);
  perto(s.fSaida, 33, 0.5, 'frequência na rampa');
});

test('parar: desacelera, chega a 0 e volta ao estado pronto', () => {
  const { s } = regime(0.5, 60, 15);
  s.parar(); s.run(20);
  assert.equal(s.estado, 'pronto');
  assert.ok(Math.abs(s.leitura().rpm) < 5, `rpm final ${s.leitura().rpm}`);
});

test('sentido anti-horário inverte a rotação', () => {
  const s = new Simulador(); s.sentido = -1; s.carga = 0.5; s.ligar(); s.run(25);
  perto(s.leitura().rpm, -1771, 12, 'rpm anti-horário');
});

test('carga travada eleva muito a corrente (base para alarme de sobrecorrente)', () => {
  const s = new Simulador(); s.iLimite = Infinity; s.carga = 0.75; s.ligar(); s.run(15);
  const normal = s.leitura().corrente;
  s.travado = true; s.run(1);
  assert.ok(s.leitura().corrente > normal * 1.5, `${s.leitura().corrente} vs ${normal}`);
});

test('travamento com proteção ativa: dispara falha de sobrecorrente e reset limpa', () => {
  const s = new Simulador(); s.carga = 0.75; s.ligar(); s.run(15);
  assert.equal(s.estado, 'operando');
  s.travado = true; s.run(10);
  assert.equal(s.estado, 'falha');
  assert.equal(s.alarme, 'F0070 Sobrecorrente');
  s.reset();
  assert.equal(s.estado, 'pronto');
  assert.equal(s.alarme, null);
});

test('partida normal com carga pesada não dispara falha', () => {
  const s = new Simulador(); s.carga = 1.0; s.ligar(); s.run(20);
  assert.equal(s.estado, 'operando');
});

function vetorial(carga, ref = 60, t = 12) {
  const s = new Simulador(); assert.ok(s.setModo('vetorial'));
  s.carga = carga; s.refHz = ref; s.ligar(); s.run(t);
  return { s, l: s.leitura() };
}

test('vetorial: mantém a velocidade de referência com carga plena', () => {
  const { l, s } = vetorial(1.0);
  assert.equal(s.estado, 'operando');
  perto(l.rpm, 1800, 3, 'rpm');
  perto(l.potenciaMecanica / 1000, 4.1, 0.3, 'potência');
  assert.ok(l.corrente < 11, 'corrente ' + l.corrente);
});

test('vetorial regula melhor que o escalar em baixa velocidade', () => {
  const e = new Simulador(); e.carga = 1.0; e.refHz = 6; e.ligar(); e.run(12);
  const erroEsc = Math.abs(180 - e.leitura().rpm);
  const erroVet = Math.abs(180 - vetorial(1.0, 6).l.rpm);
  assert.ok(erroVet < 3 && erroEsc > 4 * Math.max(erroVet, 1), 'escalar ' + erroEsc + ' vetorial ' + erroVet);
});

test('vetorial: sentido anti-horário e parada', () => {
  const s = new Simulador(); s.setModo('vetorial'); s.sentido = -1; s.carga = 0.5; s.ligar(); s.run(12);
  perto(s.leitura().rpm, -1800, 4, 'rpm');
  s.parar(); s.run(12);
  assert.equal(s.estado, 'pronto');
});

test('vetorial travado: corrente limitada e desarme por sobrecarga', () => {
  const { s } = vetorial(0.75);
  s.travado = true;
  let pico = 0;
  for (let k = 0; k < 2000 && s.estado !== 'falha'; k++) { s.step(0.005); pico = Math.max(pico, s.leitura().corrente); }
  assert.equal(s.alarme, 'F0072 Sobrecarga no motor');
  assert.ok(pico < s.iLimite, 'pico ' + pico);
});

test('não troca de modo com o motor habilitado', () => {
  const s = new Simulador(); s.ligar(); s.run(1);
  assert.equal(s.setModo('vetorial'), false);
});

function quedaComPedra(modo) {
  const s = new Simulador(); s.setModo(modo); s.carga = 0.75; s.ligar(); s.run(12);
  const rpm0 = s.leitura().rpm, i0 = s.leitura().corrente;
  s.impacto(4);
  let min = rpm0, pico = i0;
  for (let k = 0; k < 400; k++) { s.step(0.005); const l = s.leitura(); min = Math.min(min, l.rpm); pico = Math.max(pico, l.corrente); }
  return { queda: rpm0 - min, subida: pico - i0, estado: s.estado };
}

test('pedra grande causa queda de rotação e pico de corrente; vetorial cai menos', () => {
  const e = quedaComPedra('escalar'), v = quedaComPedra('vetorial');
  assert.ok(e.queda > 8 && e.subida > 0.8, JSON.stringify(e));
  assert.ok(v.queda < e.queda, JSON.stringify({ e, v }));
  assert.equal(e.estado, 'operando');
  console.log('pedra grande', JSON.stringify({ e, v }));
});

test('fluxo contínuo de pedras mantém a carga média perto do ajustado, inclusive na chegada', () => {
  const s = new Simulador(); s.carga = 0.75; s.ligar(); s.run(10);
  const media = (seg) => { let soma = 0, n = 0, prox = 0; for (let t = 0; t < seg; t += 0.005) { if (t >= prox) { s.impacto(1); prox += 0.13; } s.step(0.005); soma += s.leitura().cargaPct; n++; } return soma / n; };
  const chegada = media(4), regime = media(15);
  assert.ok(chegada < 90, 'na chegada ' + chegada.toFixed(1));
  perto(regime, 77, 5, 'carga média');
});

test('inversão com o motor em operação passa por zero pela rampa e volta no outro sentido', () => {
  for (const modo of ['escalar', 'vetorial']) {
    const s = new Simulador(); s.setModo(modo); s.carga = 0.5; s.ligar(); s.run(12);
    s.inverter(-1); s.run(1); assert.equal(s.sentido, 1, modo);
    s.run(20); assert.equal(s.sentido, -1, modo); assert.equal(s.estado, 'operando', modo);
    perto(s.leitura().rpm, -1790, 40, modo);
  }
});

test('mais pedras grandes ao mesmo tempo exigem mais corrente e derrubam mais a rotação', () => {
  const efeito = (n) => {
    const s = new Simulador(); s.carga = 0.75; s.ligar(); s.run(12);
    for (let k = 0; k < n; k++) s.impacto(4);
    let pico = 0; for (let k = 0; k < 400; k++) { s.step(0.005); pico = Math.max(pico, s.leitura().corrente); }
    return pico;
  };
  const [a, b, c] = [1, 3, 6].map(efeito);
  assert.ok(b > a * 1.4 && c > b * 1.3, `${a} ${b} ${c}`);
});

test('carga alta leva a F0072 pela imagem térmica; até 110 % não desarma', () => {
  for (const modo of ['escalar', 'vetorial']) {
    const roda = (carga) => { const s = new Simulador(); s.setModo(modo); s.carga = carga; s.ligar(); s.run(modo === 'escalar' && carga > 1.2 ? 60 : 90); return s; };
    const a = roda(1.0); assert.equal(a.estado, 'operando', modo);
    const b = roda(1.5); assert.equal(b.alarme, 'F0072 Sobrecarga no motor', modo);
    b.reset(); assert.equal(b.estado, 'pronto'); assert.ok(b.ixt <= 0.7);
  }
  const s = new Simulador(); s.carga = 1.1; s.ligar(); s.run(120); assert.equal(s.estado, 'operando');
});

test('curva V/f em 5 pontos: quadrática do manual, P0138 compensa e curva inválida dá CONF', () => {
  const s = new Simulador();
  assert.ok(Math.abs(s.tensaoVfPct(30) - 50) < 0.1);
  s.boostPct = 0; s.curva.p144 = 11.1; s.curva.p143 = 44.4;
  assert.ok(Math.abs(s.tensaoVfPct(30) - 27.75) < 0.1); assert.equal(s.configErro, false);
  const rpm = (p138) => { const a = new Simulador(); a.p138 = p138; a.carga = 1; a.ligar(); a.run(20); return a.leitura().rpm; };
  assert.ok(rpm(2) > rpm(0) + 20, `${rpm(0)} ${rpm(2)}`);
  s.curva.p147 = 45; assert.equal(s.configErro, true); s.ligar(); assert.equal(s.estado, 'pronto');
});

test('VVW: dados de placa de fábrica erram a velocidade; placa correta acerta', () => {
  const rpm = (fabrica) => { const s = new Simulador(); s.setModo('vetorial'); if (fabrica) s.fabricaVVW(); s.carga = 1; s.ligar(); s.run(12); return s.leitura().rpm; };
  assert.ok(Math.abs(rpm(false) - 1800) < 5); assert.ok(rpm(true) > 1820, String(rpm(true)));
});

test('autoajuste P0408: motor parado, mede a resistência e salva em P0409', () => {
  const s = new Simulador(); s.fabricaVVW();
  assert.equal(s.iniciarAutoajuste(), false);   // só no VVW
  s.setModo('vetorial'); assert.ok(s.iniciarAutoajuste());
  s.run(4); s.ligar(); assert.equal(s.estado, 'pronto'); assert.ok(s.leitura().corrente > 2 && Math.abs(s.leitura().rpm) < 5);
  s.run(5); assert.equal(s.autoajuste, null); assert.equal(s.placa.p409, 1.6);
});

test('P0204 = 5 carrega o padrão de fábrica do manual; só com o motor parado', () => {
  const s = new Simulador(); s.p135 = 5; s.io.p263 = 0;
  assert.ok(s.carregaFabrica(60));
  assert.deepEqual([s.tAcel, s.tDesac, s.refHz, s.fMax, s.io.p263, s.p151], [10, 10, 3, 66, 1, 800]);
  s.ligar(); assert.equal(s.carregaFabrica(60), false);
});

test('P0135 baixo: a limitação de corrente reduz a frequência', () => {
  const s = new Simulador(); s.carga = 1.2; s.p135 = 8; s.ligar(); s.run(20);
  assert.equal(s.estado, 'operando'); assert.ok(s.fSaida < 55, String(s.fSaida)); assert.ok(s.leitura().corrente < 9);
});

test('desaceleração muito rápida sem regulação do barramento dá F0022; com regulação não', () => {
  const roda = (p151) => { const s = new Simulador(); s.carga = 0; s.p151 = p151; s.tDesac = 2; s.ligar(); s.run(12); s.parar(); let pico = 0; for (let k = 0; k < 2000; k++) { s.step(0.005); pico = Math.max(pico, s.ud); } return { s, pico }; };
  const a = roda(1200), b = roda(700);
  console.log('Ud pico', a.pico.toFixed(0), b.pico.toFixed(0), a.s.alarme, b.s.alarme);
  assert.equal(a.s.alarme, 'F0022 Sobretensão no barramento CC'); assert.equal(b.s.alarme, null);
});

test('2ª rampa, rampa S e frequência evitada', () => {
  const a = new Simulador(); a.carga = 0.3; a.p105 = 1; a.p102 = 20; a.ligar(); a.run(5); perto(a.fSaida, 16.5, 1, '2ª rampa');
  const s = new Simulador(); s.carga = 0.3; s.p104 = 1; s.ligar(); s.run(1); assert.ok(s.fSaida < 9, 'S ' + s.fSaida); s.run(10); perto(s.fSaida, 60, 0.1, 'S chega');
  const e = new Simulador(); e.carga = 0.3; e.p306 = 3; e.refHz = 29; e.ligar(); e.run(8); perto(e.fSaida, 27, 0.1, 'evitada');
});

test('frenagem CC na partida e na parada', () => {
  const s = new Simulador(); s.carga = 0.3; s.p299 = 2; s.p300 = 2; s.ligar(); s.run(1);
  assert.equal(s.fSaida, 0); assert.equal(s.p006, 6); assert.ok(s.leitura().corrente > 1);
  s.run(10); assert.equal(s.p006, 1); s.parar(); let freou = false; for (let k = 0; k < 4000 && s.estado !== 'pronto'; k++) { s.step(0.005); if (s.p006 === 6) freou = true; }
  assert.ok(freou); assert.equal(s.estado, 'pronto');
});

test('histórico de falha, auto-reset, P0156 e F0033 sem motor', () => {
  const s = new Simulador(); s.p340 = 3; s.ligar(); s.run(12); s.travado = true; s.run(1);
  assert.equal(s.falhaAtual, 70); s.run(4); assert.equal(s.estado, 'pronto'); assert.equal(s.falhaAtual, 0); assert.equal(s.ultimaFalha, 70);
  const b = new Simulador(); b.p156 = 6; b.ligar(); b.run(60); assert.equal(b.alarme, 'F0072 Sobrecarga no motor');
  const c = new Simulador(); c.setModo('vetorial'); c.semMotor = true; c.iniciarAutoajuste(); c.run(4); assert.equal(c.falhaAtual, 33);
});

test('P0178 no V/f reduz a tensão de saída', () => {
  const v = (p) => { const s = new Simulador(); s.placa.p178 = p; s.carga = 0.2; s.refHz = 30; s.ligar(); s.run(12); return s.leitura().tensaoLinha; };
  assert.ok(Math.abs(v(80) - 0.8 * v(100)) < 1);
});
