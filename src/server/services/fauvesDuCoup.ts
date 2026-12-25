import "server-only";
import { CIBLE_DISTRACTION, CIBLE_DISTRACTION_PARTAGEE, CIBLE_LION, CIBLE_LOUP, fauvesDuCoup, metresDeLEffet, type PorteurDeFauve } from "@/src/core/rules/fauvesDuCoup";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { cleDEtat } from "@/src/core/rules/etats";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";

const NEUTRALISANTS = ["unconscious", "incapacitated", "paralyzed", "petrified", "stunned"];
const posDeLaLigne = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * V4-197 (Loup, Lion) — ce que les effets du combat (déjà lus) font à cette attaque, d'après le plan. Aucune lecture :
 * sans effet de fauve dans le combat, rien.
 */
export function fauvesDeLAttaque(p: {
  effets: readonly Pick<ActiveDurableEffect, "bearer" | "modifiers" | "ruleKey">[];
  lignes: readonly CombatParticipantRow[];
  pcEntityIds: ReadonlySet<string>;
  attaquant: CombatParticipantRow | undefined;
  cible: CombatParticipantRow;
  /** Le solo : les places du plan de la pièce ; absent, la position de la ligne. */
  posDe?: (l: CombatParticipantRow) => { x: number; y: number } | null;
}): ReturnType<typeof fauvesDuCoup> | null {
  if (!p.attaquant) return null;
  const pos = p.posDe ?? posDeLaLigne;
  const porteurs: PorteurDeFauve[] = [];
  for (const l of p.lignes) {
    const cle = porteurDeLaLigne(l, p.pcEntityIds);
    const siens = p.effets.filter((e) => e.bearer === cle);
    const mods = siens.flatMap((e) => e.modifiers);
    const loupM = metresDeLEffet(mods, CIBLE_LOUP);
    const lionM = metresDeLEffet(mods, CIBLE_LION);
    // V4-197 (Invocation de réplique) : l'objet de sort que sa ligne a posé par la règle de l'effet qui porte la distraction.
    const distractionM = metresDeLEffet(mods, CIBLE_DISTRACTION);
    const partageeM = metresDeLEffet(mods, CIBLE_DISTRACTION_PARTAGEE);
    const regles = new Set(siens.filter((e) => metresDeLEffet(e.modifiers, CIBLE_DISTRACTION) !== undefined || metresDeLEffet(e.modifiers, CIBLE_DISTRACTION_PARTAGEE) !== undefined).flatMap((e) => (e.ruleKey ? [e.ruleKey] : [])));
    const objet = regles.size > 0 ? p.lignes.find((o) => estObjetDeSort(o) && o.summoned_by === l.id && o.rule_key !== null && regles.has(o.rule_key)) : undefined;
    if (loupM === undefined && lionM === undefined && distractionM === undefined && partageeM === undefined) continue;
    const etats = Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [];
    porteurs.push({ cle, camp: l.is_ally, pos: pos(l), neutralise: (l.hp_current ?? 1) <= 0 || etats.some((c) => NEUTRALISANTS.includes(cleDEtat(c))), ...(loupM !== undefined ? { loupM } : {}), ...(lionM !== undefined ? { lionM } : {}), ...(distractionM !== undefined || partageeM !== undefined ? { objet: objet ? pos(objet) : null } : {}), ...(distractionM !== undefined ? { distractionM } : {}), ...(partageeM !== undefined ? { partageeM } : {}) });
  }
  if (porteurs.length === 0) return null;
  const r = fauvesDuCoup({
    attaquant: { cle: porteurDeLaLigne(p.attaquant, p.pcEntityIds), camp: p.attaquant.is_ally, pos: pos(p.attaquant) },
    cible: { cle: porteurDeLaLigne(p.cible, p.pcEntityIds), pos: pos(p.cible), aveugle: (Array.isArray(p.cible.conditions) ? p.cible.conditions : []).some((c) => typeof c === "string" && cleDEtat(c) === "blinded") },
    porteurs,
  });
  return r.avantage === "normal" ? null : r;
}
