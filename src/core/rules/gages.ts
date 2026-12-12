import { z } from "zod";
import { formatCpFr } from "../../i18n/fr";
import { SERVICES_SRD, type TablesDeServices } from "./servicesSrd";
import { SEUIL_D_AMITIE } from "./releve";

/**
 * V4-97 — Les personnes à gages (SRD 5.2.1, « Employés ») : engager un PNJ
 * présent dont le métier convient, au tarif de la table (2 po par jour pour
 * une personne qualifiée, 2 pa sinon). Elle fait une tâche de son métier.
 *
 * Le SRD dit « qualifié » quand le service demande une maîtrise (arme, outil,
 * compétence). Choix de l'auteur ci-dessous : garder (armes), guider
 * (Survie), aider à fabriquer (outils) sont qualifiés ; porter ne l'est pas.
 * Le métier vient de l'archétype de vie du PNJ (`archetypes.ts`), que le
 * moteur connaît déjà : rien n'est demandé au modèle.
 *
 * Le refus et le départ suivent ce que le moteur sait : une hostilité
 * marquée (l'axe `friendship_hostility` au plus bas, le miroir du seuil
 * d'amitié des compagnons) refuse ou fait partir ; des gages impayés à la
 * fin d'une journée font partir. Pas de dette : un jour non payé, on s'en va.
 *
 * Module PUR.
 */

export const TACHES_A_GAGES = ["porter", "garder", "guider", "fabriquer"] as const;
export type TacheAGages = (typeof TACHES_A_GAGES)[number];

export const TACHE_LIBELLE_FR: Record<TacheAGages, string> = {
  porter: "porter les bagages",
  garder: "monter la garde",
  guider: "guider",
  fabriquer: "aider à fabriquer",
};

const QUALIFIEE: Record<TacheAGages, boolean> = { porter: false, garder: true, guider: true, fabriquer: true };

/** Archétype de vie → la tâche qu'on peut lui confier. Les autres métiers (noble, enfant, marchand…) ne se louent pas. */
const TACHE_PAR_ARCHETYPE: Readonly<Record<string, TacheAGages>> = {
  journalier: "porter",
  personnel_de_lieu: "porter",
  garde: "garder",
  voyageur: "guider",
  messager: "guider",
  figure_guide: "guider",
  artisan: "fabriquer",
};

/** En dessous, on refuse de servir, ou on s'en va. */
export const SEUIL_D_HOSTILITE = -SEUIL_D_AMITIE;

export function tacheDuMetier(archetype: string | null): { tache: TacheAGages; qualifiee: boolean } | null {
  const tache = archetype ? TACHE_PAR_ARCHETYPE[archetype] : undefined;
  return tache ? { tache, qualifiee: QUALIFIEE[tache] } : null;
}

export interface Engagement {
  entityId: string;
  nom: string;
  tache: TacheAGages;
  parJourCp: number;
  /** Le jour du monde de l'engagement. */
  depuis: number;
  /** Payée pour chaque journée finie avant ce jour. */
  payeJusqua: number;
}

export const zEngagement = z.object({
  entityId: z.string().min(1),
  nom: z.string().min(1).max(120),
  tache: z.enum(TACHES_A_GAGES),
  parJourCp: z.number().int().min(0),
  depuis: z.number().int().min(0),
  payeJusqua: z.number().int().min(0),
});

/** Une personne à gages à la fois par PNJ ; assez pour une petite troupe, pas une armée. */
export const ENGAGES_MAX = 12;

export type RefusDeGages = "metier" | "hostile" | "deja" | "trop";

export function engager(p: {
  entityId: string;
  nom: string;
  archetype: string | null;
  /** L'axe `friendship_hostility` du PNJ envers le personnage ; `null` s'il n'en a pas. */
  amitie: number | null;
  jour: number;
  engages: readonly Engagement[];
  tables?: TablesDeServices;
}): { ok: true; engagement: Engagement } | { ok: false; raison: RefusDeGages } {
  const tables = p.tables ?? SERVICES_SRD;
  if (p.engages.some((e) => e.entityId === p.entityId)) return { ok: false, raison: "deja" };
  if (p.engages.length >= ENGAGES_MAX) return { ok: false, raison: "trop" };
  const metier = tacheDuMetier(p.archetype);
  if (!metier) return { ok: false, raison: "metier" };
  if (p.amitie !== null && p.amitie <= SEUIL_D_HOSTILITE) return { ok: false, raison: "hostile" };
  const parJourCp = metier.qualifiee ? tables.gagesCp.qualifie : tables.gagesCp.sansFormation;
  return { ok: true, engagement: { entityId: p.entityId, nom: p.nom, tache: metier.tache, parJourCp, depuis: p.jour, payeJusqua: p.jour } };
}

/**
 * Les journées finies depuis le dernier paiement, payées sur la bourse dans
 * l'ordre d'engagement. Ce qui ne peut être payé fait partir ; une hostilité
 * apparue depuis aussi (sans être payée : on ne sert plus qui on déteste).
 */
export function payerLesGages(p: { engages: readonly Engagement[]; jour: number; bourseCp: number; amities: ReadonlyMap<string, number> }): {
  engages: Engagement[];
  payeCp: number;
  partis: string[];
  faits: string[];
} {
  let bourse = p.bourseCp;
  let payeCp = 0;
  const restent: Engagement[] = [];
  const partis: string[] = [];
  const faits: string[] = [];
  for (const e of p.engages) {
    const amitie = p.amities.get(e.entityId);
    if (amitie !== undefined && amitie <= SEUIL_D_HOSTILITE) {
      partis.push(e.entityId);
      faits.push(`${e.nom} s'en va : plus question de servir.`);
      continue;
    }
    const jours = Math.max(0, p.jour - e.payeJusqua);
    if (jours === 0) {
      restent.push(e);
      continue;
    }
    const payables = e.parJourCp === 0 ? jours : Math.min(jours, Math.floor(bourse / e.parJourCp));
    const montant = payables * e.parJourCp;
    bourse -= montant;
    payeCp += montant;
    if (montant > 0) faits.push(`${e.nom} reçoit ses gages : ${formatCpFr(montant)}.`);
    if (payables < jours) {
      partis.push(e.entityId);
      faits.push(`${e.nom} s'en va : ses gages ne sont plus payés.`);
      continue;
    }
    restent.push({ ...e, payeJusqua: p.jour });
  }
  return { engages: restent, payeCp, partis, faits };
}

/** Ce que la narration reçoit dans l'état du personnage : chaque personne à gages présente, et sa tâche. */
export function phrasesDesGages(engages: readonly Engagement[], presents: ReadonlySet<string>): string[] {
  return engages.filter((e) => presents.has(e.entityId)).map((e) => `${e.nom} à ses gages, pour ${TACHE_LIBELLE_FR[e.tache]}`);
}
