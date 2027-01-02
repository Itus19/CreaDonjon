import { randomBytes } from "node:crypto";
import { z } from "zod";

/**
 * V5-72, V5-73 (ADR 0238, I6) — ce qui passe d'un côté de l'app à l'autre : une
 * requête le dépose, la suivante, à l'autre adresse, le prend une seule fois.
 * L'adresse ne porte qu'un jeton. Gardé sur `globalThis` : deux routes ne
 * partagent pas toujours leurs modules dans la version construite.
 */
type Garde = { readonly genre: string; readonly contenu: unknown; readonly expire: number };

/** La forme d'un jeton, à vérifier dans toute adresse qui en porte un. */
export const zJeton = z.string().regex(/^[0-9a-f]{64}$/);

const DUREE_MS = 30_000;
const commun = globalThis as typeof globalThis & { __passageDuPoste?: Map<string, Garde> };

/** Un genre de dépôt : un jeton d'un genre ne se prend pas sous un autre. */
export function passage<T>(genre: string, dureeMs = DUREE_MS) {
  const lire = (jeton: string, maintenant: number): T | null => {
    const garde = commun.__passageDuPoste?.get(jeton);
    return garde && garde.genre === genre && garde.expire > maintenant ? (garde.contenu as T) : null;
  };
  return {
    deposer(contenu: T, maintenant = Date.now()): string {
      const gardes = (commun.__passageDuPoste ??= new Map());
      for (const [jeton, { expire }] of gardes) if (expire <= maintenant) gardes.delete(jeton);
      const jeton = randomBytes(32).toString("hex");
      gardes.set(jeton, { genre, contenu, expire: maintenant + dureeMs });
      return jeton;
    },
    /** Voir sans prendre : une page qui montre où en est le travail. */
    regarder: (jeton: string, maintenant = Date.now()) => lire(jeton, maintenant),
    /** `null` : inconnu, déjà pris, d'un autre genre ou trop vieux. */
    prendre(jeton: string, maintenant = Date.now()): T | null {
      const contenu = lire(jeton, maintenant);
      commun.__passageDuPoste?.delete(jeton);
      return contenu;
    },
  };
}
