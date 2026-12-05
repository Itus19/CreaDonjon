import { bandTierFor } from "@/src/core/psyche/bands";
import { poleBandLabel, type PoleEnds } from "@/src/core/psyche/poles";

/**
 * V3.2-36, V3.2-134 — les pôles marqués d'un tempérament ou de convictions,
 * en bandes nommées (« Curiosité forte »), du plus marqué au moins marqué.
 * La bande neutre (−11 à 11) n'est pas citée : « rien de marqué » vaut mieux
 * qu'une liste de « neutre ».
 */
export function polesMarques<K extends string>(keys: readonly K[], table: Record<K, PoleEnds>, valeurs: Partial<Record<K, number>>): string[] {
  return keys
    .filter((k) => bandTierFor(valeurs[k] ?? 0) !== "neutral")
    .sort((a, b) => Math.abs(valeurs[b] ?? 0) - Math.abs(valeurs[a] ?? 0))
    .map((k) => poleBandLabel(table[k], valeurs[k] ?? 0));
}

/**
 * Un penchant de l'intimité (pudeur ↔ liberté, engagement ↔ légèreté) : le
 * côté, et s'il est net ou léger. `null` dans la bande neutre.
 */
export function penchantIntime(valeur: number): { cote: "gauche" | "droite"; net: boolean } | null {
  const tier = bandTierFor(valeur);
  if (tier === "neutral") return null;
  return { cote: valeur < 0 ? "gauche" : "droite", net: tier !== "slight_neg" && tier !== "slight_pos" };
}
