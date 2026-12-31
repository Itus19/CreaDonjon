import { formeDeSociete } from "../../groupes";
import { possedantsDeLHistoire } from "./travail";
import { usageDuCouple } from "../../intime";
import { VIE_DE_REFERENCE } from "../../longevite";
import {
  ANS_POUR_L_USAGE, CLES_DE_PARENTE, deduireLaParente, estUneLoiDeFamille, LOIS_DE_FAMILLE, morcelerUneGeneration, naissancesDe, partSansAttaches, premiereBascule, SANS_ATTACHES_MAX,
  type Bascule, type FaitsDeParente, type Parente, type ParenteDeduite, type VilleDeParente,
} from "../../parente";
import { FILLES_MANQUANTES, PART_DES_ABANDONS, partTenue } from "../../politiquesDesNaissances";
import { CLES_DE_TRACES } from "../../reponses";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { formeLueDansLHistoire } from "./formeLue";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import { intimeDe, PAS_DES_VALEURS } from "./moeurs";
import { CAPACITE_PAR_HABITANT, type MondeSim } from "./monde";
import { aLaTrace, empriseIci } from "./silence";
import { USURE_MAX } from "./terres";

/**
 * V4-328 (`specs/societes.md` §4.3 et §4.12, ADR 0202) — la parenté dans
 * l'histoire. Ce n'est pas une couche de plus (V4-261) : la couche des mœurs
 * l'appelle après sa dérive, au pas de dix ans. Elle déduit la parenté des
 * villes et écrit au journal l'axe qui a basculé, avec sa cause.
 *
 * Rien n'entre dans l'instantané (règle 16). La parenté déjà dite au journal
 * vit dans les tableaux de travail : une histoire qui reprend la relit de la
 * ville du jour. Rien ne se passe tant que le réglage `parente` du monde n'est
 * pas « alive ». Aucun tirage.
 */
export interface TravailParente {
  /** Une ville de bergers ou de gens de mer : les hommes y sont au loin la moitié de l'année. */
  auLoin: Uint8Array;
  /** L'espérance de vie de chaque peuple (`monde.peupleIds`). */
  vies: Float64Array;
  /** Ce que le journal a déjà dit de chaque ville ; `null` : une ville qui vient de naître, ou une histoire qui reprend. */
  dite: (ParenteDeduite | null)[];
  /** Ce qu'elle était à la relecture d'avant. */
  derniere: (ParenteDeduite | null)[];
  /** Par ville et par axe, depuis combien de relectures la ville vit autrement que ce qui est dit. */
  attente: Uint8Array;
}

/** Au-delà, une ville vit d'autre chose que de ses bateaux ou de ses troupeaux. */
const VILLE_D_UN_SEUL_METIER = 5_000;
const PAYS_DE_TROUPEAUX = new Set(["savanna", "cold_desert", "hot_desert", "tundra"]);
/** Un pays de montagne : on monte en estive (mètres). */
const ESTIVE = 1_000;
/** Une guerre qui dure : les hommes ne rentrent plus. */
const LONGUE_GUERRE = 10;
/** La ville est à la limite de sa terre, et sa terre est à demi usée : il y faut bien plus de vingt ans. */
const CHARGE_PLEINE = 0.9;
const TERRE_FATIGUEE = 0.5;
/** Une ville jeune, ou qui n'emploie pas la moitié de sa terre. */
const VILLE_JEUNE = 100;
const CHARGE_LEGERE = 0.5;
const LONGUE_FAIM = 5;
const PAUVRE = 0.8;
const [UNIONS_LIBRES, ARMEE] = [CLES_DE_TRACES.indexOf("free_unions"), CLES_DE_TRACES.indexOf("standing_army")];

export function travailParente(world: AbstractWorld, monde: MondeSim): TravailParente {
  const biome = new Map([...world.sites.map((s) => [s.id, s.settlement.biome] as const), ...(world.freeSites ?? []).map((f) => [f.id, f.biome] as const)]);
  const vies = new Map(world.cultures.map((c) => [c.id, c.species?.lifespan ?? VIE_DE_REFERENCE]));
  return {
    auLoin: Uint8Array.from(monde.siteIds, (id, i) => {
      const mer = monde.voisinsMer[i]!.filter((m) => m === 1).length;
      const gensDeMer = monde.port[i] === 1 && 2 * mer > monde.voisins[i]!.length;
      return gensDeMer || PAYS_DE_TROUPEAUX.has(biome.get(id) ?? "") || monde.altitude[i]! >= ESTIVE ? 1 : 0;
    }),
    vies: Float64Array.from(monde.peupleIds, (id) => vies.get(id) ?? VIE_DE_REFERENCE),
    dite: monde.siteIds.map(() => null),
    derniere: monde.siteIds.map(() => null),
    attente: new Uint8Array(monde.siteIds.length * CLES_DE_PARENTE.length),
  };
}

