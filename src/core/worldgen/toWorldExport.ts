import { WORLD_EXPORT_FORMAT_VERSION, type WorldExport } from "../schemas/worldExport";
import { defaultBlockDisplay } from "../schemas/blocks/registry";
import type { TimelineBlockData } from "../schemas/blocks/timeline";
import type { GeneratedWorldBlockData } from "../schemas/blocks/generatedWorld";
import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { WORLD_TIMELINE_ENTITY_NAME, WORLD_TIMELINE_KIND } from "../timeline/worldTimeline";
import type { AbstractWorld } from "./world";
import type { Chronicle } from "./history/simulate";
import { chronicleToTimelineEntries } from "./history/timeline";
import { blocHistoire, histoireDe, TITRE_HISTOIRE } from "./history/histoire";

/**
 * G-7b (ADR 0109) — un monde abstrait mis au format d'export de monde
 * (V2-G1), pour que l'import existant le crée sans route nouvelle :
 *
 * - une **faction** par État ;
 * - une page de **lieu** par ville **notable** seulement, avec son bloc Ville
 *   (G-3), rangée sous son État par une relation `part_of` ; les autres
 *   naissent à la découverte (choix de l'auteur, 26 novembre 2026) ;
 * - sur la fiche de la frise du monde (ADR 0048) : la **carte entière**
 *   (bloc `generated_world`, qui dit quelles villes ont déjà leur page), sa
 *   **géométrie** pour la dessiner (bloc `map_geometry`, V3.2-141) et la
 *   **chronique**, si on les donne.
 *
 * Tout ce qui vient de la génération est réservé au MJ : la toile de fond se
 * découvre (ADR 0104 §3), elle ne s'affiche pas d'office. Le fichier ne
 * dépend d'aucune carte précise : il lit le monde abstrait, que l'import
 * Azgaar remplit ou qu'on écrit à la main.
 */
export function worldToExport(source: AbstractWorld, options: { name: string; chronicle: Chronicle | null; geometry?: MapGeometryBlockData | null }): WorldExport {
  // V3.2-190 : la richesse du présent de chaque ville est celle que l'histoire a faite, pas celle de sa seule taille.
  const wealth = options.chronicle?.wealth ?? {};
  const world: AbstractWorld = {
    ...source,
    sites: source.sites.map((s) => (wealth[s.id] && wealth[s.id] !== s.settlement.wealth ? { ...s, settlement: { ...s.settlement, wealth: wealth[s.id] } } : s)),
  };
  const name = options.name.trim();
  if (name.length === 0) throw new RangeError("Le nom du monde est requis.");

  const stateRef = (id: string) => `state:${id}`;
  const siteRef = (id: string) => `site:${id}`;

  const notables = world.sites.filter((s) => s.notable);
  const timelineRef = "world_timeline";

  const entities: WorldExport["entities"] = [
    ...world.states.map((s) => ({ ref: stateRef(s.id), entityKind: "faction", name: s.name, aliases: [], currentRevisionNumber: null })),
    ...notables.map((s) => ({ ref: siteRef(s.id), entityKind: "location", name: s.name, aliases: [], currentRevisionNumber: null })),
    { ref: timelineRef, entityKind: WORLD_TIMELINE_KIND, name: WORLD_TIMELINE_ENTITY_NAME, aliases: [], currentRevisionNumber: null },
  ];

  const blocks: WorldExport["blocks"] = notables.map((s) => ({
    entityRef: siteRef(s.id),
    blockType: "settlement" as const,
    display: defaultBlockDisplay("settlement", "Ville"),
    data: { ...s.settlement, siteId: s.id },
    displayOrder: 0,
    visibilityLevel: "gm" as const,
  }));

  // Les références `{ kind: "entity", id: <ref> }` sont recalées par l'import (`remapEntityIds`).
  const generated: GeneratedWorldBlockData = {
    __v: 1,
    world,
    places: notables.map((s) => ({ siteId: s.id, entity: { kind: "entity", id: siteRef(s.id) } })),
    factions: world.states.map((s) => ({ stateId: s.id, entity: { kind: "entity", id: stateRef(s.id) } })),
    ...(options.chronicle?.summary ? { history: options.chronicle.summary } : {}),
  };
  blocks.push({
    entityRef: timelineRef,
    blockType: "generated_world",
    display: defaultBlockDisplay("generated_world", "Monde généré"),
    data: generated,
    displayOrder: 1,
    visibilityLevel: "gm",
  });
  // V3.2-141 : de quoi dessiner la carte, quand le fichier le permet (ADR 0133).
  if (options.geometry) {
    blocks.push({
      entityRef: timelineRef,
      blockType: "map_geometry",
      display: defaultBlockDisplay("map_geometry", "Géométrie de la carte"),
      data: options.geometry,
      displayOrder: 2,
      visibilityLevel: "gm",
    });
  }

  const relations: WorldExport["relations"] = notables.flatMap((s) =>
    s.stateId === null ? [] : [{ sourceRef: siteRef(s.id), targetRef: stateRef(s.stateId), relationType: "part_of" as const, visibilityLevel: "gm" as const }]
  );

  if (options.chronicle) {
    const ref = timelineRef;
    const data: TimelineBlockData = { __v: 1, entries: chronicleToTimelineEntries(options.chronicle, world), groupBy: "none" };
    // Comme la frise créée à la main (services/timeline.ts) : bloc public sur
    // une fiche que seul le MJ lit, chaque entrée portant sa propre visibilité.
    blocks.push({ entityRef: ref, blockType: "timeline", display: defaultBlockDisplay("timeline", "Chronologie"), data, displayOrder: 0, visibilityLevel: "public" });

    // V3.2-194 : la section « Histoire » des pages d'États et de villes notables, réservée au MJ, écrite une fois ici.
    const resume = options.chronicle.summary;
    if (resume) {
      const sujets = [
        ...world.states.map((s) => ({ ref: stateRef(s.id), sujet: { kind: "etat" as const, stateId: s.id } })),
        ...notables.map((s) => ({ ref: siteRef(s.id), sujet: { kind: "ville" as const, siteId: s.id } })),
      ];
      for (const { ref: entityRef, sujet } of sujets) {
        const lignes = histoireDe(sujet, resume, data.entries, world);
        if (lignes.length === 0) continue;
        blocks.push({ entityRef, blockType: "text", display: defaultBlockDisplay("text", TITRE_HISTOIRE), data: blocHistoire(lignes), displayOrder: 5, visibilityLevel: "gm" });
      }
    }
  }

  return {
    formatVersion: WORLD_EXPORT_FORMAT_VERSION,
    world: { name, calendar: {} },
    ruleset: { kind: "official", baseSystem: "dnd_srd_52" },
    suggestedMode: "solo",
    entities,
    blocks,
    relations,
    mechanicalRevisions: [],
  };
}
