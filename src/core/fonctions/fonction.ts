import { z } from "zod";
import { QUARTIERS } from "../economie/logement";
import { zTroupeau } from "../economie/troupeauEtat";

/**
 * V4-293 (`specs/societes.md` §12.2, ADR 0213) — une fonction : ce qu'une
 * personne **tient**, un bien, une affaire, des gens, un corps, une charge.
 * Neuf, fermées. Ce module dit ce qu'est une fonction et ce qu'on y décide ;
 * `comptes.ts` la fait tourner, `registre.ts` dit qui la tient.
 *
 * Module PUR ; la scène part au navigateur : rien de lourd ici.
 */

export const FONCTIONS = ["household", "owner", "keeper", "employer", "company", "master", "office", "lord", "ruler"] as const;
export type GenreDeFonction = (typeof FONCTIONS)[number];

/** Ce qu'on tient au juste, selon le genre : le bien, l'affaire, la charge, le corps. */
export const OBJETS = {
  household: ["home"],
  owner: ["house", "land", "shop", "ship", "herd", "shares"],
  keeper: ["inn", "store", "workshop"],
  employer: ["people"],
  company: ["band"],
  master: ["guild", "temple", "school", "counter", "refuge"],
  office: ["judge", "guard", "collector", "council"],
  lord: ["fief"],
  ruler: ["state", "regency"],
} as const satisfies Record<GenreDeFonction, readonly string[]>;
export type ObjetDe<G extends GenreDeFonction> = (typeof OBJETS)[G][number];
export type Objet = ObjetDe<GenreDeFonction>;

/** Ce qu'un cran change au compte : la part des recettes, celle des coûts, celle des risques. 1 : rien. */
export interface EffetDeLevier {
  recettes?: number;
  couts?: number;
  risques?: number;
}
type Levier = Readonly<Record<string, EffetDeLevier>>;

/**
 * Les leviers qui se **règlent**, une liste fermée par fonction ; le premier
 * cran est ce qui vaut tant qu'on n'a rien décidé. Ce qui se **fait** une fois
 * (vendre, embaucher, juger, déclarer la guerre) est un geste, pas un réglage :
 * il vit dans la règle de sa fonction. Les nombres sont des choix maison.
 */
export const LEVIERS = {
  household: {
    gifts: { none: {}, share: { couts: 1 } },
  },
  owner: {
    use: { let: {}, live: { recettes: 0, risques: 0.5 }, empty: { recettes: 0 } },
    rent: { usual: {}, low: { recettes: 0.75, risques: 0.5 }, high: { recettes: 1.25, risques: 2 } },
    upkeep: { usual: {}, none: { couts: 0, risques: 2 }, good: { couts: 1.5, risques: 0.5 } },
    // V4-385 — ce qu'on fait des petits d'un troupeau : ses comptes viennent des têtes, pas d'un facteur.
    young: { usual: {}, keep: {}, sell: {} },
  },
  keeper: {
    price: { usual: {}, low: { recettes: 0.9, risques: 0.5 }, high: { recettes: 1.15, risques: 1.75 } },
    stock: { usual: {}, lean: { recettes: 0.9, couts: 0.6 }, full: { recettes: 1.1, couts: 1.5 } },
  },
  employer: {
    wages: { usual: {}, low: { couts: 0.8, risques: 3 }, high: { couts: 1.2, risques: 0.4 } },
    conditions: { usual: {}, hard: { recettes: 1.1, risques: 2 }, kind: { recettes: 0.95, risques: 0.5 } },
  },
  company: {
    contracts: { usual: {}, safe: { recettes: 0.7, risques: 0.4 }, bold: { recettes: 1.4, risques: 2 } },
    split: { equal: {}, leader_double: { risques: 1.25 }, wages: { risques: 1.25 }, common_chest: { risques: 0.75 } },
  },
  master: {
    admission: { usual: {}, open: { recettes: 1.15, risques: 1.25 }, closed: { recettes: 0.85, risques: 1.25 } },
    dues: { usual: {}, low: { recettes: 0.7, risques: 0.5 }, high: { recettes: 1.3, risques: 2 } },
  },
  office: {
    hand: { fair: {}, lenient: { risques: 1.25 }, harsh: { risques: 1.5 } },
    favours: { refused: {}, taken: { recettes: 1.3, risques: 3 } },
  },
  lord: {
    local_tax: { usual: {}, low: { recettes: 0.7, risques: 0.4 }, high: { recettes: 1.3, risques: 2.5 } },
    labour_due: { usual: {}, none: { recettes: 0.9, risques: 0.7 }, heavy: { recettes: 1.1, risques: 1.75 } },
    guard: { usual: {}, few: { couts: 0.7, risques: 1.5 }, many: { couts: 1.4, risques: 0.7 } },
  },
  ruler: {
    tax: { usual: {}, low: { recettes: 0.7, risques: 0.4 }, high: { recettes: 1.3, risques: 2.5 } },
    spending: { usual: {}, spare: { couts: 0.7, risques: 1.5 }, generous: { couts: 1.3, risques: 0.6 } },
  },
} as const satisfies Record<GenreDeFonction, Readonly<Record<string, Levier>>>;

