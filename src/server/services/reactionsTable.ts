import "server-only";
import type { DeSaisi } from "@/src/core/dice/deLaTable";
import { reponseDUnePersonne } from "@/src/server/services/reponseSaisieParLeMj";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { z } from "zod";
import type { Locale } from "@/src/i18n/request";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { cleDOffre, CONTRESORT, offresDeReaction, retirerOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp } from "@/src/core/rules/rollWindow";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { usageDe } from "@/src/server/services/opportunite";
import { prendreOffre } from "@/src/server/services/opportunitesTable";
import { applyResolvedEffects, resolveTargetedRoll } from "@/src/server/services/targetedRoll";
import { SORT_EN_ATTENTE } from "@/src/server/services/reactionsTableOffre";
import { composantesDuSort, contreursPossibles, jouerContresort } from "@/src/server/services/contresortPnj";
import { repondreContresortDuPj, sortDeMonstreEnAttente } from "@/src/server/services/monstresALaTable";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { targetedRollSchema } from "@/lib/combats/schemas";

type TypedClient = SupabaseClient<Database>;

export type RefusReactionTable = "not_found" | "forbidden" | "plus_en_attente";

/**
 * La réponse à l'offre : le MJ pour toute ligne, une joueuse pour son personnage. « Frapper » : sa
 * réaction datée, une attaque avec l'arme en main contre le monstre (dés du serveur, règle 8), ses
 * dégâts par le cœur commun ; « Pas cette fois » : l'offre tombe. Une ligne au journal (annulable).
 *
 * Coût : le combat, l'accès, les lignes (lecture signée pour une joueuse) ; à la frappe, la fiche du
 * personnage et ses jets, les écritures des PV ; une écriture de sa ligne ; une ligne de journal.
 */
