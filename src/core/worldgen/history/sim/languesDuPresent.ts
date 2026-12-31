import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { ESPECE_DE_LA_LANGUE } from "../../../rules/languesDesRegles";
import type { AbstractWorld } from "../../world";
import type { WorldSimState } from "./etat";
import { calculerCommerce, travailEconomie } from "./economie";
import type { MondeSim } from "./monde";

type Langues = NonNullable<NonNullable<HistorySummary["present"]>["languages"]>;

/**
 * V4-375 (`specs/societes.md` §1.10) — qui parle quoi au présent, au réglage
 * `langues` par peuple. Tout se lit dans l'état final, sans dé et sans rien
 * changer à l'histoire : la langue de commerce d'une région est celle de l'État
 * dont les villes y font le plus de négoce, celle de culte vient de la ville où
 * la religion est née, une langue savante va au peuple le plus ancien de son
 * espèce (le premier que nul autre n'a fait naître).
 */
export function languesDuPresent(state: WorldSimState, monde: MondeSim, world: AbstractWorld, present: number): Langues {
  const rang = new Map(world.cultures.map((c, k) => [c.id, k]));
  const deLEtat = (e: number): number | undefined => rang.get(state.states[e]?.cultureId ?? "");

  const t = travailEconomie(state, monde);
  calculerCommerce(state, present, monde, t);
  const negoce = new Map<number, Map<number, number>>();
  monde.siteIds.forEach((_, i) => {
    const e = state.politique.maitre[i];
    if (!state.sites[i].founded || e < 0 || deLEtat(e) === undefined) return;
    // Une ville sans route pèse un peu : une région coupée de tout garde une langue de commerce.
    let volume = 1e-6;
    for (let v = 0; v < monde.voisins[i].length; v++) volume += t.volume[t.debut[i] + v];
    const region = negoce.get(monde.region[i]) ?? new Map<number, number>();
    region.set(e, (region.get(e) ?? 0) + volume);
    negoce.set(monde.region[i], region);
  });
  const trade = [...negoce].sort(([a], [b]) => a - b).map(([r, etats]): [string, number] => {
    const [premier] = [...etats].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    return [monde.regionIds[r], deLEtat(premier[0])!];
  });

  const courts = state.states.flatMap((s, e): [string, number][] => {
    const k = deLEtat(e);
    return s.founded && s.mort === null && k !== undefined ? [[s.id, k]] : [];
  });

  const peupleDuSite = new Map(world.sites.map((s) => [s.id, s.cultureId]));
  const centre = new Map((world.religions ?? []).map((x) => [x.id, x.centerSiteId]));
  const f = state.religions;
  const cults = (f?.ids ?? []).flatMap((id, k): [string, number][] => {
    // Un courant garde la langue de la religion de la carte dont il descend.
    let mere = k;
    while (f!.parent[mere] >= 0) mere = f!.parent[mere];
    const siege = centre.get(f!.ids[mere]);
    const p = siege ? rang.get(peupleDuSite.get(siege) ?? "") : undefined;
    return p === undefined ? [] : [[id, p]];
  });

  const scholarly = Object.entries(ESPECE_DE_LA_LANGUE).flatMap(([langue, espece]): [string, number][] => {
    const siens = world.cultures.filter((c) => c.species?.key === espece);
    const ancien = siens.find((c) => !c.parentId) ?? siens[0];
    return ancien ? [[langue, rang.get(ancien.id)!]] : [];
  });

  return { peoples: world.cultures.map((c) => [c.id, c.name, c.parentId ?? null]), trade, courts, cults, scholarly };
}
