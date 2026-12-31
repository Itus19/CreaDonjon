import { z } from "zod";

/**
 * V4-463 — ce que la table voit d'un monstre. Tout est caché tant que le MJ
 * n'a rien dévoilé ; les deux cases sont indépendantes. `texte` est l'histoire
 * écrite par le MJ : les fiches de monstre n'en ont pas, leur « Description »
 * n'est qu'un résumé chiffré et va avec les caractéristiques.
 */
export const HISTOIRE_MAX = 6000;

export const zDevoilement = z
  .object({
    histoire: z.boolean(),
    fiche: z.boolean(),
    texte: z.string().max(HISTOIRE_MAX),
  })
  .strict();
export type Devoilement = z.infer<typeof zDevoilement>;

export const DEVOILEMENT_CACHE: Devoilement = { histoire: false, fiche: false, texte: "" };

/** Lecture tolérante de la colonne : une ligne illisible vaut « caché ». */
export function lireDevoilements(valeur: unknown): Record<string, Devoilement> {
  if (valeur === null || typeof valeur !== "object" || Array.isArray(valeur)) return {};
  const lus: Record<string, Devoilement> = {};
  for (const [cle, brut] of Object.entries(valeur)) {
    const ligne = zDevoilement.safeParse(brut);
    if (ligne.success) lus[cle] = ligne.data;
  }
  return lus;
}

/** L'histoire montrée à la table : seulement si sa case est cochée et qu'un texte existe. */
export function histoireMontree(d: Devoilement | undefined): string | null {
  return d?.histoire && d.texte.trim() !== "" ? d.texte.trim() : null;
}

export function monstreVisible(d: Devoilement | undefined): boolean {
  return Boolean(d?.fiche) || histoireMontree(d) !== null;
}

/**
 * La fiche telle qu'une personne qui joue la reçoit : `null` si rien n'est
 * dévoilé ; sans la case « Caractéristiques », aucun bloc ne part.
 */
export function monstrePourLaTable<T extends { blocks: unknown[]; missingBlocks: unknown[]; outgoingRefs: unknown[]; incomingRefs: unknown[] }>(
  entry: T,
  d: Devoilement | undefined
): (T & { histoire?: string }) | null {
  if (!d || !monstreVisible(d)) return null;
  const histoire = histoireMontree(d);
  const vue = d.fiche ? entry : { ...entry, blocks: [], missingBlocks: [], outgoingRefs: [], incomingRefs: [], coverage: null };
  return histoire ? { ...vue, histoire } : { ...vue };
}

/**
 * Les blocs demandés par lot (assistant de création, fiche) : une personne qui
 * joue ne reçoit pas les caractéristiques d'un monstre caché. Exception : les
 * bêtes de FP 0, que l'Appel de familier laisse choisir.
 */
export function blocsPourLaTable<B extends { blockType: string; data: unknown }>(
  parCle: Record<string, B[]>,
  devoiles: Record<string, Devoilement>
): Record<string, B[]> {
  return Object.fromEntries(
    Object.entries(parCle).filter(([cle, blocs]) => {
      const profil = blocs.find((b) => b.blockType === "stat_block")?.data as { creature_type?: unknown; cr?: unknown } | undefined;
      if (!profil || devoiles[cle]?.fiche) return true;
      return profil.cr === 0 && /beast|bête/i.test(String(profil.creature_type ?? ""));
    })
  );
}
