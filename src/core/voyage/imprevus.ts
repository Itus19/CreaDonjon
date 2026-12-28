import { SeededRng } from "../dice/rng";
import type { Skill } from "../rules/sheet";
import type { RegimeAggregate, RegimeValues } from "../worldgen/regime";
import type { GenreDePassage } from "../worldgen/passages";
import { deriveSeed } from "../worldgen/seed";
import type { CranDuTrafic } from "../worldgen/history/sim/crans";
import { TERRAIN_RULES, type Pace, type TravelTerrain } from "./terrain";

/**
 * V3.2-226 (ADR 0139) — Les imprévus de la route, tirés par le moteur.
 *
 * Choix de l'auteur (7 décembre) : le monde donne le taux (terrain, route ou
 * sentier, éloignement des villes, ordre du régime), un réglage de partie le
 * multiplie. Le tirage est à graine fixe (graine du monde, lien, jour,
 * heure) : le même voyage rencontre les mêmes choses aux mêmes heures.
 *
 * Catalogue fermé, comme celui des événements de ville (`worldgen/events.ts`) :
 * relu par l'auteur avant de s'étoffer. Fonctions pures.
 */

export const ROAD_DANGERS = ["calm", "normal", "perilous"] as const;
export type RoadDanger = (typeof ROAD_DANGERS)[number];
export const DEFAULT_ROAD_DANGER: RoadDanger = "normal";
export const DANGER_FACTOR: Record<RoadDanger, number> = { calm: 0.4, normal: 1, perilous: 2.2 };

/** Arrête la route (on joue le moment), la retarde (le moteur règle, la marche continue), ou ne fait que se dire (un signe, V4-78). */
export type GenreImprevu = "rencontre" | "hostile" | "decouverte" | "obstacle" | "intemperie" | "egarement" | "alerte" | "signe";

export interface TypeImprevu {
  key: string;
  genre: GenreImprevu;
  /** Nombre attendu par journée de 8 heures de route, dans un monde neutre, au réglage normal. */
  base: number;
  /** Terrains où il arrive ; absent : partout. */
  terrains?: readonly TravelTerrain[];
  /** Facteur par genre de lien (absent : 1). La mer a son catalogue (`TYPES_IMPREVUS_EN_MER`, V3.2-232). */
  liens?: Partial<Record<"road" | "trail", number>>;
  /**
   * V4-214 — ce que le trafic de la route change, à la place du facteur par
   * genre de lien : `foule` y vient, `fuite` s'en écarte, `proie` suit l'argent
   * qui passe et l'absence de garde (à la place du régime).
   */
  trafic?: "foule" | "fuite" | "proie";
  /** Heures où il peut arriver (`from` inclus, `to` exclu). */
  heures?: readonly [number, number];
  sensitivity: Partial<Record<RegimeAggregate, number>>;
  /** Une phrase pour les faits du tour. */
  phrase: string;
  /** Retard en heures (min, max) pour un obstacle ou une intempérie. */
  retard?: readonly [number, number];
  /** Le jet que le moteur demande (ADR 0113) et d'où vient le DD. */
  jet?: { competence: Skill; dd: "navigation" | "search" | number };
  /** V4-240 — n'arrive que sur un tronçon où une menace rôde. */
  menace?: true;
  /** V4-215 — le passage qui le rend plus fréquent, et de combien ; `seul` : sans ce passage, il n'arrive pas. */
  passage?: { genre: GenreDePassage; facteur: number; seul?: true };
  /** V4-216 — n'arrive que sur la route d'une compagnie qui attend un contrat. */
  compagnie?: true;
  /** V4-78 — son taux suit les prédateurs et le gibier de la contrée (`LieuDeRoute.betes`). */
  betes?: true;
  /** V3.2-229 — n'arrive que pendant le sommeil (un bruit dans la nuit). */
  sommeil?: true;
  /** V3.2-229 — DD de Perception passive pour qu'il réveille le personnage endormi. */
  reveil?: number;
}

