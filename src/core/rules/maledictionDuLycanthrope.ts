import type { Ability } from "./abilities";
import type { ActiveDurableEffect } from "./durableEffects";

/**
 * V4-184 — la malédiction du lycanthrope (SRD 2024, Morsure du loup-garou, de l'ours-garou…) :
 * « If the target is a Humanoid, it is subjected to the following effect. Constitution Saving Throw:
 * DC 14. Failure: The target is cursed. If the cursed target drops to 0 Hit Points, it instead becomes
 * a Werebear under the GM's control and has 10 Hit Points. Success: The target is immune to this
 * werebear's curse for 24 hours. »
 *
 * Ce module lit la phrase et fabrique l'effet qui dure : une malédiction sans durée, étiquetée `curse`
 * (Délivrance des malédictions la lève). Ce qui arrive à 0 PV attend la décision de l'auteur.
 */
export interface MaledictionALaTouche {
  ability: Ability;
  dc: number;
  /** Le lycanthrope que devient la cible maudite tombée à 0 PV (« Werebear »). */
  devient: string;
  /** Ses PV à ce moment-là. */
  pv: number;
}

const PHRASE =
  /If the target is a Humanoid, it is subjected to the following effect\.\s*Constitution Saving Throw: DC (\d+)\.\s*Failure: The target is cursed\.\s*If the cursed target drops to 0 Hit Points, it instead becomes an? ([A-Za-z-]+) under the GM's control and has (\d+) Hit Points\./i;

export function maledictionALaTouche(texte: string): MaledictionALaTouche | null {
  const m = PHRASE.exec(texte.replace(/\s+/g, " ").replace(/’/g, "'"));
  if (!m) return null;
  return { ability: "con", dc: Number(m[1]), devient: m[2]!, pv: Number(m[3]) };
}

/** La clé de la malédiction d'un lycanthrope (« Werebear » → `werebear`) : une seule par sorte. */
export function cleDeMalediction(devient: string): string {
  return `lycanthropie:${devient.toLowerCase()}`;
}

/** Le porteur est-il déjà maudit par cette sorte de lycanthrope ? */
export function estDejaMaudit(effets: readonly Pick<ActiveDurableEffect, "effectId" | "bearer">[], porteur: string, devient: string): boolean {
  return effets.some((e) => e.bearer === porteur && e.effectId === cleDeMalediction(devient));
}

/** L'effet qui dure : sans fin (ni rounds, ni repos), étiqueté `curse`. */
export function effetDeMalediction(p: { devient: string; nom: string; porteur: string; source: string; round: number | null }): ActiveDurableEffect {
  const cle = cleDeMalediction(p.devient);
  return {
    instanceId: `${cle}:${p.porteur}`,
    effectId: cle,
    activationId: cle,
    label: p.nom,
    bearer: p.porteur,
    source: p.source,
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: p.round,
    tags: ["curse"],
  };
}
