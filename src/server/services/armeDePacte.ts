import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import {
  ACTIVATION_ARME_DE_PACTE,
  ARMES_DE_PACTE_INVOCABLES,
  EFFET_ARME_DE_PACTE,
  PACTE_DE_LA_LAME,
  armeDePacteDemandee,
  type TypeDuPacte,
} from "@/src/core/rules/pacteDeLaLame";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { activateFeature } from "@/src/server/services/featureActivation";
import { poserArmeDePacteInvoquee, retirerArmesDePacteInvoquees } from "@/src/server/services/inventoryActions";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/** Les effets d'arme de pacte que porte le personnage (un seul en principe ; plusieurs après une course, tous rompus). */
const liensDuPacte = (ctx: Pick<CharacterActionContext, "activeEffects">) =>
  ctx.activeEffects.filter((e) => e.ruleKey === PACTE_DE_LA_LAME && (e.effectId === EFFET_ARME_DE_PACTE || e.effectId.startsWith(`${EFFET_ARME_DE_PACTE}-`)));

export type ArmeDePacteRefus = "feature_not_owned" | "weapon_not_allowed" | "item_not_found" | "not_found" | string;

/**
 * V4-137 — le Pacte de la lame (action Bonus) : invoquer une arme de corps à
 * corps (`invoquer`, clé du SRD : posée dans le sac, tenue, `conjured: "pact"`)
 * ou lier une arme tenue (`lier`, identifiant d'objet). Le type de dégâts
 * (`type`) est la variante de l'activation ; `null` garde celui de l'arme.
 *
 * L'ordre protège l'ancien lien : la nouvelle arme est posée, l'activation
 * jouée (coût, lien `armeLiee`), et seulement si elle réussit, les anciens liens
 * tombent et les anciennes armes invoquées disparaissent. Un refus retire la
 * nouvelle arme invoquée et ne touche à rien d'autre.
 *
 * Coût (docs/QUOTAS.md) : la fiche, une écriture du sac pour une arme
 * invoquée, une activation, et une suppression par ancien lien.
 */
export async function lierArmeDePacte(
  supabase: TypedClient,
  p: {
    entityId: string;
    campaignId: string;
    callerId: string;
    callerIsGm: boolean;
    locale: Locale;
    lier?: string;
    invoquer?: string;
    type: TypeDuPacte | null;
    ctx?: CharacterActionContext;
  },
): Promise<{ ok: true; itemId: string; changes: string[] } | { ok: false; reason: ArmeDePacteRefus; detail?: string }> {
  const ctx = p.ctx ?? (await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale));
  if (!ctx) return { ok: false, reason: "not_found" };
  if (!ctx.sheet.features.some((f) => f.key === PACTE_DE_LA_LAME)) return { ok: false, reason: "feature_not_owned" };
  const anciens = liensDuPacte(ctx);

  let itemId: string;
  let invoquee = false;
  if (p.invoquer !== undefined) {
    if (!ARMES_DE_PACTE_INVOCABLES.has(p.invoquer)) return { ok: false, reason: "weapon_not_allowed", detail: p.invoquer };
    const pose = await poserArmeDePacteInvoquee(supabase, { entityId: p.entityId, weaponKey: p.invoquer, actorUserId: p.callerId, newId: randomUUID() });
    if ("error" in pose) return { ok: false, reason: pose.error };
    itemId = pose.itemId;
    invoquee = true;
  } else if (p.lier !== undefined) {
    itemId = p.lier;
  } else {
    return { ok: false, reason: "item_not_found" };
  }

  const r = await activateFeature(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    ruleKey: PACTE_DE_LA_LAME,
    activationId: ACTIVATION_ARME_DE_PACTE,
    variantId: p.type,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm: p.callerIsGm,
    locale: p.locale,
    armeLiee: itemId,
  });
  if (!r.ok) {
    if (invoquee) await retirerArmesDePacteInvoquees(supabase, { entityId: p.entityId, actorUserId: p.callerId, seulement: itemId });
    return { ok: false, reason: r.reason, ...(r.detail ? { detail: r.detail } : {}) };
  }
  // Le nouveau lien est posé : les anciens tombent (le même effet sur la même arme a déjà été remplacé par l'activation).
  for (const e of anciens) await deleteFeatureEffect(supabase, e.instanceId);
  await retirerArmesDePacteInvoquees(supabase, { entityId: p.entityId, actorUserId: p.callerId, garder: itemId });
  return { ok: true, itemId, changes: r.changes };
}

