import type { CheckTier } from "./checkDifficulty";
import { lectureSure, type IntentCatalog } from "./intent";
import { questionAuMonde, type LexiqueDesTests } from "./testsProbables";
import { sommeilDemande } from "./sleepRest";
import { lireCommandeDAtelier } from "../butin/commande";
import { parleDEnchanter } from "../butin/enchanter";
import { parleDeGemme } from "../butin/gemmes";
import { lireFabrication } from "./fabrication";
import type { OracleLikelihood } from "./oracle";

/**
 * V3.2-272 (ADR 0145) — faut-il demander au modèle de classer ce tour ?
 *
 * L'ADR 0113 le demandait à chaque tour libre ; avec un modèle local, cet
 * appel coûtait jusqu'à 45 s avant même la narration. Désormais le lexique
 * tranche ce dont il est sûr, et le modèle ne voit que les phrases ambiguës.
 * Module pur : aucune lecture, aucun appel.
 */

/** Le palier d'un test que le lexique a lu seul : le DD courant de D&D 2024 (15). */
export const PALIER_SANS_MODELE: CheckTier = "moyen";

export type ChoixAClasser =
  | { kind: "free" }
  | { kind: "skill_check" | "ability_check" | "saving_throw"; actionId: string };

export type DecisionClassement =
  /** La phrase est ambiguë : le modèle classe, comme l'ADR 0113. */
  | { kind: "modele" }
  /** Un sommeil : le moteur applique déjà le repos long, aucun jet. */
  | { kind: "sommeil" }
  /** V4-89 : une fabrication — le moteur vérifie outil, maîtrises et matières, sans aucun jet. */
  | { kind: "fabrication" }
  /** Le test que la barre envoie est celui que la phrase désigne sans doute : le moteur pose le palier. */
  | { kind: "test"; tier: CheckTier }
  /** V4-25 : la phrase demande au monde ce que rien ne fixe ; le moteur lance l'oracle. */
  | { kind: "oracle"; likelihood: OracleLikelihood }
  /** V4-25 : rien à classer, le tour se joue sans jet. */
  | { kind: "sans_jet" };

export function decideClassement(p: { text: string; choice: ChoixAClasser; catalog: IntentCatalog }): DecisionClassement {
  if (p.choice.kind === "free") return sommeilDemande(p.text) ? { kind: "sommeil" } : lireFabrication(p.text) || lireCommandeDAtelier(p.text) || parleDeGemme(p.text) || parleDEnchanter(p.text) ? { kind: "fabrication" } : { kind: "modele" };
  const lue = lectureSure(p.text, p.catalog);
  // Le test envoyé doit être celui de la phrase : un choix venu d'ailleurs (barre changée sans être marquée corrigée) repasse par le modèle.
  if (lue && lue.kind === p.choice.kind && lue.id === p.choice.actionId) return { kind: "test", tier: PALIER_SANS_MODELE };
  return { kind: "modele" };
}

/**
 * V4-25 (ADR 0148) — La même décision quand l'IA ne fait que conter : aucun
 * modèle. La barre a déjà posé la question quand la phrase le demandait
 * (`testsProbables`) : un test qui arrive ici a été lu, ou choisi. Tout le
 * reste se joue sans jet, sauf la question posée au monde.
 */
export function decideSansModele(p: { text: string; choice: ChoixAClasser; lexique: LexiqueDesTests }): Exclude<DecisionClassement, { kind: "modele" }> {
  if (p.choice.kind !== "free") return { kind: "test", tier: PALIER_SANS_MODELE };
  if (sommeilDemande(p.text)) return { kind: "sommeil" };
  if (lireFabrication(p.text) || lireCommandeDAtelier(p.text) || parleDeGemme(p.text) || parleDEnchanter(p.text)) return { kind: "fabrication" };
  return questionAuMonde(p.text, p.lexique) ? { kind: "oracle", likelihood: "incertain" } : { kind: "sans_jet" };
}
