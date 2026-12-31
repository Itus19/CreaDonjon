import { SeededRng } from "../dice/rng";
import type { EtalEntame } from "../economie/memoire";
import { ETALS_SUIVIS_MAX } from "../economie/memoire";
import { estCessible, moisDuJour, PART_A_LA_VENTE } from "../economie/connaisseurs";
import { NIVEAUX_D_ABONDANCE } from "../economie/familles";
import { horsDesEtals, type DenreeAuMarche, type Marche } from "../economie/prix";
import { normalizeForMatching } from "../linker/normalize";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { deriveSeed } from "../worldgen/seed";
import { BASES } from "./bases";
import { niveauDeLAtelier } from "./commande";
import { denreeDeLObjet, valeurDe, valeurDeGemme, valeurDeLOuvrage } from "./objetAssemble";
import { faitsDeLaVille, provenanceDe, type Provenance } from "./provenance";
import { rareteDe } from "./rarete";
import { FACTURES } from "./recette";
import { famillesDeBase, type FamilleDeBase } from "./tables";
import { tirerUnObjet, type ObjetTire } from "./tirage";

/**
 * V4-409 (specs/butin-procedural.md §10) — l'étal d'un marché ou d'un atelier : le travail des artisans de la ville, au
 * prix de sa matière. Module PUR : tout se retire à la même graine chaque mois de jeu, et rien n'en est gardé que les
 * pièces déjà prises. Aucun prix stocké (règle 16), et le niveau du personnage n'y entre pas.
 */

// ——— Le prix ———

/**
 * Le prix d'un objet assemblé, neuf, sur un étal. L'ouvrage suit le cours de sa matière. Un objet enchanté se vend comme
 * chez un connaisseur : au-dessus de son estimation, que la matière peut relever mais jamais brader ; le racheter pour le
 * revendre ne rapporte donc rien, dans aucune ville. `marchandage` : le facteur du jour.
 */
export function prixALEtal(item: InventoryItem, prixDeBaseCp: number, cours = 1, marchandage = 1, coursDesGemmes = 1): number {
  // V4-430 : la pierre sertie se paie à son propre cours, comme chez un joaillier.
  const pierre = item.made?.gem ? valeurDeGemme(item.made.gem) * Math.max(1, coursDesGemmes) : 0;
  const avecLaPierre = (n: number) => n + Math.max(Math.ceil(pierre), Math.round(pierre * PART_DU_JOAILLIER * marchandage));
  const ouvrage = valeurDeLOuvrage(item, prixDeBaseCp);
  if (!item.made || rareteDe({ props: item.made.props }) === null) return avecLaPierre(Math.max(1, Math.round(ouvrage * cours * marchandage)));
  const estimation = valeurDe({ ...item, made: { ...item.made, gem: undefined } }, prixDeBaseCp);
  return avecLaPierre(Math.max(estimation, Math.round((estimation + ouvrage * Math.max(0, cours - 1)) * PART_A_LA_VENTE.reserve * marchandage)));
}

/** Un dixième au-dessus de la pierre, comme `gemmes.ts`. */
const PART_DU_JOAILLIER = 1.1;

// ——— Ce qui s'y vend ———

/** Ce que fait chaque atelier : les familles de bases de ses pièces. La forge fait les lames et les armures. */
const METIERS = {
  forge: ["blade", "metal_armor"],
  bois: ["wood"],
  cuir: ["leather"],
  etoffe: ["cloth"],
  bijou: ["jewel"],
} as const satisfies Record<string, readonly FamilleDeBase[]>;
export type MetierDAtelier = keyof typeof METIERS;

const MOTS_DU_METIER: readonly (readonly [MetierDAtelier, RegExp])[] = [
  ["forge", /\b(forge\w*|marteau|soufflet|enclume|tenaille|meule|armurier\w*|armuriere\w*)\b/],
  ["bois", /\b(rabot|gouge|menuis\w*|charpent\w*|archer\w*|arc)\b/],
  ["cuir", /\b(tann\w*|cuir|sellier\w*|selliere\w*|cordonn\w*)\b/],
  ["etoffe", /\b(navette|fuseau|tiss\w*|taill(?:eur|euse)\w*|drap\w*)\b/],
  ["bijou", /\b(joaill\w*|bijout\w*|orfevre\w*|compas)\b/],
];
/** Le métier d'un atelier : ce que dit son nom ; sinon, un tirage à la graine du lieu. `null` : un moulin ne vend pas d'épée. */
export function metierDeLAtelier(nom: string, graine: number): MetierDAtelier | null {
  const t = normalizeForMatching(nom);
  if (/\b(moulin|boulang\w*|pain)\b/.test(t)) return null;
  const dit = MOTS_DU_METIER.find(([, mots]) => mots.test(t));
  if (dit) return dit[0];
  const auHasard = ["forge", "forge", "bois", "cuir", "bijou"] as const;
  return auHasard[new SeededRng(deriveSeed(graine >>> 0, "metier-de-l-atelier")).nextInt(auHasard.length)]!;
}

