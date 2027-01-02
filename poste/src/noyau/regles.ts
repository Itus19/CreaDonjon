import { createHash } from "node:crypto";

/**
 * V5-71 (ADR 0236) — les règles officielles de la base de la machine.
 *
 * Le paquet porte un seul fichier, tiré d'une base neuve à la construction :
 * une ligne par fiche, bloc, traduction ou renvoi, désignés par leur clé et
 * jamais par un identifiant. La base le reçoit en une transaction, à la
 * première ouverture puis quand une version de l'app en apporte un autre.
 */

/** Ceux de la base en ligne : une partie ou une variante descendue de là-bas (V5-73, V5-74) retrouve ses règles. */
const RULESETS = { dnd_srd_51: "41ebff94-aabc-4f5c-b437-28f2f7a195ee", dnd_srd_52: "110d20e9-dd80-4752-a57e-a957601b4eae" };

const sansLesSiennes = (ligne: string) => `to_jsonb(${ligne}) - array['id','ruleset_id','entry_id','source_entry_id','target_entry_id','lineage_id','created_at','updated_at']`;
const DE_L_OFFICIEL = "join public.ruleset_entries e on e.ruleset_id = r.id";

/** À la construction. L'ordre est fixe : mêmes règles, même fichier, même empreinte. */
export const SQL_POUR_TIRER_LES_REGLES = `
create temp table a_tirer as
  select 'ruleset' as genre, r.base_system as systeme, null::text as cle, ${sansLesSiennes("r")} as ligne from public.rulesets r where r.is_official_base
  union all select 'fiche', r.base_system, e.entry_key, ${sansLesSiennes("e")} from public.rulesets r ${DE_L_OFFICIEL} where r.is_official_base
  union all select 'bloc', r.base_system, e.entry_key, ${sansLesSiennes("b")} from public.rulesets r ${DE_L_OFFICIEL} join public.ruleset_entry_blocks b on b.entry_id = e.id where r.is_official_base
  union all select 'traduction', r.base_system, e.entry_key, ${sansLesSiennes("t")} from public.rulesets r ${DE_L_OFFICIEL} join public.ruleset_entry_translations t on t.entry_id = e.id where r.is_official_base
  union all select 'renvoi', r.base_system, e.entry_key, ${sansLesSiennes("f")} || jsonb_build_object('vers', c.entry_key)
    from public.rulesets r ${DE_L_OFFICIEL} join public.ruleset_entry_refs f on f.source_entry_id = e.id left join public.ruleset_entries c on c.id = f.target_entry_id where r.is_official_base;
copy (select * from a_tirer order by genre collate "C", systeme collate "C", cle collate "C", ligne::text collate "C") to stdout;`;

/** Le retour à la ligne de Windows ne fait pas d'autres règles. */
export const propre = (copie: string) => `${copie.replace(/\r\n/g, "\n").trimEnd()}\n`;
export const empreinteDesRegles = (copie: string) => createHash("sha256").update(propre(copie)).digest("hex");

export const SQL_DE_L_EMPREINTE = `
create schema if not exists poste;
create table if not exists poste.regles (empreinte text primary key, posees_le timestamptz not null default now());
select empreinte from poste.regles;`;

/** Les colonnes d'une table, sauf celles que la pose remplit : une colonne ajoutée par une migration suit sans retouche ici. */
const remplir = (table: string, posees: Readonly<Record<string, string>>, genre: string, jointure: string) =>
  `insert into public.${table} select (jsonb_populate_record(null::public.${table}, l.ligne || jsonb_build_object(${Object.entries(posees)
    .map(([c, v]) => `'${c}', ${v}`)
    .join(", ")}))).* from livrees l ${jointure} where l.genre = '${genre}'`;

const FICHE = "join public.rulesets r on r.is_official_base and r.base_system = l.systeme join public.ruleset_entries e on e.ruleset_id = r.id and e.entry_key = l.cle";
const DES_OFFICIELLES = "(select e.id from public.ruleset_entries e join public.rulesets r on r.id = e.ruleset_id where r.is_official_base)";

/** À exécuter d'un bloc : coupée au milieu, la base garde les règles d'avant, et recommencera. */
export function sqlDesRegles(copie: string): string {
  return `
set local app.allow_official_writes = 'on';
create temp table livrees (genre text, systeme text, cle text, ligne jsonb) on commit drop;
copy livrees from stdin;
${propre(copie)}\\.
create index on livrees (genre, systeme, cle);
analyze livrees;

${remplir("rulesets", { id: `('${JSON.stringify(RULESETS)}'::jsonb ->> l.systeme)`, lineage_id: "gen_random_uuid()", created_at: "now()" }, "ruleset", "")}
  and not exists (select 1 from public.rulesets r where r.is_official_base and r.base_system = l.systeme);

-- Une fiche garde son identifiant d'une version à l'autre : des révisions d'entités la citent.
do $$ begin execute (
  select format($f$${remplir("ruleset_entries", { id: "gen_random_uuid()", ruleset_id: "r.id", created_at: "now()", updated_at: "now()" }, "fiche", "join public.rulesets r on r.is_official_base and r.base_system = l.systeme")}
    on conflict (ruleset_id, entry_key) do update set %s$f$, string_agg(format('%1$I = excluded.%1$I', attname), ', '))
  from pg_attribute where attrelid = 'public.ruleset_entries'::regclass and attnum > 0 and not attisdropped and attname not in ('id', 'ruleset_id', 'entry_key', 'created_at')
); end $$;
delete from public.ruleset_entries e using public.rulesets r
  where r.id = e.ruleset_id and r.is_official_base
    and not exists (select 1 from livrees l where l.genre = 'fiche' and l.systeme = r.base_system and l.cle = e.entry_key)
    and not exists (select 1 from public.entity_mechanical_revisions m where m.based_on_ruleset_entry_id = e.id);

delete from public.ruleset_entry_blocks where entry_id in ${DES_OFFICIELLES};
delete from public.ruleset_entry_translations where entry_id in ${DES_OFFICIELLES};
delete from public.ruleset_entry_refs where source_entry_id in ${DES_OFFICIELLES};
${remplir("ruleset_entry_blocks", { id: "gen_random_uuid()", entry_id: "e.id", created_at: "now()", updated_at: "now()" }, "bloc", FICHE)};
${remplir("ruleset_entry_translations", { entry_id: "e.id" }, "traduction", FICHE)};
${remplir("ruleset_entry_refs", { id: "gen_random_uuid()", source_entry_id: "e.id", target_entry_id: "c.id", created_at: "now()" }, "renvoi", `${FICHE} left join public.ruleset_entries c on c.ruleset_id = r.id and c.entry_key = l.ligne ->> 'vers'`)};

delete from poste.regles;
insert into poste.regles (empreinte) values ('${empreinteDesRegles(copie)}');`;
}
