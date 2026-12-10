import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Advantage } from "@/src/core/rules/weaponMastery";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import {
  COUP_BRUTAL,
  ONCE_FRENESIE,
  RAGE,
  RAGE_EFFECT,
  TEMERITE,
  TEMERITE_EFFECT,
  coupBrutalALaTouche,
  coupBrutalAuMax,
  coupBrutalDansLaPhrase,
  coupsBrutauxConnus,
  desDeFrenesie,
  entreEnRage,
  frenesieSApplique,
  prolongeLaRage,
  temeriteDansLaPhrase,
} from "@/src/core/rules/barbare";
import { getCombatParticipantById } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { activateFeature } from "@/src/server/services/featureActivation";
import { aptitudesDe, barbareAvantLeJet, caracteristiqueDeLArme, enRage, temeraire, type ActiverTemerite, type BarbareALaPose } from "@/src/server/services/barbareAuJet";
import { daterPourLeTour, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { pousser } from "@/src/server/services/soloBottes";
import type { DeplacementForceEcrit } from "@/src/server/services/deplacementForceSolo";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-130 — le barbare dans le tour solo, en deux temps comme les bottes :
 *
 * 1. **à la pose** de l'attaque (`barbareALaPose`) : la phrase choisit la
 *    Témérité (« sans retenue », « témérairement »), jouée à la première
 *    attaque du tour avec une arme de Force ; puis le Coup brutal (« coup
 *    brutal au jarret »), vérifié (Témérité ce tour, Force, pas de
 *    désavantage, une fois par tour) : l'avantage du jet est alors renoncé ;
 * 2. **à la touche** (`barbareALaTouche`) : le Coup brutal pose ses marques ou
 *    repousse la cible ; ses d10 et ceux de la Frénésie (Berserker) partent
 *    avec les dégâts chaînés.
 *
 * Coût (docs/QUOTAS.md) : rien sans Témérité sur la fiche. Sinon, à la pose,
 * le combat et ses lignes (deux lectures) ; une activation si la Témérité est
 * prise ; une écriture de la ligne si un Coup brutal l'est. À la touche, le
 * combat et ses lignes ; une ligne de plus pour les marques ou la poussée.
 */

/**
 * La Témérité activée par la fiche (effet de la Témérité, sans compter de geste :
 * elle accompagne l'attaque). Une fermeture : rien n'est lu tant qu'elle n'est pas appelée.
 * Passée à `barbareAvantLeJet` par le solo et par les routes du jet ciblé.
 */
export function temeriteParLaFiche(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale }
): ActiverTemerite {
  return async () => {
    const r = await activateFeature(supabase, {
      entityId: p.entityId,
      campaignId: p.campaignId,
      ruleKey: TEMERITE,
      activationId: TEMERITE_EFFECT,
      variantId: null,
      targetParticipantIds: [],
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      locale: p.locale,
      skipBudget: true,
    });
    return r.ok ? { ok: true } : { ok: false, reason: r.reason };
  };
}

export async function barbareALaPose(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; itemId: string; avantageActuel: Advantage }
): Promise<BarbareALaPose | null> {
  const aptitudes = aptitudesDe(p.ctx);
  if (!aptitudes.includes(TEMERITE)) return null;
  const connus = coupsBrutauxConnus(aptitudes);
  const coups = connus.length > 0 ? coupBrutalDansLaPhrase(p.text, connus, coupBrutalAuMax(aptitudes).effets) : null;
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  return barbareAvantLeJet(supabase, {
    ...p,
    callerIsGm,
    temerite: temeriteDansLaPhrase(p.text),
    coupBrutal: coups,
    activerTemerite: temeriteParLaFiche(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, callerId: p.callerId, callerIsGm, locale: p.locale }),
  });
}

/**
 * À la touche : les marques et la poussée du Coup brutal (sur la ligne de la
 * cible), et les dés en plus des dégâts chaînés (d10 du Coup brutal, d6 de la
 * Frénésie, une fois par tour sur la première cible touchée).
 */
