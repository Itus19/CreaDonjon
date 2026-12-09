import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { CONTACT_METRES, distance, type Point } from "@/src/core/rules/geometry";
import { allongeDuPnj, offresOuvertes, poserOffre, reactionLibreCeRound, retirerOffre, sortDeLAllonge } from "@/src/core/rules/opportunite";
import { DAMAGE_TYPE_LABELS_FR, empecheDAgir, moyenneDegats, npcAttacks, resoudreAttaquePnj, type NpcAttack } from "@/src/core/rules/npcRolls";
import { EMPTY_TURN_USAGE, turnStamp, zTurnUsage, type TurnUsage } from "@/src/core/rules/rollWindow";
import { budgetForTurn, ownTurnStamp } from "@/src/core/rules/turnBudget";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, orderParticipants } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { serverRng } from "@/src/server/services/rng";
import { jetAuPassageDuPj } from "@/src/server/services/soloOpportunite";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-65 (esquisse A, choix de l'auteur, 9 décembre 2026) — l'attaque
 * d'opportunité à la table. Un jeton déplacé sort de l'allonge d'ennemis :
 * chacun qui peut réagir reçoit une offre sur SA ligne (`poserOffre`, dans
 * `turn_usage.once`), que le MJ voit sous la ligne dans le suivi d'initiative
 * et la joueuse dans son écran de combat. Rien n'est lancé d'office : le MJ
 * décide pour ses monstres, la joueuse pour son personnage. « Frapper au
 * passage » : le serveur lance l'attaque et les dégâts (règle 8), date la
 * réaction, journalise (annulable). « Laisser partir » : l'offre tombe.
 */

const usageDe = (p: CombatParticipantRow): TurnUsage => {
  const lu = zTurnUsage.safeParse(p.turn_usage);
  return lu.success ? lu.data : EMPTY_TURN_USAGE;
};
const conditionsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/** Le compte de tour réécrit : directement par le MJ, par un changement signé pour une joueuse (ADR 0041). */
async function ecrireComptes(supabase: TypedClient, p: { campaignId: string; callerIsGm: boolean; lignes: { id: string; usage: TurnUsage }[] }): Promise<void> {
  if (p.lignes.length === 0) return;
  if (p.callerIsGm) {
    for (const l of p.lignes) await updateCombatParticipant(supabase, l.id, { turnUsage: l.usage as unknown as Json });
    return;
  }
  await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: p.lignes.map((l) => ({ kind: "turn_usage" as const, id: l.id, turn_usage: l.usage })) });
}

/** Ses actions écrites : le bloc de stats de sa fiche du wiki, ou la fiche de monstre du ruleset ; rien pour un personnage ou une saisie à la main. */
async function actionsDe(supabase: TypedClient, p: CombatParticipantRow, campaignId: string): Promise<{ name: string; text: string }[] | null> {
  if (p.source_kind === "entity" && p.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    return lu?.success ? lu.data.actions : null;
  }
  if (p.source_kind === "statblock" && p.rule_key) {
    const car = await getParticipantCharacteristics(supabase, { participant: p, campaignId, locale: "fr" });
    return car.kind === "monster" ? (car.actions?.actions ?? []).map((a) => ({ name: a.name, text: a.description })) : null;
  }
  return null;
}

const meilleureAuContact = (actions: readonly { name: string; text: string }[]): NpcAttack | null =>
  [...npcAttacks(actions).filter((a) => a.melee)].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0] ?? null;

/**
 * Après un déplacement de jeton (`moveParticipant`) : les offres posées, et la phrase du journal.
 * Un personnage frappe toujours (au moins à mains nues) ; un monstre s'il a une attaque au contact.
 *
 * Coût (docs/QUOTAS.md) : seulement en combat en cours, quand le jeton était déjà posé ; les lignes du
 * combat (lecture signée pour une joueuse), les personnages de la campagne, la fiche de chaque ennemi
 * que le pas éloigne de son allonge ; une écriture par offre (une seule, signée, pour une joueuse).
 */
export async function proposerOpportunitesALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combat: CombatRow; moverId: string; avant: Point; apres: Point; callerIsGm: boolean }
): Promise<string[]> {
  const { combat } = params;
  if (combat.status !== "running") return [];
  const lignes = params.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const ordre = orderParticipants(lignes);
  const rang = ordre.findIndex((p) => p.id === params.moverId);
  const partant = ordre[rang];
  if (!partant) return [];
  // Désengagé (V4-66) pendant son propre tour : personne ne frappe.
  if (budgetForTurn(usageDe(partant).budget, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rang)).disengaged === true) return [];

  const pjs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const allie = (p: CombatParticipantRow) => p.is_ally || (p.entity_id !== null && pjs.has(p.entity_id));
  const stamp = turnStamp(combat.round, combat.turn_index);
  const offres: { ligne: CombatParticipantRow; usage: TurnUsage }[] = [];
  for (const p of lignes) {
    if (p.id === partant.id || allie(p) === allie(partant) || p.pos_x === null || p.pos_y === null) continue;
    if ((p.hp_current ?? 1) <= 0 || empecheDAgir(conditionsDe(p)) !== null) continue;
    const usage = usageDe(p);
    if (!reactionLibreCeRound(usage, combat.round)) continue;
    const ou = { x: Number(p.pos_x), y: Number(p.pos_y) };
    // Un premier filtre à l'allonge la plus longue du SRD courant (3 m) évite de lire les fiches de ceux qui sont loin.
    if (distance(ou, params.avant) > 3 + 0.01) continue;
    const pj = p.entity_id !== null && pjs.has(p.entity_id);
    const actions = pj ? null : await actionsDe(supabase, p, params.campaignId);
    if (!pj && (!actions || meilleureAuContact(actions) === null)) continue;
    const allonge = actions ? allongeDuPnj(actions) : CONTACT_METRES;
    if (!sortDeLAllonge({ avant: distance(ou, params.avant), apres: distance(ou, params.apres), allonge })) continue;
    offres.push({ ligne: p, usage: poserOffre(usage, partant.id, stamp) });
  }
  await ecrireComptes(supabase, { campaignId: params.campaignId, callerIsGm: params.callerIsGm, lignes: offres.map((o) => ({ id: o.ligne.id, usage: o.usage })) });
  return offres.map((o) => `${partant.label} quitte l'allonge de ${o.ligne.label} : attaque d'opportunité possible.`);
}

