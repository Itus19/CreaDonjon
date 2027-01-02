import { lieuDe, metiersDe, ressourcesDe } from "../milieu";
import { deriveSeed } from "../seed";
import type { AbstractWorld, WorldSite, WorldState } from "../world";
import { CAPACITE_PAR_HABITANT, indexerMonde } from "./sim/monde";
import { richesseDeLaTaille } from "./sim/economie";
import type { WorldSimState } from "./sim/etat";
import type { SimEvent } from "./sim/journal";
import type { Simulation } from "./sim/pas";
import { liensTraces } from "./sim/routes";
import { famillePremiere } from "./sim/religions";

/**
 * V4-266 (specs/histoire-du-monde.md §34, ADR 0214) — le présent libre : le
 * monde abstrait réécrit d'après l'état final de l'histoire. La carte garde sa
 * géographie, ses peuples, ses religions et ses emplacements de villes ;
 * l'histoire écrit qui les tient, qui y vit et quels États existent.
 *
 * - Un État vivant qui tient au moins une ville est un État du monde, qu'il
 *   soit de la carte ou né en chemin ; les autres sont du passé.
 * - Un emplacement libre habité devient une ville, reliée par son sentier.
 * - V5-18 : ses chemins sont ceux que l'histoire a tracés, à leur genre ; les
 *   autres restent possibles.
 * - Une ville vide reste au monde, sans habitants ni maître : une ruine.
 *
 * La simulation est rendue avec le même partage (`passe`, maître de chaque
 * ville), pour que tout ce qui se tire d'elle (résumé, figures, instantané)
 * parle du même présent. Pur, sans dé : l'histoire a déjà tout tiré.
 */
