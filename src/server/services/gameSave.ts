import "server-only";
import { oublierLesPartiesLues } from "@/lib/supabase/cote";
import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import {
  GAME_SAVE_FORMAT_VERSION,
  compareSaves,
  copySaveAsNewGame,
  emptySaveTables,
  journalOrder,
  missingEntityReferences,
  readGameSave,
  rebaseGameSave,
  saveVersion,
  zGameSave,
  type GameSave,
  type SaveRow,
} from "@/src/core/saves/gameSave";
import { validateBlockData, BLOCK_TYPES, type BlockType } from "@/src/core/schemas/blocks/registry";
import { getOfficialBaseRulesetId } from "@/src/server/repos/rules";
import { GAME_SAVE_TABLES } from "@/src/core/saves/tables";
import { getCampaignById } from "@/src/server/repos/campaigns";
import {
  countOpenRollWindows,
  listExistingRulesetEntryIds,
  listJournalForGame,
  listRulesetsForSave,
  listSaveRows,
  listVisibleRulesetIds,
  replaceGameFromSave,
} from "@/src/server/repos/gameSave";
import { getWorldOwnerId } from "@/src/server/repos/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-238 (ADR 0140) — enregistrer une partie solo dans un fichier.
 *
 * Le fichier contient ce que seul le MJ sait : il n'est ouvert qu'au
 * propriétaire du monde de la partie (vérifié ici, et par la RLS de chaque
 * lecture). Il ne s'écrit rien : la partie continue pendant l'export.
 *
 * Coût (docs/QUOTAS.md) : une lecture par table du fichier (44), plus une
 * par tranche de 1 000 lignes au-delà de la première, plus trois (droit,
 * rulesets, fenêtres de jet). Un export se lance à la demande, jamais en
 * boucle.
 */

export class GameSaveRefusal extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409
  ) {
    super(message);
  }
}

/** Le nom de la machine qui écrit le fichier : « en ligne » pour l'app hébergée, le nom de l'ordinateur sinon. */
function nomDeLaMachine(): string {
  if (process.env.VERCEL) return "en ligne";
  return (hostname() || "cet ordinateur").slice(0, 100);
}

export interface ExportGameSaveResult {
  save: GameSave;
  warnings: string[];
}

export async function exportGameSave(supabase: TypedClient, params: { gameId: string; userId: string }): Promise<ExportGameSaveResult> {
  const campagne = await getCampaignById(supabase, params.gameId);
  // « Refusé » avant « introuvable » (docs/SECURITE.md §2) : une partie qu'on ne voit pas est refusée de la même façon.
  const proprietaire = campagne ? await getWorldOwnerId(supabase, campagne.world_id) : null;
  if (!campagne || proprietaire !== params.userId) {
    throw new GameSaveRefusal("Seule la personne qui possède la partie peut l'enregistrer.", 403);
  }
  if (campagne.mode !== "solo") {
    throw new GameSaveRefusal("Seule une partie solo s'enregistre dans un fichier : la table avec MJ reste en ligne.", 409);
  }

  const scope = { worldId: campagne.world_id, gameId: campagne.id };
  const tables = emptySaveTables();
  for (const t of GAME_SAVE_TABLES) {
    tables[t.name] = await listSaveRows(supabase, t.name, scope);
  }

  // La version dont la partie part voyage dans l'en-tête, pas dans les réglages :
  // deux exports du même état donnent les mêmes lignes, quelle que soit la base. La marque de descente (V5-74) ne parle que de cette base.
  const partie = tables.campaigns[0]!;
  const reglages = partie.table_settings !== null && typeof partie.table_settings === "object" && !Array.isArray(partie.table_settings) ? partie.table_settings : {};
  partie.table_settings = Object.fromEntries(Object.entries(reglages).filter(([cle]) => cle !== "save_base" && cle !== "descendue"));
  const basedOn = parseTableSettings(reglages).save_base;

  const rulesetIds = [...new Set([tables.worlds[0]?.default_ruleset_id, partie.ruleset_id].filter((id): id is string => typeof id === "string"))];
  const rulesets = await listRulesetsForSave(supabase, rulesetIds);
  if (rulesets.length !== rulesetIds.length) throw new Error("Un ruleset de la partie est introuvable : impossible de la nommer dans le fichier.");

  const eventIds = journalOrder(tables.sessions, tables.session_events);
  const save: GameSave = {
    header: {
      formatVersion: GAME_SAVE_FORMAT_VERSION,
      gameId: campagne.id,
      worldId: campagne.world_id,
      gameName: String(partie.name ?? ""),
      turn: tables.session_events.filter((e: SaveRow) => e.kind === "player_action").length,
      head: eventIds.at(-1) ?? null,
      basedOn,
      savedAt: new Date().toISOString(),
      machine: nomDeLaMachine(),
      rulesets,
    },
    tables,
  };

  // Le fichier passe son propre schéma avant de sortir : une colonne nouvelle oubliée se voit ici, pas à la reprise.
  const verifie = zGameSave.safeParse(save);
  if (!verifie.success) throw new Error(`Sauvegarde incohérente : ${verifie.error.issues[0]?.message ?? "format inattendu"}.`);

  const warnings: string[] = [];
  const fenetres = await countOpenRollWindows(supabase, campagne.id);
  if (fenetres > 0) {
    warnings.push("Un jet attendait une réponse : il n'est pas dans le fichier. Reprise depuis ce fichier, il faudra rejouer ce tour.");
  }
  if (tables.assets.length > 0) {
    warnings.push(`Le fichier cite ${tables.assets.length} image(s) sans les contenir : elles restent dans cette base.`);
  }
  return { save, warnings };
}

