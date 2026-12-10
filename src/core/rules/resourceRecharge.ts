/**
 * Recharge des compteurs du personnage au repos (V3.1-113, ADR 0045). Pure.
 * La valeur stockée est le nombre d'utilisations CONSOMMÉES.
 *
 * - `short_rest` : tout rendu au repos court et au repos long.
 * - `short_rest_one` (Rage, Conduit divin, Forme sauvage, Second souffle
 *   en 2024) : UNE rendue au repos court, toutes au repos long.
 * - `long_rest` : tout rendu au repos long.
 * - `initiative` (V4-109, brique A13) : tout rendu au jet d'Initiative, et à
 *   tout repos (Faveur du destin).
 * - `dawn`, `never` : un repos n'y touche pas.
 */
export type RechargeKind = "short_rest" | "short_rest_one" | "long_rest" | "dawn" | "initiative" | "never";

export function rechargeTrackers(
  trackers: readonly { id: string; recharge: RechargeKind }[],
  used: Readonly<Record<string, number>>,
  rest: "short" | "long"
): Record<string, number> {
  const next = { ...used };
  for (const tracker of trackers) {
    const spent = used[tracker.id] ?? 0;
    if (tracker.recharge === "short_rest" || tracker.recharge === "initiative") next[tracker.id] = 0;
    else if (tracker.recharge === "short_rest_one") next[tracker.id] = rest === "long" ? 0 : Math.max(0, spent - 1);
    else if (tracker.recharge === "long_rest" && rest === "long") next[tracker.id] = 0;
  }
  return next;
}

/**
 * Ce qu'un repos recharge : les compteurs du bloc `resources` de l'entité, et
 * les ressources que déclarent les règles (briques « ressource » : Inspiration
 * bardique, Magie envoûtante…), qui vivent dans le même `runtime_state.resources`.
 * Sur une même clé, le compteur de l'entité l'emporte.
 */
export function trackersForRest(
  trackers: readonly { id: string; recharge: RechargeKind }[],
  ruleResources: readonly { key: string; recharge: RechargeKind }[]
): { id: string; recharge: RechargeKind }[] {
  const ids = new Set(trackers.map((t) => t.id));
  return [...trackers, ...ruleResources.filter((r) => !ids.has(r.key)).map((r) => ({ id: r.key, recharge: r.recharge }))];
}

/**
 * V4-109 (brique A13) — ce que le jet d'Initiative recharge : les compteurs
 * `initiative`, rendus en entier. Les autres n'y bougent pas : une ressource
 * rendue « en partie » à l'Initiative (Inspiration supérieure) est une
 * activation au déclencheur `initiative`, pas une recharge.
 */
export function rechargeAtInitiative(
  trackers: readonly { id: string; recharge: RechargeKind }[],
  used: Readonly<Record<string, number>>
): Record<string, number> {
  const next = { ...used };
  for (const tracker of trackers) if (tracker.recharge === "initiative" && (used[tracker.id] ?? 0) > 0) next[tracker.id] = 0;
  return next;
}
