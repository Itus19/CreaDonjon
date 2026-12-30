import "server-only";
import { marquesDeSoinsEteintes, soinsBloques } from "@/src/core/rules/soinsBloques";
import { effondrerLesZonesDe, eteindreLesFeuxDe } from "@/src/server/services/toileEnFeu";
import { descentesDouces } from "@/src/server/services/volALaTable";
import { attaquesGardees, MARQUE_DESARME } from "@/src/core/rules/desarmement";
import { actionsDeLaLigne } from "@/src/server/services/desarmementALaTable";
import { offrirLaReapparition, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { offrirLesDansesDeFinDeTour } from "@/src/server/services/deplacementExaltantTable";
import { offrirLesBranchesAuDebutDuTour } from "@/src/server/services/branchesDeLArbreTable";
import { offrirLesVengeancesAuDebutDuTour } from "@/src/server/services/vengeanceAveuglante";
import { afflictionsAuDebutDuTour, propagationAuDebutDuTour } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { tirerLaConduiteALaBascule } from "@/src/server/services/conduiteALaBascule";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { fireTriggersForCharacter } from "@/src/server/services/triggerRuntime";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { advanceCombatTurn, journalCombatEvent, orderParticipants, patchCombatParticipant } from "@/src/server/services/combats";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { soinsSansReponse } from "@/src/server/services/soinDeFin";
import { chutesDeSelleALaTable } from "@/src/server/services/selleALaTable";
import { getCampaign } from "@/src/server/services/campaigns";
import { deriveDesZones, LE_LONG_DE_LA_LIGNE, zonesALaBascule } from "@/src/server/services/zonesALaTable";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { desDEjection, lancerDes, traverseLesObjets } from "@/src/core/rules/pouvoirsDuConvoque";
import { sortieDeLObjet } from "@/src/core/rules/obstaclesDuCombat";
import { lireObstacles } from "@/src/server/services/obstaclesDuCombat";
import { effectFromRow, finissentEnPleineLumiere, traverseLesCreatures } from "@/src/core/rules/durableEffects";
import { clignoteALaFinDuTour, MARQUE_ETHERE, phraseDuClignotement, placeDuRetour, placeHorsDesEspaces } from "@/src/core/rules/clignotement";
import { effetsRompusParLaDistance, phraseDeLaSeparation } from "@/src/core/rules/separation";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { lumiereEnPlace } from "@/src/server/services/combatPerception";
import { serverRng } from "@/src/server/services/rng";
import { debutDeTourDeCreature } from "@/src/server/services/creaturesLegendaires";
import { auraAuDebutDuTour } from "@/src/server/services/auraALaTable";
import { ventALaBascule, verglasALaBascule } from "@/src/server/services/milieuALaTable";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-70 — le début du tour d'un personnage, en combat : ses déclencheurs
 * `turn_start` partent enfin (la bascule de la table ne connaissait que ceux
 * des monstres, `combatTriggers.ts` ; le solo, aucun).
 *
 * Ce qu'ils peuvent faire ici, d'après les règles qui en portent aujourd'hui :
 * - **Héros du champ d'honneur** (Champion 10) : l'Inspiration héroïque, si le
 *   personnage ne l'a pas (`grant_inspiration` ; l'état du tour ne la porte
 *   pas, ADR 0050, elle s'écrit donc ici sur l'état de jeu) ;
 * - **Survivant, Ralliement héroïque** (Champion 18) : des PV, s'il est en sang
 *   et a au moins 1 PV (la condition est dans la donnée).
 * Le reste passe par le cœur commun (`applyResolvedEffects`), comme un tour.
 *
 * Coût (docs/QUOTAS.md) : la fiche du personnage (si l'appelant ne l'a pas
 * déjà) et ses déclencheurs, une fois par tour de combat du personnage ; une
 * écriture seulement si une règle change quelque chose. Une panne ne casse
 * jamais le tour : elle se voit en console, et le tour continue.
 */