/** Le cran qui vaut tant qu'on n'a rien décidé : le premier de la liste. */
export const leviersDe = (genre: GenreDeFonction): Readonly<Record<string, Levier>> => LEVIERS[genre];
export const cranDe = (f: Pick<Fonction, "genre" | "decisions">, levier: string): string => f.decisions[levier] ?? Object.keys(leviersDe(f.genre)[levier] ?? {})[0] ?? "";

const zDecisions = z.record(z.string().max(20), z.string().max(20));

/** Une fonction, qui que ce soit qui la tienne. */
export const zFonction = z
  .object({
    /** Stable : deux fonctions au même endroit ne se confondent pas. */
    id: z.string().min(1).max(160),
    genre: z.enum(FONCTIONS),
    objet: z.string().min(1).max(20),
    nom: z.string().min(1).max(120),
    cityId: z.string().min(1).max(160),
    quartier: z.enum(QUARTIERS),
    /** Combien de gens elle compte : les membres, les personnes employées, les familles d'une terre, les âmes d'un fief. */
    gens: z.number().int().min(0).max(10_000_000),
    decisions: zDecisions,
  })
  .refine((f) => (OBJETS[f.genre] as readonly string[]).includes(f.objet), { message: "ce genre de fonction ne tient pas cela" })
  .refine((f) => Object.entries(f.decisions).every(([l, c]) => Object.hasOwn(leviersDe(f.genre), l) && Object.hasOwn(leviersDe(f.genre)[l]!, c)), { message: "une décision hors des leviers de la fonction" });
export type Fonction = z.infer<typeof zFonction>;

/** Combien de saisons valent une année. */
export const SAISONS_PAR_AN = 4;
export const JOURS_PAR_SAISON = 90;

/** V4-294 (§12.3) — pourquoi un loyer ne rentre pas, de ce qui accable la ville à ce qui tient à la personne. */
export const CAUSES_D_IMPAYE = ["famine", "epidemic", "war", "rent_too_high", "no_work", "poverty", "debt", "bad_year"] as const;
export type CauseDImpaye = (typeof CAUSES_D_IMPAYE)[number];

/** V4-296 (§12.2, §11.7) — une personne employée à la saison. */
export const TALENTS = ["low", "fair", "high"] as const;
export const EMPLOYES_MAX = 24;
export const zEmploye = z.object({
  /** Sa page, si elle en a une : sa vie (V4-274) et son attitude comptent alors. */
  id: z.string().min(1).max(160).optional(),
  nom: z.string().min(1).max(120),
  seed: z.number().int().min(0).max(0xffffffff),
  talent: z.enum(TALENTS),
  depuis: z.number().int(),
  /** De 0 à 100 : l'agrégat du §11.7. */
  loyaute: z.number().int().min(0).max(100),
  /** Combien de saisons de suite elle a été mal payée, ou pas du tout. */
  malPayee: z.number().int().min(0).max(100),
  /** Combien de saisons elle a appris auprès de quelqu'un de meilleur. */
  apprise: z.number().int().min(0).max(100),
  demande: z.enum(["wages", "conditions"]).optional(),
});
export type Employe = z.infer<typeof zEmploye>;

/** V4-295 (§12.2, §12.9) — les métiers qu'on peut ouvrir dans une échoppe. */
export const METIERS_DE_COMMERCE = ["forge", "carpentry", "weaving", "brewery", "bakery", "jewelry", "apothecary", "grocery", "tavern"] as const;
export type MetierDeCommerce = (typeof METIERS_DE_COMMERCE)[number];
export const PRIX_DE_COMMERCE = ["low", "usual", "high"] as const;
export type PrixDeCommerce = (typeof PRIX_DE_COMMERCE)[number];
export const OUTILLAGE_MAX = 2;
/** Le commerce d'en face : ce qu'il a décidé ne se déduit pas, il répond au personnage. */
export const zVoisin = z.object({
  /** V4-301 — sa vie, si la partie la suit : ce qui arrive à son commerce lui arrive. */
  id: z.string().min(1).max(160).optional(),
  nom: z.string().min(1).max(120),
  seed: z.number().int().min(0).max(0xffffffff),
  prix: z.enum(PRIX_DE_COMMERCE),
  /** Combien de saisons de suite il n'a presque rien vendu. */
  creuses: z.number().int().min(0).max(100),
  /** Fermé, depuis combien de saisons. */
  ferme: z.number().int().min(0).max(100).optional(),
});
export type Voisin = z.infer<typeof zVoisin>;
export const zCommerce = z.object({
  metier: z.enum(METIERS_DE_COMMERCE),
  /** Ce que vaut le personnage à cet ouvrage : selon qu'il en maîtrise l'outil. */
  talent: z.enum(TALENTS),
  outillage: z.number().int().min(0).max(OUTILLAGE_MAX),
  /** Ce qui reste en réserve, compté au prix d'usage. */
  reserveCp: z.number().int().min(0),
  voisin: zVoisin,
});
export type Commerce = z.infer<typeof zCommerce>;

