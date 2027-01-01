import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { CURRENCY_ORDER, type CoinType, type Currency, type CurrencyDelta } from "../rules/currency";
import type { RegimeValues } from "./regime";
import { eventTypeOf, regimeFactor, type EventCity } from "./events";
import { OCCUPANT_PLACE_TYPES, type OccupantPlaceType } from "./occupants";
import { deriveSeed } from "./seed";
import { enInstant } from "./agenda";

/**
 * V3.2-39 — Le vol à la tire qui vise le personnage joué
 * (`specs/vie-du-monde.md` §7.5, décisions 12 et 13).
 *
 * Il passe par les règles : l'Escamotage du voleur (d20 + bonus, lancé ici,
 * à graine fixe : c'est le moteur qui lance, jamais l'IA) contre la
 * Perception passive du personnage, que le serveur tire de la fiche.
 *
 * - Remarqué : rien n'est pris, et le personnage le voit (une phrase).
 * - Pas remarqué : les pièces quittent la bourse, et RIEN n'est dit. Le
 *   moteur garde une découverte différée, annoncée comme fait établi la
 *   prochaine fois que la bourse sert, ou au plus tard quelques heures après,
 *   une seule fois.
 *
 * Le voleur est toujours l'une des personnes calculées présentes près du
 * personnage : il a une graine, donc une routine, et on peut le retrouver
 * dans ce lieu à ses heures.
 *
 * Module PUR.
 */

/** Les lieux où la foule permet de frôler quelqu'un sans qu'il s'en étonne. */
const LIEUX_DE_FOULE: readonly OccupantPlaceType[] = ["market", "tavern", "inn", "gambling_house", "fighting_pit"];
/** La chance par heure passée dans la foule, avant le régime (le facteur du vol à la tire du catalogue). */
const CHANCE_PAR_HEURE = 0.012;
const CHANCE_MAX = 0.2;

export interface Voleur {
  seed: number;
  /** Le libellé de l'esquisse au moment du vol (« porteur, jeune »). */
  label: string;
}

export interface TentativeDeVol {
  id: string;
  /** En heures absolues de l'horloge de la partie. */
  at: number;
  placeType: OccupantPlaceType;
  thief: Voleur;
  d20: number;
  bonus: number;
  total: number;
  /** La part de la bourse emportée, de 0,2 à 0,5. */
  part: number;
}

export interface DecouverteDifferee {
  id: string;
  at: number;
  /** Au plus tard à cette heure (heures absolues), le manque se découvre. */
  dueAt: number;
  placeType: OccupantPlaceType;
  locationId: string;
  /** Ce qui manque, par pièce (quantités positives). */
  stolen: Partial<Record<CoinType, number>>;
  /** Secret du serveur : le voleur, pour qu'on puisse le retrouver. Jamais dit dans la phrase. */
  thief: Voleur;
}

const zCount = z.number().int().positive().optional();
export const zDecouverteDifferee = z.object({
  id: z.string().min(1).max(40),
  at: z.number().int().min(0),
  dueAt: z.number().int().min(0),
  placeType: z.enum(OCCUPANT_PLACE_TYPES),
  locationId: z.string().min(1),
  stolen: z.object({ pp: zCount, gp: zCount, ep: zCount, sp: zCount, cp: zCount }),
  thief: z.object({ seed: z.number().int().min(0).max(0xffffffff), label: z.string().min(1).max(120) }),
});
/** Au plus quelques vols en attente d'être découverts : le reste est déjà annoncé. */
export const DECOUVERTES_MAX = 10;

const unit = (rng: SeededRng) => rng.nextInt(1_000_000) / 1_000_000;

/**
 * Les tentatives contre le personnage pendant les heures `]depuis, jusqua]`
 * passées dans ce lieu. Rien hors d'un lieu de foule, rien sans personne
 * présente pour voler.
 */
export function tentativesDeVol(params: {
  city: EventCity;
  regime: RegimeValues;
  placeType: OccupantPlaceType;
  placeKey: string;
  depuis: number;
  jusqua: number;
  voleurs: readonly Voleur[];
}): TentativeDeVol[] {
  const { city, regime, placeType, placeKey, voleurs } = params;
  if (!LIEUX_DE_FOULE.includes(placeType) || voleurs.length === 0 || city.population <= 0) return [];
  const type = eventTypeOf("vol_a_la_tire");
  const chance = Math.min(CHANCE_MAX, CHANCE_PAR_HEURE * (type ? regimeFactor(type, regime) : 1));
  const out: TentativeDeVol[] = [];
  for (let h = params.depuis + 1; h <= params.jusqua; h++) {
    const heure = enInstant(h).hour;
    // La nuit, la foule s'est dispersée : on ne se fait pas frôler dans une salle vide.
    if (heure < 7 || heure >= 23) continue;
    const seed = deriveSeed(city.seed, "vol-pj", placeKey, h);
    const rng = new SeededRng(seed);
    if (unit(rng) >= chance) continue;
    const thief = voleurs[rng.nextInt(voleurs.length)]!;
    // Un tire-laine des rues : Dextérité et maîtrise d'un habitué, de +2 à +6.
    const bonus = 2 + (deriveSeed(thief.seed, "escamotage") % 5);
    const d20 = 1 + rng.nextInt(20);
    out.push({ id: `vol-${seed}`, at: h, placeType, thief, d20, bonus, total: d20 + bonus, part: 0.2 + rng.nextInt(31) / 100 });
  }
  return out;
}

