import { z } from "zod";
import { DE_LA_FAMILLE, FAMILLES_DE_DENREES, NIVEAUX_D_ABONDANCE, type FamilleDeDenree, type NiveauDAbondance } from "./familles";

/**
 * V4-87 (specs/economie-des-denrees.md §6) — ce qu'un État fait du commerce
 * d'une famille de denrées. Une liste fermée, une politique par famille au
 * plus. L'histoire dit lesquelles sont en vigueur (`sim/edits.ts`) ; ce module
 * dit ce qu'elles font aux prix et aux étals. Le prix de base des règles ne
 * change jamais (règles 8 et 18).
 *
 * Module PUR.
 */
export const POLITIQUES = ["price_cap", "monopoly", "tax", "ban", "requisition", "licensed", "state_run"] as const;
export type Politique = (typeof POLITIQUES)[number];

/** Pourquoi un État édicte : jamais sans raison. */
export const CAUSES_D_EDIT = ["famine", "dette", "guerre"] as const;
export type CauseDEdit = (typeof CAUSES_D_EDIT)[number];

/** Comment l'État gouverne au moment de l'édit : c'est ce qui choisit entre deux politiques pour une même crise. */
export const POIGNES = ["firm", "measured", "loose"] as const;
export type Poigne = (typeof POIGNES)[number];

export const zPolitiqueDuLieu = z.object({ policy: z.enum(POLITIQUES), family: z.enum(FAMILLES_DE_DENREES), since: z.number().int().optional() });
/** Une politique en vigueur ; `since` : l'année de l'édit, absente quand le MJ l'a posée. */
export type PolitiqueDuLieu = z.infer<typeof zPolitiqueDuLieu>;
export const zPolitiquesDuLieu = z
  .array(zPolitiqueDuLieu)
  .max(FAMILLES_DE_DENREES.length)
  .refine((l) => new Set(l.map((p) => p.family)).size === l.length, "Une famille de denrées a deux politiques");

/** Le prix officiel sous un prix fixé : celui des règles. */
export const PRIX_FIXE = 1;
/** Ce que chaque politique ajoute au prix d'achat (spec §6.2) ; rien de cela ne va à qui vend. */
export const SURCOTE: Readonly<Partial<Record<Politique, number>>> = { monopoly: 1.5, tax: 1.3, licensed: 1.2, state_run: 1.5 };
/** L'octroi : ce que l'État retient sur la vente d'une denrée taxée. */
export const OCTROI = 0.1;
/** Le péage à la porte d'une ville dont l'État taxe une denrée, en pièces d'argent : à pied, ou avec des bêtes de charge. */
const PEAGE = 2;
const PEAGE_AVEC_DES_BETES = 5;
export function peageDeLaPorte(politiques: readonly PolitiqueDuLieu[], avecDesBetes: boolean): number {
  return politiques.some((p) => p.policy === "tax") ? (avecDesBetes ? PEAGE_AVEC_DES_BETES : PEAGE) : 0;
}
/** Une réquisition vide les étals de deux crans. */
const CRANS_REQUISITIONNES = 2;

export function niveauApresRequisition(niveau: NiveauDAbondance): NiveauDAbondance {
  return NIVEAUX_D_ABONDANCE[Math.max(0, NIVEAUX_D_ABONDANCE.indexOf(niveau) - CRANS_REQUISITIONNES)]!;
}

/** Ce qu'une politique rapporte au trésor de l'État chaque année, en années de recette ; et ce qu'elle coûte à sa stabilité et à ses villes. */
export const EFFETS_DANS_L_HISTOIRE: Readonly<Record<Politique, { recette: number; stabilite: number; richesse: number }>> = {
  price_cap: { recette: 0, stabilite: 0.005, richesse: -0.002 },
  monopoly: { recette: 0.04, stabilite: -0.002, richesse: -0.002 },
  tax: { recette: 0.03, stabilite: -0.003, richesse: -0.001 },
  ban: { recette: 0, stabilite: -0.002, richesse: -0.001 },
  requisition: { recette: 0.05, stabilite: -0.008, richesse: -0.003 },
  licensed: { recette: 0.02, stabilite: 0, richesse: 0 },
  state_run: { recette: 0.06, stabilite: -0.003, richesse: -0.003 },
};

