import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { construireFiche, planDeSurcharge, type BlocDeFiche, type ErreurDeFiche } from "@/src/core/rules/editeurDeFiche";
import type { BlockType, EntryType } from "@/src/core/schemas/rule-blocks";
import type { ResolvableBlock } from "@/src/core/rules/resolve";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { listOverridesForRuleset, upsertRulesetOverride } from "@/src/server/repos/rules";
import {
  DEFAULT_BLOCK_DISPLAY,
  importRulesetEntries,
  listEntriesInRulesetChain,
  replaceHomebrewEntry,
  resolveEntryBlocksInRuleset,
  walkRulesetChain,
} from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-63 — l'éditeur de fiche unique, côté serveur (`specs/editeur-de-fiche.md`
 * §4.3). Une lecture et une écriture, les mêmes pour toutes les familles :
 *
 * - `lireFichePourEditeur` rend les blocs tels que le moteur les lit, dans la
 *   variante active, la traduction de la personne posée sur la base avant les
 *   surcharges (comme la page de la fiche) ;
 * - `enregistrerFiche` crée une fiche dans la variante active, réécrit une
 *   fiche maison en place, ou surcharge bloc par bloc une fiche héritée.
 *
 * Jamais dans une base officielle (règle 18) : refusé ici d'abord, puis par la
 * RPC `upsert_ruleset_override` elle-même.
 *
 * Coût (docs/QUOTAS.md) : la lecture fait monde + chaîne + une résolution de
 * fiche (≈ 6 requêtes), au clic « Modifier » seulement ; l'écriture ≈ 8 à 12
 * (une upsert par bloc changé). Aucun sondage.
 */

export interface FichePourEditeur {
  entryKey: string;
  entryType: EntryType;
  name: string;
  blocks: BlocDeFiche[];
  /** `maison` : la fiche vit dans la variante active (créée ici ou version maison) ; `heritee` : elle vient d'un parent, on la surcharge bloc par bloc. */
  origine: "maison" | "heritee";
}

export type LectureFiche = { ok: true; fiche: FichePourEditeur } | { ok: false; reason: "no_variant" | "not_found" };

async function varianteActive(supabase: TypedClient, worldId: string): Promise<{ ok: true; rulesetId: string; parentId: string | null } | { ok: false; reason: "no_variant" | "not_found" }> {
  const rulesetId = await getWorldDefaultRulesetId(supabase, worldId);
  if (!rulesetId) return { ok: false, reason: "not_found" };
  const chain = await walkRulesetChain(supabase, rulesetId);
  if (chain[0]?.isOfficialBase ?? true) return { ok: false, reason: "no_variant" };
  return { ok: true, rulesetId, parentId: chain[1]?.rulesetId ?? null };
}

function estMaison(own: readonly { action: string }[]): boolean {
  return own.some((r) => r.action === "add_entry" || r.action === "replace_entry");
}

export async function lireFichePourEditeur(supabase: TypedClient, params: { worldId: string; entryKey: string; locale?: string }): Promise<LectureFiche> {
  const v = await varianteActive(supabase, params.worldId);
  if (!v.ok) return v;
  const [resolue, own] = await Promise.all([
    resolveEntryBlocksInRuleset(supabase, v.rulesetId, params.entryKey, params.locale),
    listOverridesForRuleset(supabase, v.rulesetId, params.entryKey),
  ]);
  if (!resolue || resolue.name === null) return { ok: false, reason: "not_found" };
  return {
    ok: true,
    fiche: {
      entryKey: params.entryKey,
      entryType: resolue.entryType,
      name: resolue.name,
      blocks: [...resolue.blocksByType].map(([block_type, data]) => ({ block_type, data })),
      origine: estMaison(own) ? "maison" : "heritee",
    },
  };
}

export type EnregistrementFiche =
  | { ok: true; entryKey: string; rulesetId: string }
  | { ok: false; reason: "no_variant" | "not_found" | "invalid" | "type_mismatch"; message: string; erreurs: ErreurDeFiche[] };

const MESSAGES = {
  no_variant: "Choisis d'abord une variante (« Règles actives ») : une règle officielle ne se modifie jamais.",
  not_found: "Fiche introuvable dans la variante active.",
  invalid: "La fiche n'est pas valide.",
  type_mismatch: "Le type d'une fiche existante ne change pas.",
} as const;

