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
 * Le combat s'ouvre ; rien si un combat tourne déjà. Les complices (les PNJ hostiles qui l'ont suivi dans la
 * pièce voisine) se joignent à l'embuscade : chacun jette sa Discrétion, et le personnage n'est surpris que si
 * aucun ne se trahit. Le piège déjoué (le personnage avait percé l'appât), c'est lui qui les prend de court :
 * désavantage à leur Initiative, pas à la sienne.
 *
 * Sur le plan de la pièce, il surgit au contact du personnage, de derrière un meuble (`embuscadeAuContact`).
 *
 * Coût (docs/QUOTAS.md), seulement quand un appât est suivi : sa fiche et sa page, la scène et le plan (une
 * écriture de la scène si le personnage vient d'entrer dans la pièce), puis l'ouverture du combat.
 */
export async function lAppatSeReferme(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; pcEntityId: string; locale: Locale; lanceurId: string; complices?: readonly string[]; dejoue?: boolean; perceptionPassive: number }
): Promise<{ faits: string[]; combat: boolean }> {
  const ids = [p.lanceurId, ...(p.complices ?? []).filter((x) => x !== p.lanceurId)];
  const [blocs, pages] = await Promise.all([listBlocksByTypeForEntities(supabase, ids, "statblock"), listEntitiesByIds(supabase, ids)]);
  // Chacun jette sa Discrétion : le personnage n'est surpris que si aucun ne se trahit. Le piège déjoué, il n'y a rien à jeter.
  let surpris = p.dejoue !== true;
  for (const id of p.dejoue ? [] : ids) {
    const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.entity_id === id)?.data);
    const mod = fiche.success ? modificateurJetPnj(fiche.data, NPC_CHECK_ACTIONS.se_cacher) : 0;
    if (!resoudreJetPnj(mod, ddDeLEmbuscade(p.perceptionPassive), serverRng).reussi) surpris = false;
  }
  const noms = ids.map((id) => pages.find((e) => e.id === id)?.name ?? "Un PNJ");
  const nom = noms.join(", ");
  // Sur le plan de la pièce, s'il y en a un et que le personnage y est posé : chacun surgit au contact, de derrière un meuble.
  // Passé dans la pièce voisine d'où venait la voix : il y entre par la porte, et les places de cette pièce se posent.
  let scene = await getSceneState(supabase, p.campaignId);
  const lu = scene ? await planDeLaPiece(supabase, scene) : null;
  if (scene && lu && !positionDuPj(scene, p.pcEntityId)) {
    scene = positionsAJour(scene, lu, p.pcEntityId).scene;
    await putSceneState(supabase, { campaignId: p.campaignId, state: scene, updatedBy: p.callerId });
  }
  const pc = scene ? positionDuPj(scene, p.pcEntityId) : null;
  let places: Record<string, Point> | undefined;
  let obstacle: string | null = null;
  if (scene?.positions && lu && pc) {
    const at = { ...scene.positions.at };
    places = { [p.pcEntityId]: pc };
    for (const id of ids) {
      const surgit = embuscadeAuContact(lu.plan, at, p.pcEntityId, id);
      if (!surgit) continue;
      at[id] = surgit.point;
      places[id] = surgit.point;
      if (id === p.lanceurId) obstacle = surgit.obstacle;
    }
  }
  const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: ids, noms, but: "vaincre", surpris, ...(p.dejoue ? { creaturesSurprises: true } : {}), ...(places ? { places } : {}) });
  const plusieurs = ids.length > 1;
  const derriere = obstacle ? ` de derrière ${obstacle}` : "";
  const fait = p.dejoue
    ? `${nom}, à couvert${obstacle ? ` derrière ${obstacle}` : ""}, ${plusieurs ? "n'ont" : "n'a"} pas le temps de réagir : le personnage savait le piège.`
    : surpris
    ? `${nom} ${plusieurs ? "surgissent" : "surgit"}${derriere || (plusieurs ? " de leur cachette" : " de sa cachette")} : la voix était un piège.`
    : `Le personnage repère ${nom}, ${plusieurs ? "qui l'attendaient" : "qui l'attendait"} à couvert${obstacle ? ` derrière ${obstacle}` : ""} : la voix était un piège.`;
  return { faits: ouvert.combat ? [fait, ...ouvert.faits] : [], combat: ouvert.combat };
}
