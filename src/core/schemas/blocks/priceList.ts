import { z } from "zod";
import { FAMILLES_DE_DENREES } from "../../economie/familles";
import { CLES_D_ALTERATION } from "../../nature/clesDAlteration";
import { RESERVE_FAMILIES } from "../../nature/familles";
import { CURRENCY_ORDER } from "../../rules/currency";

/**
 * V3.2-9 (ADR 0110) — bloc « Carte et tarifs » d'un lieu : ce qu'on y sert
 * ou y loue, et à quel prix. C'est la liste FERMÉE des offres du lieu : le
 * moteur y lit un prix (jamais dans une phrase), l'intention d'achat (V3.2-10)
 * ne reconnaît que ces offres, et le modèle ne reçoit que ces prix (V3.2-11).
 *
 * Tirée une fois par le générateur Taverne puis figée (`seed` la rejoue) ;
 * l'auteur peut la corriger à la main, et le wiki l'emporte.
 */

/** Les rubriques de la carte, dans l'ordre d'affichage. Libellés : `messages/*.json`, `blocs.carte.rubriques`. */
export const PRICE_LIST_GROUPS = ["lodging", "starters", "mains", "desserts", "drinks", "goods", "herbs", "other"] as const;
export type PriceListGroup = (typeof PRICE_LIST_GROUPS)[number];

/** V4-80 : un étal dont l'assortiment se calcule en entier d'après le pays et la saison. Absent : une table (auberge, taverne). */
export const PRICE_LIST_SHOPS = ["market", "herbalist"] as const;
export type PriceListShop = (typeof PRICE_LIST_SHOPS)[number];

export const zOfferPrice = z.object({
  amount: z.number().min(0).max(1_000_000),
  coin: z.enum(CURRENCY_ORDER),
});
export type OfferPrice = z.infer<typeof zOfferPrice>;

export const zPriceListOffer = z.object({
  /** Stable : un achat (V3.2-10) et une ardoise (V3.2-11) désignent l'offre par cet identifiant. */
  id: z.string().regex(/^[a-z0-9-]{1,60}$/),
  label: z.string().trim().min(1).max(160),
  group: z.enum(PRICE_LIST_GROUPS),
  price: zOfferPrice,
  /** Facultatif : la fiche de règle d'un objet vendu (une arme, une corde). */
  rule_key: z.string().trim().min(1).max(120).optional(),
  /**
   * V4-85 : la famille de denrées que suit le prix, posée au tirage. `price`
   * est alors le prix de base ; le prix d'ici se calcule à la lecture
   * (`appliquerLeMarche`). Absente (et sans `rule_key`) : le prix écrit est
   * le prix payé.
   */
  family: z.enum(FAMILLES_DE_DENREES).optional(),
  /**
   * V4-80 : une offre que le moteur ajoute à la lecture d'après le pays et la
   * semaine. Jamais écrite dans le bloc : elle ne vit que dans la carte rendue.
   */
  local: z.literal(true).optional(),
  /** V4-80 : une chose de la nature ou des champs, vendue à la portion ; elle entre dans le sac sous son nom (`inventory.wild`). */
  wild: z.object({ family: z.enum(RESERVE_FAMILIES), species: z.string().min(1).max(80), edible: z.boolean(), /** V4-77 : ce qu'on peut en faire, écrit sur la ligne du sac. */ uses: z.array(z.string().regex(/^[a-z]+$/)).max(12).optional(), /** V4-103 : la propriété d'une denrée altérée par la magie. */ altered: z.enum(CLES_D_ALTERATION).optional() }).optional(),
});
export type PriceListOffer = z.infer<typeof zPriceListOffer>;

export const zPriceListBlockData = z
  .object({
    __v: z.literal(1),
    /** Clé de l'option de l'axe `wealth` retenue au tirage (`modeste`, `correcte`, `reputee`) ; nulle pour une carte saisie à la main. */
    wealth: z.string().trim().min(1).max(40).nullable(),
    /** Graine du tirage, pour le rejouer ; nulle pour une carte saisie à la main. */
    seed: z.number().int().min(0).max(2 ** 32 - 1).nullable(),
    /** V4-80 : l'étal que tient le lieu. */
    shop: z.enum(PRICE_LIST_SHOPS).optional(),
    /** V4-80 : la carte suit-elle la saison et le pays ? Absent : oui pour une carte tirée (`seed`) ou un étal, non pour une carte saisie à la main. */
    follow_country: z.boolean().optional(),
    offers: z.array(zPriceListOffer).max(80),
  })
  .refine((d) => new Set(d.offers.map((o) => o.id)).size === d.offers.length, { message: "Deux offres de même identifiant." });
export type PriceListBlockData = z.infer<typeof zPriceListBlockData>;

export const DEFAULT_PRICE_LIST_BLOCK_DATA: PriceListBlockData = { __v: 1, wealth: null, seed: null, offers: [] };
