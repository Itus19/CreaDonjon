import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { DefinitionsDEtats } from "@/src/core/rules/etats";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { divisionDe, divisionDeclenchee, diviser, marqueDeTaille, tailleDeLaLigne } from "@/src/core/rules/declencheursDeMonstre";
import { typesSubis } from "@/src/core/rules/legendaires";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { recordUse, turnStamp } from "@/src/core/rules/rollWindow";
import { insertCombatParticipant, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { journalCombatEvent } from "@/src/server/services/combats";
import { peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";

type TypedClient = SupabaseClient<Database>;

const etatsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-142 — se fractionner (pouding noir, gelée ocre), en solo.
 *
 * Au début du passage des PNJ, juste après le tour du personnage : une créature
 * dont la réaction « Split » se déclenche (en péril, ou touchée par la foudre ou
 * le tranchant, marque `subi:<type>` posée par le coup, ADR 0166), assez grande,
 * avec 10 PV ou plus et sa réaction libre, se divise. Sa ligne devient la
 * première des deux nouvelles créatures ; une seconde ligne, de la même fiche,
 * entre au combat avec la même initiative, juste après elle. Chacune a la moitié
 * des PV (arrondie en dessous) pour PV et pour maximum, une taille de moins
 * (marque `taille:<taille>`), et sa propre réaction.
 *
 * Coût (docs/QUOTAS.md) : rien sans créature qui se divise ; sinon, par division,
 * une écriture de la ligne d'origine, une ligne de journal, une insertion et une
 * écriture de la nouvelle ligne.
 */
export async function fractionnerEnDebutDePassage(
  supabase: TypedClient,
  p: {
    combat: CombatRow;
    lignes: readonly CombatParticipantRow[];
    statblocks: ReadonlyMap<string, StatblockBlockData>;
    pcEntityId: string;
    scene: SceneState | null;
    definitions: DefinitionsDEtats;
    callerId: string;
  }
): Promise<{ lignes: CombatParticipantRow[]; nees: { apres: string; ligne: CombatParticipantRow }[]; faits: string[] }> {
  let lignes = [...p.lignes];
  const nees: { apres: string; ligne: CombatParticipantRow }[] = [];
  const faits: string[] = [];
  for (const l of p.lignes) {
    if (!l.entity_id || l.entity_id === p.pcEntityId) continue;
    const fiche = p.statblocks.get(l.entity_id);
    const profil = fiche ? divisionDe(fiche.reactions) : null;
    if (!profil || !fiche) continue;
    const etats = etatsDe(l);
    const taille = tailleDeLaLigne(etats, fiche.size);
    const pv = l.hp_current ?? 0;
    const pvMax = l.hp_max ?? pv;
    if (!divisionDeclenchee(profil, { taille, pv, pvMax, subis: typesSubis(etats) })) continue;
    if (!peutReagir(l, p.scene, p.definitions) || !reactionLibreCeRound(usageDe(l), p.combat.round)) continue;
    const moitie = diviser({ pv, taille: taille! });
    const marque = marqueDeTaille(moitie.taille);
    // Les marques de dégâts subis restent sur la ligne d'origine jusqu'au début de son tour (elles tombent alors) ; plus d'ancienne taille.
    const conditions = [...etats.filter((c) => !c.startsWith("taille:")), marque];
    const usage = recordUse(usageDe(l), { key: null, reaction: true, stamp: turnStamp(p.combat.round, p.combat.turn_index) });
    const apres = await updateCombatParticipant(supabase, l.id, { hpCurrent: moitie.pv, hpMax: moitie.pv, conditions: conditions as unknown as Json, turnUsage: usage as unknown as Json });
    await journalCombatEvent(supabase, p.combat, { target: "participant", targetId: l.id, before: l, after: apres, note: `${l.label} se divise (${profil.nom})`, actorUserId: p.callerId, actor: "gm" });
    const memes = lignes.filter((x) => x.entity_id === l.entity_id).length;
    const nee = await insertCombatParticipant(supabase, {
      combatId: l.combat_id,
      sourceKind: l.source_kind === "statblock" || l.source_kind === "custom" ? l.source_kind : "entity",
      entityId: l.entity_id,
      ruleKey: l.rule_key,
      label: `${l.label.replace(/\s+\d+$/, "")} ${memes + 1}`,
      ac: l.ac,
      hpMax: moitie.pv,
      hpCurrent: moitie.pv,
      isAlly: l.is_ally,
      displayOrder: Number(l.display_order) + 0.5,
    });
    const placee = await updateCombatParticipant(supabase, nee.id, {
      initiative: l.initiative,
      conditions: [marque] as unknown as Json,
      ...(l.pos_x !== null && l.pos_y !== null ? { position: { x: Number(l.pos_x), y: Number(l.pos_y) } } : {}),
    });
    lignes = [...lignes.map((x) => (x.id === l.id ? apres : x)), placee];
    nees.push({ apres: l.id, ligne: placee });
    faits.push(`${l.label} se divise (${profil.nom}, réaction) : deux créatures de ${moitie.pv} PV chacune, d'une taille de moins ; ${placee.label} agit au même rang d'initiative.`);
  }
  return { lignes, nees, faits };
}
