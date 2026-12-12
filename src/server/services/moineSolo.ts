import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import type { FrappeDuMoine, TechniqueDuMoine } from "@/src/core/schemas/techniquesDuMoine";
import type { CoutDuGeste } from "@/src/core/rules/tourSolo";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { zStoredEffectPayload } from "@/src/core/rules/durableEffects";
import {
  choixDuMoineALaPose,
  estArmeDeMoine,
  frappesDuDeluge,
  frappesRestantes,
  frapperDuDeluge,
  gesteLibreDuMoine,
  ouvrirLeDeluge,
  CREDO,
  EFFET_VIBRATIONS,
  FRAPPE_ETOURDISSANTE,
  PAUME_VIBRATOIRE,
  TECHNIQUE_DE_LA_PAUME,
  MARQUE_HESITATION,
  marqueDOuverture,
} from "@/src/core/rules/moine";
import { getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { deDArtsMartiaux, type CharacterActionContext } from "@/src/server/services/characterActions";
import { activateFeature } from "@/src/server/services/featureActivation";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { depenserGesteSolo, lireTourDuPj, reecrireLesUsagesDuTour } from "@/src/server/services/turnBudgetWrite";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-172 — le moine au tour solo, par la phrase, en trois temps :
 *
 * 1. **à la pose** d'une attaque (`moineALaPose`, aucune lecture) : la frappe
 *    à mains nues d'action Bonus (Arts martiaux) ou du Déluge de coups, et les
 *    techniques à jouer si le coup porte (Frappe étourdissante, Technique de la
 *    Paume sur une frappe du Déluge, Paume vibratoire à mains nues) ;
 * 2. **à la résolution** de l'attaque (`payerLaFrappeDuMoine`) : la première
 *    frappe du Déluge l'ouvre par l'activation de la fiche (action Bonus et un
 *    point de Credo), les suivantes se comptent dans le tour (`turn_usage.once`) ;
 *    la frappe d'action Bonus coûte l'action Bonus ;
 * 3. **aux dégâts** (`jouerTechniquesDuMoine`) : chaque technique est
 *    l'activation de sa fiche, sur la cible (sauvegarde au serveur, Credo payé).
 *
 * Une phrase libre en combat joue aussi Patience défensive, Porté par le vent,
 * Plénitude physique et la fin de la Paume vibratoire (`moineSolo`).
 *
 * Coût (docs/QUOTAS.md) : rien sans moine ni geste nommé. À la résolution, le
 * compte du tour (deux lectures) et une écriture, plus une activation pour
 * ouvrir le Déluge. Aux dégâts, la ligne de la cible et une activation par
 * technique.
 */

/** À la pose : ce que la phrase garde pour cette attaque, et les notes dites au joueur. */
export function moineALaPose(p: { ctx: CharacterActionContext; text: string; itemId: string }): { pending: Pick<PendingRequest, "monk_strike" | "monk_techniques">; notes: string[] } | null {
  if (deDArtsMartiaux(p.ctx) === null) return null;
  const mainsNues = p.itemId === UNARMED_ACTION_ID;
  const item = p.ctx.inventoryData?.items.find((i) => i.id === p.itemId);
  const ref = (item as { ref?: { kind?: string; key?: string } } | undefined)?.ref;
  const arme = ref?.kind === "rule" && typeof ref.key === "string" ? p.ctx.weaponByKey[ref.key] : undefined;
  const choix = choixDuMoineALaPose(p.text, p.ctx.sheet.features.map((f) => f.key), { mainsNues, armeDeMoine: arme != null && estArmeDeMoine(arme) });
  if (!choix) return null;
  const notes = [
    ...(choix.frappe === "flurry" ? ["Déluge de coups"] : choix.frappe === "bonus" ? ["frappe à mains nues en action Bonus"] : []),
    ...choix.techniques.map((t) => NOM_DE_TECHNIQUE[t]),
    ...choix.ecartes,
  ];
  return {
    pending: { ...(choix.frappe ? { monk_strike: choix.frappe } : {}), ...(choix.techniques.length > 0 ? { monk_techniques: choix.techniques } : {}) },
    notes,
  };
}

const NOM_DE_TECHNIQUE: Record<TechniqueDuMoine, string> = {
  stunning: "Frappe étourdissante si le coup porte",
  addle: "Technique de la Paume (hésitation) si le coup porte",
  push: "Technique de la Paume (bourrade) si le coup porte",
  topple: "Technique de la Paume (renversement) si le coup porte",
  quivering: "Paume vibratoire si le coup porte",
};

/**
 * À la résolution de l'attaque, avant de payer le geste : ce que la frappe du
 * moine coûte au tour. Le Déluge déjà ouvert ce tour : une frappe de moins,
 * sans rien payer ; sinon l'activation de la fiche l'ouvre (action Bonus et un
 * point de Credo). Sans point de Credo, la frappe reste celle d'action Bonus des
 * Arts martiaux, et le fait le dit. Jamais bloquant.
 */
export async function payerLaFrappeDuMoine(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; frappe: FrappeDuMoine; /** La table le sait déjà (une joueuse : non) ; absent, lu. */ callerIsGm?: boolean },
): Promise<{ cout: CoutDuGeste; faits: string[] }> {
  if (p.frappe === "bonus") return { cout: { kind: "bonus" }, faits: [] };
  const callerIsGm = p.callerIsGm ?? (await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId }));
  const total = frappesDuDeluge(p.ctx.sheet.features.map((f) => f.key));
  // Une frappe du Déluge déjà ouvert ce tour, comptée dans la même écriture (rien à lire avant : la joueuse n'écrit que signé).
  let restantes = 0;
  const ecrit = await reecrireLesUsagesDuTour(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, callerIsGm }, (once, stamp) => {
    restantes = frappesRestantes(once, stamp);
    return frapperDuDeluge(once, stamp).once;
  });
  if (!ecrit) return { cout: { kind: "bonus" }, faits: [] };
  if (restantes > 0) return { cout: { kind: "none" }, faits: [`Déluge de coups : frappe ${total - restantes + 1} sur ${total}.`] };
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: CREDO,
    activationId: "flurry-of-blows",
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
  });
  if (!r.ok) {
    const raison = r.reason === "not_enough_resource" ? "plus de point de Credo" : r.reason;
    return { cout: { kind: "bonus" }, faits: [`Déluge de coups non ouvert (${raison}) : la frappe est celle d'action Bonus des Arts martiaux.`] };
  }
  await reecrireLesUsagesDuTour(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, callerIsGm }, (once, stamp) => ouvrirLeDeluge(once, stamp, total - 1));
  return { cout: { kind: "none" }, faits: [`Déluge de coups : un point de Credo et l'action Bonus ; frappe 1 sur ${total}.`] };
}

