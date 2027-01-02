import { DEFAULT_CALENDAR } from "../calendar/defaultCalendar";
import { yearLength } from "../calendar/sortKey";
import type { CalendarConfig } from "../calendar/types";
import { reliefDe } from "../economie/familles";
import { climatDeLaPartie, climateOf, DEFAULT_WORLD_CLIMATE, type Climate, type WorldClimateDefault } from "../weather/climate";
import { scenePhase } from "../weather/sceneWeather";
import { weatherAt } from "../weather/weather";
import type { Biome } from "../worldgen/biomes";
import { GAME_SEED_NONE, seedForGame } from "../worldgen/gameSeed";
import type { NatureDuPresent } from "../worldgen/history/present";
import { SECHERESSE_DEFICIT } from "../worldgen/history/sim/climat";
import { TERMES } from "../worldgen/history/sim/etat";
import { CLIMAT_DU_BIOME } from "../worldgen/climatDuBiome";
import { pertesDe } from "../worldgen/history/sim/recoltes";
import { deriveSeed } from "../worldgen/seed";
import type { WorldSite } from "../worldgen/world";
import { lieuDe, rendementDuLieu, type NatureDeRuine } from "../worldgen/milieu";
import { ABUNDANCE, NATURE_RELIEFS, RESERVE_FAMILIES, type ReserveFamily } from "./catalogue";
import { periodeDe, type PeriodeDuLieu } from "./periode";
import { PRELEVEMENTS_SUIVIS_MAX, PRESSION_MAX, type PrelevementGarde } from "./memoire";

/**
 * V4-75 (specs/faune-et-flore.md §4, ADR 0149) — la réserve d'une contrée :
 * ce qu'il y a à chasser, pêcher, cueillir ou couper autour d'un site de la
 * carte, à une date. Pur et à graine fixe ; le niveau n'est jamais stocké
 * (règle 16), seule la pression l'est (`memoire.ts`).
 *
 * Le calcul se fait en crans, de 0 à 4 (les cinq niveaux) :
 *
 *   base du biome et du relief × saison × météo récente × année de la région
 *   × histoire du pays × présence des gens − pression, puis l'arrondi.
 *
 * Aucune carte fixe : la saison se lit dans le climat du lieu, jamais dans un
 * nom de mois. Les coefficients sont des réglages maison, à ajuster au jeu.
 */

export const NIVEAUX_DE_RESERVE = ["rien", "rare", "ordinaire", "abondant", "foisonnant"] as const;
export type NiveauDeReserve = (typeof NIVEAUX_DE_RESERVE)[number];

export type ReliefDeNature = (typeof NATURE_RELIEFS)[number];

/** Le pays autour d'un site, tel que la nature le voit. */
export interface Contree {
  id: string;
  biome: Biome;
  relief: readonly ReliefDeNature[];
  population: number;
  climat: Climate;
  /** La graine du ciel de la ville, la même que celle de la météo affichée. */
  graineMeteo: number;
  /** La part de la pousse perdue cette année dans la région (0 : année ordinaire), d'après l'écart du climat et la sécheresse en cours. */
  perteDeLAnnee: number;
  /** V4-79 : ce que l'histoire du monde a laissé de gibier et de prédateurs ; absent, comme à l'ordinaire. */
  histoire?: NatureDuPresent;
  /** V4-101 : une terre perdue, où vivent encore les dinosaures ; absent ailleurs. */
  perdue?: true;
  /** V4-327 : la terre qui a cédé autour du site (`history_present.land`) ; absent, une terre qui tient. */
  terre?: NatureDeRuine;
  /** V5-17 : ce que pousse la terre d'ici, comparée à l'ordinaire du biome (0,5 à 1,5) ; absent, l'ordinaire. */
  pousse?: number;
}

export interface DateDeNature {
  /** Le jour de la scène, compteur absolu. */
  jour: number;
  /** La position dans l'année au lieu (`yearPhase`) ; `null` sans date réglée au calendrier. */
  phase: number | null;
  joursParAn: number;
}

/** La pression par famille, en crans ; une famille absente n'en a pas. */
export type Pression = Readonly<Partial<Record<ReserveFamily, number>>>;

const JOURS_PAR_AN_DEFAUT = 365;

/** Faute de calendrier lu : aucune date réglée, donc aucune saison (`phase` nulle). */
export const CALENDRIER_SANS_SAISONS: CalendarConfig = DEFAULT_CALENDAR;

