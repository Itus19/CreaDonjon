import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { fait, genreDeLaFiche, ref, type FaitADire, type FaitNarrable, type Ref } from "@/src/core/plume/fait";

/**
 * V4-303 — Le recueil des faits typés d'un tour.
 *
 * Un tour appelle des dizaines de services qui rendent leurs faits en phrases
 * (`string[]`), à travers autant de signatures. Plutôt que de doubler chacune,
 * le recueil accompagne l'exécution du tour (`AsyncLocalStorage`, de Node) : où
 * que l'on soit dedans, `dire(…)` rend la phrase et y range le fait. À la fin,
 * l'événement garde les faits dont il montre la phrase (`rangerLesFaits`).
 *
 * Deux tours joués en même temps ont chacun le leur. Hors d'un recueil, `dire`
 * rend la phrase et rien d'autre : un service reste appelable seul, à la table.
 */
const recueil = new AsyncLocalStorage<FaitNarrable[]>();

/** Joue `jouer` avec un recueil neuf ; `deja` : ce qu'un appelant avait dit et que l'événement de celui-ci gardera (V4-313). */
export const recueillir = <T>(jouer: () => Promise<T>, deja: readonly FaitNarrable[] = []): Promise<T> => recueil.run([...deja], jouer);
/** Le personnage joué, tel que la plume le nomme : sa fiche dit son genre. */
export const lePersonnage = (c: { entityId: string; entityName: string; characterData?: { gender?: unknown } }): Ref =>
  ref(c.entityId, c.entityName, { genre: genreDeLaFiche(c.characterData?.gender), estLePersonnage: true });
/** Rend la phrase du fait, et le range. */
export const dire = (f: FaitADire): string => fait(recueil.getStore() ?? [], f);
/** Range des faits que le noyau a déjà mis en phrases. */
export function recevoir(types: readonly FaitNarrable[]): void {
  const recus = recueil.getStore();
  if (!recus) return;
  // Chaque module numérote les siens à partir de zéro : ils prennent la suite du recueil, liens compris.
  const neufs = new Map(types.map((t, i) => [t.id, String(recus.length + i)]));
  recus.push(...types.map(({ lien, ...t }) => ({ ...t, id: neufs.get(t.id)!, ...(lien && neufs.has(lien.vers) ? { lien: { ...lien, vers: neufs.get(lien.vers)! } } : {}) })));
}
/** Ce qui a été dit jusqu'ici. */
export const faitsRecueillis = (): readonly FaitNarrable[] => [...(recueil.getStore() ?? [])];
