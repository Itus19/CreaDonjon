import "server-only";
import { CIBLE_LION, CIBLE_LOUP, fauvesDuCoup, metresDeLEffet, type PorteurDeFauve } from "@/src/core/rules/fauvesDuCoup";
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
  effets: readonly ActiveDurableEffect[];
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
    const mods = p.effets.filter((e) => e.bearer === cle).flatMap((e) => e.modifiers);
    const loupM = metresDeLEffet(mods, CIBLE_LOUP);
    const lionM = metresDeLEffet(mods, CIBLE_LION);
    if (loupM === undefined && lionM === undefined) continue;
    const etats = Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [];
    porteurs.push({ cle, camp: l.is_ally, pos: pos(l), neutralise: (l.hp_current ?? 1) <= 0 || etats.some((c) => NEUTRALISANTS.includes(cleDEtat(c))), ...(loupM !== undefined ? { loupM } : {}), ...(lionM !== undefined ? { lionM } : {}) });
  }
  if (porteurs.length === 0) return null;
  const r = fauvesDuCoup({
    attaquant: { cle: porteurDeLaLigne(p.attaquant, p.pcEntityIds), camp: p.attaquant.is_ally, pos: pos(p.attaquant) },
    cible: { cle: porteurDeLaLigne(p.cible, p.pcEntityIds), pos: pos(p.cible) },
    porteurs,
  });
  return r.avantage === "normal" ? null : r;
}
