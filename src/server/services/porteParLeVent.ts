import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { zStoredEffectPayload } from "@/src/core/rules/durableEffects";
import { CREDO_ACCRU, EFFET_EMPORTE, emporteeParLeVent } from "@/src/core/rules/moine";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-172 (Porté par le vent, Credo accru) — le moine qui porte « Emporte
 * quelqu'un » bouge sur le plan de la table : la créature alliée au contact de
 * sa place de départ (la seule, `emporteeParLeVent`) le suit du même pas, sans
 * mouvement dépensé ni attaque d'opportunité. Le MJ l'écrit
 * (`teleporterSurLePlan`) ; pour une joueuse, le serveur signe la place
 * (changement `position`, que la base n'accepte que pour une ligne alliée).
 *
 * Coût (QUOTAS) : rien sans Credo accru sur la fiche ; sinon une lecture des
 * effets du moine, et une écriture s'il emporte quelqu'un.
 */
export async function emporterAvecLeMoine(
  supabase: TypedClient,
  p: {
    campaignId: string;
    aptitudes: readonly string[];
    entityId: string;
    moverId: string;
    avant: Point;
    apres: Point;
    lignes: readonly CombatParticipantRow[];
    pcIds: ReadonlySet<string>;
    /** Écrit la place de la créature emportée : le MJ directement, une joueuse par un changement signé. */
    placer: (ligne: CombatParticipantRow, vers: Point) => Promise<boolean>;
  },
): Promise<string | null> {
  if (!p.aptitudes.includes(CREDO_ACCRU)) return null;
  const effets = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [p.entityId], participantIds: [] });
  const emporte = effets.some((e) => {
    const payload = zStoredEffectPayload.safeParse(e.payload);
    return payload.success && payload.data.effectId === EFFET_EMPORTE;
  });
  if (!emporte) return null;
  const id = emporteeParLeVent({
    moineId: p.moverId,
    depart: p.avant,
    lignes: p.lignes.map((l) => ({
      id: l.id,
      allie: l.is_ally || (l.entity_id !== null && p.pcIds.has(l.entity_id)),
      pv: l.hp_current,
      place: l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null,
    })),
  });
  const ligne = id ? p.lignes.find((l) => l.id === id) : undefined;
  if (!ligne || ligne.pos_x === null || ligne.pos_y === null) return null;
  const vers = { x: Number(ligne.pos_x) + (p.apres.x - p.avant.x), y: Number(ligne.pos_y) + (p.apres.y - p.avant.y) };
  return (await p.placer(ligne, vers)) ? `emporte ${ligne.label} (Porté par le vent)` : null;
}
