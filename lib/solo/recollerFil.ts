import type { FilItem } from "@/lib/solo/types";

/**
 * V3.2-244 — Recolle la fin du fil lue par `GET .../fil?apres=` à ce que
 * l'écran montre déjà. Le serveur rend les éléments de `seq >= depuis` (début
 * du dernier tour connu) : ils remplacent les nôtres de même plage, les plus
 * anciens restent. Sans fil connu, ou sans `apres` demandé, la réponse est le
 * fil entier et le remplace.
 */
export function recollerFil(connus: readonly FilItem[] | null, lus: readonly FilItem[], depuis: number, incremental: boolean): FilItem[] {
  if (!incremental || !connus) return [...lus];
  return [...connus.filter((i) => i.seq < depuis), ...lus];
}