export const TYPES_IMPREVUS: readonly TypeImprevu[] = [
  { key: "marchands", genre: "rencontre", base: 0.5, trafic: "foule", passage: { genre: "foire", facteur: 2 }, liens: { road: 1.6, trail: 0.4 }, heures: [7, 19], sensitivity: { prosperity: 0.8, crime: -0.4 }, phrase: "Des marchands avec leur charrette viennent en sens inverse." },
  { key: "pelerins", genre: "rencontre", base: 0.12, trafic: "foule", passage: { genre: "pelerinage", facteur: 5 }, liens: { road: 1.2, trail: 0.8 }, heures: [7, 19], sensitivity: { cohesion: 0.5 }, phrase: "Un groupe de pèlerins chemine sur la route." },
  { key: "patrouille", genre: "rencontre", base: 0.25, trafic: "foule", liens: { road: 1.5, trail: 0.3 }, sensitivity: { grip: 1.2, stability: 0.3 }, phrase: "Une patrouille armée arrête les voyageurs pour les questionner." },
  { key: "refugies", genre: "rencontre", base: 0.05, passage: { genre: "refugies", facteur: 10 }, sensitivity: { stability: -1.4, prosperity: -0.6 }, phrase: "Des réfugiés, chargés de ce qu'ils ont pu sauver, fuient quelque chose." },
  { key: "brigands", genre: "hostile", base: 0.1, trafic: "proie", liens: { road: 0.8, trail: 1.3 }, sensitivity: { crime: 1.5, grip: -1, stability: -0.8 }, phrase: "Des brigands barrent le chemin." },
  { key: "bete", genre: "hostile", base: 0.12, trafic: "fuite", terrains: ["forest", "hill", "mountain", "swamp", "arctic", "grassland", "desert"], liens: { road: 0.5, trail: 1.4 }, betes: true, sensitivity: { grip: -0.3 }, phrase: "Une bête sauvage surgit près du chemin." },
  { key: "ruine", genre: "decouverte", base: 0.05, liens: { road: 0.6, trail: 1.3 }, heures: [6, 21], sensitivity: { stability: -0.4 }, phrase: "Des ruines envahies de végétation se dressent à l'écart du chemin.", jet: { competence: "investigation", dd: "search" } },
  { key: "campement_abandonne", genre: "decouverte", base: 0.06, heures: [6, 21], sensitivity: { crime: 0.5 }, phrase: "Un campement abandonné, aux cendres encore tièdes, au bord du chemin.", jet: { competence: "investigation", dd: "search" } },
  { key: "corps", genre: "decouverte", base: 0.03, heures: [6, 21], sensitivity: { crime: 1, stability: -0.6 }, phrase: "Un corps gît dans le fossé.", jet: { competence: "medicine", dd: 10 } },
  { key: "eboulement", genre: "obstacle", base: 0.08, terrains: ["hill", "mountain"], sensitivity: {}, phrase: "Un éboulement a coupé le chemin : il faut le contourner.", retard: [1, 3] },
  { key: "gue_en_crue", genre: "obstacle", base: 0.06, terrains: ["forest", "swamp", "grassland", "coastal"], sensitivity: {}, phrase: "Le gué est en crue : il faut remonter la rivière pour passer.", retard: [1, 4] },
  { key: "pont_emporte", genre: "obstacle", base: 0.03, liens: { road: 1, trail: 0.5 }, sensitivity: { prosperity: -0.8 }, phrase: "Le pont a été emporté : un long détour s'impose.", retard: [2, 5] },
  { key: "intemperie", genre: "intemperie", base: 0.1, sensitivity: {}, phrase: "Une averse violente oblige à s'abriter un moment.", retard: [1, 2] },
  { key: "bruit_nocturne", genre: "alerte", base: 0.4, sommeil: true, reveil: 10, sensitivity: {}, phrase: "Un bruit dans la nuit, tout près du campement : une branche qui craque." },
  { key: "egarement", genre: "egarement", base: 0.3, trafic: "fuite", liens: { road: 0, trail: 1 }, sensitivity: {}, phrase: "Le sentier se perd ; il faut retrouver son chemin.", jet: { competence: "survival", dd: "navigation" } },
  // V4-240 : la menace née de l'histoire, sur les routes qui touchent la ville menacée ou sa source ; ses créatures viennent du ruleset.
  { key: "menace", genre: "hostile", base: 0.15, menace: true, sensitivity: {}, phrase: "Ce qui rôde dans la région coupe le chemin." },
  // V4-215 : ceux qu'on ne croise qu'à leur saison, sur le chemin de leur passage.
  { key: "troupeau", genre: "rencontre", base: 0.5, passage: { genre: "transhumance", facteur: 1, seul: true }, heures: [6, 20], sensitivity: {}, phrase: "Un troupeau et ses bergers emplissent le chemin." },
  { key: "saisonniers", genre: "rencontre", base: 0.5, passage: { genre: "saisonniers", facteur: 1, seul: true }, heures: [6, 20], sensitivity: {}, phrase: "Des gens à pied vont louer leurs bras aux moissons." },
  // V4-216 : une compagnie que la paix a laissée sans solde.
  { key: "mercenaires", genre: "rencontre", base: 0.4, compagnie: true, heures: [7, 20], sensitivity: {}, phrase: "Des mercenaires sans contrat remontent la route." },
  // V4-78 : des bêtes sans combat. En dernier : un signe ne prend la place d'aucun imprévu. La phrase du jour nomme la bête (`nature/betes.ts`).
  { key: "traces_de_bete", genre: "signe", base: 0.3, terrains: ["forest", "hill", "mountain", "swamp", "arctic", "grassland", "desert"], liens: { road: 0.6, trail: 1.3 }, betes: true, sensitivity: {}, phrase: "Des empreintes fraîches croisent le chemin." },
  { key: "cri_nocturne", genre: "alerte", base: 0.25, terrains: ["forest", "hill", "mountain", "swamp", "arctic", "grassland", "desert"], sommeil: true, reveil: 12, betes: true, sensitivity: {}, phrase: "Des hurlements montent dans la nuit, au loin." },
];