export function dateDeNature(jour: number, calendrier: CalendarConfig, latitude: number): DateDeNature {
  const longueur = yearLength(calendrier);
  return { jour, phase: scenePhase(jour, calendrier, latitude), joursParAn: longueur > 0 ? longueur : JOURS_PAR_AN_DEFAUT };
}

// ——— La contrée ———

/** Une année perdue ne retire jamais plus que cette part. */
const PERTE_MAX = 0.6;

function perteDeLAnnee(site: Pick<WorldSite, "settlement" | "river">): number {
  const climate = site.settlement.climate;
  const ecartC = climate?.anomaly_c ?? 0;
  const ecartPluie = climate?.drought ? -SECHERESSE_DEFICIT : 0;
  if (ecartC === 0 && ecartPluie === 0) return 0;
  // La nature souffre des mêmes années que les champs : la formule des récoltes de l'histoire, au climat ordinaire du lieu.
  const repli = CLIMAT_DU_BIOME[site.settlement.biome];
  const perte = pertesDe(climate?.mean_temp_c ?? repli.T, climate?.precipitation ?? repli.P, site.river === true, ecartC, ecartPluie, new Array<number>(TERMES).fill(0));
  return Math.min(PERTE_MAX, perte);
}

export interface OptionsDeContree {
  graineDePartie?: number;
  climatParDefaut?: WorldClimateDefault;
  /** V5-9 : le climat de l'endroit, en route ; absent, celui de la ville. */
  climat?: Climate;
  /** Le relief d'un tronçon de route : il appartient à la contrée du site le plus proche, mais garde le sien. */
  relief?: readonly ReliefDeNature[];
  /** V4-79 : la nature du présent autour du site (`natureDuPresent`). */
  histoire?: NatureDuPresent | null;
  /** V4-327 : la terre à bout du site (`terreDuPresent`) ; absente, celle que dit la page de la ville ; `null` : aucune. */
  terre?: NatureDeRuine | null;
}

export function contreeDuSite(site: Pick<WorldSite, "id" | "settlement" | "river" | "land">, options: OptionsDeContree = {}): Contree {
  const { settlement } = site;
  const climat = climatDeLaPartie(options.climat ?? climateOf(settlement, options.climatParDefaut ?? DEFAULT_WORLD_CLIMATE), options.graineDePartie ?? GAME_SEED_NONE);
  const altitude = reliefDe(settlement.climate?.elevation_m);
  const relief: ReliefDeNature[] = [];
  if (altitude === "collines") relief.push("hill");
  if (altitude === "montagne") relief.push("mountain");
  if (climat.coastal || settlement.townFeatures?.port === true) relief.push("coast");
  if (site.river) relief.push("river");
  return {
    id: site.id,
    biome: settlement.biome,
    relief: options.relief ?? relief,
    population: settlement.population,
    climat,
    graineMeteo: deriveSeed(seedForGame(options.graineDePartie ?? GAME_SEED_NONE, settlement.seed), "meteo"),
    perteDeLAnnee: perteDeLAnnee(site),
    // En route (`relief`), on n'est plus sur la terre de la ville.
    ...(site.land && options.relief === undefined ? { pousse: rendementDuLieu(lieuDe({ biome: settlement.biome, climate: settlement.climate, river: site.river, land: site.land })) } : {}),
    ...(options.histoire ? { histoire: options.histoire } : {}),
    ...terreDe(options.terre === undefined ? settlement.history_present?.land?.nature : options.terre),
  };
}

const terreDe = (t: NatureDeRuine | null | undefined): { terre?: NatureDeRuine } => (t ? { terre: t } : {});

/**
 * V4-327 — ce que la terre à bout laisse de chaque famille (1 : rien ne
 * change) : une forêt rasée n'a plus son bois, ni la bête qui s'y cachait ; un
 * champ lessivé, salé ou parti en poussière donne moins de racines, de fruits
 * et d'herbes ; le poisson ne doit rien aux champs.
 */
export const CE_QUE_LAISSE_LA_TERRE: Readonly<Record<NatureDeRuine, Partial<Record<ReserveFamily, number>>>> = {
  deforestation: { wood: 0.35, big_game: 0.6, small_game: 0.8, mushrooms: 0.6, fruits: 0.8, herbs: 0.85 },
  exhaustion: { roots: 0.6, fruits: 0.7, herbs: 0.7, small_game: 0.85 },
  erosion: { roots: 0.6, herbs: 0.7, fruits: 0.8, wood: 0.8, small_game: 0.85 },
  salt: { roots: 0.4, fruits: 0.5, herbs: 0.5, mushrooms: 0.6, small_game: 0.8 },
  dust: { roots: 0.5, fruits: 0.6, herbs: 0.6, mushrooms: 0.5, small_game: 0.7 },
};

