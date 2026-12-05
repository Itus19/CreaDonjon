import { houseNameOfTitle } from "../worldgen/history/timeline";
import type { CastRelation } from "./casting";
import type { Notable } from "./notables";

/**
 * V3.2-115 — Le tamis : chercher des intrigues dans la chronique figée (la
 * méthode de Felt et Winnow, de Max Kreminski : l'idée, pas le code).
 *
 * Le motif cherché : « la maison A a renversé la maison B ; la lignée de B vit
 * en exil ; A règne encore ». Il donne une **rancune** : quelqu'un de la
 * maison B, là où elle vit en exil, hait la maison A. Le tamis rend cette
 * rancune comme deux habitants calculés de la ville d'exil (une personne de
 * la lignée déchue, et quelqu'un qui sert la maison au pouvoir), liés par une
 * haine. Les gabarits les distribuent comme les autres notables : une
 * vengeance y trouve son vengeur et sa cible.
 *
 * Le tamis lit les entrées que la chronique a écrites dans la frise
 * (`history:house:…`, `history:usurpation:…`, `history:exile:…`, V3.2-146) ;
 * il ne crée aucun fait, et une entrée écrite à la main n'en est pas une.
 *
 * Module PUR.
 */

export interface Grudge {
  /** La maison déchue, qui garde la rancune. */
  seeker: { id: string; name: string };
  /** La maison qui l'a renversée, et règne encore. */
  target: { id: string; name: string };
  stateId: string;
  /** La ville où vit la lignée déchue (identifiant de la carte, `settlement.siteId`). */
  exileSiteId: string;
  /** L'année de l'usurpation. */
  sinceYear: number;
  /** L'entrée de frise d'où vient la rancune. */
  sourceId: string;
}

type Entry = { id: string; title?: string; date: { year: number } };

export function siftGrudges(entries: readonly Entry[]): Grudge[] {
  const names = new Map<string, string>();
  const founders = new Map<string, { houseId: string; year: number }>();
  const usurpations: { id: string; year: number; stateId: string; usurper: string; deposed: string }[] = [];
  const exiles: { year: number; houseId: string; siteId: string }[] = [];

  for (const e of entries) {
    const house = /^history:house:([^:]+):([^:]+)$/.exec(e.id);
    if (house) {
      const name = e.title ? houseNameOfTitle(e.title) : null;
      names.set(house[1]!, name ?? house[1]!);
      const first = founders.get(house[2]!);
      if (!first || e.date.year < first.year) founders.set(house[2]!, { houseId: house[1]!, year: e.date.year });
      continue;
    }
    const u = /^history:usurpation:(-?\d+):([^:]+):([^:]+):([^:]+)$/.exec(e.id);
    if (u) {
      usurpations.push({ id: e.id, year: Number(u[1]), stateId: u[2]!, usurper: u[3]!, deposed: u[4]! });
      continue;
    }
    const x = /^history:exile:(-?\d+):([^:]+):([^:]+)$/.exec(e.id);
    if (x) exiles.push({ year: Number(x[1]), houseId: x[2]!, siteId: x[3]! });
  }

  // La maison qui règne au présent : celle de la dernière usurpation de l'État, sinon sa maison fondatrice.
  const ordered = [...usurpations].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  const ruling = new Map<string, string>([...founders].map(([stateId, f]) => [stateId, f.houseId]));
  for (const u of ordered) ruling.set(u.stateId, u.usurper);
  const reigning = new Set(ruling.values());

  const out: Grudge[] = [];
  for (const u of ordered) {
    if (ruling.get(u.stateId) !== u.usurper || reigning.has(u.deposed)) continue;
    const exile = exiles.filter((x) => x.houseId === u.deposed && x.year >= u.year).sort((a, b) => a.year - b.year)[0];
    if (!exile) continue;
    out.push({
      seeker: { id: u.deposed, name: names.get(u.deposed) ?? u.deposed },
      target: { id: u.usurper, name: names.get(u.usurper) ?? u.usurper },
      stateId: u.stateId,
      exileSiteId: exile.siteId,
      sinceYear: u.year,
      sourceId: u.id,
    });
  }
  return out;
}

/**
 * Les rancunes qui vivent dans cette ville, en habitants calculés : pour
 * chacune, une personne de la lignée déchue (motif : vengeance) et un·e
 * émissaire de la maison au pouvoir (motif : devoir), la première haïssant
 * la seconde. Leurs identifiants sont stables (`notable:<ville>:…`) : la
 * page qu'une intrigue leur donne se retrouve d'un passage à l'autre.
 */
export function grudgeNotables(grudges: readonly Grudge[], city: { cityId: string; siteId: string | undefined }): { people: Notable[]; relations: CastRelation[] } {
  const people: Notable[] = [];
  const relations: CastRelation[] = [];
  if (!city.siteId) return { people, relations };
  for (const g of grudges.filter((x) => x.exileSiteId === city.siteId)) {
    const heir = `notable:${city.cityId}:rancune:${g.seeker.id}`;
    const envoy = `notable:${city.cityId}:emissaire:${g.target.id}`;
    if (!people.some((p) => p.id === heir)) {
      people.push({ id: heir, siteId: city.cityId, motive: "revenge", archetype: "noble", poles: {}, isPlayer: false, label: `héritier·e en exil de la maison ${g.seeker.name}` });
    }
    if (!people.some((p) => p.id === envoy)) {
      people.push({ id: envoy, siteId: city.cityId, motive: "duty", archetype: "noble", poles: {}, isPlayer: false, label: `émissaire de la maison ${g.target.name}` });
    }
    relations.push({ from: heir, type: "hates", to: envoy });
  }
  return { people, relations };
}