export type RefusOpportuniteTable = "not_found" | "forbidden" | "plus_en_attente";

/**
 * La réponse à une offre : le MJ pour toute ligne, une joueuse pour son personnage ou la créature qu'elle pilote.
 *
 * Coût : le combat, l'accès, les lignes (lecture signée pour une joueuse) ; à la frappe, la fiche de
 * l'attaquant, ses jets, une écriture de sa ligne, les écritures des PV ; une ligne de journal.
 */
export async function repondreOpportuniteALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; reactorId: string; moverId: string; frapper: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusOpportuniteTable }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "plus_en_attente" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.reactorId })) === "ok";
  if (!callerIsGm) {
    const mien = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    const vue = await listPlayerCombatViewRows(supabase, combat.id);
    const ligne = vue?.find((r) => r.id === params.reactorId);
    if (!ligne) return { ok: false, reason: "not_found" };
    if (ligne.side !== "ally" || ((mien === null || ligne.entity_id !== mien) && ligne.mine !== true)) return { ok: false, reason: "forbidden" };
  }
  const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const attaquant = lignes.find((l) => l.id === params.reactorId);
  const partant = lignes.find((l) => l.id === params.moverId);
  if (!attaquant || !partant) return { ok: false, reason: "not_found" };
  const usage = usageDe(attaquant);
  const stamp = turnStamp(combat.round, combat.turn_index);
  if (!offresOuvertes(usage.once, stamp).includes(partant.id) || !reactionLibreCeRound(usage, combat.round)) return { ok: false, reason: "plus_en_attente" };

  let faits: string[];
  let degats = 0;
  let apres = retirerOffre(usage, partant.id);
  if (!params.frapper) {
    faits = [`${attaquant.label} laisse partir ${partant.label}.`];
    await ecrireComptes(supabase, { campaignId: params.campaignId, callerIsGm, lignes: [{ id: attaquant.id, usage: apres }] });
  } else {
    const actions = await actionsDe(supabase, attaquant, params.campaignId);
    const attaque = actions ? meilleureAuContact(actions) : null;
    if (attaque) {
      const jet = resoudreAttaquePnj(attaque, partant.ac, serverRng);
      const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
      const verdict = jet.touche === null ? "" : ` contre CA ${partant.ac} — ${jet.touche ? "touché" : "raté"}`;
      faits = [
        `${attaquant.label} frappe ${partant.label} au passage (attaque d'opportunité) avec ${attaque.name} : ${jet.total} (dé : ${jet.naturel})${verdict}${jet.touche && jet.critique ? " — critique" : ""}.` +
          (jet.touche !== false ? ` Dégâts : ${jet.degats}${types ? ` ${types}` : ""}.` : ""),
      ];
      degats = jet.touche !== false ? jet.degats : 0;
    } else if (attaquant.entity_id) {
      const coup = await jetAuPassageDuPj(supabase, { campaignId: params.campaignId, locale: params.locale, entityId: attaquant.entity_id, label: attaquant.label, cible: { label: partant.label, ac: partant.ac } });
      faits = [coup.phrase];
      degats = coup.degats;
    } else {
      return { ok: false, reason: "plus_en_attente" };
    }
    apres = retirerOffre(usage, partant.id, stamp);
    await ecrireComptes(supabase, { campaignId: params.campaignId, callerIsGm, lignes: [{ id: attaquant.id, usage: apres }] });
    if (degats > 0) {
      const { changes } = await applyResolvedEffects(supabase, {
        campaignId: params.campaignId,
        callerId: params.userId,
        actor: null,
        scene: null,
        spend: null,
        effects: [{ action: "deal_damage", who: `participant:${partant.id}`, amount: degats }],
        note: "Attaque d'opportunité",
        fromEventId: null,
        combatId: combat.id,
        participants: lignes,
        ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
      });
      faits.push(...changes);
    }
  }
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: attaquant.id,
    // La ligne entière : « ↶ Annuler » la relit (ses PV, ses états…), le compte de tour n'y est pas rendu.
    before: attaquant,
    after: { ...attaquant, turn_usage: apres },
    note: faits.join(" "),
    actorUserId: params.userId,
    actor: callerIsGm ? "gm" : "player",
  });
  return { ok: true, faits };
}
