import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulador } from '../src/sim/inversor.js';
import { Ligacoes, GABARITO, ATIVIDADES, gabarito, comandar, verificar } from '../src/sim/ligacoes.js';

function bancada() {
  const sim = new Simulador(), lig = new Ligacoes(), mem = {};
  GABARITO.forEach(([a, b]) => lig.ligar(a, b));
  let e;
  const roda = (s, rem = true) => { for (let t = 0; t < s; t += 0.005) { e = comandar(sim, lig, rem, mem); sim.step(0.005); } return e; };
  return { sim, lig, roda };
}

test('gabarito em remoto passa na verificação; em local não', () => {
  const { sim, lig } = bancada();
  assert.deepEqual(verificar(lig, sim.io, true), []);
  assert.equal(verificar(lig, sim.io, false).length, 1);
});

test('S1 liga e desliga; potenciômetro define a frequência', () => {
  const { sim, lig, roda } = bancada();
  roda(1); assert.equal(sim.estado, 'pronto');
  lig.chaves.S1 = true; lig.pot = 0.5; roda(6);
  assert.equal(sim.estado, 'operando'); assert.equal(sim.refHz, 33); assert.ok(Math.abs(sim.fSaida - 33) < 0.1);
  lig.chaves.S1 = false; roda(6); assert.equal(sim.estado, 'pronto');
});

test('DI2 inativa = horário; ativa = anti-horário, invertendo por rampa', () => {
  const { sim, lig, roda } = bancada();
  lig.chaves.S1 = true; roda(8); assert.ok(sim.leitura().rpm > 900);
  lig.chaves.S2 = true; roda(20); assert.ok(sim.leitura().rpm < -900, String(sim.leitura().rpm));
});

test('sem fios, ou em local com ajuste de fábrica, os bornes não comandam', () => {
  const { sim, lig, roda } = bancada();
  lig.chaves.S1 = true; roda(2, false); assert.equal(sim.estado, 'pronto'); assert.equal(sim.refHz, 60);
  lig.limpar(); roda(2); assert.equal(sim.estado, 'pronto');
});

test('relé de fábrica (sem falha) acende o sinaleiro; S3 reseta a falha', () => {
  const { sim, lig, roda } = bancada();
  assert.equal(roda(0.1).lampada, true);
  sim._falha('F0070 Sobrecorrente'); assert.equal(roda(0.1).lampada, false);
  lig.chaves.S3 = true; assert.equal(roda(0.1).lampada, true); assert.equal(sim.estado, 'pronto');
});

test('curto na fonte desativa as entradas', () => {
  const { lig } = bancada(); lig.chaves.S1 = true; lig.ligar('+24V', 'GND');
  const e = lig.avaliar(); assert.equal(e.curto, true); assert.equal(e.di[0], false);
});

test('contato NF fica fechado em repouso e abre quando acionado; Verificar aponta', () => {
  const { sim, lig, roda } = bancada();
  lig.tipo.S1 = 'NF'; roda(2); assert.equal(sim.estado, 'operando');
  lig.chaves.S1 = true; roda(8); assert.equal(sim.estado, 'pronto');
  assert.ok(verificar(lig, sim.io, true).some((m) => m.includes('NA')));
});

function atividade(a) {
  const sim = new Simulador(), lig = new Ligacoes(), mem = {};
  lig.montar(a); gabarito(a).forEach(([x, y]) => lig.ligar(x, y)); Object.assign(sim.io, ATIVIDADES[a].io, ATIVIDADES[a].ref ? { p222: ATIVIDADES[a].ref } : {});
  const roda = (s) => { for (let t = 0; t < s; t += 0.005) { comandar(sim, lig, true, mem); sim.step(0.005); } };
  return { sim, lig, roda };
}

test('gabarito de cada atividade passa na verificação com os parâmetros dela', () => {
  for (const a of ['dois', 'tres', 'reversao', 'multi', 'ep']) {
    const { sim, lig } = atividade(a);
    assert.deepEqual(verificar(lig, sim.io, true, a), [], a);
  }
});

test('três fios: pulso em Liga mantém (selo); pulso em Desliga (NF) para', () => {
  const { sim, lig, roda } = atividade('tres');
  roda(1); assert.equal(sim.estado, 'pronto');
  lig.chaves.S2 = true; roda(0.1); lig.chaves.S2 = false; roda(6); assert.equal(sim.estado, 'operando');
  lig.chaves.S1 = true; roda(0.1); lig.chaves.S1 = false; roda(8); assert.equal(sim.estado, 'pronto');
});

test('avanço/retorno: cada chave gira num sentido; as duas juntas param', () => {
  const { sim, lig, roda } = atividade('reversao');
  lig.chaves.S1 = true; roda(8); assert.ok(sim.leitura().rpm > 900);
  lig.chaves.S2 = true; roda(8); assert.equal(sim.estado, 'pronto');
  lig.chaves.S1 = false; roda(8); assert.ok(sim.leitura().rpm < -900);
});

test('contatos adicionados e removidos levam os fios junto', () => {
  const lig = new Ligacoes(); assert.equal(lig.adicionarContato('pulso', 'NF'), 'S4');
  lig.ligar('DI4', 'S4:13'); lig.ligar('S4:14', 'GND'); assert.equal(lig.avaliar().di[3], true);
  lig.removerContato('S4'); assert.equal(lig.fios.length, 0); assert.equal(lig.ids.length, 3);
  for (let k = 0; k < 10; k++) lig.adicionarContato('pulso'); assert.equal(lig.ids.length, 8);
});

test('multispeed: a combinação de DI2, DI3 e DI4 escolhe P0124 a P0131', () => {
  const { sim, lig, roda } = atividade('multi');
  for (let n = 0; n < 8; n++) {
    lig.chaves.S2 = !!(n & 4); lig.chaves.S3 = !!(n & 2); lig.chaves.S4 = !!(n & 1); roda(0.05);
    assert.equal(sim.refHz, [3, 10, 20, 30, 40, 50, 60, 66][n], 'combinação ' + n);
  }
  lig.chaves.S1 = true; roda(10); assert.ok(Math.abs(sim.fSaida - 66) < 0.1);
});

test('E.P.: DI3 acelera, DI4 desacelera, o valor é lembrado e as duas zeram parado', () => {
  const { sim, lig, roda } = atividade('ep');
  lig.chaves.S3 = true; roda(1); assert.equal(sim.refHz, 3, 'parado não varia');
  lig.chaves.S3 = false; lig.chaves.S1 = true; roda(0.1);
  lig.chaves.S3 = true; roda(2); lig.chaves.S3 = false; const alto = sim.refHz; assert.ok(alto > 28 && alto < 32, String(alto));
  lig.chaves.S4 = true; roda(0.5); lig.chaves.S4 = false; assert.ok(sim.refHz < alto - 5);
  const guardado = sim.refHz; lig.chaves.S1 = false; roda(6); lig.chaves.S1 = true; roda(1); assert.equal(sim.refHz, guardado);
  lig.chaves.S1 = false; roda(6); lig.chaves.S3 = lig.chaves.S4 = true; roda(0.1); assert.equal(sim.refHz, 3);
});
