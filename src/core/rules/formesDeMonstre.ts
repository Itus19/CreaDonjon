import type { ActionDeFiche } from "./npcRolls";
import { tailleDe, type Taille } from "./tailles";

/**
 * V4-184 — les créatures qui changent de forme en combat (lycanthropes,
 * vampire) : une action « (Wolf or Hybrid Form Only) » ne se joue que dans
 * les formes qu'elle nomme. La forme tenue est la marque `forme:<nom>` de la
 * ligne (`PREFIXE_FORME`, partagée avec la Métamorphose des fiélons) ; sans
 * marque, la créature est dans sa vraie forme (`vraieFormeDe`).
 *
 * Module PUR (règle 19). La forme que prend la créature est la tactique fixe
 * du moteur (ADR 0121) : l'IA n'en décide rien (ADR 0148).
 */

const MENTION_DE_FORME = /\s*\(\s*([A-Za-z]+(?:\s+or\s+[A-Za-z]+)*)\s+Form Only\s*\)/i;

/** Le nom d'une action sans sa mention de forme : « Bite (Wolf or Hybrid Form Only) » → « Bite ». */
export function nomSansForme(nom: string): string {
  return nom.replace(MENTION_DE_FORME, "").replace(/\s+/g, " ").trim();
}

/** Les formes qu'une action nomme (« bat », « vampire »), en minuscules ; `null` : elle se joue dans toute forme. */
export function formesPermises(nom: string): string[] | null {
  const m = MENTION_DE_FORME.exec(nom);
  return m ? m[1]!.split(/\s+or\s+/i).map((f) => f.toLowerCase()) : null;
}

/** L'action se joue-t-elle dans cette forme ? */
export function utilisableDansLaForme(nom: string, forme: string): boolean {
  const permises = formesPermises(nom);
  return permises === null || permises.includes(forme.toLowerCase());
}

/**
 * La vraie forme d'une créature qui change de forme, d'après son action de métamorphose : « returns to its true
 * humanoid form » (lycanthropes) → `humanoid`, « returns to its vampire form » → `vampire`. `null` : la fiche ne nomme
 * pas sa vraie forme (« its true form » des fiélons), ou ne change pas de forme.
 */
export function vraieFormeDe(actions: readonly ActionDeFiche[]): string | null {
  for (const a of actions) {
    const m = /\breturns to its (?:true )?([a-z]+) form\b/i.exec(a.text.replace(/\s+/g, " "));
    if (m && /shape-shifts/i.test(a.text)) return m[1]!.toLowerCase();
  }
  return null;
}

export interface ProfilDeLycanthropie {
  nom: string;
  /** La métamorphose coûte une action bonus (toujours, au SRD 2024). */
  bonus: boolean;
  /** La taille de sa forme hybride. */
  hybride: Taille;
  /** Sa forme animale et sa taille. */
  animal: { nom: string; taille: Taille };
}

/** La clé de la forme hybride, celle que nomment les actions (« Hybrid Form Only »). */
export const FORME_HYBRIDE = "hybrid";

/**
 * « The werewolf shape-shifts into a Large wolf-humanoid hybrid form or a Medium wolf, or it returns to its true
 * humanoid form. » Ses statistiques ne changent pas, hors sa taille.
 */
export function lycanthropieDe(actions: readonly (ActionDeFiche & { play?: { cost?: string } })[]): ProfilDeLycanthropie | null {
  for (const a of actions) {
    const t = a.text.replace(/\s+/g, " ");
    const m = /shape-shifts into an? (Tiny|Small|Medium|Large|Huge) ([a-z]+)-humanoid hybrid(?: form)? or an? (Tiny|Small|Medium|Large|Huge) ([a-z]+), or it returns to its true humanoid form/i.exec(t);
    if (!m) continue;
    const hybride = tailleDe(m[1]!);
    const tailleAnimale = tailleDe(m[3]!);
    if (!hybride || !tailleAnimale) continue;
    return { nom: a.name, bonus: a.play?.cost === "bonus", hybride, animal: { nom: m[4]!.toLowerCase(), taille: tailleAnimale } };
  }
  return null;
}

/** Les noms français des formes de lycanthrope (pour le journal). */
export const FORMES_DE_LYCANTHROPE_FR: Record<string, string> = {
  hybrid: "hybride",
  humanoid: "humanoïde",
  wolf: "loup",
  rat: "rat",
  bear: "ours",
  boar: "sanglier",
  tiger: "tigre",
};

/**
 * V4-184 — Fuite brumeuse du vampire (« If the vampire drops to 0 Hit Points outside its resting place, the vampire
 * uses Shape-Shift to become mist (no action required) ») : le nom du trait, s'il a aussi l'action de métamorphose qui
 * donne la brume ; sans elle, il est détruit et rien ne se joue. `null` : pas de fuite brumeuse.
 */
export function fuiteBrumeuseDe(traits: readonly { name: string; text: string }[], actions: readonly { name: string; text: string }[]): { nom: string } | null {
  const trait = traits.find((t) => /drops to 0 Hit Points[\s\S]*?uses Shape-?\s?Shift to become mist/i.test(t.text));
  if (!trait) return null;
  return actions.some((a) => /^Shape-?\s?Shift/i.test(a.name) && /\bmist\b/i.test(a.text)) ? { nom: trait.name } : null;
}