export async function barbareALaTouche(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; pending: PendingRequest }
): Promise<{ effects: ResolvedEffect[]; facts: string[]; des: { count: number; faces: number; label: string }[]; zone?: DeplacementForceEcrit["zone"] }> {
  const vide = { effects: [], facts: [], des: [] };
  const aptitudes = aptitudesDe(p.ctx);
  const coups = p.pending.brutal_strikes ?? [];
  const frenetique = aptitudes.includes("berserker-frenzy");
  if (coups.length === 0 && !frenetique) return vide;
  const tour = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!tour) return vide;
  const effects: ResolvedEffect[] = [];
  const facts: string[] = [];
  const des: { count: number; faces: number; label: string }[] = [];
  let zone: DeplacementForceEcrit["zone"] | undefined;
  const ref = p.pending.combat_ref ?? null;

  if (coups.length > 0 && aptitudes.includes(COUP_BRUTAL) && ref) {
    const cible = await getCombatParticipantById(supabase, ref.target);
    const etats = Array.isArray(cible?.conditions) ? cible.conditions.filter((c): c is string => typeof c === "string") : [];
    const issue = coupBrutalALaTouche({ coups, aptitudes, targetKey: `participant:${ref.target}`, sourceId: ref.attacker, round: ref.round, etatsDeLaCible: etats });
    effects.push(...issue.effects);
    facts.push(...issue.notes);
    des.push({ ...issue.des, label: "Coup brutal" });
    if (issue.push) {
      const poussee = await pousser(supabase, { campaignId: p.campaignId, attaquantId: ref.attacker, cibleId: ref.target, metres: issue.push.metres });
      facts.push(...poussee.facts.map((f) => f.replace(/^Poussée/, "Coup appuyé")));
      if (poussee.zone) zone = poussee.zone;
    }
  }

  const caracteristique = caracteristiqueDeLArme(p.ctx, p.pending.action_id);
  if (frenesieSApplique({ aptitudes, enRage: enRage(p.ctx), temeraire: temeraire(p.ctx), caracteristique, dejaCeTour: tour.usage.once[ONCE_FRENESIE] === tour.stamp })) {
    const bonus = actorNumbersFor(p.ctx, RAGE)["column.class_specific_rage_damage_bonus"] ?? 2;
    const frenesie = desDeFrenesie(bonus);
    if (frenesie.count > 0) {
      des.push({ ...frenesie, label: "Frénésie" });
      facts.push(`Frénésie : ${frenesie.count}d6 de dégâts en plus.`);
      await daterPourLeTour(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, cles: [ONCE_FRENESIE], callerIsGm: true });
    }
  }
  return { effects, facts, des, ...(zone ? { zone } : {}) };
}

/**
 * En combat, une phrase libre fait entrer en Rage (« j'entre en rage ») ou la
 * prolonge (« je garde ma rage ») : l'activation de la fiche, qui paie l'action
 * Bonus sur le compte du tour et, Rage déjà active, la prolonge sans usage.
 * Coût : rien sans Rage sur la fiche ni phrase qui la nomme ; sinon une
 * activation, puis le compte du tour relu (deux lectures).
 */
export async function rageSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string }
): Promise<ActionCommuneJouee | null> {
  if (!p.ctx.sheet.features.some((f) => f.key === RAGE)) return null;
  if (!entreEnRage(p.text) && !prolongeLaRage(p.text)) return null;
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: RAGE,
    activationId: RAGE_EFFECT,
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
  });
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const fait = r.ok
    ? r.applied.length > 0
      ? `${lu.ligne.label} entre en Rage (action Bonus).${r.changes.length > 0 ? ` ${r.changes.join(" ")}` : ""}`
      : `${lu.ligne.label} : ${r.changes.join(" ")}`
    : r.reason === "not_enough_resource"
      ? `${lu.ligne.label} n'a plus d'usage de Rage avant un repos.`
      : `La Rage n'a pas pu être jouée (${r.reason}).`;
  return { geste: { budget: lu.budget, over: r.ok ? r.overBudget : false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu }, fait, aide: null };
}


export type { BarbareALaPose };