export async function debutDuTourDuPersonnage(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    combatId: string;
    locale: Locale;
    /** La table : l'appelant est le MJ (journal à deux versions). Le solo : non. */
    gmJournal?: boolean;
    ctx?: CharacterActionContext;
    /** V4-172 (Autosubsistance) : la fin de son tour plutôt que le début ; absent, le début. */
    moment?: "turn_start" | "turn_end";
  }
): Promise<string[]> {
  const moment = params.moment ?? "turn_start";
  // V4-94 : un poison qui se refait au début du tour (Fumées d'othur), avant ses déclencheurs.
  const faitsDuPoison: string[] = [];
  if (moment === "turn_start") {
    try {
      faitsDuPoison.push(...(await afflictionsAuDebutDuTour(supabase, { campaignId: params.campaignId, callerId: params.callerId, entityId: params.entityId, participantId: null, moteur: MOTEUR_DES_AFFLICTIONS })));
    } catch (err) {
      console.error("Afflictions au début du tour impossibles", params.entityId, err);
    }
  }
  try {
    const ctx = params.ctx ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));
    if (!ctx) return [];
    const runtime = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    const out = await fireTriggersForCharacter(supabase, {
      rulesetId: ctx.rulesetId,
      subject: params.entityId,
      sheet: ctx.sheet,
      runtime,
      event: { event: moment, subject: params.entityId },
      garde: { entityId: params.entityId, campaignId: params.campaignId, actorUserId: params.callerId },
    });
    if (out.effects.length === 0) return faitsDuPoison;

    const faits: string[] = [...faitsDuPoison];
    // L'Inspiration héroïque : « quand vous commencez votre tour sans elle ». Une seule, quel que soit le plafond de la table.
    const inspiration = out.effects.some((e) => e.action === "grant_inspiration" && e.who === params.entityId);
    if (inspiration && runtime.inspiration < 1) {
      await applyRuntimeStateChange(supabase, {
        entityId: params.entityId,
        campaignId: params.campaignId,
        patch: { inspiration: 1 },
        note: `Début du tour — ${ctx.entityName} : Inspiration héroïque`,
        sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
        actor: "system",
        actorUserId: params.callerId,
      });
      faits.push(`${ctx.entityName} gagne l'Inspiration héroïque.`);
    }

    const reste: ResolvedEffect[] = out.effects.filter((e) => e.action !== "grant_inspiration");
    if (reste.length > 0) {
      const { changes } = await applyResolvedEffects(supabase, {
        campaignId: params.campaignId,
        callerId: params.callerId,
        actor: { entityId: params.entityId, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value },
        scene: null,
        spend: null,
        effects: reste,
        note: `${moment === "turn_end" ? "Fin" : "Début"} du tour — ${ctx.entityName}`,
        fromEventId: null,
        combatId: params.combatId,
        ...(params.gmJournal ? { gmJournal: true } : {}),
      });
      faits.push(...changes);
    }
    return faits;
  } catch (err) {
    console.error("Déclencheurs du début de tour du personnage impossibles", params.entityId, err);
    return faitsDuPoison;
  }
}

/**
 * V4-70 — le tour suivant à la table, puis le début du tour du personnage qui
 * entre (s'il en est un). Hors de `combats.ts`, qui ne peut pas dépendre du
 * cœur d'application (`targetedRoll.ts` en dépend déjà). Coût : les lignes du
 * combat et les personnages de la campagne, relus après la bascule (deux
 * lectures), puis, pour un personnage, ce que dit `debutDuTourDuPersonnage`.
 */
