import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { distance } from "@/src/core/rules/geometry";
import { DAMAGE_TYPE_LABELS_FR, resoudreAttaquePnj } from "@/src/core/rules/npcRolls";
import { lancerDes, nomSansMention } from "@/src/core/rules/pouvoirsDuConvoque";
import { cleDOffre, retirerOffreDeReaction, type OffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import type { TurnUsage } from "@/src/core/rules/rollWindow";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { poserDemiDeplacement } from "@/src/core/rules/vengeurImplacable";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { ecrireUsages, ecrireUsagesSignes } from "@/src/server/services/ecrireUsages";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { prendreOffre } from "@/src/server/services/opportunitesTable";
import { brulureALaTouche, lireLeConvoque } from "@/src/server/services/pouvoirsDuConvoqueTable";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { eclaterLesConvoques } from "@/src/server/services/zonesALaTable";
import { campDeLaLigne, posOf } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/** L'allonge des attaques de ces créatures : le contact. */
const CONTACT = 1.5;
const metres = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/**
 * V4-258 — la réponse à l'offre de riposte d'une créature convoquée : à portée de l'auteur des dégâts, elle le frappe
 * de l'attaque que sa fiche nomme (dés du serveur, règle 8) ; sinon elle peut faire la part de sa Vitesse vers lui, hors
 * de son tour et sans attaque d'opportunité (on pose son jeton). Sa Réaction est datée du même geste.
 *
 * Coût (QUOTAS) : la fiche de la créature et celle de son maître, l'écriture de l'offre, celles des PV, une ligne de journal.
 */
export async function riposterALaTable(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; reagir: boolean; locale: Locale; combat: CombatRow; callerIsGm: boolean; lignes: CombatParticipantRow[]; convoque: CombatParticipantRow; source: CombatParticipantRow; usage: TurnUsage; stamp: string; offre: OffreDeReaction },
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "not_found" | "plus_en_attente" }> {
  const lu = p.reagir ? await lireLeConvoque(supabase, { ligne: p.convoque, lignes: p.lignes, campaignId: p.campaignId, locale: p.locale }) : null;
  if (p.reagir && !lu?.riposte) return { ok: false, reason: "not_found" };
  const ici = posOf(p.convoque);
  const la = posOf(p.source);
  const aPortee = !ici || !la || distance(ici, la) <= CONTACT + 0.01;
  const riposte = lu?.riposte ?? null;
  const attaque = lu && riposte ? (lu.attaques.find((a) => nomSansMention(a.name).toLowerCase() === riposte.attaque.toLowerCase()) ?? lu.attaques.find((a) => a.melee)) : undefined;
  if (riposte && aPortee && !attaque) return { ok: false, reason: "not_found" };
  const retiree = retirerOffreDeReaction(p.usage, p.offre, p.reagir ? p.stamp : undefined);
  const apres = lu && riposte && !aPortee ? { ...retiree, once: poserDemiDeplacement(retiree.once, p.stamp, lu.vitesse * riposte.part) } : retiree;
  if (!(await prendreOffre(supabase, { campaignId: p.campaignId, id: p.convoque.id, cle: cleDOffre(p.offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };

  const faits: string[] = [];
  const effects: ResolvedEffect[] = [];
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  if (!lu || !riposte) faits.push(`${p.convoque.label} ne répond pas à ${p.source.label}.`);
  else if (!aPortee) faits.push(`${riposte.nom} : ${p.convoque.label} peut se déplacer de ${metres(lu.vitesse * riposte.part)} m vers ${p.source.label}, sans attaque d'opportunité.`);
  else if (attaque) {
    const jet = resoudreAttaquePnj(attaque, p.source.ac, serverRng, {}, "normal");
    const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
    faits.push(`${riposte.nom} : ${p.convoque.label} frappe ${p.source.label} avec ${attaque.name} : ${jet.total} (dé : ${jet.naturel})${p.source.ac === null ? "" : ` contre CA ${p.source.ac}, ${jet.touche ? "touché" : "raté"}`}.${jet.touche !== false ? ` Dégâts : ${jet.degats}${types ? ` ${types}` : ""}.` : ""}`);
    if (jet.touche !== false) {
      effects.push({ action: "deal_damage", who: `participant:${p.source.id}`, amount: jet.degats, ...(attaque.damage[0] ? { damage_type: attaque.damage[0].type } : {}), critical: jet.critique, by: `participant:${p.convoque.id}` });
      const rendu = await brulureALaTouche(supabase, { campaignId: p.campaignId, combatId: p.combat.id, cible: p.source, attaquant: p.convoque, pcEntityIds, callerIsGm: p.callerIsGm });
      effects.push(...rendu.effects);
      faits.push(...rendu.faits);
    }
  }
  if (effects.length > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId, callerId: p.userId, actor: null, scene: null, spend: null, effects, note: riposte?.nom ?? "Riposte", fromEventId: null, combatId: p.combat.id, participants: p.lignes,
      ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
    });
    faits.push(...changes);
  }
  await journalCombatEvent(supabase, p.combat, { target: "participant", targetId: p.convoque.id, before: p.convoque, after: { ...p.convoque, turn_usage: apres }, note: faits.join(" "), actorUserId: p.userId, actor: p.callerIsGm ? "gm" : "player", restoreTurnUsage: true });
  return { ok: true, faits };
}

export type RefusDeSoin = "not_found" | "not_running" | "no_character" | "not_yours" | "no_heal" | "spent" | "no_target" | "too_far" | "forbidden";

/**
 * V4-258 — le soin au contact qu'une créature convoquée donne une fois (`play.effects` : `heal`, une fois par jour), par
 * son action : le MJ, ou la personne qui la pilote. Les dés sont ceux du serveur, l'usage se note sur sa ligne.
 *
 * Coût (QUOTAS) : le combat, l'accès, les lignes (lecture signée d'une joueuse), la fiche de la créature et celle de
 * son maître ; une écriture du compte de tour, une des usages, celle des PV, une ligne de journal.
 */
export async function soignerAuContact(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; participantId: string; cibleId: string; userId: string; locale: Locale },
): Promise<{ ok: true; fait: string } | { ok: false; reason: RefusDeSoin }> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId, participantId: p.participantId })) === "ok";
  let lignes: CombatParticipantRow[];
  if (callerIsGm) lignes = await listCombatParticipants(supabase, combat.id);
  else {
    if (!(await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId }))) return { ok: false, reason: "no_character" };
    if (!(await listPlayerCombatViewRows(supabase, combat.id))?.some((r) => r.id === p.participantId)) return { ok: false, reason: "not_found" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
    if (lignes.find((l) => l.id === p.participantId)?.controlled_by !== p.userId) return { ok: false, reason: "not_yours" };
  }
  const convoque = lignes.find((l) => l.id === p.participantId);
  if (!convoque || (convoque.hp_current ?? 1) <= 0) return { ok: false, reason: "not_found" };
  const lu = await lireLeConvoque(supabase, { ligne: convoque, lignes, campaignId: p.campaignId, locale: p.locale });
  if (!lu?.soin) return { ok: false, reason: "no_heal" };
  const utilises = convoque.resources_used && typeof convoque.resources_used === "object" && !Array.isArray(convoque.resources_used) ? (convoque.resources_used as Record<string, number>) : {};
  if ((utilises[lu.soin.cle] ?? 0) > 0) return { ok: false, reason: "spent" };
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const cible = lignes.find((l) => l.id === p.cibleId);
  // « Une autre créature » : pas elle-même ; un objet de sort n'en est pas une.
  if (!cible || cible.id === convoque.id || estObjetDeSort(cible) || campDeLaLigne(cible, pcEntityIds) !== campDeLaLigne(convoque, pcEntityIds)) return { ok: false, reason: "no_target" };
  const ici = posOf(convoque);
  const la = posOf(cible);
  if (ici && la && distance(ici, la) > lu.soin.portee + 0.01) return { ok: false, reason: "too_far" };
  const paye = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { participantId: convoque.id }, kind: "action", attacksPerAction: 1, callerIsGm, callerId: p.userId });
  if (paye?.interdit) return { ok: false, reason: "forbidden" };
  const pv = lancerDes(lu.soin, serverRng);
  const suite = { ...utilises, [lu.soin.cle]: 1 };
  await (callerIsGm ? ecrireUsages(supabase, p.userId) : ecrireUsagesSignes(supabase, p.campaignId))(convoque.id, suite, lu.soin.nom);
  const { changes } = await applyResolvedEffects(supabase, {
    campaignId: p.campaignId, callerId: p.userId, actor: null, scene: null, spend: null, effects: [{ action: "heal", who: `participant:${cible.id}`, amount: pv }], note: lu.soin.nom, fromEventId: null, combatId: combat.id, participants: lignes,
    ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
  });
  const fait = [`${lu.soin.nom} : ${convoque.label} touche ${cible.label} et lui rend ${pv} PV${paye?.over ? " (hors budget)" : ""}.`, ...changes].join(" ");
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: convoque.id, before: convoque, after: { ...convoque, resources_used: suite }, note: fait, actorUserId: p.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, fait };
}

/**
 * V4-258 (Spasmes d'agonie) — le MJ vient de mettre à la main une créature convoquée à 0 PV : elle explose si sa fiche
 * le dit, et le journal le raconte. Coût : une lecture des lignes et des effets du combat ; rien d'autre sans explosion.
 */
export async function eclatApresCorrection(supabase: TypedClient, p: { campaignId: string; ligne: CombatParticipantRow; userId: string }): Promise<void> {
  if (estObjetDeSort(p.ligne)) return;
  try {
    const combat = await getCombatById(supabase, p.ligne.combat_id);
    if (!combat || combat.status !== "running") return;
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const phrases = await eclaterLesConvoques(supabase, { campaignId: p.campaignId, combatId: combat.id, ids: [p.ligne.id], lignes: await listCombatParticipants(supabase, combat.id), pcEntityIds, callerId: p.userId, callerIsGm: true });
    if (phrases.length > 0) await journalCombatEvent(supabase, combat, { target: "participant", targetId: p.ligne.id, before: null, after: null, note: phrases.join(" ; "), actorUserId: p.userId, actor: "gm" });
  } catch (err) {
    console.error("V4-258 : l'explosion d'une créature mise à 0 PV à la main n'a pas pu se jouer", err);
  }
}
