import { cranDuTrafic } from "./crans";
import { tirage } from "./couches";
import type { TravailEconomie } from "./economie";
import { estUnPeuple, type CauseDeBande, type GenreDeBande } from "../../bandes";
import type { BandeSim, WorldSimState } from "./etat";
import { sansAttachesDe } from "./foyers";
import type { TravailGuerres } from "./guerres";
import { eventId, type Cause } from "./journal";
import { garde, gardeDuLien, trafic } from "./mesures";
import type { TravailMigrations } from "./migrations";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";
import { naitreSansVille, vivreSansVille } from "./peuplesSansVille";
import { minoriteVisee } from "./reponses";
import { CLES_DE_TRACES } from "../../reponses";
import { admetUneFormeDure } from "../../servitude";
import { causeDeServitude } from "./servitude";
import { fonder, peutFonder, peuplePremier } from "./revoltes";
import { bandeEntre, demiLien, EFFECTIF_MIN, enMer, evenementDeBande, pille } from "./territoires";
import type { HistoryEvent } from "../simulate";
import { deriveSeed } from "../../seed";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4, ADR 0182) — Les bandes et les
 * compagnies : des groupes armés qui naissent d'une cause, vivent de ce qui
 * passe sur leurs liens, sont chassés, et finissent. Un effectif, un butin et
 * une graine : les membres ne se tirent qu'au présent. La pression sur le
 * commerce est relue de l'état l'année suivante (`territoires.ts`).
 *
 * Module PUR : tout tirage part de la graine de la couche et de l'année, et de
 * la région ou de la ville d'origine.
 */

/** Au-delà, aucune ne naît dans ce monde. */
export const BANDES_MAX = 64;
const LIENS_MAX = 4;

/** La chance par région et par an, avant les conditions ; jamais plus de `CHANCE_MAX`, même quand tout va mal. */
const NAISSANCE = 0.0018;
const CHANCE_MAX = 0.05;
const POIDS: Readonly<Record<Exclude<CauseDeBande, "mode_de_vie" | "fuite">, number>> = { licenciement: 6, famine: 3, route_mal_gardee: 3, ruine: 2 };
/** V4-264 : qui n'a pas perdu rend ses soldats en ordre, et les paie. */
const LICENCIEMENT_SANS_DEFAITE = 2;
const APRES_LA_GUERRE_ANS = 5;
const APRES_LA_RUINE_ANS = 10;
const GARDE_FAIBLE = 0.4;
/** L'effectif de départ : 20 à 60. */
const DEPART = 20;
const DEPART_ECART = 41;

/** La part du passage qu'une bande prend là où rien n'est gardé. */
const PRISE = 0.02;
const CROISSANCE = 1.1;
const FONTE = 0.8;

/**
 * La chance par an d'être battue, là où la garde est forte ; moindre garde,
 * moindre chance. V4-264 : sous un seuil sec, un pays gardé à moitié ne
 * chassait jamais personne, et ses bandes vivaient des siècles.
 */
const GARDE_FORTE = 0.6;
const REPRESSION = 0.2;

/** V4-264 : 150 tant que plus personne ne chassait les bandes ; celles qu'on chasse grossissent moins. */
const EFFECTIF_DE_SEIGNEUR = 100;
const VILLE_PRENABLE = 1_500;
const ETAT_VACILLANT = 0.3;

const ANS_SANS_CONTRAT = 3;
/** Un État n'engage que s'il a de quoi payer : plus d'une année de recette devant lui. */
const TRESOR_D_ENGAGEMENT = 1;

type Emit = (event: HistoryEvent, cause?: Cause) => void;
type FinDeBande = NonNullable<Extract<HistoryEvent, { kind: "band" }>["end"]>;

export interface ContexteDesBandes {
  monde: MondeSim;
  eco: TravailEconomie;
  migrations: TravailMigrations;
  tp: TravailPolitique;
  tg: TravailGuerres;
  emit: Emit;
}

const enGuerre = (state: WorldSimState, e: number): boolean => state.guerres.enCours.some((w) => w.chefs.includes(e) || w.allies[0].includes(e) || w.allies[1].includes(e));

type Flux = Pick<ContexteDesBandes, "monde" | "eco" | "migrations">;

