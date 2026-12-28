import { SeededRng } from "../../dice/rng";
import type { ResumeEfface, ResumeRecit } from "../../schemas/blocks/historySummary";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import type { LieuDAventure } from "./lieuxAventure";
import type { Lineages } from "./lineages";
import { idOf } from "./sim/journal";
import type { HistoryEvent } from "./simulate";

/**
 * V4-45 (spec `histoire-du-monde.md` §20) — Ce que le résumé garde pour que
 * les peuples se souviennent chacun à leur façon : les faits qui ont eu deux
 * camps, tels qu'ils se sont passés, et les noms qu'un État a effacés, avec ce
 * qui s'en souvient ailleurs. Les versions elles-mêmes se redéduisent
 * (`recits.ts`).
 *
 * Fonctions pures, après la simulation : l'histoire ne change pas.
 */

/** Au plus tant de faits gardés de chaque genre (environ 10 Ko en tout). */
export const FAITS_PAR_GENRE = { war_end: 80, town_taken: 50, schism: 20 } as const;
/** Chaque État garde au moins ses deux dernières guerres. */
const GUERRES_PAR_ETAT = 2;
/** La chance, en pour cent, qu'un nouveau pouvoir efface le nom de l'ancien. */
const CHANCE_D_EFFACER = 60;

type FaitADeuxCamps = Extract<HistoryEvent, { kind: "war_end" | "town_taken" | "schism" }>;

function enTuple(e: FaitADeuxCamps): ResumeRecit {
  switch (e.kind) {
    case "war_end":
      return [idOf(e), e.attackers, e.defenders, e.winner === null ? 0 : e.winner === "attackers" ? 1 : 2, e.deaths ?? null, e.siteIds[0] ?? null, null];
    case "town_taken":
      return [idOf(e), [e.toStateId], [e.fromStateId], 1, null, e.siteId, null];
    case "schism":
      return [idOf(e), [e.religionId], [e.parentId], 0, null, e.siteIds[0] ?? null, [e.stateId, e.name, e.parentName]];
  }
}

const parties = (e: FaitADeuxCamps): string[] => (e.kind === "war_end" ? [...e.attackers, ...e.defenders] : e.kind === "town_taken" ? [e.toStateId, e.fromStateId] : e.stateId === null ? [] : [e.stateId]);

/** Les faits à deux camps que le résumé garde : ceux des légendes d'abord, puis les derniers de chaque État, puis les plus récents. */
export function faitsDesDeuxCamps(events: readonly HistoryEvent[], enLegende: ReadonlySet<string>): ResumeRecit[] {
  const out: FaitADeuxCamps[] = [];
  for (const kind of ["war_end", "town_taken", "schism"] as const) {
    const duGenre = events.filter((e): e is FaitADeuxCamps => e.kind === kind).sort((a, b) => b.year - a.year || (idOf(a) < idOf(b) ? -1 : 1));
    const vus = new Map<string, number>();
    const prioritaires: FaitADeuxCamps[] = [];
    const autres: FaitADeuxCamps[] = [];
    for (const e of duGenre) {
      const utile = parties(e).some((p) => (vus.get(p) ?? 0) < GUERRES_PAR_ETAT);
      for (const p of parties(e)) vus.set(p, (vus.get(p) ?? 0) + 1);
      (enLegende.has(idOf(e)) || utile ? prioritaires : autres).push(e);
    }
    out.push(...[...prioritaires, ...autres].slice(0, FAITS_PAR_GENRE[kind]));
  }
  return out.sort((a, b) => a.year - b.year || (idOf(a) < idOf(b) ? -1 : 1)).map(enTuple);
}

/**
 * Les noms effacés : une maison chassée du trône, un culte que l'État a
 * quitté. Un par État au plus, le dernier. Un nom dont plus rien ne se
 * souviendrait n'est pas effacé : il faut une ville d'un autre État qui a
 * accueilli l'exil ou garde le culte, ou un temple oublié (V4-43).
 */
export function effacementsOf(world: AbstractWorld, p: { events: readonly HistoryEvent[]; lineages: Lineages; places: readonly LieuDAventure[] }): ResumeEfface[] {
  const etatDe = new Map(world.sites.map((s) => [s.id, s.stateId]));
  const vivants = new Set(world.states.map((s) => s.id));
  const candidats: ResumeEfface[] = [];
  for (const e of p.lineages.events) {
    if (e.kind !== "usurpation") continue;
    const nom = p.lineages.houses.find((h) => h.id === e.deposedHouseId)?.name;
    const exil = p.lineages.events.find((x) => x.kind === "exile" && x.year === e.year && x.houseId === e.deposedHouseId);
    const siteId = exil?.kind === "exile" ? exil.siteId : null;
    if (nom && siteId !== null && etatDe.get(siteId) !== e.stateId) candidats.push([0, e.deposedHouseId, nom, e.stateId, e.year, siteId, null]);
  }
  for (const e of p.events) {
    if (e.kind !== "state_religion") continue;
    const temple = p.places.find((l) => l.factId === idOf(e))?.id ?? null;
    const fidele = world.sites.find((s) => s.religionId === e.fromReligionId && s.stateId !== e.stateId)?.id ?? null;
    if (temple !== null || fidele !== null) candidats.push([1, e.fromReligionId, e.fromReligionName, e.stateId, e.year, fidele, temple]);
  }
  const parEtat = new Map<string, ResumeEfface>();
  for (const c of candidats.sort((a, b) => a[4] - b[4] || (a[1] < b[1] ? -1 : 1))) {
    if (!vivants.has(c[3])) continue;
    if (new SeededRng(deriveSeed(world.seed, "history:efface", c[3], c[1], c[4])).nextInt(100) < CHANCE_D_EFFACER) parEtat.set(c[3], c);
  }
  return [...parEtat.values()].sort((a, b) => a[4] - b[4] || (a[3] < b[3] ? -1 : 1));
}