export function mondeDuPresent(carte: AbstractWorld, sim: Simulation): { world: AbstractWorld; sim: Simulation } {
  const { state, monde } = sim;
  const rang = new Map(monde.siteIds.map((id, i) => [id, i]));
  const popDe = (i: number) => (state.sites[i]!.founded ? Math.min(10_000_000, Math.max(1, Math.round(state.population.pop[i]!))) : 0);

  // Les villes de chaque État, la plus peuplée d'abord.
  const villesDe = new Map<number, number[]>();
  state.sites.forEach((s, i) => {
    const e = state.politique.maitre[i]!;
    if (!s.founded || e < 0 || !state.states[e]!.founded || state.states[e]!.mort !== null) return;
    villesDe.set(e, [...(villesDe.get(e) ?? []), i]);
  });
  for (const villes of villesDe.values()) villes.sort((a, b) => state.population.pop[b]! - state.population.pop[a]! || a - b);

  const states: WorldState[] = [];
  const capitales = new Set<string>();
  state.states.forEach((s, e) => {
    const villes = villesDe.get(e);
    if (villes === undefined) return;
    const c = rang.get(s.capitalSiteId) ?? -1;
    const capitalSiteId = monde.siteIds[villes.includes(c) ? c : villes[0]!]!;
    capitales.add(capitalSiteId);
    states.push({ id: s.id, name: s.name, cultureId: s.cultureId, capitalSiteId });
  });
  const vivants = new Set(states.map((s) => s.id));
  const maitreDe = (i: number): string | null => {
    const id = state.sites[i]!.founded ? state.states[state.politique.maitre[i]!]?.id : undefined;
    return id !== undefined && vivants.has(id) ? id : null;
  };

  /** Ce que l'histoire a fait d'une ville : ses gens, son maître, son peuple, sa foi, et ce que sa terre nourrit (terre neuve, l'usure est dans l'état). */
  const auPresent = (site: WorldSite): WorldSite => {
    const i = rang.get(site.id)!;
    const population = popDe(i);
    const vide = population === 0;
    const religionId = vide ? site.religionId : foiDe(state, i);
    const s = site.settlement;
    const lieu = lieuDe({ biome: s.biome, climate: s.climate, river: site.river, port: s.townFeatures?.port, land: site.land });
    // Le peuple de la ville reste celui qui l'a nommée (la langue des noms en vient) ; qui y vit aujourd'hui est dans le résumé, et de là dans `peoples`.
    return {
      ...site,
      stateId: maitreDe(i),
      religionId,
      notable: false,
      // V5-17 : là où la terre décide, `land` dit ce que la ville nourrit ; on garde ses gens à la création, qui peuplent sa campagne une fois pour toutes.
      mapPopulation: monde.terreLibre ? population : Math.round(monde.capacite[i]! / monde.facteurTerre[i]! / CAPACITE_PAR_HABITANT),
      settlement: {
        ...s,
        population,
        zone: capitales.has(site.id) ? "capitale" : population >= VILLE_DES ? "ville" : "bourg",
        wealth: richesseDeLaTaille(population),
        trades: vide ? [] : metiersDe(lieu, s.resources ?? [], population, s.townFeatures?.port === true),
      },
    };
  };

  const libres = carte.freeSites ?? [];
  const habites = libres.filter((f) => state.sites[rang.get(f.id)!]!.founded);
  const sites = [
    ...carte.sites,
    ...habites.map((f): WorldSite => ({
      id: f.id,
      name: f.name,
      stateId: null,
      cultureId: f.cultureId,
      notable: false,
      ...(f.regionId === undefined ? {} : { regionId: f.regionId }),
      ...(f.river === undefined ? {} : { river: f.river }),
      ...(f.productivity === undefined ? {} : { productivity: f.productivity }),
      ...(f.religionId === undefined ? {} : { religionId: f.religionId }),
      ...(f.land === undefined ? {} : { land: f.land }),
      settlement: {
        __v: 1,
        seed: deriveSeed(carte.seed, "present-libre", f.id),
        population: 0,
        zone: "bourg",
        wealth: "modeste",
        biome: f.biome,
        ...(f.climate === undefined ? {} : { climate: f.climate }),
        resources: f.resources ?? ressourcesDe(carte.seed, f.id, lieuDe({ biome: f.biome, climate: f.climate, river: f.river, port: f.climate?.coastal })),
        peoples: [],
        trades: [],
      },
    })),
  ].map(auPresent);
  // Ont leur page dès la création : les capitales, et autant d'autres grandes villes que la carte en montrait.
  const grandes = carte.sites.filter((s) => s.notable && s.settlement.zone !== "capitale").length;
  const notables = new Set([
    ...capitales,
    ...sites
      .filter((s) => s.settlement.population > 0 && !capitales.has(s.id))
      .sort((a, b) => b.settlement.population - a.settlement.population || a.id.localeCompare(b.id))
      .slice(0, grandes)
      .map((s) => s.id),
  ]);
  for (const s of sites) s.notable = notables.has(s.id);

  const sentiers = habites.map((f) => ({ a: f.id, b: f.link.siteId, distanceKm: f.link.distanceKm, kind: "trail" as const }));
  const pris = new Set(habites.map((f) => f.id));
  const restants = libres.filter((f) => !pris.has(f.id));
  const world: AbstractWorld = {
    ...carte,
    states,
    sites,
    links: [...carte.links, ...sentiers],
    ...(monde.routesLibres ? liensTraces(carte, monde, state) : {}),
    ...(carte.travelLinks ? { travelLinks: [...carte.travelLinks, ...sentiers] } : {}),
    // Les guerres datées de la carte n'ont pas eu lieu.
    anchors: [],
    freeSites: restants.length > 0 ? restants : undefined,
  };

  const partager = (st: WorldSimState): WorldSimState => ({
    ...st,
    sites: st.sites.map((s, i) => ({ ...s, stateId: maitreDe(i) })),
    states: st.states.map((s) => ({ ...s, passe: !vivants.has(s.id) })),
  });
  const present = indexerMonde(world);
  present.capacite.set(monde.capacite);
  present.facteurTerre.set(monde.facteurTerre);
  present.boisPerdus.set(monde.boisPerdus);
  return {
    world,
    sim: { ...sim, state: partager(state), monde: present, journal: sim.journal.map((e) => fondationVraie(e, state, rang)), ...(sim.instantane ? { instantane: partager(sim.instantane) } : {}) },
  };
}

/** Une ville de cette taille n'est plus un bourg (la règle de l'import d'une carte). */
const VILLE_DES = 2_000;

/** La religion de la carte que suit la ville : un courant né en chemin compte pour celle dont il descend. */
function foiDe(state: WorldSimState, i: number): string | undefined {
  const r = state.religions;
  if (r === undefined) return undefined;
  let k = famillePremiere(r, i);
  while (k >= 0 && r.parent[k]! >= 0) k = r.parent[k]!;
  return k < 0 ? undefined : r.ids[k];
}

/**
 * Le journal nomme l'État que la carte donne à une ville qu'on fonde ou qu'on
 * quitte : juste quand la carte dit le présent, faux ici. On écrit celui qui la
 * tenait vraiment (pour une ruine, le dernier).
 */
function fondationVraie(e: SimEvent, state: WorldSimState, rang: ReadonlyMap<string, number>): SimEvent {
  if (e.kind !== "founding" && e.kind !== "refounding" && e.kind !== "ruin") return e;
  let maitre = -1;
  for (const [annee, m] of state.politique.maitres[rang.get(e.siteId) ?? -1] ?? []) {
    if (annee > e.year) break;
    if (m >= 0 || e.kind !== "ruin") maitre = m;
  }
  const stateId = state.states[maitre]?.id ?? null;
  if (stateId === e.stateId) return e;
  return e.kind === "founding" ? { ...e, stateId, isStateFounding: false } : { ...e, stateId };
}
