import { pencher } from "../decisions";
import { ambitionDe, ecartsDe, graineDuSiege, type Decideur } from "../sieges";
import type { MondeDesFigures } from "./figures";
import type { Lineages } from "./lineages";
import type { SimEvent } from "./sim/journal";
import { titulairesDuJournal } from "./titulaires";

/**
 * V4-268 — chaque trône pris par une autre maison dit par qui : la personne
 * qui l'a disputé quand la simulation y a vu une crise, sinon celle qui
 * règne après. Les lignées se tirent après la simulation : rien n'y change,
 * que ce nom. Module PUR.
 */
export function signerLesUsurpations(lineages: Lineages, journal: readonly SimEvent[], monde: MondeDesFigures): void {
  if (!monde.moeursDe) return;
  const crises = new Map<string, Decideur>();
  for (const e of journal) if (e.kind === "succession" && e.outcome === "crisis" && e.cause?.par) crises.set(`${e.stateId}:${e.year}`, e.cause.par);
  const titulaires = titulairesDuJournal(journal, { ...monde, moeursDe: monde.moeursDe });
  const etats = new Map(monde.states.map((s) => [s.id, s]));
  for (const e of lineages.events) {
    if (e.kind !== "usurpation") continue;
    const enCrise = crises.get(`${e.stateId}:${e.year}`);
    if (enCrise) {
      e.par = enCrise;
      continue;
    }
    const etat = etats.get(e.stateId);
    const ville = etat?.capitals.filter(([y]) => y <= e.year).at(-1)?.[1] ?? null;
    const s = titulaires.trone(e.stateId, e.year + 1, ville, etat?.cultureId ?? null)?.siege;
    if (!s) continue;
    const graine = graineDuSiege(monde.seed, s.genre, s.id, s.rang);
    const defaite = s.defaite !== null;
    const { raisons } = pencher("usurp", { genre: s.genre, ecarts: ecartsDe(graine), poles: s.poles, ambition: ambitionDe(graine, s.genre, s.poles, defaite), defaite });
    e.par = { genre: s.genre, id: s.id, rang: s.rang, poles: s.poles, defaite: s.defaite, raisons };
  }
}
