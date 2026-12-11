// Chargement de three.js (direction artistique, étape 12) : la bibliothèque 3D (version 0.170.0,
// licence MIT) est rangée dans le dépôt, sous vendor/three, et vérifiée par son empreinte avant
// d'être exécutée. Aucune dépendance npm, aucune compilation. Si le chargement échoue (pas de
// WebGL), le jeu reste en 2D.

const URL_THREE = new URL('../../vendor/three/three.module.min.js', import.meta.url).href;
const INTEGRITE_THREE = 'sha384-IDC7sAMAIMB/TZ6dgKKPPAKZ2bXXXP8+FBMBC8cU319eBhKITx+PaalhfDkDNH28';

let chargement = null;

/** Vrai si le navigateur sait dessiner en WebGL 2 (three.js en a besoin). */
export function webglDisponible() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** Rend le module three.js, chargé une seule fois. La promesse échoue sans réseau ou sans WebGL. */
export function chargerThree() {
  chargement ??= (async () => {
    if (!webglDisponible()) throw new Error('WebGL 2 indisponible');
    // Le navigateur refuse la réponse si son empreinte ne correspond pas.
    const reponse = await fetch(URL_THREE, { integrity: INTEGRITE_THREE });
    if (!reponse.ok) throw new Error(`three.js : réponse ${reponse.status}`);
    const adresse = URL.createObjectURL(new Blob([await reponse.arrayBuffer()], { type: 'text/javascript' }));
    try {
      return await import(adresse);
    } finally {
      URL.revokeObjectURL(adresse);
    }
  })();
  return chargement;
}