/** V4-240 — Ce que chaque étape d'une menace fait au taux de ses rencontres : rares aux premiers signes, les routes coupées à la troisième. */
export const FACTEUR_DE_LA_MENACE = [0.5, 1, 4, 4] as const;

/**
 * V3.2-232 — Les imprévus en mer : le navire vogue jour et nuit, le taux
 * reste exprimé par tranche de 8 heures (un jour en mer en compte trois).
 * Pas d'égarement : l'équipage tient la route.
 */
export const TYPES_IMPREVUS_EN_MER: readonly TypeImprevu[] = [
  { key: "voile_en_vue", genre: "rencontre", base: 0.12, trafic: "foule", heures: [6, 20], sensitivity: { prosperity: 0.8 }, phrase: "Une voile apparaît à l'horizon : un navire marchand vient à portée de voix." },
  { key: "pirates", genre: "hostile", base: 0.03, trafic: "proie", sensitivity: { crime: 1.5, grip: -1, stability: -0.8 }, phrase: "Un navire pirate fond sur le vôtre, grappins parés." },
  { key: "epave", genre: "decouverte", base: 0.03, heures: [6, 20], sensitivity: {}, phrase: "Les débris d'une épave flottent au large.", jet: { competence: "investigation", dd: 12 } },
  { key: "tempete", genre: "intemperie", base: 0.06, sensitivity: {}, phrase: "Une tempête se lève : le navire fuit devant le vent et perd sa route.", retard: [6, 24] },
  { key: "calme_plat", genre: "obstacle", base: 0.06, sensitivity: {}, phrase: "Le vent tombe : calme plat, les voiles pendent.", retard: [4, 12] },
];

export const typeImprevu = (key: string): TypeImprevu | null => TYPES_IMPREVUS.find((t) => t.key === key) ?? TYPES_IMPREVUS_EN_MER.find((t) => t.key === key) ?? null;

