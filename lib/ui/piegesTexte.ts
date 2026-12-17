import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import type { NeutralisationDePiege, PalierDePiege, DetectionDePiege, PiegeSrd } from "@/src/core/rules/piegesSrd";
import { CONDITION_LABELS_FR, DAMAGE_TYPE_LABELS_FR, SKILL_LABELS_FR } from "@/src/i18n/fr";

/**
 * V4-96 (esquisse C) — les mots du tableau d'un piège sur sa ligne du bloc
 * « Pièges » (Remarquer, Neutraliser, Effet), lus dans sa fiche du SRD. Écran
 * du MJ seul : les DD et les dés s'y montrent.
 */

const etat = (cle: string) => CONDITION_LABELS_FR[cle] ?? CONDITION_LABELS_FR[cle.charAt(0).toUpperCase() + cle.slice(1)] ?? cle;

export function texteDeDetection(d: DetectionDePiege): string {
  return `${SKILL_LABELS_FR[d.competence]} DD ${d.dd} (${d.action === "etudier" ? "Étudier" : "Chercher"}) : ${d.quoi}`;
}

export function texteDeNeutralisation(n: NeutralisationDePiege): string {
  if (n.facon === "test") return `${n.texte} (${SKILL_LABELS_FR[n.competence]} DD ${n.dd}${n.echecDeclenche ? ", un échec le déclenche" : ""})`;
  return n.texte;
}

export function texteDEffet(p: PalierDePiege): string {
  const coups = p.degats.map((d) => `${d.fois ? `${d.fois} × ` : ""}${d.formule} ${(DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type).toLowerCase()}`).join(" + ");
  const etats = (p.etats ?? []).map((e) => etat(e.cle)).join(", ");
  const touche = [coups, etats].filter((x) => x.length > 0).join(", ");
  if (!p.sauvegarde) return touche || "aucun effet chiffré";
  return `Sauvegarde de ${ABILITY_LABELS[p.sauvegarde.carac]} DD ${p.sauvegarde.dd} ; échec : ${touche}${p.moitieSurReussite ? " ; réussite : moitié des dégâts" : ""}`;
}

const metres = (m: number) => String(m).replace(".", ",");

/** La pierre qui roule : jusqu'où elle va à chaque round, et le test qui la freine. */
export function texteDeCourse(course: NonNullable<PiegeSrd["course"]>): string {
  const frein = course.ralentir ? ` ; réussir ${SKILL_LABELS_FR[course.ralentir.competence]} DD ${course.ralentir.dd} la ralentit de ${metres(course.ralentir.metres)} m` : "";
  return `Elle roule ${metres(course.metresParTour)} m par round jusqu'à un mur${frein}.`;
}