function refus(reason: keyof typeof MESSAGES, erreurs: ErreurDeFiche[] = [], message?: string): EnregistrementFiche {
  return { ok: false, reason, message: message ?? erreurs[0]?.message ?? MESSAGES[reason], erreurs };
}

/** Les classes d'un sort doivent exister dans la chaîne : la création de personnage les lit par clé. */
async function classesInconnues(supabase: TypedClient, rulesetId: string, blocks: readonly { block_type: string; data: unknown }[]): Promise<string[]> {
  const sc = blocks.find((b) => b.block_type === "spell_casting")?.data as { classes?: string[] } | undefined;
  const cles = sc?.classes ?? [];
  if (cles.length === 0) return [];
  const classes = new Set((await listEntriesInRulesetChain(supabase, rulesetId, "fr")).filter((e) => e.entryType === "class").map((e) => e.key));
  return cles.filter((k) => !classes.has(k));
}

export async function enregistrerFiche(
  supabase: TypedClient,
  params: { worldId: string; entryKey?: string; entryType: string; name: string; blocks: readonly BlocDeFiche[]; locale?: string }
): Promise<EnregistrementFiche> {
  const construite = construireFiche({ entryType: params.entryType, name: params.name, blocks: params.blocks });
  if (!construite.ok) return refus("invalid", construite.erreurs);
  const fiche = construite.fiche;

  const v = await varianteActive(supabase, params.worldId);
  if (!v.ok) return refus(v.reason);

  const inconnues = await classesInconnues(supabase, v.rulesetId, fiche.blocks);
  if (inconnues.length > 0) return refus("invalid", [{ bloc: "spell_casting", message: `Classe inconnue dans la variante active : ${inconnues.join(", ")}.` }]);

  // Créer.
  if (!params.entryKey) {
    const r = await importRulesetEntries(supabase, { rulesetId: v.rulesetId, entries: [fiche] });
    if (r.errors.length > 0 || r.imported.length === 0) return refus("invalid", [], r.errors[0]?.message);
    return { ok: true, entryKey: r.imported[0].entryKey, rulesetId: r.rulesetId };
  }

  // Modifier une fiche de la variante : en place, même clé.
  const own = await listOverridesForRuleset(supabase, v.rulesetId, params.entryKey);
  if (estMaison(own)) {
    const r = await replaceHomebrewEntry(supabase, { rulesetId: v.rulesetId, entryKey: params.entryKey, entry: fiche });
    if (!r.ok) return refus(r.reason, [], r.message);
    return r;
  }

  // Modifier une fiche héritée : une surcharge par bloc qui change.
  if (!v.parentId) return refus("not_found");
  // Comparé dans la langue où on l'a lu : un bloc traduit et inchangé ne s'écrit pas en surcharge.
  const dessous = await resolveEntryBlocksInRuleset(supabase, v.parentId, params.entryKey, params.locale);
  if (!dessous || dessous.name === null) return refus("not_found");
  if (dessous.entryType !== fiche.entry_type) return refus("type_mismatch");

  const propres = new Set(own.filter((r) => r.block_type && r.action !== "disable_entry").map((r) => r.block_type as string));
  const ordre = new Map(fiche.blocks.map((b, i) => [b.block_type, (i + 1) * 100]));
  let rulesetId = v.rulesetId;
  for (const pas of planDeSurcharge({ dessous: dessous.blocksByType, propres, blocs: fiche.blocks })) {
    const t = pas.blockType as BlockType;
    const payload: ResolvableBlock | Record<string, never> =
      pas.action === "remove_block" ? {} : { block_type: t, display: DEFAULT_BLOCK_DISPLAY[t], data: pas.data, display_order: ordre.get(t) ?? 9000 };
    rulesetId = await upsertRulesetOverride(supabase, {
      rulesetId,
      entryKey: params.entryKey,
      blockType: t,
      action: pas.action,
      payload: payload as unknown as Json,
      patch: null,
      note: "Éditeur de fiche",
    });
  }
  return { ok: true, entryKey: params.entryKey, rulesetId };
}
