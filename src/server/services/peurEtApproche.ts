import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { approchesInterdites, cleDansLesDefinitions, profilDEtats } from "@/src/core/rules/etats";
import { conditionsWithSource } from "@/src/core/rules/forcedSaveFailure";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";

type TypedClient = SupabaseClient<Database>;

/** Ce qu'il faut d'une ligne de combat : son identifiant, son entité, ses états, sa place. */
interface Ligne {
  id: string;
  entity_id: string | null;
  label: string;
  conditions: unknown;
  pos_x?: number | string | null;
  pos_y?: number | string | null;
}

/**
 * V4-105 (suite, D10) — les créatures dont ce pas rapproche une créature
 * Effrayée par elles : leurs noms. Seules les lignes Effrayées lisent leurs
 * effets qui durent (la source de la peur) ; les autres ne coûtent rien.
 *
 * Coût : rien sans l'état Effrayé ; sinon une lecture des effets du porteur.
 */
export async function approcheDeSaPeur(
  supabase: TypedClient,
  p: {
    campaignId: string;
    lignes: readonly Ligne[];
    porteur: Ligne;
    avant: Point;
    apres: Point;
    /** V4-146 : les états dont le porteur est immunisé (Aura de courage) : lus seulement s'il est Effrayé. */
    immunites?: () => Promise<readonly string[]>;
  }
): Promise<string[]> {
  // V4-124 : un état dont la fiche interdit d'approcher sa source (D10), Effrayé ou un état maison.
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, p.campaignId);
  const cles = (Array.isArray(p.porteur.conditions) ? p.porteur.conditions.filter((c): c is string => typeof c === "string") : []).map((c) => cleDansLesDefinitions(c, definitions));
  const peurs = cles.filter((k) => definitions[k]?.source_link?.no_approach === true);
  if (peurs.length === 0) return [];
  // V4-146 : sous l'Aura de courage, la peur déjà posée n'a plus d'effet.
  const immunes = p.immunites ? (await p.immunites()).map((c) => cleDansLesDefinitions(c, definitions)) : [];
  if (peurs.every((k) => immunes.includes(k))) return [];
  const effets = await listFeatureEffectsForBearers(supabase, {
    campaignId: p.campaignId,
    entityIds: p.porteur.entity_id ? [p.porteur.entity_id] : [],
    participantIds: [p.porteur.id],
  });
  const profil = profilDEtats({ conditions: conditionsWithSource(cles, effets), definitions, immunites: immunes });
  const creatures = p.lignes
    .filter((l) => l.id !== p.porteur.id && l.pos_x != null && l.pos_y != null)
    .map((l) => ({ ids: [l.id, `participant:${l.id}`, ...(l.entity_id ? [l.entity_id] : [])], pos: { x: Number(l.pos_x), y: Number(l.pos_y) } }));
  const ids = new Set(approchesInterdites(profil, { avant: p.avant, apres: p.apres, creatures }));
  return p.lignes.filter((l) => ids.has(l.id)).map((l) => l.label);
}
