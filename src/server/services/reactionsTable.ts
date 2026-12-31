import "server-only";
import type { JouerLesOptions } from "@/src/server/services/optionsAuJet";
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
import { RIPOSTE_DU_CONVOQUE } from "@/src/core/rules/pouvoirsDuConvoque";
import { riposterALaTable } from "@/src/server/services/gestesDuConvoqueTable";
import { usageDe } from "@/src/server/services/opportunite";
import { prendreOffre } from "@/src/server/services/opportunitesTable";
import { applyResolvedEffects, resolveTargetedRoll } from "@/src/server/services/targetedRoll";
import { SORT_EN_ATTENTE } from "@/src/server/services/reactionsTableOffre";
import { composantesDuSort, contreursPossibles, jouerContresort } from "@/src/server/services/contresortPnj";
import { repondreContresortDuPj, sortDeMonstreEnAttente } from "@/src/server/services/monstresALaTable";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { targetedRollSchema } from "@/lib/combats/schemas";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { activationDeDanse, danserALaTable, placesDeLaDanse } from "@/src/server/services/deplacementExaltantTable";
import { deDeLOrdre, estUnOrdreDeDeplacement, poserReplacementSurOrdre } from "@/src/core/rules/ordreALAllie";
import { frappeDuCompagnon } from "@/src/server/services/ordreALAllieTable";
import { getCampaign } from "@/src/server/services/campaigns";
import { serverRng } from "@/src/server/services/rng";
import type { ChoixExaltants } from "@/src/core/rules/deplacementExaltant";
import { regleQuiAttire, regleQuiRattrape, regleQuiVenge } from "@/src/core/rules/reactionsAuxEvenements";
import { vengerALaTable } from "@/src/server/services/vengeanceAveuglante";
import { regleQuiSoigne, sansLeSoinEnAttente, soinsEnAttente } from "@/src/core/rules/soinDeFin";
import { phraseDeSoinBloque } from "@/src/core/rules/soinsBloques";
import { soignerUneLigne } from "@/src/server/services/soinDeFin";
import { attirerALaTable } from "@/src/server/services/branchesDeLArbreTable";
import { rattrapeursPossibles } from "@/src/server/services/chuteAZero";
import { rattraperLaTombee } from "@/src/server/services/rattrapage";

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
  params: {
    campaignId: string;
    combatId: string;
    userId: string;
    reactorId: string;
    sourceId: string;
    regle: string;
    reagir: boolean;
    locale: Locale;
    /** V4-211 : les options au jet du sort suspendu, quand il repart (fournies par la route : cycle d'imports). */
    jouerLesOptions?: JouerLesOptions;
    /** V4-162 */ tableDice?: readonly DeSaisi[];
    /** V4-197 (Déplacement exaltant) : les places choisies. */
    danse?: { barde: string; allie: { id: string; cle: string } | null; /** V4-197 (Frappes agiles, esquisse A) : frapper d'abord. */ frapper?: boolean };
    /** V4-197 (Illusion guérisseuse) : la ligne choisie pour le soin. */
    soigne?: string;
  }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReactionTable }> {
  const lu = await lireOffreALaTable(supabase, params);
  if (!lu.ok) return lu;
  const { combat, callerIsGm, lignes, reacteur, source, usage, stamp, offre } = lu;
  // V4-197 (Illusion guérisseuse, esquisse A) : le soin de fin de la réplique, sur la ligne choisie parmi celles figées.
  const regleSoigne = regleQuiSoigne(params.regle);
  if (regleSoigne) {
    const attente = soinsEnAttente(usage.once).find((s) => s.ruleKey === regleSoigne);
    const choisie = lignes.find((l) => l.id === (params.soigne ?? source.id));
    if (!attente || !choisie || !attente.ids.includes(choisie.id)) return { ok: false, reason: "plus_en_attente" };
    const retire = retirerOffreDeReaction(usage, offre);
    const apres = { ...retire, once: sansLeSoinEnAttente(retire.once, regleSoigne) };
    if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
    if (!params.reagir) return { ok: true, faits: [`${reacteur.label} ne soigne personne.`] };
    const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const estPj = choisie.entity_id !== null && pcIds.has(choisie.entity_id);
    const pris = await soignerUneLigne(supabase, { campaignId: params.campaignId, ligne: choisie, soin: attente.montant, estPj, direct: callerIsGm || (choisie.entity_id !== null && choisie.entity_id === reacteur.entity_id), callerId: params.userId, note: `${reacteur.label} : ${attente.montant} PV rendus` });
    const faits = [pris ? `${reacteur.label} soigne ${choisie.label} : ${attente.montant} PV rendus.` : phraseDeSoinBloque(choisie.label)];
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: reacteur.id, before: reacteur, after: { ...reacteur, turn_usage: apres }, note: faits.join(" "), actorUserId: params.userId, actor: callerIsGm ? "gm" : "player", restoreTurnUsage: true });
    return { ok: true, faits };
  }
  // V4-109 : Contresort d'un monstre, sur le sort suspendu d'un personnage ; le MJ seul en décide.
  if (params.regle === CONTRESORT) {
    // V4-127 : un personnage contre le sort d'un monstre (le sort attend sur la ligne du monstre) ; la joueuse répond pour le sien.
    if (sortDeMonstreEnAttente(source)) return repondreContresortDuPj(supabase, { campaignId: params.campaignId, combat, lignes, reacteur, lanceur: source, userId: params.userId, contrer: params.reagir, callerIsGm, locale: params.locale });
    if (!callerIsGm) return { ok: false, reason: "forbidden" };
    return repondreContresort(supabase, { campaignId: params.campaignId, combat, lignes, reacteur, lanceur: source, userId: params.userId, contrer: params.reagir, locale: params.locale, jouerLesOptions: params.jouerLesOptions });
  }
  // V4-197 (Instruction, Manœuvre tactique ; esquisse A) : l'ordre reçu d'un allié. Un PNJ allié (le MJ répond)
  // frappe de son bloc, ou se replace (le MJ pose son jeton) ; un PJ frappe de son arme, ou danse sur ses places.
  // Les PJ de la partie ne sont lus que pour un ordre (une Représailles n'en a pas besoin).
  const estUnOrdre = deDeLOrdre(params.regle) !== null || estUnOrdreDeDeplacement(params.regle);
  const allieEstPj = estUnOrdre && reacteur.entity_id !== null && (await listCampaignCharacters(supabase, params.campaignId)).some((c) => c.is_pc && c.entity_id === reacteur.entity_id);
  if (estUnOrdre && !allieEstPj) {
    if (!callerIsGm) return { ok: false, reason: "forbidden" };
    const retire = retirerOffreDeReaction(usage, offre, params.reagir ? stamp : undefined);
    // V4-197 (Manœuvre tactique) : le jeton que le MJ pose ensuite n'expose pas la cible de l'attaque (la marque du tour).
    const apres = params.reagir && estUnOrdreDeDeplacement(params.regle) ? { ...retire, once: poserReplacementSurOrdre(retire.once, stamp, source.id) } : retire;
    if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
    const faces = deDeLOrdre(params.regle);
    const campagne = await getCampaign(supabase, params.campaignId);
    const faits = !params.reagir
      ? [`${reacteur.label} laisse passer l'ordre.`]
      : faces !== null && campagne
        ? await frappeDuCompagnon(supabase, { campaignId: params.campaignId, combat, lignes, compagnon: reacteur, cible: source, faces, callerId: params.userId, callerIsGm, worldId: campagne.worldId, locale: params.locale })
        : [`${reacteur.label} se replace, de la moitié de sa Vitesse, sans attaque d'Opportunité de ${source.label} (les autres ennemis la gardent) : le MJ pose son jeton.`];
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: reacteur.id, before: reacteur, after: { ...reacteur, turn_usage: apres }, note: faits.join(" "), actorUserId: params.userId, actor: "gm", restoreTurnUsage: true });
    return { ok: true, faits };
  }
  // V4-258 (Riposte rageuse) : une créature convoquée répond à qui l'a blessée ; le MJ, ou la personne qui la pilote.
  if (params.regle === RIPOSTE_DU_CONVOQUE) return riposterALaTable(supabase, { campaignId: params.campaignId, userId: params.userId, reagir: params.reagir, locale: params.locale, combat, callerIsGm, lignes, convoque: reacteur, source, usage, stamp, offre });
  if (!reacteur.entity_id) return { ok: false, reason: "not_found" };
  // V4-197 (Revitalisation, proposée) : rattraper la créature tombée (la source de l'offre), encore à 0 PV.
  const regleRattrape = regleQuiRattrape(params.regle);
  if (regleRattrape) {
    const apres = retirerOffreDeReaction(usage, offre, params.reagir ? stamp : undefined);
    if (!params.reagir) {
      if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
      return { ok: true, faits: [`${reacteur.label} laisse ${source.label} à terre.`] };
    }
    const encore = (source.hp_current ?? 0) <= 0 ? await rattrapeursPossibles(supabase, { tombee: source, participants: lignes, round: combat.round, campaignId: params.campaignId, locale: params.locale }) : [];
    const lui = encore.find((r) => r.entityId === reacteur.entity_id && r.ruleKey === regleRattrape);
    if (!lui) return { ok: false, reason: "plus_en_attente" };
    if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
    const faits = await rattraperLaTombee(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      entityId: reacteur.entity_id,
      regle: regleRattrape,
      label: lui.label,
      pv: lui.pv,
      tombee: source,
      combatId: combat.id,
      lignes,
      scene: null,
      ...(callerIsGm ? {} : { signedWrites: { ownEntityIds: new Set([reacteur.entity_id]) } }),
    });
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: reacteur.id, before: reacteur, after: { ...reacteur, turn_usage: apres }, note: faits.join(" "), actorUserId: params.userId, actor: callerIsGm ? "gm" : "player", restoreTurnUsage: true });
    return { ok: true, faits };
  }
  // V4-197 (Vengeance aveuglante) : relever la créature qui va faire son jet contre la mort (sans Réaction), puis l'éclat.
  const regleVenge = regleQuiVenge(params.regle);
  if (regleVenge) {
    const apres = retirerOffreDeReaction(usage, offre);
    if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
    if (!params.reagir) return { ok: true, faits: [`${reacteur.label} laisse ${source.label} à son jet contre la mort.`] };
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const r = await vengerALaTable(supabase, { campaignId: params.campaignId, lignes, reacteur, source, regle: regleVenge, pcEntityIds, callerId: params.userId, callerIsGm, locale: params.locale });
    if (!r.ok) return r;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: reacteur.id, before: reacteur, after: { ...reacteur, turn_usage: apres }, note: r.faits.join(" "), actorUserId: params.userId, actor: callerIsGm ? "gm" : "player", restoreTurnUsage: true });
    return r;
  }
  // V4-197 (Branches de l'arbre) : attirer la créature qui commence son tour (sa sauvegarde, puis sa place près de lui).
  const regleAttire = regleQuiAttire(params.regle);
  if (regleAttire) {
    const apres = retirerOffreDeReaction(usage, offre, params.reagir ? stamp : undefined);
    if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
    if (!params.reagir) return { ok: true, faits: [`${reacteur.label} laisse ${source.label} où il est.`] };
    const r = await attirerALaTable(supabase, { campaignId: params.campaignId, combat, lignes, reacteur, source, regle: regleAttire, callerIsGm, locale: params.locale });
    if (!r.ok) return r;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: reacteur.id, before: reacteur, after: { ...reacteur, turn_usage: apres }, note: r.faits.join(" "), actorUserId: params.userId, actor: callerIsGm ? "gm" : "player", restoreTurnUsage: true });
    return r;
  }
  // V4-197 (Déplacement exaltant, esquisse B) : la danse se joue avec ses places.
  if (params.danse && !params.reagir) {
    const apres = retirerOffreDeReaction(usage, offre);
    if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
    return { ok: true, faits: [`${reacteur.label} laisse passer ${source.label}.`] };
  }
  if (params.reagir && params.danse) {
    const ctx = await resolveCharacterActionContext(supabase, reacteur.entity_id, params.campaignId, params.locale);
    const activation = ctx ? activationDeDanse(ctx, params.regle) : null;
    if (!ctx || !activation) return { ok: false, reason: "not_found" };
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const r = await danserALaTable(supabase, { campaignId: params.campaignId, combat, lignes, reacteur, source, ctx, activation, regle: params.regle, choix: params.danse, pcEntityIds, callerIsGm, userId: params.userId, locale: params.locale, ...(params.tableDice ? { tableDice: params.tableDice } : {}) });
    if (!r.ok) return r;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: reacteur.id, before: reacteur, after: reacteur, note: r.faits.join(" "), actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
    return r;
  }
  return repondreAUneRiposte(supabase, params, { combat, callerIsGm, lignes, reacteur, source, usage, stamp, offre });
}

