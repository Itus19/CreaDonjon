import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import type { Locale } from "@/src/i18n/request";
import { ABJURATION_D_ENNEMIS, abjurationDemandee, ciblesDAbjuration, CONDUIT_DU_PALADIN, perceptionDivineDemandee, PERCEPTION_DIVINE, PERCEPTION_DIVINE_ROUNDS } from "@/src/core/rules/paladin";
import { nommeDansLaPhrase } from "@/src/core/rules/clerc";
import { detectionUntil } from "@/src/core/rules/spellCastChoices";
import type { SceneState } from "@/src/core/rules/scene";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/** Ce que la Perception divine laisse dans la scène : redite à chaque tour, sans concentration, pendant 10 minutes. */
export type DetectionTenue = NonNullable<SceneState["detection"]>[string];

export type PaladinJoue = {
  geste: ActionCommuneJouee["geste"] | null;
  fait: string;
  detection?: DetectionTenue;
  /** V4-197 (Foulée d'ombre) : après une téléportation sans plan, les zones vis-à-vis du personnage. */
  zones?: Record<string, ZoneDeCombat>;
};

/**
 * V4-191 — le Conduit divin du paladin au tour solo, par la phrase :
 * « j'use de ma Perception divine » (action Bonus en combat, hors combat
 * aussi) et « j'abjure le diable » (action Magie, en combat). L'activation de
 * la fiche joue le coût en Conduit divin, la sauvegarde, l'état et ce qui est
 * perçu ; le moteur choisit les cibles de l'Abjuration (les nommées d'abord,
 * au plus le modificateur de Charisme).
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase ni pour une fiche sans
 * Conduit divin ; sinon le tour du personnage (une lecture, en combat), une
 * activation, et pour la Perception les lectures de la révélation (présents,
 * fiches de stats, lignes du combat).
 */
export async function paladinSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState | null },
): Promise<PaladinJoue | null> {
  const perception = perceptionDivineDemandee(p.text);
  const abjuration = !perception && abjurationDemandee(p.text);
  if (!perception && !abjuration) return null;
  const cles = new Set(p.ctx.sheet.features.map((f) => f.key));
  if (!cles.has(perception ? CONDUIT_DU_PALADIN : ABJURATION_D_ENNEMIS)) return null;
  const nom = p.ctx.entityName;
  const enCombat = Boolean(p.scene?.activeCombatId);
  const lu = enCombat ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  // Une phrase refusée avant le geste ne coûte rien : le compte du tour tel quel.
  const tel = lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;

  let cibles: string[] = [];
  if (abjuration) {
    if (!lu) return { geste: null, fait: `${nom} brandit son symbole sacré, mais aucun ennemi ne lui fait face.` };
    const pj = lu.ligne;
    const adversaires = lu.lignes.filter((l) => l.is_ally !== pj.is_ally && (l.hp_current === null || l.hp_current > 0) && !l.hidden_from_players);
    if (adversaires.length === 0) return { geste: tel, fait: `${nom} brandit son symbole sacré, mais aucun adversaire ne se tient là.` };
    const nommes = adversaires.flatMap((_, i) => {
      // Chaque adversaire nommé dans la phrase, un par un (la phrase peut en nommer plusieurs).
      const seul = nommeDansLaPhrase(p.text, [adversaires[i]!.label]);
      return seul === null ? [] : [i];
    });
    cibles = ciblesDAbjuration(nommes, adversaires.length, p.ctx.sheet.abilities.cha.mod).map((i) => adversaires[i]!.id);
  }

  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: perception ? CONDUIT_DU_PALADIN : ABJURATION_D_ENNEMIS,
    activationId: perception ? "divine-sense" : "abjure-foes",
    variantId: null,
    targetParticipantIds: cibles,
    // V4-118 (H4) : la consigne de la phrase répartit une réserve de dégâts entre les cibles.
    phrase: p.text,
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
  });
  const titre = perception ? "Perception divine" : "Abjuration d'ennemis";
  if (!r.ok) return { geste: tel, fait: refus(nom, titre, r.reason) };
  const apres = enCombat ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  const geste = apres ? { budget: apres.budget, over: r.overBudget, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : null;
  const fait = `${nom} canalise sa divinité : ${titre}${enCombat ? (perception ? " (action Bonus)" : " (action Magie)") : ""}. ${r.changes.join(" ")}`.trim();
  if (!perception || !p.scene) return { geste, fait };
  const detection: DetectionTenue = {
    spellKey: CONDUIT_DU_PALADIN,
    until: detectionUntil(p.scene.time, PERCEPTION_DIVINE_ROUNDS),
    reveal: { what: PERCEPTION_DIVINE.what, creature_types: [...(PERCEPTION_DIVINE.creature_types ?? [])], range_m: PERCEPTION_DIVINE.range_m },
    label: titre,
    concentration: false,
  };
  return { geste, fait, detection };
}

function refus(nom: string, titre: string, reason: string): string {
  if (reason === "not_enough_resource") return `${nom} n'a plus de Conduit divin avant un repos.`;
  if (reason === "out_of_range") return `${titre} : une cible est hors de portée.`;
  return `${titre} n'a pas pu être joué (${reason}).`;
}
