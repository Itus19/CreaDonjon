/**
 * V3.2-265 (reprend V3.1-228) — comparer `supabase/migrations/` au registre
 * de la base en ligne (`supabase_migrations.schema_migrations`), et l'aligner.
 *
 * L'auteur applique les migrations à la main dans l'éditeur SQL de Supabase :
 * le registre n'en sait rien, et `supabase db push` rejouerait des scripts
 * déjà passés. Ce script n'ouvre aucune connexion (pas de mot de passe de la
 * base ici) : il IMPRIME le SQL à coller dans l'éditeur. Procédure complète :
 * docs/SCHEMA.md §0 bis.
 *
 * Usage :
 *   npm run migrations:registre                      la requête qui montre l'écart
 *   npm run migrations:registre -- inscrire V1 V2…   l'inscription de versions déjà appliquées
 *
 * Sort en erreur (code 1) si deux fichiers portent le même numéro : le
 * registre ne retient que le numéro, il ne pourrait jamais les distinguer.
 */
import { readdirSync } from "node:fs";

const DOSSIER = "supabase/migrations";

const migrations = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => {
    const m = /^(\d{14})_(.+)\.sql$/.exec(f);
    if (!m) {
      console.error(`Nom de migration inattendu : ${f} (attendu : AAAAMMJJHHMMSS_nom.sql)`);
      process.exit(1);
    }
    return { version: m[1], name: m[2] };
  });

const vus = new Map();
for (const { version, name } of migrations) {
  if (vus.has(version)) {
    console.error(`Numéro en double : ${version} (${vus.get(version)} et ${name}). Renomme celui qui n'est pas au registre.`);
    process.exit(1);
  }
  vus.set(version, name);
}

const sql = (texte) => `'${texte.replace(/'/g, "''")}'`;
const [commande, ...versions] = process.argv.slice(2);

if (commande === undefined) {
  // Deux sens : ce que le dépôt a et que le registre ignore (appliqué à la
  // main, ou jamais appliqué), et ce que le registre a et que le dépôt n'a
  // plus (un fichier renommé ou supprimé).
  const liste = migrations.map((m) => sql(m.version)).join(",");
  console.log(`-- Écart entre le dépôt (${migrations.length} migrations) et le registre de la base.
with depot(version) as (select unnest(array[${liste}]))
select 'absente du registre' as ecart, d.version from depot d
  where d.version not in (select version from supabase_migrations.schema_migrations)
union all
select 'absente du dépôt', r.version from supabase_migrations.schema_migrations r
  where r.version not in (select version from depot)
order by 2;`);
} else if (commande === "inscrire" && versions.length > 0) {
  const lignes = versions.map((v) => {
    const name = vus.get(v);
    if (!name) {
      console.error(`Version inconnue du dépôt : ${v}`);
      process.exit(1);
    }
    return `  (${sql(v)}, ${sql(name)})`;
  });
  console.log(`-- Inscrit au registre des migrations DÉJÀ appliquées à la main (vérifiées une à une).
-- Ne rejoue rien : seule la ligne du registre est écrite.
insert into supabase_migrations.schema_migrations (version, name) values
${lignes.join(",\n")}
on conflict (version) do nothing;`);
} else {
  console.error("Usage : npm run migrations:registre [-- inscrire VERSION…]");
  process.exit(1);
}