/** Ce qui passe sur un demi-lien de l'année ; les gens d'un sens comptés deux fois, l'échange est à peu près le même dans l'autre. */
const passage = (c: Flux, d: number): number => (d < 0 ? 0 : trafic(c.eco.volume[d], 2 * c.migrations.passages[d]));

const ecrireLaBande = (b: BandeSim, monde: MondeSim, fin: FinDeBande | null, year: number | null, emit: Emit): void =>
  emit(evenementDeBande(b, monde, fin, year), { kind: b.cause, because: [...b.because] });

function finir(state: WorldSimState, b: BandeSim, monde: MondeSim, fin: FinDeBande, year: number, emit: Emit): void {
  state.bandes = (state.bandes ?? []).filter((x) => x !== b);
  ecrireLaBande(b, monde, fin, year, emit);
}

export function stepBandes(state: WorldSimState, year: number, graine: number, c: ContexteDesBandes): void {
  if (state.bandes === undefined) return;
  const armees = () => state.bandes!.reduce((n, b) => n + (estUnPeuple(b.genre) ? 0 : 1), 0);
  for (const b of [...state.bandes]) {
    if (estUnPeuple(b.genre)) vivreSansVille(state, b, graine, (fin) => finir(state, b, c.monde, fin, year, c.emit), armees() < BANDES_MAX);
    else vivre(state, b, year, graine, c);
  }
  for (let r = 0; r < c.monde.regionVilles.length && armees() < BANDES_MAX; r++) naissance(state, year, graine, r, c);
  // V4-338 : une ville sur dix chaque année, avec la chance de dix ans. Une histoire peut commencer avant l'an zéro : le reste y serait négatif.
  if (state.envers && armees() < BANDES_MAX) for (let i = ((year % PAS_DES_FUITES) + PAS_DES_FUITES) % PAS_DES_FUITES; i < c.monde.siteIds.length; i += PAS_DES_FUITES) if (fuir(state, year, graine, i, c)) break;
  if (state.regimes) naitreSansVille(state, year, graine, c);
}

/** Un État qui tient un bout du territoire se bat et a de quoi payer une compagnie. */
function trouveUnContrat(state: WorldSimState, b: BandeSim): boolean {
  const engage = (i: number) => {
    const e = state.politique.maitre[i];
    return e >= 0 && state.economie.tresor[e] > TRESOR_D_ENGAGEMENT && enGuerre(state, e);
  };
  return engage(b.origine) || b.liens.some(engage);
}

/** La garde d'une ville dont l'État a de quoi payer des soldats, 0 sinon. */
function gardePayee(state: WorldSimState, i: number): number {
  const e = state.politique.maitre[i];
  return e >= 0 && state.economie.tresor[e] > 0 ? garde(state, i) : 0;
}

function vivre(state: WorldSimState, b: BandeSim, year: number, graine: number, c: ContexteDesBandes): void {
  const { monde, emit } = c;
  // Une compagnie attend un contrat ; sans rien trouver en trois ans, elle vit de la route comme les autres.
  if (!pille(b)) {
    if (trouveUnContrat(state, b)) finir(state, b, monde, "engagee", year, emit);
    else {
      b.sansContrat += 1;
      if (b.sansContrat >= ANS_SANS_CONTRAT) b.genre = "brigands";
    }
    return;
  }

  // La prise de l'année, sur ce qui passe et n'est pas gardé.
  const mer = enMer(b);
  let prise = 0;
  let garde0 = gardePayee(state, b.origine);
  for (const j of b.liens) {
    prise += PRISE * passage(c, demiLien(monde, b.origine, j, mer)) * (1 - gardeDuLien(state, b.origine, j));
    garde0 = Math.max(garde0, gardePayee(state, j));
  }
  b.butin = Math.round(b.butin + prise - b.effectif);
  if (b.butin >= 0) b.effectif = Math.round(b.effectif * (CROISSANCE + (CROISSANCE - 1) * sansAttachesDe(state, b.origine)));
  else {
    b.butin = 0;
    b.effectif = Math.round(b.effectif * FONTE);
  }
  b.effectifMax = Math.max(b.effectifMax, b.effectif);
  if (b.effectif < EFFECTIF_MIN) return finir(state, b, monde, "dispersee", year, emit);

  // La répression : le mieux gardé des États du territoire, s'il a de quoi payer ses soldats (sinon `garde0` est nul).
  if (tirage(graine, b.origine, 1) < REPRESSION * Math.min(1, garde0 / GARDE_FORTE)) {
    b.effectif = Math.round(b.effectif / 2);
    if (b.effectif < EFFECTIF_MIN) return finir(state, b, monde, "detruite", year, emit);
    // Les soldats lui reprennent son butin et le lien qui la nourrissait le mieux (ils sont rangés du meilleur au moindre).
    b.butin = 0;
    if (b.liens.length <= 1) return finir(state, b, monde, "dispersee", year, emit);
    b.liens = b.liens.slice(1);
  }

  if (b.effectif >= EFFECTIF_DE_SEIGNEUR) seigneurie(state, b, year, c);
}

