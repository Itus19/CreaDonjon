import { z } from "zod";
import { COIN_VALUE_CP } from "./currency";
import { SERVICES_SRD, TAILLES_DE_LIEU, type TablesDeServices, type TailleDeLieu } from "./servicesSrd";
import type { SettlementZone } from "../schemas/blocks/settlement";

/**
 * V4-97 — Les sorts payants (SRD 5.2.1, « Services d'incantation ») : un PNJ
 * lanceur présent lance un sort de sa fiche contre le prix de la table, plus
 * le coût de ses composantes. Plus le sort est haut, plus il faut un grand
 * lieu pour trouver qui le lance : village, bourgade ou ville.
 *
 * Le SRD ne chiffre pas ces trois tailles. Choix de l'auteur, dans
 * `data/srd/services-2024.json` : un village jusqu'à 999 âmes, une bourgade
 * jusqu'à 5 999, une ville au-delà. Une capitale est une ville quelle que
 * soit sa population (un fait politique, comme dans le bloc `settlement`).
 *
 * Module PUR.
 */

export function tailleDuLieu(p: { population: number; zone: SettlementZone }, tables: TablesDeServices = SERVICES_SRD): TailleDeLieu {
  if (p.zone === "capitale") return "ville";
  if (p.population <= tables.tailleDuLieu.villageJusqua) return "village";
  if (p.population <= tables.tailleDuLieu.bourgadeJusqua) return "bourgade";
  return "ville";
}

export const TAILLE_LIBELLE_FR: Record<TailleDeLieu, string> = { village: "un village", bourgade: "une bourgade", ville: "une ville" };

export type OffreDeSort = { ok: true; prixCp: number; tableCp: number; composantesCp: number } | { ok: false; lieuMin: TailleDeLieu };

/** Le prix d'un sort lancé contre paiement ici, ou la taille de lieu qu'il faudrait. */
export function offreDeSortPaye(p: { niveau: number; taille: TailleDeLieu; composanteCoutPo?: number; /** V4-326 : l'accueil du lieu de culte ; les composantes n'y changent pas. */ facteur?: number }, tables: TablesDeServices = SERVICES_SRD): OffreDeSort {
  const ligne = tables.sortsPayants.find((l) => p.niveau >= l.niveauMin && p.niveau <= l.niveauMax);
  if (!ligne) return { ok: false, lieuMin: "ville" };
  if (TAILLES_DE_LIEU.indexOf(p.taille) < TAILLES_DE_LIEU.indexOf(ligne.lieuMin)) return { ok: false, lieuMin: ligne.lieuMin };
  const composantesCp = Math.round(Math.max(0, p.composanteCoutPo ?? 0) * COIN_VALUE_CP.gp);
  const tableCp = Math.round(ligne.prixCp * (p.facteur ?? 1));
  return { ok: true, prixCp: tableCp + composantesCp, tableCp, composantesCp };
}

/**
 * Un lanceur ne vend ses sorts qu'à qui sait qu'il en lance (règle 5 : la
 * liste de ses sorts ne part pas au client sans cela). Une prêtresse de temple
 * le fait savoir, c'est son office ; un autre lanceur, seulement si le
 * personnage a déjà vu sa magie (la facette `magic`, ou un sort vu).
 */
export function vendSesSorts(p: { archetype: string | null; facettes: ReadonlySet<string> }): boolean {
  if (p.archetype === "pretre") return true;
  return [...p.facettes].some((f) => f === "magic" || f.startsWith("spell_seen:") || f.startsWith("spell:"));
}

/**
 * Les usages par jour d'un lanceur, hors combat (« 2/Day » de sa fiche) :
 * comptés dans la scène par jour du monde, et remis à zéro le jour suivant
 * (lecture retenue : l'aube, sans suivre son repos long). Un sort « à
 * volonté » (`usages` nul) se vend sans compter.
 */
export const zUsagesDuJour = z.object({ jour: z.number().int().min(0), utilises: z.record(z.string(), z.number().int().min(0)) });
export type UsagesDuJour = z.infer<typeof zUsagesDuJour>;

export function usagesRestants(p: { usages: number | null; cle: string; etat: UsagesDuJour | undefined; jour: number }): number | null {
  if (p.usages === null) return null;
  const utilises = p.etat && p.etat.jour === p.jour ? (p.etat.utilises[p.cle] ?? 0) : 0;
  return Math.max(0, p.usages - utilises);
}

export function compterUnLancer(p: { cle: string; etat: UsagesDuJour | undefined; jour: number }): UsagesDuJour {
  const utilises = p.etat && p.etat.jour === p.jour ? p.etat.utilises : {};
  return { jour: p.jour, utilises: { ...utilises, [p.cle]: (utilises[p.cle] ?? 0) + 1 } };
}