const ACTIVATION_DE_TECHNIQUE: Record<TechniqueDuMoine, { regle: string; activation: string; variante: string | null; nom: string }> = {
  stunning: { regle: FRAPPE_ETOURDISSANTE, activation: "stunning-strike", variante: null, nom: "Frappe étourdissante" },
  addle: { regle: TECHNIQUE_DE_LA_PAUME, activation: "open-hand-technique", variante: "addle", nom: "Technique de la Paume (hésitation)" },
  push: { regle: TECHNIQUE_DE_LA_PAUME, activation: "open-hand-technique", variante: "push", nom: "Technique de la Paume (bourrade)" },
  topple: { regle: TECHNIQUE_DE_LA_PAUME, activation: "open-hand-technique", variante: "topple", nom: "Technique de la Paume (renversement)" },
  quivering: { regle: PAUME_VIBRATOIRE, activation: "quivering-palm", variante: null, nom: "Paume vibratoire" },
};

/**
 * Aux dégâts, le coup ayant porté : chaque technique choisie à la pose est
 * l'activation de sa fiche sur la cible (sauvegarde lancée par le serveur,
 * Credo payé, « une fois par tour » de la Frappe étourdissante vérifié), sans
 * coût d'action. Une cible tombée à 0 PV ne reçoit plus rien.
 */
