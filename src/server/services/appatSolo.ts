import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ddDeLEmbuscade } from "@/src/core/rules/illusionsDePnj";
import { modificateurJetPnj, NPC_CHECK_ACTIONS, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { embuscadeAuContact } from "@/src/core/rules/scenePositions";
import type { Point } from "@/src/core/rules/geometry";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { ouvrirLeCombat } from "@/src/server/services/embuscade";
import { planDeLaPiece, positionDuPj, positionsAJour } from "@/src/server/services/scenePlan";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-198 — le personnage a suivi le bruit trompeur d'un PNJ hostile (`mondeDuTour` a retiré l'illusion) :
 * le PNJ l'attendait caché et attaque. Sa Discrétion (dé du serveur, fiche allégée) contre la Perception
 * passive du personnage : au-dessus, le personnage est surpris (désavantage à l'Initiative, ADR 0121).
 * Le combat s'ouvre ; rien si un combat tourne déjà.
 *
 * Sur le plan de la pièce, il surgit au contact du personnage, de derrière un meuble (`embuscadeAuContact`).
 *
 * Coût (docs/QUOTAS.md), seulement quand un appât est suivi : sa fiche et sa page, la scène et le plan (une
 * écriture de la scène si le personnage vient d'entrer dans la pièce), puis l'ouverture du combat.
 */
export async function lAppatSeReferme(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; pcEntityId: string; locale: Locale; lanceurId: string; perceptionPassive: number }
): Promise<{ faits: string[]; combat: boolean }> {
  const [blocs, [page]] = await Promise.all([listBlocksByTypeForEntities(supabase, [p.lanceurId], "statblock"), listEntitiesByIds(supabase, [p.lanceurId])]);
  const fiche = zStatblockBlockData.safeParse(blocs[0]?.data);
  const mod = fiche.success ? modificateurJetPnj(fiche.data, NPC_CHECK_ACTIONS.se_cacher) : 0;
  const surpris = resoudreJetPnj(mod, ddDeLEmbuscade(p.perceptionPassive), serverRng).reussi;
  const nom = page?.name ?? "Un PNJ";
  // Sur le plan de la pièce, s'il y en a un et que le personnage y est posé : il surgit au contact, de derrière un meuble.
  // Passé dans la pièce voisine d'où venait la voix : il y entre par la porte, et les places de cette pièce se posent.
  let scene = await getSceneState(supabase, p.campaignId);
  const lu = scene ? await planDeLaPiece(supabase, scene) : null;
  if (scene && lu && !positionDuPj(scene, p.pcEntityId)) {
    scene = positionsAJour(scene, lu, p.pcEntityId).scene;
    await putSceneState(supabase, { campaignId: p.campaignId, state: scene, updatedBy: p.callerId });
  }
  const pc = scene ? positionDuPj(scene, p.pcEntityId) : null;
  const surgit = scene?.positions && lu && pc ? embuscadeAuContact(lu.plan, scene.positions.at, p.pcEntityId, p.lanceurId) : null;
  const places: Record<string, Point> | undefined = pc && surgit ? { [p.pcEntityId]: pc, [p.lanceurId]: surgit.point } : undefined;
  const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: [p.lanceurId], noms: [nom], but: "vaincre", surpris, ...(places ? { places } : {}) });
  const derriere = surgit?.obstacle ? ` de derrière ${surgit.obstacle}` : "";
  const fait = surpris ? `${nom} surgit${derriere || " de sa cachette"} : la voix était un piège.` : `Le personnage repère ${nom}, qui l'attendait à couvert${derriere ? `${derriere.replace(" de derrière", " derrière")}` : ""} : la voix était un piège.`;
  return { faits: ouvert.combat ? [fait, ...ouvert.faits] : [], combat: ouvert.combat };
}