export async function advanceCombatTurnWithPcStart(supabase: TypedClient, params: { combatId: string; actorUserId: string }) {
  const avant = await getCombatById(supabase, params.combatId);
  const lignesAvant = avant ? await listCombatParticipants(supabase, avant.id) : [];
  // V4-172 (Autosubsistance) : la fin du tour d'un personnage qui sort, s'il porte un état (seul cas où un déclencheur de fin de tour sert aujourd'hui).
  const sortantAvant = avant && avant.status === "running" ? orderParticipants(lignesAvant)[avant.turn_index] : undefined;
  if (avant && sortantAvant?.entity_id && Array.isArray(sortantAvant.conditions) && sortantAvant.conditions.length > 0) {
    await debutDuTourDuPersonnage(supabase, { entityId: sortantAvant.entity_id, campaignId: avant.campaign_id, callerId: params.actorUserId, combatId: avant.id, locale: "fr", gmJournal: true, moment: "turn_end" });
  }
  const combat = await advanceCombatTurn(supabase, params);
  const [lus, personnages] = await Promise.all([listCombatParticipants(supabase, combat.id), listCampaignCharacters(supabase, combat.campaign_id)]);
  let participants = lus;
  // V4-197 (Illusion guérisseuse, esquisse A) : une demande de soin restée sans réponse ce tour : la créature cochée est soignée.
  if (combat.status === "running") {
    try {
      const pcIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
      const soins = await soinsSansReponse(supabase, { campaignId: combat.campaign_id, combat, lignes: participants, pcIds, callerId: params.actorUserId });
      if (soins.length > 0) {
        await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: soins.join(" ; "), actorUserId: params.actorUserId, actor: "gm" });
        participants = await listCombatParticipants(supabase, combat.id);
      }
    } catch (err) {
      console.error("Soins de fin sans réponse impossibles", combat.id, err);
    }
  }
  // V4-188 (esquisse 1A) : en filet, les chutes de selle que rien n'a encore demandées (un état posé ailleurs). Lignes déjà lues.
  if (combat.status === "running") {
    try {
      await chutesDeSelleALaTable(supabase, { campaignId: combat.campaign_id, combatId: combat.id, userId: params.actorUserId, callerIsGm: true, locale: "fr", lignes: lus });
    } catch (err) {
      console.error("Chutes de selle au tour impossibles", err);
    }
  }
  // V4-181 : au début de son tour, les zones de l'entrant qui dérivent (Brume mortelle) s'éloignent de lui, avant ses coups de début de tour.
  // Rien n'est lu sans objet de sort posé ; une panne n'emporte pas la bascule.
  const entrantDeDerive = orderParticipants(participants)[combat.turn_index];
  if (avant && avant.status === "running" && entrantDeDerive && participants.some((l) => l.summoned_by === entrantDeDerive.id && l.pos_x !== null)) {
    try {
      const campagne = await getCampaign(supabase, combat.campaign_id);
      const pcEntityIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
      const phrases = campagne
        ? await deriveDesZones(supabase, { campaignId: combat.campaign_id, worldId: campagne.worldId, combat, lignes: participants, pcEntityIds, starting: entrantDeDerive, callerId: params.actorUserId, callerIsGm: true })
        : [];
      if (phrases.length > 0) {
        await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: phrases.join(" ; "), actorUserId: params.actorUserId, actor: "gm" });
        participants = await listCombatParticipants(supabase, combat.id);
      }
    } catch (err) {
      console.error("Dérive des zones au début du tour impossible", combat.id, err);
    }
  }
  // V4-108 (D5, D11) : la fin du tour du sortant et le début du tour de l'entrant dans les zones qui durent
  // (Esprits gardiens, Toile d'araignée), et leurs effets de chaque tour. Une panne n'emporte pas la bascule.
  if (avant && avant.status === "running") {
    try {
      const campagne = await getCampaign(supabase, combat.campaign_id);
      const pcEntityIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
      const sortantId = orderParticipants(lignesAvant)[avant.turn_index]?.id;
      const entrantId = orderParticipants(participants)[combat.turn_index]?.id;
      // V4-195 (Toile d'araignée) : un round a passé depuis le feu que l'entrant a mis à une toile : il s'éteint.
      if (entrantId) {
        const eteints = [
          ...(await eteindreLesFeuxDe(supabase, { campaignId: combat.campaign_id, combatId: combat.id, lignes: participants, pcEntityIds, callerIsGm: true, ligneId: entrantId })).phrases,
          // Et la toile qu'il a posée sans appui s'effondre : son sort prend fin.
          ...(await effondrerLesZonesDe(supabase, { campaignId: combat.campaign_id, combatId: combat.id, lignes: participants, pcEntityIds, callerIsGm: true, ligneId: entrantId })),
          // V4-195 (Lévitation) : la créature suspendue dont le sort est fini redescend doucement au sol.
          ...(await descentesDouces(supabase, { campaignId: combat.campaign_id, lignes: participants, pcEntityIds, actorUserId: params.actorUserId })),
        ];
        if (eteints.length > 0) {
          await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: eteints.join(" ; "), actorUserId: params.actorUserId, actor: "gm" });
          participants = await listCombatParticipants(supabase, combat.id);
        }
      }
      if (campagne) {
        const phrases = await zonesALaBascule(supabase, {
          campaignId: combat.campaign_id,
          worldId: campagne.worldId,
          combat: avant,
          lignes: participants,
          pcEntityIds,
          sortant: participants.find((l) => l.id === sortantId),
          entrant: participants.find((l) => l.id === entrantId),
          suivant: { round: combat.round, turnIndex: combat.turn_index },
          callerId: params.actorUserId,
        });
        if (phrases.length > 0) participants = await listCombatParticipants(supabase, combat.id);
        // V4-187 : une poussée de la Bourrasque ne bouge aucun jeton à la table ; le journal l'annonce, la table place le jeton.
        const poussees = phrases.filter((x) => x.includes(LE_LONG_DE_LA_LIGNE));
        if (poussees.length > 0) await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: poussees.join(" ; "), actorUserId: params.actorUserId, actor: "gm" });
      }
    } catch (err) {
      console.error("Zones et effets de chaque tour à la bascule impossibles", combat.id, err);
    }
  }
  // V4-197 (Déplacement exaltant) : un ennemi finit son tour au contact d'un personnage qui peut danser loin de lui :
  // l'offre se pose sous la ligne du personnage. Rien n'est lu sans personnage posé à 1,50 m ; une panne n'emporte pas la bascule.
  if (avant && avant.status === "running" && sortantAvant && combat.status === "running") {
    try {
      const pcEntityIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
      const sortant = participants.find((l) => l.id === sortantAvant.id);
      const phrases = sortant ? await offrirLesDansesDeFinDeTour(supabase, { campaignId: combat.campaign_id, combat, lignes: participants, sortant, pcEntityIds, locale: "fr" }) : [];
      if (phrases.length > 0) {
        await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: phrases.join(" ; "), actorUserId: params.actorUserId, actor: "gm" });
        participants = await listCombatParticipants(supabase, combat.id);
      }
    } catch (err) {
      console.error("Offre de Déplacement exaltant impossible", combat.id, err);
    }
  }
  // V4-197 (Branches de l'arbre) : un ennemi commence son tour ; chaque personnage qui peut l'attirer près de lui
  // reçoit l'offre sous sa ligne. Rien n'est lu au tour d'un allié ; une panne n'emporte pas la bascule.
  if (avant && avant.status === "running" && combat.status === "running") {
    try {
      const pcEntityIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
      const entrant = orderParticipants(participants)[combat.turn_index];
      const phrases = entrant ? await offrirLesBranchesAuDebutDuTour(supabase, { campaignId: combat.campaign_id, combat, lignes: participants, entrant, pcEntityIds, locale: "fr" }) : [];
      // V4-197 (Vengeance aveuglante) : un personnage mourant commence son tour : qui peut le relever avant son jet.
      if (entrant) phrases.push(...(await offrirLesVengeancesAuDebutDuTour(supabase, { campaignId: combat.campaign_id, combat, lignes: participants, entrant, pcEntityIds, locale: "fr" })));
      if (phrases.length > 0) {
        await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: phrases.join(" ; "), actorUserId: params.actorUserId, actor: "gm" });
        participants = await listCombatParticipants(supabase, combat.id);
      }
    } catch (err) {
      console.error("Offre des Branches de l'arbre impossible", combat.id, err);
    }
  }
  // V4-247 (Griffes du slaad) : au début de son tour, les soins que l'entrant bloquait reprennent (sa marque tombe des autres
  // lignes). V4-248 : de même ceux que bloquait une créature tombée ou partie, dont le tour ne viendra plus.
  const entrantDesSoins = orderParticipants(participants)[combat.turn_index];
  if (entrantDesSoins && combat.status === "running") {
    const enJeu = (id: string) => participants.some((l) => l.id === id && (l.hp_current === null || l.hp_current > 0));
    try {
      let ecrites = 0;
      for (const l of participants) {
        const etats = Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [];
        const eteintes = marquesDeSoinsEteintes(etats, { entrant: entrantDesSoins.id, enJeu });
        if (eteintes.length === 0) continue;
        const restent = etats.filter((c) => !eteintes.includes(c));
        await patchCombatParticipant(supabase, { participantId: l.id, patch: { conditions: restent }, actorUserId: params.actorUserId, note: soinsBloques(restent) ? `${l.label} : un blocage des soins prend fin, un autre tient encore.` : `${l.label} peut de nouveau regagner des points de vie.` });
        ecrites += 1;
      }
      if (ecrites > 0) participants = await listCombatParticipants(supabase, combat.id);
    } catch (err) {
      console.error("Fin des soins bloqués impossible", combat.id, err);
    }
  }
  // V4-195 (Clignotement) : au début de son tour, l'entrant revient du Plan Éthéré (la table place son jeton, à 3 m au plus).
  const entrantEthere = orderParticipants(participants)[combat.turn_index];
  if (entrantEthere && Array.isArray(entrantEthere.conditions) && entrantEthere.conditions.includes(MARQUE_ETHERE)) {
    try {
      const reste = entrantEthere.conditions.filter((c): c is string => typeof c === "string" && c !== MARQUE_ETHERE);
      // Son jeton n'a pas bougé : sa place prise entre-temps, l'espace libre le plus proche.
      const ici = entrantEthere.pos_x !== null && entrantEthere.pos_y !== null ? { x: Number(entrantEthere.pos_x), y: Number(entrantEthere.pos_y) } : null;
      const autres = participants.flatMap((l) => (l.id !== entrantEthere.id && !estObjetDeSort(l) && l.pos_x !== null && l.pos_y !== null ? [{ x: Number(l.pos_x), y: Number(l.pos_y) }] : []));
      const place = ici ? placeDuRetour(ici, autres) : null;
      if (place) await updateCombatParticipant(supabase, entrantEthere.id, { position: place });
      // Sur le plan, l'autre place à 3 m au choix : le premier pas du jeton, de 3 m au plus, ne coûte rien (`offrirLaReapparition`).
      if (ici) await offrirLaReapparition(supabase, { campaignId: combat.campaign_id, participantId: entrantEthere.id });
      const auChoix = ici ? " Son premier pas de 3 m au plus, avant tout mouvement, est sa réapparition : il ne coûte rien." : "";
      await patchCombatParticipant(supabase, {
        participantId: entrantEthere.id,
        patch: { conditions: reste },
        actorUserId: params.actorUserId,
        note: place
          ? `${entrantEthere.label} revient du Plan Éthéré : sa place est prise, le jeton passe à l'espace libre le plus proche.${auChoix}`
          : `${entrantEthere.label} revient du Plan Éthéré, à sa place.${auChoix}`,
      });
      participants = await listCombatParticipants(supabase, combat.id);
    } catch (err) {
      console.error("Retour du Plan Éthéré impossible", entrantEthere.id, err);
    }
  }
  // V4-197 (Désarmement, esquisse A) : une créature désarmée sans autre attaque ramasse son arme d'office, de son action.
  const entrantDesarme = orderParticipants(participants)[combat.turn_index];
  if (entrantDesarme && Array.isArray(entrantDesarme.conditions) && entrantDesarme.conditions.includes(MARQUE_DESARME) && !personnages.some((c) => c.is_pc && c.entity_id === entrantDesarme.entity_id)) {
    try {
      const campagne = await getCampaign(supabase, combat.campaign_id);
      const actions = await actionsDeLaLigne(supabase, entrantDesarme, campagne?.worldId ?? null);
      const etats = entrantDesarme.conditions.filter((c): c is string => typeof c === "string");
      if (actions && attaquesGardees(actions, etats).length === 0) {
        await patchCombatParticipant(supabase, { participantId: entrantDesarme.id, patch: { conditions: etats.filter((c) => c !== MARQUE_DESARME) }, actorUserId: params.actorUserId, note: `${entrantDesarme.label} ramasse son arme : son action y passe.` });
        await spendTurnBudgetFor(supabase, { campaignId: combat.campaign_id, actor: { participantId: entrantDesarme.id }, kind: "action", attacksPerAction: 1, callerIsGm: true });
        participants = await listCombatParticipants(supabase, combat.id);
      }
    } catch (err) {
      console.error("Arme ramassée en début de tour impossible", entrantDesarme.id, err);
    }
  }
  const entrant = orderParticipants(participants)[combat.turn_index];
  const pj = entrant?.entity_id ? personnages.find((c) => c.is_pc && c.entity_id === entrant.entity_id) : undefined;
  // V4-115 (F3, D11 + F5) : au début du tour d'une créature, sa Régénération, ses marques de dégâts, son budget
  // d'actions légendaires ; après les zones, qui lisent encore les dégâts subis. Une panne n'emporte pas la bascule.
  if (entrant && !pj && avant && avant.status === "running") {
    try {
      const campagne = await getCampaign(supabase, combat.campaign_id);
      if (campagne) await debutDeTourDeCreature(supabase, { row: entrant, isPc: false, worldId: campagne.worldId, actorUserId: params.actorUserId, locale: "fr" });
      // V4-197 (Convocation d'aberration) : l'aura de la forme d'une créature convoquée, sur qui est à sa portée.
      if (campagne) {
        const pcIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
        const murmures = await auraAuDebutDuTour(supabase, { row: entrant, participants, campaignId: combat.campaign_id, combatId: combat.id, worldId: campagne.worldId, callerId: params.actorUserId, pcEntityIds: pcIds, locale: "fr" });
        if (murmures.length > 0) participants = await listCombatParticipants(supabase, combat.id);
      }
      // V4-94 : un poison qui se refait au début de son tour (Fumées d'othur).
      await afflictionsAuDebutDuTour(supabase, { campaignId: combat.campaign_id, callerId: params.actorUserId, entityId: null, participantId: entrant.id, moteur: MOTEUR_DES_AFFLICTIONS });
    } catch (err) {
      console.error("Début du tour d'une créature impossible (régénération, actions légendaires)", entrant.id, err);
    }
  }
  if (pj) await debutDuTourDuPersonnage(supabase, { entityId: pj.entity_id, campaignId: combat.campaign_id, callerId: params.actorUserId, combatId: combat.id, locale: "fr", gmJournal: true });
  // V4-94 : qui commence son tour près d'un malade de Fièvre rieuse fait son jet. Une lecture d'effets ; une panne n'emporte pas la bascule.
  if (entrant && avant && avant.status === "running") {
    try {
      await propagationAuDebutDuTour(supabase, { campaignId: combat.campaign_id, callerId: params.actorUserId, combatId: combat.id, entrantId: entrant.id, lignes: participants, moteur: MOTEUR_DES_AFFLICTIONS });
    } catch (err) {
      console.error("Propagation d'une contagion au début du tour impossible", entrant.id, err);
    }
  }
  // V4-92 : l'entrant commence son tour sur le verglas que le MJ a mis en jeu (outil « Milieu ») : Dextérité DD 10 ou à terre.
  if (entrant && avant && avant.status === "running") {
    try {
      const campagne = await getCampaign(supabase, combat.campaign_id);
      if (campagne) await verglasALaBascule(supabase, { combat, entrant, isPc: pj !== undefined, worldId: campagne.worldId, actorUserId: params.actorUserId });
    } catch (err) {
      console.error("Verglas au début du tour impossible", entrant.id, err);
    }
  }
  // V4-195 (Clignotement) : la fin du tour du sortant qui porte le sort : le d6 du serveur, écrit au Journal ; sur 4 à 6,
  // il est sur le Plan Éthéré jusqu'au début de son prochain tour, et la table ne le vise pas.
  // V4-195 (Lien de protection) : un effet dont le porteur et la source sont trop loin l'un de l'autre sur le plan tombe.
  // Coût (QUOTAS) : une lecture des effets du combat par bascule (lignes déjà lues).
  if (avant && avant.status === "running") {
    try {
      const pcIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
      const rows = await listFeatureEffectsForBearers(supabase, { campaignId: avant.campaign_id, entityIds: participants.flatMap((l) => (l.entity_id && pcIds.has(l.entity_id) ? [l.entity_id] : [])), participantIds: participants.map((l) => l.id) });
      const effets = rows.flatMap((r) => {
        const e = effectFromRow(r, r.combat_participant_id ? `participant:${r.combat_participant_id}` : (r.entity_id ?? ""));
        return e ? [e] : [];
      });
      const cleDe = (l: CombatParticipantRow) => (l.entity_id && pcIds.has(l.entity_id) ? l.entity_id : `participant:${l.id}`);
      const ligneDeLaCle = (cle: string) => participants.find((l) => cleDe(l) === cle || l.entity_id === cle);
      const rompus = effetsRompusParLaDistance(effets, (cle) => {
        const l = ligneDeLaCle(cle);
        return l && l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null;
      }, (e) => {
        const porteur = ligneDeLaCle(e.bearer);
        const o = porteur && e.ruleKey ? participants.find((l) => estObjetDeSort(l) && l.summoned_by === porteur.id && l.rule_key === e.ruleKey) : undefined;
        return o && o.pos_x !== null && o.pos_y !== null ? { x: Number(o.pos_x), y: Number(o.pos_y) } : null;
      });
      if (rompus.length > 0) {
        await expireFeatureEffects(supabase, { campaignId: avant.campaign_id, events: [{ kind: "ended", effectInstanceIds: rompus.map((e) => e.instanceId) }], callerId: params.actorUserId, callerIsGm: true, combatId: combat.id, participants });
        const note = rompus.map((e) => phraseDeLaSeparation(e, ligneDeLaCle(e.bearer)?.label ?? e.label)).join(" ; ");
        await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note, actorUserId: params.actorUserId, actor: "gm" });
        participants = await listCombatParticipants(supabase, combat.id);
      }
      const ligneDuSortant = sortantAvant ? participants.find((l) => l.id === sortantAvant.id) : undefined;
      // V4-197 (Linceul d'ombre) : fini dans la Lumière vive (lue à sa place, les zones comprises), l'effet tombe ;
      // fini dans l'espace d'une autre créature (`move.through_creatures`), il passe dans l'espace libre le plus proche.
      if (ligneDuSortant) {
        const sesEffets = effets.filter((e) => e.bearer === cleDe(ligneDuSortant));
        if (sesEffets.some((e) => e.endsOn.some((f) => f.event === "turn_end_in_bright_light"))) {
          const lumiere = await lumiereEnPlace(supabase, { combat: avant, rows: participants, who: ligneDuSortant, campaignId: avant.campaign_id, locale: "fr", regne: true });
          const eteints = finissentEnPleineLumiere(sesEffets, cleDe(ligneDuSortant), lumiere);
          if (eteints.length > 0) {
            await expireFeatureEffects(supabase, { campaignId: avant.campaign_id, events: [{ kind: "ended", effectInstanceIds: eteints.map((e) => e.instanceId) }], callerId: params.actorUserId, callerIsGm: true, combatId: combat.id, participants });
            const note = eteints.map((e) => `${e.label} : ${ligneDuSortant.label} finit son tour en Lumière vive, l'effet prend fin.`).join(" ; ");
            await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note, actorUserId: params.actorUserId, actor: "gm" });
          }
        }
        const ici = ligneDuSortant.pos_x !== null && ligneDuSortant.pos_y !== null ? { x: Number(ligneDuSortant.pos_x), y: Number(ligneDuSortant.pos_y) } : null;
        if (ici && traverseLesCreatures(sesEffets)) {
          const autres = participants.flatMap((l) => (l.id !== ligneDuSortant.id && !estObjetDeSort(l) && l.pos_x !== null && l.pos_y !== null ? [{ x: Number(l.pos_x), y: Number(l.pos_y) }] : []));
          const place = placeHorsDesEspaces(ici, autres);
          if (place) {
            await updateCombatParticipant(supabase, ligneDuSortant.id, { position: place });
            await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: `${ligneDuSortant.label} finit son tour dans l'espace d'une autre créature : il passe dans l'espace libre le plus proche.`, actorUserId: params.actorUserId, actor: "gm" });
          }
        }
        // V4-258 (Passage intangible) : finie dans une case pleine peinte, il en est éjecté et subit 1d10 de force par 1,50 m.
        if (ici && traverseLesObjets(sesEffets)) {
          const autres = participants.flatMap((l) => (l.id !== ligneDuSortant.id && !estObjetDeSort(l) && l.pos_x !== null && l.pos_y !== null ? [{ x: Number(l.pos_x), y: Number(l.pos_y) }] : []));
          const place = sortieDeLObjet(await lireObstacles(supabase, combat.id), ici, autres);
          if (place) {
            const degats = lancerDes(desDEjection(ici, place), serverRng);
            await updateCombatParticipant(supabase, ligneDuSortant.id, { position: place });
            const note = `${ligneDuSortant.label} finit son tour dans un objet : la matière l'en éjecte, ${degats} dégâts de force.`;
            await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note, actorUserId: params.actorUserId, actor: "gm" });
            const { applyResolvedEffects } = await import("@/src/server/services/targetedRoll");
            await applyResolvedEffects(supabase, { campaignId: avant.campaign_id, callerId: params.actorUserId, actor: null, scene: null, spend: null, effects: [{ action: "deal_damage", who: `participant:${ligneDuSortant.id}`, amount: degats, damage_type: "force" }], note, fromEventId: null, combatId: combat.id, participants: await listCombatParticipants(supabase, combat.id), gmJournal: true });
          }
        }
        participants = await listCombatParticipants(supabase, combat.id);
      }
      if (ligneDuSortant && (ligneDuSortant.hp_current === null || ligneDuSortant.hp_current > 0)) {
        const clignote = clignoteALaFinDuTour(effets, cleDe(ligneDuSortant), serverRng);
        const phrase = clignote ? phraseDuClignotement(clignote, ligneDuSortant.label) : null;
        // Passé sur le Plan Éthéré : la marque de ligne le met hors d'atteinte jusqu'au début de son prochain tour.
        if (clignote?.ethere && phrase) {
          const etatsDuSortant = Array.isArray(ligneDuSortant.conditions) ? ligneDuSortant.conditions.filter((c): c is string => typeof c === "string") : [];
          await patchCombatParticipant(supabase, { participantId: ligneDuSortant.id, patch: { conditions: [...etatsDuSortant.filter((c) => c !== MARQUE_ETHERE), MARQUE_ETHERE] }, actorUserId: params.actorUserId, note: phrase });
          participants = await listCombatParticipants(supabase, combat.id);
        } else if (phrase) await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: phrase, actorUserId: params.actorUserId, actor: "gm" });
      }
    } catch (err) {
      console.error("Clignotement et liens à distance à la bascule impossibles", combat.id, err);
    }
  }
  // V4-92 : le sortant encore en l'air par vent fort tombe (À terre ouvre la fenêtre de chute).
  const sortantApres = sortantAvant ? participants.find((l) => l.id === sortantAvant.id) : undefined;
  if (avant && sortantApres) {
    try {
      await ventALaBascule(supabase, { combat: avant, sortant: sortantApres, actorUserId: params.actorUserId });
    } catch (err) {
      console.error("Vent fort à la fin du tour impossible", sortantApres.id, err);
    }
  }
  // V4-114 (esquisse table A) : la conduite imposée de l'entrant ; le serveur tire le dé d'une table (Confusion), le range
  // sur l'effet (la ligne le montre) et l'écrit au Journal. Une lecture de ses effets ; une panne n'emporte pas la bascule.
  if (entrant && avant && avant.status === "running") {
    try {
      await tirerLaConduiteALaBascule(supabase, { campaignId: combat.campaign_id, stamp: `${combat.round}:${combat.turn_index}`, lignes: participants, entrant, isPc: pj !== undefined, callerId: params.actorUserId, journal: true });
    } catch (err) {
      console.error("Conduite imposée à la bascule impossible", entrant.id, err);
    }
  }
  return combat;
}
