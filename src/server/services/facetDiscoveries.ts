import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { insertFacetDiscoveries, listFacetDiscoveries, listFacetSources, rpcNpcPlayerView } from "@/src/server/repos/entityFacetDiscoveries";
import { isPsycheFacet, vuePsyche, type PsycheDecouverte } from "@/src/core/psyche/psycheDecouverte";
import { souvenirsVusParLui } from "@/src/core/psyche/aveux";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { listAttitudeEvents } from "@/src/server/repos/psyche";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { isFacetKey, parseNpcPlayerView, playerViewOfInventory, playerViewOfStatblock, type PlayerInventoryView, type PlayerStatblockView } from "@/src/core/rules/facets";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { resolveBlockReferences, resolveRuleNames } from "@/src/server/services/referenceChips";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { resolveEquipmentData } from "@/src/server/services/resolvedRuleset";
import { caEstimee, texteCa } from "@/src/core/rules/ficheDecouverte";
import type { ArmorData } from "@/src/core/rules/srdMapping";
import { formatCpFr } from "@/src/i18n/fr";
import type { Locale } from "@/src/i18n/request";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-49 (ADR 0118) — Révèle des facettes d'un PNJ dans une partie : n'écrit
 * que celles qui ne le sont pas déjà, refuse une facette mal formée. Rend
 * celles qui sont nouvelles, pour que le récit puisse les dire.
 */
export async function revealFacets(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; facets: string[]; userId?: string | null; sourceEventId?: string | null }
): Promise<{ revealed: string[] }> {
  const wanted = [...new Set(params.facets)];
  const invalid = wanted.filter((f) => !isFacetKey(f));
  if (invalid.length > 0) throw new Error(`Facettes invalides : ${invalid.join(", ")}`);
  const userId = params.userId ?? null;
  const known = (await listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [params.entityId], userId })).get(params.entityId) ?? new Set<string>();
  const fresh = wanted.filter((f) => !known.has(f));
  await insertFacetDiscoveries(
    supabase,
    fresh.map((facet) => ({ campaignId: params.campaignId, entityId: params.entityId, facet, userId, sourceEventId: params.sourceEventId ?? null }))
  );
  return { revealed: fresh };
}

export interface NpcPlayerView {
  sheet: PlayerStatblockView | null;
  gear: PlayerInventoryView | null;
}

/**
 * V3.2-49 — Ce que la personne qui joue sait de ces PNJ, construit côté
 * serveur à partir des blocs `statblock` et `inventory` et des facettes
 * découvertes. Seule cette vue part vers l'écran, jamais les blocs.
 *
 * Le client doit pouvoir lire les blocs `gm` : c'est le cas en solo (la
 * personne qui joue est propriétaire du monde). En partie à table, une
 * joueuse ne les lit pas : `readNpcDisplayView` passe alors par la fonction
 * `npc_player_view` (V3.2-87), qui rend la vue filtrée en base.
 *
 * Coût : deux lectures groupées (blocs, facettes), quel que soit le nombre de PNJ.
 */
export async function readNpcPlayerViews(
  supabase: TypedClient,
  params: { campaignId: string; entityIds: string[]; userId: string | null }
): Promise<Map<string, NpcPlayerView>> {
  const [blocks, facets] = await Promise.all([
    listBlocksByTypesForEntities(supabase, params.entityIds, ["statblock", "inventory"]),
    listFacetDiscoveries(supabase, params),
  ]);
  const views = new Map<string, NpcPlayerView>();
  for (const id of params.entityIds) {
    const known = facets.get(id) ?? new Set<string>();
    const sheetBlock = blocks.find((b) => b.entity_id === id && b.block_type === "statblock");
    const gearBlock = blocks.find((b) => b.entity_id === id && b.block_type === "inventory");
    const sheet = sheetBlock ? zStatblockBlockData.safeParse(sheetBlock.data) : null;
    const gear = gearBlock ? zInventoryBlockData.safeParse(gearBlock.data) : null;
    views.set(id, {
      sheet: sheet?.success ? playerViewOfStatblock(sheet.data, known) : null,
      gear: gear?.success ? playerViewOfInventory(gear.data, known) : null,
    });
  }
  return views;
}