/** Une bande assez forte prend la plus petite ville faible de son territoire, et fonde un État par la même porte qu'une sécession. */
function seigneurie(state: WorldSimState, b: BandeSim, year: number, c: ContexteDesBandes): void {
  const pop = state.population.pop;
  const prenable = (i: number) => {
    const e = state.politique.maitre[i];
    return state.sites[i].founded && pop[i] < VILLE_PRENABLE && (e < 0 || (state.states[e].stabilite < ETAT_VACILLANT && c.tp.capitale[e] !== i)) && peutFonder(state, [i], year, c.tp);
  };
  const ville = [b.origine, ...b.liens].filter(prenable).sort((x, y) => pop[x] - pop[y] || x - y)[0];
  if (ville === undefined) return;
  finir(state, b, c.monde, "seigneur", year, c.emit);
  fonder(state, [ville], state.politique.maitre[ville], year, { kind: "bande", because: [eventId("band", b.naissance, c.monde.siteIds[b.origine])] }, c.monde, c.tp, c.tg, c.emit);
}

/** Ce qui, dans la région cette année, peut jeter des gens sur les routes ; la plus lourde d'abord, avec la ville qui la porte. */
interface Condition {
  cause: Exclude<CauseDeBande, "mode_de_vie" | "fuite">;
  because: string[];
  /** Les villes d'où la bande peut partir. */
  villes: number[];
  /** Le camp vaincu licencie des déserteurs, les autres des compagnies. */
  vaincu?: boolean;
}

/** L'année de la dernière paix d'un État, ou `null`. */
function dernierePaix(state: WorldSimState, e: number): number | null {
  let derniere: number | null = null;
  for (const p of state.guerres.dernierePaix[e]) if (p !== null && (derniere === null || p > derniere)) derniere = p;
  return derniere;
}

const poids = (x: Condition): number => (x.cause === "licenciement" && !x.vaincu ? LICENCIEMENT_SANS_DEFAITE : POIDS[x.cause]);

/** La chance de l'année : chaque condition multiplie. */
const chance = (conditions: readonly Condition[]): number => NAISSANCE * conditions.reduce((p, x) => p * poids(x), 1);

/** Les conditions de la région `r`, la plus lourde d'abord. `u` : le tirage de l'année, pour ne pas lire ce qui n'y changerait rien. */
export function conditionsDeLaRegion(state: WorldSimState, year: number, r: number, c: Flux, u = 0): Condition[] {
  const { monde } = c;
  const vivantes = monde.regionVilles[r].filter((i) => state.sites[i].founded && monde.voisins[i].some((j) => state.sites[j].founded));
  if (vivantes.length === 0) return [];
  const maitre = state.politique.maitre;
  const recente = (annee: number | null) => annee !== null && year - annee <= APRES_LA_GUERRE_ANS;
  const out: Condition[] = [];

  const vaincues = vivantes.filter((i) => maitre[i] >= 0 && recente(state.guerres.defaiteEn[maitre[i]]));
  const enPaix = vaincues.length > 0 ? vaincues : vivantes.filter((i) => maitre[i] >= 0 && recente(dernierePaix(state, maitre[i])));
  if (enPaix.length > 0) {
    // La défaite a laissé sa rancune, qui porte la paix dont elle vient ; pour les autres, `relierLesCauses` la retrouve.
    const paix = vaincues.length > 0 ? state.guerres.rancunes[maitre[vaincues[0]]].filter((x) => x.source.startsWith(`war_end:${state.guerres.defaiteEn[maitre[vaincues[0]]]}:`)).at(-1) : undefined;
    out.push({ cause: "licenciement", because: paix ? [paix.source] : [], villes: enPaix, vaincu: vaincues.length > 0 });
  }
  const affamees = vivantes.filter((i) => state.recoltes.famineDebut[i] !== null);
  if (affamees.length > 0) out.push({ cause: "famine", because: [], villes: affamees });
  const ruinee = monde.regionVilles[r].find((i) => !state.sites[i].founded && state.population.ruinee[i] !== null && year - state.population.ruinee[i]! < APRES_LA_RUINE_ANS);
  if (ruinee !== undefined) out.push({ cause: "ruine", because: [eventId("ruin", state.population.ruinee[ruinee]!, monde.siteIds[ruinee])], villes: vivantes });
  // Les routes en dernier, et seulement si elles peuvent encore faire pencher le tirage : c'est la condition la plus longue à lire.
  if (u >= chance(out) * POIDS.route_mal_gardee) return out;
  const exposees = vivantes.filter((i) =>
    monde.voisins[i].some((j, v) => {
      if (!state.sites[j].founded || gardeDuLien(state, i, j) >= GARDE_FAIBLE) return false;
      const cran = cranDuTrafic(passage(c, monde.debutLiens[i] + v));
      return cran === "frequente" || cran === "grand_axe";
    }),
  );
  if (exposees.length > 0) out.push({ cause: "route_mal_gardee", because: [], villes: exposees });
  return out.sort((a, b) => poids(b) - poids(a));
}

