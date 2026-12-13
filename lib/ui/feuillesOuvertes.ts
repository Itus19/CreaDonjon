/**
 * V4-162 (limite comblée) — une seule feuille du bas à la fois chez la joueuse.
 *
 * Trois composants posent une feuille au même endroit : la fenêtre de jet (`BandeauReaction`), les offres de
 * réaction et d'attaque d'opportunité (`OffresDeLaJoueuse`), la sauvegarde demandée (`BandeauSauvegarde`).
 * Ordre de passage : la fenêtre de jet (elle tient un jet en suspens), puis l'offre (elle tient un déplacement
 * ou un événement), puis la sauvegarde. Une feuille qui attend reste montée mais cachée (une saisie ne se perd
 * pas) et revient quand celle de devant se ferme. Pur JavaScript : aucun accès réseau, testé sans React.
 */
export type Feuille = "offre";

const ouvertes = new Set<Feuille>();
const abonnes = new Set<() => void>();

export function signalerFeuille(feuille: Feuille, ouverte: boolean): void {
  const avant = ouvertes.has(feuille);
  if (avant === ouverte) return;
  if (ouverte) ouvertes.add(feuille);
  else ouvertes.delete(feuille);
  for (const f of abonnes) f();
}

export function feuilleOuverte(feuille: Feuille): boolean {
  return ouvertes.has(feuille);
}

export function abonnerFeuilles(rappel: () => void): () => void {
  abonnes.add(rappel);
  return () => {
    abonnes.delete(rappel);
  };
}