/**
 * V4-197 — l'offre ouverte sous la ligne de qui réagit, et le droit d'y répondre : le MJ pour toute ligne, une
 * joueuse pour son personnage ; sa réaction encore libre ce round. Partagée par la réponse et les places de la danse.
 */
async function lireOffreALaTable(supabase: TypedClient, params: { campaignId: string; combatId: string; userId: string; reactorId: string; sourceId: string; regle: string }) {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false as const, reason: "not_found" as const };
  if (combat.status !== "running") return { ok: false as const, reason: "plus_en_attente" as const };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.reactorId })) === "ok";
  if (!callerIsGm) {
    const mien = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    const ligne = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.reactorId);
    if (!ligne) return { ok: false as const, reason: "not_found" as const };
    // V4-258 : la riposte d'une créature convoquée se répond par la personne qui la pilote.
    const pilotee = params.regle === RIPOSTE_DU_CONVOQUE && ligne.mine === true;
    if (ligne.side !== "ally" || (!pilotee && (mien === null || ligne.entity_id !== mien))) return { ok: false as const, reason: "forbidden" as const };
  }
  const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const reacteur = lignes.find((l) => l.id === params.reactorId);
  const source = lignes.find((l) => l.id === params.sourceId);
  if (!reacteur || !source) return { ok: false as const, reason: "not_found" as const };
  const usage = usageDe(reacteur);
  const stamp = turnStamp(combat.round, combat.turn_index);
  const offre = { regle: params.regle, sourceId: source.id };
  const ouverte = offresDeReaction(usage.once, stamp).some((o) => o.regle === offre.regle && o.sourceId === offre.sourceId);
  // V4-197 (Illusion guérisseuse) : le soin de fin n'est pas une réaction, il ne la demande pas libre.
  if (!ouverte || (regleQuiSoigne(params.regle) === null && !reactionLibreCeRound(usage, combat.round))) return { ok: false as const, reason: "plus_en_attente" as const };
  return { ok: true as const, combat, callerIsGm, lignes, reacteur, source, usage, stamp, offre };
}