function naissance(state: WorldSimState, year: number, graine: number, r: number, c: ContexteDesBandes): void {
  // Le tirage d'abord : dix-neuf régions sur vingt s'arrêtent là, sans regarder leurs conditions (spec §12.2).
  const u = tirage(graine, 1_000_000 + r, 0);
  if (u >= CHANCE_MAX) return;
  const conditions = conditionsDeLaRegion(state, year, r, c, u);
  if (conditions.length === 0 || u >= chance(conditions)) return;
  const premiere = conditions[0];

  // La ville d'où elle part, et son territoire : là où il passe le plus sans être gardé.
  let origine = -1;
  let liens: Array<{ j: number; mer: boolean; appat: number }> = [];
  let mieux = 0;
  for (const i of premiere.villes) {
    if (state.bandes!.some((b) => b.origine === i && !estUnPeuple(b.genre))) continue;
    const siens = c.monde.voisins[i]
      .map((j, v) => ({ j, mer: c.monde.voisinsMer[i][v] === 1, d: c.monde.debutLiens[i] + v }))
      .filter(({ j, mer }) => state.sites[j].founded && bandeEntre(state, i, j, mer) === null)
      .map(({ j, mer, d }) => ({ j, mer, appat: passage(c, d) * (1 - gardeDuLien(state, i, j)) }))
      .filter((l) => l.appat > 0);
    const total = siens.reduce((n, l) => n + l.appat, 0);
    if (total <= mieux) continue;
    mieux = total;
    origine = i;
    liens = siens;
  }
  if (origine < 0) return;
  const genre = genreDe(state, origine, liens, premiere, tirage(graine, 1_000_000 + r, 1), c.monde);
  if (genre === null) return;
  const territoire = liens
    .filter((l) => l.mer === (genre === "pirates"))
    .sort((x, y) => y.appat - x.appat || x.j - y.j)
    .slice(0, LIENS_MAX)
    .map((l) => l.j);
  // V4-330 : qui n'a ni conjoint ni part d'héritage s'engage plus volontiers. Il n'en naît pas plus : elles sont plus nombreuses.
  const effectif = Math.round((DEPART + Math.floor(tirage(graine, 1_000_000 + r, 2) * DEPART_ECART)) * (1 + sansAttachesDe(state, origine)));
  const id = `bande:${year}:${c.monde.siteIds[origine]}`;
  const e = state.politique.maitre[origine];
  state.bandes!.push({
    id,
    genre,
    naissance: year,
    cause: premiere.cause,
    because: premiere.because,
    origine,
    etat: e >= 0 ? state.states[e].id : null,
    liens: territoire,
    effectif,
    effectifMax: effectif,
    butin: 0,
    graine: deriveSeed(graine, id), // `graineDeBande` la retrouve de la graine du monde.
    sansContrat: 0,
    chefs: 0,
  });
}