export async function repondreReactionALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; reactorId: string; sourceId: string; regle: string; reagir: boolean; locale: Locale; /** V4-162 */ tableDice?: readonly DeSaisi[] }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReactionTable }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "plus_en_attente" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.reactorId })) === "ok";
  if (!callerIsGm) {
    const mien = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    const ligne = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.reactorId);
    if (!ligne) return { ok: false, reason: "not_found" };
    if (ligne.side !== "ally" || mien === null || ligne.entity_id !== mien) return { ok: false, reason: "forbidden" };
  }
  const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const reacteur = lignes.find((l) => l.id === params.reactorId);
  const source = lignes.find((l) => l.id === params.sourceId);
  if (!reacteur || !source) return { ok: false, reason: "not_found" };
  const usage = usageDe(reacteur);
  const stamp = turnStamp(combat.round, combat.turn_index);
  const offre = { regle: params.regle, sourceId: source.id };
  const ouverte = offresDeReaction(usage.once, stamp).some((o) => o.regle === offre.regle && o.sourceId === offre.sourceId);
  if (!ouverte || !reactionLibreCeRound(usage, combat.round)) return { ok: false, reason: "plus_en_attente" };
  // V4-109 : Contresort d'un monstre, sur le sort suspendu d'un personnage ; le MJ seul en décide.
  if (params.regle === CONTRESORT) {
    // V4-127 : un personnage contre le sort d'un monstre (le sort attend sur la ligne du monstre) ; la joueuse répond pour le sien.
    if (sortDeMonstreEnAttente(source)) return repondreContresortDuPj(supabase, { campaignId: params.campaignId, combat, lignes, reacteur, lanceur: source, userId: params.userId, contrer: params.reagir, callerIsGm, locale: params.locale });
    if (!callerIsGm) return { ok: false, reason: "forbidden" };
    return repondreContresort(supabase, { campaignId: params.campaignId, combat, lignes, reacteur, lanceur: source, userId: params.userId, contrer: params.reagir, locale: params.locale });
  }
  if (!reacteur.entity_id) return { ok: false, reason: "not_found" };

  let faits: string[];
  // V4-169 (ADR 0168) : l'offre se prend avant tout jet, en une fois dans la base ; la seconde réponse reçoit « plus en attente ».
  const apres = retirerOffreDeReaction(usage, offre, params.reagir ? stamp : undefined);
  if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
  let degats = 0;
  if (!params.reagir) {
    faits = [`${reacteur.label} ne rend pas le coup à ${source.label}.`];
  } else {
    const coup = await jetAuPassageDuPj(supabase, { campaignId: params.campaignId, locale: params.locale, entityId: reacteur.entity_id, label: reacteur.label, cible: { label: source.label, ac: source.ac }, ...(params.tableDice ? { tableDice: params.tableDice } : {}) });
    faits = [`Représailles : ${coup.phrase}`];
    degats = coup.degats;
  }
  if (degats > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${source.id}`, amount: degats }],
      note: "Représailles",
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
    });
    faits.push(...changes);
  }
  // V4-162 : la réponse d'une joueuse saisie par le MJ se dit au journal.
  if (callerIsGm && (await reponseDUnePersonne(supabase, params.campaignId, reacteur))) faits = [...faits, "Réponse saisie par le MJ."];
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: reacteur.id,
    before: reacteur,
    after: { ...reacteur, turn_usage: apres },
    note: faits.join(" "),
    actorUserId: params.userId,
    actor: callerIsGm ? "gm" : "player",
    restoreTurnUsage: true,
  });
  return { ok: true, faits };
}

const zSortEnAttente = z.object({ stamp: z.string(), input: targetedRollSchema });

/**
 * V4-109 (esquisse A, choix de l'auteur du 10 décembre 2026) — la réponse du MJ à l'offre de Contresort
 * d'un monstre. Toutes les offres sur ce sort et le sort suspendu sont retirés. « Contrer » : la réaction et
 * un usage du monstre, la sauvegarde de Constitution du lanceur (d20 du serveur) ; un échec dissipe le sort
 * sans dépenser son emplacement. Sinon, ou sur une réussite, le sort part tel qu'il a été demandé (rejoué
 * par le serveur, sans se suspendre une seconde fois). La demande relue est revalidée par son schéma, et
 * doit être un sort de la fiche du lanceur.
 */
async function repondreContresort(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: CombatParticipantRow[]; reacteur: CombatParticipantRow; lanceur: CombatParticipantRow; userId: string; contrer: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReactionTable }> {
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const usageLanceur = usageDe(p.lanceur);
  const brut = usageLanceur.once[SORT_EN_ATTENTE];
  let lu: z.infer<typeof zSortEnAttente> | null = null;
  if (brut) {
    try {
      const essai = zSortEnAttente.safeParse(JSON.parse(brut));
      lu = essai.success ? essai.data : null;
    } catch (e) {
      console.error("Sort suspendu illisible sur la ligne du lanceur", e);
    }
  }
  const valide =
    lu !== null &&
    lu.stamp === stamp &&
    lu.input.actor.kind === "character" &&
    lu.input.actor.entityId === p.lanceur.entity_id &&
    lu.input.action.kind === "spell" &&
    (lu.input.kind === "spell_attack" || lu.input.kind === "spell_save" || lu.input.kind === "heal" || lu.input.kind === "spell_effect");

  // Toutes les offres de Contresort sur ce sort tombent, et le sort suspendu quitte la ligne du lanceur.
  const offre = { regle: CONTRESORT, sourceId: p.lanceur.id };
  for (const l of p.lignes) {
    if (l.id === p.lanceur.id) continue;
    const u = usageDe(l);
    if (offresDeReaction(u.once, stamp).some((o) => o.regle === CONTRESORT && o.sourceId === p.lanceur.id)) {
      await updateCombatParticipant(supabase, l.id, { turnUsage: retirerOffreDeReaction(u, offre) as unknown as Json });
    }
  }
  const { [SORT_EN_ATTENTE]: _retire, ...resteDuLanceur } = usageLanceur.once;
  void _retire;
  await updateCombatParticipant(supabase, p.lanceur.id, { turnUsage: { ...usageLanceur, once: resteDuLanceur } as unknown as Json });
  if (!valide || lu === null || lu.input.actor.kind !== "character" || lu.input.action.kind !== "spell") return { ok: false, reason: "plus_en_attente" };
  const input = lu.input;
  const action = lu.input.action;
  const entityId = lu.input.actor.entityId;

  const faits: string[] = [];
  const ctx = await resolveCharacterActionContext(supabase, entityId, p.campaignId, p.locale);
  if (p.contrer && ctx) {
    const possibles = await contreursPossibles(supabase, {
      campaignId: p.campaignId,
      combatId: p.combat.id,
      casterEntityId: entityId,
      niveauDuSort: action.slotLevel,
      composantes: await composantesDuSort(supabase, { rulesetId: ctx.rulesetId, spellKey: action.spellKey }),
      lignes: p.lignes,
      locale: p.locale,
    });
    const contreur = possibles?.contreurs.find((c) => c.ligne.id === p.reacteur.id);
    if (contreur && possibles) {
      const nomDuSort = (await resolveRuleNames(supabase, ctx.rulesetId, p.locale, [action.spellKey])).get(action.spellKey) ?? action.spellKey;
      const issue = await jouerContresort(supabase, contreur, { combat: possibles.combat, casterName: p.lanceur.label, spellLabel: nomDuSort, bonusCon: () => ctx.sheet.savingThrows.con.mod, callerId: p.userId });
      faits.push(...issue.faits);
      if (issue.annule) {
        await journalCombatEvent(supabase, p.combat, { target: "participant", targetId: p.lanceur.id, before: p.lanceur, after: p.lanceur, note: faits.join(" "), actorUserId: p.userId, actor: "gm" });
        return { ok: true, faits };
      }
    } else {
      faits.push(`${p.reacteur.label} ne peut plus contrer : le sort part.`);
    }
  } else if (!p.contrer) {
    faits.push(`${p.reacteur.label} laisse passer le sort de ${p.lanceur.label}.`);
  }
  const lance = await resolveTargetedRoll(supabase, { campaignId: p.campaignId, combatId: p.combat.id, callerId: p.userId, locale: p.locale, input, callerIsGm: true, contresortTranche: true });
  if (!lance.ok) faits.push(`Le sort de ${p.lanceur.label} ne part pas (${lance.reason}).`);
  else faits.push(...lance.facts, ...lance.changes);
  return { ok: true, faits };
}
