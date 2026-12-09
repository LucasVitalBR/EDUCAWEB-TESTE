import test from 'node:test';
import assert from 'node:assert/strict';
import { comparar } from '../src/sim/comparativo.js';

test('comparativo em 6 Hz: vetorial tem menos erro e menos queda', () => {
  const r = comparar({ ref: 6, carga: 1, boost: 3 });
  assert.ok(Math.abs(180 - r.vetorial.rpm) < Math.abs(180 - r.escalar.rpm));
  assert.equal(r.escalar.falha, null);
  assert.equal(r.vetorial.falha, null);
  assert.ok(r.escalar.queda > 0);
  console.log('quedas', r.escalar.queda.toFixed(1), r.vetorial.queda.toFixed(1), 'rpm', r.escalar.rpm.toFixed(1), r.vetorial.rpm.toFixed(1));
});

test('vetorial não desaba quando a carga entra, em nenhuma referência', () => {
  for (const ref of [3, 6, 30, 60]) {
    const r = comparar({ ref, carga: 1, boost: 3 });
    assert.ok(r.vetorial.queda < r.escalar.queda, `${ref} Hz: vetorial ${r.vetorial.queda} x escalar ${r.escalar.queda}`);
  }
});