/** V4-338 (§6.6) — la chance par an qu'un village de fugitifs naisse près d'une ville qui en fait fuir, là où un chemin est mal tenu. */
const FUITE = 0.02;
const PAS_DES_FUITES = 10;
/** Passé un cinquième de gens tenus sous une forme dure, il s'en sauve assez pour tenir un marais. */
const PART_QUI_FAIT_FUIR = 0.2;
const PERSECUTION = CLES_DE_TRACES.indexOf("persecution");

function fuir(state: WorldSimState, year: number, graine: number, i: number, c: ContexteDesBandes): boolean {
  const { monde } = c;
  if (tirage(graine, 2_000_000 + i, 0) >= PAS_DES_FUITES * FUITE || !state.sites[i].founded) return false;
  const tenus = (state.servitude?.asservis[i] ?? 0) > PART_QUI_FAIT_FUIR && admetUneFormeDure(state.servitude!.formes[state.politique.maitre[i]] ?? []);
  const chasses = !tenus && state.reponses?.traces[i].some((x) => x[0] === PERSECUTION) === true && (minoriteVisee(state, monde, i) ?? -1) >= 0;
  if ((!tenus && !chasses) || state.bandes!.some((b) => b.origine === i && !estUnPeuple(b.genre))) return false;
  // Le marais, la montagne, la forêt : là où le pouvoir ne monte pas.
  const liens = monde.voisins[i].filter((j, v) => monde.voisinsMer[i][v] === 0 && state.sites[j].founded && gardeDuLien(state, i, j) < GARDE_FAIBLE && bandeEntre(state, i, j, false) === null).slice(0, LIENS_MAX);
  const effectif = Math.round(2 * (DEPART + Math.floor(tirage(graine, 2_000_000 + i, 1) * DEPART_ECART)));
  const pop = state.population.pop;
  if (liens.length === 0 || pop[i] < 20 * effectif) return false;
  // Ces gens viennent d'ici : la ville les perd, et ses fers aussi.
  if (tenus) state.servitude!.asservis[i] = Math.max(0, (state.servitude!.asservis[i] * pop[i] - effectif) / (pop[i] - effectif));
  pop[i] -= effectif;
  const id = `bande:${year}:${monde.siteIds[i]}`;
  const e = state.politique.maitre[i];
  const causes = tenus ? causeDeServitude(state, i).because : [];
  state.bandes!.push({ id, genre: "fugitifs", naissance: year, cause: "fuite", because: [...causes], origine: i, etat: e >= 0 ? state.states[e].id : null, liens, effectif, effectifMax: effectif, butin: 0, graine: deriveSeed(graine, id), sansContrat: 0, chefs: 0 });
  return true;
}

/** Le genre que la cause et le lieu permettent ; `null` : ces gens n'ont aucune route à tenir. */
function genreDe(state: WorldSimState, i: number, liens: ReadonlyArray<{ j: number; mer: boolean; appat: number }>, condition: Condition, u: number, monde: MondeSim): GenreDeBande | null {
  const terre = liens.some((l) => !l.mer);
  const mer = monde.port[i] === 1 && liens.some((l) => l.mer);
  const e = state.politique.maitre[i];
  // Des soldats que la paix rend à eux-mêmes : une compagnie chez qui n'a pas perdu, des déserteurs chez les vaincus.
  if (condition.cause === "licenciement" && terre && u < (condition.vaincu ? 0.1 : 0.35)) return "mercenaires";
  if (mer && (!terre || u > 0.7)) return "pirates";
  if (!terre) return null;
  const k = peuplePremier(state, i);
  const hostile = e >= 0 && state.states[e].cultureId !== null && k < monde.peupleIds.length && monde.peupleIds[k] !== state.states[e].cultureId;
  if (hostile && u > 0.4) return "pillards";
  const frontiere = liens.some((l) => !l.mer && state.politique.maitre[l.j] !== e);
  if (condition.cause === "route_mal_gardee" && frontiere && u < 0.35) return "contrebandiers";
  return "brigands";
}

/** Un monde créé avant ce ticket n'a encore aucune bande : elles naissent au fil des années jouées. */
export const bandesInitiales = (): BandeSim[] => [];

/** À la clôture : les bandes qui tiennent encore la route s'écrivent, sans fin. */
export function finishBandes(state: WorldSimState, monde: MondeSim, emit: Emit): void {
  for (const b of state.bandes ?? []) ecrireLaBande(b, monde, null, null, emit);
}
