import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { profilDuCompagnon, type ArmeTenue, type ProfilDeCompagnon, type SortPrepare } from "@/src/core/rules/compagnonAFiche";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { armeDuPersonnage, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { loadSpellBook } from "@/src/server/services/soloSpells";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-177 — les compagnons du tour des PNJ qui n'ont pas de fiche allégée mais
 * une fiche de personnage : leur profil de jeu (`profilDuCompagnon`), lu de
 * leur fiche dérivée à chaque passage, rien de stocké.
 *
 * Coût : une lecture des blocs `character` des entités sans fiche allégée ;
 * puis, par compagnon trouvé, le contexte de sa fiche (comme un jet du
 * personnage) et son grimoire (deux lectures, seulement s'il lance des sorts).
 * Rien sans compagnon de ce genre.
 */
export async function profilsDesCompagnonsAFiche(
  supabase: TypedClient,
  p: { entityIds: readonly string[]; campaignId: string; locale: Locale },
): Promise<Map<string, ProfilDeCompagnon>> {
  const out = new Map<string, ProfilDeCompagnon>();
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
    const livre = ctx.sheet.spellcasting ? await loadSpellBook(supabase, { ctx, locale: p.locale, state: null }) : [];
    const sorts: SortPrepare[] = livre
      .filter((s) => !s.objet && !s.intervention)
      .map((s) => ({ key: s.key, label: s.label, level: s.level, cost: s.cost === "long" ? "other" : s.cost }));
    const niveau = ctx.characterData.classes.reduce((n, c) => n + c.level, 0);
    out.set(id, profilDuCompagnon({ sheet: ctx.sheet, niveau, armes, sorts }));
  }
  return out;
}
