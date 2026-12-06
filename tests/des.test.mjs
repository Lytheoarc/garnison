// Dés à graine : reproductibles, dans les bornes, expressions comprises.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graine, suivant, Tirage, lancer } from '../src/core/des.js';

test('même graine, mêmes dés', () => {
  const a = new Tirage(graine('krahenfurt'));
  const b = new Tirage(graine('krahenfurt'));
  const sa = Array.from({ length: 50 }, () => a.d6());
  const sb = Array.from({ length: 50 }, () => b.d6());
  assert.deepEqual(sa, sb);
  assert.equal(a.alea, b.alea);
});

test('graines différentes, suites différentes', () => {
  const a = new Tirage(graine('a'));
  const b = new Tirage(graine('b'));
  const sa = Array.from({ length: 20 }, () => a.d6());
  const sb = Array.from({ length: 20 }, () => b.d6());
  assert.notDeepEqual(sa, sb);
});

test('suivant est pur : il ne change pas l\'état reçu', () => {
  const alea = graine('pur');
  const [r1, a1] = suivant(alea);
  const [r2, a2] = suivant(alea);
  assert.equal(r1, r2);
  assert.equal(a1, a2);
  assert.ok(r1 >= 0 && r1 < 1);
});

test('un D6 tombe toujours entre 1 et 6, chaque face sort', () => {
  const t = new Tirage(graine('faces'));
  const vus = new Set();
  for (let i = 0; i < 600; i++) {
    const v = t.d6();
    assert.ok(Number.isInteger(v) && v >= 1 && v <= 6);
    vus.add(v);
  }
  assert.equal(vus.size, 6);
});

test('répartition plausible : la moyenne de 6 000 D6 est proche de 3,5', () => {
  const t = new Tirage(graine('moyenne'));
  let total = 0;
  for (let i = 0; i < 6000; i++) total += t.d6();
  assert.ok(Math.abs(total / 6000 - 3.5) < 0.1);
});

test('expressions : 2D6, D3+1, D66', () => {
  const t = new Tirage(graine('expressions'));
  for (let i = 0; i < 200; i++) {
    const v = t.lancer('2D6');
    assert.ok(v >= 2 && v <= 12);
    const w = t.lancer('D3+1');
    assert.ok(w >= 2 && w <= 4);
    const d = t.lancer('D66');
    assert.ok(Math.floor(d / 10) >= 1 && Math.floor(d / 10) <= 6 && d % 10 >= 1 && d % 10 <= 6);
  }
  assert.throws(() => t.lancer('2X6'));
});

test('lancer rend le total, le nouvel état et le détail des dés', () => {
  const [total, alea, jets] = lancer(graine('detail'), '3D6');
  assert.equal(jets.length, 3);
  assert.equal(total, jets.reduce((s, j) => s + j.valeur, 0));
  assert.notEqual(alea, graine('detail'));
});
