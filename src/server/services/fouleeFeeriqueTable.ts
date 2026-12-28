import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { aideMarker } from "@/src/core/rules/actionsCommunes";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { creatureProfile, fouleeDeLEsprit, varianteDeLEtiquette, zoneDeTenebresDeFoulee } from "@/src/core/rules/convocation";
import { distance } from "@/src/core/rules/geometry";
import { effetDEtatsDuSort } from "@/src/core/rules/npcSpells";
import { resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import { getClaimedCharacterEntityId, getCampaignById } from "@/src/server/repos/campaigns";
import { getCombatById, insertSummonedParticipant, listCombatParticipants, listPlayerCombatViewRows, setOwnPosition, type CombatParticipantRow } from "@/src/server/repos/combats";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { applySignedEngineChange, cleDesJetons, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { signerTeleport } from "@/src/server/services/jetonsDeDeplacement";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import { poserTenues, tenueDe } from "@/src/server/services/tenirEtatsALaTable";
import { reecrireLesUsagesDuTour, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/** Les usages « une fois » de la Foulée sur le compte de tour de l'esprit : prise ce tour, puis son humeur jouée. */
const ONCE_FOULEE = "foulee-feerique";
const ONCE_HUMEUR = "foulee-feerique:humeur";
/** La clé du cube de ténèbres de l'humeur espiègle et de son objet de sort (la même qu'en solo). */
const CLE_TENEBRES = "foulee-feerique-tenebres";

export type FouleeTableRefus = "not_found" | "not_running" | "no_character" | "not_yours" | "no_fey_step" | "not_now" | "no_target" | "too_far" | "forbidden";

export type FouleeTableResultat =
  | { ok: true; fait: string; humeur: "furibonde" | "rieuse" | "espiegle" | null; annonce: AnnonceDeDeplacement | null; maitreEntityId: string | null }
  | { ok: false; reason: FouleeTableRefus };

const etatsDe = (r: CombatParticipantRow): string[] => (Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : []);
const posDe = (r: CombatParticipantRow | undefined) => (r && r.pos_x !== null && r.pos_y !== null ? { x: Number(r.pos_x), y: Number(r.pos_y) } : null);

/**
 * V4-197 (Convocation de fée, à la table) — la Foulée féerique de l'esprit féerique, jouée par qui le pilote (sa
 * joueuse, ou le MJ), en deux gestes, comme en solo (`jouerLaFoulee`) :
 *
 * - `foulee` : l'action Bonus de l'esprit (une fois par tour), puis la pose de téléportation signée (sa portée, depuis
 *   sa place ; le point se choisit sur le plan, au nom de son maître). Furibonde, son humeur joue aussitôt : la marque
 *   d'avantage de l'action Aider sur sa propre ligne (consommée par sa prochaine attaque).
 * - `humeur`, après la téléportation, une fois : rieuse, une créature ennemie (`cibleId`) à 3 m ou moins, ni charmée
 *   ni immunisée, fait une sauvegarde de Sagesse (dé du serveur, règle 8) contre le DD du maître ; ratée, Charmée par
 *   le maître, 1 minute ou jusqu'à des dégâts. Espiègle, le cube de 3 m de ténèbres magiques sur sa place, porté par
 *   l'objet de sort du maître (la base n'accepte une invocation signée que d'un PJ), jusqu'à la fin du prochain tour
 *   de l'esprit.
 *
 * Coût (QUOTAS) : le combat, l'accès, les lignes (lecture signée d'une joueuse), la fiche de l'esprit et celle de son
 * maître, une écriture du compte de tour ; puis selon l'humeur une marque, ou une sauvegarde et un effet, ou une
 * invocation, une place et un effet ; une ligne de journal.
 */
export async function jouerLaFouleeALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; participantId: string; etape: "foulee" | "humeur"; cibleId?: string; userId: string; locale: Locale },
): Promise<FouleeTableResultat> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId, participantId: p.participantId })) === "ok";
  let lignes: CombatParticipantRow[];
  if (callerIsGm) lignes = await listCombatParticipants(supabase, combat.id);
  else {
    const mine = await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === p.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
    if (lignes.find((l) => l.id === p.participantId)?.controlled_by !== p.userId) return { ok: false, reason: "not_yours" };
  }
  const esprit = lignes.find((l) => l.id === p.participantId);
  const maitre = esprit?.summoned_by ? lignes.find((l) => l.id === esprit.summoned_by) : undefined;
  if (!esprit || !maitre?.entity_id) return { ok: false, reason: "not_found" };

  // Sa Foulée, lue de sa fiche (ses actions), avec l'humeur de sa forme (son étiquette) et le DD de son maître.
  const car = await getParticipantCharacteristics(supabase, { participant: esprit, campaignId: p.campaignId, locale: p.locale });
  if (car.kind !== "monster") return { ok: false, reason: "no_fey_step" };
  const ctx = await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale);
  const variante = varianteDeLEtiquette(car.statBlock, esprit.label);
  const dc = ctx ? creatureProfile(car.statBlock, actorNumbersFor(ctx, esprit.source_rule_key ?? ""), variante).save_dc : null;
  const foulee = fouleeDeLEsprit((car.actions?.actions ?? []).map((a) => ({ name: a.name, description: a.description ?? "" })), variante, dc);
  if (!foulee) return { ok: false, reason: "no_fey_step" };

  const ordre = Math.max(0, orderParticipants(lignes).findIndex((o) => o.id === esprit.id));
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ordre);
  const lu = zTurnUsage.safeParse(esprit.turn_usage);
  const once = (lu.success ? lu.data : EMPTY_TURN_USAGE).once;
  const journal = (note: string) => journalCombatEvent(supabase, combat, { target: "participant", targetId: esprit.id, before: esprit, after: esprit, note, actorUserId: p.userId, actor: callerIsGm ? "gm" : "player" });

  if (p.etape === "foulee") {
    if (once[ONCE_FOULEE] === stamp) return { ok: false, reason: "not_now" };
    const paye = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { participantId: esprit.id }, kind: "bonus", attacksPerAction: 1, once: [ONCE_FOULEE], callerIsGm, callerId: p.userId });
    if (paye?.interdit) return { ok: false, reason: "forbidden" };
    const depuis = posDe(esprit);
    const annonce: AnnonceDeDeplacement = { cause: foulee.nom, cible: esprit.label, metres: foulee.portee, sens: "teleporter" };
    const avecPose = depuis
      ? { ...annonce, pose: { jeton: signerTeleport({ combatId: combat.id, participantId: esprit.id, entityId: maitre.entity_id, porteeM: foulee.portee, decrit: false }, cleDesJetons()), participantId: esprit.id, porteeM: foulee.portee } }
      : annonce;
    let fait = `${esprit.label} use de sa ${foulee.nom} (action Bonus${paye?.over ? ", hors budget" : ""}) : elle se téléporte jusqu'à ${String(foulee.portee).replace(".", ",")} m.`;
    if (foulee.humeur === "furibonde") {
      const marque = aideMarker(esprit.id);
      if (!etatsDe(esprit).includes(marque)) {
        const avec = [...etatsDe(esprit), marque];
        if (callerIsGm) await patchCombatParticipant(supabase, { participantId: esprit.id, patch: { conditions: avec }, actorUserId: p.userId, note: fait });
        else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: esprit.id, conditions: avec }] });
      }
      await reecrireLesUsagesDuTour(supabase, { campaignId: p.campaignId, actor: { participantId: esprit.id }, callerIsGm }, (o, s) => ({ ...o, [ONCE_HUMEUR]: s }));
      fait += " Furibonde, elle a l'avantage à sa prochaine attaque.";
    }
    await journal(fait);
    return { ok: true, fait, humeur: foulee.humeur, annonce: avecPose, maitreEntityId: maitre.entity_id };
  }

  // L'humeur, après la téléportation de ce tour, une seule fois.
  if (once[ONCE_FOULEE] !== stamp || once[ONCE_HUMEUR] === stamp || (foulee.humeur !== "rieuse" && foulee.humeur !== "espiegle")) return { ok: false, reason: "not_now" };
  const ici = posDe(esprit);
  if (foulee.humeur === "rieuse") {
    const cible = lignes.find((l) => l.id === p.cibleId);
    if (!cible || cible.is_ally === esprit.is_ally || estObjetDeSort(cible) || (cible.hp_current ?? 1) <= 0 || etatsDe(cible).includes("charmed") || foulee.dc === null) return { ok: false, reason: "no_target" };
    const la = posDe(cible);
    if (ici && la && distance(ici, la) > 3 + 0.01) return { ok: false, reason: "too_far" };
    const campagne = await getCampaignById(supabase, p.campaignId);
    if (!campagne) return { ok: false, reason: "not_found" };
    const bonus = await targetSaveBonus(supabase, { target: cible, isPc: false, ability: "wis", campaignId: p.campaignId, worldId: campagne.world_id, locale: p.locale, source: { etats: ["charmed"] } });
    const jet = resoudreJetPnj(bonus.bonus, foulee.dc, serverRng, bonus.situation.avantage === "normal" ? null : bonus.situation.avantage);
    await reecrireLesUsagesDuTour(supabase, { campaignId: p.campaignId, actor: { participantId: esprit.id }, callerIsGm }, (o, s) => ({ ...o, [ONCE_HUMEUR]: s }));
    const detail = `sauvegarde de Sagesse : ${jet.automatique ? "ratée d'office" : `${jet.total} (dé : ${jet.naturel}) contre DD ${foulee.dc}`}`;
    if (jet.reussi) {
      const fait = `Rieuse, ${esprit.label} tente de charmer ${cible.label} d'un éclat de rire (${detail}), sans effet.`;
      await journal(fait);
      return { ok: true, fait, humeur: "rieuse", annonce: null, maitreEntityId: maitre.entity_id };
    }
    const effet = effetDEtatsDuSort({ sortKey: ONCE_FOULEE, nom: foulee.nom, porteur: `participant:${cible.id}`, lanceurId: maitre.id, etats: ["charmed"], concentration: false, repete: null, round: combat.round, rounds: 10, finSurDegats: true });
    await poserTenues(supabase, { campaignId: p.campaignId, callerIsGm, tenues: [{ participantId: cible.id, tenue: tenueDe(effet, ONCE_FOULEE) }] });
    const avec = [...etatsDe(cible), "charmed"];
    if (callerIsGm) await patchCombatParticipant(supabase, { participantId: cible.id, patch: { conditions: avec }, actorUserId: p.userId, note: `${cible.label} est Charmé (${foulee.nom})` });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: cible.id, conditions: avec }] });
    const fait = `Rieuse, ${esprit.label} charme ${cible.label} d'un éclat de rire (${detail}) : Charmé par ${maitre.label} et par elle, 1 minute ou jusqu'à ce qu'il subisse des dégâts.`;
    await journal(fait);
    return { ok: true, fait, humeur: "rieuse", annonce: null, maitreEntityId: maitre.entity_id };
  }

  // Espiègle : le cube sur sa place, porté par l'objet de sort de son maître ; sans place sur le plan, au récit.
  await reecrireLesUsagesDuTour(supabase, { campaignId: p.campaignId, actor: { participantId: esprit.id }, callerIsGm }, (o, s) => ({ ...o, [ONCE_HUMEUR]: s }));
  if (!ici) {
    const fait = `Espiègle, ${esprit.label} emplit de ténèbres magiques un cube de 3 m tout près d'elle, jusqu'à la fin de son prochain tour (pas de plan : au récit).`;
    await journal(fait);
    return { ok: true, fait, humeur: "espiegle", annonce: null, maitreEntityId: maitre.entity_id };
  }
  const label = `Ténèbres (${foulee.nom})`;
  const id = randomUUID();
  if (callerIsGm) await insertSummonedParticipant(supabase, { id, summoner: { ...maitre, pos_x: ici.x, pos_y: ici.y }, ruleKey: CLE_TENEBRES, label, ac: null, hpMax: null, controlledBy: null, sourceRuleKey: CLE_TENEBRES });
  else {
    await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "summon", id, summon: { summoner_id: maitre.id, rule_key: CLE_TENEBRES, label, ac: null, hp_max: null, source_rule_key: CLE_TENEBRES } }] });
    // La base la pose à la place du maître, pilotée par la joueuse : elle la mène à la place de l'esprit.
    await setOwnPosition(supabase, { participantId: id, x: ici.x, y: ici.y });
  }
  const effet = { ...effetDEtatsDuSort({ sortKey: CLE_TENEBRES, nom: label, porteur: `participant:${maitre.id}`, lanceurId: maitre.id, etats: [], concentration: false, repete: null, round: combat.round, jusquAuProchainTourDe: esprit.id }), zone: zoneDeTenebresDeFoulee() };
  await poserTenues(supabase, { campaignId: p.campaignId, callerIsGm, tenues: [{ participantId: maitre.id, tenue: tenueDe(effet, CLE_TENEBRES) }] });
  const fait = `Espiègle, ${esprit.label} emplit de ténèbres magiques un cube de 3 m autour d'elle, jusqu'à la fin de son prochain tour : aucune lumière ni vision dans le noir n'y perce.`;
  await journal(fait);
  return { ok: true, fait, humeur: "espiegle", annonce: null, maitreEntityId: maitre.entity_id };
}
