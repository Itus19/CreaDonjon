import type { Rng } from "../dice/rng";

/**
 * V4-197 (Présage, Devin 3) — des dés notés à chaque Repos long (`rest_value` d'une ressource) : le serveur les lance
 * (règle 8) et les écrit dans l'état de jeu, `valeur:<clé>` à côté du compte d'utilisation de la ressource. Ce n'est
 * pas une valeur dérivée : un tirage, gardé jusqu'au repos suivant, qui en tire un autre (les anciens sont perdus).
 * Pur.
 */

export const PREFIXE_VALEUR = "valeur:";

export function valeursAuRepos(
  ressources: readonly { key: string; rest_value?: { faces: number } }[],
  usages: Readonly<Record<string, number>>,
  rng: Rng,
): Record<string, number> {
  const sans = Object.fromEntries(Object.entries(usages).filter(([k]) => !k.startsWith(PREFIXE_VALEUR)));
  for (const r of ressources) if (r.rest_value) sans[`${PREFIXE_VALEUR}${r.key}`] = rng.nextInt(r.rest_value.faces) + 1;
  return sans;
}

/** Ce que les formules lisent : `resource.<clé>.value`, le dé noté (0 s'il n'y en a pas, ou s'il est dépensé). */
export function nombresDesValeurs(
  ressources: readonly { key: string; max: number; rest_value?: { faces: number } }[],
  usages: Readonly<Record<string, number>>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of ressources) {
    if (!r.rest_value) continue;
    const depense = (usages[r.key] ?? 0) >= r.max;
    out[`resource.${r.key}.value`] = depense ? 0 : (usages[`${PREFIXE_VALEUR}${r.key}`] ?? 0);
  }
  return out;
}
