import { quiDepuisId, type LigneAgenda } from "./agenda";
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

/** La graine d'une personne calculée (`calc-<graine>`) ; `null` : elle a une page. */
export function graineSansPage(id: string): number | null {
  const m = /^calc-(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** Une place perdue : `gone`, on ne l'y voit plus ; `regular`, on l'y croise encore, sans y travailler. */
export function travailleursApres(workers: readonly WikiWorker[], vies: ViesSuivies | undefined, lieu: string): WikiWorker[] {
  const duWiki = workers.filter((w) => graineSansPage(w.entityId) === null).map((w): WikiWorker => ({ entityId: w.entityId, ...(w.archetype ? { archetype: w.archetype } : {}), ...(w.seed === undefined ? {} : { seed: w.seed }) }));
  if (!vies) return duWiki;
  const par = new Map(vies.gens.map((v) => [v.id, v]));
  const perdu = (v: VieSuivie): WikiWorker["lost"] =>
    // La prison ne dure qu'une saison : sa place l'attend.
    nEstPlusLa(v) && v.depart.absente !== "prison" ? "gone" : v.faits.some((f) => f.quoi === "ruin") && v.depart.metier === "journalier" ? "regular" : undefined;
  const avec = (w: WikiWorker, v: VieSuivie | undefined): WikiWorker => {
    const lost = v && perdu(v);
    return lost ? { ...w, lost } : w;
  };
  // Une personne sans page n'est qu'une graine dans son lieu : elle n'y figure que si sa place est perdue.
  const sansPage = vies.gens.flatMap((v): WikiWorker[] => {
    const seed = graineSansPage(v.id);
    return seed !== null && v.lieu === lieu && perdu(v) ? [avec({ entityId: v.id, seed }, v)] : [];
  });
  return [...duWiki.map((w) => avec(w, par.get(w.entityId))), ...sansPage].slice(0, 40);
}

/** Les états de présence de ces vies, dans la forme de l'agenda : jusqu'à nouvel ordre. `maintenant` : en heures de la partie. */
export function agendaDesVies(vies: ViesSuivies | undefined, maintenant: number, concernees: ReadonlySet<string>): LigneAgenda[] {
  return (vies?.gens ?? [])
    .filter((v) => concernees.has(v.id) && nEstPlusLa(v))
    .map((v) => ({ who: quiDepuisId(v.id), kind: v.depart.absente === "prison" ? ("prison" as const) : ("fled" as const), placeId: null, startsAt: Math.max(0, maintenant), endsAt: null, reason: RAISON }));
}
export const vientDuFil = (l: LigneAgenda): boolean => l.reason === RAISON && l.endsAt === null;