const borner = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** La base du biome, corrigée du relief (`docs/nature/faune.md` §4) : les ajouts d'abord, puis le minimum de la côte. */
function baseDe(c: Contree, f: ReserveFamily): number {
  const desert = c.biome === "hot_desert" || c.biome === "cold_desert";
  let base = ABUNDANCE.base[c.biome][f];
  let minimum = 0;
  for (const r of c.relief) {
    const correction = ABUNDANCE.relief[r];
    base += (correction.add?.[f] ?? 0) + (desert ? (correction.desertAdd?.[f] ?? 0) : 0);
    minimum = Math.max(minimum, correction.min?.[f] ?? 0);
  }
  return borner(Math.max(base, minimum), 0, 4);
}

// ——— La saison ———

export { periodeDe, type PeriodeDuLieu } from "./periode";

/** Ce que chaque période laisse de la base. */
const SAISON: Record<ReserveFamily, Record<PeriodeDuLieu, number>> = {
  small_game: { spring: 0.8, summer: 1, autumn: 1, winter: 0.6, wet: 0.8, dry: 1 },
  big_game: { spring: 0.8, summer: 0.9, autumn: 1, winter: 0.7, wet: 0.8, dry: 1 },
  predators: { spring: 1, summer: 1, autumn: 1, winter: 1, wet: 1, dry: 1 },
  fish: { spring: 1, summer: 1, autumn: 0.9, winter: 0.7, wet: 1, dry: 0.7 },
  fruits: { spring: 0, summer: 0.75, autumn: 1, winter: 0.2, wet: 1, dry: 0.5 },
  roots: { spring: 1, summer: 0.8, autumn: 0.8, winter: 0.5, wet: 0.75, dry: 1 },
  mushrooms: { spring: 0.35, summer: 0.55, autumn: 0.9, winter: 0, wet: 1, dry: 0.1 },
  herbs: { spring: 0.8, summer: 1, autumn: 0.6, winter: 0.25, wet: 1, dry: 0.6 },
  wood: { spring: 1, summer: 1, autumn: 1, winter: 1, wet: 1, dry: 1 },
};
/** Sans date réglée, on ne sait pas la saison : ni la meilleure, ni la pire. */
const SAISON_INCONNUE = 0.75;

// ——— La météo récente ———

const JOURS_DE_PLUIE = 10;
const JOURS_DE_GEL = 5;
const JOURS_DE_NEIGE = 20;
const HEURES = [3, 9, 15, 21] as const;
/** Une averse de neige ajoute un point au manteau ; chaque degré au-dessus de zéro en fond un quart, à chaque relevé. */
const FONTE_PAR_DEGRE = 0.25;

export interface MeteoRecente {
  /** La part des relevés des dix derniers jours où il pleuvait, de 0 à 1. */
  pluie: number;
  /** Il a gelé en moyenne ces cinq derniers jours : le sol est dur. */
  gel: boolean;
  /** Le sol est sous la neige. */
  neige: boolean;
}

/** Le ciel des derniers jours, relu à la même graine que la météo affichée : rien n'est gardé. */
export function meteoRecente(c: Contree, date: DateDeNature): MeteoRecente {
  let pluies = 0;
  let froid = 0;
  let manteau = 0;
  for (let recul = JOURS_DE_NEIGE - 1; recul >= 0; recul--) {
    const phase = date.phase === null ? null : date.phase - recul / date.joursParAn;
    for (const hour of HEURES) {
      const w = weatherAt({ climate: c.climat, phase, absoluteDay: date.jour - recul, hour, seed: c.graineMeteo });
      const neige = w.precipitation === "snow";
      manteau = Math.max(0, manteau + (neige ? 1 : 0) - FONTE_PAR_DEGRE * Math.max(0, w.temperatureC));
      if (recul < JOURS_DE_PLUIE && w.precipitation !== "none" && !neige) pluies += 1;
      if (recul < JOURS_DE_GEL) froid += w.temperatureC;
    }
  }
  return { pluie: pluies / (JOURS_DE_PLUIE * HEURES.length), gel: froid < 0, neige: manteau > 0 };
}

