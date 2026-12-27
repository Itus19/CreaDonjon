import { SeededRng } from "../dice/rng";
import type { Apport } from "../rules/survival";
import { BIOME_TERRAIN, TERRAIN_RULES, type TravelTerrain } from "../voyage/terrain";
import type { Climate } from "../weather/climate";
import { deriveSeed } from "../worldgen/seed";
import { ANIMALS, PLANTS, type NATURE_CLIMATES, type NATURE_RELIEFS, type Period, type PlantUse, type RARITIES, type ReserveFamily } from "./catalogue";
import type { CleDAlteration } from "./clesDAlteration";
import type { Visee } from "./lexique";
import { niveauxDeLaContree, periodeDe, type Contree, type DateDeNature, type NiveauDeReserve, type PeriodeDuLieu, type Pression } from "./reserve";

/**
 * V4-76 (specs/faune-et-flore.md §4.4, §5) — une heure à cueillir, chasser au
 * collet, pêcher ou ramasser du bois : ce que la réserve de la contrée laisse
 * trouver, sous quel nom, et combien. Pur ; les dés du jet viennent du serveur
 * (règle 8), l'espèce d'une graine fixe : même endroit, même jour, mêmes
 * trouvailles. Un lieu vide et un jet raté donnent la même réponse (spec §2.6).
 */

/** Les familles d'une heure de récolte : le gros gibier et les prédateurs se traquent (`traque.ts`). */
export const FAMILLES_COMESTIBLES = ["fruits", "small_game", "fish", "roots", "mushrooms"] as const satisfies readonly ReserveFamily[];

export interface EspecePossible {
  key: string;
  kind: "plant" | "animal";
  family: ReserveFamily;
  /** Le vrai nom ; celui du monde se tire à part (`nomDuMonde.ts`). */
  name: string;
  /** Ce que voit qui ne la connaît pas. Vide pour une bête : on reconnaît un lièvre. */
  signs: string;
  /** Le DD pour la reconnaître en dépend (`reconnaitre.ts`). Une bête est toujours `common`. */
  rarity: Rarete;
  uses: readonly PlantUse[];
  /** Se mange sans danger. */
  edible: boolean;
  weight: number;
}

// ——— L'espèce ———

export type Rarete = (typeof RARITIES)[number];

const POIDS = { common: 6, uncommon: 3, rare: 1 } as const;

type ClimatDeNature = (typeof NATURE_CLIMATES)[number];
const CHAUD_C = 18;
const FROID_C = 5;
export function climatDeNature(c: Pick<Climate, "meanTempC">): ClimatDeNature {
  return c.meanTempC >= CHAUD_C ? "hot" : c.meanTempC < FROID_C ? "cold" : "temperate";
}

/** Une plante notée « été » dans un pays à deux saisons, et l'inverse : la période la plus proche. */
const PERIODE_VOISINE: Record<PeriodeDuLieu, readonly Period[]> = { spring: ["wet"], summer: ["wet"], autumn: ["dry"], winter: ["dry"], wet: ["summer", "autumn"], dry: ["winter", "spring"] };

export const seMange = (uses: readonly PlantUse[]) => uses.includes("edible") && !uses.includes("toxic");

