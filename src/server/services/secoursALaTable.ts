import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { interagirPour, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { ACTIONS_SRD } from "@/src/core/rules/actionsSrd";
import { basculerLaCouverture, couvrirLaLumiereDuSort } from "@/src/core/rules/objetCouvert";
import { couverturesDesLignes, estEnFeu, incendiesDesLignes, lireLesZones, posOf, ramassagesDeLaLigne, retensionsDeLaLigne, reveilsDesLignes, zonesDesLignes } from "@/src/server/services/zonesLecture";
import { caseAEnflammer, exposerLesToilesAuFeu } from "@/src/server/services/toileEnFeu";
import { effectToRow, reveilleParUneAction } from "@/src/core/rules/durableEffects";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { extinctionDe } from "@/src/core/rules/objetsJetes";
import { testDeCaracteristique } from "@/src/server/services/liberationDeZone";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { ecrireLesZonesRefermees } from "@/src/server/services/zonesALaTable";

type TypedClient = SupabaseClient<Database>;

export type ExtinctionResult =
  | { ok: true; eteint: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "not_burning" };

/**
 * V4-132 — les gestes de secours à la table, hors d'une zone qui entrave
 * (`liberationDeZone.ts`) : éteindre ses flammes, retendre un piège.
 */

/**
 * V4-132 (esquisse A) — « Éteindre les flammes » à la table : une créature en
 * feu (feu grégeois) prend une action pour se rouler par terre ; elle tombe À
 * terre et l'effet « En feu » prend fin. Avec la flasque du SRD 5.1, l'action
 * est un test de Dextérité DD 10, qui seul éteint les flammes. Le MJ fait agir tout le monde ; une
 * joueuse, son seul PJ (revérifié ici, comme pour se libérer d'une zone). Un
 * état qui interdit l'action (Neutralisé) ne paie rien et n'éteint rien.
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du
 * combat (une lecture), une écriture du compte du tour, la suppression de
 * l'effet, l'écriture de l'état À terre, une ligne de journal.
 */
type Acces =
  | { ok: true; combat: CombatRow; lignes: CombatParticipantRow[]; ligne: CombatParticipantRow; callerIsGm: boolean; mine: string | null; pcEntityIds: Set<string> }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" };

/**
 * Qui agit : le MJ fait agir tout le monde ; une joueuse, son seul PJ
 * (revérifié par la vue filtrée), comme pour se libérer d'une zone.
 */
async function ligneQuiAgit(supabase: TypedClient, params: { campaignId: string; combatId: string; participantId: string; userId: string }): Promise<Acces> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";
  let lignes: CombatParticipantRow[];
  let mine: string | null = null;
  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    lignes = await listCombatParticipants(supabase, combat.id);
  } else {
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  }
  const ligne = lignes.find((l) => l.id === params.participantId);
  if (!ligne) return { ok: false, reason: "not_found" };
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  return { ok: true, combat, lignes, ligne, callerIsGm, mine, pcEntityIds };
}

/** L'action du tour ; un état qui l'interdit (Neutralisé) ne paie rien : la phrase le dit et le journal la garde. */
async function payerLAction(supabase: TypedClient, a: Extract<Acces, { ok: true }>, p: { campaignId: string; userId: string; refus: (pourquoi: string) => string }): Promise<{ over: boolean; refus: string | null }> {
  const paye = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { participantId: a.ligne.id }, kind: "action", attacksPerAction: 1, callerIsGm: a.callerIsGm, callerId: p.userId });
  const over = paye?.over === true;
  if (!paye?.interdit) return { over, refus: null };
  const phrase = p.refus(paye.interdit);
  await journalCombatEvent(supabase, a.combat, { target: "participant", targetId: a.ligne.id, before: a.ligne, after: a.ligne, note: phrase, actorUserId: p.userId, actor: a.callerIsGm ? "gm" : "player" });
  return { over, refus: phrase };
}

