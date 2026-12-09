import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulador } from '../src/sim/inversor.js';
import { HMI } from '../src/hmi/hmi.js';

const nova = () => { const s = new Simulador(); const avisos = []; return { s, h: new HMI(s, (m) => avisos.push(m)), avisos }; };
const apertar = (h, ...k) => k.forEach((x) => h.tecla(x));
const irPara = (h, cod) => { for (let i = 0; i < 400 && h.display().principal !== cod; i++) h.tecla('up'); assert.equal(h.display().principal, cod); };

test('monitoração: ▲▼ mudam a referência e respeitam P0133/P0134', () => {
  const { s, h } = nova();
  apertar(h, 'down', 'down'); assert.equal(s.refHz, 59);
  for (let i = 0; i < 40; i++) h.tecla('up'); assert.equal(s.refHz, 66);
  for (let i = 0; i < 200; i++) h.tecla('down'); assert.equal(s.refHz, 3);
});

test('edita P0100 em três níveis; ENTER salva e ESC cancela', () => {
  const { s, h } = nova();
  apertar(h, 'menu', 'menu'); irPara(h, 'P0100');
  apertar(h, 'menu', 'up', 'up', 'back'); assert.equal(s.tAcel, 5);
  apertar(h, 'menu', 'up', 'up', 'menu'); assert.equal(s.tAcel, 5.2);
  assert.equal(h.nivel, 2);
  apertar(h, 'back', 'back'); assert.equal(h.nivel, 0);
});

test('somente leitura e parâmetro cfg com motor girando são bloqueados', () => {
  const { s, h, avisos } = nova();
  apertar(h, 'menu', 'menu'); irPara(h, 'P0001'); h.tecla('menu'); assert.equal(h.nivel, 2); assert.match(avisos.at(-1), /somente leitura/);
  s.ligar(); s.run(1); irPara(h, 'P0202'); h.tecla('menu');
  assert.equal(h.nivel, 2); assert.match(avisos.at(-1), /motor parado/);
});

test('P0202 = 5 ativa o vetorial com o motor parado', () => {
  const { s, h } = nova();
  apertar(h, 'menu', 'menu'); irPara(h, 'P0202'); apertar(h, 'menu', 'up', 'menu');
  assert.equal(s.modo, 'vetorial');
});

test('falha aparece como código no display', () => {
  const { s, h } = nova();
  s.ligar(); s.run(15); s.travado = true; s.run(10);
  assert.equal(h.display().principal, 'F0070');
});

test('PARAM traz os parâmetros do manual; os não simulados não editam', () => {
  const { h, avisos } = nova();
  apertar(h, 'menu', 'menu'); assert.ok(h.lista().length > 300);
  irPara(h, 'P0136'); irPara(h, 'P0153'); h.tecla('menu');
  assert.equal(h.display().secundario, '----'); assert.match(avisos.at(-1), /não é simulado/);
});

test('atalho irPara abre o parâmetro digitado e recusa número inexistente', () => {
  const { h } = nova();
  assert.ok(h.irPara(100)); assert.equal(h.display().principal, 'P0100'); assert.equal(h.nivel, 2);
  assert.equal(h.irPara(9999), false); assert.equal(h.display().principal, 'P0100');
});

test('P0202 = 5 abre o start-up orientado em P0399', () => {
  const { h } = nova();
  h.irPara(202); apertar(h, 'menu', 'up', 'menu');
  assert.equal(h.display().menu, 'STARTUP'); assert.equal(h.display().principal, 'P0399');
});

test('senha bloqueia a edição e P0205 troca o display principal', () => {
  const { s, h, avisos } = nova();
  s.senha = 5; s.acesso = 0; h.irPara(100); h.tecla('menu'); assert.equal(h.nivel, 2); assert.match(avisos.at(-1), /Senha/);
  s.acesso = 5; h.tecla('menu'); assert.equal(h.nivel, 3);
  apertar(h, 'back', 'back', 'back'); s.p205 = 100; assert.equal(h.display().principal, '5.0');
});
