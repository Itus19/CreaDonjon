import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { jugementPropre, rangDeCran } from "./coutumes";
import { ADMISE, statutDeForme } from "./servitude";
import { valeurDe } from "./valeurs";

/**
 * V4-335 (`specs/societes.md` §5.8) — le crédit entre les gens : ce que la ville
 * pense de l'usure, ce qu'un prêt coûte, et ce qui arrive à qui ne rend pas.
 * Les mêmes fonctions pour un PNJ et pour le personnage. Les taux et les bornes
 * sont des choix maison ; aucun ne vient d'un modèle. Module PUR.
 */

/** Les quatre créanciers (§16.3 des sociétés) : `person` couvre la famille, le marchand et l'usurier ; la différence est l'intérêt. */
export const CREANCIERS = ["person", "guild", "temple", "state"] as const;
export type Creancier = (typeof CREANCIERS)[number];
export const SURETES = ["pledge", "surety", "word"] as const;
export type Surete = (typeof SURETES)[number];

export const STATUTS_DE_L_USURE = ["open", "tolerated", "reserved", "forbidden"] as const;
export type StatutDeLUsure = (typeof STATUTS_DE_L_USURE)[number];
/** À qui le prêt revient quand il est réservé : un peuple minoritaire (sa clé), ou une foi admise qui n'a pas cet interdit (son nom). */
export type GroupeQuiPrete = { genre: "people"; cle: string } | { genre: "faith"; nom: string };
export interface Usure {
  statut: StatutDeLUsure;
  groupe: GroupeQuiPrete | null;
}

type VilleDuCredit = Pick<SettlementBlockData, "seed" | "biome" | "climate" | "peoples" | "history_present">;

/** Sous ce niveau, `commerce` est basse : personne n'a besoin qu'un autre prête. */
const COMMERCE_BASSE = -0.25;

/** Ce que la ville fait du prêt à intérêt, lu sur le jugement de la pratique `usury`. */
export function statutDeLUsure(ville: VilleDuCredit): Usure {
  const rang = rangDeCran(jugementPropre("usury", ville));
  if (rang < rangDeCran("frowned")) return { statut: "open", groupe: null };
  if (rang === rangDeCran("frowned")) return { statut: "tolerated", groupe: null };
  if ((valeurDe(ville.history_present, "commerce") ?? 0) > COMMERCE_BASSE) {
    const minorite = [...ville.peoples].filter((p) => p.share > 0).sort((a, b) => b.share - a.share || a.key.localeCompare(b.key))[1];
    if (minorite) return { statut: "reserved", groupe: { genre: "people", cle: minorite.key } };
    const foi = ville.history_present?.faiths?.find((f) => f.status === "tolerated");
    if (foi) return { statut: "reserved", groupe: { genre: "faith", nom: foi.name } };
  }
  return { statut: "forbidden", groupe: null };
}

/** L'intérêt par an, en centièmes. Là où l'usure est défendue, personne ne le demande au grand jour. */
const TAUX: Readonly<Record<Creancier, Readonly<Record<StatutDeLUsure, number>>>> = {
  person: { open: 20, tolerated: 30, reserved: 30, forbidden: 0 },
  guild: { open: 10, tolerated: 10, reserved: 0, forbidden: 0 },
  temple: { open: 10, tolerated: 0, reserved: 0, forbidden: 0 },
  state: { open: 10, tolerated: 10, reserved: 0, forbidden: 0 },
};
/** L'usurier que l'on va trouver en cachette. */
export const TAUX_CACHE = 50;
/** `proche` : un des siens, qui ne prend jamais rien ; `cache` : un prêt que la loi ne connaît pas. */
export const tauxDuPret = (creancier: Creancier, statut: StatutDeLUsure, p: { proche?: boolean; cache?: boolean } = {}): number => (p.proche ? 0 : p.cache ? TAUX_CACHE : TAUX[creancier][statut]);

/** Les deux termes : une saison, un an. */
export const TERMES = { season: 90, year: 360 } as const;
export type Terme = keyof typeof TERMES;
export const duAuTerme = (principalCp: number, tauxAn: number, terme: Terme): number => principalCp + Math.ceil((principalCp * tauxAn * TERMES[terme]) / (100 * TERMES.year));

// ——— Qui ne rend pas —————————————————————————————————————————————————————————

/** La loi d'ici laisse-t-elle un créancier prendre la personne ? */
export function dettesDeCorpsAdmises(ville: Pick<SettlementBlockData, "history_present">): boolean {
  const loi = ville.history_present?.bondage?.law;
  return loi !== undefined && statutDeForme(loi, "debt_bondage") === ADMISE;
}

export type EtapeDuDefaut = { quoi: "pledge_lost" } | { quoi: "surety_pays"; cp: number } | { quoi: "seized"; cp: number } | { quoi: "bonded"; cp: number } | { quoi: "flight"; cp: number };

/**
 * L'ordre fixe : le gage est perdu ; la caution paie ; la saisie par qui juge ;
 * la servitude, là où la loi l'admet ; sinon la fuite et la marque. Un prêt
 * caché ne va devant personne. `saisissableCp` : ce qu'on trouve chez elle.
 */
export function quiNeRendPas(p: { surete: Surete; duCp: number; cache: boolean; saisissableCp: number; servitude: boolean }): EtapeDuDefaut[] {
  if (p.surete === "pledge") return [{ quoi: "pledge_lost" }];
  if (p.surete === "surety") return [{ quoi: "surety_pays", cp: p.duCp }];
  if (p.cache) return [{ quoi: "flight", cp: p.duCp }];
  const pris = Math.min(p.duCp, Math.max(0, p.saisissableCp));
  const reste = p.duCp - pris;
  return [...(pris > 0 ? [{ quoi: "seized" as const, cp: pris }] : []), ...(reste > 0 ? [{ quoi: p.servitude ? ("bonded" as const) : ("flight" as const), cp: reste }] : [])];
}