/** Le nom du fichier proposé au téléchargement : la partie, le tour, la date. */
export function gameSaveFilename(save: GameSave): string {
  const nom =
    save.header.gameName
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "partie";
  return `${nom}-tour-${save.header.turn}-${save.header.savedAt.slice(0, 10)}.sauvegarde.json`;
}

/** Où en est une version, pour que l'écran dise les deux côtés : le tour, et la date de son dernier événement (`null` : aucun tour joué). */
export interface SaveVersionInfo {
  turn: number;
  date: string | null;
}

/** Le verdict d'une comparaison : rien n'a changé, et l'écran sait quoi dire des deux côtés. */
export interface ImportVerdict {
  gameId: string;
  fichier: SaveVersionInfo;
  ici: SaveVersionInfo;
}

export type ImportGameSaveResult =
  /** La partie de ce fichier est maintenant celle de cette base. */
  | { status: "reprise"; gameId: string }
  /** V3.2-240, « garder les deux » : le fichier est devenu une seconde partie ; `gameId` est la nouvelle. */
  | { status: "copie"; gameId: string; worldSlug: string; /** Où ranger chaque image de la copie : les siennes ont d'autres chemins. */ images: { de: string; vers: string }[] }
  /** La partie de cette base est déjà à cette version : rien n'a changé. */
  | ({ status: "identiques" } & ImportVerdict)
  /** La partie de cette base est plus avancée que le fichier : rien n'a changé. */
  | ({ status: "plus_ancienne" } & ImportVerdict)
  /** Les deux ont avancé chacune de leur côté : rien n'a changé, l'écran demande (V3.2-240). */
  | ({ status: "divergentes" } & ImportVerdict);

/**
 * Ce que la personne a décidé quand le verdict était « divergentes » :
 * `fichier` remplace la partie d'ici par celle du fichier, `copie` garde les
 * deux (le fichier devient une partie à part). Sans choix, on compare.
 */
export type ImportGameSaveChoice = "fichier" | "copie";

/**
 * V3.2-239 (ADR 0140) — reprendre une partie solo depuis un fichier.
 *
 * Le fichier est lu (toutes versions du format), ses blocs validés un à un,
 * ses fiches citées vérifiées. Si la partie existe déjà dans cette base, elle
 * n'est remplacée que si le fichier est plus récent (`compareSaves`, journal
 * contre journal : la réponse est exacte) ; plus ancien, identique ou
 * divergent, rien ne change. Puis le fichier est recalé sur cette base
 * (comptes, rulesets) et écrit d'un bloc par `import_game_save` : un refus
 * au milieu ne laisse rien derrière lui.
 *
 * Coût (docs/QUOTAS.md) : quatre à six lectures (partie, propriétaire,
 * journal, rulesets, règles d'origine), puis une seule écriture (la
 * fonction), quelle que soit la taille de la partie.
 */
