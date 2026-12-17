import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { elanDIngeniositeDe, type ProfilDElanDIngeniosite } from "@/src/core/rules/declencheursDeMonstre";
import { creatureResourcesFrom, depenserUsage, usagesRestants } from "@/src/core/rules/creatureRecharge";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { deNom } from "@/src/core/rules/conduite";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listCombatParticipants, listCombatsForCampaign, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";
import type { EcrireLesUsages } from "@/src/server/services/resistanceLegendaire";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-184 — l'Élan d'ingéniosité du sphinx merveilleux (réaction, 2/jour), en solo, autour de `resolveEffect` :
 * le sphinx ajoute 2 à la sauvegarde ratée de peu d'une créature de son camp à 9 m (la sienne comprise) contre un
 * sort du personnage. Ce module dit au moteur qui peut en profiter (`ingenuity`), puis dépense la réaction et
 * l'usage de chaque sphinx qui l'a soufflé.
 *
 * Coût (QUOTAS) : en combat seulement, la lecture des lignes du combat et une lecture des blocs de stats de leurs
 * entités ; une écriture de réaction et une d'usage par sphinx qui l'a employé.
 */

export interface ElansDuCombat {
  combat: CombatRow;
  lignes: CombatParticipantRow[];
  /** Par cible (`participant:<id>`), l'élan qu'un sphinx proche peut lui souffler. */
  parCible: Map<string, { source: string; bonus: number; left: number }>;
  profils: Map<string, ProfilDElanDIngeniosite>;
}

const enMetres = (a: CombatParticipantRow, b: CombatParticipantRow): number | null =>
  a.pos_x !== null && a.pos_y !== null && b.pos_x !== null && b.pos_y !== null ? Math.hypot(a.pos_x - b.pos_x, a.pos_y - b.pos_y) : null;

/** Les élans possibles pour ces cibles ; `null` hors combat ou sans sphinx en état de réagir. */
export async function elansPourLesCibles(supabase: TypedClient, p: { campaignId: string | null; cibles: readonly string[] }): Promise<ElansDuCombat | null> {
  if (!p.campaignId || !p.cibles.some((id) => id.startsWith("participant:"))) return null;
  const combat = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running");
  if (!combat) return null;
  const lignes = await listCombatParticipants(supabase, combat.id);
  const entites = [...new Set(lignes.flatMap((l) => (l.entity_id ? [l.entity_id] : [])))];
  if (entites.length === 0) return null;
  const blocs = await listBlocksByTypeForEntities(supabase, entites, "statblock");
  const parEntite = new Map<string, { profil: ProfilDElanDIngeniosite; max: ReturnType<typeof creatureResourcesFrom>[number] | undefined }>();
  for (const b of blocs) {
    const lu = zStatblockBlockData.safeParse(b.data);
    const profil = lu.success ? elanDIngeniositeDe(lu.data.reactions) : null;
    if (lu.success && profil) parEntite.set(b.entity_id, { profil, max: creatureResourcesFrom(lu.data.reactions).find((r) => r.key === profil.cle) });
  }
  const parCible = new Map<string, { source: string; bonus: number; left: number }>();
  const profils = new Map<string, ProfilDElanDIngeniosite>();
  for (const s of lignes) {
    const e = s.entity_id ? parEntite.get(s.entity_id) : undefined;
    if (!e || !peutReagir(s, null) || !reactionLibreCeRound(usageDe(s), combat.round)) continue;
    if (e.max && usagesRestants((s.resources_used ?? {}) as Record<string, number>, e.max) <= 0) continue;
    profils.set(s.id, e.profil);
    for (const id of p.cibles) {
      const t = id.startsWith("participant:") ? lignes.find((l) => `participant:${l.id}` === id) : undefined;
      if (!t || parCible.has(id) || t.is_ally !== s.is_ally) continue;
      // Sans plan (positions inconnues), le combat tient dans sa portée.
      const d = t.id === s.id ? 0 : enMetres(s, t);
      if (d !== null && d > e.profil.portee + 0.01) continue;
      // Une seule réaction par round : un élan au plus dans ce lot.
      parCible.set(id, { source: `participant:${s.id}`, bonus: e.profil.bonus, left: 1 });
    }
  }
  return parCible.size > 0 ? { combat, lignes, parCible, profils } : null;
}

/** Les élans soufflés dans `resolus` : la réaction et un usage de chaque sphinx dépensés. Rend les faits. */
export async function depenserLesElans(
  supabase: TypedClient,
  p: { elans: ElansDuCombat | null; resolus: readonly ResolvedEffect[]; ecrire: EcrireLesUsages; callerId: string; labels: ReadonlyMap<string, string> },
): Promise<string[]> {
  if (!p.elans) return [];
  const faits: string[] = [];
  for (const e of p.resolus) {
    if (e.action !== "saving_throw" || !e.ingenuity) continue;
    const s = p.elans.lignes.find((l) => `participant:${l.id}` === e.ingenuity);
    const profil = s ? p.elans.profils.get(s.id) : undefined;
    if (!s || !profil) continue;
    await depenserReaction(supabase, s, p.elans.combat, p.callerId);
    await p.ecrire(s.id, depenserUsage((s.resources_used ?? {}) as Record<string, number>, profil.cle), `${s.label} : Élan d'ingéniosité`);
    const qui = e.who === e.ingenuity ? "sa propre sauvegarde" : `la sauvegarde ${p.labels.has(e.who) ? deNom(p.labels.get(e.who)!) : "de son allié"}`;
    faits.push(`${s.label} souffle un Élan d'ingéniosité (réaction) : +${profil.bonus} à ${qui}, qui réussit de justesse.`);
  }
  return faits;
}
