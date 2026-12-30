import type { NpcSaveAction } from "./actionsDeSauvegarde";

/**
 * V4-195 — Souffle du dragon (SRD 5.2.1) porté par une créature que mène le moteur (compagnon, monstre) : le jeton
 * que le sort lui a donné (`dragon-s-breath-exhale-<type>`, DD et dés figés à la pose, `token.values`) se lit comme
 * une capacité à sauvegarde de PNJ, que son tour joue quand elle vaut mieux que ses attaques. Fonction PURE.
 */
const PREFIXE = "dragon-s-breath-exhale-";
const TYPES = ["acid", "fire", "lightning", "cold", "poison"];

export function souffleDuDragonPorte(
  /** Les effets que porte la créature. */
  effets: readonly { tokenGrants: string | null; tokenUsesLeft: number; tokenUnlimited?: boolean; tokenValues?: Record<string, number> }[],
): NpcSaveAction | null {
  for (const e of effets) {
    if (!e.tokenGrants?.startsWith(PREFIXE)) continue;
    if (!e.tokenUnlimited && e.tokenUsesLeft <= 0) continue;
    const type = e.tokenGrants.slice(PREFIXE.length);
    const des = e.tokenValues?.dice;
    const dd = e.tokenValues?.dc;
    if (!TYPES.includes(type) || des === undefined || dd === undefined || des <= 0) continue;
    return {
      name: "Souffle du dragon",
      ability: "dex",
      dc: dd,
      zone: { shape: "cone", size: 4.5, origin: "self" },
      failDamage: { count: des, faces: 6, bonus: 0, type },
      failCondition: null,
      halfOnSuccess: true,
    };
  }
  return null;
}
