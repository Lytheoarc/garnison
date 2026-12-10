// Minuteries qui tiennent quand l'onglet passe en arrière-plan. Un onglet caché ralentit ses
// minuteries (une fois par seconde, puis une fois par minute dans Chrome) : si l'hôte regarde
// Discord, le tour ennemi se traînerait et les battements partiraient trop tard. Un Web Worker
// n'est pas ralenti de la même façon. Sans Worker (Node, tests), on revient à setTimeout.

let worker = null;
const rappels = new Map();
let suivant = 0;

function ouvrirWorker() {
  if (worker !== null) return worker;
  try {
    const code = 'const m=new Map();onmessage=(e)=>{const{id,ms,annuler}=e.data;'
      + 'if(annuler){clearTimeout(m.get(id));m.delete(id);return;}'
      + 'm.set(id,setTimeout(()=>{m.delete(id);postMessage(id);},ms));};';
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    worker.onmessage = (e) => {
      const f = rappels.get(e.data);
      rappels.delete(e.data);
      f?.();
    };
  } catch {
    worker = false;
  }
  return worker;
}

/** Appelle f dans ms millisecondes. Rend une fonction qui annule. */
export function plusTard(f, ms) {
  const w = typeof Worker === 'undefined' ? false : ouvrirWorker();
  if (!w) {
    const h = setTimeout(f, ms);
    return () => clearTimeout(h);
  }
  const id = ++suivant;
  rappels.set(id, f);
  w.postMessage({ id, ms: Math.max(0, ms) });
  return () => {
    if (!rappels.delete(id)) return;
    w.postMessage({ id, annuler: true });
  };
}

/** Appelle f toutes les ms millisecondes. Rend une fonction qui arrête. */
export function regulierement(f, ms) {
  let arrete = false;
  let annuler = () => {};
  const tic = () => {
    if (arrete) return;
    f();
    if (!arrete) annuler = plusTard(tic, ms);
  };
  annuler = plusTard(tic, ms);
  return () => {
    arrete = true;
    annuler();
  };
}