const basesDe = (familles: readonly FamilleDeBase[]): string[] => [...BASES.keys()].filter((k) => familles.includes(famillesDeBase(k)[0]!));
/** Au marché, plusieurs mains : ce qui se porte et ce qui se tient. */
const AU_MARCHE = [...BASES.keys()];

/** Les pièces d'un étal, du hameau à la grande ville. */
const PIECES: readonly (readonly [number, number])[] = [[20_000, 6], [4_000, 5], [800, 4], [0, 2]];
/** En dessous, personne n'a de quoi payer l'ouvrage d'un maître : il se vend ailleurs. */
const POPULATION_D_UN_MAITRE = 800;
const DE_MAITRE = FACTURES.indexOf("master");

export interface PieceDEtal {
  /** Son rang dans le tirage du mois : ce que la scène retient quand on l'achète. */
  rang: number;
  objet: ObjetTire;
  /** Le cours de sa matière ici ; `null` : hors d'une ville de la carte. */
  cote: DenreeAuMarche | null;
}

/** Ce qui sort d'une ville, son marché compris : là où le fer manque, on forge peu de fer. */
export function provenanceAuMarche(ville: SettlementBlockData, marche: Marche | null): Provenance {
  const milieu = (NIVEAUX_D_ABONDANCE.length - 1) / 2;
  return provenanceDe(faitsDeLaVille(ville, marche ? (f) => NIVEAUX_D_ABONDANCE.indexOf(marche[f].niveau) - milieu : undefined));
}

/**
 * Les pièces du mois. Au marché (`metier` absent), chacune vient d'une main différente ; à l'atelier, toutes de la même,
 * au niveau que ses commandes promettent (V4-408). Qui vend sait ce qu'il vend : une pièce enchantée est reconnue.
 */
export function etalDuMois(p: { ville: SettlementBlockData; lieu: string; jour: number; metier?: MetierDAtelier; marche?: Marche | null; origine?: string; entames?: readonly EtalEntame[] }): PieceDEtal[] {
  const { ville, metier, marche = null } = p;
  const mois = moisDuJour(p.jour);
  const ici = provenanceAuMarche(ville, marche);
  const familles = metier ? METIERS[metier] : null;
  const provenance: Provenance = familles ? { ...ici, niveau: niveauDeLAtelier(ville.seed, familles[0], ici), maitres: 0 } : ici;
  const bases = familles ? basesDe(familles) : AU_MARCHE;
  const pris = new Set(p.entames?.find((e) => e.lieu === p.lieu && e.mois === mois)?.pris ?? []);
  const combien = PIECES.find(([seuil]) => ville.population >= seuil)![1];
  return Array.from({ length: combien }, (_, rang) => rang).flatMap((rang): PieceDEtal[] => {
    if (pris.has(rang)) return [];
    const objet = tirerUnObjet({ bases, provenance, connu: true, ...(p.origine ? { origine: p.origine } : {}) }, deriveSeed(ville.seed >>> 0, "etal", p.lieu, mois, rang));
    if (!objet) return [];
    if (ville.population < POPULATION_D_UN_MAITRE && FACTURES.indexOf(objet.made.craft) >= DE_MAITRE) return [];
    // Une pièce légendaire ne se vend pas sur un étal.
    const rarete = rareteDe(objet.made);
    if (rarete && !estCessible({ rarete: rarete.replace("_", " ") })) return [];
    const denree = denreeDeLObjet(objet.made, objet.base.key);
    const cote = denree && marche ? marche[denree] : null;
    return cote && horsDesEtals(cote) ? [] : [{ rang, objet, cote }];
  });
}

// ——— Ce que la scène en retient ———

/** Une pièce est partie : elle ne reviendra pas ce mois-ci. */
export function prendreALEtal(entames: readonly EtalEntame[] | undefined, p: { lieu: string; jour: number; rang: number }): EtalEntame[] {
  const mois = moisDuJour(p.jour);
  const ici = entames?.find((e) => e.lieu === p.lieu && e.mois === mois);
  // Un étal d'un autre mois est regarni : on n'en retient plus rien.
  const autres = (entames ?? []).filter((e) => e !== ici && e.mois === mois);
  return [...autres, { lieu: p.lieu, mois, pris: [...new Set([...(ici?.pris ?? []), p.rang])] }].slice(-ETALS_SUIVIS_MAX);
}