/** Ce que l'écran du wiki affiche d'un PNJ : seulement ce qui est découvert, avec des noms lisibles. */
export interface NpcDisplayView {
  abilities: PlayerStatblockView["abilities"];
  /**
   * V3.2-62 — La classe d'armure telle que le personnage la connaît : exacte
   * si une attaque ou un jet l'a montrée, sinon estimée d'après l'armure vue
   * (« 18 », « 13 à 15 », « 11 + ? »). Absente quand rien ne permet de la
   * deviner. Les points de vie ne sont jamais montrés.
   */
  acText?: string;
  speed?: string;
  actions: { name: string; text: string }[];
  traits: { name: string; text: string }[];
  items: { id: string; name: string; qty: number }[];
  /** La bourse, en pièces courantes (« 3 po 4 pa »), si elle est découverte. */
  purse?: string;
  /** V3.2-62 — la même, en un mot (« bien garnie »). */
  purseWords?: string;
  /** V3.2-147 — il a été vu lancer un sort ; `spells` : les noms de ceux que le personnage a reconnus (jamais un sort vu sans être reconnu). */
  castsSpells: boolean;
  spells: string[];
  /** V5-46 — ses défenses en mots, reconnues par un savoir ; vide : on sait qu'elle n'en a pas. */
  defenses?: string[];
  hasSheet: boolean;
  hasGear: boolean;
}

/**
 * Le nom français de chaque objet d'un inventaire : son libellé, ou le nom
 * de sa fiche de règle (résolution groupée, une seule lecture). Partagé par
 * la page du wiki (V3.2-51) et le portrait du PNJ (V3.2-54).
 */
export async function nameInventoryItems(
  supabase: TypedClient,
  params: { world: { id: string; slug: string }; locale: Locale; items: readonly { id: string; qty: number; label?: string; ref?: BlockReference; artefact?: { name: string } }[]; rulesetId?: string | null }
): Promise<{ id: string; name: string; qty: number }[]> {
  const refs = params.items.flatMap((i) => (i.ref ? [i.ref] : []));
  const rulesetId = refs.length > 0 ? (params.rulesetId !== undefined ? params.rulesetId : await getWorldDefaultRulesetId(supabase, params.world.id)) : null;
  const chips = refs.length > 0 ? await resolveBlockReferences(supabase, params.world, rulesetId, params.locale, refs) : [];
  let chipIndex = 0;
  return params.items.map((i) => {
    if (!i.ref) return { id: i.id, name: i.artefact?.name ?? i.label ?? "objet", qty: i.qty };
    const chip = chips[chipIndex++];
    // V4-51 : un artefact se dit par son nom, pas par l'objet qu'il est.
    if (i.artefact) return { id: i.id, name: i.artefact.name, qty: i.qty };
    return { id: i.id, name: chip?.name ?? (i.ref.kind === "rule" ? i.ref.key : "objet"), qty: i.qty };
  });
}

/**
 * V3.2-87 — La vue rendue par la base. Une erreur (la migration pas encore
 * appliquée, la base injoignable) ne casse pas la page : elle est journalisée
 * et la page s'affiche sans indices.
 */
async function vueDeLaTable(supabase: TypedClient, params: { campaignId: string; entityId: string }): Promise<NpcPlayerView | null> {
  try {
    return parseNpcPlayerView(await rpcNpcPlayerView(supabase, params));
  } catch (erreur) {
    console.error("Vue des indices à table indisponible", erreur);
    return null;
  }
}

/**
 * V3.2-51 — La vue d'UN PNJ pour la page du wiki solo, avec le nom français
 * des objets de règle. `null` quand le PNJ n'a ni fiche allégée ni équipement.
 *
 * V3.2-87 : `atTable` — une joueuse d'une partie à table ne lit pas les blocs
 * du MJ ; la vue vient alors de la base (`npc_player_view`), déjà filtrée.
 *
 * Coût : les deux lectures de `readNpcPlayerViews` (une seule à table), et une
 * résolution groupée des noms d'objets seulement s'il y a des objets découverts.
 */
export async function readNpcDisplayView(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; userId: string; world: { id: string; slug: string }; locale: Locale; atTable?: boolean }
): Promise<NpcDisplayView | null> {
  const view = params.atTable
    ? await vueDeLaTable(supabase, params)
    : (await readNpcPlayerViews(supabase, { campaignId: params.campaignId, entityIds: [params.entityId], userId: params.userId })).get(params.entityId);
  if (!view || (!view.sheet && !view.gear)) return null;

  const items = view.gear?.items ?? [];
  // L'armure vue : les objets portés, découverts, qui renvoient à une fiche de règle.
  const portes = items.flatMap((i) => (i.equipped && "ref" in i && i.ref.kind === "rule" ? [i.ref.key] : []));
  const rulesetId = items.some((i) => "ref" in i) ? await getWorldDefaultRulesetId(supabase, params.world.id) : null;
  const sortsReconnus = view.sheet?.spells ?? [];
  const rulesetSorts = sortsReconnus.length > 0 ? (rulesetId ?? (await getWorldDefaultRulesetId(supabase, params.world.id))) : null;
  const [named, armures, nomsDesSorts] = await Promise.all([
    nameInventoryItems(supabase, { world: params.world, locale: params.locale, items, rulesetId }),
    armuresVues(supabase, rulesetId, portes),
    rulesetSorts ? resolveRuleNames(supabase, rulesetSorts, params.locale, sortsReconnus) : Promise.resolve(new Map<string, string>()),
  ]);

  const dex = view.sheet?.abilities.dex;
  const acConnue = view.sheet?.ac;
  const acText =
    acConnue !== undefined || armures.length > 0
      ? texteCa(caEstimee({ armures, acConnue, ...(dex !== undefined ? { dexMod: Math.floor((dex - 10) / 2) } : {}) }))
      : undefined;

  const currency = view.gear?.currency;
  return {
    abilities: view.sheet?.abilities ?? {},
    ...(acText !== undefined ? { acText } : {}),
    ...(view.sheet?.speed !== undefined ? { speed: view.sheet.speed } : {}),
    actions: view.sheet?.actions ?? [],
    traits: view.sheet?.traits ?? [],
    items: named,
    ...(currency ? { purse: formatCpFr(currency.pp * 1000 + currency.gp * 100 + currency.ep * 50 + currency.sp * 10 + currency.cp) } : {}),
    ...(view.gear?.purseWords ? { purseWords: view.gear.purseWords } : {}),
    castsSpells: view.sheet?.magic === true,
    spells: sortsReconnus.map((k) => nomsDesSorts.get(k) ?? k),
    ...(view.sheet?.defenses ? { defenses: view.sheet.defenses } : {}),
    hasSheet: view.sheet !== null,
    hasGear: view.gear !== null,
  };
}