/** Ce que le gel ou la neige laisse ; une famille absente n'en souffre pas. */
const SOUS_LE_GEL: Partial<Record<ReserveFamily, number>> = { mushrooms: 0, herbs: 0.35, roots: 0.4, fruits: 0.3, fish: 0.6 };
/** Les champignons : de la moitié sans une goutte à un tiers de plus quand il a plu un quart du temps. */
const CHAMPIGNONS_AU_SEC = 0.5;
const CHAMPIGNONS_APRES_LA_PLUIE = 1.3;
const PLUIE_PLEINE = 0.25;

function facteurMeteo(f: ReserveFamily, m: MeteoRecente): number {
  if (m.gel || m.neige) return SOUS_LE_GEL[f] ?? 1;
  if (f !== "mushrooms") return 1;
  return CHAMPIGNONS_AU_SEC + (CHAMPIGNONS_APRES_LA_PLUIE - CHAMPIGNONS_AU_SEC) * Math.min(1, m.pluie / PLUIE_PLEINE);
}

// ——— L'année et les gens ———

/** Combien chaque famille souffre d'une mauvaise année : un arbre à peine, une baie en plein. */
const SENSIBLE_A_L_ANNEE: Record<ReserveFamily, number> = { small_game: 0.5, big_game: 0.5, predators: 0.25, fish: 0.5, fruits: 1, roots: 0.5, mushrooms: 0.75, herbs: 0.75, wood: 0 };

/** Ce que retire une ville de 20 000 personnes à la campagne qui l'entoure, sans que rien ne soit stocké. */
const SENSIBLE_AUX_GENS: Record<ReserveFamily, number> = { small_game: 0.35, big_game: 0.6, predators: 0.55, fish: 0.2, fruits: 0.25, roots: 0.2, mushrooms: 0.25, herbs: 0.25, wood: 0.35 };
const POPULATION_SANS_EFFET = 200;
const GRANDE_VILLE = 20_000;
const PRESENCE_MAX = 1.25;

/** 0 pour un hameau, 1 pour une ville de 20 000 personnes, en échelle logarithmique. */
function presenceDesGens(population: number): number {
  if (population <= POPULATION_SANS_EFFET) return 0;
  return Math.min(PRESENCE_MAX, Math.log(population / POPULATION_SANS_EFFET) / Math.log(GRANDE_VILLE / POPULATION_SANS_EFFET));
}

/** V4-79 — ce que l'histoire a laissé : le gros gibier en plein, le petit à moitié (il revient vite), les prédateurs en plein. */
function facteurDeLHistoire(f: ReserveFamily, h: NatureDuPresent | undefined): number {
  if (h === undefined) return 1;
  if (f === "big_game") return h.gibier;
  if (f === "small_game") return (1 + h.gibier) / 2;
  return f === "predators" ? h.predateurs : 1;
}

// ——— Le niveau ———

/** V5-17 — ce qui pousse suit la fertilité du lieu ; les bêtes, le poisson et le bois, qui vont où ils veulent ou poussent partout, non. */
const SUIT_LA_TERRE: ReadonlySet<ReserveFamily> = new Set(["fruits", "roots", "herbs"]);

function niveau(c: Contree, date: DateDeNature, f: ReserveFamily, pression: Pression, meteo: MeteoRecente): NiveauDeReserve {
  const periode = periodeDe(c.climat, date.phase);
  const saison = f === "wood" || f === "predators" ? 1 : periode === null ? SAISON_INCONNUE : SAISON[f][periode];
  const nature = Math.min(4, baseDe(c, f) * (SUIT_LA_TERRE.has(f) ? (c.pousse ?? 1) : 1) * saison * facteurMeteo(f, meteo) * facteurDeLHistoire(f, c.histoire) * (c.terre ? (CE_QUE_LAISSE_LA_TERRE[c.terre][f] ?? 1) : 1) * (1 - SENSIBLE_A_L_ANNEE[f] * c.perteDeLAnnee));
  // Les gens raréfient ce qui était là, ils ne l'éteignent pas à eux seuls.
  const avecLesGens = Math.min(nature, Math.max(1, nature * (1 - SENSIBLE_AUX_GENS[f] * presenceDesGens(c.population))));
  return NIVEAUX_DE_RESERVE[borner(Math.round(avecLesGens - (pression[f] ?? 0)), 0, 4)];
}

/** Le niveau d'une famille dans une contrée, à une date. `pression` : celle de ce jour-là (`pressionALaDate`). */
export function niveauDeReserve(c: Contree, date: DateDeNature, famille: ReserveFamily, pression: Pression = {}): NiveauDeReserve {
  return niveau(c, date, famille, pression, meteoRecente(c, date));
}

