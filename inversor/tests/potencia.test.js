import test from 'node:test';
import assert from 'node:assert/strict';
import { Potencia } from '../src/sim/potencia.js';

const monta = (fios) => { const p = new Potencia(); p.limpar(); fios.forEach(([a, b]) => p.ligar(a, b)); return p; };
const BASE = [['L1', 'R'], ['L2', 'S'], ['L3', 'T'], ['PE', 'PEe'], ['PEs', 'PEm']];
const MOT = [['U', 'U1'], ['V', 'V1'], ['W', 'W1']];

test('bancada começa pronta; com Q1 fechado não se mexe nos fios', () => {
  const p = new Potencia(); assert.equal(p.avaliar().pronto, true); assert.deepEqual(p.verificar(), []);
  assert.equal(p.ligar('L1', 'U'), false);
});
test('falta de fase na entrada não energiza', () => {
  const p = monta([...BASE.slice(1), ...MOT]); p.alternarQ1(); assert.equal(p.avaliar().energizado, false);
});
test('fases trocadas: na saída inverte o giro, na entrada não', () => {
  const s = monta([...BASE, ['U', 'V1'], ['V', 'U1'], ['W', 'W1']]); assert.equal(s.avaliar().sequencia, -1);
  const e = monta([['L2', 'R'], ['L1', 'S'], ['L3', 'T'], ...BASE.slice(3), ...MOT]); e.alternarQ1();
  assert.equal(e.avaliar().sequencia, 1); assert.equal(e.avaliar().pronto, true);
});
test('rede na saída ou curto entre fases: o disjuntor não fecha', () => {
  for (const extra of [['L1', 'U'], ['L1', 'L2']]) {
    const p = monta([...BASE, ...MOT, extra]); assert.ok(p.alternarQ1()); assert.equal(p.q1, false);
  }
});
test('sem terra funciona, mas a verificação aponta', () => {
  const p = monta([...BASE.slice(0, 3), ...MOT]); p.alternarQ1();
  assert.equal(p.avaliar().pronto, true); assert.ok(p.verificar().some((m) => m.startsWith('Aterramento')));
});
