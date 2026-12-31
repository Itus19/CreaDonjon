import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  encounterBudget,
  formatChallengeRating,
  generateRandomEncounter,
  parseEncounterBudgetRows,
  type EncounterBudgetBand,
  type EncounterBudgetRow,
} from "@/src/core/rules/encounter";
import type { Rng } from "@/src/core/dice/rng";
import {
  getOfficialBaseRulesetId,
  getRulesetEntryByKey,
  listBlocksForRulesetEntries,
  listBlocksForRulesetEntry,
  listTranslationsForEntries,
} from "@/src/server/repos/rules";
import { champsMonstre } from "@/src/core/rules/champsMonstre";
import { entryNameFrom, listChainEntries } from "@/src/server/services/rules";
import { getCampaign } from "@/src/server/services/campaigns";
import {
  insertCampaignEncounter,
  listCampaignEncounters,
  type CampaignEncounterParticipant,
  type CampaignEncounterRow,
} from "@/src/server/repos/encounters";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * Table "Budget de PX par personnage" du ruleset (V1-E3, specs/outils-mj.md
 * §4.1) — lue depuis l'entree de regle `encounter-budget` (bloc
 * `custom_table`, ecrite par `scripts/write-encounter-budget-2024.ts`).
 * `null` si le ruleset n'a pas cette entree : c'est le cas normal pour le
 * SRD 5.1 (2014), qui ne republie pas cette table dans son contenu sous
 * licence libre — jamais une valeur inventee pour combler ce trou, l'appelant
 * doit afficher "budget non disponible" plutot qu'un chiffre invente.
 */
export async function getEncounterBudgetTable(
  supabase: TypedClient,
  rulesetId: string
): Promise<EncounterBudgetRow[] | null> {
  const entry = await getRulesetEntryByKey(supabase, rulesetId, "encounter-budget");
  if (!entry) return null;

  const blocks = await listBlocksForRulesetEntry(supabase, entry.id);
  const table = blocks.find((b) => b.block_type === "custom_table");
  if (!table) return null;

  const rows = (table.data as unknown as { rows?: Record<string, unknown>[] }).rows ?? [];
  const parsed = parseEncounterBudgetRows(rows);
  return parsed.length > 0 ? parsed : null;
}

export interface EncounterBudgetResolution {
  rows: EncounterBudgetRow[];
  /** `true` si ces lignes viennent du SRD 2024 de reference plutot que du ruleset demande — voir la note ci-dessous. */
  isFallback: boolean;
}

/** Systeme du SRD qui porte la table de budget (V1-E3) — seule edition ou elle est republiee sous licence libre, voir getEncounterBudgetTable. */
const REFERENCE_BUDGET_BASE_SYSTEM = "dnd_srd_52";

/**
 * Table de budget pour UN ruleset, avec repli sur le SRD 2024 de
 * reference si ce ruleset precis ne la porte pas — retour explicite de
 * l'utilisateur : « je veux que cet outil soit disponible dans tous les
 * cas, peu importe le ruleset, même si c'est pour l'utiliser avec le
 * 2014 ». Le 2014 ne republie pas cette table (voir getEncounterBudgetTable),
 * mais les seuils de difficulte par niveau n'ont pas change d'edition a
 * edition au point de rendre le repli absurde — mieux vaut une reference
 * empruntee et signalee comme telle qu'un outil indisponible. `null`
 * seulement si meme le ruleset 2024 officiel est absent de l'installation.
 */
export async function getEncounterBudgetTableForRuleset(
  supabase: TypedClient,
  rulesetId: string
): Promise<EncounterBudgetResolution | null> {
  const own = await getEncounterBudgetTable(supabase, rulesetId);
  if (own) return { rows: own, isFallback: false };

  const referenceRulesetId = await getOfficialBaseRulesetId(supabase, REFERENCE_BUDGET_BASE_SYSTEM);
  if (!referenceRulesetId || referenceRulesetId === rulesetId) return null;

  const fallbackRows = await getEncounterBudgetTable(supabase, referenceRulesetId);
  return fallbackRows ? { rows: fallbackRows, isFallback: true } : null;
}

export interface EncounterMonsterSummary {
  key: string;
  name: string;
  challengeRating: number;
  challengeRatingLabel: string;
  xp: number;
  type: string;
  size: string;
  /** V4-357 : dit si une créature pense, donc si l'on peut lui parler. */
  intelligence?: number;
}

/** AG-1 : un monstre pour l'Initiative, avec ou sans PX (un monstre saisi à la main peut ne pas en avoir). */
export type MonstreInitiative = Omit<EncounterMonsterSummary, "xp"> & { xp: number | null };

/**
 * Catalogue de monstres du ruleset (V1-E3, specs/outils-mj.md §4.2) — pour
 * le panneau de recherche/parcours de l'outil MJ « Générateur de
 * rencontres ». S'appuie sur `listRulesetEntries` (meme pagination que la
 * barre laterale de regles) filtre a `entry_type === "monster"`, jamais de
 * remontee de chaine de ruleset ici : contrairement aux personnages, une
 * rencontre se compose depuis le ruleset assigne au monde directement, pas
 * depuis une variante heritee — cf. AskUserQuestion tranchee par
 * l'utilisateur pour la table `campaign_encounters` (nouvelle table dediee,
 * pas de bloc d'entite).
 */