/**
 * V4-197 (Déplacement exaltant) — les places de la danse offertes sous la ligne de qui réagit, pour la carte.
 * Coût : comme la réponse, sans écriture ; les fiches des alliés à portée.
 */
export async function placesDeLaDanseALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; reactorId: string; sourceId: string; regle: string; locale: Locale }
): Promise<{ ok: true; places: ChoixExaltants; label: string; /** V4-197 (Frappes agiles) : la case « Frapper d'abord » s'offre. */ frappe: boolean } | { ok: false; reason: RefusReactionTable }> {
  const lu = await lireOffreALaTable(supabase, params);
  if (!lu.ok) return lu;
  if (!lu.reacteur.entity_id) return { ok: false, reason: "not_found" };
  const ctx = await resolveCharacterActionContext(supabase, lu.reacteur.entity_id, params.campaignId, params.locale);
  const activation = ctx ? activationDeDanse(ctx, params.regle) : null;
  if (!ctx || !activation) return { ok: false, reason: "not_found" };
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  return { ok: true, frappe: ctx.sheet.agileStrikes === true && !estUnOrdreDeDeplacement(params.regle), label: activation.label[params.locale] ?? activation.label.fr ?? params.regle, places: await placesDeLaDanse(supabase, { campaignId: params.campaignId, combat: lu.combat, lignes: lu.lignes, reacteur: lu.reacteur, source: lu.source, ctx, activation, pcEntityIds, locale: params.locale }) };
}

