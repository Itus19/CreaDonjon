import { COORD_SCALE, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { dominantTerrain } from "../../voyage/terrain";
import { SeededRng } from "../../dice/rng";
import { richesseDeLaTaille } from "../history/sim/economie";
import { CAPACITE_PAR_HABITANT } from "../history/sim/monde";
import { languesDuMonde, nomLibre } from "../langue";
import { capaciteDuTerroir, lieuDe, metiersDe, type TerreDuSite } from "../milieu";
import { deriveSeed } from "../seed";
import { emplacementsDe, liensDeMer, liensDeTerre, partagerLesPays, terreDeLaCarte, terroirsDe, type LienPossible } from "../terreDeLaCarte";
import type { AbstractWorld, WorldLink, WorldSite, WorldState } from "../world";
import { baseDeNoms, climateOf, kmParUniteDeCarte, lecteurDeRessources, productivitesOf, VOLCANO_REACH_KM, zoneOf, type AzgaarExport } from "./import";

/** Le côté d'une région du climat, en km. */
const COTE_D_UNE_REGION = 300;
/** Une ville sur tant a sa page dès la création, en plus des capitales. */
const UNE_NOTABLE_SUR = 12;

/**
 * V5-68 (specs/histoire-du-monde.md §35.11, ADR 0227 point 9) — le monde d'une
 * carte générée, rempli de **nos** emplacements : leur place, leur nom, leur
 * port, leurs liens et leur région viennent de la terre et de la langue des
 * peuples, rien des villes d'Azgaar. Le départ de l'histoire (peuples, États,
 * fois) est lu sur la cellule de chaque emplacement ; V5-81 le remplacera.
 *
 * `null` : la carte ne dit pas sa terre (pas de climat par cellule), ou n'a pas
 * un seul endroit où vivre ; elle garde alors ses villes.
 */
export function avecNosEmplacements(map: AzgaarExport, carte: AbstractWorld, geo: MapGeometryBlockData): { world: AbstractWorld; geometrie: MapGeometryBlockData } | null {
  const t = terreDeLaCarte(geo);
  if (t === null) return null;
  const places = emplacementsDe(t, geo);
  if (places.length === 0) return null;
  const { cells } = map.pack;
  const idDe = (k: number) => `e-${places[k]!.cellule}`;
  const connu = (ids: Iterable<string>) => {
    const tous = new Set(ids);
    return (id: string) => (tous.has(id) ? id : null);
  };
  const peupleDe = connu(carte.cultures.map((c) => c.id));
  const foiDe = connu((carte.religions ?? []).map((r) => r.id));

  const pays = partagerLesPays(t, places.map((p) => p.cellule));
  const terroirs = terroirsDe(t, pays, places.length);
  const { states, etatDe } = etatsDeDepart(map, carte, places.map((p) => p.cellule), t, geo.cells.state);
  const capitales = new Set(states.map((s) => s.capitalSiteId));
  const productivite = productivitesOf(map, places.map((p) => cells[p.cellule]!.biome));
  const ressources = lecteurDeRessources(map, carte.seed);

  // Les noms : la langue de chaque peuple, apprise de sa base de noms (des sonorités, pas des villes).
  const langues = languesDesBases(map, carte);
  const pris = new Set<string>();
  const nommer = (cle: string, cultureId: string | null) => nomLibre(langues.get(cultureId ?? "") ?? langues.values().next().value!, "places", new SeededRng(deriveSeed(carte.seed, "emplacement", cle)), pris);

  const regionDe = (c: number) => `r-${Math.floor(t.x[c]! / COTE_D_UNE_REGION)}-${Math.floor(t.y[c]! / COTE_D_UNE_REGION)}`;
  const sites = places.map(({ cellule: c, port }, k): WorldSite => {
    const cell = cells[c]!;
    const lu = t.lieux[c]!;
    const land: TerreDuSite = { relief: lu.relief, eauVoisine: lu.eauVoisine, marais: lu.marais, terroir: Math.round(terroirs[k]!) };
    const climate = climateOf(map, { cell: c, y: cell.p?.[1] ?? geo.cells.center[2 * c + 1]! / COORD_SCALE });
    const lieu = lieuDe({ biome: lu.biome, climate, river: lu.riviere, port, land });
    const resources = ressources(idDe(k), c, lieu);
    const cultureId = peupleDe(`c-${cell.culture ?? 0}`);
    const religionId = foiDe(`r-${cell.religion ?? 0}`);
    const population = Math.max(1, Math.round(capaciteDuTerroir(land) / CAPACITE_PAR_HABITANT));
    return {
      id: idDe(k),
      name: nommer(String(c), cultureId),
      stateId: etatDe[k]!,
      cultureId,
      notable: false,
      regionId: regionDe(c),
      ...(religionId ? { religionId } : {}),
      river: lu.riviere,
      ...(productivite ? { productivity: productivite(cell.biome) } : {}),
      land,
      settlement: {
        __v: 1,
        seed: deriveSeed(carte.seed, "emplacement", c),
        population,
        zone: zoneOf(capitales.has(idDe(k)), undefined, population),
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
  const grandes = [...sites].filter((s) => !capitales.has(s.id)).sort((a, b) => b.settlement.population - a.settlement.population || a.id.localeCompare(b.id)).slice(0, Math.ceil(sites.length / UNE_NOTABLE_SUR));
  const notables = new Set([...capitales, ...grandes.map((s) => s.id)]);
  for (const s of sites) s.notable = notables.has(s.id);

  const regions = [...new Set(sites.map((s) => s.regionId!))].sort().map((id) => ({ id, name: nommer(id, sites.find((s) => s.regionId === id)!.cultureId) }));

  const ports = [...places.keys()].filter((k) => places[k]!.port);
  const enMer = liensDeMer(t, geo, ports.map((k) => places[k]!.cellule)).map((l) => ({ ...l, a: ports[l.a]!, b: ports[l.b]! }));
  const parTerre = liensDeTerre(t, pays);
  const dejaRelies = new Set(parTerre.map((l) => `${l.a}|${l.b}`));
  const lienDe = (kind: "trail" | "sea") => (l: LienPossible): WorldLink => {
    const terrain = kind === "sea" ? null : dominantTerrain(l.trace.map((c) => t.terrain[c]!));
    return { a: idDe(l.a), b: idDe(l.b), distanceKm: Math.max(1, Math.round(l.km * 10) / 10), kind, ...(terrain ? { terrain } : {}) };
  };
  const tracer = (kind: "trail" | "sea") => (l: LienPossible) => ({ kind, points: l.trace.flatMap((c) => [geo.cells.center[2 * c]!, geo.cells.center[2 * c + 1]!]) });
  const merSeule = enMer.filter((l) => !dejaRelies.has(`${l.a}|${l.b}`));

  const km = kmParUniteDeCarte(map.settings);
  const volcanoes = carte.volcanoes?.map((v) => {
    const m = map.pack.markers!.find((x) => `m-${x.i}` === v.id)!;
    const proches = places.map(({ cellule: c }, k) => ({ id: idDe(k), km: Math.hypot(t.x[c]! - m.x * km, t.y[c]! - m.y * km) })).filter((s) => s.km <= VOLCANO_REACH_KM);
    return { ...v, siteIds: proches.sort((a, b) => a.km - b.km || a.id.localeCompare(b.id)).slice(0, 200).map((s) => s.id) };
  });
  const gardes = new Set(states.map((s) => s.id));
  const world: AbstractWorld = {
    ...carte,
    states,
    sites,
    regions,
    links: [...parTerre.map(lienDe("trail")), ...merSeule.map(lienDe("sea"))],
    travelLinks: undefined,
    freeSites: undefined,
    ...(volcanoes ? { volcanoes } : {}),
    ...(carte.religions ? { religions: carte.religions.map((r) => ({ ...r, centerSiteId: centreDeLaFoi(map, r.id, sites, places.map((p) => p.cellule), t) })) } : {}),
    anchors: carte.anchors.flatMap((a) => {
      const [attackers, defenders] = [a.attackers.filter((e) => gardes.has(e)), a.defenders.filter((e) => gardes.has(e))];
      return attackers.length > 0 && defenders.length > 0 ? [{ ...a, attackers, defenders }] : [];
    }),
  };
  return {
    world,
    geometrie: {
      ...geo,
      cells: { ...geo.cells, state: geo.cells.state.map((e) => (e !== null && gardes.has(e) ? e : null)) },
      routes: [...parTerre.map(tracer("trail")), ...merSeule.map(tracer("sea"))],
      sites: places.map(({ cellule: c }, k) => ({ id: idDe(k), x: geo.cells.center[2 * c]!, y: geo.cells.center[2 * c + 1]! })),
    },
  };
}

type Cellules = readonly number[];
const laPlusProche = (t: { x: Float64Array; y: Float64Array }, rangs: readonly number[], cellules: Cellules, de: number): number | undefined =>
  rangs.reduce<number | undefined>((m, k) => {
    const d = (r: number) => Math.hypot(t.x[cellules[r]!]! - t.x[de]!, t.y[cellules[r]!]! - t.y[de]!);
    return m === undefined || d(k) < d(m) ? k : m;
  }, undefined);

/** L'État de chaque emplacement, celui de sa cellule ; la capitale, le nôtre le plus proche de la sienne. Un État sans emplacement n'existe pas au départ. */
function etatsDeDepart(map: AzgaarExport, carte: AbstractWorld, cellules: Cellules, t: { x: Float64Array; y: Float64Array }, etats: readonly (string | null)[]): { states: WorldState[]; etatDe: (string | null)[] } {
  const brut = cellules.map((c) => etats[c] ?? null);
  const bourgs = new Map<string, number>(map.pack.burgs.flatMap((b) => (b === 0 ? [] : [[`b-${b.i}`, b.cell] as const])));
  const states = carte.states.flatMap((s) => {
    const k = laPlusProche(t, [...brut.keys()].filter((r) => brut[r] === s.id), cellules, bourgs.get(s.capitalSiteId)!);
    return k === undefined ? [] : [{ ...s, capitalSiteId: `e-${cellules[k]!}` }];
  });
  return { states, etatDe: brut };
}

/** Le centre d'une foi : parmi les emplacements qui la suivent, le plus proche de la cellule où la carte la fait naître. */
function centreDeLaFoi(map: AzgaarExport, id: string, sites: readonly WorldSite[], cellules: Cellules, t: { x: Float64Array; y: Float64Array }): string | null {
  const centre = map.pack.religions?.find((r) => `r-${r.i}` === id)?.center;
  if (centre == null || map.pack.cells[centre] === undefined) return null;
  const k = laPlusProche(t, [...sites.keys()].filter((r) => sites[r]!.religionId === id), cellules, centre);
  return k === undefined ? null : sites[k]!.id;
}

/** La langue de chaque peuple, comme si ses villes portaient les noms de sa base ; sans base, tirée. */
function languesDesBases(map: AzgaarExport, carte: AbstractWorld) {
  const sites = map.pack.cultures.flatMap((c) => {
    const base = baseDeNoms(map, c.base);
    return (base?.places?.names ?? (base?.b ?? "").split(",")).flatMap((n) => (n.trim().length > 1 ? [{ name: n.trim(), cultureId: `c-${c.i}` } as WorldSite] : []));
  });
  const cultures = carte.cultures.length > 0 ? carte.cultures : [{ id: "", name: "—" }];
  return languesDuMonde({ seed: carte.seed, cultures, sites });
}
