// Aucun écran ne bloque un joueur : le robot (tools/robot.mjs) joue en ne cliquant que sur ce que
// l'interface montre, avec des groupes décimés, et ne doit trouver ni impasse ni bouton refusé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('le robot ne trouve aucun blocage, même avec un groupe décimé', () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/robot.mjs', import.meta.url)), '10', '8', 'test'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
