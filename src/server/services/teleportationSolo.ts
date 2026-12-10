import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Point } from "@/src/core/rules/geometry";
import type { SceneState } from "@/src/core/rules/scene";
import type { ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import { arriveeDansLaPiece, lireTeleportation, zonesApresTeleportation } from "@/src/core/rules/teleportation";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { FAVEUR_DEPLACEMENT_DIMENSIONNEL } from "@/src/core/rules/faveursEpiques";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { planDeLaPiece, positionsDuCombat, zonesDepuis } from "@/src/server/services/scenePlan";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * Les activations de téléportation que la phrase du solo sait jouer, et leur
 * portée (celle de l'effet `teleport` de leur fiche). Une seule aujourd'hui :
 * on généralisera (lecture des blocs d'activation) au troisième cas concret.
 */
const TELEPORTS_SOLO = [{ ruleKey: FAVEUR_DEPLACEMENT_DIMENSIONNEL, activationId: "dimensional-step", porteeM: 9 }] as const;

/**
 * V4-113 (brique C12) — en combat solo, « je me téléporte près d'Ysolde »,
 * « loin d'eux » : le moteur choisit la place (la plus proche de la personne
 * visée, ou la plus loin des menaces, parmi les espaces libres que le
 * personnage voit à portée), puis l'activation de la fiche la vérifie et
 * l'écrit, sans mouvement ni attaque d'opportunité. Sans plan, les zones
 * vis-à-vis du personnage changent (`zones`, que la boucle de tour reporte
 * dans la scène, comme une poussée).
 *
 * Coût (QUOTAS) : rien sans l'aptitude ni la phrase ; sinon le combat et ses
 * lignes, le plan de la pièce (une lecture), l'activation, le tour relu.
 */
export async function teleportationSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState },
): Promise<(ActionCommuneJouee & { zones: Record<string, ZoneDeCombat> }) | null> {
  const tp = TELEPORTS_SOLO.find((t) => p.ctx.sheet.features.some((f) => f.key === t.ruleKey));
  if (!tp) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const autres = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0);
  const but = lireTeleportation(p.text, autres.map((l) => ({ id: l.id, nom: l.label })));
  if (!but) return null;
  const menaces = autres.filter((l) => l.is_ally !== lu.ligne.is_ally);
  const geste = (over: boolean) => ({ budget: lu.budget, over, neuf: !suiteDuTour(lu.budget, lu.stamp), lu });
  const nom = lu.ligne.label;

  // Sur le plan : la place choisie par le moteur ; aucune place libre en vue à portée, rien ne se joue.
  const at = positionsDuCombat(lu.lignes);
  let destination: Point | undefined;
  if (at[lu.ligne.id]) {
    const plan = (await planDeLaPiece(supabase, p.scene))?.plan ?? null;
    if (plan) {
      const vise = "pres" in but && at[but.pres] ? { pres: at[but.pres]! } : { loinDe: menaces.flatMap((m) => (at[m.id] ? [at[m.id]!] : [])) };
      destination = arriveeDansLaPiece({ plan, at, moiId: lu.ligne.id, porteeM: tp.porteeM, vise }) ?? undefined;
      if (!destination) return { geste: geste(false), fait: `${nom} ne voit aucun espace libre à ${tp.porteeM} m : pas de téléportation.`, aide: null, zones: {} };
    }
  }

  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: tp.ruleKey,
    activationId: tp.activationId,
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
    ...(destination ? { destination } : {}),
  });
  if (!r.ok) {
    const pourquoi = r.reason === "limit_reached" ? "déjà jouée ce tour-ci" : r.reason === "requires_not_met" ? "seulement aussitôt après une attaque ou un sort" : r.reason;
    return { geste: geste(false), fait: `La téléportation de ${nom} n'a pas pu être jouée (${pourquoi}).`, aide: null, zones: {} };
  }

  // Les zones vis-à-vis du personnage : relues depuis sa nouvelle place, ou, sans plan, déduites du but.
  const zones: Record<string, ZoneDeCombat> = {};
  if (destination) {
    const relue = zonesDepuis(p.scene, lu.lignes, { ...at, [lu.ligne.id]: destination }, destination);
    for (const x of relue.present) if (x.zone === "engaged" || x.zone === "near" || x.zone === "far") zones[x.entityId] = x.zone;
  } else {
    const avant: Record<string, ZoneDeCombat> = {};
    for (const x of p.scene.present) if (x.zone === "engaged" || x.zone === "near" || x.zone === "far") avant[x.entityId] = x.zone;
    const entite = (id: string) => lu.lignes.find((l) => l.id === id)?.entity_id ?? null;
    const pres = "pres" in but ? entite(but.pres) : null;
    Object.assign(zones, zonesApresTeleportation(avant, tp.porteeM, pres ? { pres } : { loinDe: menaces.flatMap((m) => (m.entity_id ? [m.entity_id] : [])) }));
  }
  const vers = "pres" in but ? ` près de ${autres.find((l) => l.id === but.pres)?.label ?? "sa cible"}` : " loin de ses adversaires";
  return { geste: geste(r.overBudget), fait: `${nom} se téléporte${vers} (${tp.porteeM} m au plus, sans action ni attaque d'opportunité).`, aide: null, zones };
}
