/**
 * V3.2-246 — chronométrage par étape, en DÉVELOPPEMENT seulement et sur
 * demande (`CREADONJON_MESURE=1 npm run dev`), comme `measuredFetch`.
 *
 * `chronometre("tour")` rend une fonction `marque(etape)` : chaque appel écrit
 * une ligne `[mesure] {"cadre","tour","etape","debut","ms"}`, la durée écoulée
 * depuis la marque précédente (ou depuis la création du chronomètre). La
 * ligne ne porte jamais de texte de joueur, de jeton ni de clé : seulement des
 * noms d'étape écrits en dur. `scripts/analyse-mesure.ts` range ensuite les
 * requêtes à la base dans la fenêtre de chaque étape.
 *
 * Hors de ce mode, `marque` ne fait rien : aucune ligne, rien ne change en
 * production.
 */
export function mesureActive(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.CREADONJON_MESURE === "1";
}

let compteur = 0;

export function chronometre(cadre: string): (etape: string) => void {
  if (!mesureActive()) return () => {};
  // Un numéro par chronomètre : deux tours qui se chevauchent restent séparables.
  const tour = ++compteur;
  let dernier = Date.now();
  return (etape) => {
    const maintenant = Date.now();
    console.info(`[mesure] ${JSON.stringify({ cadre, tour, etape, debut: dernier, ms: maintenant - dernier })}`);
    dernier = maintenant;
  };
}

/** Une étape isolée (un appel d'IA) : sa durée propre, quel que soit ce qui tourne autour. */
export async function mesurer<T>(cadre: string, etape: string, fn: () => Promise<T>): Promise<T> {
  if (!mesureActive()) return fn();
  const marque = chronometre(cadre);
  try {
    return await fn();
  } finally {
    marque(etape);
  }
}
