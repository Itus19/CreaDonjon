/**
 * V5-75 — le fichier des traductions officielles (`data/srd/traductions-fr.json`).
 *
 * Il ne cite que des fiches du SRD : les règles personnelles restent en base
 * (règle 18, `specs/ruleset-personnel.md`). Les fonctions d'ici sont pures ; le
 * script `traductions-officielles.ts` lit et écrit.
 */
export type Traduction = { readonly name: string; readonly source: string; readonly blocks: Record<string, unknown> };
/** Par système (`dnd_srd_51`, `dnd_srd_52`), puis par clé de fiche. */
export type FichierDeTraductions = Record<string, Record<string, Traduction>>;

export const SYSTEMES = ["dnd_srd_51", "dnd_srd_52"] as const;
/** `user` est le texte qu'une personne écrit dans sa variante : il n'a rien à faire ici. */
export const SOURCES_ADMISES: readonly string[] = ["official_srd", "machine", "invented_lore"];

export type LigneLue = { readonly entry_key: string; readonly name: string; readonly source: string; readonly blocks: unknown };

export function ranger(lignes: readonly LigneLue[]): { readonly fiches: Record<string, Traduction>; readonly ecartees: readonly string[] } {
  const ecartees: string[] = [];
  const fiches: Record<string, Traduction> = {};
  for (const l of [...lignes].sort((a, b) => (a.entry_key < b.entry_key ? -1 : 1))) {
    if (!SOURCES_ADMISES.includes(l.source)) ecartees.push(l.entry_key);
    else fiches[l.entry_key] = { name: l.name, source: l.source, blocks: (l.blocks ?? {}) as Record<string, unknown> };
  }
  return { fiches, ecartees };
}

/** Une fiche par ligne : un changement se relit dans Git. */
export function ecrire(fichier: FichierDeTraductions): string {
  const parties = Object.entries(fichier).map(([systeme, fiches]) => `${JSON.stringify(systeme)}: {\n${Object.entries(fiches).map(([cle, t]) => `${JSON.stringify(cle)}: ${JSON.stringify(t)}`).join(",\n")}\n}`);
  return `{\n${parties.join(",\n")}\n}\n`;
}

/** Poser remplace ce qui est là : jamais sur une base en ligne, où des traductions se retouchent. */
export function baseDeCetteMachine(adresse: string): boolean {
  return ["127.0.0.1", "localhost", "[::1]"].includes(new URL(adresse).hostname);
}
