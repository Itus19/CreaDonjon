import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import {
  avecAptitudesNommees,
  clesDesNouvellesAptitudes,
  construireFiche,
  erreursDesAptitudes,
  nouvellesAptitudesDe,
  planDeSurcharge,
  type BlocDeFiche,
  type ErreurDeFiche,
} from "@/src/core/rules/editeurDeFiche";
import { nextSlugCandidate, slugify } from "@/src/core/slug/slug";
import type { BlockType, EntryType } from "@/src/core/schemas/rule-blocks";
import type { ResolvableBlock } from "@/src/core/rules/resolve";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { listOverridesForRuleset, upsertRulesetOverride } from "@/src/server/repos/rules";
import {
  DEFAULT_BLOCK_DISPLAY,
  importRulesetEntries,
  inscrireSousClasseDansSaClasse,
  listEntriesInRulesetChain,
  type ImportRulesetEntryInput,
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

/** Les types de fiche qui citent des aptitudes, et peuvent en écrire de nouvelles avec eux (PR 3, 4 et 7). */
const CITENT_DES_APTITUDES = new Set(["subclass", "species", "class"]);

/**
 * V4-63, PR 3 et 4 — une sous-classe ou une espèce : la clé qu'elle prendra,
 * ses aptitudes (ou traits) nouvelles, écrites comme des fiches `feature`
 * avant elle, et pour une sous-classe sa classe parente (choisie à la
 * création, fixe ensuite). Une lecture de la chaîne.
 */
async function preparerAptitudes(
  supabase: TypedClient,
  rulesetId: string,
  params: { entryKey?: string; entryType: string; name: string; parentClassKey?: string; blocks: readonly BlocDeFiche[] }
): Promise<{ ok: true; cle: string; parent: string | null; blocks: BlocDeFiche[]; aptitudes: ImportRulesetEntryInput[] } | { ok: false; erreurs: ErreurDeFiche[] }> {
  const chaine = await listEntriesInRulesetChain(supabase, rulesetId, "fr");
  const prises = new Set(chaine.map((e) => e.key));
  let cle: string;
  let parent: string | null;
  if (params.entryKey) {
    cle = params.entryKey;
    parent = chaine.find((e) => e.key === params.entryKey)?.parentClassKey ?? null;
  } else {
    parent = params.entryType === "subclass" ? (params.parentClassKey ?? null) : null;
    if (params.entryType === "subclass" && (!parent || !chaine.some((e) => e.key === parent && e.entryType === "class")))
      return { ok: false, erreurs: [{ bloc: null, message: "Choisis la classe de la sous-classe." }] };
    const base = slugify(params.name);
    cle = base;
    for (let essai = 1; prises.has(cle); essai++) cle = nextSlugCandidate(base, essai);
  }
  const nouvelles = nouvellesAptitudesDe(params.blocks);
  // Une sous-classe cite des fiches d'aptitude ; une espèce ou une classe, aussi d'autres règles du SRD (traits, aptitudes remappées).
  const existantes = new Set(chaine.filter((e) => params.entryType !== "subclass" || e.entryType === "feature").map((e) => e.key));
  const erreurs = erreursDesAptitudes(params.blocks, nouvelles, existantes);
  if (erreurs.length > 0) return { ok: false, erreurs };
  const cles = clesDesNouvellesAptitudes(cle, nouvelles, new Set([...prises, cle]));
  // Les aptitudes d'une classe appartiennent à la classe elle-même ; celles d'une sous-classe, à sa classe parente.
  const classeDesAptitudes = params.entryType === "class" ? cle : parent;
  const aptitudes: ImportRulesetEntryInput[] = nouvelles.map((n) => ({
    entry_key: cles.get(n.ref),
    name: n.name.trim(),
    entry_type: "feature",
    ...(classeDesAptitudes ? { parent_class_key: classeDesAptitudes } : {}),
    blocks: [{ block_type: "description", data: { segments: n.text.trim() ? [{ text: n.text.trim() }] : [] } }],
  }));
  return { ok: true, cle, parent, blocks: avecAptitudesNommees(params.blocks, cles), aptitudes };
}

/** V4-63, PR 4 : le don d'origine d'un historique doit être une fiche de la chaîne (la création de personnage le lit par clé). */
async function donDHistoriqueInconnu(supabase: TypedClient, rulesetId: string, blocks: readonly { block_type: string; data: unknown }[]): Promise<string | null> {
  const bg = blocks.find((b) => b.block_type === "background")?.data as { feat?: { key?: string } } | undefined;
  if (!bg) return null;
  const cle = bg.feat?.key?.trim() ?? "";
  if (cle === "") return "Choisis le don d'origine de l'historique.";
  const existe = (await listEntriesInRulesetChain(supabase, rulesetId, "fr")).some((e) => e.key === cle);
  return existe ? null : `Don inconnu dans la variante active : « ${cle} ».`;
}

export async function enregistrerFiche(
  supabase: TypedClient,
  params: { worldId: string; entryKey?: string; entryType: string; name: string; blocks: readonly BlocDeFiche[]; locale?: string; parentClassKey?: string }
): Promise<EnregistrementFiche> {
  const v = await varianteActive(supabase, params.worldId);
  if (!v.ok) return refus(v.reason);

  // Une sous-classe ou une espèce : ses aptitudes nouvelles deviennent des fiches, citées par leur clé.
  let blocks = params.blocks;
  let sousClasse: { cle: string; parent: string | null; aptitudes: ImportRulesetEntryInput[] } | null = null;
  if (CITENT_DES_APTITUDES.has(params.entryType)) {
    const p = await preparerAptitudes(supabase, v.rulesetId, { ...params, name: params.name.trim() });
    if (!p.ok) return refus("invalid", p.erreurs);
    blocks = p.blocks;
    sousClasse = p;
  }

  const construite = construireFiche({ entryType: params.entryType, name: params.name, blocks });
  if (!construite.ok) return refus("invalid", construite.erreurs);
  const fiche = construite.fiche;

  const inconnues = await classesInconnues(supabase, v.rulesetId, fiche.blocks);
  if (inconnues.length > 0) return refus("invalid", [{ bloc: "spell_casting", message: `Classe inconnue dans la variante active : ${inconnues.join(", ")}.` }]);
  const donInconnu = await donDHistoriqueInconnu(supabase, v.rulesetId, fiche.blocks);
  if (donInconnu) return refus("invalid", [{ bloc: "background", message: donInconnu }]);

  let courant = v.rulesetId;

  // Créer. Une sous-classe s'écrit après ses aptitudes, puis s'inscrit dans sa classe.
  if (!params.entryKey) {
    const entrees: ImportRulesetEntryInput[] = sousClasse
      ? [...sousClasse.aptitudes, { ...fiche, entry_key: sousClasse.cle, ...(sousClasse.parent ? { parent_class_key: sousClasse.parent } : {}) }]
      : [fiche];
    const r = await importRulesetEntries(supabase, { rulesetId: courant, entries: entrees });
    if (r.errors.length > 0 || r.imported.length < entrees.length) return refus("invalid", [], r.errors[0]?.message);
    const entryKey = r.imported[r.imported.length - 1]!.entryKey;
    courant = r.rulesetId;
    if (params.entryType === "subclass" && sousClasse?.parent) courant = (await inscrireSousClasseDansSaClasse(supabase, { rulesetId: courant, classKey: sousClasse.parent, subclassKey: entryKey })).rulesetId;
    return { ok: true, entryKey, rulesetId: courant };
  }

  // Les aptitudes nouvelles d'une sous-classe, d'une espèce ou d'une classe déjà écrite : d'abord leurs fiches.
  if (sousClasse && sousClasse.aptitudes.length > 0) {
    const r = await importRulesetEntries(supabase, { rulesetId: courant, entries: sousClasse.aptitudes });
    if (r.errors.length > 0) return refus("invalid", [], r.errors[0]?.message);
    courant = r.rulesetId;
  }

  // Modifier une fiche de la variante : en place, même clé.
  const own = await listOverridesForRuleset(supabase, v.rulesetId, params.entryKey);
  if (estMaison(own)) {
    const r = await replaceHomebrewEntry(supabase, { rulesetId: courant, entryKey: params.entryKey, entry: fiche });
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
  let rulesetId = courant;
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
