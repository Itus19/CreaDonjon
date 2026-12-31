import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { DECLENCHEUR_FR, pretOuvert, retirerPret, type ActionPrepareeKind, type Declencheur } from "@/src/core/rules/actionPreparee";
import { CONTACT_METRES, distance } from "@/src/core/rules/geometry";
import { DAMAGE_TYPE_LABELS_FR, empecheDAgir, moyenneDegats, npcAttacks, resoudreAttaquePnj, type NpcAttack } from "@/src/core/rules/npcRolls";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { EMPTY_TURN_USAGE, turnStamp, zTurnUsage, type TurnUsage } from "@/src/core/rules/rollWindow";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, orderParticipants } from "@/src/server/services/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { preparerPour } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-67 (esquisse A, choix de l'auteur, 9 décembre 2026) — Se tenir prêt à la
 * table. Préparer : le MJ pour n'importe quel participant (le menu de sa
 * ligne), une joueuse pour son seul PJ ; l'action se paie, la préparation se
 * pose sur la ligne (`turn_usage.once`, `poserPret`). Pendant le tour d'un
 * ennemi, le suivi du MJ la rappelle sous la ligne ; « frapper » la joue ici
 * avec la réaction de celui qui la tient, contre celui dont c'est le tour.
 *
 * - Une attaque : le serveur lance le coup et les dégâts (règle 8) — la
 *   meilleure attaque au contact d'une fiche de monstre, l'arme d'un PJ (au
 *   contact, ou à distance si les jetons sont loin).
 * - Un déplacement : la réaction est datée ; le MJ déplace le jeton.
 * - Un sort : la réaction est datée ; le sort part de la fiche (à la table,
 *   son emplacement se dépense quand il part).
 *
 * Perdue au début du tour suivant de celui qui la tient (sa date ne
 * correspond plus). « Pas encore » ne touche à rien.
 */

const usageDe = (p: CombatParticipantRow): TurnUsage => {
  const lu = zTurnUsage.safeParse(p.turn_usage);
  return lu.success ? lu.data : EMPTY_TURN_USAGE;
};

const LIBELLE: Record<ActionPrepareeKind, string> = { attaque: "une attaque", recul: "un déplacement", sort: "un sort" };

export type RefusPret = "not_found" | "not_running" | "no_character" | "not_yours" | "plus_en_attente" | "forbidden";

/**
 * Préparer. Coût (docs/QUOTAS.md) : le combat, l'accès, la ligne (ou la vue de
 * la joueuse), la fiche d'un PJ, une écriture du compte de tour, une ligne de journal.
 */
export async function preparerALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; declencheur: Declencheur; action: ActionPrepareeKind; userId: string; locale: Locale }
): Promise<{ ok: true; over: boolean; interdit: string | null } | { ok: false; reason: RefusPret }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";
  let row: CombatParticipantRow | undefined;
  if (callerIsGm) {
    const lu = await getCombatParticipantById(supabase, params.participantId);
    row = lu && lu.combat_id === combat.id ? lu : undefined;
  } else {
    const mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    row = (await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id })).find((l) => l.id === params.participantId);
  }
  if (!row) return { ok: false, reason: "not_found" };
  const ctx = row.entity_id ? await resolveCharacterActionContext(supabase, row.entity_id, params.campaignId, params.locale) : null;
  const paye = await preparerPour(supabase, { campaignId: params.campaignId, actor: { participantId: row.id }, declencheur: params.declencheur, action: params.action, attacksPerAction: ctx?.sheet.attacksPerAction ?? 1, callerIsGm, callerId: params.userId });
  const interdit = paye?.interdit ?? null;
  const note = interdit
    ? `${row.label} ne peut pas prendre l'action Se tenir prêt (${interdit}).`
    : `${row.label} tient une action prête${paye?.over ? " (hors budget)" : ""} : ${LIBELLE[params.action]}, ${DECLENCHEUR_FR[params.declencheur]}.`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: row.id, before: row, after: row, note, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, over: paye?.over === true, interdit };
}

/** Ses actions écrites : le bloc de stats de sa fiche du wiki, ou la fiche de monstre du ruleset. */
async function actionsDe(supabase: TypedClient, p: CombatParticipantRow, campaignId: string, locale: Locale): Promise<{ name: string; text: string }[] | null> {
  if (p.source_kind === "entity" && p.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    return lu?.success ? lu.data.actions : null;
  }
  if (p.source_kind === "statblock" && p.rule_key) {
    const car = await getParticipantCharacteristics(supabase, { participant: p, campaignId, locale });
    return car.kind === "monster" ? (car.actions?.actions ?? []).map(actionDeFiche) : null;
  }
  return null;
}