export async function listMonstersForRuleset(
  supabase: TypedClient,
  rulesetId: string,
  locale: Locale
): Promise<EncounterMonsterSummary[]> {
  // Le budget d'une rencontre se compte en PX : un monstre sans PX n'y entre pas.
  const tous = await listMonstersForInitiative(supabase, rulesetId, locale);
  return tous.filter((m): m is EncounterMonsterSummary => m.xp !== null);
}

/**
 * AG-1 — tous les monstres du ruleset, PX connus ou non, pour la recherche de
 * l'Initiative. Les valeurs viennent de `source_raw` (import SRD) ou, à
 * défaut, du bloc `stat_block` (monstre saisi à la main) : une seule lecture
 * groupée des blocs, pour les seuls monstres qui en ont besoin.
 */
export async function listMonstersForInitiative(
  supabase: TypedClient,
  rulesetId: string,
  locale: Locale
): Promise<MonstreInitiative[]> {
  // Toute la chaîne : une variante hérite des monstres de sa base.
  const monsters = await listChainEntries(supabase, rulesetId, ["monster"]);
  if (monsters.length === 0) return [];

  const sansImport = monsters.filter((e) => champsMonstre(e.source_raw, null) === null).map((e) => e.id);
  const [translations, blocs] = await Promise.all([
    locale !== "en" ? listTranslationsForEntries(supabase, monsters.map((e) => e.id), locale) : Promise.resolve([]),
    listBlocksForRulesetEntries(supabase, sansImport),
  ]);
  const translationByEntryId = new Map<string, string>();
  for (const t of translations) translationByEntryId.set(t.entry_id, t.name);
  const statBlockParEntree = new Map<string, unknown>();
  for (const b of blocs) {
    if (b.block_type === "stat_block" && !statBlockParEntree.has(b.entry_id)) statBlockParEntree.set(b.entry_id, b.data);
  }

  const summaries: MonstreInitiative[] = [];
  for (const entry of monsters) {
    const fields = champsMonstre(entry.source_raw, statBlockParEntree.get(entry.id) ?? null);
    if (!fields) continue;
    summaries.push({
      key: entry.entry_key,
      name: translationByEntryId.get(entry.id) ?? entryNameFrom(entry),
      challengeRating: fields.challengeRating,
      challengeRatingLabel: formatChallengeRating(fields.challengeRating),
      xp: fields.xp,
      type: fields.type,
      size: fields.size,
      ...(fields.intelligence === undefined ? {} : { intelligence: fields.intelligence }),
    });
  }
  return summaries.sort((a, b) => a.challengeRating - b.challengeRating || a.name.localeCompare(b.name, "fr"));
}

/** "Mes combats" (V1-E3) : les rencontres sauvegardees d'une campagne, plus recentes d'abord. */
export async function listSavedEncounters(supabase: TypedClient, campaignId: string): Promise<CampaignEncounterRow[]> {
  return listCampaignEncounters(supabase, campaignId);
}

export async function saveEncounter(
  supabase: TypedClient,
  params: {
    campaignId: string;
    name: string;
    partySize: number;
    partyLevel: number;
    band: EncounterBudgetBand | null;
    participants: CampaignEncounterParticipant[];
    createdBy: string | null;
  }
): Promise<CampaignEncounterRow> {
  return insertCampaignEncounter(supabase, params);
}

export type GenerateEncounterResult =
  | { ok: true; budget: number; participants: CampaignEncounterParticipant[] }
  | { ok: false; reason: "campaign_not_found" | "budget_unavailable" };

/**
 * Solveur aleatoire pour une campagne (V1-E3, specs/outils-mj.md §4.3) :
 * compose le budget cote serveur depuis le ruleset EPINGLE de la campagne
 * (`campaigns.ruleset_id`, pas le ruleset par defaut du monde — une
 * campagne peut jouer une variante), pioche dans son catalogue de
 * monstres via `generateRandomEncounter` (noyau pur), puis reconstitue un
 * instantane pret a afficher/sauvegarder sans aller-retour supplementaire.
 */
export async function generateEncounterForCampaign(
  supabase: TypedClient,
  campaignId: string,
  params: { partySize: number; partyLevel: number; band: EncounterBudgetBand; partyLevels?: number[] },
  locale: Locale,
  rng: Rng
): Promise<GenerateEncounterResult> {
  const campaign = await getCampaign(supabase, campaignId);
  if (!campaign) return { ok: false, reason: "campaign_not_found" };

  const resolution = await getEncounterBudgetTableForRuleset(supabase, campaign.rulesetId);
  if (!resolution) return { ok: false, reason: "budget_unavailable" };

  const levels = params.partyLevels ?? Array<number>(params.partySize).fill(params.partyLevel);
  const budget = encounterBudget(levels, params.band, resolution.rows);
  const monsters = await listMonstersForRuleset(supabase, campaign.rulesetId, locale);
  const monsterByKey = new Map(monsters.map((m) => [m.key, m]));

  const generated = generateRandomEncounter(
    budget,
    monsters.map((m) => ({ entryKey: m.key, xp: m.xp })),
    rng
  );

  const participants: CampaignEncounterParticipant[] = generated.flatMap(({ entryKey, count }) => {
    const monster = monsterByKey.get(entryKey);
    if (!monster) return [];
    return [{ entryKey, name: monster.name, challengeRatingLabel: monster.challengeRatingLabel, xp: monster.xp, count }];
  });

  return { ok: true, budget, participants };
}
