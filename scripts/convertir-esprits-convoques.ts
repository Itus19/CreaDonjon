// V4-121 : rend jouables les esprits convoqués saisis en texte (règles
// personnelles importées par V4-53) et les sorts qui les appellent.
//   1. Chaque fiche de créature d'un ruleset non officiel dont le tableau de
//      champs (`custom_table`) nomme le sort qui la convoque (`summoned_by`)
//      reçoit un bloc `stat_block` avec son profil en formules et ses
//      variantes (`espritDuTexte`), et ses actions reçoivent les dés de leurs
//      attaques.
//   2. Le sort cité reçoit une activation : convoquer l'esprit (une variante
//      d'activation par variante de l'esprit), tenu par la concentration et
//      pour la durée de sa fiche.
// Les rulesets officiels ne sont jamais touchés (règle 18). Aucun texte de
// règle dans ce fichier ni dans sa sortie : clés, nombres de variantes et
// erreurs de lecture seulement (le texte reste en base, décision du
// 9 décembre 2026).
//
// Consommation (docs/QUOTAS.md) : une lecture des rulesets non officiels, une
// des fiches de créature par ruleset, une des blocs par lot ; avec --write,
// au plus trois écritures par esprit (une quinzaine d'esprits aujourd'hui).
// Relançable : un bloc déjà identique n'est pas réécrit.
//
// À blanc par défaut ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-esprits-convoques.ts [--write]

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { espritDuTexte, type EntreeTexte } from "../src/core/rules/espritDuTexte";
import { zActionsBlockData, zStatBlockBlockData } from "../src/core/schemas/rule-blocks";
import { zActivationBlockData } from "../src/core/schemas/rule-blocks/playable";

type Ligne = { id: string; entry_id: string; block_type: string; schema_version: number; data: unknown };
const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** Les champs d'un `custom_table` à deux colonnes (`field`, `value`). */
function champsDe(data: unknown): Record<string, string> {
  if (!estObjet(data) || !Array.isArray(data.rows)) return {};
  return Object.fromEntries(
    data.rows.flatMap((r: unknown) => (estObjet(r) && typeof r.field === "string" && typeof r.value === "string" ? [[r.field, r.value]] : []))
  );
}

/** Les entrées d'un bloc `traits` ou `actions` ; à défaut, la liste du tableau (« Nom : texte »). */
function entrees(bloc: Ligne | undefined, cle: "traits" | "actions", repli: string | undefined): EntreeTexte[] {
  const liste = bloc && estObjet(bloc.data) && Array.isArray(bloc.data[cle]) ? (bloc.data[cle] as unknown[]) : null;
  if (liste) return liste.flatMap((e) => (estObjet(e) && typeof e.name === "string" && typeof e.description === "string" ? [{ name: e.name, description: e.description }] : []));
  try {
    const x: unknown = JSON.parse(repli ?? "[]");
    return Array.isArray(x)
      ? x.flatMap((s) => {
          if (typeof s !== "string") return [];
          const i = s.indexOf(" : ");
          return i > 0 ? [{ name: s.slice(0, i), description: s.slice(i + 3) }] : [];
        })
      : [];
  } catch {
    // catch-attendu : un champ illisible ne donne aucune entrée ; la fiche est alors signalée plus bas si la CA ou les PV manquent.
    return [];
  }
}

