/**
 * V4-5 (spec app-sur-le-poste §7) — savoir si la base en ligne a reçu les
 * migrations que cette version de l'app attend, sans rien ajouter à la base.
 *
 * L'auteur applique les migrations à la main : l'app installée peut donc être
 * plus récente que la base. À la construction, on relève les dernières tables
 * et colonnes créées par `supabase/migrations/` : ce sont les témoins. Au
 * démarrage, on demande chacun à la base, zéro ligne à la fois ; « inconnue »
 * veut dire que la migration manque.
 *
 * Limite : une migration qui ne change qu'une fonction ou une règle d'accès ne
 * laisse pas de témoin.
 */
export type Temoin = { readonly table: string; readonly colonne: string | null; readonly migration: string };

const INSTRUCTION =
  /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?(\w+)"?\.)?"?(\w+)"?\s*\(|alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:"?(\w+)"?\.)?"?(\w+)"?\s([^;]*);|drop\s+table\s+(?:if\s+exists\s+)?(?:"?(\w+)"?\.)?"?(\w+)"?/gi;
const COLONNE = /(add|drop)\s+column\s+(?:if\s+(?:not\s+)?exists\s+)?"?(\w+)"?/gi;

/** Le corps d'une fonction peut contenir du SQL qui ne crée rien ici : on l'ôte, avec les commentaires. */
function sansCorpsNiCommentaires(sql: string): string {
  return sql.replace(/(\$\w*\$)[\s\S]*?\1/g, "''").replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Les `combien` derniers témoins encore en place, du plus ancien au plus récent. */
export function releverTemoins(migrations: readonly { nom: string; sql: string }[], combien: number): Temoin[] {
  const vus = new Map<string, Temoin>();
  const poser = (table: string, colonne: string | null, migration: string) => {
    const cle = `${table}.${colonne ?? ""}`;
    vus.delete(cle);
    vus.set(cle, { table, colonne, migration });
  };
  for (const { nom, sql } of [...migrations].sort((a, b) => a.nom.localeCompare(b.nom))) {
    for (const m of sansCorpsNiCommentaires(sql).matchAll(INSTRUCTION)) {
      const [, schemaCree, creee, schemaModifie, modifiee, changements, schemaRetire, retiree] = m;
      if (creee && (schemaCree ?? "public") === "public") poser(creee, null, nom);
      if (modifiee && (schemaModifie ?? "public") === "public") {
        for (const [, geste, colonne] of (changements ?? "").matchAll(COLONNE)) {
          if (geste!.toLowerCase() === "add") poser(modifiee, colonne!, nom);
          else vus.delete(`${modifiee}.${colonne}`);
        }
      }
      if (retiree && (schemaRetire ?? "public") === "public") {
        for (const cle of [...vus.keys()]) if (cle.startsWith(`${retiree}.`)) vus.delete(cle);
      }
    }
  }
  return [...vus.values()].slice(-combien);
}

/** L'adresse qui demande un témoin : sa structure seulement, jamais une ligne. */
export function questionAuTemoin(temoin: Temoin): string {
  return `/rest/v1/${temoin.table}?select=${temoin.colonne ?? "*"}&limit=0`;
}

/** Les codes de la base pour « cette table » et « cette colonne n'existent pas ». Un refus d'accès, lui, prouve qu'elle existe. */
const INCONNU = new Set(["PGRST205", "42P01", "42703"]);

export function temoinAbsent(statut: number, corps: unknown): boolean {
  if (statut < 400 || typeof corps !== "object" || corps === null || !("code" in corps)) return false;
  return typeof corps.code === "string" && INCONNU.has(corps.code);
}
