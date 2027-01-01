import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { emplacementsDuPassage, profilDuCompagnon, type ArmeTenue, type ProfilDeCompagnon, type SortPrepare } from "@/src/core/rules/compagnonAFiche";
import { activeEffectsForSheet, effectFromRow } from "@/src/core/rules/durableEffects";
import type { DerivedSheet } from "@/src/core/rules/sheet";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { armeDuPersonnage, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { loadSpellBook } from "@/src/server/services/soloSpells";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { niveauDe } from "@/src/server/services/niveauDePersonnage";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-177 — les compagnons du tour des PNJ qui n'ont pas de fiche allégée mais
 * une fiche de personnage : leur profil de jeu (`profilDuCompagnon`), lu de
 * leur fiche dérivée à chaque passage, rien de stocké.
 *
 * Coût : une lecture des blocs `character` des entités sans fiche allégée ;
 * puis, par compagnon trouvé, le contexte de sa fiche (comme un jet du
 * personnage) et son grimoire (deux lectures, seulement s'il lance des sorts)
 * avec son état de jeu (une lecture, s'il lance des sorts ou a des ressources),
 * pour les emplacements et les usages déjà dépensés ;
 * et une lecture des effets que portent leurs lignes de combat (Bénédiction
 * posée sur le compagnon en combat), ajoutés à sa fiche comme ceux qu'il
 * porte hors combat. Rien sans compagnon de ce genre.
 */
export interface CompagnonLu {
  profil: ProfilDeCompagnon;
  /** Les emplacements dépensés sur sa fiche (état de jeu) à la lecture, pour y recopier ceux du passage. */
  usesFiche: Record<string, number>;
  pacteFiche: number;
  /** Sa fiche dérivée et ses armes en main, pour refaire une attaque contre une cible marquée (Marque du chasseur). */
  sheet: DerivedSheet;
  armes: ArmeTenue[];
  /** Ce qui reste de chaque ressource de sa fiche (Conduit divin), à la lecture : le passage le décompte ensuite. */
  restantes: Record<string, number>;
}

export async function profilsDesCompagnonsAFiche(
  supabase: TypedClient,
  p: {
    entityIds: readonly string[];
    campaignId: string;
    locale: Locale;
    /** Les usages déjà comptés sur la ligne de combat de chaque compagnon (`resources_used`), par entité. */
    usagesDesLignes: ReadonlyMap<string, Readonly<Record<string, number>>>;
    /** La ligne de combat de chaque compagnon, par entité : les effets qu'elle porte vont sur sa fiche. */
    lignesDesEntites?: ReadonlyMap<string, string>;
  },
): Promise<Map<string, CompagnonLu>> {
  const out = new Map<string, CompagnonLu>();
  if (p.entityIds.length === 0) return out;
  const blocs = await listBlocksByTypeForEntities(supabase, [...p.entityIds], "character");
  const ids = [...new Set(blocs.map((b) => b.entity_id))];
  const participantIds = ids.flatMap((id) => (p.lignesDesEntites?.get(id) ? [p.lignesDesEntites.get(id)!] : []));
  const rows = participantIds.length > 0 ? await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds }) : [];
  const effetsDesLignes = rows.flatMap((row) => {
    const e = row.combat_participant_id ? effectFromRow(row, `participant:${row.combat_participant_id}`) : null;
    if (!e && row.combat_participant_id) console.error("Effet actif mal formé sur la ligne d'un compagnon, ignoré", row.id);
    return e ? [e] : [];
  });
  for (const id of ids) {
    const ligne = p.lignesDesEntites?.get(id);
    const portes = ligne ? activeEffectsForSheet(effetsDesLignes, `participant:${ligne}`) : [];
    const ctx = await resolveCharacterActionContext(supabase, id, p.campaignId, p.locale, portes.length > 0 ? { receivedAuras: portes } : undefined);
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
    // Son état de jeu : les emplacements dépensés et les usages de ses ressources (une lecture, s'il en a).
    const etat = sc || ctx.sheet.resources.length > 0 ? await getEntityRuntimeState(supabase, id, p.campaignId) : null;
    const restantes = Object.fromEntries(ctx.sheet.resources.map((r) => [r.key, Math.max(0, r.max - (etat?.resources?.[r.key] ?? 0))]));
    const usesFiche = etat?.spell_slots_used ?? {};
    const pacteFiche = etat?.pact_slots_used ?? 0;
    const livre = sc ? await loadSpellBook(supabase, { ctx, locale: p.locale, state: null }) : [];
    const sorts: SortPrepare[] = livre
      .filter((s) => !s.objet && !s.intervention)
      .map((s) => ({ key: s.key, label: s.label, level: s.level, cost: s.cost === "long" ? "other" : s.cost }));
    const niveau = niveauDe(ctx);
    const capacite = sc ? emplacementsDuPassage({ slots: sc.slots, pacte: sc.pactSlots ?? null, usesFiche, pacteFiche, usesLigne: p.usagesDesLignes.get(id) ?? {} }) : undefined;
    out.set(id, { profil: profilDuCompagnon({ sheet: ctx.sheet, niveau, armes, sorts, ...(capacite ? { capacite } : {}) }), usesFiche, pacteFiche, sheet: ctx.sheet, armes, restantes });
  }
  return out;
}
