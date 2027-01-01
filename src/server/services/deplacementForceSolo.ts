import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { horsDuTemps } from "@/src/core/rules/horsDuTemps";
import { pousserSurLePlan, tropGrandPourEtreDeplace, zoneApresDeplacementForce, zoneDeLaPoussee, type SensDuDeplacement, type ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import { tailleDe, type Taille } from "@/src/core/rules/tailles";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listCombatParticipants } from "@/src/server/repos/combats";
import type { Point } from "@/src/core/rules/geometry";
import type { SceneState } from "@/src/core/rules/scene";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import { secouerLaSelle } from "@/src/server/services/selleSolo";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-119 — le déplacement forcé (brique C11) écrit dans un combat solo : sur
 * le plan, la nouvelle place de la cible ; sans plan, la zone qu'elle prend
 * vis-à-vis du personnage (la boucle de tour la reporte dans la scène). La
 * bousculade (V4-68) et la botte Poussée passent toutes deux par ici ; le
 * calcul reste dans `deplacementForce.ts`. Rien ne provoque d'attaque
 * d'opportunité : la place est écrite directement, sans passer par le pas.
 *
 * Coût (docs/QUOTAS.md) : la pièce et son plan (lectures déjà faites par le
 * tour), une écriture de position si la cible bouge ; sans plan, aucune.
 */
export interface DeplacementForceEcrit {
  /** Les mètres parcourus ; 0 : un obstacle la retient. */
  metres: number;
  /** Sans plan, la zone de la cible après coup (vis-à-vis du personnage). */
  zone?: { entityId: string; zone: ZoneDeCombat };
}

const pos = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

export async function deplacerDeForce(
  supabase: TypedClient,
  p: { scene: SceneState | null; lignes: readonly CombatParticipantRow[]; sourceId: string; cible: CombatParticipantRow; metres: number; sens: SensDuDeplacement }
): Promise<DeplacementForceEcrit> {
  // V4-188 : une monture déplacée contre son gré : son cavalier devra tenir en selle (tranché après le tour).
  if (p.metres > 0) await secouerLaSelle(supabase, p.cible);
  const at: Record<string, Point> = {};
  for (const l of p.lignes) {
    const q = pos(l);
    if (q) at[l.id] = q;
  }
  if (p.scene && at[p.sourceId] && at[p.cible.id]) {
    const plan = (await planDeLaPiece(supabase, p.scene))?.plan ?? null;
    const r = plan ? pousserSurLePlan({ plan, at, sourceId: p.sourceId, cibleId: p.cible.id, metres: p.metres, sens: p.sens }) : null;
    if (r) {
      if (r.metres > 0) await updateCombatParticipant(supabase, p.cible.id, { position: r.point });
      return { metres: r.metres };
    }
  }
  const zone = p.scene?.present.find((x) => x.entityId === p.cible.entity_id)?.zone;
  const apres = zone === "engaged" || zone === "near" || zone === "far" ? zoneApresDeplacementForce(zone, p.metres, p.sens) : null;
  return { metres: p.metres, ...(apres && p.cible.entity_id ? { zone: { entityId: p.cible.entity_id, zone: apres } } : {}) };
}

/** « repoussé de 1,5 m », avec la virgule française. */
export const metresFr = (m: number) => `${String(m).replace(".", ",")} m`;

/**
 * V4-113 (brique C11) — l'effet `move` forcé d'un sort ou d'une aptitude du
 * personnage solo sur un présent (Vague tonnante : repoussé de 3 m sur un
 * échec) : en combat, par `deplacerDeForce` (le plan, sinon la zone) ; hors
 * combat, la zone du présent vis-à-vis du personnage (`zoneDeLaPoussee`).
 * `maxSize` : trop grande (lue sur sa fiche allégée), la cible ne bouge pas.
 *
 * Coût (QUOTAS) : la fiche allégée seulement avec `maxSize` ; en combat, ses
 * lignes (une lecture) et au plus une écriture de position.
 */
export async function pousserUnPresent(
  supabase: TypedClient,
  p: { scene: SceneState | null; sourceEntityId: string; /** La cible comme le tour la nomme : `entity:<id>` ou `participant:<id>`. */ cibleId: string; cibleNom: string; sourceNom: string; metres: number; sens: SensDuDeplacement; maxSize?: Taille; /** V4-195 (Murmures dissonants) : la cible fuit d'elle-même ; ce qui suit « s'éloigne de N m » au récit. */ fuite?: string }
): Promise<{ fait: string | null; zone?: { entityId: string; zone: ZoneDeCombat } }> {
  const lignes = p.scene?.activeCombatId ? await listCombatParticipants(supabase, p.scene.activeCombatId) : [];
  const cible = p.cibleId.startsWith("participant:") ? lignes.find((l) => `participant:${l.id}` === p.cibleId) : lignes.find((l) => `entity:${l.entity_id}` === p.cibleId);
  const cibleEntityId = cible?.entity_id ?? (p.cibleId.startsWith("entity:") ? p.cibleId.slice("entity:".length) : null);
  if (p.maxSize && cibleEntityId) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [cibleEntityId], "statblock");
    const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (tropGrandPourEtreDeplace(tailleDe(fiche?.success ? fiche.data.size : null), p.maxSize)) return { fait: `${p.cibleNom} : trop grande taille pour bouger.` };
  }
  if (cible && Array.isArray(cible.conditions) && horsDuTemps(cible.conditions.filter((c): c is string => typeof c === "string"))) return { fait: `${p.cibleNom} est hors du temps : rien ne l'ébranle.` };
  const recit = (m: number) => (p.fuite ? `${p.cibleNom} s'éloigne de ${metresFr(m)} ${p.fuite}.` : p.sens === "eloigner" ? `${p.cibleNom} recule de ${metresFr(m)} sous le choc, sans attaque d'opportunité.` : `${p.sourceNom} attire ${p.cibleNom} de ${metresFr(m)}, sans attaque d'opportunité.`);
  const source = lignes.find((l) => l.entity_id === p.sourceEntityId);
  // Déjà à 0 PV : rien à repousser, rien à dire.
  if (cible && (cible.hp_current ?? 1) <= 0) return { fait: null };
  if (p.scene && source && cible) {
    const r = await deplacerDeForce(supabase, { scene: p.scene, lignes, sourceId: source.id, cible, metres: p.metres, sens: p.sens });
    if (r.metres === 0) return { fait: `${p.cibleNom} bute contre un obstacle et ne bouge pas.` };
    return { fait: recit(r.metres), ...(r.zone ? { zone: r.zone } : {}) };
  }
  const zones: Record<string, ZoneDeCombat> = {};
  for (const x of p.scene?.present ?? []) if (x.zone === "engaged" || x.zone === "near" || x.zone === "far") zones[x.entityId] = x.zone;
  const z = cibleEntityId ? zoneDeLaPoussee(zones, { cible: cibleEntityId, source: p.sourceEntityId, metres: p.metres, sens: p.sens }) : null;
  return { fait: recit(p.metres), ...(z ? { zone: { entityId: z.id, zone: z.zone } } : {}) };
}
