import { z } from "zod";

/**
 * V4-86 — ce que la scène retient du commerce : des faits de jeu, jamais un
 * prix (règle 16). À part de `negoce.ts` parce que `scene.ts` le lit.
 */

/** Des ventes encore présentes à l'esprit des marchands d'une ville. */
export const zVentesRecentes = z.object({
  /** La ville de la carte, ou la page du lieu hors de la carte. */
  lieu: z.string().min(1).max(80),
  /** `gros:<denrée>` ou `famille:<famille>`. */
  cle: z.string().min(1).max(60),
  unites: z.number().int().positive(),
  /** Le jour où `unites` a été compté. */
  jour: z.number().int(),
});
export type VentesRecentes = z.infer<typeof zVentesRecentes>;

export const VENTES_SUIVIES_MAX = 60;

/** Le marchandage du jour dans un lieu : un seul essai, sa réussite comme son échec tiennent jusqu'au lendemain. */
export const zMarchandage = z.object({
  lieu: z.string().min(1).max(80),
  jour: z.number().int(),
  sens: z.enum(["achat", "vente"]),
  facteur: z.number().min(0.5).max(2),
});
export type Marchandage = z.infer<typeof zMarchandage>;
export type SensDuMarchandage = Marchandage["sens"];

/** V4-409 — les pièces d'un étal déjà achetées ce mois-ci : chacune est unique, et l'étal se regarnit le mois d'après. */
export const zEtalEntame = z.object({ lieu: z.string().min(1).max(80), mois: z.number().int(), pris: z.array(z.number().int().nonnegative()).max(12) });
export type EtalEntame = z.infer<typeof zEtalEntame>;
export const ETALS_SUIVIS_MAX = 20;

// ——— V4-102 : le marché des connaisseurs ———

export const GOUTS = ["arms", "relics", "fossils", "curiosities"] as const;
export type Gout = (typeof GOUTS)[number];
export const METIERS_DE_CONNAISSEUR = ["collector", "sage", "antiquary", "cleric", "mage"] as const;
export type MetierDeConnaisseur = (typeof METIERS_DE_CONNAISSEUR)[number];

/** Un objet magique tel que le marché le lit : sa fiche, et ce qui fait son estimation. Jamais un prix. */
export const zPieceRare = z.object({
  cle: z.string().min(1).max(120),
  nom: z.string().min(1).max(200),
  rarete: z.string().min(1).max(60),
  categorie: z.string().max(120),
  consommable: z.boolean(),
});
export type PieceRare = z.infer<typeof zPieceRare>;

/** Une pièce cherchée sur commande : le sort en est jeté à la commande, la réponse vient au jour dit. */
export const zCommande = z.object({ piece: zPieceRare, jour: z.number().int(), pretLe: z.number().int(), trouvee: z.boolean() });
export type Commande = z.infer<typeof zCommande>;

/** Quelqu'un que le personnage a rencontré : qui c'est ne change plus, même si le monde change. */
export const zConnaisseurConnu = z.object({
  cle: z.string().min(1).max(80),
  siteId: z.string().min(1).max(80),
  entityId: z.string().min(1).max(64),
  nom: z.string().min(1).max(120),
  metier: z.enum(METIERS_DE_CONNAISSEUR),
  gout: z.enum(GOUTS),
  bourseCp: z.number().int().nonnegative(),
  graine: z.number().int().nonnegative(),
  /** Ce qui manque à sa bourse depuis ses derniers achats, compté au jour `jour`. */
  depenseCp: z.number().int().nonnegative(),
  jour: z.number().int(),
  /** Ce qu'il a à vendre ce mois-ci ; `null` : rien. `mois` : le mois du tirage. */
  aVendre: z.object({ mois: z.number().int(), piece: zPieceRare.nullable() }).optional(),
  commande: zCommande.optional(),
});
export type ConnaisseurConnu = z.infer<typeof zConnaisseurConnu>;
export const CONNAISSEURS_CONNUS_MAX = 20;

/** Ce que le personnage a tenté de savoir d'un objet de son sac : un seul essai par objet. */
export const zEstimationTentee = z.object({ objet: z.string().min(1).max(80), sait: z.boolean() });
export type EstimationTentee = z.infer<typeof zEstimationTentee>;
export const ESTIMATIONS_SUIVIES_MAX = 80;

// ——— V4-88 : le marché noir ———

export const METIERS_DU_MILIEU = ["fence", "smuggler", "broker"] as const;
export type MetierDuMilieu = (typeof METIERS_DU_MILIEU)[number];

/** Quelqu'un du milieu que le personnage a trouvé : il sait où le revoir. */
export const zContactDuMilieu = z.object({
  cle: z.string().min(1).max(80),
  siteId: z.string().min(1).max(80),
  entityId: z.string().min(1).max(64),
  nom: z.string().min(1).max(120),
  metier: z.enum(METIERS_DU_MILIEU),
  /** Les objets introuvables sur les étals qu'il a sous la main ce mois-ci, au prix des règles ; le cours s'applique à la lecture. */
  objets: z.object({ mois: z.number().int(), liste: z.array(z.object({ cle: z.string().min(1).max(120), nom: z.string().min(1).max(200), prixCp: z.number().int().positive() })).max(8) }).optional(),
});
export type ContactDuMilieu = z.infer<typeof zContactDuMilieu>;
export const CONTACTS_CONNUS_MAX = 40;

/** La dernière fois qu'il a cherché le marché noir : un essai par jour et par ville. */
export const zRechercheDuMarcheNoir = z.object({ siteId: z.string().min(1).max(80), jour: z.number().int() });
export type RechercheDuMarcheNoir = z.infer<typeof zRechercheDuMarcheNoir>;
