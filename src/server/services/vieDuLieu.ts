import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { niveauDe } from "@/src/core/plume/niveauDeLangue";
import type { VueADire } from "@/src/core/plume/premiereVue";
import { apresLAvoirEntendu, choisirLeSujet, onParleIci, sujetsDuLieu } from "@/src/core/plume/vieDuLieu";
import { SeededRng } from "@/src/core/dice/rng";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import type { SceneState } from "@/src/core/rules/scene";
import { rangDuPresent } from "@/src/core/rules/sceneLife";
import { politiquesDeLaVille } from "@/src/core/schemas/blocks/settlement";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { ref } from "@/src/core/plume/fait";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { putSceneState } from "@/src/server/repos/sceneStates";
import { coursQuiFontParler, retenirUneRumeurDIci } from "@/src/server/services/comptoir";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { dire } from "@/src/server/services/recueilDesFaits";
import { noterTemoignage } from "@/src/server/services/testimony";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-321 — Quelqu'un parle, à la table voisine, et le personnage l'entend. Le
 * choix est pur (`src/core/plume/vieDuLieu.ts`) ; ici, ce qui est appris s'écrit
 * avec sa source : un événement, une loi ou un édit sur la page de la ville
 * (« Selon Mabelle : … »), un prix dans ses « Cours connus ».
 *
 * Coût (docs/QUOTAS.md) : rien, sauf les tours où l'on entend quelque chose,
 * trois par lieu et par jour de jeu au plus : trois lectures légères, la scène
 * réécrite, et le témoignage.
 */
export async function ecouterLeLieu(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; sessionId: string; eventId: string; callerId: string },
  t: { scene: SceneState; graine: number; presents: readonly PresentQuiParle[]; adresseId: string | null }
): Promise<{ fait: string; vue: VueADire } | null> {
  const { scene } = t;
  const { day: jour, hour: heure } = scene.time;
  const life = scene.life?.locationId === scene.locationId ? scene.life : null;
  const voisins = t.presents.filter((x) => x.id !== t.adresseId);
  if (!life || scene.voyage || voisins.length === 0 || !onParleIci({ graine: t.graine, tour: p.eventId, life, jour, presents: t.presents.length })) return null;

  const cityId = life.cityId ?? null;
  const [facettes, cours] = await Promise.all([
    cityId ? listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [cityId], userId: null }) : null,
    cityId ? coursQuiFontParler(supabase, { worldId: p.worldId, scene, cityId }) : [],
  ]);
  const sujet = choisirLeSujet(
    sujetsDuLieu({ life, jour, heure, connues: cityId ? (facettes?.get(cityId) ?? new Set()) : null, politiques: politiquesDeLaVille(life.settlement), cours }),
    t.graine,
    p.eventId
  );
  if (!sujet) return null;
  const qui = voisins[new SeededRng(deriveSeed(t.graine, "vie_du_lieu_voix", p.eventId)).nextInt(voisins.length)]!;

  if (cityId && sujet.cours) await retenirUneRumeurDIci(supabase, { worldId: p.worldId, userId: p.callerId, cityId, jour, cours: sujet.cours });
  if (cityId && !sujet.cours) {
    await noterTemoignage(supabase, {
      worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, sessionEventId: p.eventId, callerId: p.callerId,
      propose: { informant_id: qui.id, about_id: cityId, claim: sujet.dit },
      informants: [{ id: qui.id, name: qui.name }],
      absents: [{ id: cityId, notableId: null, label: "la ville" }],
    });
    if (sujet.facette) await revealFacets(supabase, { campaignId: p.campaignId, entityId: cityId, facets: [sujet.facette], userId: null, sourceEventId: p.eventId });
  }
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, life: apresLAvoirEntendu(life, sujet, jour) }, updatedBy: p.callerId });

  const niveau = niveauDe({ ...rangDuPresent(scene, qui), metier: qui.metier ?? null });
  return {
    fait: dire({ sorte: "entendu", acteur: ref(qui.id, qui.name), texte: sujet.dit }),
    vue: { id: qui.id, phrases: [{ symbole: "entendu", situation: { lieu: life.placeType, niveau }, cases: { nom: qui.name, dit: sujet.dit } }], facettes: [] },
  };
}