/** Toutes les espèces qu'on peut trouver là, ce jour-là, dans cette famille. */
export function especesPossibles(c: Contree, periode: PeriodeDuLieu | null, famille: ReserveFamily): EspecePossible[] {
  const climat = climatDeNature(c.climat);
  // On ne pêche que là où il y a de l'eau : un poisson de rivière n'attend pas que la carte dessine le ruisseau.
  const reliefIci = (r: (typeof NATURE_RELIEFS)[number]) => c.relief.includes(r) || (famille === "fish" && r === "river");
  const convient = (x: { climates?: readonly ClimatDeNature[]; relief?: readonly (typeof NATURE_RELIEFS)[number][] }) =>
    (!x.climates || x.climates.includes(climat)) && (!x.relief || x.relief.some(reliefIci));
  const aLaPeriode = (periodes: readonly Period[] | undefined, voulues: readonly Period[]) => !periodes || periode === null || periodes.includes("all_year") || voulues.some((v) => periodes.includes(v));

  const lire = (voulues: readonly Period[]): EspecePossible[] => [
    ...PLANTS.flatMap((p): EspecePossible[] => {
      const w = p.wild;
      if (!w || w.family !== famille || w.parts.length === 0 || !w.biomes.includes(c.biome) || !convient(w) || !aLaPeriode(w.periods, voulues)) return [];
      return [{ key: p.key, kind: "plant", family: famille, name: p.name, signs: w.signs, rarity: w.rarity, uses: w.uses, edible: seMange(w.uses), weight: POIDS[w.rarity] }];
    }),
    ...ANIMALS.flatMap((a): EspecePossible[] => {
      if (a.role !== famille || (a.role !== "small_game" && a.role !== "fish") || !a.biomes.includes(c.biome) || !convient(a)) return [];
      const ici = a.restrictions?.[c.biome];
      if (ici && (!convient(ici) || !aLaPeriode(ici.periods, voulues))) return [];
      return [{ key: a.key, kind: "animal", family: famille, name: a.name, signs: "", rarity: "common", uses: a.meatKg !== 0 ? ["edible"] : [], edible: a.meatKg !== 0, weight: POIDS.common }];
    }),
  ];
  if (periode === null) return lire([]);
  const exactes = lire([periode]);
  return exactes.length > 0 ? exactes : lire(PERIODE_VOISINE[periode]);
}

function tirer(rng: SeededRng, parmi: readonly EspecePossible[]): EspecePossible {
  let reste = rng.nextInt(parmi.reduce((s, e) => s + e.weight, 0));
  for (const e of parmi) {
    reste -= e.weight;
    if (reste < 0) return e;
  }
  return parmi[parmi.length - 1]!;
}

/** Une chance sur deux, environ, de trouver une seconde espèce dans l'heure. */
const CHANCE_D_UNE_SECONDE = 55;

/**
 * Ce que ce coin de pays donne ce jour-là : une ou deux espèces. La première
 * se mange et est commune quand la famille en a une, pour que chercher sa
 * pitance ne rende pas qu'un champignon douteux.
 */
export function especesDuJour(c: Contree, date: DateDeNature, famille: ReserveFamily): EspecePossible[] {
  const possibles = especesPossibles(c, periodeDe(c.climat, date.phase), famille);
  if (possibles.length === 0) return [];
  const rng = new SeededRng(deriveSeed(c.graineMeteo, "recolte", c.id, date.jour, famille));
  const sures = possibles.filter((e) => e.edible && e.rarity === "common");
  const bonnes = sures.length > 0 ? sures : possibles.filter((e) => e.edible);
  const premiere = tirer(rng, bonnes.length > 0 ? bonnes : possibles);
  const autres = possibles.filter((e) => e.key !== premiere.key);
  return autres.length > 0 && rng.nextInt(100) < CHANCE_D_UNE_SECONDE ? [premiere, tirer(rng, autres)] : [premiere];
}

// ——— Le jet ———

const CRAN: Record<NiveauDeReserve, number> = { rien: 0, rare: 1, ordinaire: 2, abondant: 3, foisonnant: 4 };

/** Le terrain du SRD sous les pieds : celui du tronçon en route, sinon celui du biome et du relief de la contrée. */
export function terrainDeLaContree(c: Pick<Contree, "biome" | "relief">): TravelTerrain {
  if (c.relief.includes("mountain")) return "mountain";
  if (c.relief.includes("hill")) return "hill";
  return BIOME_TERRAIN[c.biome];
}

/** Le relief que dit un tronçon de route ; `null` : celui de la contrée. */
export function reliefDuTerrain(terrain: TravelTerrain): (typeof NATURE_RELIEFS)[number] | null {
  return terrain === "mountain" ? "mountain" : terrain === "hill" ? "hill" : terrain === "coastal" ? "coast" : null;
}

/** Le DD du terrain (SRD 5.2.1, « Travel Terrain »), moins 2 par cran d'abondance, plus 2 par cran de rareté. */
export function ddDeRecolte(terrain: TravelTerrain, niveau: NiveauDeReserve): number {
  return TERRAIN_RULES[terrain].foragingDc - 2 * (CRAN[niveau] - CRAN.ordinaire);
}

