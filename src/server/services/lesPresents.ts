import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { confidencesPossibles } from "@/src/core/psyche/aveux";
import { gendersFromPronounSets } from "@/src/core/psyche/orientation";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { parlerConnu } from "@/src/core/rules/observations";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { zPronouns } from "@/src/core/rules/pronouns";
import type { SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, archetypeCalcule, graineCalculee } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { archetypeDeVie, metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { knownAsByTarget } from "@/src/server/services/turnContext";

type TypedClient = SupabaseClient<Database>;

/** Ces états laissent quelqu'un sans geste. */
const SANS_GESTE = new Set(["unconscious", "paralyzed", "petrified", "stunned", "incapacitated"]);

/** Un compagnon, un familier ou un mort-vivant suit son maître : ce n'est pas un habitant qui vaque. */
const SUIVENT = new Set(["familier", "compagnon", "mort-anime"]);

/** Les présents de la pièce, hors ce qui suit un maître et hors les assommés. */
export function quiPeutParler(scene: SceneState, playerEntityId: string): string[] {
  return presentsIci(scene)
    .filter((x) => x.entityId !== playerEntityId && !SUIVENT.has(x.disposition ?? "") && !(scene.assommes ?? []).some((a) => a.entityId === x.entityId))
    .map((x) => x.entityId);
}

const lisible = (b: { visibility_level: string }) => b.visibility_level === "public" || b.visibility_level === "players";

function ceQueSaPageMontre(fiche: unknown, encadres: readonly { data: unknown }[]): NonNullable<PresentQuiParle["su"]> {
  const genres = gendersFromPronounSets(zPronouns.safeParse((fiche as { pronouns?: unknown } | null | undefined)?.pronouns).data?.sets ?? []);
  return { genre: genres.length === 1 ? genres[0]! : "inconnu", metier: metierDesEntrees(encadres.flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? [])) };
}

/** Les présents de la pièce qui peuvent agir, avec leur fiche ; puis les esquisses, sans fiche. */
export async function lireLesPresents(supabase: TypedClient, p: { campaignId: string; playerEntityId: string }, scene: SceneState, ids: string[]): Promise<PresentQuiParle[]> {
  const [entites, surnoms, blocs, attitudes, etats, facettes, savoirs] =
    ids.length === 0
      ? ([[], new Map<string, string>(), [], [], [], new Map<string, Set<string>>(), []] as const)
      : await Promise.all([
          listEntitiesByIds(supabase, ids),
          knownAsByTarget(supabase, p.playerEntityId),
          listBlocksByTypesForEntities(supabase, ids, ["personality", "infobox", "statblock", "inventory", "character"]),
          listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: ids, targetEntityId: p.playerEntityId }),
          listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: ids }),
          listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: ids, userId: null }),
          listNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.playerEntityId, knowerIds: ids }),
        ]);

  const reels = ids.flatMap((id): PresentQuiParle[] => {
    const entite = entites.find((e) => e.id === id);
    // Une entité que la personne qui joue ne peut pas lire ne se nomme pas (règle 11).
    if (!entite) return [];
    const etat = zRuntimeState.safeParse(etats.find((e) => e.entity_id === id)?.state).data;
    if (etat?.conditions.some((c) => SANS_GESTE.has(c))) return [];
    const lire = (type: string) => blocs.filter((b) => b.entity_id === id && b.block_type === type);
    const fiche = zStatblockBlockData.safeParse(lire("statblock")[0]?.data).data;
    // Un loup ne croise pas les bras : les bêtes et les monstres n'ont pas de gestes d'habitant.
    if (fiche && !/^human/i.test(fiche.creature_type.trim())) return [];
    const personnalite = zPersonalityBlockData.safeParse(lire("personality")[0]?.data).data;
    const inventaire = zInventoryBlockData.safeParse(lire("inventory")[0]?.data).data;
    const infobox = lire("infobox").flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? []);
    const travailleur = scene.life?.locationId === scene.locationId ? scene.life.workers.find((w) => w.entityId === id) : undefined;
    const attitude = attitudes.find((a) => a.source_entity_id === id);
    const ressenti = axesDepuisJson(attitude?.axes) ?? {};
    const amitie = amitieDansLaScene(scene, id, ressenti.friendship_hostility ?? null);
    return [
      {
        id,
        name: surnoms.get(id) ?? entite.name,
        archetype:
          travailleur?.archetype ??
          (travailleur?.seed !== undefined ? archetypeCalcule(scene, travailleur.seed) : null) ??
          archetypeDeVie({ routine: personnalite?.routine ?? null, metier: metierDesEntrees(infobox) }).key,
        poles: personnalite?.poles ?? [],
        motive: personnalite?.motive ?? null,
        ressenti: amitie === null ? ressenti : { ...ressenti, friendship_hostility: amitie },
        facade: axesDepuisJson(attitude?.shown_axes),
        objets: (inventaire?.items ?? []).flatMap((i) => (i.concealed || i.equipped === false ? [] : "ref" in i ? (i.ref.kind === "rule" ? [{ nom: i.ref.key }] : []) : [{ nom: i.label }])),
        // Un seul objet venu du récit par personne : sinon l'inventaire gonflerait à chaque tour.
        peutRecevoir: inventaire !== undefined && !inventaire.items.some((i) => i.id.startsWith("recit-")),
        parle: personnalite && parlerConnu(personnalite.speech) ? personnalite.speech : null,
        parlerDejaEntendu: facettes.get(id)?.has("speech") ?? false,
        humeur: scene.present.find((x) => x.entityId === id)?.disposition,
        aUneFiche: fiche !== undefined,
        // Ce que sa page montre déjà à la personne qui joue n'est plus une confidence.
        confidences: personnalite ? confidencesPossibles({ personality: personnalite, known: facettes.get(id) ?? new Set(), lisibles: { bloc: lisible(lire("personality")[0]!) } }) : [],
        sait: savoirs.filter((k) => k.knowerId === id),
        metier: metierDesEntrees(infobox),
        // Connu sous un surnom, il n'a pas encore livré qui il est : ni métier ni genre ne sortent de sa page (règle 5).
        ...(surnoms.has(id) ? {} : { su: ceQueSaPageMontre(lire("character").filter(lisible)[0]?.data, lire("infobox").filter(lisible)) }),
      },
    ];
  });

  const esquisses = esquissesIci(scene).map((s): PresentQuiParle => {
    const graine = graineCalculee(s.id);
    const amitie = amitieDansLaScene(scene, s.id, null);
    return {
      id: s.id,
      name: s.name,
      archetype: graine === null ? null : archetypeCalcule(scene, graine),
      poles: [],
      motive: null,
      ressenti: amitie === null ? {} : { friendship_hostility: amitie },
      facade: null,
      objets: [],
      peutRecevoir: true,
      parle: null,
      // Tirée à graine fixe, sa façon de parler reste la même ; elle se dit tant qu'on fait connaissance.
      parlerDejaEntendu: s.timesSpoken > 0,
      humeur: s.disposition,
      aUneFiche: false,
      confidences: [],
      sait: [],
    };
  });
  return [...reels, ...esquisses];
}
