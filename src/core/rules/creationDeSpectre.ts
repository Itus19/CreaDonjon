import type { ActionDeFiche } from "./npcRolls";

/**
 * V4-184 — la Création de spectre de l'âme-en-peine (SRD 5.2.1) : son action
 * vise un cadavre d'Humanoïde à 3 m, mort depuis une minute au plus ; son
 * esprit se lève en Spectre, sous son contrôle (sept au plus).
 *
 * « Mort » : une ligne de combat à 0 PV, datée par `zero_hp_at` (V4-175) ; le
 * moteur ne distingue pas encore un PNJ mort d'un PNJ tombé, il prend donc la
 * chute pour la mort (choix d'auteur, comme Consumer la vie). Module PUR (règle 19).
 */

const NOMBRES: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const ROUNDS_PAR_MINUTE = 10;
const PIEDS_EN_M = 0.3;

export interface ProfilDeLevee {
  nom: string;
  /** Le type de créature du cadavre (`humanoid`). */
  type: string;
  /** La portée, en mètres. */
  portee: number;
  /** Depuis combien de rounds, au plus, il est mort. */
  rounds: number;
  /** La clé de la créature levée (`specter`), une fiche du ruleset. */
  creature: string;
  /** Combien elle peut en contrôler à la fois. */
  max: number;
}

export function leveeDe(actions: readonly ActionDeFiche[]): ProfilDeLevee | null {
  for (const a of actions) {
    const t = a.text.replace(/\s+/g, " ");
    const m = /targets an? (\w+) corpse within (\d+) feet of itself that has been dead for no longer than (\d+|one) minutes?\. The target's spirit rises as an? (\w+)/i.exec(t);
    if (!m) continue;
    const plafond = /can have no more than (\w+) [\w ]+? under its control/i.exec(t);
    const minutes = m[3] === "one" ? 1 : Number(m[3]);
    return {
      nom: a.name,
      type: m[1]!.toLowerCase(),
      portee: Math.round(Number(m[2]) * PIEDS_EN_M * 10) / 10,
      rounds: minutes * ROUNDS_PAR_MINUTE,
      creature: m[4]!.toLowerCase(),
      max: plafond ? (NOMBRES[plafond[1]!.toLowerCase()] ?? (Number(plafond[1]) || 1)) : 1,
    };
  }
  return null;
}

/** La marque d'un corps dont l'esprit s'est déjà levé. */
export const MARQUE_SPECTRE_LEVE = "spectre_leve";

export interface CorpsCandidat {
  id: string;
  /** Le type de créature de sa fiche (« Humanoid »). */
  type: string;
  /** Le round de sa chute dans ce combat ; `null` : inconnu (ou hors de ce combat). */
  mortAuRound: number | null;
  /** Sa distance en mètres ; sans plan, 0 au contact. */
  distance: number;
  /** Un esprit déjà levé de ce corps. */
  leve: boolean;
}

/** Le premier corps qu'elle peut lever, ou `null` (aucun, ou son plafond atteint). */
export function corpsALever(p: ProfilDeLevee, candidats: readonly CorpsCandidat[], x: { round: number; deja: number }): string | null {
  if (x.deja >= p.max) return null;
  const c = candidats.find(
    (k) => !k.leve && k.type.toLowerCase().startsWith(p.type) && k.mortAuRound !== null && x.round - k.mortAuRound <= p.rounds && k.distance <= p.portee + 0.01,
  );
  return c?.id ?? null;
}