const meilleureAuContact = (actions: readonly { name: string; text: string }[]): NpcAttack | null =>
  [...npcAttacks(actions).filter((a) => a.melee)].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0] ?? null;

/**
 * Déclencher, depuis le rappel du MJ : `participantId` joue ce qu'il tenait
 * prêt contre `cibleId` (celui dont c'est le tour), avec sa réaction.
 *
 * Coût : le combat, l'accès, les lignes ; pour une attaque, la fiche de celui
 * qui frappe et ses jets ; une écriture de sa ligne, les écritures des PV ;
 * une ligne de journal (annulable : elle rend son compte de tour).
 */
export async function declencherALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; cibleId: string; userId: string; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusPret }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  // Le rappel est celui du MJ (esquisse A) : lui seul le joue.
  if ((await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) !== "ok") return { ok: false, reason: "forbidden" };
  const lignes = await listCombatParticipants(supabase, combat.id);
  const tient = lignes.find((l) => l.id === params.participantId);
  const cible = lignes.find((l) => l.id === params.cibleId);
  if (!tient || !cible) return { ok: false, reason: "not_found" };
  const ordre = orderParticipants(lignes);
  const usage = usageDe(tient);
  const sonTour = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, ordre.findIndex((o) => o.id === tient.id)));
  const pret = pretOuvert(usage.once, sonTour);
  const conditions = Array.isArray(tient.conditions) ? tient.conditions.filter((c): c is string => typeof c === "string") : [];
  if (!pret || !reactionLibreCeRound(usage, combat.round) || (tient.hp_current ?? 1) <= 0 || empecheDAgir(conditions, [], await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) !== null) return { ok: false, reason: "plus_en_attente" };

  const faits: string[] = [];
  let degats = 0;
  if (pret.action === "attaque") {
    // Une fiche de monstre (bloc de stats) frappe de sa meilleure attaque au contact ; un personnage, de son arme.
    const actions = await actionsDe(supabase, tient, params.campaignId, params.locale);
    const attaque = actions ? meilleureAuContact(actions) : null;
    if (attaque) {
      const jet = resoudreAttaquePnj(attaque, cible.ac, serverRng);
      const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
      const verdict = jet.touche === null ? "" : ` contre CA ${cible.ac} — ${jet.touche ? "touché" : "raté"}`;
      faits.push(`${tient.label} frappe ${cible.label} (action préparée) avec ${attaque.name} : ${jet.total} (dé : ${jet.naturel})${verdict}${jet.touche && jet.critique ? " — critique" : ""}.` + (jet.touche !== false ? ` Dégâts : ${jet.degats}${types ? ` ${types}` : ""}.` : ""));
      degats = jet.touche !== false ? jet.degats : 0;
    } else if (tient.entity_id) {
      const loin = tient.pos_x !== null && tient.pos_y !== null && cible.pos_x !== null && cible.pos_y !== null && distance({ x: Number(tient.pos_x), y: Number(tient.pos_y) }, { x: Number(cible.pos_x), y: Number(cible.pos_y) }) > CONTACT_METRES + 0.01;
      const coup = await jetAuPassageDuPj(supabase, { callerId: params.userId, campaignId: params.campaignId, locale: params.locale, entityId: tient.entity_id, label: tient.label, cible: { label: cible.label, ac: cible.ac }, preparee: { distance: loin } });
      if (coup.sansArme) return { ok: true, faits: [coup.phrase] };
      faits.push(coup.phrase);
      degats = coup.degats;
    } else {
      return { ok: false, reason: "plus_en_attente" };
    }
  } else if (pret.action === "recul") {
    faits.push(`${cible.label} déclenche l'action préparée : ${tient.label} se déplace avec sa réaction (jusqu'à sa Vitesse ; déplace son jeton).`);
  } else {
    faits.push(`${cible.label} déclenche l'action préparée : ${tient.label} libère son sort avec sa réaction (lance-le depuis sa fiche).`);
  }

  const apres: TurnUsage = { ...usage, once: retirerPret(usage.once), reaction_at: turnStamp(combat.round, combat.turn_index) };
  await updateCombatParticipant(supabase, tient.id, { turnUsage: apres as unknown as Json });
  if (degats > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${cible.id}`, amount: degats }],
      note: "Action préparée",
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      gmJournal: true,
    });
    faits.push(...changes);
  }
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: tient.id,
    before: tient,
    after: { ...tient, turn_usage: apres },
    note: faits.join(" "),
    actorUserId: params.userId,
    actor: "gm",
    restoreTurnUsage: true,
  });
  return { ok: true, faits };
}
