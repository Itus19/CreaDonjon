import { houseNameOfTitle } from "../worldgen/history/timeline";
import { etatDuResume, villeDuResume, type HistorySummary } from "../schemas/blocks/historySummary";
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
 * V3.2-193 — avec le résumé de l'histoire simulée (`generated_world.history`),
 * il relit aussi trois autres sources de rancune :
 * - les rancunes des États au présent (V3.2-191), dans la ville en cause ;
 * - les royaumes disparus dont une maison survit, dans leur dernière capitale,
 *   contre l'État qui la tient au présent ;
 * - les villes perdues depuis moins de cent ans, contre leur nouveau maître.
 *
 * Module PUR.
 */

/** D'où vient la rancune (V3.2-193) : une usurpation, une rancune d'État, un royaume disparu, une ville perdue. */
export type GrudgeKind = "usurpation" | "etat" | "royaume_dechu" | "ville_perdue";

export interface Grudge {
  kind: GrudgeKind;
  /** La maison déchue (ou l'État, ou l'ancien maître), qui garde la rancune. */
  seeker: { id: string; name: string };
  /** La maison qui l'a renversée, et règne encore (ou l'État visé). */
  target: { id: string; name: string };
  stateId: string;
  /** La ville où vit la lignée déchue (identifiant de la carte, `settlement.siteId`). */
  exileSiteId: string;
  /** L'année de l'usurpation. */
  sinceYear: number;
  /** L'entrée de frise d'où vient la rancune. */
  sourceId: string;
  /** Pour un royaume disparu, son nom. */
  fallenStateName?: string;
}

/** Une ville perdue compte pour la rancune pendant un siècle. */
const VILLE_PERDUE_ANS = 100;

type Entry = { id: string; title?: string; date: { year: number } };

export function siftGrudges(entries: readonly Entry[], history?: HistorySummary | null): Grudge[] {
  const names = new Map<string, string>();
  const founders = new Map<string, { houseId: string; year: number }>();
  const usurpations: { id: string; year: number; stateId: string; usurper: string; deposed: string }[] = [];
  const avenements: typeof usurpations = [];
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
    // V4-44 : une maison élue ou désignée règne sans avoir rien pris ; nul n'en garde rancune.
    const a = /^history:accession:(-?\d+):([^:]+):([^:]+):([^:]+)$/.exec(e.id);
    if (a) {
      avenements.push({ id: e.id, year: Number(a[1]), stateId: a[2]!, usurper: a[3]!, deposed: a[4]! });
      continue;
    }
    const x = /^history:exile:(-?\d+):([^:]+):([^:]+)$/.exec(e.id);
    if (x) exiles.push({ year: Number(x[1]), houseId: x[2]!, siteId: x[3]! });
  }

  // La maison qui règne au présent : celle de la dernière usurpation de l'État, sinon sa maison fondatrice.
  const ordered = [...usurpations].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  const ruling = new Map<string, string>([...founders].map(([stateId, f]) => [stateId, f.houseId]));
  const montees = [...ordered, ...avenements].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  for (const u of montees) ruling.set(u.stateId, u.usurper);
  const reigning = new Set(ruling.values());

  const out: Grudge[] = [];
  for (const u of ordered) {
    if (ruling.get(u.stateId) !== u.usurper || reigning.has(u.deposed)) continue;
    const exile = exiles.filter((x) => x.houseId === u.deposed && x.year >= u.year).sort((a, b) => a.year - b.year)[0];
    if (!exile) continue;
    out.push({
      kind: "usurpation",
      seeker: { id: u.deposed, name: names.get(u.deposed) ?? u.deposed },
      target: { id: u.usurper, name: names.get(u.usurper) ?? u.usurper },
      stateId: u.stateId,
      exileSiteId: exile.siteId,
      sinceYear: u.year,
      sourceId: u.id,
    });
  }
  if (history) out.push(...rancunesDuResume(history, founders, montees, names));
  return out;
}