/** V3.2-62 — Les données d'armure des objets portés et vus (une lecture groupée, aucune sans armure). */
async function armuresVues(supabase: TypedClient, rulesetId: string | null, keys: string[]): Promise<ArmorData[]> {
  if (!rulesetId || keys.length === 0) return [];
  const { armor } = await resolveEquipmentData(supabase, rulesetId, keys);
  return keys.flatMap((k) => (armor[k] ? [armor[k]] : []));
}

/** V3.2-63 — « comment tu le sais », d'après le tour qui a fait découvrir la facette. */
function sourceLisible(kind: string | null, what: string | null): string | null {
  if (what) return `Jet réussi : ${what}`;
  if (kind === "narration") return "Remarqué pendant le récit";
  return null;
}

/**
 * V3.2-63 (ADR 0120 §7) — La psyché d'UN PNJ que le personnage a découverte,
 * pour son volet et sa page du wiki solo : tempérament, convictions,
 * aspirations, lignes et limites, façon de parler, chacun avec « comment tu
 * le sais ». Seules les facettes découvertes partent (règle 5) ; ce que la
 * page montre déjà par sa visibilité reste rendu par ses propres blocs.
 *
 * En solo seulement : la personne qui joue, propriétaire du monde, lit les
 * blocs `personality` et `worldview` du MJ. `null` quand rien n'est découvert.
 *
 * Coût : une lecture des facettes avec leur tour ; une des deux blocs
 * seulement si une facette de psyché est connue.
 */
export async function readNpcPsycheView(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; userId: string }
): Promise<PsycheDecouverte | null> {
  // V3.2-154 : ses souvenirs envers le personnage, en même temps que les facettes.
  const [toutes, souvenirs] = await Promise.all([listFacetSources(supabase, params), souvenirsEnversLePj(supabase, params)]);
  const lignes = toutes.filter((l) => isPsycheFacet(l.facet));
  if (lignes.length === 0 && souvenirs.length === 0) return null;
  const blocks = lignes.length > 0 ? await listBlocksByTypesForEntities(supabase, [params.entityId], ["personality", "worldview"]) : [];
  const pers = blocks.find((b) => b.block_type === "personality");
  const vision = blocks.find((b) => b.block_type === "worldview");
  const personality = pers ? zPersonalityBlockData.safeParse(pers.data) : null;
  const worldview = vision ? zWorldviewBlockData.safeParse(vision.data) : null;
  const sources = new Map<string, string>();
  for (const l of lignes) {
    const lisible = sourceLisible(l.kind, l.what);
    if (lisible && !sources.has(l.facet)) sources.set(l.facet, lisible);
  }
  return vuePsyche({
    personality: personality?.success ? personality.data : null,
    worldview: worldview?.success ? worldview.data : null,
    known: new Set(lignes.map((l) => l.facet)),
    blocsVisibles: false,
    sources,
    souvenirs,
  });
}

/**
 * V3.2-154 — « Ce qui a changé son attitude » : les 20 derniers souvenirs du
 * PNJ envers le personnage de CE lecteur, filtrés par `souvenirsVusParLui`
 * (seulement ceux qu'un geste du personnage fait devant lui a écrits).
 * Coût : le personnage du lecteur, puis le journal de la paire (deux lectures).
 */
async function souvenirsEnversLePj(supabase: TypedClient, params: { campaignId: string; entityId: string; userId: string }) {
  const pj = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
  if (!pj || pj === params.entityId) return [];
  return souvenirsVusParLui(await listAttitudeEvents(supabase, { campaignId: params.campaignId, sourceEntityId: params.entityId, targetEntityId: pj }));
}