/** La politique d'une famille dans cette liste. */
export function politiqueDe(politiques: readonly PolitiqueDuLieu[] | undefined, famille: FamilleDeDenree): Politique | null {
  return politiques?.find((p) => p.family === famille)?.policy ?? null;
}

/** V4-217 — la politique que vaut chaque statut légal (`STATUTS_LEGAUX`) : une seule règle de prix pour les drogues et les autres denrées. */
const POLITIQUE_DU_STATUT: readonly (Politique | null)[] = [null, "tax", "licensed", "state_run", "ban"];

/** Les politiques d'une ville, avec la loi de son État sur les drogues (V4-217) ; ce qui est déjà réglé des drogues l'emporte. `statuts` : ceux des commerces de l'ombre, les drogues d'abord. */
export function avecLaLoiDesDrogues(politiques: readonly PolitiqueDuLieu[], statuts: readonly number[] | undefined): readonly PolitiqueDuLieu[] {
  const policy = statuts ? POLITIQUE_DU_STATUT[statuts[0]!] : null;
  return !policy || politiqueDe(politiques, "drugs") !== null ? politiques : [...politiques, { policy, family: "drugs" }];
}

// ——— Dire une politique, en mots ————————————————————————————————————————

export const NOM_DE_POLITIQUE: Readonly<Record<Politique, string>> = {
  price_cap: "Prix officiel", monopoly: "Monopole", tax: "Taxe", ban: "Interdiction", requisition: "Réquisition", licensed: "Permis de vente", state_run: "Régie",
};

/** « Monopole du sel », « Réquisition des bêtes ». */
export const nomDeLEdit = (p: Pick<PolitiqueDuLieu, "policy" | "family">): string => `${NOM_DE_POLITIQUE[p.policy]} ${DE_LA_FAMILLE[p.family][1]}`;

const EFFET_EN_MOTS: Readonly<Record<Politique, string>> = {
  price_cap: "personne ne peut vendre plus cher ; quand la denrée manque, les étals se vident",
  monopoly: "une seule maison a le droit de vendre, et elle vend cher",
  tax: "tout coûte plus cher, et l'octroi retient sa part sur ce qu'on y vend",
  ban: "plus rien en vente libre",
  requisition: "l'armée se sert d'abord, et les étals se vident",
  licensed: "il faut un permis pour vendre, et les clients le paient",
  state_run: "l'État est le seul marchand, et il vend cher",
};
export const effetDeLaPolitique = (p: Politique): string => EFFET_EN_MOTS[p];

/** « Monopole du sel : une seule maison… », avec l'année quand l'histoire la connaît. */
export function phraseDeLEdit(p: PolitiqueDuLieu): string {
  return `${nomDeLEdit(p)}${p.since === undefined ? "" : `, depuis l'an ${p.since}`} : ${effetDeLaPolitique(p.policy)}.`;
}

// ——— Ce que le personnage en sait ————————————————————————————————————————

const PREFIXE = "edict:";
/** Ce qu'une ville règle du commerce d'une famille de denrées, appris sur place (facette de la page de la ville). */
export const facetteDEdit = (f: FamilleDeDenree): string => `${PREFIXE}${f}`;
export const estUneFacetteDEdit = (cle: string): boolean => cle.startsWith(PREFIXE);
/** Les politiques en vigueur dont ces facettes disent la denrée. */
export function editsConnus(facettes: Iterable<string>, politiques: readonly PolitiqueDuLieu[]): PolitiqueDuLieu[] {
  const sues = new Set(facettes);
  return politiques.filter((p) => sues.has(facetteDEdit(p.family)));
}
