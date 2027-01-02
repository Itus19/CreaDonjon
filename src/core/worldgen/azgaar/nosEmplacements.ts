import { COORD_SCALE, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { dominantTerrain } from "../../voyage/terrain";
import { SeededRng } from "../../dice/rng";
import { richesseDeLaTaille } from "../history/sim/economie";
import { CAPACITE_PAR_HABITANT } from "../history/sim/monde";
import { cleDEspeceDeLaLangue } from "../longevite";
import { languesDuMonde, nomLibre, type GenreDeNom } from "../langue";
import { capaciteDuTerroir, lieuDe, metiersDe, type TerreDuSite } from "../milieu";
import { deriveSeed } from "../seed";
import { idDeLEmplacement } from "../cheminsDeLaCarte";
import { berceauxDe, emplacementsDe, liensDeMer, liensDeTerre, partagerLesPays, partagerLesPeuples, terreDeLaCarte, terroirsDe, type Emplacement, type LienPossible, type TerreDeLaCarte } from "../terreDeLaCarte";
import type { AbstractWorld, WorldLink, WorldReligion, WorldSite } from "../world";
import type { PeupleDeCarte } from "./especesDesPeuples";
import { climateOf, kmParUniteDeCarte, lecteurDeRessources, productivitesOf, VOLCANO_REACH_KM, zoneOf, type AzgaarExport } from "./import";

export interface MondeDeNotreMain {
  world: AbstractWorld;
  geometrie: MapGeometryBlockData;
  /** Les peuples, pour l'écran : du plus étendu au moins étendu. */
  peuples: PeupleDeCarte[];
}

/** Le côté d'une région du climat, en km. */
const COTE_D_UNE_REGION = 300;
/** Une ville sur tant a sa page dès la création, en plus des capitales que l'histoire fera. */
const UNE_NOTABLE_SUR = 12;

/**
 * V5-68, V5-81 (specs/histoire-du-monde.md §35.11 et §36, ADR 0227 et 0233) —
 * le monde d'une carte générée, rempli de **nos** emplacements et de **nos**
 * peuples : la carte ne donne que sa terre et des bases de noms. Aucun État,
 * aucune guerre datée, aucune foi organisée : l'histoire les fera naître.
 *
 * `null` : la carte ne dit pas sa terre (pas de climat par cellule), ou n'a pas
 * un seul endroit où vivre ; elle garde alors ses villes.
 */
export function avecNosEmplacements(map: AzgaarExport, carte: AbstractWorld, geo: MapGeometryBlockData): MondeDeNotreMain | null {
  const t = terreDeLaCarte(geo);
  if (t === null) return null;
  const places = emplacementsDe(t, geo);
  if (places.length === 0) return null;
  const { cells } = map.pack;
  const idDe = (k: number) => idDeLEmplacement(places[k]!.cellule);
  const peuples = peuplesNes(map, carte.seed, t, places, idDe);

  const pays = partagerLesPays(t, places.map((p) => p.cellule));
  const terroirs = terroirsDe(t, pays, places.length);
  const productivite = productivitesOf(map, places.map((p) => cells[p.cellule]!.biome));
  const ressources = lecteurDeRessources(map, carte.seed);

  const regionDe = (c: number) => `r-${Math.floor(t.x[c]! / COTE_D_UNE_REGION)}-${Math.floor(t.y[c]! / COTE_D_UNE_REGION)}`;
  const sites = places.map(({ cellule: c, port }, k): WorldSite => {
    const cell = cells[c]!;
    const lu = t.lieux[c]!;
    const land: TerreDuSite = { relief: lu.relief, eauVoisine: lu.eauVoisine, marais: lu.marais, terroir: Math.round(terroirs[k]!) };
    const climate = climateOf(map, { cell: c, y: cell.p?.[1] ?? geo.cells.center[2 * c + 1]! / COORD_SCALE });
    const lieu = lieuDe({ biome: lu.biome, climate, river: lu.riviere, port, land });
    const resources = ressources(idDe(k), c, lieu);
    const sien = peuples.terres.source[c]!;
    const cultureId = peuples.ids[sien]!;
    const population = Math.max(1, Math.round(capaciteDuTerroir(land) / CAPACITE_PAR_HABITANT));
    return {
      id: idDe(k),
      name: peuples.nommer("places", String(c), cultureId),
      stateId: null,
      cultureId,
      notable: false,
      regionId: regionDe(c),
      religionId: peuples.religions[sien]!.id,
      river: lu.riviere,
      ...(productivite ? { productivity: productivite(cell.biome) } : {}),
      land,
      cradleEffortKm: Math.round(peuples.terres.effort[c]!),
      settlement: {
        __v: 1,
        seed: deriveSeed(carte.seed, "emplacement", c),
        population,
        zone: zoneOf(false, undefined, population),
        wealth: richesseDeLaTaille(population),
        biome: lu.biome,
        townFeatures: { port },
        ...(climate ? { climate } : {}),
        resources,
        peoples: [],
        trades: metiersDe(lieu, resources, population, port),
      },
    };
  });
  const grandes = [...sites].sort((a, b) => b.settlement.population - a.settlement.population || a.id.localeCompare(b.id)).slice(0, Math.ceil(sites.length / UNE_NOTABLE_SUR));
  for (const s of grandes) s.notable = true;

  const regions = [...new Set(sites.map((s) => s.regionId!))].sort().map((id) => ({ id, name: peuples.nommer("places", id, sites.find((s) => s.regionId === id)!.cultureId!) }));

  const ports = [...places.keys()].filter((k) => places[k]!.port);
  const enMer = liensDeMer(t, geo, ports.map((k) => places[k]!.cellule)).map((l) => ({ ...l, a: ports[l.a]!, b: ports[l.b]! }));
  const parTerre = liensDeTerre(t, pays);
  const dejaRelies = new Set(parTerre.map((l) => `${l.a}|${l.b}`));
  const lienDe = (kind: "trail" | "sea") => (l: LienPossible): WorldLink => {
    const terrain = kind === "sea" ? null : dominantTerrain(l.trace.map((c) => t.terrain[c]!));
    return { a: idDe(l.a), b: idDe(l.b), distanceKm: Math.max(1, Math.round(l.km * 10) / 10), kind, ...(terrain ? { terrain } : {}), ...(kind === "trail" ? { effortKm: Math.max(1, Math.round(l.effort * 10) / 10) } : {}) };
  };
  const tracer = (l: LienPossible) => ({ kind: "sea" as const, points: l.trace.flatMap((c) => [geo.cells.center[2 * c]!, geo.cells.center[2 * c + 1]!]) });
  const merSeule = enMer.filter((l) => !dejaRelies.has(`${l.a}|${l.b}`));

  const km = kmParUniteDeCarte(map.settings);
  const volcanoes = carte.volcanoes?.map((v) => {
    const m = map.pack.markers!.find((x) => `m-${x.i}` === v.id)!;
    const proches = places.map(({ cellule: c }, k) => ({ id: idDe(k), km: Math.hypot(t.x[c]! - m.x * km, t.y[c]! - m.y * km) })).filter((s) => s.km <= VOLCANO_REACH_KM);
    return { ...v, siteIds: proches.sort((a, b) => a.km - b.km || a.id.localeCompare(b.id)).slice(0, 200).map((s) => s.id) };
  });
  const villes = new Map<string | null, number>();
  for (const s of sites) villes.set(s.cultureId, (villes.get(s.cultureId) ?? 0) + 1);
  const world: AbstractWorld = {
    ...carte,
    cultures: peuples.cultures,
    religions: peuples.religions,
    states: [],
    sites,
    regions,
    links: [...parTerre.map(lienDe("trail")), ...merSeule.map(lienDe("sea"))],
    travelLinks: undefined,
    freeSites: undefined,
    ...(volcanoes ? { volcanoes } : {}),
    anchors: [],
  };
  return {
    world,
    geometrie: {
      ...geo,
      cells: { ...geo.cells, state: geo.cells.state.map(() => null) },
      // V5-18 : les chemins de terre se recalculent du relief (`cheminsDeLaCarte.ts`).
      routes: merSeule.map(tracer),
      sites: places.map(({ cellule: c }, k) => ({ id: idDe(k), x: geo.cells.center[2 * c]!, y: geo.cells.center[2 * c + 1]! })),
    },
    peuples: peuples.cultures
      .map((c, k) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null, villes: villes.get(c.id) ?? 0, proposee: peuples.especeDite[k]! }))
      .sort((a, b) => b.villes - a.villes || a.name.localeCompare(b.name)),
  };
}