/** Ce que l'histoire sait de la ville `i` et que sa page ne pourrait pas retrouver. */
export function faitsDeLaParente(state: WorldSimState, monde: MondeSim, t: Pick<TravailParente, "auLoin">, i: number, year: number): FaitsDeParente {
  const p = state.population;
  const charge = (p.pop[i]! * CAPACITE_PAR_HABITANT * monde.facteurTerre[i]!) / monde.capacite[i]!;
  const usure = (state.terres?.usure[i] ?? 0) / USURE_MAX;
  const fondee = p.fondeeEn[i];
  const jeune = fondee != null && fondee > state.startYear && year - fondee < VILLE_JEUNE;
  const land = charge >= CHARGE_PLEINE && usure >= TERRE_FATIGUEE ? "short" : jeune || charge < CHARGE_LEGERE ? "ample" : undefined;
  const e = state.politique.maitre[i]!;
  const longueGuerre = e >= 0 && state.guerres.enCours.some((g) => year - g.debut >= LONGUE_GUERRE && (g.chefs.includes(e) || g.allies.some((a) => a.includes(e))));
  const faim = state.recoltes.famineDebut[i];
  const laws = Object.fromEntries((state.reponses?.traces[i] ?? []).flatMap((x) => (estUneLoiDeFamille(CLES_DE_TRACES[x[0]]!) ? [[CLES_DE_TRACES[x[0]]!, Math.max(0, year - x[2])]] : []))) as FaitsDeParente["laws"];
  return {
    ...(land ? { land } : {}),
    ...((t.auLoin[i] === 1 && p.pop[i]! < VILLE_D_UN_SEUL_METIER) || longueGuerre ? { away: true as const } : {}),
    ...(faim != null && year - faim >= LONGUE_FAIM ? { hungry: true as const } : {}),
    ...(Object.keys(laws!).length > 0 ? { laws } : {}),
  };
}

/** La ville `i` l'année `year`, telle que ses maisons la vivent. */
export function villeDeParenteDeLHistoire(state: WorldSimState, monde: MondeSim, t: TravailParente, i: number, year: number, enGuerre: boolean): VilleDeParente {
  const v = formeLueDansLHistoire(state, monde, i, enGuerre);
  const forme = formeDeSociete(v);
  const possedants = possedantsDeLHistoire(state, monde, i, v, forme);
  const garde = (rang: number) => state.reponses?.traces[i]!.some((x) => x[0] === rang) === true;
  const faits = faitsDeLaParente(state, monde, t, i, year);
  const { parts, nbParts } = state.population;
  let premier = 0;
  for (let k = 1; k < nbParts; k++) if (parts[i * nbParts + k]! > parts[i * nbParts + premier]!) premier = k;
  const a = (cle: string) => v.institutions.some((x) => x.cle === cle);
  return {
    // En dixièmes, comme la page de la ville le garde : l'histoire et la page y lisent le même usage.
    couple: usageDuCouple(Math.round(10 * intimeDe(state, i, 0)) / 10, garde(UNIONS_LIBRES)),
    valeurs: v.valeurs,
    forme,
    population: v.population,
    pauvre: state.economie.richesse[i]! < PAUVRE,
    classes: v.classes,
    terre: faits.land ?? "enough",
    hommesAuLoin: faits.away === true,
    affamee: faits.hungry === true,
    armeeDeMetier: garde(ARMEE),
    ecole: a("school"),
    guildes: a("craft_guilds") || a("merchant_guild"),
    temple: a("temple_order"),
    ...(faits.laws ? { lois: faits.laws } : {}),
    vie: t.vies[premier] ?? VIE_DE_REFERENCE,
    ...(possedants !== undefined ? { possedants } : {}),
  };
}

/** La parenté que la ville `i` vit cette année, et les lois de famille qui y tiennent. `enGuerre` : par État, ou déjà lu pour elle. */
export function lireLaParente(state: WorldSimState, monde: MondeSim, t: TravailParente, i: number, year: number, enGuerre: ArrayLike<number> | boolean): { parente: Parente; lois: VilleDeParente["lois"] } {
  const e = state.politique.maitre[i]!;
  const v = villeDeParenteDeLHistoire(state, monde, t, i, year, typeof enGuerre === "boolean" ? enGuerre : e >= 0 && enGuerre[e] === 1);
  return { parente: deduireLaParente(v).parente, lois: v.lois };
}

