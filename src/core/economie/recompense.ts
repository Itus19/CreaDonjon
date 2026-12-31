import { palierDeLaMaison } from "../family/unionEnJeu";
import { avecLaDette, JOURS_PAR_MOIS, type MaisonDuPersonnage } from "../rules/maisonDuPersonnage";
import { SERVICES_SRD, type TablesDeServices } from "../rules/servicesSrd";
import type { Aisance } from "../worldgen/condition";

/**
 * V4-351 (`specs/societes.md` §10.5) — ce que peut vraiment payer qui promet
 * une récompense. La négociation (V3.2-116) garde la main sur la somme ; au
 * delà de cette bourse, le reste est promis et non payé : une dette envers le
 * personnage, rendue mois par mois quand il est en ville. L'expérience gagnée
 * ne change pas. Module PUR.
 */
const JOURS_D_UNE_SAISON = 90;
/** Ce qu'une personne endettée rend chaque mois : le tiers de son train de vie (choix maison). */
const PART_RENDUE = 1 / 3;

export interface Commanditaire {
  aisance: Aisance;
  archetype: string | null;
  /** La force, de 0 à 1, de l'institution au nom de laquelle elle parle (guilde, temple, ordre). */
  institution: number | null;
}

const viePar = (c: Commanditaire, tables: TablesDeServices): number => tables.trainDeVieCp[palierDeLaMaison(c.aisance, c.archetype)];

/** Au plus, en cuivre. Qui est dans la gêne offre un service, un objet ou un toit : pas des pièces. */
export function bourseDuCommanditaire(c: Commanditaire, tables: TablesDeServices = SERVICES_SRD): number {
  const saison = viePar(c, tables) * JOURS_D_UNE_SAISON;
  const sienne = c.aisance === "destitute" || c.aisance === "poor" ? 0 : c.archetype === "noble" ? saison : viePar(c, tables) * JOURS_PAR_MOIS;
  // Une guilde, un temple ou un ordre met sa caisse, à la mesure de sa force.
  return Math.max(sienne, c.institution === null ? 0 : Math.round(tables.trainDeVieCp.confortable * JOURS_D_UNE_SAISON * c.institution));
}

export const partager = (promisCp: number, bourseCp: number): { payeCp: number; duCp: number } => {
  const payeCp = Math.min(promisCp, Math.max(0, bourseCp));
  return { payeCp, duCp: promisCp - payeCp };
};

/** Ce qui reste dû, dans la maison du personnage : la même dette que celles de la parenté, qui se rend par le même chemin. */
export function devoirAuPersonnage(m: MaisonDuPersonnage, p: { avec: string; nom: string; cityId: string; jour: number; duCp: number; commanditaire: Commanditaire; tables?: TablesDeServices }): MaisonDuPersonnage {
  if (p.duCp <= 0) return m;
  const parMoisCp = Math.max(1, Math.round(viePar(p.commanditaire, p.tables ?? SERVICES_SRD) * JOURS_PAR_MOIS * PART_RENDUE));
  return avecLaDette(m, { avec: p.avec, nom: p.nom, cityId: p.cityId, cause: "reward", due: false, resteCp: p.duCp, depuis: p.jour, parMoisCp });
}