/** Au-delà de cet effort entre deux berceaux, deux peuples n'ont pas d'ancêtre commun. */
const EFFORT_DE_LA_PARENTE = 1_500;

/**
 * V5-81 (§36.2, §36.3) — les peuples, nés de la terre : leur berceau, leur
 * langue (une base de noms de la carte : des sonorités, pas une société), leur
 * parenté et leur foi populaire. Le reste (formes, dieux, mœurs) se tire
 * ailleurs, par les règles qui servent déjà quand une carte n'en dit rien.
 */
function peuplesNes(map: AzgaarExport, seed: number, t: TerreDeLaCarte, places: readonly Emplacement[], idDe: (k: number) => string) {
  const berceaux = berceauxDe(t, places);
  const cellules = berceaux.map((k) => places[k]!.cellule);
  const terres = partagerLesPeuples(t, cellules);
  const ids = cellules.map((c) => `c-e${c}`);
  const sac = new SeededRng(deriveSeed(seed, "bases-de-noms"));
  const restantes: number[] = [];
  const bases = ids.map(() => {
    if (restantes.length === 0) restantes.push(...(map.nameBases ?? []).keys());
    return restantes.length === 0 ? undefined : map.nameBases![restantes.splice(sac.nextInt(restantes.length), 1)[0]!];
  });
  const parents = cellules.map((c, k) => {
    if (k === 0) return undefined;
    const { effort } = partagerLesPeuples(t, [c]);
    const proche = cellules.slice(0, k).reduce((m, b, j) => (effort[b]! < effort[cellules[m]!]! ? j : m), 0);
    return effort[cellules[proche]!]! <= EFFORT_DE_LA_PARENTE ? ids[proche] : undefined;
  });
  const sons = bases.flatMap((base, k) => (base?.places?.names ?? (base?.b ?? "").split(",")).flatMap((n) => (n.trim().length > 1 ? [{ name: n.trim(), cultureId: ids[k]! } as WorldSite] : [])));
  const langues = languesDuMonde({ seed, cultures: ids.map((id, k) => ({ id, name: id, ...(parents[k] ? { parentId: parents[k] } : {}) })), sites: sons });
  const pris = new Set<string>();
  const nommer = (genre: GenreDeNom, cle: string, peuple: string) => nomLibre(langues.get(peuple)!, genre, new SeededRng(deriveSeed(seed, genre, cle)), pris);
  const cultures: AbstractWorld["cultures"] = ids.map((id, k) => ({ id, name: nommer("people", id, id), ...(parents[k] ? { parentId: parents[k] } : {}), cradleSiteId: idDe(berceaux[k]!) }));
  const religions: WorldReligion[] = ids.map((id, k) => ({ id: `r-e${cellules[k]!}`, name: nommer("people", `foi:${id}`, id), kind: "folk", cultureId: id, centerSiteId: idDe(berceaux[k]!) }));
  return { ids, cultures, religions, terres, nommer, especeDite: bases.map((b) => cleDEspeceDeLaLangue(b?.name)) };
}
