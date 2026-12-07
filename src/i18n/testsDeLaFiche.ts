import { ABILITIES, ABILITY_LABELS, SKILLS } from "@/src/core/rules/sheet";
import type { IntentAction, IntentCatalog } from "@/src/core/rules/intent";
import { INTENT_HYPOTHETICAL_MARKERS_FR, INTENT_VERBS_FR, SKILL_LABELS_FR, SPELL_CAST_VERBS_FR } from "./fr";

/**
 * Les tests de la fiche, dans l'ordre de la barre : compétences, puis tests et
 * sauvegardes de caractéristique. Aucune lecture : V3.2-272 (ADR 0145) relit
 * la phrase avec eux côté serveur, sans reconstruire toute la barre.
 */
export function testActionsFr(): IntentAction[] {
  const tests: IntentAction[] = [];
  for (const skill of SKILLS) {
    // V3.2-21 : le nom seul ne lance un jet que s'il est toute la phrase ;
    // « jet d'Histoire » le lance où qu'il soit (`explicitTerms`).
    tests.push({ id: skill, kind: "skill_check", label: SKILL_LABELS_FR[skill], terms: [SKILL_LABELS_FR[skill]], explicitTerms: explicitCheckTerms(SKILL_LABELS_FR[skill]) });
  }
  for (const ability of ABILITIES) {
    // « test de Force », jamais « force » tout court : le mot est trop
    // courant en francais pour servir de declencheur de jet.
    tests.push({
      id: ability,
      kind: "ability_check",
      label: `Test de ${ABILITY_LABELS[ability]}`,
      terms: [`test de ${ABILITY_LABELS[ability]}`, `jet de ${ABILITY_LABELS[ability]}`],
      // Ces termes sont déjà des demandes en toutes lettres.
      explicitTerms: [`test de ${ABILITY_LABELS[ability]}`, `jet de ${ABILITY_LABELS[ability]}`],
    });
    tests.push({
      id: ability,
      kind: "saving_throw",
      label: `Sauvegarde de ${ABILITY_LABELS[ability]}`,
      terms: [`sauvegarde de ${ABILITY_LABELS[ability]}`, `jet de sauvegarde de ${ABILITY_LABELS[ability]}`],
      explicitTerms: [`sauvegarde de ${ABILITY_LABELS[ability]}`, `jet de sauvegarde de ${ABILITY_LABELS[ability]}`],
    });
  }
  return tests;
}

/**
 * V3.2-21 — « jet de Persuasion », « test d'Histoire » : les formes qui
 * demandent un test de compétence en toutes lettres. L'élision suit la
 * première lettre (voyelle ou h) ; l'apostrophe courbe d'un téléphone vaut
 * l'apostrophe droite.
 */
function explicitCheckTerms(label: string): string[] {
  const elision = /^[aeiouyhâàéèêëîïôöûüœ]/i.test(label);
  const liaisons = elision ? ["d'", "d’"] : ["de "];
  return ["jet", "test"].flatMap((mot) => liaisons.map((de) => `${mot} ${de}${label}`));
}

/**
 * V3.2-272 (ADR 0145) — le catalogue sans armes, sans sorts ni présents : de
 * quoi relire une phrase côté serveur pour savoir si le lexique est sûr du
 * test (`lectureSure`), sans relire la fiche.
 */
export const CATALOGUE_DES_TESTS_FR: IntentCatalog = {
  actions: testActionsFr(),
  targets: [],
  verbs: INTENT_VERBS_FR,
  hypotheticalMarkers: INTENT_HYPOTHETICAL_MARKERS_FR,
  spellVerbs: SPELL_CAST_VERBS_FR,
};