export async function jouerTechniquesDuMoine(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; pending: Pick<PendingRequest, "monk_techniques" | "target_id">; campaignId: string; callerId: string; locale: Locale; /** La table : déjà su, et la ligne de la cible pas relue (les dégâts ne sont pas encore écrits). */ callerIsGm?: boolean },
): Promise<string[]> {
  const techniques = p.pending.monk_techniques ?? [];
  if (techniques.length === 0) return [];
  const cible = p.pending.target_id?.startsWith("participant:") ? p.pending.target_id.slice("participant:".length) : null;
  if (!cible) return [`Techniques du moine : la cible n'est pas une ligne du combat, à jouer à la main.`];
  if (p.callerIsGm === undefined) {
    const ligne = await getCombatParticipantById(supabase, cible);
    if (ligne && (ligne.hp_current ?? 1) <= 0) return [];
  }
  const callerIsGm = p.callerIsGm ?? (await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId }));
  const faits: string[] = [];
  for (const t of techniques) {
    const a = ACTIVATION_DE_TECHNIQUE[t];
    const r = await activateFeature(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      ruleKey: a.regle,
      activationId: a.activation,
      variantId: a.variante,
      targetParticipantIds: [cible],
      callerId: p.callerId,
      callerIsGm,
      locale: p.locale,
    });
    if (!r.ok) {
      faits.push(`${a.nom} non jouée (${r.reason === "not_enough_resource" ? "pas assez de points de Credo" : r.reason === "limit_reached" ? "déjà faite ce tour" : r.reason}).`);
      continue;
    }
    faits.push(`${a.nom} : ${r.changes.length > 0 ? r.changes.join(" ") : "jouée"}`);
    // Frappe étourdissante sauvegardée : l'avantage au prochain jet contre la cible ; Hésitation : pas d'attaque d'opportunité.
    const issue = r.targets.find((x) => x.participantId === cible);
    if (t === "stunning" && issue?.saved === true) await poserMarqueDuMoine(supabase, { cible, moine: p.ctx.entityId, marque: "ouverture", callerIsGm, callerId: p.callerId, campaignId: p.campaignId });
    if (t === "addle" && issue?.saved !== true) await poserMarqueDuMoine(supabase, { cible, moine: p.ctx.entityId, marque: "hesite", callerIsGm, callerId: p.callerId, campaignId: p.campaignId });
  }
  return faits;
}

/**
 * Pose une marque du moine sur la ligne de la cible (`marqueDOuverture`,
 * `MARQUE_HESITATION`) : lue par toute attaque et par les offres d'attaque
 * d'opportunité, éteinte au changement de tour (`expiredMasteryMarkers`). Le
 * MJ écrit la ligne ; une joueuse, par un changement signé.
 */
async function poserMarqueDuMoine(
  supabase: TypedClient,
  p: { cible: string; moine: string; marque: "ouverture" | "hesite"; callerIsGm: boolean; callerId: string; campaignId: string },
): Promise<void> {
  const ligne = await getCombatParticipantById(supabase, p.cible);
  if (!ligne) return;
  let cle = MARQUE_HESITATION;
  if (p.marque === "ouverture") {
    const lignes = await listCombatParticipants(supabase, ligne.combat_id);
    const sienne = lignes.find((l) => l.entity_id === p.moine);
    if (!sienne) return;
    cle = marqueDOuverture(sienne.id);
  }
  const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
  if (etats.includes(cle)) return;
  const avec = [...etats, cle];
  const note = `${ligne.label} : ${p.marque === "ouverture" ? "ébranlé (Frappe étourdissante)" : "hésitant (Technique de la Paume)"}`;
  if (p.callerIsGm) await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { conditions: avec }, actorUserId: p.callerId, note });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: ligne.id, conditions: avec }] });
}

/**
 * Une phrase libre : Patience défensive, Porté par le vent, Plénitude physique
 * (activations de la fiche, qui paient leur action Bonus et leur Credo), ou la
 * fin de la Paume vibratoire (sur la créature qui vibre : une attaque de
 * l'action Attaque, puis l'effet tombe). En combat, rend le compte du tour ;
 * hors combat, le fait seul.
 */
