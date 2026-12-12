import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { lisLesMarques, marquesDe } from "@/src/core/rules/situation";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { MARQUE_DU_CHASSEUR } from "@/src/core/rules/rodeur";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { listCombatParticipants } from "@/src/server/repos/combats";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { effetsDuCombat, marquesSurLaCible } from "@/src/server/services/marquesEtTransferts";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-173 — le rôdeur au tour solo, par la phrase : « je me fonds dans les
 * fourrés » (Voile de la nature, action Bonus), « je puise dans mes forces »
 * (Infatigable, action Magie). Chaque geste est l'activation de la fiche : le
 * moteur paie le coût et pose l'effet. En combat, rend le compte du tour comme
 * les actions communes ; hors combat, le fait seul.
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase ni pour une fiche sans ces
 * aptitudes ; sinon une activation, et le compte du tour relu en combat.
 */
export type RodeurJoue = { geste: ActionCommuneJouee["geste"] | null; fait: string };

const VOILE = "ranger-natures-veil";
const INFATIGABLE = "ranger-tireless";

const plat = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Le geste du rôdeur que demande la phrase : `veil`, `tireless`, ou `null`. Pur, exporté pour les tests. */
export function gesteDuRodeur(texte: string): "veil" | "tireless" | null {
  const t = plat(texte);
  if (/voile de la nature|\bje (me fonds|disparais|m'efface|me rends invisible)\b|nature'?s veil/.test(t)) return "veil";
  if (/\binfatigable\b|\bje puise dans mes (dernieres )?forces\b|\btireless\b/.test(t)) return "tireless";
  return null;
}

export async function rodeurSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<RodeurJoue | null> {
  const geste = gesteDuRodeur(p.text);
  if (!geste) return null;
  const ruleKey = geste === "veil" ? VOILE : INFATIGABLE;
  if (!p.ctx.sheet.features.some((f) => f.key === ruleKey)) return null;
  const nom = p.ctx.entityName;
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey,
    activationId: geste === "veil" ? "natures-veil" : "tireless",
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
  });
  const fait = r.ok
    ? geste === "veil"
      ? `${nom} invoque le Voile de la nature et devient invisible jusqu'à la fin de son prochain tour${p.enCombat ? " (action Bonus)" : ""}. ${r.changes.join(" ")}`.trim()
      : `${nom} puise dans les forces primitives (Infatigable${p.enCombat ? ", action Magie" : ""}). ${r.changes.join(" ")}`.trim()
    : r.reason === "not_enough_resource"
      ? `${nom} a épuisé ${geste === "veil" ? "son Voile de la nature" : "Infatigable"} jusqu'au prochain repos long.`
      : `Le geste du rôdeur n'a pas pu être joué (${r.reason}).`;
  return { geste: await compteDuTour(supabase, p), fait };
}

async function compteDuTour(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; enCombat: boolean }): Promise<RodeurJoue["geste"]> {
  if (!p.enCombat) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  return lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;
}

/** « ma proie », « que j'ai marqué », « marqué » : la phrase vise la proie de la Marque sans la nommer. */
export function visePaLaMarque(texte: string): boolean {
  return /\b(ma proie|marque(e|s)?\b|que j'ai marque)/.test(plat(texte));
}

/**
 * V4-173 (ex-V4-141) — la créature qu'un test de Perception ou de Survie vise en solo : celle de la phrase
 * (la cible choisie par la barre d'intention), ou, quand la phrase parle de sa proie, la créature qui porte la
 * Marque du chasseur du personnage. Rien à lire si aucune règle de sa fiche ne lit une marque.
 * Rend la clé que `rollSkillCheck` comprend (`participant:<id>` ou l'id de l'entité).
 *
 * Coût : la cible nommée, rien ; « ma proie » : les lignes du combat et leurs effets, ou les effets des présents.
 */
export async function cibleDuTestSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; skill: string; text: string; targetId: string | null },
): Promise<string | null> {
  if (p.skill !== "perception" && p.skill !== "survival") return null;
  if (!lisLesMarques(p.ctx.sheet.situationalModifiers)) return null;
  if (p.targetId) return p.targetId.startsWith("entity:") ? p.targetId.slice("entity:".length) : p.targetId;
  if (!visePaLaMarque(p.text)) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  if (scene?.activeCombatId) {
    const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
    const pcEntityIds = new Set([p.ctx.entityId]);
    const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: scene.activeCombatId, participants: lignes, pcEntityIds, callerIsGm: true });
    const proie = lignes.find((l) => l.entity_id !== p.ctx.entityId && marquesSurLaCible(effets, l, p.ctx.entityId, pcEntityIds).marques.includes(MARQUE_DU_CHASSEUR));
    return proie ? `participant:${proie.id}` : null;
  }
  const presents = (scene?.present ?? []).map((x) => x.entityId).filter((id) => id !== p.ctx.entityId);
  if (presents.length === 0) return null;
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: presents, participantIds: [] });
  for (const id of presents) {
    const effets = rows.filter((r) => r.entity_id === id).flatMap((r) => effectFromRow(r, id) ?? []);
    if (marquesDe(effets, p.ctx.entityId).marques.includes(MARQUE_DU_CHASSEUR)) return id;
  }
  return null;
}
