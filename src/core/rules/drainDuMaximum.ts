import type { ActiveDurableEffect } from "./durableEffects";

/**
 * V4-184 — la baisse du maximum de points de vie (Drain de vie de l'âme-en-peine,
 * du spectre, Morsure du vampire, Coup du golem d'argile) : « the target's Hit
 * Point maximum decreases by an amount equal to the damage taken ». Au SRD 5.2.1
 * (Glossaire, « Hit Point Maximum »), la baisse dure jusqu'à un repos long ; un
 * maximum ramené à 0 tue.
 *
 * Sur le personnage, c'est un effet qui dure (`effetDeDrain`) : un modificateur
 * `hp.max` que `characterSheet()` lit avec les autres (règle 16), retiré au
 * repos long. Module PUR (règle 19).
 */

export interface ProfilDeDrain {
  /** Le type de dégâts qui fait baisser le maximum ; `null` : tous les dégâts subis. */
  type: string | null;
  /** La source regagne autant de PV (« and the vampire regains Hit Points equal to that amount »). */
  soigneLaSource: boolean;
}

const TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];

/** Le drain d'une action, lu dans son texte ; `null` : elle ne baisse pas le maximum (ou pas « des dégâts subis »). */
export function drainDuMaximum(texte: string): ProfilDeDrain | null {
  const t = texte.replace(/\s+/g, " ").replace(/max- imum/g, "maximum");
  const m = /Hit Point maximum decreases by an amount equal to the (?:(\w+) )?damage taken/i.exec(t);
  if (!m) return null;
  const type = m[1] && TYPES.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
  return { type, soigneLaSource: /regains Hit Points equal to that amount/i.test(t) };
}

/**
 * Le montant du drain : les dégâts subis (après Résistances et réactions), ou, pour un type nommé, sa part des dégâts
 * lancés appliquée à ce qui a été subi (arrondie à l'inférieur).
 */
export function montantDuDrain(p: ProfilDeDrain, x: { subis: number; parts: readonly { type: string; amount: number }[] }): number {
  if (x.subis <= 0) return 0;
  if (p.type === null) return x.subis;
  const total = x.parts.reduce((s, q) => s + q.amount, 0);
  const part = x.parts.filter((q) => q.type.toLowerCase() === p.type).reduce((s, q) => s + q.amount, 0);
  if (total <= 0 || part <= 0) return 0;
  return Math.min(part, Math.floor((x.subis * part) / total));
}

/** L'effet qui tient la baisse sur le personnage : −n à `hp.max`, jusqu'à son prochain repos long. */
export function effetDeDrain(p: { cle: string; nom: string; montant: number; porteur: string; sourceId: string; round: number | null; /** Hors combat : la source telle quelle (l'entité de la guenaude). */ source?: string }): ActiveDurableEffect {
  return {
    instanceId: `drain:${p.cle}:${p.porteur}`,
    effectId: p.cle,
    activationId: `drain:${p.cle}`,
    label: p.nom,
    bearer: p.porteur,
    source: p.source ?? `participant:${p.sourceId}`,
    conditions: [],
    modifiers: [{ target: "hp.max", op: "add", value: -p.montant }],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: "long",
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: p.round,
  };
}