export async function moineSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<{ geste: ActionCommuneJouee["geste"] | null; fait: string } | null> {
  // La phrase d'abord : rien n'est lu pour toute autre phrase.
  if (!/patience|vent|pl[ée]nitude|vibration/i.test(p.text)) return null;
  const geste = gesteLibreDuMoine(p.text, p.ctx.sheet.features.map((f) => f.key));
  if (!geste) return null;
  const nom = p.ctx.entityName;
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  if (geste.regle === PAUME_VIBRATOIRE) return finirLesVibrations(supabase, { ...p, callerIsGm });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: geste.regle,
    activationId: geste.activation,
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
  });
  const fait = r.ok
    ? `${nom} : ${geste.nom}${p.enCombat ? " (action Bonus)" : ""}. ${r.changes.join(" ")}`.trim()
    : `${geste.nom} non jouée : ${r.reason === "not_enough_resource" ? "plus assez de points de Credo (ou d'utilisations) avant un repos" : r.reason}.`;
  return { geste: await compteDuTour(supabase, p), fait };
}

async function finirLesVibrations(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; enCombat: boolean; callerIsGm: boolean },
): Promise<{ geste: ActionCommuneJouee["geste"] | null; fait: string }> {
  const nom = p.ctx.entityName;
  const lu = p.enCombat ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  if (!lu) return { geste: null, fait: `${nom} ne peut mettre fin aux vibrations qu'en combat, sur la créature qui les porte.` };
  const effets = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: lu.lignes.map((l) => l.id) });
  const vibre = effets.find((e) => {
    const payload = zStoredEffectPayload.safeParse(e.payload);
    return payload.success && payload.data.effectId === EFFET_VIBRATIONS && payload.data.source === p.ctx.entityId;
  });
  if (!vibre?.combat_participant_id) return { geste: await compteDuTour(supabase, p), fait: `Aucune créature du combat ne porte les vibrations de ${nom}.` };
  // Une attaque de l'action Attaque (ou l'action elle-même) : le compte du tour d'abord, la sauvegarde ensuite.
  const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "attack" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
  if (paye && "interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} ne peut pas agir pour achever la Paume vibratoire (${paye.interdit}).` };
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: PAUME_VIBRATOIRE,
    activationId: "quivering-palm-end",
    variantId: null,
    targetParticipantIds: [vibre.combat_participant_id],
    callerId: p.callerId,
    callerIsGm: p.callerIsGm,
    locale: p.locale,
    skipBudget: true,
  });
  await expireFeatureEffects(supabase, {
    campaignId: p.campaignId,
    events: [{ kind: "dismissed", by: p.ctx.entityId, effectInstanceId: vibre.id }],
    callerId: p.callerId,
    callerIsGm: p.callerIsGm,
    ownEntityId: p.ctx.entityId,
  });
  const fait = r.ok ? `${nom} met fin aux vibrations de la Paume vibratoire. ${r.changes.join(" ")}`.trim() : `Paume vibratoire non achevée : ${r.reason}.`;
  return { geste: paye, fait };
}

/** En combat, le compte du tour tel que l'activation l'a laissé ; hors combat, rien. */
async function compteDuTour(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; enCombat: boolean }): Promise<ActionCommuneJouee["geste"] | null> {
  if (!p.enCombat) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  return lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;
}

/**
 * À la table : la frappe et les techniques, pour `resolveTargetedRoll` (qui ne peut importer les
 * activations, cycle) ; passées par les routes du jet ciblé et par la reprise d'une fenêtre.
 */
export function moineALaTable(supabase: TypedClient, p: { campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale }) {
  return {
    payer: (ctx: CharacterActionContext, frappe: FrappeDuMoine) => payerLaFrappeDuMoine(supabase, { ctx, campaignId: p.campaignId, callerId: p.callerId, locale: p.locale, frappe, callerIsGm: p.callerIsGm }),
    techniques: (ctx: CharacterActionContext, techniques: readonly TechniqueDuMoine[], cibleParticipantId: string) =>
      jouerTechniquesDuMoine(supabase, { ctx, pending: { monk_techniques: [...techniques], target_id: `participant:${cibleParticipantId}` }, campaignId: p.campaignId, callerId: p.callerId, locale: p.locale, callerIsGm: p.callerIsGm }),
  };
}
