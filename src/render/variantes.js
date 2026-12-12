// Le hasard du décor : des nombres stables tirés d'une case ou d'une graine. Le même endroit se dessine
// toujours pareil, sans toucher aux dés de la partie.

export const TAU = Math.PI * 2;

/** Un nombre entier stable tiré d'une case (variantes de décor ; ne touche pas aux dés de la partie). */
export function hacher(q, r, sel = 0) {
  let h = (Math.imul(q + 374761, 668265263) ^ Math.imul(r + 91, 2147483647) ^ Math.imul(sel + 7, 374761393)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Une suite de nombres entre 0 et 1, stable pour une graine donnée. */
export function tirage(graine) {
  let e = graine >>> 0 || 1;
  return () => {
    e = (Math.imul(e, 1664525) + 1013904223) >>> 0;
    return e / 4294967296;
  };
}