/** La meilleure famille comestible du lieu : le niveau d'abord, puis l'ordre de `FAMILLES_COMESTIBLES`. */
export function meilleureFamille(c: Contree, date: DateDeNature, niveaux: Readonly<Record<ReserveFamily, NiveauDeReserve>>): ReserveFamily {
  const periode = periodeDe(c.climat, date.phase);
  const note = (f: ReserveFamily) => {
    if (niveaux[f] === "rien") return 0;
    const especes = especesPossibles(c, periode, f).filter((e) => e.edible);
    return especes.length === 0 ? 0 : CRAN[niveaux[f]] + (especes.some((e) => e.rarity === "common") ? 0.5 : 0);
  };
  return FAMILLES_COMESTIBLES.reduce<ReserveFamily>((mieux, f) => (note(f) > note(mieux) ? f : mieux), FAMILLES_COMESTIBLES[0]);
}

// ——— Ce qu'on rapporte ———

/** Ce que pèse une portion : un repas, une poignée d'herbes, un fagot. */
const PORTION_KG: Record<ReserveFamily, number> = { small_game: 0.25, big_game: 0.25, predators: 0.25, fish: 0.25, fruits: 0.25, roots: 0.25, mushrooms: 0.25, herbs: 0.05, wood: 2 };
export const portionEnKg = (f: ReserveFamily): number => PORTION_KG[f];
const LIVRES_PAR_KG = 2.2046;
export const portionEnLivres = (f: ReserveFamily): number => Math.round(PORTION_KG[f] * LIVRES_PAR_KG * 100) / 100;

const RENDEMENT: Record<NiveauDeReserve, number> = { rien: 0, rare: 0.5, ordinaire: 1, abondant: 1.5, foisonnant: 2 };
/** Le même coin le même jour : les bons endroits sont déjà passés, sans jamais tomber à rien. */
const RESTE_AU_MOINS = 0.25;
const PORTIONS_PAR_KG_DE_REPAS = 4;

export interface Trouvaille extends EspecePossible {
  /** Des repas de 250 g pour ce qui se mange, des poignées pour les herbes, des fagots pour le bois. */
  portions: number;
  kg: number;
}

export interface Recolte {
  famille: ReserveFamily;
  trouvailles: Trouvaille[];
}

/** Les portions d'une heure réussie, partagées entre les espèces du jour. */
export function partager(especes: readonly EspecePossible[], p: { famille: ReserveFamily; niveau: NiveauDeReserve; apport: Apport; dejaPris: number }): Trouvaille[] {
  if (especes.length === 0) return [];
  const facteur = RENDEMENT[p.niveau] * Math.max(RESTE_AU_MOINS, 1 / (1 + p.dejaPris));
  const total = Math.max(especes.length, Math.round(p.apport.nourritureKg * PORTIONS_PAR_KG_DE_REPAS * facteur));
  const seconde = especes.length > 1 ? Math.max(1, Math.floor(total / 3)) : 0;
  return especes.map((e, i) => {
    const portions = i === 0 ? total - seconde : seconde;
    return { ...e, portions, kg: Math.round(portions * PORTION_KG[p.famille] * 100) / 100 };
  });
}

/**
 * Une heure de recherche. `total` : le jet de Survie ; `apport` : ce que
 * rendent les deux d6 du serveur (V3.2-233), lancés dans tous les cas.
 * `null` : rien trouvé, que le jet soit raté ou le lieu vide.
 */
export function recolter(p: {
  contree: Contree;
  date: DateDeNature;
  terrain: TravelTerrain;
  visee: Exclude<Visee, "eau">;
  pression: Pression;
  /** Les prises déjà faites aujourd'hui ici, par famille (`prisesDuJour`). */
  dejaPris: (famille: ReserveFamily) => number;
  total: number;
  apport: Apport;
}): Recolte | null {
  const niveaux = niveauxDeLaContree(p.contree, p.date, p.pression);
  const famille = p.visee === "nourriture" ? meilleureFamille(p.contree, p.date, niveaux) : p.visee;
  const niveau = niveaux[famille];
  if (niveau === "rien" || p.total < ddDeRecolte(p.terrain, niveau)) return null;
  const trouvailles = partager(especesDuJour(p.contree, p.date, famille), { famille, niveau, apport: p.apport, dejaPris: p.dejaPris(famille) });
  return trouvailles.length > 0 ? { famille, trouvailles } : null;
}

