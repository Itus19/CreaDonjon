import { etatDuResume, villeDuResume, type HistorySummary, type ResumeVille } from "../../schemas/blocks/historySummary";

/**
 * V3.2-198 (spec §7.4, lignes directrices) — le monde à une année passée, lu
 * dans le résumé compact de l'histoire (`generated_world.history`, MJ
 * seulement). Aucune simulation n'est relancée : les maîtres successifs, les
 * fondations, abandons et refondations, les naissances et chutes d'États et
 * leurs capitales suffisent. Pur.
 */

/** La ville à cette année : absente (pas encore fondée), vivante, ou en ruine. */
export type EtatDeVille = "absente" | "vivante" | "ruine";

export function etatDeVilleEn(ville: ResumeVille, annee: number): EtatDeVille {
  const v = villeDuResume(ville);
  if (v.foundedYear !== null && annee < v.foundedYear) return "absente";
  if (v.ruinedYear !== null && annee >= v.ruinedYear && (v.refoundedYear === null || annee < v.refoundedYear)) return "ruine";
  return "vivante";
}

/**
 * Le maître d'une ville à cette année : le dernier des maîtres successifs
 * dont l'année est passée ; `null` avant la fondation, avant le premier
 * maître, ou quand la ville est libre.
 */
export function maitreEn(ville: ResumeVille, annee: number): string | null {
  const v = villeDuResume(ville);
  if (v.foundedYear !== null && annee < v.foundedYear) return null;
  let maitre: string | null = null;
  for (const [depuis, etat] of v.masters) {
    if (depuis > annee) break;
    maitre = etat;
  }
  return maitre;
}

export interface MondeADate {
  annee: number;
  /** Les villes fondées à cette année (les absentes n'y sont pas), avec leur maître d'alors. */
  villes: Array<{ siteId: string; etat: Exclude<EtatDeVille, "absente">; maitre: string | null }>;
  /** Les États vivants à cette année, avec leur capitale d'alors. */
  etats: Array<{ stateId: string; name: string; capitale: string | null }>;
  /** Les États déjà tombés à cette année (pour les barrer dans la légende). */
  tombes: Array<{ stateId: string; name: string; endYear: number }>;
}

export function etatDuMondeEn(resume: HistorySummary, annee: number): MondeADate {
  const villes: MondeADate["villes"] = [];
  for (const ville of resume.towns) {
    const etat = etatDeVilleEn(ville, annee);
    if (etat === "absente") continue;
    villes.push({ siteId: ville[0], etat, maitre: etat === "ruine" ? null : maitreEn(ville, annee) });
  }
  const etats: MondeADate["etats"] = [];
  const tombes: MondeADate["tombes"] = [];
  for (const e of resume.states.map(etatDuResume)) {
    if (e.endYear !== null && e.endYear <= annee) {
      tombes.push({ stateId: e.stateId, name: e.name, endYear: e.endYear });
      continue;
    }
    if (e.bornYear !== null && e.bornYear > annee) continue;
    let capitale: string | null = null;
    for (const [depuis, ville] of e.capitals) {
      if (depuis > annee) break;
      capitale = ville;
    }
    etats.push({ stateId: e.stateId, name: e.name, capitale });
  }
  return { annee, villes, etats, tombes };
}
