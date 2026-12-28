import type { MorceauDeRecit } from "@/src/core/ai/conteuse";

/**
 * V4-18 — Le récit qui s'écrit, tel que l'écran solo le montre avant que le fil
 * soit relu. Il est tenu hors de React : quatre gestes différents le reçoivent
 * (barre, pastille, carte de quête, « Raconter ce tour ») et un seul composant
 * le montre, sans redessiner tout l'écran à chaque mot.
 *
 * Un aperçu seulement : le fil relu (`session_events`) le remplace.
 */
let texte: string | null = null;
let fini = false;
const ecoutes = new Set<() => void>();

function poser(suivant: string | null) {
  if (texte === suivant) return;
  texte = suivant;
  for (const e of ecoutes) e();
}

export function lireRecitEnCours(): string | null {
  return texte;
}

export function abonnerRecitEnCours(surChangement: () => void): () => void {
  ecoutes.add(surChangement);
  return () => ecoutes.delete(surChangement);
}

export function recevoirMorceau(morceau: MorceauDeRecit): void {
  // Le premier morceau d'un nouveau récit efface l'ancien, si le fil ne l'a pas encore remplacé.
  const avant = fini ? "" : (texte ?? "");
  fini = false;
  poser(avant.slice(0, morceau.garde) + morceau.texte);
}

/** Le récit est entier (ou manqué) : l'aperçu reste jusqu'à la prochaine lecture du fil. `final` : le texte qui fait foi. */
export function finirRecit(final: string | null): void {
  fini = true;
  poser(final === null ? null : texte === null ? null : final);
}

/** À appeler quand le fil vient d'être relu : il montre désormais ce récit. Un récit encore en cours n'est pas touché. */
export function effacerRecitFini(): void {
  if (!fini) return;
  fini = false;
  poser(null);
}

/** Branche la lecture d'un récit à venir sur cet aperçu. */
export function suivreRecit<T extends { narration: { text: string } | null } | null>(recit: Promise<T>): Promise<T> {
  return recit.then((r) => {
    finirRecit(r?.narration?.text ?? null);
    return r;
  });
}