/** V4-330 (§4.7) — ce que la parenté de la ville, telle qu'on la dit, fait à la génération qui vient (`foyers.ts`). */
function peserSurLaVille(state: WorldSimState, i: number, v: VilleDeParente, parente: Parente): void {
  const f = state.foyers;
  if (f === undefined) return;
  // V4-387 : une limite des naissances se paie une génération plus tard, et tout de suite en enfants laissés.
  const tenue = aLaTrace(state, i, "birth_law") ? partTenue(empriseIci(state, i, state.politique.maitre[i]!)) : 0;
  f.filles ??= f.naissances.map(() => 0);
  f.naissances[i] = naissancesDe(parente) * (1 - f.filles[i]!);
  f.filles[i] = parente.descent === "father" ? FILLES_MANQUANTES * tenue : 0;
  f.sansAttaches[i] = Math.min(SANS_ATTACHES_MAX, partSansAttaches(v, parente) + PART_DES_ABANDONS * tenue);
  f.morcele[i] = morcelerUneGeneration(f.morcele[i]!, v, parente);
}

/** Une loi de famille assez vieille pour l'emporter, et que le journal n'a pas encore dite (§4.5) : elle n'attend pas le tour de sa ville. */
function loiMure(state: WorldSimState, i: number, year: number, dite: Parente): boolean {
  for (const x of state.reponses?.traces[i] ?? []) {
    const cle = CLES_DE_TRACES[x[0]]!;
    if (estUneLoiDeFamille(cle) && year - x[2] >= ANS_POUR_L_USAGE && dite[LOIS_DE_FAMILLE[cle].axe] !== LOIS_DE_FAMILLE[cle].cran) return true;
  }
  return false;
}

/** On relit chaque ville une fois par génération : un tiers d'entre elles à chaque pas de dix ans, pour que le calcul reste léger. */
const TOURS = ANS_POUR_L_USAGE / PAS_DES_VALEURS;
/** Un usage change quand deux relectures de suite le disent : une mauvaise décennie n'y change rien. */
const RELECTURES = 2;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Au pas de dix ans : ce que la ville est devenue, et au plus un axe par ville qui change au journal ; les autres attendent. */
export function stepParente(state: WorldSimState, year: number, monde: MondeSim, t: TravailParente, enGuerre: ArrayLike<number>, emit: Emit): void {
  if (monde.parente !== "alive" || state.moeurs?.valeurs === undefined || (year - state.startYear) % PAS_DES_VALEURS !== 0) return;
  const A = CLES_DE_PARENTE.length;
  const tour = (year - state.startYear) / PAS_DES_VALEURS;
  for (let i = 0; i < monde.siteIds.length; i++) {
    if (!state.sites[i]!.founded) {
      t.dite[i] = null;
      t.derniere[i] = null;
      continue;
    }
    const dite = t.dite[i];
    const sonTour = (tour + i) % TOURS === 0;
    if (!sonTour && !(dite && loiMure(state, i, year, dite.parente))) continue;
    const e = state.politique.maitre[i]!;
    const v = villeDeParenteDeLHistoire(state, monde, t, i, year, e >= 0 && enGuerre[e] === 1);
    const deduite = deduireLaParente(v);
    const dire = (b: Bascule) => {
      const { cause } = b;
      emit({ kind: "kinship_shift", year, siteId: monde.siteIds[i]!, axis: b.axe, from: b.de, to: b.a, reason: "loi" in cause ? cause.loi : cause.condition, fallen: cause.tombee }, { kind: "parente", because: [] });
      dite!.parente = { ...dite!.parente, [b.axe]: b.a };
      dite!.raisons = { ...dite!.raisons, [b.axe]: deduite.raisons[b.axe] };
      t.attente[i * A + CLES_DE_PARENTE.indexOf(b.axe)] = 0;
    };
    // La loi tenue une génération a déjà attendu : elle passe la première, et son axe seul bouge.
    const parLaLoi = dite ? premiereBascule(dite, deduite, (axe) => "loi" in deduite.raisons[axe]) : null;
    if (!sonTour) {
      if (parLaLoi) dire(parLaLoi);
      continue;
    }
    const derniere = t.derniere[i];
    t.derniere[i] = deduite;
    if (!dite || !derniere) {
      t.dite[i] = { parente: { ...deduite.parente }, raisons: { ...deduite.raisons } };
      t.attente.fill(0, i * A, (i + 1) * A);
      peserSurLaVille(state, i, v, deduite.parente);
      continue;
    }
    let mur = false;
    for (let a = 0; a < A; a++) {
      const axe = CLES_DE_PARENTE[a]!;
      const k = i * A + a;
      if (dite.parente[axe] === deduite.parente[axe]) t.attente[k] = 0;
      else {
        // La raison de l'usage qui s'en va est celle du dernier jour où la ville le suivait encore.
        if (t.attente[k] === 0) dite.raisons[axe] = derniere.raisons[axe];
        t.attente[k] = Math.min(255, t.attente[k]! + 1);
        if (t.attente[k]! >= RELECTURES) mur = true;
      }
    }
    const b = parLaLoi ?? (mur ? premiereBascule(dite, deduite, (axe) => t.attente[i * A + CLES_DE_PARENTE.indexOf(axe)]! >= RELECTURES) : null);
    if (b) dire(b);
    peserSurLaVille(state, i, v, dite.parente);
  }
}