/** Une trouvaille telle que le personnage la voit (`reconnaitre.ts`) : c'est elle qui va au sac, au récit et aux pages. */
export interface TrouvailleVue extends Trouvaille {
  known: boolean;
  /** Le nom écrit partout : le sien, celui du sosie, ou ses signes. */
  nom: string;
  /** V4-78 — le dernier jour où une viande ou un poisson frais se mange. */
  frais?: number;
  /** Règle 5 — combien de ces portions sont en vérité une autre espèce ; ne quitte jamais le serveur. */
  fausses?: { species: string; label: string; portions: number; place?: string };
  /** Règle 5 — la clé et le nom d'une plante inconnue, pour son secret ; `nom` n'en dit que les signes. */
  vraie?: { species: string; label: string };
  /** V4-99 — un pied altéré par la magie : le nom de son espèce, pour les pages ; `nom` est celui de la variante, ou d'une plante étrange. */
  espece?: string;
  /** V4-99 — sa propriété, sue. */
  altered?: CleDAlteration;
  /** V4-99 — pas sue : ce qu'il a d'étrange. */
  sign?: string;
  /** Règle 5 — ce que l'étrangeté cache, pour son secret ; ne quitte jamais le serveur. */
  cachee?: { altered: CleDAlteration; label: string };
}

/** V4-99 — un pied altéré, su ou non : rien ne le mange ni ne l'emploie sans qu'on le demande. */
export const estUnPied = (t: { altered?: unknown; sign?: unknown }): boolean => t.altered !== undefined || t.sign !== undefined;

/** Ce qu'on mange sur place, en portions par espèce : ce qui manque à la journée, dans ce qu'on sait bon à manger. */
export function mangerSurPlace(trouvailles: readonly Pick<TrouvailleVue, "key" | "edible" | "known" | "family" | "portions" | "altered" | "sign">[], manqueKg: number): Map<string, number> {
  let reste = Math.ceil(Math.max(0, manqueKg) * PORTIONS_PAR_KG_DE_REPAS - 1e-9);
  const out = new Map<string, number>();
  for (const t of trouvailles) {
    if (reste <= 0) break;
    if (!t.edible || !t.known || estUnPied(t) || t.family === "herbs" || t.family === "wood") continue;
    const n = Math.min(t.portions, reste);
    out.set(t.key, n);
    reste -= n;
  }
  return out;
}

// ——— La phrase du tour ———

const GESTE: Record<Visee, string> = {
  nourriture: "à chercher de quoi manger",
  eau: "à chercher de l'eau",
  fruits: "à chercher des fruits",
  roots: "à chercher des racines",
  mushrooms: "à chercher des champignons",
  herbs: "à chercher des herbes",
  wood: "à ramasser du bois",
  fish: "à pêcher",
  small_game: "à poser des collets",
  big_game: "à chasser",
  predators: "à chasser",
};

const enKg = (kg: number) => `${kg.toLocaleString("fr-FR")} kg`;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const uniteDe = (f: ReserveFamily) => (f === "wood" ? "fagot" : f === "herbs" ? "poignée" : "portion");

/** Le nom d'une trouvaille pour qui l'a en main : le sien si on la reconnaît, sinon ce qu'on en voit. */
export const nomVu = (t: { known: boolean; signs: string }, nom: string): string => (t.known ? nom : t.signs.charAt(0).toUpperCase() + t.signs.slice(1));

/** La phrase du tour. Sans trouvaille ni eau, elle ne dit ni le jet ni le DD : rien n'y distingue un lieu vide d'un jet raté. */
export function phraseDeRecolte(p: { visee: Visee; total: number; trouvailles: readonly { nom: string; known: boolean; portions: number; kg: number; family: ReserveFamily; sign?: string }[]; eauL: number }): string {
  const debut = `Une heure ${GESTE[p.visee]}`;
  if (p.trouvailles.length === 0 && p.eauL <= 0) return `${debut} : tu n'as rien trouvé.`;
  const choses = p.trouvailles.map((t) => `${t.known ? `${t.nom}${t.sign ? ` (${t.sign})` : ""}` : `une espèce inconnue (${t.nom.charAt(0).toLowerCase()}${t.nom.slice(1)})`}, ${pluriel(t.portions, uniteDe(t.family))} (${enKg(t.kg)})`);
  if (p.eauL > 0) choses.push(`${p.eauL.toLocaleString("fr-FR")} litres d'eau`);
  return `${debut} : Survie ${p.total}, réussi. Trouvé : ${choses.join(" ; ")}.`;
}
