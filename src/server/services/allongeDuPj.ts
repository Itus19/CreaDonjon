import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { allongeDuCoup, horsDAllonge, metres, rayonDeLEspace } from "@/src/core/rules/allongeDuCoup";
import { tailleDeLaLigne } from "@/src/core/rules/declencheursDeMonstre";
import type { Point } from "@/src/core/rules/geometry";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { armeDuPersonnage, type CharacterActionContext } from "@/src/server/services/characterActions";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";

type TypedClient = SupabaseClient<Database>;

const pos = (l: Pick<CombatParticipantRow, "pos_x" | "pos_y">): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/** La taille de la cible : sa marque, sinon sa fiche du wiki, sinon son bloc de règle. Une lecture au plus. */
async function tailleDeLaCible(supabase: TypedClient, cible: CombatParticipantRow, worldId: string) {
  if (cible.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [cible.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (lu?.success) return tailleDeLaLigne(etatsDe(cible), lu.data.size);
  }
  if (cible.rule_key) {
    const monstre = await loadMonsterBlocks(supabase, { worldId, ruleKey: cible.rule_key, locale: "fr" });
    return tailleDeLaLigne(etatsDe(cible), monstre?.statBlock?.size ?? null);
  }
  return tailleDeLaLigne(etatsDe(cible), null);
}

/**
 * V4-197 — le coup au corps à corps du personnage porte-t-il ? Sur le plan (les deux jetons posés), la distance en
 * cases jusqu'au bord de l'espace de la cible, contre l'allonge de l'arme (Allonge : 3 m ; Rossée de racines : 3 m de
 * plus à son tour avec une arme lourde ou polyvalente). Hors d'allonge : le refus et sa phrase, avant le dé. Sans
 * positions, ou une arme à distance : rien (`null`).
 * Coût : rien tant que la cible est à portée de la plus courte mesure ; sinon la fiche de la cible (sa taille).
 */
export async function coupHorsDAllonge(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; itemId: string; attaquant: CombatParticipantRow | null | undefined; cible: CombatParticipantRow; sonTour: boolean }
): Promise<{ refus: "beyond_reach"; fait: string } | null> {
  const tenue = armeDuPersonnage(p.ctx, p.itemId);
  if ("error" in tenue || tenue.weapon.isRanged) return null;
  const de = p.attaquant ? pos(p.attaquant) : null;
  const vers = pos(p.cible);
  const allongeM = allongeDuCoup({ arme: tenue.weapon, sonTour: p.sonTour, bonusASonTourM: p.ctx.sheet.allongeASonTour ?? 0, bonusMainsNuesM: p.ctx.sheet.allongeAMainsNues ?? 0 });
  if (!horsDAllonge({ de, vers, allongeM })) return null;
  const hors = horsDAllonge({ de, vers, allongeM, rayonCibleM: rayonDeLEspace(await tailleDeLaCible(supabase, p.cible, p.ctx.worldId)) });
  if (!hors) return null;
  return { refus: "beyond_reach", fait: `${p.cible.label} est à ${metres(hors.distanceM)}, hors de l'allonge de ${tenue.label} (${metres(hors.allongeM)}) : il faut s'approcher d'abord.` };
}