/**
 * V4-301 (§12.9) — ce que tient une personne que la partie suit, et ce qu'elle
 * y a décidé. Quoi, cela se déduit de sa vie ; ses décisions se gardent avec
 * elle : la prochaine se compare à la dernière.
 */
export const zGestion = z.object({
  genre: z.enum(FONCTIONS),
  objet: z.string().min(1).max(20),
  decisions: zDecisions,
  /** Les murs qu'elle a rachetés pour les louer. */
  murs: z.number().int().min(1).max(20).optional(),
  /** V4-364 : les bêtes qu'elle élève. */
  troupeau: zTroupeau.optional(),
});
export type Gestion = z.infer<typeof zGestion>;

/** V4-297 (§12.8) — la consigne, en un mot : tenir, étendre, épargner. */
export const CONSIGNES = ["hold", "grow", "save"] as const;
export type Consigne = (typeof CONSIGNES)[number];
export const CAUSES_DE_DETOURNEMENT = ["need", "greed", "low_pay"] as const;
export type CauseDeDetournement = (typeof CAUSES_DE_DETOURNEMENT)[number];
/** La personne à qui l'on confie une fonction. Sa loyauté et ce qu'elle a pris sont des secrets : la scène ne part jamais telle quelle au navigateur. */
export const zDelegue = z.object({
  id: z.string().min(1).max(160).optional(),
  nom: z.string().min(1).max(120),
  seed: z.number().int().min(0).max(0xffffffff),
  talent: z.enum(TALENTS),
  consigne: z.enum(CONSIGNES),
  depuis: z.number().int(),
  loyaute: z.number().int().min(0).max(100),
  /** Lu une fois sur sa fiche : ce qui la tente, ce qu'elle ne ferait jamais. */
  tente: z.boolean(),
  jamais: z.boolean(),
  ambition: z.boolean(),
  /** Ce qui manque dans ses livres, depuis quand, et pourquoi. */
  pris: z.object({ cp: z.number().int().min(1), saisons: z.number().int().min(1), cause: z.enum(CAUSES_DE_DETOURNEMENT) }).optional(),
  /** Le personnage le sait. */
  su: z.literal(true).optional(),
  /** La dernière saison où il a regardé les livres lui-même. */
  verifie: z.number().int().optional(),
});
export type Delegue = z.infer<typeof zDelegue>;

/**
 * Ce que le personnage tient, gardé avec la partie (champ facultatif de la
 * scène, sans migration ; « Annuler ce tour » le défait). Aucun compte n'est
 * gardé : ils se recalculent (règle 16). Ce qui reste dû et ce que contient un
 * coffre ne se recalculent pas : c'est de l'argent, comme une bourse.
 */
export const zFonctionTenue = z.object({
  fonction: zFonction,
  /** La saison (`année × 4 + saison`) où il l'a prise. */
  depuis: z.number().int(),
  /** La prochaine saison à compter : jusque-là, tout est réglé, et il était là. */
  aCompter: z.number().int(),
  duCp: z.number().int().min(0),
  coffreCp: z.number().int().min(0),
  /** V4-294 — la saison où l'on a commencé à devoir : au bout d'un an, on saisit. */
  duDepuis: z.number().int().optional(),
  /** V4-294 — qui loue ce bien, ce qu'elle doit, et pourquoi elle n'a pas payé. */
  locataire: z.object({ id: z.string().min(1).max(160).optional(), nom: z.string().min(1).max(120), seed: z.number().int().min(0).max(0xffffffff), duCp: z.number().int().min(0), cause: z.enum(CAUSES_D_IMPAYE).optional() }).optional(),
  /** V4-294 — vide trop longtemps : des gens s'y sont mis. */
  occupee: z.literal(true).optional(),
  /** V4-296 — les personnes qu'il emploie, une par une ; `fonction.gens` en est le compte. */
  employes: z.array(zEmploye).max(EMPLOYES_MAX).optional(),
  /** V4-295 — l'atelier ou l'échoppe qu'il fait tourner, dans ses murs. */
  commerce: zCommerce.optional(),
  /** V4-385 — les bêtes d'un troupeau : des têtes, par âge ; `fonction.gens` en est le compte. */
  troupeau: zTroupeau.optional(),
  /** V4-297 — à qui il l'a confiée. */
  delegue: zDelegue.optional(),
  /** V4-301 — quelqu'un d'ici veut l'acheter, à ce prix, jusqu'à cette saison comprise. */
  offre: z.object({ nom: z.string().min(1).max(160), cp: z.number().int().min(1), jusqua: z.number().int() }).optional(),
  /** V4-297 — cette personne se l'est appropriée : il ne tient plus qu'une réclamation. */
  usurpee: z.object({ nom: z.string().min(1).max(120), depuis: z.number().int() }).optional(),
});
export type FonctionTenue = z.infer<typeof zFonctionTenue>;
/** Quatre biens au plus (V4-351), et de quoi tenir le reste. */
export const FONCTIONS_MAX = 20;
export const zFonctionsTenues = z.array(zFonctionTenue).max(FONCTIONS_MAX);
