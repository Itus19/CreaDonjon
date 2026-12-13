import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { emplacementsDuPassage, profilDuCompagnon, type ArmeTenue, type ProfilDeCompagnon, type SortPrepare } from "@/src/core/rules/compagnonAFiche";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { armeDuPersonnage, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { loadSpellBook } from "@/src/server/services/soloSpells";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-177 — les compagnons du tour des PNJ qui n'ont pas de fiche allégée mais
 * une fiche de personnage : leur profil de jeu (`profilDuCompagnon`), lu de
 * leur fiche dérivée à chaque passage, rien de stocké.
 *
 * Coût : une lecture des blocs `character` des entités sans fiche allégée ;
 * puis, par compagnon trouvé, le contexte de sa fiche (comme un jet du
 * personnage) et son grimoire (deux lectures, seulement s'il lance des sorts)
 * avec son état de jeu (une lecture), pour les emplacements déjà dépensés.
 * Rien sans compagnon de ce genre.
 */
export interface CompagnonLu {
  profil: ProfilDeCompagnon;
  /** Les emplacements dépensés sur sa fiche (état de jeu) à la lecture, pour y recopier ceux du passage. */
  usesFiche: Record<string, number>;
  pacteFiche: number;
}

export async function profilsDesCompagnonsAFiche(
  supabase: TypedClient,
  p: {
    entityIds: readonly string[];
    campaignId: string;
    locale: Locale;
    /** Les usages déjà comptés sur la ligne de combat de chaque compagnon (`resources_used`), par entité. */
    usagesDesLignes: ReadonlyMap<string, Readonly<Record<string, number>>>;
  },
): Promise<Map<string, CompagnonLu>> {
  const out = new Map<string, CompagnonLu>();
  if (p.entityIds.length === 0) return out;
  const blocs = await listBlocksByTypeForEntities(supabase, [...p.entityIds], "character");
  for (const id of new Set(blocs.map((b) => b.entity_id))) {
    const ctx = await resolveCharacterActionContext(supabase, id, p.campaignId, p.locale);
    if (!ctx) continue;
    const armes: ArmeTenue[] = [];
    for (const item of ctx.inventoryData?.items ?? []) {
      if (!item.equipped) continue;
      const tenue = armeDuPersonnage(ctx, item.id);
      if (!("error" in tenue)) armes.push({ id: item.id, label: tenue.label, weapon: tenue.weapon });
    }
    // Sans arme en main : la frappe à mains nues, une arme pour tous (V4-172).
    if (armes.length === 0) {
      const poings = armeDuPersonnage(ctx, UNARMED_ACTION_ID);
      if (!("error" in poings)) armes.push({ id: UNARMED_ACTION_ID, label: poings.label, weapon: poings.weapon });
    }
    const sc = ctx.sheet.spellcasting;
    const etat = sc ? await getEntityRuntimeState(supabase, id, p.campaignId) : null;
    const usesFiche = etat?.spell_slots_used ?? {};
    const pacteFiche = etat?.pact_slots_used ?? 0;
    const livre = sc ? await loadSpellBook(supabase, { ctx, locale: p.locale, state: null }) : [];
    const sorts: SortPrepare[] = livre
      .filter((s) => !s.objet && !s.intervention)
      .map((s) => ({ key: s.key, label: s.label, level: s.level, cost: s.cost === "long" ? "other" : s.cost }));
    const niveau = ctx.characterData.classes.reduce((n, c) => n + c.level, 0);
    const capacite = sc ? emplacementsDuPassage({ slots: sc.slots, pacte: sc.pactSlots ?? null, usesFiche, pacteFiche, usesLigne: p.usagesDesLignes.get(id) ?? {} }) : undefined;
    out.set(id, { profil: profilDuCompagnon({ sheet: ctx.sheet, niveau, armes, sorts, ...(capacite ? { capacite } : {}) }), usesFiche, pacteFiche });
  }
  return out;
}