/** Les neuf familles d'un coup : le ciel des derniers jours ne se relit qu'une fois. */
export function niveauxDeLaContree(c: Contree, date: DateDeNature, pression: Pression = {}): Record<ReserveFamily, NiveauDeReserve> {
  const meteo = meteoRecente(c, date);
  const out = {} as Record<ReserveFamily, NiveauDeReserve>;
  for (const f of RESERVE_FAMILIES) out[f] = niveau(c, date, f, pression, meteo);
  return out;
}

// ——— La pression ———

/** Ce que coûte une prise (une heure de cueillette ou de collets, une grande bête abattue), en crans. */
const CRANS_PAR_PRISE: Record<ReserveFamily, number> = { small_game: 0.12, big_game: 0.25, predators: 0.25, fish: 0.08, fruits: 0.12, roots: 0.12, mushrooms: 0.15, herbs: 0.15, wood: 0.02 };

/** Le temps que met un cran à revenir, en années du monde : des semaines, une saison, des années, des décennies. */
const ANNEES_PAR_CRAN: Record<ReserveFamily, number> = { small_game: 1 / 6, big_game: 1.5, predators: 1.5, fish: 1 / 8, fruits: 1 / 12, roots: 1 / 6, mushrooms: 1 / 20, herbs: 1 / 16, wood: 10 };

/** La pression après un prélèvement de `quantite` prises. */
export function prelever(pression: Pression, famille: ReserveFamily, quantite: number): Pression {
  if (quantite <= 0) return pression;
  return { ...pression, [famille]: Math.min(PRESSION_MAX, (pression[famille] ?? 0) + CRANS_PAR_PRISE[famille] * quantite) };
}

/** Ce qu'il reste à `date` d'une pression comptée au jour `depuis` ; une famille remise disparaît. */
export function pressionALaDate(pression: Pression, depuis: number, date: DateDeNature): Pression {
  const annees = Math.max(0, date.jour - depuis) / date.joursParAn;
  const out: Partial<Record<ReserveFamily, number>> = {};
  for (const f of RESERVE_FAMILIES) {
    const reste = (pression[f] ?? 0) - annees / ANNEES_PAR_CRAN[f];
    if (reste > 1e-6) out[f] = reste;
  }
  return out;
}

// ——— Ce que la partie garde ———

const resteDe = (p: PrelevementGarde, date: DateDeNature): number => pressionALaDate({ [p.famille]: p.crans }, p.jour, date)[p.famille] ?? 0;

export function pressionDeLaContree(gardes: readonly PrelevementGarde[], contree: string, date: DateDeNature): Pression {
  const out: Partial<Record<ReserveFamily, number>> = {};
  for (const p of gardes) {
    if (p.contree !== contree) continue;
    const reste = resteDe(p, date);
    if (reste > 0) out[p.famille] = reste;
  }
  return out;
}

/** V4-76 — les prises déjà faites aujourd'hui dans ce coin, d'après la trace gardée ; 0 si la dernière date d'un autre jour. */
export function prisesDuJour(gardes: readonly PrelevementGarde[], contree: string, famille: ReserveFamily, jour: number): number {
  const trace = gardes.find((g) => g.contree === contree && g.famille === famille && g.jour === jour);
  return trace ? trace.crans / CRANS_PAR_PRISE[famille] : 0;
}

/** Ajoute un prélèvement ; ce dont la nature s'est remise s'efface, puis les traces les plus légères au-delà du plafond. */
export function noterUnPrelevement(gardes: readonly PrelevementGarde[], p: { contree: string; famille: ReserveFamily; quantite: number; date: DateDeNature }): PrelevementGarde[] {
  const crans = prelever(pressionDeLaContree(gardes, p.contree, p.date), p.famille, p.quantite)[p.famille] ?? 0;
  const autres = gardes.filter((g) => !(g.contree === p.contree && g.famille === p.famille) && resteDe(g, p.date) > 0);
  if (crans <= 0) return autres;
  while (autres.length >= PRELEVEMENTS_SUIVIS_MAX) {
    const legere = autres.reduce((min, g, i) => (resteDe(g, p.date) < resteDe(autres[min], p.date) ? i : min), 0);
    autres.splice(legere, 1);
  }
  return [...autres, { contree: p.contree, famille: p.famille, crans, jour: p.date.jour }];
}