export async function eteindreLesFlammes(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; userId: string },
): Promise<ExtinctionResult> {
  const a = await ligneQuiAgit(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, ligne, callerIsGm, mine, pcEntityIds } = a;
  const qui = porteurDeLaLigne(ligne, pcEntityIds);
  const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm });
  const feux = effets.filter((e) => estEnFeu(e) && e.bearer === qui);
  if (feux.length === 0) return { ok: false, reason: "not_burning" };

  const { over, refus } = await payerLAction(supabase, a, { campaignId: params.campaignId, userId: params.userId, refus: (pourquoi) => `${ligne.label} ne peut pas éteindre ses flammes (${pourquoi}).` });
  if (refus) return { ok: true, eteint: false, phrase: refus, over };

  // V4-132 (SRD 5.1) : la flasque de 2014 s'éteint par un test de Dextérité DD 10, sans tomber À terre.
  const extinction = extinctionDe(feux[0]!.ruleKey ?? "");
  if (extinction.kind === "check") {
    const t = await testDeCaracteristique(supabase, { campaignId: params.campaignId, ligne, estPj: ligne.entity_id !== null && pcEntityIds.has(ligne.entity_id), ability: extinction.ability, dc: extinction.dc, userId: params.userId, locale: "fr" });
    const reussi = t?.reussi === true;
    if (reussi) for (const f of feux) await deleteFeatureEffect(supabase, f.instanceId);
    const phrase = !t
      ? `${ligne.label} tente d'éteindre ses flammes : jet introuvable.`
      : t.reussi === null
        ? `${ligne.label} tente d'éteindre ses flammes (${t.detail}).`
        : reussi
          ? `${ligne.label} éteint ses flammes (${t.detail}).`
          : `${ligne.label} n'arrive pas à éteindre ses flammes (${t.detail}).`;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
    return { ok: true, eteint: reussi, phrase, over };
  }

  // L'effet tombe : le MJ le retire, ou la joueuse, qui n'agit que pour son PJ, porteur de l'effet (RLS `can_edit_entity`).
  for (const f of feux) await deleteFeatureEffect(supabase, f.instanceId);

  const phrase = `${ligne.label} se roule par terre : À terre, les flammes s'éteignent.`;
  await applyResolvedEffects(supabase, {
    campaignId: params.campaignId,
    callerId: params.userId,
    actor: null,
    scene: null,
    spend: null,
    effects: [{ action: "apply_condition", who: qui, key: "prone" }],
    note: phrase,
    fromEventId: null,
    combatId: combat.id,
    participants: lignes,
    ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set(mine ? [mine] : []) } }),
  });
  return { ok: true, eteint: true, phrase, over };
}

export type RetensionResult =
  | { ok: true; retendu: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "nothing_to_reset" };

/**
 * V4-132 — retendre un piège refermé (Piège à mâchoires) à la table : une
 * action, à portée de main du piège, qui ne retient plus personne. Le piège
 * se réarme (`zone.sprung` retiré de son effet) et prendra de nouveau la
 * prochaine créature qui y entre.
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du
 * combat (une lecture), une écriture du compte du tour, l'écriture de
 * l'effet (ou un changement signé), une ligne de journal.
 */
export async function retendreLePiege(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; zoneId: string; userId: string },
): Promise<RetensionResult> {
  const a = await ligneQuiAgit(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, ligne, callerIsGm, mine, pcEntityIds } = a;
  const scene = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm });
  const piege = retensionsDeLaLigne(scene, lignes, ligne).find((r) => r.zoneId === params.zoneId);
  if (!piege) return { ok: false, reason: "nothing_to_reset" };

  const { over, refus } = await payerLAction(supabase, a, { campaignId: params.campaignId, userId: params.userId, refus: (pourquoi) => `${ligne.label} ne peut pas retendre ${piege.label} (${pourquoi}).` });
  if (refus) return { ok: true, retendu: false, phrase: refus, over };
  await ecrireLesZonesRefermees(supabase, { campaignId: params.campaignId, scene, instanceIds: new Set([piege.zoneId]), refermees: false, callerIsGm, ...(mine ? { ownEntityId: mine } : {}) });
  const phrase = `${ligne.label} retend ${piege.label}.`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, retendu: true, phrase, over };
}

export type RamassageResult =
  | { ok: true; ramasse: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "nothing_to_pick_up" };

/**
 * V4-132 — ramasser un objet posé (chausse-trappes, billes, piège à mâchoires)
 * à la table : une action (l'action Utiliser, comme pour le poser), à portée
 * de main, quand il ne retient personne. L'effet prend fin (sa zone disparaît,
 * son jeton quitte le plan, comme à la fin de la Toile) et l'objet revient au
 * sac d'un PJ qui le ramasse ; un PNJ le garde sans sac (le journal le dit).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du
 * combat (une lecture), une écriture du compte du tour, la fin de l'effet
 * (suppression ou changement signé, retrait du jeton), le sac du PJ (une
 * lecture, une écriture), une ligne de journal.
 */
