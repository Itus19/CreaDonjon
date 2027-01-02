/**
 * V4-264 — la vitesse de la machine, pour que les budgets de temps veuillent
 * dire la même chose partout. Le même calcul prend 0,2 s dans un conteneur et
 * deux à quatre fois plus sur un portable sur batterie : un budget en
 * millisecondes n'y juge que la machine. Un budget se compte donc en
 * **étalons**, le temps de ce petit travail fixe qui ressemble à celui d'une
 * couche : des tableaux de nombres lus au hasard, et des objets dans une table.
 *
 * Ne jamais changer ce travail : tous les budgets sont comptés avec.
 */
function unTravail(): number {
  const nombres = new Float64Array(70_000);
  let s = 1;
  for (let i = 0; i < 10_000_000; i++) {
    s = (s * 1_103_515_245 + 12_345) & 0x7fffffff;
    const j = s % 70_000;
    nombres[j] = nombres[j] * 0.999 + Math.exp(-(s % 7));
  }
  const table = new Map<string, { v: number; l: number[] }>();
  for (let i = 0; i < 150_000; i++) table.set(`k${i % 50_000}`, { v: i, l: [i, i + 1] });
  return nombres[s % 70_000] + table.size;
}

/** Combien de millisecondes dure un étalon ici : le meilleur de cinq, moteur chaud. */
export function dureeDUnEtalon(): number {
  let meilleur = Infinity;
  for (let k = 0; k < 5; k++) {
    const t = performance.now();
    unTravail();
    meilleur = Math.min(meilleur, performance.now() - t);
  }
  return meilleur;
}
