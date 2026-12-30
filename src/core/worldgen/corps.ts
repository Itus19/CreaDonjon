import { deNom } from "./history/lieuxAventure";
import type { CleDInstitution } from "./societe";

/**
 * V4-279 (`specs/societes.md` §3.5) — les corps qui ne sont d'aucun État : une
 * institution assez forte dans trois villes de deux États se donne un siège.
 * Ici le catalogue fermé et les mots ; les corps vivants sont gardés avec les
 * pactes (`history/sim/corps.ts`), sous le même réglage du monde.
 *
 * Module PUR. Un genre nouveau s'ajoute à la fin.
 */

export const GENRES_DE_CORPS = ["church", "military_order", "council_of_faiths", "guild_league", "bank", "circle", "university", "chartered_company", "brotherhood", "merchant_league", "defence_league", "federation", "union", "sanctuary_peace", "gods_truce", "diet", "congress", "arbitration", "adventurers_guild"] as const;
export type GenreDeCorps = (typeof GENRES_DE_CORPS)[number];

export interface CorpsDef {
  nom: string;
  /** Ce qu'il fait, après « désormais, ». */
  fait: string;
  /** L'institution de ville dont ses maisons sont faites ; absente quand il naît autrement. */
  institution?: CleDInstitution;
}

export const CATALOGUE_DES_CORPS: Record<GenreDeCorps, CorpsDef> = {
  church: { nom: "Église", fait: "elle arbitre entre les trônes de sa foi, les sacre, et jette l'interdit sur qui trahit sa parole", institution: "temple_order" },
  military_order: { nom: "Ordre militaire", fait: "ses maisons gardent les routes d'un pays à l'autre", institution: "military_order" },
  council_of_faiths: { nom: "Concile", fait: "deux Églises s'y parlent, et leurs trônes se font moins souvent la guerre" },
  guild_league: { nom: "Ligue des guildes", fait: "une guilde prête à un trône d'un autre pays", institution: "merchant_guild" },
  bank: { nom: "Banque", fait: "elle prête aux trônes par-dessus les frontières, plus volontiers que personne", institution: "merchant_guild" },
  circle: { nom: "Cercle de mages", fait: "ses maisons gardent les savoirs que les villes oublient", institution: "school" },
  university: { nom: "Université", fait: "ses maîtres gardent les savoirs que les villes oublient", institution: "school" },
  chartered_company: { nom: "Compagnie à charte", fait: "elle tient un comptoir au loin et arme les convois de son pays" },
  brotherhood: { nom: "Confrérie de pèlerins", fait: "elle ouvre des maisons sur le chemin du sanctuaire, et les bandes s'en écartent" },
  merchant_league: { nom: "Ligue marchande", fait: "ses villes ferment ensemble leurs routes à qui prend l'une d'elles" },
  defence_league: { nom: "Ligue de défense", fait: "ses membres ont une caisse commune, un même chef de guerre, et viennent tous quand l'un est attaqué" },
  federation: { nom: "Fédération", fait: "chacun garde ses lois ; la guerre, les péages et la monnaie sont communs" },
  union: { nom: "Union des deux couronnes", fait: "un seul trône tient deux pays, et chacun garde sa loi" },
  sanctuary_peace: { nom: "Paix du sanctuaire", fait: "le lieu saint et ses chemins sont neutres, et qui les viole a tous les autres contre lui" },
  gods_truce: { nom: "Trêve des dieux", fait: "on se fait moins souvent la guerre entre fidèles, et l'on y épargne les marchands et les villes prises" },
  diet: { nom: "Diète", fait: "les membres y jugent leurs querelles et consentent l'impôt commun" },
  congress: { nom: "Congrès", fait: "les frontières y sont reconnues, et les villes prises ne sont plus mises à sac" },
  arbitration: { nom: "Arbitrage", fait: "on y porte sa querelle avant de prendre les armes" },
  adventurers_guild: { nom: "Guilde d'aventure", fait: "la même plaque vaut dans toutes ses maisons, et ses primes se paient d'une ville à l'autre", institution: "adventurers_hall" },
};

