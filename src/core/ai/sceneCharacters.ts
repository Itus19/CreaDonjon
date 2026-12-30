import { CONDITION_LABELS_FR, PERSONALITY_POLES_FR } from "@/src/i18n/fr";
import { FACONS_FR } from "@/src/i18n/plume/voixFr";
import type { FaconDePrononcer } from "../plume/voix";
import { bandTierFor } from "../psyche/bands";
import type { PersonalityPoleKey } from "../psyche/keys";
import { poleBandLabel } from "../psyche/poles";
import { conditionLabel } from "../rules/weaponMastery";

/**
 * V3.2-100 — ce que le narrateur doit savoir des personnes de la scène, en
 * quelques mots : l'état du personnage joué (sinon le récit le dit « en
 * forme » à 2 PV) et le tempérament des PNJ présents (sinon chacun parle
 * comme le narrateur). Fonctions pures : la lecture en base vit dans
 * `src/server/services/turnContext.ts`.
 */

export interface PlayerStateInput {
  hpCurrent: number;
  /** `null` quand l'appelant n'a pas calculé la fiche : on dit alors les PV seuls, sans mot pour les résumer. */
  hpMax: number | null;
  hpTemp: number;
  /** Les états tels que stockés (« Poisoned », une marque de botte, ou un état maison). */
  conditions: readonly string[];
  exhaustion: number;
  deathSaves: { success: number; fail: number };
}

/** Tournures épicènes : aucun accord à deviner. */
function hpWord(current: number, max: number): string {
  if (current <= 0) return "hors de combat";
  if (current >= max) return "en pleine forme";
  const part = current / max;
  if (part > 0.5) return "quelques blessures légères";
  if (part > 0.25) return "blessures sérieuses";
  return "au bord de l'effondrement";
}

function pluriel(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/** « PV 5/12, blessures sérieuses ; états : Empoisonné ; épuisement 1 ». */
export function playerStateText(input: PlayerStateInput): string {
  const hp = input.hpMax !== null && input.hpMax > 0 ? `PV ${input.hpCurrent}/${input.hpMax}, ${hpWord(input.hpCurrent, input.hpMax)}` : `PV ${input.hpCurrent}`;
  const parts = [hp];
  if (input.hpCurrent <= 0 && (input.deathSaves.success > 0 || input.deathSaves.fail > 0)) {
    parts[0] = `${hp}, jets contre la mort : ${pluriel(input.deathSaves.success, "réussite")}, ${pluriel(input.deathSaves.fail, "échec")}`;
  }
  if (input.hpTemp > 0) parts.push(`${input.hpTemp} PV temporaires`);
  if (input.conditions.length > 0) parts.push(`états : ${input.conditions.map((c) => CONDITION_LABELS_FR[c] ?? conditionLabel(c)).join(", ")}`);
  if (input.exhaustion > 0) parts.push(`épuisement ${input.exhaustion}`);
  return parts.join(" ; ");
}

/** Combien de pôles citer : les plus marqués, assez pour jouer le PNJ, peu pour ne pas noyer le contexte. */
const POLES_KEPT = 2;
const TICS_KEPT = 2;

export interface NpcTemperamentInput {
  poles: readonly { key: PersonalityPoleKey; value: number }[];
  speech: { register: string; tics: readonly string[]; voice?: FaconDePrononcer | null };
}

/**
 * « tempérament : Impulsivité extrême, Dureté forte ; parle : sec ; tics : … »,
 * lu sur le bloc `personality` (specs/psyche-pnj.md §2). `null` quand rien
 * n'est marqué : on n'écrit pas « neutre » pour rien.
 */
export function npcTemperamentText(input: NpcTemperamentInput): string | null {
  const marques = input.poles
    .filter((p) => bandTierFor(p.value) !== "neutral")
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, POLES_KEPT)
    .map((p) => poleBandLabel(PERSONALITY_POLES_FR[p.key], p.value));
  const parts: string[] = [];
  if (marques.length > 0) parts.push(`tempérament : ${marques.join(", ")}`);
  const parle = [input.speech.register.trim(), input.speech.voice ? FACONS_FR[input.speech.voice] : ""].filter((t) => t !== "").join(", ");
  if (parle !== "") parts.push(`parle : ${parle}`);
  const tics = input.speech.tics.slice(0, TICS_KEPT);
  if (tics.length > 0) parts.push(`tics : ${tics.join(", ")}`);
  return parts.length > 0 ? parts.join(" ; ") : null;
}