export async function importGameSave(
  supabase: TypedClient,
  params: { userId: string; raw: unknown; choice?: ImportGameSaveChoice; /** Appelé quand une partie d'ici va être remplacée, avant d'écrire ; un échec arrête tout. */ avantDeRemplacer?: () => Promise<void> }
): Promise<ImportGameSaveResult> {
  let save: GameSave;
  try {
    save = readGameSave(params.raw);
  } catch (error) {
    throw new GameSaveRefusal(error instanceof Error ? error.message : "Sauvegarde illisible.", 400);
  }
  if (save.tables.campaigns[0]!.mode !== "solo") {
    throw new GameSaveRefusal("Seule une partie solo se reprend depuis un fichier.", 400);
  }

  for (const bloc of save.tables.blocks) {
    const type = bloc.block_type as BlockType;
    try {
      if (!BLOCK_TYPES.includes(type)) throw new Error(`type de bloc inconnu « ${String(bloc.block_type)} »`);
      validateBlockData(type, bloc.data);
    } catch (error) {
      const fiche = save.tables.entities.find((e) => e.id === bloc.entity_id);
      throw new GameSaveRefusal(
        `Un bloc de la fiche « ${String(fiche?.name ?? "?")} » est invalide (${error instanceof Error ? error.message.slice(0, 200) : "contenu inattendu"}) : rien n'a été repris.`,
        400
      );
    }
  }
  const fautes = missingEntityReferences(save);
  if (fautes.length > 0) {
    throw new GameSaveRefusal(`La sauvegarde cite des fiches qu'elle ne contient pas (${fautes.join(", ")}) : rien n'a été repris.`, 400);
  }

  // « Garder les deux » : une partie neuve, avec ses propres identifiants ; plus rien à comparer.
  const copie = params.choice === "copie";
  const origine = save.tables.assets;
  if (copie) save = copySaveAsNewGame(save, randomUUID);
  const { gameId, worldId } = save.header;

  // La partie existe-t-elle déjà ici ? « Refusé » avant tout le reste si elle est à quelqu'un d'autre.
  const existante = copie ? null : await getCampaignById(supabase, gameId);
  if (existante) {
    const proprietaire = await getWorldOwnerId(supabase, existante.world_id);
    if (proprietaire !== params.userId || existante.world_id !== worldId) {
      throw new GameSaveRefusal("Cette partie existe déjà dans cette base et appartient à un autre compte.", 403);
    }
    const journal = await listJournalForGame(supabase, gameId);
    const eventIds = journalOrder(journal.sessions, journal.events);
    const ici = { gameId, turn: journal.events.filter((e) => e.kind === "player_action").length, head: eventIds.at(-1) ?? null, basedOn: null, eventIds };
    const verdict = compareSaves(saveVersion(save), ici);
    // « Garder le fichier » : la personne a vu les deux versions et choisit celle du fichier, quel que soit le verdict.
    if (params.choice !== "fichier" && verdict !== "a_plus_recente") {
      const dates = journal.events.map((e) => e.created_at).filter((d): d is string => typeof d === "string");
      const rapport: ImportVerdict = {
        gameId,
        fichier: { turn: save.header.turn, date: save.header.savedAt },
        ici: { turn: ici.turn, date: dates.length > 0 ? dates.reduce((a, b) => (a > b ? a : b)) : null },
      };
      if (verdict === "identiques") return { status: "identiques", ...rapport };
      if (verdict === "b_plus_recente") return { status: "plus_ancienne", ...rapport };
      return { status: "divergentes", ...rapport };
    }
  }

  // Les rulesets nommés : le même ici, ou la base officielle du même système ; sinon la partie serait injouable.
  const visibles = await listVisibleRulesetIds(
    supabase,
    save.header.rulesets.map((r) => r.id)
  );
  const rulesetIds = new Map<string, string>();
  for (const r of save.header.rulesets) {
    if (visibles.has(r.id)) {
      rulesetIds.set(r.id, r.id);
      continue;
    }
    const officiel = r.isOfficialBase ? await getOfficialBaseRulesetId(supabase, r.baseSystem) : null;
    if (!officiel) {
      throw new GameSaveRefusal(`Le ruleset « ${r.name} » de cette partie manque dans cette base : saisissez-le avant de reprendre la partie.`, 409);
    }
    rulesetIds.set(r.id, officiel);
  }
  const reglesCitees = [
    ...new Set(save.tables.entity_mechanical_revisions.map((r) => r.based_on_ruleset_entry_id).filter((id): id is string => typeof id === "string")),
  ];
  const knownRulesetEntryIds = await listExistingRulesetEntryIds(supabase, reglesCitees);

  const tables = rebaseGameSave(save, { userId: params.userId, rulesetIds, knownRulesetEntryIds });
  if (existante) await params.avantDeRemplacer?.();
  const erreur = await replaceGameFromSave(supabase, { worldId, gameId, tables });
  if (erreur) {
    if (erreur.code === "42501" || erreur.code === "23505") {
      // 23505 : un identifiant du fichier est déjà pris ici par des données qu'on ne voit pas (la partie d'un autre compte).
      throw new GameSaveRefusal("Cette partie existe déjà dans cette base et appartient à un autre compte.", 403);
    }
    if (erreur.code === "22023") throw new GameSaveRefusal(erreur.message, 400);
    throw new Error(`Reprise de la partie : ${erreur.message}`);
  }
  if (existante) oublierLesPartiesLues();
  if (copie) return { status: "copie", gameId, worldSlug: String(tables.worlds[0]!.slug), images: origine.map((a, i) => ({ de: String(a.storage_path), vers: String(tables.assets[i]!.storage_path) })) };
  return { status: "reprise", gameId };
}