export async function ramasserLObjet(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; zoneId: string; userId: string },
): Promise<RamassageResult> {
  const a = await ligneQuiAgit(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, ligne, callerIsGm, mine, pcEntityIds } = a;
  const scene = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm });
  const objet = ramassagesDeLaLigne(scene, lignes, ligne).find((r) => r.zoneId === params.zoneId);
  if (!objet) return { ok: false, reason: "nothing_to_pick_up" };

  const { over, refus } = await payerLAction(supabase, a, { campaignId: params.campaignId, userId: params.userId, refus: (pourquoi) => `${ligne.label} ne peut pas ramasser ${objet.label} (${pourquoi}).` });
  if (refus) return { ok: true, ramasse: false, phrase: refus, over };

  await expireFeatureEffects(supabase, {
    campaignId: params.campaignId,
    events: [{ kind: "ended", effectInstanceIds: [objet.zoneId] }],
    callerId: params.userId,
    callerIsGm,
    combatId: combat.id,
    participants: lignes,
    ...(mine ? { ownEntityId: mine } : {}),
  });

  // Au sac : seulement celui d'un PJ (un PNJ de combat n'a pas de sac tenu par le moteur).
  let auSac = false;
  if (ligne.entity_id && pcEntityIds.has(ligne.entity_id)) {
    const system = await readCurrencySystemForEntity(supabase, { entityId: ligne.entity_id, campaignId: params.campaignId });
    const r = await applyTrade(supabase, { entityId: ligne.entity_id, trade: { give: [], receive: [{ kind: "item", item: { ref: { kind: "rule", key: objet.ruleKey } }, qty: 1 }] }, actorUserId: params.userId, system });
    if ("error" in r) console.error("Objet ramassé non remis au sac", ligne.entity_id, r.error);
    else auSac = true;
  }
  const phrase = auSac ? `${ligne.label} ramasse ${objet.label} et le remet dans son sac.` : `${ligne.label} ramasse ${objet.label}.`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, ramasse: true, phrase, over };
}

export type ReveilResult =
  | { ok: true; reveille: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "nothing_to_shake" };

/**
 * V4-195 (rangée d'action, comme « Libérer un allié ») — « Secouer Brann » à la table : la ligne qui agit prend une
 * action pour tirer un allié à son contact d'un sommeil qu'une action secoue (Souffle de sommeil) ou de son hébétude
 * (Motif hypnotique). Les effets tombent, et les états qu'ils tiennent avec eux. Le MJ fait agir tout le monde, une
 * joueuse son seul PJ ; l'allié se revérifie ici (`reveilsDesLignes`).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du combat (une lecture), une écriture du compte
 * du tour, la fin des effets (directe ou signée), une ligne de journal.
 */
export async function secouerUnAllie(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; allieId: string; userId: string },
): Promise<ReveilResult> {
  const a = await ligneQuiAgit(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, ligne, callerIsGm, mine, pcEntityIds } = a;
  const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm });
  const offert = reveilsDesLignes(effets, lignes, pcEntityIds, [ligne]).find((r) => r.allieId === params.allieId);
  const allie = lignes.find((l) => l.id === params.allieId);
  if (!offert || !allie) return { ok: false, reason: "nothing_to_shake" };
  const cle = porteurDeLaLigne(allie, pcEntityIds);
  const ids = effets.filter((e) => e.bearer === cle && reveilleParUneAction(e)).map((e) => e.instanceId);

  const { over, refus } = await payerLAction(supabase, a, { campaignId: params.campaignId, userId: params.userId, refus: (pourquoi) => `${ligne.label} ne peut pas secouer ${allie.label} (${pourquoi}).` });
  if (refus) return { ok: true, reveille: false, phrase: refus, over };

  await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: ids }], callerId: params.userId, callerIsGm, combatId: combat.id, participants: lignes, ...(mine ? { ownEntityId: mine } : {}) });
  const phrase = offert.dort ? `${ligne.label} secoue ${allie.label}, qui se réveille (action).` : `${ligne.label} secoue ${allie.label}, qui sort de son hébétude (action).`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: allie.id, before: allie, after: allie, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, reveille: true, phrase, over };
}

export type IncendieResult =
  | { ok: true; enflamme: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "nothing_to_burn" };

/**
 * V4-195 (rangée d'action, comme « Secouer ») — « Mettre le feu à Toile d'araignée » à la table : la ligne qui agit,
 * une flamme nue en main, prend une action pour porter le feu à la case de toile la plus proche (à portée de main).
 * Elle brûle un round (`toileEnFeu.ts`). Le MJ fait agir tout le monde, une joueuse son seul PJ ; l'offre se revérifie
 * ici (`incendiesDesLignes`).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du combat (deux lectures), une écriture du
 * compte du tour, une écriture de la toile (directe ou signée), une ligne de journal.
 */