/** §3.6 — les cinq assemblées du droit commun : ce qu'il reste de la chance d'une guerre entre deux de leurs membres (choix maison), et si les usages de la guerre y deviennent communs. */
export const DROIT_COMMUN: Partial<Record<GenreDeCorps, { guerre: number; usages: boolean }>> = {
  sanctuary_peace: { guerre: 0.9, usages: false },
  gods_truce: { guerre: 0.7, usages: true },
  diet: { guerre: 0.5, usages: false },
  congress: { guerre: 0.4, usages: true },
  arbitration: { guerre: 0.6, usages: false },
};

/** §3.4 — les ligues : des corps qui ont une règle et des membres, non des maisons d'une même institution. */
export const LIGUES: ReadonlySet<GenreDeCorps> = new Set(["merchant_league", "defence_league", "federation", "union", "sanctuary_peace", "gods_truce", "diet", "congress", "arbitration"]);

export const FINS_DE_CORPS = ["schism", "lost_faith", "seized", "peace", "council_broken", "trade_ruined", "magic_banned", "purged", "charter_withdrawn", "bankrupt", "counter_lost", "shrine_fallen", "scattered", "swallowed", "hegemon", "federated", "pact_lost", "crowns_parted", "crowns_merged", "church_fallen", "guarantor_weak", "arbiter_at_war", "dissolved", "decreed"] as const;
export type FinDeCorps = (typeof FINS_DE_CORPS)[number];

export const PHRASE_DE_LA_FIN_D_UN_CORPS: Record<FinDeCorps, string> = {
  schism: "Ses fidèles se sont divisés.",
  lost_faith: "Sa foi a perdu les villes où il avait ses maisons.",
  seized: "Un trône endetté a saisi ses biens.",
  peace: "La paix a duré, et plus personne n'y entrait.",
  council_broken: "Les deux Églises ne se parlent plus.",
  trade_ruined: "Le commerce qui le portait s'est ruiné.",
  magic_banned: "La magie est devenue un crime là où il enseignait.",
  purged: "Ses maîtres ont été chassés.",
  charter_withdrawn: "Le trône a repris sa charte.",
  bankrupt: "Le trône qui l'avait fondée ne payait plus rien.",
  counter_lost: "Son comptoir lointain est perdu.",
  shrine_fallen: "Le sanctuaire où l'on allait n'est plus à cette foi.",
  scattered: "Ses maisons se sont fermées une à une.",
  swallowed: "Un seul trône en tenait la moitié.",
  hegemon: "Le plus fort des membres tenait les autres : la caisse commune est devenue un tribut.",
  federated: "Ses membres se sont unis de plus près.",
  pact_lost: "Le pacte qui la portait s'est défait.",
  crowns_parted: "Les deux couronnes se sont séparées.",
  crowns_merged: "Les deux pays n'en font plus qu'un.",
  church_fallen: "L'Église qui la gardait n'est plus.",
  guarantor_weak: "Son garant n'est plus assez fort pour la faire respecter.",
  arbiter_at_war: "L'arbitre a pris les armes à son tour.",
  dissolved: "Ses membres se sont dispersés.",
  decreed: "On en a décidé ainsi.",
};

/** Le plafond d'un monde ; au-delà, rien ne naît tant que rien n'est mort. */
export const CORPS_MAX = 24;
/** Au-delà, une maison de plus ne change rien (choix maison). */
export const MAISONS_MAX = 40;

/** « Université de Valdor » : un corps porte le nom de la ville de son siège. */
export const nomDuCorps = (genre: GenreDeCorps, siege: string): string => `${CATALOGUE_DES_CORPS[genre].nom} ${deNom(siege)}`;
