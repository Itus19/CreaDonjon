import { cleDEtat } from "./etats";

/**
 * V4-191 — l'échange d'Initiative du don Vigilant, en fonctions PURES :
 * « Aussitôt après avoir joué l'Initiative, vous pouvez échanger votre
 * Initiative avec celle d'un allié volontaire pour le combat à venir. Un tel
 * échange est impossible si vous-même ou l'allié désigné subissez l'état
 * Neutralisé. » La maîtrise à l'Initiative est un modificateur de la fiche.
 *
 * Choix de l'auteur (17 décembre 2026) : en solo, une question après
 * l'Initiative, qui propose tous les alliés (un PNJ allié accepte toujours) ;
 * à la table, une fenêtre chez la joueuse puis l'accord de l'allié (ou du MJ
 * pour un PNJ ou une personne sans l'app), ou le MJ qui échange lui-même.
 */
export const VIGILANT = "alert";

/** Sur la ligne de qui a Vigilant : l'échange peut encore se proposer. */
export const CLE_OFFRE_VIGILANT = "vigilant:offre";
/** Sur la ligne de l'allié : la demande, avec l'id de la ligne de qui la fait. */
export const CLE_DEMANDE_VIGILANT = "vigilant:demande";

/** Les états qui empêchent l'échange : Neutralisé, et ce qui l'inclut. */
const NEUTRALISANTS = ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"];

export interface LigneVigilant {
  id: string;
  label: string;
  initiative: number | null;
  isAlly: boolean;
  conditions: readonly string[];
  hidden: boolean;
}

export interface PartenaireVigilant {
  id: string;
  label: string;
  initiative: number;
  neutralise: boolean;
}

const neutralise = (l: Pick<LigneVigilant, "conditions">) => l.conditions.some((c) => NEUTRALISANTS.includes(cleDEtat(c)));

/** « Aussitôt après avoir joué l'Initiative » : avant le combat, ou au round 1 tant que le premier tour n'est pas passé. */
export function fenetreVigilantOuverte(c: { status: string; round: number; turn_index: number }): boolean {
  if (c.status === "draft" || c.status === "rolling") return true;
  return c.status === "running" && c.round <= 1 && c.turn_index === 0;
}

/** Tous les alliés qui ont une Initiative, quel que soit leur rang ; un Neutralisé est marqué (grisé à l'écran). */
export function partenairesVigilant(lignes: readonly LigneVigilant[], vigilantId: string): PartenaireVigilant[] {
  const moi = lignes.find((l) => l.id === vigilantId);
  if (!moi) return [];
  return lignes
    .filter((l) => l.id !== moi.id && l.isAlly === moi.isAlly && !l.hidden && l.initiative !== null)
    .map((l) => ({ id: l.id, label: l.label, initiative: l.initiative!, neutralise: neutralise(l) }));
}

/** « Aussitôt après avoir joué l'Initiative » : l'offre ne se montre qu'une fois son jet fait, et s'il y a avec qui échanger. */
export function offreAMontrer(lignes: readonly LigneVigilant[], vigilantId: string): boolean {
  return lignes.some((l) => l.id === vigilantId && l.initiative !== null) && partenairesVigilant(lignes, vigilantId).length > 0;
}

export type RefusVigilant = "introuvable" | "pas_un_allie" | "neutralise" | "sans_initiative";

/** Les deux rangs échangés, ou la raison du refus. */
export function echangeVigilant(lignes: readonly LigneVigilant[], vigilantId: string, allieId: string): { ok: true; rangs: Record<string, number> } | { ok: false; reason: RefusVigilant } {
  const moi = lignes.find((l) => l.id === vigilantId);
  const allie = lignes.find((l) => l.id === allieId);
  if (!moi || !allie || moi.id === allie.id) return { ok: false, reason: "introuvable" };
  if (allie.isAlly !== moi.isAlly) return { ok: false, reason: "pas_un_allie" };
  if (moi.initiative === null || allie.initiative === null) return { ok: false, reason: "sans_initiative" };
  if (neutralise(moi) || neutralise(allie)) return { ok: false, reason: "neutralise" };
  return { ok: true, rangs: { [moi.id]: allie.initiative, [allie.id]: moi.initiative } };
}

export function offreVigilant(once: Readonly<Record<string, string>>): Record<string, string> {
  return { ...once, [CLE_OFFRE_VIGILANT]: "1" };
}

export function demandeVigilant(once: Readonly<Record<string, string>>, vigilantId: string): Record<string, string> {
  return { ...once, [CLE_DEMANDE_VIGILANT]: vigilantId };
}

/** L'offre et la demande retirées (échange fait, gardé, refusé, ou fenêtre passée). */
export function sansVigilant(once: Readonly<Record<string, string>>, cles: readonly string[] = [CLE_OFFRE_VIGILANT, CLE_DEMANDE_VIGILANT]): Record<string, string> {
  const out = { ...once };
  for (const k of cles) delete out[k];
  return out;
}

/** La phrase du journal. */
export function phraseVigilant(qui: string, allie: string, rangs: { qui: number; allie: number }): string {
  return `Vigilant : ${qui} échange son Initiative avec ${allie}. ${qui} agit à ${rangs.qui}, ${allie} à ${rangs.allie}.`;
}
