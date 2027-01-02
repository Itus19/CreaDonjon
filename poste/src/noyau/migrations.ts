/**
 * V5-70 — quelles migrations la base de la machine doit recevoir, et le SQL qui
 * les lui donne. En ligne, l'auteur les applique à la main ; ici, l'app.
 */
export type Migration = { readonly nom: string; readonly sql: string };

export type APasser = { readonly etat: "a-jour" } | { readonly etat: "en-retard"; readonly manquantes: readonly string[] } | { readonly etat: "base-plus-recente"; readonly inconnues: readonly string[] };

/** `posees` : ce que la base a reçu. Une migration que cette version de l'app ignore vient d'une version plus récente. */
export function comparer(livrees: readonly string[], posees: readonly string[]): APasser {
  const connues = new Set(livrees);
  const inconnues = posees.filter((nom) => !connues.has(nom));
  if (inconnues.length > 0) return { etat: "base-plus-recente", inconnues };
  const faites = new Set(posees);
  // Une migration arrivée en retard sous un numéro plus ancien se passe aussi : deux branches se croisent souvent.
  const manquantes = livrees.filter((nom) => !faites.has(nom)).sort();
  return manquantes.length > 0 ? { etat: "en-retard", manquantes } : { etat: "a-jour" };
}

export const SQL_DU_REGISTRE = `
create schema if not exists poste;
create table if not exists poste.migrations (nom text primary key, posee_le timestamptz not null default now());`;

const NOM = /^\d{14}_[a-z0-9_]+\.sql$/;

/**
 * Chaque migration dans sa transaction, avec sa ligne au registre : coupée au
 * milieu, la suivante reprend où l'on en était. `reset all` : un réglage posé
 * par l'une ne change pas la suivante, comme quand elles passent une par une.
 */
export function sqlDesMigrations(migrations: readonly Migration[]): string {
  return migrations
    .map(({ nom, sql }) => {
      if (!NOM.test(nom)) throw new Error(`Nom de migration inattendu : ${nom}`);
      return `begin;\n${sql}\n;\nreset all;\ninsert into poste.migrations (nom) values ('${nom}');\ncommit;\n`;
    })
    .join("");
}
