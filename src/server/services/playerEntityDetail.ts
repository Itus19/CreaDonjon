import { bullesPourLaPersonne } from "@/src/server/services/monstresDevoiles";
import "server-only";
import { blocSansLEnvers } from "@/src/core/worldgen/enversCache";
import { referencesDeFiche } from "@/src/core/entities/referencesDeFiche";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { filterBlocks, filterSegments, isAdminViewer, type VisibilityLevel } from "@/src/core/visibility";
import { applyInlineImageVisibility, inlineImageIdsIn } from "@/src/core/images/inlineImage";
import { buildViewerForWorld } from "@/src/server/services/visibility";
import type { BlockDisplay } from "@/src/core/schemas/blocks/envelope";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { infoboxEntityRefIds, zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { retirerCiblesCachees } from "@/src/core/linker/refsCachees";
import { collectRefTargetIds } from "@/src/core/linker/refTargets";
import { RELATION_LABELS_FR } from "@/src/i18n/fr";
import { type BlockRow, listBlocksForEntity } from "@/src/server/repos/blocks";
import { inventaireVisible } from "@/src/server/services/maledictionsEtIdentification";
import {
  resolveEntityRefExcerpts,
  resolveRuleRefPreviews,
  warmRuleChain,
  type EntityRefPreview,
  type RuleRefPreview,
} from "@/src/server/services/refPreview";
import type { Locale } from "@/src/i18n/request";
import { getEntityBySlug } from "@/src/server/repos/entities";
import { getPortraitLayout } from "@/src/server/services/entityPortraits";
import { getBackgroundMetaForBlock } from "@/src/server/services/blockImages";
import type { ImageBlockData } from "@/src/core/schemas/blocks/image";
import type { WikiBackground } from "@/src/server/services/publicShare";
import type { EntityPortraitLayout } from "@/src/server/repos/entityPortraits";
import { zGenealogyBlockData } from "@/src/core/schemas/blocks/genealogy";
import { getFamilyTree } from "@/src/server/services/genealogy";
import { zMapBlockData } from "@/src/core/schemas/blocks/map";
import { resolveMapSource } from "@/src/server/services/mapSource";
import { listVisibleMapPins } from "@/src/server/services/mapPins";
import { listVisibleMapRegions } from "@/src/server/services/mapRegions";
import { listCampaigns, resolveCampaignId } from "@/src/server/services/campaigns";
import { distinctiveMarks, readSegmentsWithMarks, type MarkReader } from "@/src/core/rules/concealedMarks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { asSoloPlayer } from "@/src/core/visibility/soloPlayer";
import { readNpcDisplayView, readNpcPsycheView, type NpcDisplayView } from "@/src/server/services/facetDiscoveries";
import { lireLesLanguesDeLaVille, lireUneLangue, type LangueDeLaVille } from "@/src/server/services/pagesDesLangues";
import { lireLesLoisConnues, type LoisDeLaVille } from "@/src/server/services/loisConnues";
import { lireSaVie, type FaitDeSaVie } from "@/src/server/services/mainSurLesVies";
import type { PsycheDecouverte } from "@/src/core/psyche/psycheDecouverte";
import { zQuestBlockData } from "@/src/core/schemas/blocks/quest";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { personalityForNonGm, zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zRelationshipBlockData } from "@/src/core/schemas/blocks/relationship";
import { zRelationsGraphBlockData } from "@/src/core/schemas/blocks/relationsGraph";
import { getAttitudeEvents, getCurrentAttitude, getPersonalityEvents, getWorldviewEvents } from "@/src/server/services/psyche";
import { getRelationsGraph } from "@/src/server/services/relationsGraph";
import { getCalendar } from "@/src/server/services/worlds";
import { listVisibleRelations } from "@/src/server/services/relations";
import { listEntitiesForWorld, listEntitiesByIds, type EntitySummary } from "@/src/server/repos/entities";
import { carteDuLieuPourLecteur, type PublicBlock, type PublicRelation } from "./publicShare";
import { lairEntityIds, resolveLair } from "@/src/server/services/statblockLair";
import { listPlayerVisibleEntityIds } from "@/src/server/services/entities";
import { isJournalDraftHiddenFrom, SESSION_JOURNAL_KIND } from "@/src/server/services/sessionJournal";

type TypedClient = SupabaseClient<Database>;

function toVisibilityAware(row: BlockRow) {
  return {
    ...row,
    visibility: {
      level: row.visibility_level as VisibilityLevel,
      scopeId: row.visibility_scope_id,
      createdBy: row.created_by,
    },
  };
}

/**
 * Meme filtrage que `publicShare.ts` (filterTextBlockSegments) mais
 * parametre par un vrai viewer joueur plutot que fige a l'anonyme.
 * `createdBy: null` : un segment ne suit pas son auteur (aucun segment ne
 * le fait aujourd'hui) — "private" ne peut donc jamais se resoudre a vrai
 * pour personne, meme motif et meme comportement que la version publique,
 * jamais une regression introduite ici.
 */
function filterTextBlockSegmentsForViewer(blockType: string, data: Json, viewer: Awaited<ReturnType<typeof buildViewerForWorld>>, marks: MarkReader | null): Json {
  if (blockType !== "text") return data;
  const parsed = zTextBlockData.safeParse(data);
  if (!parsed.success) return data;
  const aware = parsed.data.segments.map((segment) => ({ ...segment, visibility: { ...segment.visibility, createdBy: null } }));
  // V3.2-81 : un signe dissimulé se lit selon ce qu'on a découvert, pas selon sa visibilité.
  const lisible = (segment: (typeof aware)[number]) => filterSegments([segment], viewer).length > 0;
  const segments = readSegmentsWithMarks(aware, lisible, marks).map(({ visibility, ...rest }) => ({
    ...rest,
    visibility: { level: visibility.level, scopeId: visibility.scopeId },
  }));
  // V3.2-103 : la liste des signes distinctifs, même filtrage (règle 5).
  const signes = distinctiveMarks(aware, lisible, marks);
  return { ...parsed.data, segments, ...(signes.length > 0 ? { distinctiveMarks: signes } : {}) } as unknown as Json;
}

function filterTimelineEntriesForViewer(blockType: string, data: Json, viewer: Awaited<ReturnType<typeof buildViewerForWorld>>): Json {
  if (blockType !== "timeline") return data;
  const parsed = zTimelineBlockData.safeParse(data);
  if (!parsed.success) return data;
  const aware = parsed.data.entries.map((entry) => ({ ...entry, visibility: { ...entry.visibility, createdBy: null } }));
  const entries = filterSegments(aware, viewer).map(({ visibility, ...rest }) => ({
    ...rest,
    visibility: { level: visibility.level, scopeId: visibility.scopeId },
  }));
  return { ...parsed.data, entries } as unknown as Json;
}

/** V3.1-70 — les aspirations d'un bloc `personality`, chacune à sa visibilité, comme les événements ci-dessus. */
function filterPersonalityAspirationsForViewer(blockType: string, data: Json, viewer: Awaited<ReturnType<typeof buildViewerForWorld>>): Json {
  if (blockType !== "personality") return data;
  const parsed = zPersonalityBlockData.safeParse(data);
  if (!parsed.success) return data;
  const aware = parsed.data.aspirations.map((a) => ({ ...a, visibility: { ...a.visibility, createdBy: null } }));
  const aspirations = filterSegments(aware, viewer).map(({ visibility, ...rest }) => ({
    ...rest,
    visibility: { level: visibility.level, scopeId: visibility.scopeId },
  }));
  return { ...parsed.data, aspirations, ...personalityForNonGm(parsed.data) } as unknown as Json;
}

/**
 * Meme forme que `PublicRelation` (`publicShare.ts`) mais pour un vrai
 * joueur authentifie — reutilise `listVisibleRelations` (deja le chemin
 * pour `EditEntityForm`), traduit juste le libelle comme le fait
 * `toPublicRelations` cote public.
 */
async function listPlayerRelations(supabase: TypedClient, worldId: string, entityId: string, userId: string): Promise<PublicRelation[]> {
  // V3.2-51 : le même lecteur que les blocs ; en solo, la vue joueur.
  const rows = await listVisibleRelations(supabase, worldId, entityId, userId, await viewerFor(supabase, worldId, userId));
  return rows.map((r) => ({
    id: r.id,
    relationType: r.relationType,
    label: RELATION_LABELS_FR[r.label] ?? r.label,
    other: r.other,
  }));
}

/**
 * Les trois mémoïsations qui suivent sont le jumeau exact de celles de
 * `publicShare.ts` (V2.1-20 lot 2.1), et pour la même raison : le
 * `layout.tsx` de l'onglet Wiki a besoin du MÊME fond que la page, et doit le
 * payer une fois. `createClient` (lib/supabase/server.ts) est mémoïsé, donc le
 * client est stable sur toute la requête et `cache()` mord — ce qui ne serait
 * pas vrai avec une fabrique nue (la leçon de V2.1-19).
 *
 * Arguments primitifs uniquement : `cache()` compare par identité, et un objet
 * `params` construit à chaque appel rendrait la mémoïsation inerte sans que
 * rien ne le signale.
 *
 * Mémoïsé ICI, au niveau du service, jamais sur `listBlocksForEntity` ni sur
 * `buildViewerForWorld` : ces dépôts sont appelés depuis des chemins
 * d'ÉCRITURE, où une valeur figée par un appel antérieur serait un bug.
 */
const viewerFor = cache(async function viewerFor(supabase: TypedClient, worldId: string, userId: string) {
  const [viewer, solo] = await Promise.all([buildViewerForWorld(supabase, worldId, userId), soloCampaignFor(supabase, worldId)]);
  // V3.2-51 (ADR 0118 §7) : dans le monde d'une partie solo, le wiki se lit
  // en vue joueur, même pour la personne propriétaire — c'est ce que son
  // personnage sait. Les écrans du MJ gardent le lecteur réel.
  return solo ? asSoloPlayer(viewer, solo) : viewer;
});

/** La partie solo du monde, s'il en a une (« un monde = une campagne »). Même lecture mémoïsée que `resolveCampaignId`. */
const soloCampaignFor = cache(async function soloCampaignFor(supabase: TypedClient, worldId: string): Promise<string | null> {
  const campaigns = await listCampaigns(supabase, worldId);
  return campaigns.find((c) => c.mode === "solo")?.id ?? null;
});

const entityFor = cache(function entityFor(supabase: TypedClient, worldId: string, entitySlug: string) {
  return getEntityBySlug(supabase, worldId, entitySlug);
});

/**
 * V3.2-81 — Ce que CE lecteur a découvert des signes dissimulés de la fiche,
 * et s'il en est le personnage. Deux lectures (la partie, ses facettes et ses
 * personnages), seulement quand un texte de la fiche porte un signe dissimulé.
 */
async function markReaderFor(
  supabase: TypedClient,
  params: { worldId: string; entityId: string; userId: string; rows: readonly { block_type: string; data: Json }[] }
): Promise<MarkReader | null> {
  const aDesSignes = params.rows.some((row) => {
    if (row.block_type !== "text") return false;
    const lu = zTextBlockData.safeParse(row.data);
    return lu.success && lu.data.segments.some((segment) => segment.concealed);
  });
  if (!aDesSignes) return null;
  const campaignId = await resolveCampaignId(supabase, params.worldId);
  if (!campaignId) return null;
  const [connus, personnages] = await Promise.all([
    listFacetDiscoveries(supabase, { campaignId, entityIds: [params.entityId], userId: params.userId }),
    listCampaignCharacters(supabase, campaignId),
  ]);
  return {
    owner: personnages.some((p) => p.entity_id === params.entityId && p.user_id === params.userId && p.is_pc),
    known: connus.get(params.entityId) ?? new Set<string>(),
  };
}

/** Les blocs d'une fiche, filtrés pour CE viewer — bloc puis segment, comme partout ailleurs. */
const getPlayerVisibleBlocks = cache(async function getPlayerVisibleBlocks(
  supabase: TypedClient,
  worldId: string,
  entitySlug: string,
  userId: string
): Promise<PublicBlock[]> {
  const entity = await entityFor(supabase, worldId, entitySlug);
  if (!entity) return [];

  const [rows, viewer] = await Promise.all([
    listBlocksForEntity(supabase, entity.id),
    viewerFor(supabase, worldId, userId),
  ]);

  // V3.1-189 : meme ordre que `getPublicVisibleBlocks` (publicShare.ts) — les
  // images du texte se lisent sur les blocs BRUTS, avant le filtrage.
  const rawInlineIds = inlineImageIdsIn(rows.map((row) => ({ id: row.id, blockType: row.block_type, data: row.data })));
  const marks = await markReaderFor(supabase, { worldId, entityId: entity.id, userId, rows });
  const visible = filterBlocks(rows.map(toVisibilityAware), viewer)
    .map((row) => ({
      id: row.id,
      blockType: row.block_type,
      display: row.display as unknown as BlockDisplay,
      data: filterPersonalityAspirationsForViewer(
        row.block_type,
        filterTimelineEntriesForViewer(row.block_type, filterTextBlockSegmentsForViewer(row.block_type, row.data, viewer, marks), viewer),
        viewer
      ),
      displayOrder: row.display_order,
    }))
    .sort((a, b) => a.displayOrder - b.displayOrder);
  // V4-339 (règle 5) : hors MJ, la page d'une ville dit la loi, jamais l'envers.
  if (!isAdminViewer(viewer)) for (const b of visible) b.data = blocSansLEnvers(b.blockType, b.data) as Json;
  // V4-95 (règle 5) : un objet magique non identifié part déguisé, sauf pour le MJ d'une table.
  const deguises = await Promise.all(
    visible.map(async (b) => (b.blockType === "inventory" ? { ...b, data: await inventaireVisible(supabase, { worldId, entityId: entity.id, userId, data: b.data }) } : b))
  );
  // V4-85 (ADR 0185) : la carte d'un lieu se lit au prix de sa ville, comme en jeu, même quand la carte du monde est fermée à ce lecteur.
  const auMarche = await Promise.all(
    deguises.map(async (b) => (b.blockType === "price_list" ? { ...b, data: await carteDuLieuPourLecteur(supabase, entity.id, b.data) } : b))
  );
  return applyInlineImageVisibility(rawInlineIds, auMarche);
});

/**
 * Le fond de page wiki d'une fiche pour CE viewer, seul — sans le reste de la
 * fiche (V2.1-20 lot 2.1).
 *
 * Appelé par le `layout.tsx` de l'onglet Wiki pour poser les jetons de teinte
 * et la div de fond DANS LE HTML, et par la page dans SES DEUX branches : la
 * lecture comme l'éditeur. C'est la décision de l'auteur — une fiche éditable
 * porte le fond de sa fiche, comme en lecture. Elle referme du même coup une
 * incohérence plus ancienne que ce ticket : la branche éditable n'enregistrait
 * aucun fond, donc une navigation client depuis une fiche illustrée y
 * conservait le fond de la fiche PRÉCÉDENTE, alors qu'un chargement à froid
 * n'en avait aucun.
 *
 * Même garde que partout : le bloc de fond n'est cherché que parmi les blocs
 * déjà filtrés, donc un bloc réservé au MJ ne peut jamais imposer un fond à
 * une joueuse qui ne le voit pas.
 */
export const getPlayerWikiBackground = cache(async function getPlayerWikiBackground(
  supabase: TypedClient,
  worldId: string,
  entitySlug: string,
  userId: string
): Promise<WikiBackground | null> {
  const blocks = await getPlayerVisibleBlocks(supabase, worldId, entitySlug, userId);
  const backgroundBlock = blocks.find(
    (b) => b.blockType === "image" && (b.data as unknown as ImageBlockData).useAsWikiBackground
  );
  if (!backgroundBlock) return null;

  const meta = await getBackgroundMetaForBlock(supabase, backgroundBlock.id);
  if (!meta) return null;

  const data = backgroundBlock.data as unknown as ImageBlockData;
  return {
    imageUrl: data.url,
    blurPx: data.backgroundBlurPx,
    fadeMs: data.fadeMs,
    hue: meta.hue,
    chroma: meta.chroma,
    mode: meta.availableModes[0] ?? "dark",
  };
});

/**
 * Fiche + blocs pour l'onglet Wiki de la coquille joueur (retour
 * utilisateur : "leur bouton de wiki [doit] permettre de visualiser le wiki
 * public mais... avec [leur] sidebar d'outil") — meme structure et memes
 * composants de rendu que `getPublicEntityDetail` (`PublicBlock`,
 * `PublicBlockView`, jamais un deuxieme rendu par type de bloc a
 * entretenir), mais avec la VRAIE visibilite du joueur authentifie
 * (`buildViewerForWorld`, deja le chemin de `listVisibleBlocks`) plutot que
 * celle, plus etroite, d'un visiteur anonyme — un contenu marque "players"
 * (ni public, ni prive a une personne) redevient donc visible ici, alors
 * qu'il resterait cache sur le lien de partage public.
 *
 * Client de l'appelant (RLS ordinaire), JAMAIS `service_role` — ce fichier
 * n'est pas `publicShare.ts`, la confinement de CLAUDE.md regle 4 ter reste
 * intact.
 *
 * Contrairement a `getPublicEntityDetail`, ne filtre pas sur `entity.is_public`
 * (reserve aux visiteurs anonymes — une fiche non publique peut deja etre
 * visible a un membre de campagne, meme motif que `listVisibleBlocks`).
 *
 * Portee volontairement bornee (retour utilisateur, ticket immediat) :
 * `personalityEvents`/`relationshipEvents` restent `onlyPublic: true` comme
 * la version publique — le modele de visibilite des souvenirs eux-memes
 * (potentiellement "players", pas seulement "public"/prive) resterait a
 * generaliser separement, hors de portee ici.
 *
 * V2.1-12 : `wikiBackground` est resolu pour cette route aussi — la coquille
 * joueur monte la meme peau que l'apercu (`BookSkin`) et porte donc le meme
 * fond de page.
 *
 * V2.1-20 lot 2.1 : cette resolution ne vit plus ICI mais dans
 * `getPlayerWikiBackground` ci-dessus, parce que le `layout.tsx` en a besoin
 * lui aussi — pour poser les jetons de teinte dans le HTML plutot que de les
 * laisser apparaitre apres l'hydratation. Les deux passent par la meme
 * fonction memoisee : une seule lecture pour la page et la coquille. La garde
 * n'a pas bouge — le bloc de fond est cherche parmi les blocs DEJA filtres,
 * jamais parmi les blocs bruts.
 */
export async function getPlayerEntityDetail(
  supabase: TypedClient,
  /** `locale` (V2.1-18 lot 2) : sert uniquement a choisir la traduction d'une fiche de REGLE citee, comme pour `getPublicEntityDetail`. */
  params: { worldId: string; entitySlug: string; userId: string; locale?: Locale; /** V3.2-51 : nomme les objets découverts d'un PNJ. */ worldSlug?: string }
): Promise<{
  entity: EntitySummary;
  blocks: PublicBlock[];
  relations: PublicRelation[];
  portraitLayout: EntityPortraitLayout;
  wikiBackground: WikiBackground | null;
  /** V3.2-51 : en partie solo, ce que le personnage a découvert de ce PNJ (fiche allégée, équipement). */
  npcView: NpcDisplayView | null;
  /** V3.2-63 : en partie solo, la psyché de ce PNJ que le personnage a découverte. */
  psycheView: PsycheDecouverte | null;
  /** V4-361 : en partie solo, ce que le personnage a appris de la vie de cette personne. */
  lifeView: FaitDeSaVie[] | null;
  /** V4-47 : en partie solo, les lois de cette ville que le personnage connaît. */
  lawsView: LoisDeLaVille | null;
  /** V4-382 : en partie solo, les langues qu'il a entendues dans cette ville. */
  languesView: LangueDeLaVille[] | null;
} | null> {
  const { worldId, entitySlug, userId, locale = "fr" } = params;
  const entity = await entityFor(supabase, worldId, entitySlug);
  if (!entity) return null;
  // V3.1-150 : une page du Livre pas encore rendue n'existe que pour son
  // autrice et le MJ. Une requete de plus, pour les seules pages du Livre.
  if (entity.entity_kind === SESSION_JOURNAL_KIND && (await isJournalDraftHiddenFrom(supabase, { worldId, entityId: entity.id, userId }))) return null;

  // Les blocs et le fond passent par les mêmes fonctions mémoïsées que le
  // `layout.tsx` (V2.1-20 lot 2.1) : une seule lecture pour les deux, et
  // `cache()` mémoïse la promesse, donc celui qui arrive second attend le
  // même appel plutôt que d'en lancer un identique.
  const [blocks, relations, portraitLayout, viewer, campaignId, wikiBackground] = await Promise.all([
    getPlayerVisibleBlocks(supabase, worldId, entitySlug, userId),
    listPlayerRelations(supabase, worldId, entity.id, userId),
    getPortraitLayout(supabase, entity.id),
    viewerFor(supabase, worldId, userId),
    resolveCampaignId(supabase, worldId),
    getPlayerWikiBackground(supabase, worldId, entitySlug, userId),
    // V2.1-20 lot 5 — voir `publicShare.ts` : la chaine de rulesets ne depend
    // que du monde, elle n'a aucune raison d'attendre que les cles de regle
    // soient collectees trois vagues plus loin. Rechauffee ici, elle est deja
    // resolue quand `resolveRuleRefPreviews` la redemande. Le resultat n'est
    // pas nomme : c'est la memoisation qui le transporte.
    warmRuleChain(supabase, worldId),
  ]);

  const blocksWithGenealogy = await Promise.all(
    blocks.map(async (block) => {
      if (block.blockType !== "genealogy") return block;
      const genealogyData = zGenealogyBlockData.parse(block.data);
      const genealogyTree = await getFamilyTree(supabase, {
        worldId,
        rootEntityId: genealogyData.rootEntityId ?? entity.id,
        depthUp: genealogyData.depthUp,
        depthDown: genealogyData.depthDown,
        viewer,
      });
      return { ...block, genealogyTree };
    })
  );

  const blocksWithRelationshipAxes = await Promise.all(
    blocksWithGenealogy.map(async (block) => {
      if (block.blockType === "personality") {
        const personalityEvents = await getPersonalityEvents(supabase, entity.id, true);
        return { ...block, personalityEvents };
      }
      if (block.blockType === "worldview") {
        const personalityEvents = await getWorldviewEvents(supabase, entity.id, true);
        return { ...block, personalityEvents };
      }
      if (block.blockType !== "relationship") return block;
      const relationshipData = zRelationshipBlockData.parse(block.data);
      if (relationshipData.target?.kind !== "entity") return block;
      const [{ axes }, [targetEntity], relationshipEvents] = await Promise.all([
        getCurrentAttitude(supabase, entity.world_id, entity.id, relationshipData.target.id),
        listEntitiesByIds(supabase, [relationshipData.target.id]),
        getAttitudeEvents(supabase, entity.world_id, entity.id, relationshipData.target.id, true),
      ]);
      return {
        ...block,
        relationshipAxes: axes,
        relationshipTarget: targetEntity ? { name: targetEntity.name, slug: targetEntity.slug } : null,
        relationshipEvents,
      };
    })
  );

  const blocksWithRelationsGraph = await Promise.all(
    blocksWithRelationshipAxes.map(async (block) => {
      if (block.blockType !== "relations_graph") return block;
      const graphData = zRelationsGraphBlockData.parse(block.data);
      const relationsGraph = await getRelationsGraph(supabase, {
        worldId,
        rootEntityId: graphData.rootEntityId ?? entity.id,
        maxDegree: graphData.degreesVisible,
        viewer,
      });
      return { ...block, relationsGraph };
    })
  );

  const hasDateFormattingBlock = blocksWithRelationsGraph.some(
    (b) =>
      b.blockType === "timeline" ||
      (b.blockType === "personality" && (b.personalityEvents?.length ?? 0) > 0) ||
      (b.blockType === "worldview" && (b.personalityEvents?.length ?? 0) > 0) ||
      (b.blockType === "relationship" && (b.relationshipEvents?.length ?? 0) > 0) ||
      // V3.1-73 : la ligne de dates de l'arbre, seulement s'il en porte une.
      (b.blockType === "genealogy" && (b.genealogyTree?.nodes.some((n) => n.birth || n.death) ?? false)) ||
      b.blockType === "session_journal_meta"
  );
  const timelineCalendar = hasDateFormattingBlock ? await getCalendar(supabase, worldId) : null;
  const blocksWithTimelineCalendar = blocksWithRelationsGraph.map((block) =>
    timelineCalendar &&
    (block.blockType === "timeline" ||
      block.blockType === "personality" ||
      block.blockType === "worldview" ||
      block.blockType === "relationship" ||
      block.blockType === "genealogy" ||
      block.blockType === "session_journal_meta")
      ? { ...block, timelineCalendar }
      : block
  );

  // Toutes les fiches citées par les blocs de la page (texte, Encadré,
  // chronologie, quête, repaire), puis UN filtre par ce que ce joueur voit.
  // `listEntitiesForWorld` seule ne suffit pas : la RLS des entités ne connaît
  // que l'appartenance au monde, elle livrait le nom et le slug d'une fiche
  // réservée au MJ dès qu'une mention la visait (registre de SECURITE.md).
  const { entityIds: citees, ruleKeys: referencedRuleKeys } = citedTargets(blocksWithTimelineCalendar);
  const [entityLookup, ruleRefsByKey] = await Promise.all([
    resolveVisibleCitedEntities(supabase, worldId, [...citees], userId),
    resolveRuleRefPreviews(supabase, worldId, [...referencedRuleKeys], locale).then((refs) => bullesPourLaPersonne(supabase, worldId, userId, refs)),
  ]);

  // V2.1-18 lot 2 — meme resolution que `getPublicEntityDetail`, avec le vrai
  // viewer joueur plutot que l'anonyme : l'extrait d'une fiche citee suit
  // exactement les memes regles de visibilite que son corps.
  const referencedEntityIds = new Set<string>();
  for (const block of blocksWithTimelineCalendar) {
    if (block.blockType !== "text") continue;
    const text = zTextBlockData.safeParse(block.data);
    if (!text.success) continue;
    for (const id of collectRefTargetIds(text.data.segments).entityIds) if (entityLookup.has(id)) referencedEntityIds.add(id);
  }
  const entityExcerpts = await resolveEntityRefExcerpts(supabase, [...referencedEntityIds], viewer);

  // AG-11 : un lien vers une fiche que ce joueur ne voit pas devient du
  // texte, sans l'identifiant de la fiche, avant tout le reste.
  const fichesVisibles = new Set(entityLookup.keys());
  const blocksWithQuestRefs = blocksWithTimelineCalendar.map((brut) => {
    const block = { ...brut, data: retirerCiblesCachees(brut.blockType, brut.data, fichesVisibles) };
    if (block.blockType === "statblock") return resolveLair(block, entityLookup);
    if (block.blockType === "text") {
      const text = zTextBlockData.safeParse(block.data);
      if (!text.success) return block;
      const { entityIds, ruleKeys } = collectRefTargetIds(text.data.segments);
      const textRefs: Record<string, EntityRefPreview> = {};
      for (const id of entityIds) {
        const found = entityLookup.get(id);
        if (found) textRefs[id] = { ...found, excerpt: entityExcerpts.get(id) ?? null };
      }
      const ruleRefs: Record<string, RuleRefPreview> = {};
      for (const key of ruleKeys) {
        const found = ruleRefsByKey[key];
        if (found) ruleRefs[key] = found;
      }
      return { ...block, textRefs, ruleRefs };
    }
    // V3.1-66 : une valeur d'Encadré peut citer une fiche. Même résolution
    // que le texte : seule une fiche visible de ce joueur (`entityLookup`)
    // devient un lien ; les autres restent leur libellé, en texte.
    if (block.blockType === "infobox") {
      const infobox = zInfoboxBlockData.safeParse(block.data);
      if (!infobox.success) return block;
      const textRefs: Record<string, EntityRefPreview> = {};
      for (const id of infoboxEntityRefIds(infobox.data)) {
        const found = entityLookup.get(id);
        if (found) textRefs[id] = { ...found, excerpt: null };
      }
      return { ...block, textRefs };
    }
    if (block.blockType === "timeline") {
      const timeline = zTimelineBlockData.safeParse(block.data);
      if (!timeline.success) return block;
      const timelineRefs: Record<string, { name: string; slug: string }> = {};
      for (const entry of timeline.data.entries) {
        if (entry.ref?.kind !== "entity") continue;
        const found = entityLookup.get(entry.ref.id);
        if (found) timelineRefs[entry.ref.id] = found;
      }
      return { ...block, timelineRefs };
    }
    // V3.2-72 : les noms des règles et des fiches visibles que citent les blocs de fiche ; une fiche cachée reste absente.
    if (BLOCS_DE_FICHE.has(block.blockType)) {
      const refs = referencesDeFiche(block.blockType, block.data);
      const textRefs: Record<string, EntityRefPreview> = {};
      for (const id of refs.entityIds) {
        const found = entityLookup.get(id);
        if (found) textRefs[id] = { ...found, excerpt: null };
      }
      const ruleRefs: Record<string, RuleRefPreview> = {};
      for (const key of refs.ruleKeys) {
        const found = ruleRefsByKey[key];
        if (found) ruleRefs[key] = found;
      }
      return { ...block, textRefs, ruleRefs };
    }
    if (block.blockType !== "quest") return block;
    const quest = zQuestBlockData.safeParse(block.data);
    if (!quest.success) return block;
    const ids = new Set<string>();
    if (quest.data.giver?.kind === "entity") ids.add(quest.data.giver.id);
    for (const list of [quest.data.objectives, quest.data.rewards, quest.data.prerequisites]) {
      for (const item of list) if (item.ref?.kind === "entity") ids.add(item.ref.id);
    }
    const questRefs: Record<string, { name: string; slug: string }> = {};
    for (const id of ids) {
      const found = entityLookup.get(id);
      if (found) questRefs[id] = found;
    }
    return { ...block, questRefs };
  });

  // Carte (Lot I, phases C, D et F₁) : meme resolution que
  // `getPublicEntityDetail`, avec le vrai viewer joueur plutot que
  // l'anonyme — voir son commentaire pour le detail own/ref.
  const blocksWithMapSource = await Promise.all(
    blocksWithQuestRefs.map(async (block) => {
      if (block.blockType !== "map") return block;
      const map = zMapBlockData.safeParse(block.data);
      if (!map.success) return block;
      if (map.data.mode === "own") {
        const [mapPins, mapRegions] = await Promise.all([
          listVisibleMapPins(supabase, block.id, viewer),
          listVisibleMapRegions(supabase, block.id, viewer, campaignId),
        ]);
        return { ...block, mapPins, mapRegions };
      }
      const mapSource = await resolveMapSource(supabase, map.data.sourceBlockId, viewer);
      const [mapPins, mapRegions] = mapSource
        ? await Promise.all([
            listVisibleMapPins(supabase, map.data.sourceBlockId, viewer),
            listVisibleMapRegions(supabase, map.data.sourceBlockId, viewer, campaignId),
          ])
        : [[], []];
      return { ...block, mapSource, mapPins, mapRegions };
    })
  );


  // V3.2-51 : la fiche allégée et l'équipement d'un PNJ ne partent jamais en
  // blocs (ils sont réservés au MJ) ; seule leur vue découverte est envoyée.
  // V3.2-87 : à une table, une joueuse qui ne voit pas la fiche reçoit la vue
  // construite en base (`npc_player_view`) ; qui voit déjà la fiche (le MJ)
  // n'en a pas besoin.
  const solo = params.worldSlug && entity.entity_kind === "character" ? await soloCampaignFor(supabase, worldId) : null;
  const table =
    !solo && params.worldSlug && entity.entity_kind === "character" && !blocksWithMapSource.some((b) => b.blockType === "statblock")
      ? await resolveCampaignId(supabase, worldId)
      : null;
  const npcCampaign = solo ?? table;
  const npcView =
    npcCampaign && params.worldSlug
      ? await readNpcDisplayView(supabase, { campaignId: npcCampaign, entityId: entity.id, userId, world: { id: worldId, slug: params.worldSlug }, locale, atTable: !solo })
      : null;
  // V3.2-63 : en solo seulement (la personne qui joue lit les blocs de psyché du MJ).
  const [psycheView, lifeView] = solo ? await Promise.all([readNpcPsycheView(supabase, { campaignId: solo, entityId: entity.id, userId }), lireSaVie(supabase, { campaignId: solo, entityId: entity.id })]) : [null, null];

  // V4-47 : le bloc « Ville » reste réservé au MJ ; seules les peines apprises partent.
  const soloDuLieu = params.worldSlug && entity.entity_kind === "location" ? await soloCampaignFor(supabase, worldId) : null;
  const lawsView = soloDuLieu ? await lireLesLoisConnues(supabase, { campaignId: soloDuLieu, entityId: entity.id, userId }) : null;

  // V4-382 : le reste de la page d'une langue, et les langues d'une ville, bornés à ce qu'il a entendu.
  const languesView = soloDuLieu ? await lireLesLanguesDeLaVille(supabase, { worldId, entityId: entity.id }) : null;
  const blocs = await Promise.all(blocksWithMapSource.map(async (b) => (b.blockType === "language" ? { ...b, languageView: await lireUneLangue(supabase, { worldId, data: b.data }) } : b)));

  return { entity, blocks: blocs, relations, portraitLayout, wikiBackground, npcView, psycheView, lifeView, lawsView, languesView };
}

/** Les fiches citées par les blocs de la page, et les clés de règle citées par ses textes. */
/** V3.2-72 : les blocs de fiche d'un personnage, rendus en lecture par `PublicFicheBlocks`. */
const BLOCS_DE_FICHE = new Set(["character", "inventory", "spellcasting", "species", "place_finds", "language"]);

function citedTargets(blocks: readonly PublicBlock[]): { entityIds: Set<string>; ruleKeys: Set<string> } {
  const entityIds = new Set<string>(lairEntityIds(blocks));
  const ruleKeys = new Set<string>();
  for (const block of blocks) {
    if (block.blockType === "text") {
      const text = zTextBlockData.safeParse(block.data);
      if (!text.success) continue;
      const refs = collectRefTargetIds(text.data.segments);
      for (const id of refs.entityIds) entityIds.add(id);
      for (const key of refs.ruleKeys) ruleKeys.add(key);
    } else if (block.blockType === "infobox") {
      const infobox = zInfoboxBlockData.safeParse(block.data);
      if (infobox.success) for (const id of infoboxEntityRefIds(infobox.data)) entityIds.add(id);
    } else if (block.blockType === "timeline") {
      const timeline = zTimelineBlockData.safeParse(block.data);
      if (timeline.success) for (const entry of timeline.data.entries) if (entry.ref?.kind === "entity") entityIds.add(entry.ref.id);
    } else if (block.blockType === "quest") {
      const quest = zQuestBlockData.safeParse(block.data);
      if (!quest.success) continue;
      if (quest.data.giver?.kind === "entity") entityIds.add(quest.data.giver.id);
      for (const list of [quest.data.objectives, quest.data.rewards, quest.data.prerequisites]) {
        for (const item of list) if (item.ref?.kind === "entity") entityIds.add(item.ref.id);
      }
    } else if (BLOCS_DE_FICHE.has(block.blockType)) {
      // V3.2-72 : espèce, classes, objets, sorts, cités par clé ou par identifiant.
      const refs = referencesDeFiche(block.blockType, block.data);
      for (const id of refs.entityIds) entityIds.add(id);
      for (const key of refs.ruleKeys) ruleKeys.add(key);
    }
  }
  return { entityIds, ruleKeys };
}

/** Les fiches citées que ce joueur voit, par identifiant. Aucune requête quand rien n'est cité. */
async function resolveVisibleCitedEntities(
  supabase: TypedClient,
  worldId: string,
  ids: string[],
  userId: string
): Promise<Map<string, { name: string; slug: string; kind: string }>> {
  if (ids.length === 0) return new Map();
  // `listEntitiesForWorld` est mémoïsée : la barre latérale de la même requête l'a déjà demandée.
  const [visibles, fiches] = await Promise.all([
    listPlayerVisibleEntityIds(supabase, worldId, ids, userId),
    listEntitiesForWorld(supabase, worldId),
  ]);
  return new Map(fiches.filter((e) => visibles.has(e.id)).map((e) => [e.id, { name: e.name, slug: e.slug, kind: e.entity_kind }]));
}
