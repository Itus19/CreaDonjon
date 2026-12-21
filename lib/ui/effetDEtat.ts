import type { ActionRestriction, DurableEffect, RollsBrick, SourceLinkBrick } from "@/src/core/schemas/rule-blocks/effectVocabulary";

/**
 * V4-63 (PR 2) — l'effet qui dure d'un état (`condition_effects.effect`,
 * V4-105 : briques D8, D9, D10), tel que l'éditeur de fiche le saisit : les
 * états inclus, les interdits, les jets subis, le lien à la source et les
 * modificateurs. Pur. Les autres champs de l'effet (niveaux de l'Épuisement,
 * zone, conduite…) n'ont pas de champ et se gardent tels quels.
 */

/** Un état neuf que le moteur joue : rien encore, il dure tant qu'on ne le retire pas. */
export function effetDEtatNeuf(nom: string): DurableEffect {
  return { id: "etat", label: { fr: nom }, conditions: [], modifiers: [], duration: { unit: "permanent" }, concentration: false, ends_on: [], token: null };
}

/** Les jets subis, sans liste vide : `undefined` quand il n'en reste aucun (le schéma refuse des jets subis vides). */
export function jetsNettoyes(r: RollsBrick | undefined): RollsBrick | undefined {
  if (!r) return undefined;
  const attacks_against = r.attacks_against && r.attacks_against.length > 0 ? r.attacks_against : undefined;
  const saves = r.saves?.filter((s) => s.abilities.length > 0);
  const propre: RollsBrick = {
    ...(attacks_against ? { attacks_against } : {}),
    ...(r.critical_against ? { critical_against: r.critical_against } : {}),
    ...(saves && saves.length > 0 ? { saves } : {}),
  };
  return Object.keys(propre).length > 0 ? propre : undefined;
}

/** Le lien à la source sans case décochée : `undefined` quand plus rien n'est coché. */
export function lienNettoye(l: SourceLinkBrick | undefined): SourceLinkBrick | undefined {
  if (!l) return undefined;
  const propre: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(l)) {
    if (v === true || (Array.isArray(v) && v.length > 0)) propre[k] = v;
  }
  return Object.keys(propre).length > 0 ? (propre as SourceLinkBrick) : undefined;
}

/** L'effet après un changement : les briques vidées disparaissent, les champs sans éditeur restent. */
export function effetDEtatMaj(effet: DurableEffect, changes: Partial<Pick<DurableEffect, "conditions" | "restrictions" | "rolls" | "source_link" | "modifiers">>): DurableEffect {
  const suivant: DurableEffect = { ...effet, ...changes };
  const restrictions: ActionRestriction[] | undefined = suivant.restrictions && suivant.restrictions.length > 0 ? suivant.restrictions : undefined;
  const rolls = jetsNettoyes(suivant.rolls);
  const source_link = lienNettoye(suivant.source_link);
  const reste: DurableEffect = { ...suivant };
  delete reste.restrictions;
  delete reste.rolls;
  delete reste.source_link;
  return { ...reste, ...(restrictions ? { restrictions } : {}), ...(rolls ? { rolls } : {}), ...(source_link ? { source_link } : {}) };
}

/** Les champs de l'effet que l'éditeur ne saisit pas et garde tels quels (pour le dire à l'écran). */
export const CHAMPS_SAISIS = new Set(["id", "label", "conditions", "modifiers", "duration", "concentration", "ends_on", "token", "restrictions", "rolls", "source_link", "passage"]);

export function champsGardes(effet: DurableEffect): string[] {
  return Object.keys(effet).filter((k) => !CHAMPS_SAISIS.has(k) && (effet as Record<string, unknown>)[k] !== undefined);
}
