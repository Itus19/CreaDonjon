import type { LigneAgenda } from "./agenda";
import type { VieSuivie, ViesSuivies } from "./filDeVieEtat";
import type { WikiWorker } from "./occupants";

/**
 * V4-274 — ce que les vies suivies changent à qui l'on trouve dans un lieu :
 * qui a quitté la ville n'y est plus, et quelqu'un d'autre a pris sa place ;
 * qui a tout perdu n'y travaille plus, mais y passe encore. Déduit de la
 * scène, sans rien écrire dans l'agenda de la partie : « Annuler ce tour » le
 * défait. Module PUR.
 */

/** Elle n'est plus là : partie, enfermée ou morte. */
export const nEstPlusLa = (v: VieSuivie): boolean => v.depart.absente !== null || v.depart.sante === "dead";
const RAISON = "la vie de cette personne a changé";

/** Une place perdue : `gone`, on ne l'y voit plus ; `regular`, on l'y croise encore, sans y travailler. */
export function travailleursApres(workers: readonly WikiWorker[], vies: ViesSuivies | undefined): WikiWorker[] {
  if (!vies) return [...workers];
  const par = new Map(vies.gens.map((v) => [v.id, v]));
  return workers.map(({ lost: _, ...w }) => {
    const v = par.get(w.entityId);
    if (!v) return w;
    // La prison ne dure qu'une saison : sa place l'attend.
    if (nEstPlusLa(v) && v.depart.absente !== "prison") return { ...w, lost: "gone" as const };
    return v.faits.some((f) => f.quoi === "ruin") && v.depart.metier === "journalier" ? { ...w, lost: "regular" as const } : w;
  });
}

/** Les états de présence de ces vies, dans la forme de l'agenda : jusqu'à nouvel ordre. `maintenant` : en heures de la partie. */
export function agendaDesVies(vies: ViesSuivies | undefined, maintenant: number, concernees: ReadonlySet<string>): LigneAgenda[] {
  return (vies?.gens ?? [])
    .filter((v) => concernees.has(v.id) && nEstPlusLa(v))
    .map((v) => ({ who: { entityId: v.id }, kind: v.depart.absente === "prison" ? ("prison" as const) : ("fled" as const), placeId: null, startsAt: Math.max(0, maintenant), endsAt: null, reason: RAISON }));
}
export const vientDuFil = (l: LigneAgenda): boolean => l.reason === RAISON && l.endsAt === null;