export interface LieuDeRoute {
  /** La clé du lien (`a|b|genre`), pour la graine. */
  cle: string;
  /** V3.2-232 — `sea` : le catalogue de la mer, sans facteur d'éloignement. */
  kind: "road" | "trail" | "sea";
  terrain: TravelTerrain;
  /** Km jusqu'à la ville la plus proche, sur ce tronçon. */
  kmDeLaVille: number;
  /** L'ordre du régime au départ ; `null` : neutre. */
  regime: RegimeValues | null;
  /** V4-214 — le passage de la route et sa garde (0 à 1), relus de l'histoire ; absents : le genre du lien et le régime en tiennent lieu. */
  trafic?: { cran: CranDuTrafic; garde: number };
  /** V4-215 — les genres de passage qui ont lieu là ce jour. */
  passages?: readonly GenreDePassage[];
  /** V4-216 — qui tient ce tronçon, quand l'histoire le sait. */
  tenue?: "bande" | "compagnie" | "personne";
  /** V4-240 — l'étape de la menace qui rôde sur ce tronçon (0 à 3) ; absente : aucune. */
  menace?: number;
  /** V4-78 — ce que la réserve fait au taux des bêtes (`facteurDesBetes`) ; absent : 1. */
  betes?: number;
}

export interface ImprevuTire {
  key: string;
  genre: GenreImprevu;
  seed: number;
  day: number;
  hour: number;
  /** Le retard en heures, pour un obstacle ou une intempérie. */
  retardHeures?: number;
  /** Le jet que le moteur demande : compétence et DD. */
  jet?: { competence: Skill; dd: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const unit = (rng: SeededRng) => rng.nextInt(1_000_000) / 1_000_000;

/** V4-214 (spec §13.2) — par cran, du désert au grand axe : ce qui vient avec le monde, et ce que le monde fait fuir. */
const FOULE: Readonly<Record<CranDuTrafic, number>> = { desert: 0.2, peu_frequente: 0.6, ordinaire: 1, frequente: 1.6, grand_axe: 2.4 };
const FUITE: Readonly<Record<CranDuTrafic, number>> = { desert: 1.6, peu_frequente: 1.3, ordinaire: 1, frequente: 0.6, grand_axe: 0.3 };
/** Une route ordinaire à moitié gardée est la route neutre. */
const PROIE_NEUTRE = 2;
/** V4-216 (spec §13.4) — là où aucune bande ne tient la route, il ne reste que des rôdeurs sans nom. */
const RODEURS = 0.3;

function facteurRegime(type: TypeImprevu, regime: RegimeValues | null): number {
  if (!regime) return 1;
  let x = 0;
  for (const [agg, s] of Object.entries(type.sensitivity) as [RegimeAggregate, number][]) x += (s * (regime[agg] ?? 0)) / 100;
  return clamp(Math.exp(x), 0.1, 10);
}

/** Loin des villes, la route est moins sûre : moitié moins près des murs, une fois et demie au-delà de 20 km. */
export function facteurEloignement(km: number): number {
  return 0.5 + Math.min(Math.max(km, 0), 20) / 20;
}

function actifA(type: TypeImprevu, hour: number): boolean {
  if (!type.heures) return true;
  const [from, to] = type.heures;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** V3.2-229 — pendant le sommeil, seuls les hostiles et les bruits de la nuit ; en marchant, jamais les bruits de la nuit. */
function possible(type: TypeImprevu, dort: boolean): boolean {
  return dort ? type.genre === "hostile" || type.sommeil === true : type.sommeil !== true;
}

/** Le taux horaire d'un type sur ce lieu de route. */
export function tauxHoraire(type: TypeImprevu, lieu: LieuDeRoute, danger: RoadDanger): number {
  if (type.terrains && !type.terrains.includes(lieu.terrain)) return 0;
  if (type.menace && lieu.menace === undefined) return 0;
  if (type.compagnie && lieu.tenue !== "compagnie") return 0;
  const passe = type.passage !== undefined && (lieu.passages ?? []).includes(type.passage.genre);
  if (type.passage?.seul && !passe) return 0;
  const menace = type.menace ? FACTEUR_DE_LA_MENACE[Math.min(lieu.menace!, FACTEUR_DE_LA_MENACE.length - 1)]! : 1;
  const genre = lieu.kind === "sea" ? 1 : (type.liens?.[lieu.kind] ?? 1);
  const { trafic } = lieu;
  // On ne s'égare toujours pas sur une route, même déserte : l'égarement garde aussi le facteur du genre de lien.
  const lien = trafic && type.trafic ? (type.trafic === "fuite" ? FUITE[trafic.cran] * (type.genre === "egarement" ? genre : 1) : FOULE[trafic.cran]) : genre;
  const ordre = trafic && type.trafic === "proie" ? PROIE_NEUTRE * (1 - trafic.garde) : facteurRegime(type, lieu.regime);
  const tenue = type.trafic === "proie" && lieu.tenue !== undefined && lieu.tenue !== "bande" ? RODEURS : 1;
  const eloignement = lieu.kind === "sea" ? 1 : facteurEloignement(lieu.kmDeLaVille);
  const betes = type.betes ? (lieu.betes ?? 1) : 1;
  return (type.base / 8) * betes * lien * ordre * eloignement * menace * tenue * (passe ? type.passage!.facteur : 1) * DANGER_FACTOR[danger];
}

/**
 * L'imprévu de l'heure qui finit à `hour` du jour `day`, ou `null`. Au plus
 * un par heure : le premier du catalogue qui tombe.
 */
export function imprevuALHeure(p: { worldSeed: number; lieu: LieuDeRoute; danger: RoadDanger; day: number; hour: number; dort?: boolean }): ImprevuTire | null {
  for (const type of p.lieu.kind === "sea" ? TYPES_IMPREVUS_EN_MER : TYPES_IMPREVUS) {
    if (!possible(type, p.dort === true) || !actifA(type, p.hour)) continue;
    const lambda = tauxHoraire(type, p.lieu, p.danger);
    if (lambda <= 0) continue;
    const seed = deriveSeed(p.worldSeed, "route", p.lieu.cle, p.day, p.hour, type.key);
    const rng = new SeededRng(seed);
    if (unit(rng) >= 1 - Math.exp(-lambda)) continue;
    const tire: ImprevuTire = { key: type.key, genre: type.genre, seed, day: p.day, hour: p.hour };
    if (type.retard) tire.retardHeures = type.retard[0] + rng.nextInt(type.retard[1] - type.retard[0] + 1);
    if (type.jet) {
      const regles = TERRAIN_RULES[p.lieu.terrain];
      const dd = type.jet.dd === "navigation" ? regles.navigationDc : type.jet.dd === "search" ? regles.searchDc : type.jet.dd;
      tire.jet = { competence: type.jet.competence, dd };
    }
    return tire;
  }
  return null;
}

/** V4-240 — La menace la plus avancée qui rôde sur un tronçon : celles dont la ville ou la source en est un bout. */
export function menaceDuTroncon<M extends { stage: number; siteIds: readonly string[] }>(menaces: readonly M[] | undefined, troncon: { from: string; to: string }): M | null {
  return (menaces ?? []).filter((m) => m.siteIds.includes(troncon.from) || m.siteIds.includes(troncon.to)).reduce<M | null>((pire, m) => (pire === null || m.stage > pire.stage ? m : pire), null);
}

/** Un imprévu arrête-t-il la route ? Les obstacles, l'intempérie et l'égarement la retardent seulement. */
export function arreteLaRoute(genre: GenreImprevu): boolean {
  // Une alerte n'arrive que pendant le sommeil : elle ne touche pas la marche.
  return genre === "rencontre" || genre === "hostile" || genre === "decouverte";
}

/** SRD 5.2.1 : un rythme rapide donne le désavantage en Perception et Survie, un rythme lent l'avantage. */
export function avantageDuRythme(rythme: Pace | null): "normal" | "advantage" | "disadvantage" {
  return rythme === "fast" ? "disadvantage" : rythme === "slow" ? "advantage" : "normal";
}

/** Un égarement raté : 1 à 4 heures perdues, à graine fixe. */
export function heuresPerdues(seed: number): number {
  return 1 + new SeededRng(deriveSeed(seed, "perdu")).nextInt(4);
}