/** Ce que le voleur emporte : une part de chaque pièce courante, arrondie vers le bas. */
function butin(currency: Currency, part: number): Partial<Record<CoinType, number>> {
  const out: Partial<Record<CoinType, number>> = {};
  for (const coin of CURRENCY_ORDER) {
    const n = Math.floor(currency[coin] * part);
    if (n > 0) out[coin] = n;
  }
  return out;
}

export type IssueDuVol =
  | { kind: "rien" }
  | { kind: "remarque"; phrase: string }
  | { kind: "vole"; delta: CurrencyDelta; decouverte: Omit<DecouverteDifferee, "locationId"> };

const LIEU_DIT: Record<OccupantPlaceType, string> = {
  market: "dans la foule du marché",
  tavern: "dans la cohue de la taverne",
  inn: "dans la salle commune",
  temple: "au temple",
  barracks: "à la caserne",
  workshop: "à l'atelier",
  hermitage: "à l'ermitage",
  embassy: "à l'ambassade",
  bathhouse: "à l'étuve",
  burial_ground: "parmi les morts",
  street: "dans la rue",
  smoking_den: "à la fumerie",
  gambling_house: "autour des tables de jeu",
  brothel: "à la maison close",
  fighting_pit: "dans la presse, au bord de la fosse",
};

/**
 * Le jet du voleur contre la Perception passive (égalité : le personnage
 * remarque, comme une passive qui égale le DD). Une bourse vide : il n'y a
 * rien à prendre, rien ne se passe.
 */
export function resoudreVol(t: TentativeDeVol, perceptionPassive: number, currency: Currency): IssueDuVol {
  const pris = butin(currency, t.part);
  if (Object.keys(pris).length === 0) return { kind: "rien" };
  if (t.total <= perceptionPassive) {
    return { kind: "remarque", phrase: `Une main frôle ta bourse ${LIEU_DIT[t.placeType]} : tu te retournes à temps, et ${t.thief.label} recule en feignant de n'avoir rien fait.` };
  }
  const delta: CurrencyDelta = Object.fromEntries(Object.entries(pris).map(([c, n]) => [c, -n]));
  // Quelques heures plus tard au plus (de 2 à 5) : le temps de vouloir payer, ou de soupeser sa bourse.
  const dueAt = t.at + 2 + (deriveSeed(t.thief.seed, t.at, "decouverte") % 4);
  return { kind: "vole", delta, decouverte: { id: t.id, at: t.at, dueAt, placeType: t.placeType, stolen: pris, thief: t.thief } };
}

/**
 * Les découvertes à annoncer maintenant : l'heure est venue, ou la bourse
 * sert ce tour (un achat, un paiement). Celles-ci quittent la liste : une
 * découverte ne se dit qu'une fois.
 */
export function decouvertesDues(liste: readonly DecouverteDifferee[], maintenant: number, bourseUtilisee: boolean): { dues: DecouverteDifferee[]; restantes: DecouverteDifferee[] } {
  const dues = liste.filter((d) => bourseUtilisee || maintenant >= d.dueAt);
  return { dues, restantes: liste.filter((d) => !dues.includes(d)) };
}

const ABREGE: Record<CoinType, string> = { pp: "pp", gp: "po", ep: "pe", sp: "pa", cp: "pc" };

/** Le manque, en fait établi : ce qui manque, et depuis quand à peu près. Jamais le voleur. */
export function phraseDeDecouverte(d: DecouverteDifferee): string {
  const manque = CURRENCY_ORDER.filter((c) => (d.stolen[c] ?? 0) > 0)
    .map((c) => `${d.stolen[c]} ${ABREGE[c]}`)
    .join(", ");
  return `Ta bourse est plus légère qu'elle ne devrait : il y manque ${manque}. Quelqu'un te l'a soulagée sans que tu t'en aperçoives, ${LIEU_DIT[d.placeType]}, il y a quelques heures.`;
}