export async function mettreLeFeuALaToile(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; zoneId: string; userId: string },
): Promise<IncendieResult> {
  const a = await ligneQuiAgit(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, ligne, callerIsGm, pcEntityIds } = a;
  const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm });
  const offert = incendiesDesLignes(effets, lignes, pcEntityIds, [ligne]).some((x) => x.zoneId === params.zoneId);
  const pos = posOf(ligne);
  const scene = zonesDesLignes(effets, lignes, pcEntityIds);
  const cible = offert && pos ? caseAEnflammer(scene, params.zoneId, pos) : null;
  if (!cible) return { ok: false, reason: "nothing_to_burn" };

  const { over, refus } = await payerLAction(supabase, a, { campaignId: params.campaignId, userId: params.userId, refus: (pourquoi) => `${ligne.label} ne peut pas mettre le feu à ${cible.label} (${pourquoi}).` });
  if (refus) return { ok: true, enflamme: false, phrase: refus, over };

  const centre = cible.centre;
  const feu = await exposerLesToilesAuFeu(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm, exposant: ligne.id, auFeu: (pt) => Math.abs(pt.x - centre.x) < 1e-6 && Math.abs(pt.y - centre.y) < 1e-6 });
  const phrase = [`${ligne.label} porte sa flamme à ${cible.label} (action).`, ...feu.phrases.map((x) => `${x}.`)].join(" ");
  await journalCombatEvent(supabase, combat, { target: "combat", targetId: combat.id, before: null, after: null, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, enflamme: feu.phrases.length > 0, phrase, over };
}

export type CouvertureResult =
  | { ok: true; couvert: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "nothing_to_cover" | "no_interaction" };

/**
 * V4-195 (rangée d'action, comme « Secouer ») — « Couvrir {objet} » ou « Découvrir {objet} » à la table : l'objet des
 * Ténèbres ou de la Lumière du jour, au contact de la ligne qui agit, se recouvre d'un objet opaque (un bol, un heaume)
 * et l'effet est bloqué, ou se découvre. C'est une interaction avec un objet (la gratuite du tour, puis l'action ; hors
 * de son tour, rien n'est compté). Le MJ fait agir tout le monde, une joueuse son seul PJ ; l'offre se revérifie ici
 * (`couverturesDesLignes`), et la marque `couvert` s'écrit sur l'objet du sort (directe ou signée).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du combat (une lecture), une écriture du compte
 * du tour, une écriture de l'objet, une ligne de journal.
 */
export async function couvrirLObjetDuSort(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; zoneId: string; userId: string },
): Promise<CouvertureResult> {
  const a = await ligneQuiAgit(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, ligne, callerIsGm, pcEntityIds } = a;
  const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm });
  const offert = couverturesDesLignes(effets, lignes, pcEntityIds, [ligne]).find((c) => c.zoneId === params.zoneId);
  const objet = offert ? lignes.find((l) => l.id === offert.objetId) : undefined;
  if (!offert || !objet) return { ok: false, reason: "nothing_to_cover" };
  // La Lumière qu'elle tient : l'effet sur elle-même (sa fiche ; la joueuse écrit la sienne, comme une lanterne).
  const portee = offert.objetId === ligne.id ? effets.find((e) => e.instanceId === offert.zoneId) : undefined;

  const r = await interagirPour(supabase, { campaignId: params.campaignId, actor: { participantId: ligne.id }, gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour, callerIsGm, callerId: params.userId, seulementSonTour: true });
  if (r?.interdit) return { ok: false, reason: "no_interaction" };
  const paye = r ? (r.payee === "gratuite" ? " (interaction gratuite du tour)" : ` (seconde interaction : elle prend l'action${r.over ? ", déjà dépensée" : ""})`) : "";

  const couvrir = !offert.couvert;
  if (portee) {
    await updateFeatureEffect(supabase, portee.instanceId, { modifiers: effectToRow(couvrirLaLumiereDuSort(portee, couvrir), portee.ruleKey ?? "").modifiers as unknown as Json });
    const dite = couvrir ? `${ligne.label} recouvre l'objet de ${offert.objet} tenu en main${paye} : sa lumière est bloquée.` : `${ligne.label} découvre l'objet de ${offert.objet}${paye} : la lumière revient.`;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: null, after: null, note: dite, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
    return { ok: true, couvert: couvrir, phrase: dite, over: r?.over === true };
  }
  const etats = Array.isArray(objet.conditions) ? objet.conditions.filter((c): c is string => typeof c === "string") : [];
  const apres = basculerLaCouverture(etats, couvrir);
  if (callerIsGm) await updateCombatParticipant(supabase, objet.id, { conditions: apres as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "participant", id: objet.id, conditions: apres }] });
  const phrase = couvrir ? `${ligne.label} recouvre l'objet de ${offert.objet}${paye} : l'effet est bloqué.` : `${ligne.label} découvre l'objet de ${offert.objet}${paye} : l'effet reprend.`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: objet.id, before: objet, after: { ...objet, conditions: apres as unknown as Json }, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, couvert: couvrir, phrase, over: r?.over === true };
}
