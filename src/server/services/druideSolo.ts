import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { CHOIX_FORMES_CONNUES, FORME_SAUVAGE, formeDemandee, regainDemande, retourDemande } from "@/src/core/rules/druide";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

const REGAIN_SAUVAGE = "druid-wild-resurgence";
const ACTIVATION_FORME = "wild-shape";

/**
 * V4-167 — le druide au tour solo, par la phrase : « je prends la forme du
 * loup », « je reprends ma forme », « je dépense un emplacement pour regagner
 * une Forme sauvage », « je convertis une Forme sauvage en emplacement ».
 * Chaque geste est l'activation de la fiche (ou la fin de l'effet pour le
 * retour) : le moteur vérifie la forme, paie le coût, pose le profil. En combat,
 * rend le compte du tour comme les actions communes ; hors combat, le fait seul.
 *
 * Coût (docs/QUOTAS.md) : rien pour une phrase qui ne demande aucun de ces
 * gestes ni pour une fiche sans Forme sauvage ; sinon les noms des formes
 * (une lecture), une activation, et le compte du tour relu en combat.
 */
export type DruideJoue = { geste: ActionCommuneJouee["geste"] | null; fait: string };

export async function druideSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<DruideJoue | null> {
  // La phrase d'abord (rien à lire pour toute autre phrase), puis l'aptitude.
  if (!retourDemande(p.text) && regainDemande(p.text) === null && !/forme|transform|metamorphos|métamorphos/i.test(p.text)) return null;
  const aptitude = p.ctx.sheet.features.find((f) => f.key === FORME_SAUVAGE);
  if (!aptitude) return null;
  const nom = p.ctx.entityName;

  // Le retour : finir l'effet (action Bonus en combat).
  if (retourDemande(p.text)) {
    const forme = p.ctx.formeSauvage;
    if (!forme) return { geste: await compteDuTour(supabase, p), fait: `${nom} n'est pas sous Forme sauvage.` };
    let geste: DruideJoue["geste"] = null;
    if (p.enCombat) {
      const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "bonus" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
      if (paye && "interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} n'a plus d'action Bonus ce tour pour reprendre sa forme.` };
      geste = paye;
    }
    await expireFeatureEffects(supabase, {
      campaignId: p.campaignId,
      events: [{ kind: "dismissed", by: p.ctx.entityId, effectInstanceId: forme.effectInstanceId }],
      callerId: p.callerId,
      callerIsGm: true,
      onlyBearer: p.ctx.entityId,
      ownEntityId: p.ctx.entityId,
    });
    return { geste, fait: `${nom} quitte la forme de ${forme.name.toLowerCase()} et redevient soi-même${p.enCombat ? " (action Bonus)" : ""}.` };
  }

  // Regain sauvage : un emplacement contre une utilisation, ou l'inverse (sans action).
  const regain = regainDemande(p.text);
  if (regain) {
    if (!p.ctx.sheet.features.some((f) => f.key === REGAIN_SAUVAGE)) return null;
    // L'emplacement dépensé : le plus bas qui reste (une lecture de l'état de jeu de plus, pour cette phrase seulement).
    let slotLevel: number | undefined;
    if (regain === "slot_to_use") {
      const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
      const slots = p.ctx.sheet.spellcasting?.slots ?? {};
      slotLevel = Object.keys(slots).map(Number).sort((a, b) => a - b).find((n) => (etat.spell_slots_used[String(n)] ?? 0) < (slots[n] ?? 0));
      if (slotLevel === undefined) return { geste: await compteDuTour(supabase, p), fait: `${nom} n'a plus d'emplacement de sort à dépenser.` };
    }
    const r = await activer(supabase, p, REGAIN_SAUVAGE, regain === "slot_to_use" ? "slot-to-wild-shape" : "wild-shape-to-slot", null, slotLevel ? { slotLevel } : {});
    const fait = r.ok
      ? `Regain sauvage : ${regain === "slot_to_use" ? "un emplacement de sort dépensé, une utilisation de Forme sauvage regagnée" : "une utilisation de Forme sauvage dépensée"}. ${r.changes.join(" ")}`.trim()
      : refus(nom, r.reason);
    return { geste: await compteDuTour(supabase, p), fait };
  }

  // La transformation : la forme nommée parmi les formes connues et les formes de la fiche.
  const variantes = zActivationBlockData.safeParse(aptitude.activation)?.data?.activations.find((a) => a.id === ACTIVATION_FORME)?.variants ?? [];
  const deLaFiche = variantes.flatMap((v) => v.effects.flatMap((e) => (e.action === "transform" && typeof e.form === "string" ? [{ variante: v.id, cle: e.form }] : [])));
  const connues = ((p.ctx.characterData.choices[CHOIX_FORMES_CONNUES] as string[] | undefined) ?? []).filter((k) => typeof k === "string");
  const cles = [...new Set([...connues, ...deLaFiche.map((f) => f.cle)])];
  if (!/forme|transform|metamorphos|métamorphos/i.test(p.text)) return null;
  const noms = await resolveRuleNames(supabase, p.ctx.rulesetId, p.locale, cles);
  const demandee = formeDemandee(p.text, cles.map((k) => ({ key: k, noms: [noms.get(k) ?? k] })));
  if (demandee === null) return null;
  const cle = demandee !== "" ? demandee : (connues[0] ?? deLaFiche[0]?.cle);
  if (!cle) return { geste: await compteDuTour(supabase, p), fait: `${nom} ne connaît encore aucune forme : à choisir sur la fiche.` };
  const variante = deLaFiche.find((f) => f.cle === cle)?.variante ?? deLaFiche[0]?.variante ?? null;
  const r = await activer(supabase, p, FORME_SAUVAGE, ACTIVATION_FORME, variante, { creature: cle });
  const nomDeForme = (noms.get(cle) ?? cle).toLowerCase();
  const fait = r.ok
    ? `${nom} prend la forme de ${nomDeForme}${p.enCombat ? " (action Bonus)" : ""}${demandee === "" ? ", la première forme connue faute d'en nommer une" : ""}. ${r.changes.join(" ")}`.trim()
    : refus(nom, r.reason, r.detail);
  return { geste: await compteDuTour(supabase, p), fait };
}

async function activer(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale },
  ruleKey: string,
  activationId: string,
  variantId: string | null,
  extra: { creature?: string; slotLevel?: number },
) {
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  return activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey,
    activationId,
    variantId,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
    ...(extra.creature ? { creature: extra.creature } : {}),
    ...(extra.slotLevel ? { spell: { slotLevel: extra.slotLevel } } : {}),
  });
}

/** En combat, le compte du tour tel que l'activation l'a laissé ; hors combat, rien. */
async function compteDuTour(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; enCombat: boolean }): Promise<DruideJoue["geste"]> {
  if (!p.enCombat) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  return lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;
}

function refus(nom: string, reason: string, detail?: string): string {
  if (reason === "not_enough_resource") return `${nom} n'a plus d'utilisation de Forme sauvage (ou d'emplacement) avant un repos.`;
  if (reason === "creature_not_allowed") {
    if (detail === "cr_too_high") return `Cette bête est trop puissante pour la Forme sauvage de ${nom} à son niveau.`;
    if (detail === "no_fly_yet") return `${nom} ne peut pas encore prendre une forme qui vole (niveau 8).`;
    if (detail === "not_beast") return "La Forme sauvage ne prend que la forme d'une Bête.";
    return `${nom} ne connaît pas cette forme : les formes connues se choisissent sur la fiche.`;
  }
  if (reason === "requires_not_met") return `${nom} a encore une utilisation de Forme sauvage : Regain sauvage ne sert pas.`;
  return `Le geste du druide n'a pas pu être joué (${reason}).`;
}
