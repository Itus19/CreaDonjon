import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { distance, type Point } from "@/src/core/rules/geometry";
import { MARQUE_DES_BRANCHES, permiseParLesObstacles, placeAupresDe } from "@/src/core/rules/branchesDeLArbre";
import { voitLEnnemi } from "@/src/core/rules/deplacementExaltant";
import { poserOffreDeReaction, regleDAttirance } from "@/src/core/rules/reactionsAuxEvenements";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { estNeutralise } from "@/src/core/rules/roublard";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { lireObstacles } from "@/src/server/services/obstaclesDuCombat";
import { brancheDeLaFiche, sauvegardeContreLesBranches } from "@/src/server/services/branchesDeLArbre";
import { sensDeLaFiche } from "@/src/server/services/deplacementExaltantTable";

type TypedClient = SupabaseClient<Database>;

const pos = (l: CombatParticipantRow): Point | null => (l.pos_x === null || l.pos_y === null ? null : { x: Number(l.pos_x), y: Number(l.pos_y) });
const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-197 (Branches de l'arbre) — à la table, un ennemi commence son tour : chaque personnage debout, sa Réaction
 * libre, qui le voit, à portée de son déclencheur (9 m sur le plan ; sans plan, la portée ne filtre pas) et dont la
 * réaction `pull_near` est permise (sa Rage active) reçoit l'offre sous SA ligne (`reaction:attirer--<règle>:<ennemi>`).
 * Seulement un ennemi : une offre à chaque tour d'allié encombrerait la table.
 *
 * Coût (QUOTAS) : la fiche de chaque autre PJ debout du combat (une lecture chacun) au tour d'un ennemi ; une écriture
 * de sa ligne s'il a la réaction.
 */
export async function offrirLesBranchesAuDebutDuTour(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; entrant: CombatParticipantRow; pcEntityIds: ReadonlySet<string>; locale: Locale }
): Promise<string[]> {
  if (p.combat.status !== "running") return [];
  const estPj = (l: CombatParticipantRow) => l.entity_id !== null && p.pcEntityIds.has(l.entity_id);
  if (p.entrant.is_ally || estPj(p.entrant) || estObjetDeSort(p.entrant) || (p.entrant.hp_current ?? 1) <= 0) return [];
  const la = pos(p.entrant);
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const faits: string[] = [];
  for (const l of p.lignes) {
    if (!estPj(l) || (l.hp_current ?? 1) <= 0 || estNeutralise(etatsDe(l)) || !reactionLibreCeRound(turnUsageOf(l.turn_usage), p.combat.round)) continue;
    const ici = pos(l);
    const ctx = await resolveCharacterActionContext(supabase, l.entity_id!, p.campaignId, p.locale);
    if (!ctx || !voitLEnnemi(etatsDe(l), etatsDe(p.entrant), sensDeLaFiche(ctx))) continue;
    const branche = brancheDeLaFiche(ctx, { relation: "enemy", distanceM: ici && la ? distance(ici, la) : null }, p.locale);
    if (!branche) continue;
    const usage = poserOffreDeReaction(turnUsageOf(l.turn_usage), { regle: regleDAttirance(branche.regle), sourceId: p.entrant.id }, stamp);
    await updateCombatParticipant(supabase, l.id, { turnUsage: usage as unknown as Json });
    faits.push(`${l.label} peut attirer ${p.entrant.label} (${branche.label}).`);
  }
  return faits;
}

/**
 * La réponse « Attirer » : l'offre est déjà prise par l'appelant (sa Réaction datée). La sauvegarde de la créature
 * (d20 du serveur) ; sur un échec, son jeton se pose à 1,50 m du personnage (la place libre la plus proche d'elle,
 * hors des cases peintes qui barrent), et la marque « Vitesse 0 » se pose sur sa ligne (elle tombe au début de son
 * prochain tour). Sans plan, la table pose le jeton. Une joueuse écrit par le changement signé du moteur.
 * Coût : la partie, sa sauvegarde, les obstacles du combat (sur le plan), deux écritures au plus.
 */
export async function attirerALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; reacteur: CombatParticipantRow; source: CombatParticipantRow; regle: string; callerIsGm: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "not_found" | "plus_en_attente" }> {
  if (!p.reacteur.entity_id) return { ok: false, reason: "not_found" };
  const [ctx, campagne] = await Promise.all([resolveCharacterActionContext(supabase, p.reacteur.entity_id, p.campaignId, p.locale), getCampaign(supabase, p.campaignId)]);
  if (!ctx || !campagne) return { ok: false, reason: "not_found" };
  const ici = pos(p.reacteur);
  const la = pos(p.source);
  const branche = brancheDeLaFiche(ctx, { relation: "enemy", distanceM: ici && la ? distance(ici, la) : null }, p.locale);
  if (!branche || branche.regle !== p.regle) return { ok: false, reason: "plus_en_attente" };
  const jet = await sauvegardeContreLesBranches(supabase, { ctx, branche, cible: p.source, isPc: false, campaignId: p.campaignId, worldId: campagne.worldId, locale: p.locale });
  if (jet.reussi) return { ok: true, faits: [jet.phrase({ reacteur: p.reacteur.label, deplacee: false })] };
  let place: Point | null = null;
  if (ici && la) {
    const autres = p.lignes.flatMap((l) => (l.id !== p.source.id && l.id !== p.reacteur.id && !estObjetDeSort(l) && pos(l) ? [pos(l)!] : []));
    place = placeAupresDe({ pres: ici, depuis: la, autres, rayonM: branche.op.within_m, permis: permiseParLesObstacles(await lireObstacles(supabase, p.combat.id)) });
  }
  const etats = etatsDe(p.source);
  const conditions = branche.op.speed_zero && !etats.includes(MARQUE_DES_BRANCHES) ? [...etats, MARQUE_DES_BRANCHES] : null;
  if (p.callerIsGm) {
    if (place || conditions) await updateCombatParticipant(supabase, p.source.id, { ...(place ? { position: place } : {}), ...(conditions ? { conditions: conditions as unknown as Json } : {}) });
  } else {
    const changes = [...(place ? [{ kind: "position" as const, id: p.source.id, position: place }] : []), ...(conditions ? [{ kind: "participant" as const, id: p.source.id, conditions }] : [])];
    if (changes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes });
  }
  const sansPlan = !ici || !la ? ` Sans plan, la table pose ${p.source.label} à 1,50 m de ${p.reacteur.label}.` : "";
  return { ok: true, faits: [`${jet.phrase({ reacteur: p.reacteur.label, deplacee: place !== null })}${sansPlan}`] };
}