/** Le JSON aux clés triées : la base (jsonb) ne garde pas l'ordre des clés, la comparaison ne doit pas en dépendre. */
function canonique(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) => (estObjet(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
}

async function ecrireBloc(supabase: SupabaseClient, ecrire: boolean, entryId: string, existant: Ligne | undefined, blockType: string, data: unknown): Promise<boolean> {
  if (existant && canonique(existant.data) === canonique(data)) return false;
  if (!ecrire) return true;
  const { error } = existant
    ? await supabase.from("ruleset_entry_blocks").update({ data }).eq("id", existant.id)
    : await supabase.from("ruleset_entry_blocks").insert({ entry_id: entryId, block_type: blockType, schema_version: 1, data });
  if (error) throw new Error(`${blockType} : ${error.message}`);
  return true;
}

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  const refus: string[] = [];
  let changes = 0;

  const { data: rulesets, error: e0 } = await supabase.from("rulesets").select("id, name").eq("is_official_base", false);
  if (e0) throw new Error(e0.message);
  for (const rs of rulesets ?? []) {
    const { data: fiches, error: e1 } = await supabase.from("ruleset_entries").select("id, entry_key, entry_type").eq("ruleset_id", rs.id).in("entry_type", ["monster", "spell"]);
    if (e1) throw new Error(e1.message);
    const monstres = (fiches ?? []).filter((f) => f.entry_type === "monster");
    if (monstres.length === 0) continue;
    const lignes: Ligne[] = [];
    for (let i = 0; i < monstres.length; i += 200) {
      const { data, error } = await supabase.from("ruleset_entry_blocks").select("id, entry_id, block_type, schema_version, data").in("entry_id", monstres.slice(i, i + 200).map((m) => m.id));
      if (error) throw new Error(error.message);
      lignes.push(...((data ?? []) as Ligne[]));
    }
    for (const m of monstres) {
      const siens = lignes.filter((l) => l.entry_id === m.id);
      const champs = champsDe(siens.find((l) => l.block_type === "custom_table")?.data);
      const sort = champs.summoned_by;
      if (!sort) continue;
      const blocActions = siens.find((l) => l.block_type === "actions");
      const lu = espritDuTexte(champs, { traits: entrees(siens.find((l) => l.block_type === "traits"), "traits", champs.traits), actions: entrees(blocActions, "actions", champs.actions) });
      if (!lu.ok) {
        refus.push(`${rs.name} / ${m.entry_key} : ${lu.erreurs.join(" ; ")}`);
        continue;
      }
      const stat = zStatBlockBlockData.safeParse(lu.statBlock);
      const actions = zActionsBlockData.safeParse({ actions: lu.actions });
      if (!stat.success || !actions.success) {
        refus.push(`${rs.name} / ${m.entry_key} : bloc invalide (${[...(stat.error?.issues ?? []), ...(actions.error?.issues ?? [])].map((x) => x.path.join(".")).join(", ")})`);
        continue;
      }
      const variantes = stat.data.profile_formulas?.variants ?? [];
      const attaques = actions.data.actions.filter((a) => a.damage).length;
      console.log(`  ${rs.name} / ${m.entry_key} : niveau ${stat.data.profile_formulas?.base_level}, ${variantes.length} variante(s), ${attaques} attaque(s) chiffrée(s)`);
      if (await ecrireBloc(supabase, ecrire, m.id, siens.find((l) => l.block_type === "stat_block"), "stat_block", stat.data)) changes++;
      if (await ecrireBloc(supabase, ecrire, m.id, blocActions, "actions", actions.data)) changes++;

      // 2. Le sort qui l'appelle.
      const fiche = (fiches ?? []).find((f) => f.entry_type === "spell" && f.entry_key === sort);
      if (!fiche) {
        refus.push(`${rs.name} / ${m.entry_key} : le sort « ${sort} » n'est pas dans ce ruleset`);
        continue;
      }
      const { data: blocsSort, error: e2 } = await supabase.from("ruleset_entry_blocks").select("id, entry_id, block_type, schema_version, data").eq("entry_id", fiche.id);
      if (e2) throw new Error(e2.message);
      const casting = (blocsSort ?? []).find((b) => b.block_type === "spell_casting")?.data;
      const niveau = estObjet(casting) && typeof casting.level === "number" ? casting.level : stat.data.profile_formulas!.base_level;
      const concentration = estObjet(casting) && casting.concentration === true;
      const duree = estObjet(casting) && estObjet(casting.duration) ? casting.duration : null;
      const nom = champs.name ?? m.entry_key;
      const effetDurable = `${sort}-esprit`;
      const effets = (variant?: string) => [
        { action: "summon", who: "self", creature: m.entry_key, ...(variant ? { variant } : {}) },
        ...(concentration || duree ? [{ action: "apply_effect", who: "self", effect: effetDurable }] : []),
      ];
      const activation = zActivationBlockData.safeParse({
        activations: [
          {
            id: sort,
            label: { fr: nom },
            cost: { action: "magic", resources: [], slot: { level: niveau } },
            targets: { kind: "self" },
            effects: variantes.length > 0 ? [] : effets(),
            variants: variantes.length > 0 ? variantes.map((v) => ({ id: v.id, label: { fr: v.label }, effects: effets(v.id) })) : null,
          },
        ],
        durable_effects:
          concentration || duree
            ? [{ id: effetDurable, label: { fr: `${nom} convoqué` }, conditions: [], modifiers: [], duration: duree ?? { unit: "hour", amount: 1 }, concentration, ends_on: [], token: null }]
            : [],
      });
      if (!activation.success) {
        refus.push(`${rs.name} / ${sort} : activation invalide (${activation.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join(", ")})`);
        continue;
      }
      if (await ecrireBloc(supabase, ecrire, fiche.id, (blocsSort ?? []).find((b) => b.block_type === "activation") as Ligne | undefined, "activation", activation.data)) changes++;
    }
  }
  console.log(`\n${changes} bloc(s) ${ecrire ? "écrit(s)" : "à écrire"}.`);
  if (refus.length > 0) console.log(`Refusés (${refus.length}) :\n  ${refus.join("\n  ")}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