/**
 * V4-197 (Illusion guérisseuse, esquisse A) — les lignes que le soin de fin peut viser (figées quand l'effet a pris
 * fin, la plus blessée en tête) et ses PV, pour la demande. Lecture seule ; mêmes droits que la réponse.
 */
export async function candidatsDuSoinALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; reactorId: string; sourceId: string; regle: string },
): Promise<{ ok: true; montant: number; candidats: { id: string; label: string }[] } | { ok: false; reason: RefusReactionTable }> {
  const regle = regleQuiSoigne(params.regle);
  if (!regle) return { ok: false, reason: "not_found" };
  const lu = await lireOffreALaTable(supabase, params);
  if (!lu.ok) return lu;
  const attente = soinsEnAttente(lu.usage.once).find((s) => s.ruleKey === regle);
  if (!attente) return { ok: false, reason: "plus_en_attente" };
  return { ok: true, montant: attente.montant, candidats: attente.ids.flatMap((id) => {
    const l = lu.lignes.find((x) => x.id === id);
    return l ? [{ id, label: l.label }] : [];
  }) };
}

/** V4-109 : la riposte (Représailles) ou son refus, après la lecture de l'offre. */
async function repondreAUneRiposte(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; reagir: boolean; locale: Locale; tableDice?: readonly DeSaisi[] },
  lu: { combat: CombatRow; callerIsGm: boolean; lignes: CombatParticipantRow[]; reacteur: CombatParticipantRow; source: CombatParticipantRow; usage: ReturnType<typeof usageDe>; stamp: string; offre: { regle: string; sourceId: string } }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReactionTable }> {
  const { combat, callerIsGm, lignes, reacteur, source, usage, stamp, offre } = lu;
  if (!reacteur.entity_id) return { ok: false, reason: "not_found" };
  let faits: string[];
  // V4-169 (ADR 0168) : l'offre se prend avant tout jet, en une fois dans la base ; la seconde réponse reçoit « plus en attente ».
  const apres = retirerOffreDeReaction(usage, offre, params.reagir ? stamp : undefined);
  if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
  let degats = 0;
  if (!params.reagir) {
    faits = [deDeLOrdre(offre.regle) !== null ? `${reacteur.label} laisse passer l'ordre de frapper ${source.label}.` : `${reacteur.label} ne rend pas le coup à ${source.label}.`];
  } else {
    const coup = await jetAuPassageDuPj(supabase, { callerId: params.userId, campaignId: params.campaignId, locale: params.locale, entityId: reacteur.entity_id, label: reacteur.label, cible: { label: source.label, ac: source.ac }, ...(params.tableDice ? { tableDice: params.tableDice } : {}) });
    // V4-197 (Instruction) : sur ordre, le dé de celui qui l'a donné s'ajoute aux dégâts d'une touche (dé du serveur).
    const facesDeLOrdre = deDeLOrdre(offre.regle);
    const enPlus = facesDeLOrdre !== null && coup.degats > 0 ? serverRng.nextInt(facesDeLOrdre) + 1 : 0;
    faits = [facesDeLOrdre !== null ? `Sur ordre : ${coup.phrase}${enPlus > 0 ? ` Le dé de l'ordre : +${enPlus}.` : ""}` : `Représailles : ${coup.phrase}`];
    degats = coup.degats + enPlus;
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
  p: { campaignId: string; combat: CombatRow; lignes: CombatParticipantRow[]; reacteur: CombatParticipantRow; lanceur: CombatParticipantRow; userId: string; contrer: boolean; locale: Locale; jouerLesOptions?: JouerLesOptions | undefined }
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
  const lance = await resolveTargetedRoll(supabase, { campaignId: p.campaignId, combatId: p.combat.id, callerId: p.userId, locale: p.locale, input, callerIsGm: true, contresortTranche: true, ...(p.jouerLesOptions ? { jouerLesOptions: p.jouerLesOptions } : {}) });
  if (!lance.ok) faits.push(`Le sort de ${p.lanceur.label} ne part pas (${lance.reason}).`);
  else faits.push(...lance.facts, ...lance.changes);
  return { ok: true, faits };
}