function rancunesDuResume(
  history: HistorySummary,
  founders: ReadonlyMap<string, { houseId: string; year: number }>,
  usurpations: ReadonlyArray<{ year: number; stateId: string; usurper: string }>,
  houseNames: ReadonlyMap<string, string>,
): Grudge[] {
  const etats = new Map(history.states.map((e) => [e[0], etatDuResume(e)]));
  const nom = (id: string) => etats.get(id)?.name ?? id;
  const villes = new Map(history.towns.map((v) => [v[0], villeDuResume(v)]));
  const ruines = new Set(history.ruins.map((r) => r[0]));
  const maitreDuPresent = (siteId: string) => villes.get(siteId)?.masters.at(-1)?.[1] ?? null;
  const out: Grudge[] = [];

  // Les rancunes des États au présent, là où une ville les porte.
  for (const [qui, contre, ville, , source] of history.grudges) {
    if (ville === null || ruines.has(ville)) continue;
    const annee = Number(/^[a-z_]+:(-?\d+):/.exec(source)?.[1] ?? history.presentYear);
    out.push({ kind: "etat", seeker: { id: qui, name: nom(qui) }, target: { id: contre, name: nom(contre) }, stateId: qui, exileSiteId: ville, sinceYear: annee, sourceId: `history:${source}` });
  }

  // Les royaumes disparus dont une maison survit : la dernière maison régnante, dans la dernière capitale.
  for (const e of etats.values()) {
    if (e.endYear === null) continue;
    const regnante = usurpations.filter((u) => u.stateId === e.stateId && u.year <= (e.endYear ?? 0)).at(-1)?.usurper ?? founders.get(e.stateId)?.houseId;
    const capitale = e.capitals.at(-1)?.[1];
    if (regnante === undefined || capitale === undefined || ruines.has(capitale)) continue;
    const maitre = maitreDuPresent(capitale);
    if (maitre === null || maitre === e.stateId) continue;
    out.push({
      kind: "royaume_dechu",
      seeker: { id: regnante, name: houseNames.get(regnante) ?? regnante },
      target: { id: maitre, name: nom(maitre) },
      stateId: e.stateId,
      exileSiteId: capitale,
      sinceYear: e.endYear,
      sourceId: `history:state_fall:${e.endYear}:${e.stateId}`,
      fallenStateName: e.name,
    });
  }

  // Les villes perdues depuis moins d'un siècle : l'ancien maître garde des fidèles sur place.
  for (const v of villes.values()) {
    const [avant, apres] = [v.masters.at(-2), v.masters.at(-1)];
    if (!avant || !apres || ruines.has(v.siteId)) continue;
    const [annee, maitre] = apres;
    const ancien = avant[1];
    if (maitre === null || ancien === null || ancien === maitre || history.presentYear - annee > VILLE_PERDUE_ANS) continue;
    out.push({ kind: "ville_perdue", seeker: { id: ancien, name: nom(ancien) }, target: { id: maitre, name: nom(maitre) }, stateId: ancien, exileSiteId: v.siteId, sinceYear: annee, sourceId: `history:ville_perdue:${annee}:${v.siteId}` });
  }
  return out;
}

/** Les deux habitants d'une rancune, selon sa source : libellés et identifiants stables. V4-235 : relus par `tortsDesRancunes`. */
export function habitantsDeLaRancune(g: Grudge, cityId: string): { heir: string; envoy: string; heirLabel: string; envoyLabel: string } {
  switch (g.kind) {
    case "usurpation":
      return {
        heir: `notable:${cityId}:rancune:${g.seeker.id}`,
        envoy: `notable:${cityId}:emissaire:${g.target.id}`,
        heirLabel: `héritier·e en exil de la maison ${g.seeker.name}`,
        envoyLabel: `émissaire de la maison ${g.target.name}`,
      };
    case "etat":
      return {
        heir: `notable:${cityId}:rancune:etat:${g.seeker.id}:${g.target.id}`,
        envoy: `notable:${cityId}:emissaire:etat:${g.target.id}`,
        heirLabel: `partisan·e de ${g.seeker.name}, qui n'oublie rien`,
        envoyLabel: `agent de ${g.target.name}`,
      };
    case "royaume_dechu":
      return {
        heir: `notable:${cityId}:rancune:royaume:${g.stateId}`,
        envoy: `notable:${cityId}:emissaire:royaume:${g.target.id}`,
        heirLabel: `héritier·e de la maison ${g.seeker.name}, qui régnait sur ${g.fallenStateName ?? g.stateId}`,
        envoyLabel: `gouverneur·e pour ${g.target.name}`,
      };
    case "ville_perdue":
      return {
        heir: `notable:${cityId}:rancune:ville:${g.seeker.id}`,
        envoy: `notable:${cityId}:emissaire:ville:${g.target.id}`,
        heirLabel: `fidèle de ${g.seeker.name}, l'ancien maître de la ville`,
        envoyLabel: `officier·e de ${g.target.name}`,
      };
  }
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
    const { heir, envoy, heirLabel, envoyLabel } = habitantsDeLaRancune(g, city.cityId);
    if (!people.some((p) => p.id === heir)) {
      people.push({ id: heir, siteId: city.cityId, motive: "revenge", archetype: "noble", poles: {}, isPlayer: false, label: heirLabel });
    }
    if (!people.some((p) => p.id === envoy)) {
      people.push({ id: envoy, siteId: city.cityId, motive: "duty", archetype: "noble", poles: {}, isPlayer: false, label: envoyLabel });
    }
    if (!relations.some((r) => r.from === heir && r.to === envoy)) relations.push({ from: heir, type: "hates", to: envoy });
  }
  return { people, relations };
}
