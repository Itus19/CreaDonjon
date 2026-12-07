import { villeDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import { PRICE_LIST_GROUPS, type OfferPrice, type PriceListGroup, type PriceListOffer } from "../../schemas/blocks/priceList";
import { COIN_VALUE_CP, type CoinType } from "../../rules/currency";
import { priceCp } from "../../rules/priceList";
import type { SettlementHistoryPresent } from "../../schemas/blocks/settlement";

/**
 * V3.2-195 (spec §7.5, lignes directrices) — la porte d'entrée du présent :
 * ce que le jeu lit d'une ville que l'histoire a laissée. Les consommateurs
 * (prix, occupants, météo, événements, rumeurs) passent par `presentDe` et
 * n'ouvrent jamais le résumé eux-mêmes. Un monde sans histoire, ou dont le
 * résumé précède ce ticket, rend `null` : chaque consommateur garde alors son
 * comportement d'avant.
 */

export interface PresentDeVille {
  /** La famine en cours (`fin` nulle) ou finie depuis moins de deux ans ; `source` : l'événement. */
  famine: { depuis: number; fin: number | null; force: number; source: string } | null;
  /** L'épidémie en cours ou finie depuis moins de cinq ans. */
  epidemie: { depuis: number; fin: number | null; source: string } | null;
  /** Les réfugiés arrivés depuis dix ans, en personnes. */
  refugies: number;
  /** La stabilité de l'État qui tient la ville (0 à 1), `null` pour une ville libre. */
  stabilite: number | null;
  /** La guerre que mène l'État de la ville (événement), `null` en paix. */
  guerre: string | null;
  /** Les peuples de la ville au présent, `[peuple, part]`, dès 5 %. */
  peuples: ReadonlyArray<readonly [string, number]>;
  /** L'écart de température du présent, global plus celui de la région, en °C. */
  ecartClimatC: number;
  /** Une sécheresse dure dans la région. */
  secheresse: boolean;
}

/** `regionId` : la région de la ville sur la carte (à défaut, la ville elle-même, comme la simulation). */
export function presentDe(siteId: string, resume: HistorySummary | undefined, regionId?: string): PresentDeVille | null {
  const present = resume?.present;
  if (!resume || !present) return null;
  const brut = resume.towns.find((t) => t[0] === siteId);
  const ville = brut ? villeDuResume(brut) : null;
  const touchee = present.towns.find((t) => t[0] === siteId);
  const maitre = ville?.masters[ville.masters.length - 1]?.[1] ?? null;
  const etat = maitre !== null ? present.states.find((s) => s[0] === maitre) : undefined;
  const region = present.regions.find((r) => r[0] === (regionId ?? siteId));
  const famine = touchee?.[1] ?? null;
  const epidemie = touchee?.[2] ?? null;
  return {
    famine: famine ? { depuis: famine[0], fin: famine[1], force: famine[2], source: famine[3] } : null,
    epidemie: epidemie ? { depuis: epidemie[0], fin: epidemie[1], source: epidemie[2] } : null,
    refugies: touchee?.[3] ?? 0,
    stabilite: etat?.[1] ?? null,
    guerre: etat?.[2] ?? null,
    peuples: ville?.peoples ?? [],
    ecartClimatC: Math.round((resume.climate.globalAnomalyC + (region?.[1] ?? 0)) * 100) / 100,
    secheresse: region?.[2] === 1,
  };
}

/** Les rubriques de la carte qui se mangent ou se boivent : une famine les renchérit. */
const NOURRITURE: ReadonlySet<PriceListGroup> = new Set(["starters", "mains", "desserts", "drinks"]);
/**
 * Ce qui vient d'ailleurs : une guerre qui coupe la route le renchérit.
 * Écart : la carte ne dit pas d'où vient un plat ; les boissons (vin, bière
 * de loin) et « le reste » (les objets) sont tenus pour venus d'ailleurs.
 */
const VENU_D_AILLEURS: ReadonlySet<PriceListGroup> = new Set(["drinks", "other"]);

export const FAMINE_PRIX_MIN = 1.15;
export const FAMINE_PRIX_MAX = 2;
export const GUERRE_PRIX = 1.2;

/** Le multiplicateur de prix de chaque rubrique ; tout vaut 1 sans histoire ni fléau. */
export function multiplicateursDePrix(present: PresentDeVille | null): Record<PriceListGroup, number> {
  let famine = 1;
  if (present?.famine) {
    const pleine = Math.min(FAMINE_PRIX_MAX, Math.max(FAMINE_PRIX_MIN, 1 + present.famine.force));
    famine = present.famine.fin === null ? pleine : 1 + (pleine - 1) / 2;
  }
  const guerre = present?.guerre ? GUERRE_PRIX : 1;
  const out = {} as Record<PriceListGroup, number>;
  for (const g of PRICE_LIST_GROUPS) out[g] = (NOURRITURE.has(g) ? famine : 1) * (VENU_D_AILLEURS.has(g) ? guerre : 1);
  return out;
}

/** Les pièces d'un prix rendu, de la plus grosse à la plus petite : l'électrum, rare au comptoir, n'en est pas. */
const PIECES: readonly CoinType[] = ["pp", "gp", "sp", "cp"];

/** Un prix multiplié, arrondi au cuivre supérieur, dit dans la plus grosse pièce exacte qui ne dépasse pas celle d'origine. */
function multiplier(price: OfferPrice, facteur: number): OfferPrice {
  if (facteur === 1) return price;
  const cp = Math.ceil(priceCp(price) * facteur - 1e-9);
  const plafond = COIN_VALUE_CP[price.coin];
  const piece = PIECES.find((c) => COIN_VALUE_CP[c] <= plafond && cp % COIN_VALUE_CP[c] === 0) ?? "cp";
  return { amount: cp / COIN_VALUE_CP[piece], coin: piece };
}

/** La carte d'un lieu au présent de l'histoire : chaque offre prend le multiplicateur de sa rubrique. */
export function appliquerLePresentAuxPrix(offres: readonly PriceListOffer[], facteurs: Record<PriceListGroup, number>): PriceListOffer[] {
  return offres.map((o) => (facteurs[o.group] === 1 ? o : { ...o, price: multiplier(o.price, facteurs[o.group]) }));
}

/** Ce que le bloc Ville garde du présent (sans les peuples ni le climat, déjà recopiés à leur place). */
export function presentPourLaVille(present: PresentDeVille): SettlementHistoryPresent {
  return {
    stability: present.stabilite,
    famine: present.famine ? { since: present.famine.depuis, end: present.famine.fin, force: present.famine.force, source: present.famine.source } : null,
    epidemic: present.epidemie ? { since: present.epidemie.depuis, end: present.epidemie.fin, source: present.epidemie.source } : null,
    refugees: present.refugies,
    war: present.guerre,
  };
}
