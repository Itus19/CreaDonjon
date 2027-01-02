import { z } from "zod";
import type { GeneratedWorldBlockData } from "../../schemas/blocks/generatedWorld";
import { CELL_WATER, zMapGeometryBlockData, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { zRetoucheDuMonde, type RetoucheDuMonde } from "../../schemas/blocks/mapEdits";
import { celluleDe } from "../climatDeLaCarte";
import { zWorldLink, zWorldSite, type WorldLink, type WorldSite } from "../world";
import { enKm, retoucherLaGeometrie, retoucherLeMonde } from "./monde";
import { villeLaPlusProche } from "./poser";

/**
 * V5-78 (ADR 0222, point 9 ; specs/generation-du-monde.md §12.5) — une carte
 * corrigée dans Azgaar, réimportée sur un monde qui vit déjà : la terre change,
 * l'histoire, les pages et les retouches restent. Pur.
 *
 * - La géométrie est remplacée. Une ville dont la terre a changé relit sa
 *   place, son biome, son climat, son eau ; une ville dont la terre n'a pas
 *   bougé n'est pas touchée, l'histoire a pu changer son climat.
 * - La liste des villes tirées ne change **jamais** : la simulation range ses
 *   états dans cet ordre. Une ville neuve, renommée ou effacée passe par une
 *   retouche datée, dont l'identifiant (`carte-…`) se retrouve d'une
 *   correction à l'autre : réimporter le même fichier ne fait rien deux fois.
 * - Ces retouches-là passent devant ; celles du MJ se rejouent par-dessus.
 */
export const zCarteNouvelle = z.object({
  sites: z.array(zWorldSite).min(1).max(10_000),
  links: z.array(zWorldLink).max(40_000),
  travelLinks: z.array(zWorldLink).max(40_000).optional(),
  geometrie: zMapGeometryBlockData,
});
export type CarteNouvelle = z.infer<typeof zCarteNouvelle>;

/** Une ville se reconnaît à son identifiant, et à son nom ou à sa place, à tant de kilomètres près *(choix maison)*. */
const KM_DE_LA_MEME_PLACE = 10;
/** En deçà de cette part de villes reconnues, c'est une autre carte *(choix maison)*. */
export const PART_RECONNUE = 0.5;
/** Un déplacement plus court ne se dit pas. */
const KM_QUI_SE_DISENT = 0.5;

const PREFIXE = "carte-";
export const vientDeLaCarte = (r: Pick<RetoucheDuMonde, "id">): boolean => r.id.startsWith(PREFIXE);
const idDe = (quoi: "ajout" | "nom" | "fin", siteId: string) => `${PREFIXE}${quoi}-${siteId}`;
/** Les villes qu'une carte Azgaar nomme ; celles que l'histoire a fondées ne sont sur aucun fichier. */
const surUneCarte = (id: string) => /^b-\d+$/.test(id);
/** Les villes de ce monde viennent d'un fichier d'Azgaar : on peut en réimporter la correction. Un monde né de sa terre seule (ADR 0227) a ses propres villes. */
export const natDUneCarte = (world: Pick<GeneratedWorldBlockData["world"], "sites">): boolean => world.sites.some((s) => surUneCarte(s.id));

export interface Ecarts {
  retirees: { id: string; nom: string }[];
  ajoutees: { id: string; nom: string }[];
  deplacees: { id: string; nom: string; km: number }[];
  renommees: { id: string; avant: string; nom: string }[];
  /** Effacées par un réimport d'avant, et de retour sur la carte. */
  revenues: { id: string; nom: string }[];
  /** Combien de villes changent de terre, de climat ou de rive. */
  terres: number;
  /** Les retouches du MJ qui n'ont plus d'endroit où s'ancrer. */
  orphelines: string[];
}
const zTerre = zWorldSite.pick({ river: true, productivity: true, land: true }).extend({ biome: zWorldSite.shape.settlement.shape.biome, climate: zWorldSite.shape.settlement.shape.climate, port: z.boolean().optional() });
type Terre = z.infer<typeof zTerre>;

/** Ce qu'il faut pour revenir à la carte d'avant : la terre et les longueurs, jamais l'histoire, qui a pu avancer. */
export const zCarteDAvant = z.object({
  geometrie: zMapGeometryBlockData,
  terres: z.record(z.string(), zTerre),
  liens: z.array(zWorldLink),
  voyage: z.array(zWorldLink).nullable(),
  /** Les retouches du monde telles qu'elles étaient. */
  edits: z.array(zRetoucheDuMonde),
});
export type CarteDAvant = z.infer<typeof zCarteDAvant>;
export interface Reimport {
  tire: GeneratedWorldBlockData;
  geometrie: MapGeometryBlockData;
  edits: RetoucheDuMonde[];
  ecarts: Ecarts;
  avant: CarteDAvant;
  /** Rien n'a changé : il n'y a rien à écrire. */
  identique: boolean;
}

const egal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const paire = (l: Pick<WorldLink, "a" | "b">) => (l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`);

const terreDe = (s: WorldSite): Terre => ({
  ...(s.river === undefined ? {} : { river: s.river }),
  ...(s.productivity === undefined ? {} : { productivity: s.productivity }),
  ...(s.land ? { land: s.land } : {}),
  biome: s.settlement.biome,
  ...(s.settlement.climate ? { climate: s.settlement.climate } : {}),
  ...(s.settlement.townFeatures?.port === undefined ? {} : { port: s.settlement.townFeatures.port }),
});
function avecTerre(s: WorldSite, { biome, climate, port, ...sol }: Terre): WorldSite {
  const site: WorldSite = { ...s, settlement: { ...s.settlement, biome } };
  for (const cle of ["river", "productivity", "land"] as const) delete site[cle];
  delete site.settlement.climate;
  if (climate) site.settlement.climate = climate;
  if (port !== undefined || site.settlement.townFeatures) {
    site.settlement.townFeatures = { ...site.settlement.townFeatures };
    delete site.settlement.townFeatures.port;
    if (port !== undefined) site.settlement.townFeatures.port = port;
  }
  return Object.assign(site, sol);
}

/** Ce que la carte dit de l'endroit d'une ville : si rien n'y change, sa terre ne se relit pas. */
function endroitDe(geo: MapGeometryBlockData, fleuves: ReadonlySet<number>, id: string): unknown {
  const p = geo.sites.find((s) => s.id === id);
  if (!p) return null;
  const c = celluleDe(geo, p);
  const { biome, height, water, temp, prec } = geo.cells;
  return [p.x, p.y, biome[c], height[c], water[c], temp?.[c], prec?.[c], fleuves.has(c), geo.kmPerUnit];
}
const cellulesDesFleuves = (geo: MapGeometryBlockData) => new Set(geo.rivers.flatMap((r) => r.cells));

/**
 * Les frontières du fichier, pour les États que ce monde connaît. L'import oublie un État dont la capitale est
 * effacée ; l'histoire, non : il garde les terres qu'il avait.
 */
function terresDesEtats(avant: MapGeometryBlockData, apres: MapGeometryBlockData, connus: ReadonlySet<string>): (string | null)[] {
  const lus = new Set(apres.cells.state);
  const oublies = new Set(avant.cells.state.filter((s) => s !== null && connus.has(s) && !lus.has(s)));
  return apres.cells.state.map((s, c) => {
    if (s !== null) return connus.has(s) ? s : null;
    if (oublies.size === 0 || apres.cells.water[c] !== CELL_WATER.land) return null;
    const ancien = avant.cells.state[celluleDe(avant, { x: apres.cells.center[2 * c]!, y: apres.cells.center[2 * c + 1]! })] ?? null;
    return oublies.has(ancien) ? ancien : null;
  });
}

/** Les cellules peintes par le MJ, retrouvées sur la nouvelle carte d'après leur centre ; en mer ou hors d'elle, la retouche sera orpheline. */
function peintesAilleurs(avant: MapGeometryBlockData, apres: MapGeometryBlockData, r: RetoucheDuMonde): RetoucheDuMonde {
  if (r.op !== "biome-peindre" && r.op !== "hauteur-peindre") return r;
  const centre = (geo: MapGeometryBlockData, c: number) => ({ x: geo.cells.center[2 * c]!, y: geo.cells.center[2 * c + 1]! });
  const ici = (c: number): number => {
    if (2 * c + 1 >= avant.cells.center.length) return c;
    const p = centre(avant, c);
    const meme = centre(apres, c);
    return meme.x === p.x && meme.y === p.y ? c : celluleDe(apres, p);
  };
  const cellules = [...new Set(r.cible.cellules.map(ici))];
  return egal(cellules, r.cible.cellules) ? r : { ...r, cible: { cellules } };
}

type Resultat = ({ ok: true } & Reimport) | { ok: false; raison: "autre_carte"; reconnues: number; villes: number };

export function reimporterLaCarte(p: { tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData; edits: readonly RetoucheDuMonde[]; nouvelle: CarteNouvelle; jour: number; annee: number }): Resultat {
  const { tire, nouvelle } = p;
  const { world } = tire;
  const gardee = p.edits.filter(vientDeLaCarte);
  const duMj = p.edits.filter((r) => !vientDeLaCarte(r));
  const places = new Map(p.geometrie.sites.map((s) => [s.id, s]));
  const neuves = new Map(nouvelle.sites.map((s) => [s.id, s]));
  const posees = new Map(nouvelle.geometrie.sites.map((s) => [s.id, s]));
  const tirees = new Set(world.sites.map((s) => s.id));
  const ecartKm = (id: string): number => {
    const [a, b] = [places.get(id), posees.get(id)];
    if (!a || !b) return Infinity;
    const [x, y] = [enKm(p.geometrie, a), enKm(nouvelle.geometrie, b)];
    return Math.hypot(x.x - y.x, x.y - y.y);
  };

  // 1. Est-ce bien la même carte ?
  const connues = world.sites.filter((s) => surUneCarte(s.id) && places.has(s.id));
  const renommeeAvant = new Map(gardee.flatMap((r) => (r.op === "ville-renommer" ? [[r.cible.siteId, r.valeur.nom] as const] : [])));
  const reconnues = connues.filter((s) => {
    const n = neuves.get(s.id);
    return n !== undefined && (n.name === s.name || n.name === renommeeAvant.get(s.id) || ecartKm(s.id) <= KM_DE_LA_MEME_PLACE);
  }).length;
  if (connues.length === 0 || reconnues < connues.length * PART_RECONNUE) return { ok: false, raison: "autre_carte", reconnues, villes: connues.length };

  // 2. La géométrie : celle du fichier, les villes dans notre ordre ; une ville qui n'y est plus garde sa dernière place.
  const etats = new Set(world.states.map((s) => s.id));
  const geometrie: MapGeometryBlockData = {
    ...nouvelle.geometrie,
    cells: { ...nouvelle.geometrie.cells, state: terresDesEtats(p.geometrie, nouvelle.geometrie, etats) },
    sites: p.geometrie.sites.map((s) => posees.get(s.id) ?? s),
  };

  // 3. La terre des villes reconnues.
  const [fleuvesAvant, fleuvesApres] = [cellulesDesFleuves(p.geometrie), cellulesDesFleuves(geometrie)];
  const ontLeurTerre = world.sites.some((s) => s.land);
  const terres: Record<string, Terre> = {};
  const sites = world.sites.map((s) => {
    const n = neuves.get(s.id);
    if (!n || !places.has(s.id)) return s;
    const port = n.settlement.townFeatures?.port;
    if (port === s.settlement.townFeatures?.port && egal(endroitDe(p.geometrie, fleuvesAvant, s.id), endroitDe(geometrie, fleuvesApres, s.id))) return s;
    const { land, ...lue } = terreDe(n);
    // V5-17 : un monde d'avant ne sait pas sa terre ; une seule ville qui la saurait ne se comparerait plus aux autres.
    const suivante = avecTerre(s, { ...lue, ...(land && ontLeurTerre ? { land } : {}) });
    if (egal(terreDe(suivante), terreDe(s))) return s;
    terres[s.id] = terreDe(s);
    return suivante;
  });

  // 4. Les liens : les mêmes, à leur nouvelle longueur. Les chemins du voyage suivent le fichier.
  const allonger = (liens: readonly WorldLink[], duFichier: readonly WorldLink[]): WorldLink[] => {
    const par = new Map<string, WorldLink[]>();
    for (const l of duFichier) par.set(paire(l), [...(par.get(paire(l)) ?? []), l]);
    return liens.map((l) => {
      const memes = par.get(paire(l)) ?? [];
      // Une route a pu devenir un sentier depuis : à défaut du même genre, l'autre chemin de terre.
      const lu = memes.find((x) => x.kind === l.kind) ?? memes.find((x) => (x.kind === "sea") === (l.kind === "sea"));
      const distanceKm = lu ? lu.distanceKm : etirer(l);
      return distanceKm === l.distanceKm ? l : { ...l, distanceKm };
    });
  };
  /** Un lien que le fichier ne donne plus change comme la ligne droite entre ses deux bouts. */
  const etirer = (l: WorldLink): number => {
    const avant = [places.get(l.a), places.get(l.b)];
    const apres = [l.a, l.b].map((id) => geometrie.sites.find((s) => s.id === id));
    if (!avant[0] || !avant[1] || !apres[0] || !apres[1]) return l.distanceKm;
    const droite = (geo: MapGeometryBlockData, a: { x: number; y: number }, b: { x: number; y: number }) => {
      const [u, v] = [enKm(geo, a), enKm(geo, b)];
      return Math.hypot(u.x - v.x, u.y - v.y);
    };
    const [d, e] = [droite(p.geometrie, avant[0], avant[1]), droite(geometrie, apres[0], apres[1])];
    return d === e || d === 0 ? l.distanceKm : Math.min(100_000, Math.max(0.1, Math.round(((l.distanceKm * e) / d) * 10) / 10));
  };
  const links = allonger(world.links, nouvelle.links);
  let travelLinks = world.travelLinks;
  if (travelLinks) {
    const duFichier = nouvelle.travelLinks ?? nouvelle.links;
    const voulus = new Set(duFichier.map(paire));
    const deja = new Set(travelLinks.map(paire));
    const surLesDeux = (l: WorldLink) => tirees.has(l.a) && tirees.has(l.b) && neuves.has(l.a) && neuves.has(l.b);
    travelLinks = [...allonger(travelLinks.filter((l) => voulus.has(paire(l)) || !surLesDeux(l)), duFichier), ...duFichier.filter((l) => surLesDeux(l) && !deja.has(paire(l)))];
  }
  const suivant: GeneratedWorldBlockData = { ...tire, world: { ...world, sites, links, ...(travelLinks ? { travelLinks } : {}) } };

  // 5. Les villes neuves, renommées, effacées : des retouches datées, retrouvées d'un réimport à l'autre.
  const dejaLa = new Map(gardee.map((r) => [r.id, r]));
  const quand = (id: string) => ({ id, jour: dejaLa.get(id)?.jour ?? p.jour, annee: dejaLa.get(id)?.annee ?? p.annee, palier: "monde" as const });
  const lesIds = { peuples: new Set(world.cultures.map((c) => c.id)), regions: new Set((world.regions ?? []).map((r) => r.id)), fois: new Set((world.religions ?? []).map((r) => r.id)) };
  const retireesParLeMj = new Set(duMj.flatMap((r) => (r.op === "ville-retirer" ? [r.cible.siteId] : [])));
  const vivante = (s: WorldSite) => s.settlement.population > 0;

  const ajouts: RetoucheDuMonde[] = [];
  const noms: RetoucheDuMonde[] = [];
  const effacees: { site: WorldSite; place: { x: number; y: number } }[] = [];
  for (const s of nouvelle.sites) {
    const place = posees.get(s.id);
    if (tirees.has(s.id) || !place) continue;
    const { stateId, cultureId, regionId, religionId, ...reste } = s;
    const site: WorldSite = {
      ...reste,
      notable: false,
      stateId: stateId && etats.has(stateId) ? stateId : null,
      cultureId: cultureId && lesIds.peuples.has(cultureId) ? cultureId : null,
      ...(regionId && lesIds.regions.has(regionId) ? { regionId } : {}),
      ...(religionId && lesIds.fois.has(religionId) ? { religionId } : {}),
    };
    if (!ontLeurTerre) delete site.land;
    const vers = (nouvelle.travelLinks ?? nouvelle.links)
      .filter((l) => (l.a === s.id ? tirees.has(l.b) && neuves.has(l.b) : l.b === s.id && tirees.has(l.a) && neuves.has(l.a)))
      .sort((a, b) => a.distanceKm - b.distanceKm || paire(a).localeCompare(paire(b)))[0];
    const proche = vers ? null : villeLaPlusProche({ geo: geometrie, world: { ...suivant.world, sites: sites.filter((x) => neuves.has(x.id)) } }, place);
    const lien = vers ? { b: vers.a === s.id ? vers.b : vers.a, distanceKm: vers.distanceKm, kind: vers.kind, ...(vers.terrain ? { terrain: vers.terrain } : {}) } : proche ? { b: proche.siteId, distanceKm: proche.km, kind: "trail" as const } : null;
    ajouts.push({ ...quand(idDe("ajout", s.id)), op: "ville-ajouter", cible: { x: place.x, y: place.y }, valeur: { site, ...(lien ? { lien } : {}) } });
  }
  // Une ville ajoutée par une correction, puis effacée par la suivante : elle a vécu, il en reste des ruines.
  for (const r of gardee) if (r.op === "ville-ajouter" && !neuves.has(r.valeur.site.id)) {
    ajouts.push(r);
    effacees.push({ site: r.valeur.site, place: r.cible });
  }
  for (const s of world.sites) {
    const n = neuves.get(s.id);
    if (n && n.name !== s.name) noms.push({ ...quand(idDe("nom", s.id)), op: "ville-renommer", cible: { siteId: s.id }, valeur: { nom: n.name, avant: s.name } });
    const place = places.get(s.id);
    if (!n && place && surUneCarte(s.id) && (vivante(s) || dejaLa.has(idDe("fin", s.id)))) effacees.push({ site: s, place });
  }
  const parties = new Set(effacees.map((e) => e.site.id));
  const fins = effacees.flatMap(({ site, place }): RetoucheDuMonde[] => {
    const id = idDe("fin", site.id);
    const deja = dejaLa.get(id);
    if (deja) return [deja];
    if (retireesParLeMj.has(site.id)) return [];
    const ancre = villeLaPlusProche({ geo: geometrie, world: suivant.world }, place, parties);
    const km = enKm(geometrie, place);
    return [{ ...quand(id), op: "ville-retirer", cible: { siteId: site.id }, valeur: ancre ? { ruine: { ancre, place: { i: Math.max(0, Math.floor(km.x)), j: Math.max(0, Math.floor(km.y)) } } } : {} }];
  });
  const rang = new Map(gardee.map((r, k) => [r.id, k]));
  const neufs = [...ajouts, ...noms, ...fins].map((r) => zRetoucheDuMonde.parse(r));
  // Les ajouts d'abord : une ville se retire après avoir existé. À genre égal, l'ordre d'avant.
  const ORDRE = ["ville-ajouter", "ville-renommer", "ville-retirer"];
  neufs.sort((a, b) => ORDRE.indexOf(a.op) - ORDRE.indexOf(b.op) || (rang.get(a.id) ?? Infinity) - (rang.get(b.id) ?? Infinity) || 0);
  const edits = [...neufs, ...duMj.map((r) => peintesAilleurs(p.geometrie, geometrie, r))];

  // 6. Ce qui change, pour l'écran.
  const perdues = (t: GeneratedWorldBlockData, g: MapGeometryBlockData, e: readonly RetoucheDuMonde[]) => [...retoucherLeMonde(t, e).orphelines, ...retoucherLaGeometrie(g, t.world, e).orphelines];
  const avantPerdues = new Set(perdues(tire, p.geometrie, p.edits));
  const neuf = (r: RetoucheDuMonde) => !dejaLa.has(r.id);
  const voulues = new Set(neufs.map((r) => r.id));
  const nomDe = new Map([...world.sites, ...ajouts.flatMap((r) => (r.op === "ville-ajouter" ? [r.valeur.site] : []))].map((s) => [s.id, s.name]));
  const ecarts: Ecarts = {
    retirees: fins.filter(neuf).flatMap((r) => (r.op === "ville-retirer" ? [{ id: r.cible.siteId, nom: nomDe.get(r.cible.siteId)! }] : [])),
    ajoutees: ajouts.filter(neuf).flatMap((r) => (r.op === "ville-ajouter" ? [{ id: r.valeur.site.id, nom: r.valeur.site.name }] : [])),
    deplacees: world.sites.flatMap((s) => {
      const km = neuves.has(s.id) && places.has(s.id) ? ecartKm(s.id) : 0;
      return Number.isFinite(km) && km >= KM_QUI_SE_DISENT ? [{ id: s.id, nom: s.name, km: Math.round(km * 10) / 10 }] : [];
    }),
    renommees: nomsChanges(tire, p.edits, edits),
    revenues: gardee.flatMap((r) => (r.op === "ville-retirer" && !voulues.has(r.id) ? [{ id: r.cible.siteId, nom: nomDe.get(r.cible.siteId) ?? r.cible.siteId }] : [])),
    terres: Object.keys(terres).length,
    orphelines: perdues(suivant, geometrie, edits).filter((id) => !avantPerdues.has(id)),
  };
  return {
    ok: true,
    tire: suivant,
    geometrie,
    edits,
    ecarts,
    avant: { geometrie: p.geometrie, terres, liens: world.links, voyage: world.travelLinks ?? null, edits: [...p.edits] },
    identique: egal(suivant, tire) && egal(geometrie, p.geometrie) && egal(edits, p.edits),
  };
}

/** Le nom que les corrections de la carte donnent à chaque ville : ce qui change entre deux listes de retouches. */
export function nomsChanges(tire: GeneratedWorldBlockData, avant: readonly RetoucheDuMonde[], apres: readonly RetoucheDuMonde[]): { id: string; avant: string; nom: string }[] {
  const lire = (edits: readonly RetoucheDuMonde[]) => {
    const m = new Map(tire.world.sites.map((s) => [s.id, s.name]));
    for (const r of edits.filter(vientDeLaCarte)) {
      if (r.op === "ville-ajouter") m.set(r.valeur.site.id, r.valeur.site.name);
      if (r.op === "ville-renommer") m.set(r.cible.siteId, r.valeur.nom);
    }
    return m;
  };
  const [a, b] = [lire(avant), lire(apres)];
  return [...b].flatMap(([id, nom]) => (a.has(id) && a.get(id) !== nom ? [{ id, avant: a.get(id)!, nom }] : []));
}

/** Revenir à la carte d'avant le dernier réimport. Ce que le MJ a retouché depuis reste ; l'histoire, elle, n'a jamais bougé. */
export function annulerLeReimport(p: { tire: GeneratedWorldBlockData; edits: readonly RetoucheDuMonde[]; avant: CarteDAvant }): { tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData; edits: RetoucheDuMonde[] } {
  const { avant } = p;
  const { world } = p.tire;
  const longueurs = new Map(avant.liens.map((l) => [`${paire(l)}|${l.kind}`, l.distanceKm]));
  const sites = world.sites.map((s) => (avant.terres[s.id] ? avecTerre(s, avant.terres[s.id]!) : s));
  const links = world.links.map((l) => {
    const km = longueurs.get(`${paire(l)}|${l.kind}`);
    return km === undefined || km === l.distanceKm ? l : { ...l, distanceKm: km };
  });
  const dAvant = new Map(avant.edits.map((r) => [r.id, r]));
  return {
    tire: { ...p.tire, world: { ...world, sites, links, ...(avant.voyage ? { travelLinks: avant.voyage } : {}) } },
    geometrie: avant.geometrie,
    edits: [...avant.edits.filter(vientDeLaCarte), ...p.edits.filter((r) => !vientDeLaCarte(r)).map((r) => dAvant.get(r.id) ?? r)],
  };
}
