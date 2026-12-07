import "server-only";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { loadSpellActivations } from "@/src/server/services/spellActivations";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { DerivedSheet } from "@/src/core/rules/sheet";
import { rulesetSelectionFromBlocks, selectionBody, selectionHasAnything, selectionKey } from "@/lib/resolvedRuleset/selection";
import { getOrInitializeRuntimeState, resolveCharacterActionContext, type CharacterActionContext, type RuntimeStateView } from "@/src/server/services/characterActions";
import { buildResolvedRulesetView } from "@/src/server/services/resolvedRuleset";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { loadSheetControls } from "@/src/server/services/sheetActionAccess";
import type { PlayerEditableField } from "@/src/core/campaigns/tableSettings";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-62 (ADR 0056, docs/CABLAGE.md C1) — ce que la fiche de personnage
 * demandait apres l'affichage, calcule par la page en meme temps qu'elle :
 * - `remote` : la reponse de `GET /api/entities/[id]/sheet` (fiche derivee
 *   et etat de jeu ; hors campagne comme sur la page de la fiche, ou pour la
 *   campagne `campaignId` quand la fiche la demande ainsi, page `/joueur`) ;
 * - `ruleset` : la reponse de `POST .../resolved-ruleset`, avec la cle de la
 *   selection pour que la fiche la reconnaisse (`selectionKey`).
 *
 * Memes droits que les deux routes : le client Supabase de l'appelant (RLS),
 * et l'etat de jeu initial n'est enregistre que pour qui peut editer la
 * fiche (V3.1-108). `null` partout ou la route aurait repondu « introuvable ».
 */
export interface FicheAvecPage {
  /** `controls` (V3.1-109) : les commandes que la fiche montre à cet appelant pour cette campagne. */
  remote: { sheet: DerivedSheet; hitDiceTotals: Record<string, number>; runtimeState: RuntimeStateView; controls: Record<PlayerEditableField, boolean>; effects: ActiveDurableEffect[]; spellActivations: Record<string, ActivationBlockData> } | null;
  ruleset: { cleSelection: string; vue: Awaited<ReturnType<typeof buildResolvedRulesetView>> } | null;
}

export async function chargerFicheAvecPage(
  supabase: TypedClient,
  params: {
    worldId: string;
    entityId: string;
    userId: string;
    /** La campagne pour laquelle la fiche demandera `/sheet` (`null` : hors campagne). */
    campaignId?: string | null;
    locale: Locale;
    character: CharacterBlockData;
    inventory: InventoryBlockData | undefined;
    spellcasting: SpellcastingBlockData | undefined;
    /** V3.2-275 : la fiche déjà calculée par la page (le solo la donne aussi à la barre d'intention) ; jamais recalculée ici. */
    ctx?: CharacterActionContext;
  }
): Promise<FicheAvecPage> {
  const selection = rulesetSelectionFromBlocks(params.character, params.inventory, params.spellcasting);

  const remotePromise = (async (): Promise<FicheAvecPage["remote"]> => {
    const ctx = params.ctx ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId ?? null, params.locale));
    if (!ctx) return null;
    const [canEdit, controls] = await Promise.all([
      canUserEditEntityById(supabase, { entityId: params.entityId, userId: params.userId }),
      loadSheetControls(supabase, { worldId: ctx.worldId, campaignId: params.campaignId ?? null, userId: params.userId }),
    ]);
    const runtimeState = await getOrInitializeRuntimeState(supabase, ctx, { persist: canEdit });
    // V3.1-157 : les effets portés partent avec la page, comme avec la route `/sheet` (sinon la fiche les ignore jusqu'à la première action).
    // V3.1-166 : les activations des sorts connus (un sort jouable se lance par sa carte), en une lecture groupée.
    const spellActivations = await loadSpellActivations(supabase, ctx);
    return { sheet: ctx.sheet, hitDiceTotals: ctx.hitDiceTotals, runtimeState, controls, effects: ctx.activeEffects, spellActivations };
  })();

  const rulesetPromise = selectionHasAnything(selection)
    ? buildResolvedRulesetView(supabase, params.worldId, selectionBody(selection), params.locale).then((vue) => ({
        cleSelection: selectionKey(selection),
        vue,
      }))
    : Promise.resolve(null);

  const [remote, ruleset] = await Promise.all([remotePromise, rulesetPromise]);
  return { remote, ruleset };
}

/**
 * Lance `chargerFicheAvecPage` pour une page qui affiche une entite, SANS
 * l'attendre : la promesse part avec la page (ADR 0056). `null` sans
 * appelant connecte ou sans bloc `character`.
 */
export function lancerFicheAvecPage(
  supabase: TypedClient,
  params: {
    worldId: string;
    entityId: string;
    userId: string | null;
    campaignId?: string | null;
    locale: Locale;
    blocks: readonly { blockType: string; data: unknown }[];
  }
): Promise<FicheAvecPage> | null {
  const character = params.blocks.find((b) => b.blockType === "character");
  if (!params.userId || !character) return null;
  return chargerFicheAvecPage(supabase, {
    worldId: params.worldId,
    entityId: params.entityId,
    userId: params.userId,
    campaignId: params.campaignId ?? null,
    locale: params.locale,
    character: character.data as CharacterBlockData,
    inventory: params.blocks.find((b) => b.blockType === "inventory")?.data as InventoryBlockData | undefined,
    spellcasting: params.blocks.find((b) => b.blockType === "spellcasting")?.data as SpellcastingBlockData | undefined,
  });
}