/**
 * V4-137 — « Rompre » : le lien tombe, l'arme invoquée disparaît. Sans action
 * (le SRD ne la décrit pas ; c'est le geste de la carte pour ranger l'arme).
 */
export async function romprePacte(supabase: TypedClient, p: { entityId: string; campaignId: string; callerId: string; locale: Locale }): Promise<{ ok: true; rompus: number } | { ok: false; reason: "not_found" }> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return { ok: false, reason: "not_found" };
  const anciens = liensDuPacte(ctx);
  for (const e of anciens) await deleteFeatureEffect(supabase, e.instanceId);
  await retirerArmesDePacteInvoquees(supabase, { entityId: p.entityId, actorUserId: p.callerId });
  return { ok: true, rompus: anciens.length };
}

// --- la phrase du solo ------------------------------------------------------------

export type PacteJoue = { geste: ActionCommuneJouee["geste"] | null; fait: string };

const NOMS_DES_TYPES: Record<TypeDuPacte, string> = { necrotic: "nécrotiques", psychic: "psychiques", radiant: "radiants" };

/**
 * V4-137 — le solo, par la phrase : « j'invoque une épée longue de pacte »,
 * « je lie ma rapière à mon pacte, dégâts radiants ». Sans arme nommée : celle
 * qu'on tient, sinon une épée longue. En combat, l'action Bonus se paie sur le
 * compte du tour (comme le druide) ; hors combat, le fait seul.
 *
 * Coût : rien pour une phrase sans « pacte » ni pour une fiche sans l'aptitude.
 */
export async function pacteDeLaLameSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<PacteJoue | null> {
  // La phrase d'abord : rien à lire pour toute autre phrase.
  if (!/pacte/i.test(p.text) || !p.ctx.sheet.features.some((f) => f.key === PACTE_DE_LA_LAME)) return null;
  const sac = (p.ctx.inventoryData?.items ?? []).flatMap((i) => {
    if (!("ref" in i) || i.ref.kind !== "rule") return [];
    const key = i.ref.key;
    const arme = p.ctx.weaponByKey[key];
    if (!arme || arme.isRanged) return [];
    return [{ id: i.id, noms: [p.ctx.ruleNameByKey[key], key].filter((n): n is string => typeof n === "string" && n.length > 0), tenue: i.equipped === true }];
  });
  const demande = armeDePacteDemandee(p.text, sac);
  if (!demande) return null;
  const nom = p.ctx.entityName;
  const tenue = sac.find((a) => a.tenue);
  const cible = demande.lier !== undefined || demande.invoquer !== undefined ? demande : tenue ? { ...demande, lier: tenue.id } : { ...demande, invoquer: "longsword" };
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await lierArmeDePacte(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
    type: cible.type,
    ctx: p.ctx,
    ...(cible.lier !== undefined ? { lier: cible.lier } : {}),
    ...(cible.invoquer !== undefined ? { invoquer: cible.invoquer } : {}),
  });
  const type = cible.type ? `, ses dégâts ${NOMS_DES_TYPES[cible.type]}` : "";
  const bonus = p.enCombat ? " (action Bonus)" : "";
  const fait = r.ok
    ? cible.invoquer !== undefined
      ? `${nom} invoque son arme de pacte${type}${bonus} : elle frappe au Charisme.`
      : `${nom} lie son arme au pacte${type}${bonus} : elle frappe au Charisme.`
    : refus(nom, r.reason);
  return { geste: await compteDuTour(supabase, p), fait };
}

async function compteDuTour(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; enCombat: boolean }): Promise<PacteJoue["geste"]> {
  if (!p.enCombat) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  return lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;
}

function refus(nom: string, reason: string): string {
  if (reason === "weapon_not_held") return `${nom} doit tenir une arme de corps à corps pour la lier au pacte.`;
  if (reason === "weapon_not_allowed") return "Le pacte n'invoque qu'une arme courante ou de guerre de corps à corps.";
  if (reason === "budget_exhausted" || reason === "no_bonus_action") return `${nom} n'a plus d'action Bonus ce tour pour l'arme de pacte.`;
  return `L'arme de pacte n'a pas pu être invoquée (${reason}).`;
}
