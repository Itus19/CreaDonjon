import "server-only";
import { hostname } from "node:os";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { GAME_SAVE_FORMAT_VERSION, emptySaveTables, journalOrder, zGameSave, type GameSave, type SaveRow } from "@/src/core/saves/gameSave";
import { GAME_SAVE_TABLES } from "@/src/core/saves/tables";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { countOpenRollWindows, listRulesetsForSave, listSaveRows } from "@/src/server/repos/gameSave";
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
    readonly status: 403 | 404 | 409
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
  // deux exports du même état donnent les mêmes lignes, quelle que soit la base.
  const partie = tables.campaigns[0]!;
  const reglages = partie.table_settings !== null && typeof partie.table_settings === "object" && !Array.isArray(partie.table_settings) ? partie.table_settings : {};
  partie.table_settings = Object.fromEntries(Object.entries(reglages).filter(([cle]) => cle !== "save_base"));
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
