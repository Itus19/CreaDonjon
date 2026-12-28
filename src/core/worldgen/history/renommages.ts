import { SeededRng } from "../../dice/rng";
import { nomLibre, type Langue } from "../langue";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { idOf, importanceOf, type ContexteImportance, type SimEvent } from "./sim/journal";
import type { MondeSim } from "./sim/monde";
import type { WorldSimState } from "./sim/etat";

/**
 * V4-37 (specs/histoire-du-monde.md §16.4) — les villes qui ont changé de nom
 * avec leur maître. Le nom de la carte est celui du présent : on remonte donc
 * le temps, et chaque conquête par un autre peuple peut donner à la ville un
 * nom d'avant, dans la langue de qui la tenait. Après coup, sans peser sur la
 * simulation.
 */

/** Une conquête compte si la ville est tenue au moins tant d'années. */
const TENUE_ANS = 50;
/** Une conquête tenue renomme une ville sur tant ; toujours, si la ville a pris les usages du vainqueur (V4-36). */
const UNE_SUR = 6;
/** Au plus tant de noms perdus par ville : au-delà, personne ne s'en souvient. */
const NOMS_PERDUS_MAX = 2;

export type Renommage = Extract<SimEvent, { kind: "town_renamed" }>;

export function renommagesDesVilles(sim: { journal: readonly SimEvent[]; state: WorldSimState; monde: MondeSim }, world: AbstractWorld, langues: ReadonlyMap<string, Langue>, ctx?: ContexteImportance): Renommage[] {
  const { state, monde } = sim;
  const prises = new Map<string, SimEvent>();
  const usages = new Map<string, SimEvent[]>();
  for (const e of sim.journal) {
    if (e.kind === "town_taken") prises.set(`${e.siteId}:${e.toStateId}:${e.year}`, e);
    if (e.kind === "response" && e.trace === "conqueror_ways") for (const id of e.siteIds) usages.set(id, [...(usages.get(id) ?? []), e]);
  }
  const pris = new Set([...world.sites, ...(world.freeSites ?? [])].map((s) => s.name.toLowerCase()));
  const langueDe = (e: number) => {
    const culture = e < 0 ? null : (state.states[e]?.cultureId ?? null);
    return culture === null ? null : { culture, langue: langues.get(culture) };
  };
  const out: Renommage[] = [];
  for (const site of [...world.sites].sort((a, b) => a.id.localeCompare(b.id))) {
    const i = monde.siteIds.indexOf(site.id);
    if (i < 0) continue;
    const maitres = state.politique.maitres[i];
    const rng = new SeededRng(deriveSeed(world.seed, "history:renommages", site.id));
    let nom = site.name;
    let perdus = 0;
    for (let k = maitres.length - 1; k > 0 && perdus < NOMS_PERDUS_MAX; k--) {
      const [annee, e] = maitres[k];
      const avant = langueDe(maitres[k - 1][1]);
      const apres = langueDe(e);
      if (!avant?.langue || !apres || avant.culture === apres.culture) continue;
      const fin = maitres[k + 1]?.[0] ?? world.presentYear;
      const usage = usages.get(site.id)?.find((r) => r.year >= annee && r.year < fin);
      const tire = rng.nextInt(UNE_SUR) === 0;
      if (usage === undefined && (!tire || fin - annee < TENUE_ANS)) continue;
      const prise = prises.get(`${site.id}:${state.states[e].id}:${annee}`);
      const cause = usage ?? prise;
      // Une ville donnée par un traité ou un ralliement garde son nom : personne ne l'a prise.
      if (cause === undefined) continue;
      const ancien = nomLibre(avant.langue, "places", rng, pris);
      const event = { kind: "town_renamed" as const, year: usage?.year ?? annee, siteId: site.id, stateId: state.states[e].id, from: ancien, to: nom };
      out.push({ ...event, importance: importanceOf(event, ctx), cause: { kind: "conquete", because: [idOf(cause)] } });
      nom = ancien;
      perdus++;
    }
  }
  return out.sort((a, b) => a.year - b.year || a.siteId.localeCompare(b.siteId));
}
