import { WORLD_EXPORT_FORMAT_VERSION, type WorldExport } from "../schemas/worldExport";
import { defaultBlockDisplay } from "../schemas/blocks/registry";
import type { TimelineBlockData } from "../schemas/blocks/timeline";
import type { GeneratedWorldBlockData } from "../schemas/blocks/generatedWorld";
import { rangerLeMonde } from "./rangementDuMonde";
import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { WORLD_TIMELINE_ENTITY_NAME, WORLD_TIMELINE_KIND } from "../timeline/worldTimeline";
import { parlersDeLaVilleSelonLesRegles, routeVers } from "./parlersDesRegles";
import { sitesDesVilles } from "./contree/siteDeLaVille";
import type { SiteDeVille } from "./ville/site";
import type { AbstractWorld } from "./world";
import { frontsDesVilles } from "./frontsDeLaCarte";
import type { Chronicle } from "./history/simulate";
import { chronicleToTimelineEntries } from "./history/timeline";
import { blocHistoire, histoireDe, TITRE_HISTOIRE } from "./history/histoire";
import { especesDeLaVille, memoireDeLaVille } from "./history/temoins";
import { presentDe, presentPourLaVille, type PresentDeVille } from "./history/present";
import { especesDuMonde } from "./longevite";
import type { SettlementBlockData, SettlementHistoryPresent, SettlementShare } from "../schemas/blocks/settlement";
import type { SettlementClimate } from "../weather/climate";
import type { HistorySummary } from "../schemas/blocks/historySummary";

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
  const resume = options.chronicle?.summary;
  // V5-15 : où chaque ville se tient sous les fronts du monde.
  const fronts = options.geometry ? frontsDesVilles(options.geometry, source.seed) : null;
  const world: AbstractWorld = {
    ...source,
    sites: source.sites.map((s) => {
      const riche = wealth[s.id] && wealth[s.id] !== s.settlement.wealth ? wealth[s.id] : null;
      // V3.2-195 : une ville sans peuples déclarés prend ceux que l'histoire lui a laissés ; les occupants les tirent (`materializeOccupants`).
      const present = presentDe(s.id, resume, s.regionId);
      const peuples = s.settlement.peoples.length === 0 ? partsDePeuples(present?.peuples ?? []) : [];
      // V3.2-195 : le climat du présent (siècle froid ou doux, sécheresse) part dans le climat de la ville, que la météo lit sans relire l'histoire.
      const front = fronts?.get(s.id);
      const ecart = present && (present.ecartClimatC !== 0 || present.secheresse);
      const climat = ecart || front ? { ...s.settlement.climate, ...(ecart ? { anomaly_c: present.ecartClimatC } : {}), ...(ecart && present.secheresse ? { drought: true } : {}), ...(front ? { front } : {}) } : null;
      if (!riche && peuples.length === 0 && !climat) return s;
      return {
        ...s,
        settlement: { ...s.settlement, ...(riche ? { wealth: riche } : {}), ...(peuples.length > 0 ? { peoples: peuples } : {}), ...(climat ? { climate: climat } : {}) },
      };
    }),
  };
  const name = options.name.trim();
  if (name.length === 0) throw new RangeError("Le nom du monde est requis.");

  const stateRef = (id: string) => `state:${id}`;
  const siteRef = (id: string) => `site:${id}`;

  const notables = world.sites.filter((s) => s.notable);
  const timelineRef = "world_timeline";
  const sites = options.geometry ? sitesDesVilles(options.geometry, world, notables.map((s) => s.id)) : new Map<string, SiteDeVille>();

  const entities: WorldExport["entities"] = [
    ...world.states.map((s) => ({ ref: stateRef(s.id), entityKind: "faction", name: s.name, aliases: [], currentRevisionNumber: null })),
    ...notables.map((s) => ({ ref: siteRef(s.id), entityKind: "location", name: s.name, aliases: [], currentRevisionNumber: null })),
    { ref: timelineRef, entityKind: WORLD_TIMELINE_KIND, name: WORLD_TIMELINE_ENTITY_NAME, aliases: [], currentRevisionNumber: null },
  ];

  const blocks: WorldExport["blocks"] = notables.map((s) => ({
    entityRef: siteRef(s.id),
    blockType: "settlement" as const,
    display: defaultBlockDisplay("settlement", "Ville"),
    data: { ...villeAuPresent(s, resume, world), ...leSite(sites.get(s.id)) },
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
  // V4-285 (ADR 0215) : rangé par rythme d'écriture, la carte, ses pages et sa saison.
  const range = rangerLeMonde(generated);
  blocks.push(
    { entityRef: timelineRef, blockType: "generated_world", display: defaultBlockDisplay("generated_world", "Monde généré"), data: range.carte, displayOrder: 1, visibilityLevel: "gm" },
    { entityRef: timelineRef, blockType: "world_pages", display: defaultBlockDisplay("world_pages", "Pages du monde"), data: range.pages, displayOrder: 3, visibilityLevel: "gm" },
    { entityRef: timelineRef, blockType: "world_season", display: defaultBlockDisplay("world_season", "Saison du monde"), data: range.saison, displayOrder: 4, visibilityLevel: "gm" }
  );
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

/** Les parts de peuples du présent (0 à 1) en parts pour mille du bloc `settlement`, la plus grosse d'abord, trente-deux au plus. */
export function partsDePeuples(peuples: ReadonlyArray<readonly [string, number]>): SettlementShare[] {
  return [...peuples]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 32)
    .map(([key, part]) => ({ key, share: Math.max(1, Math.min(1000, Math.round(part * 1000))) }));
}

/**
 * V3.2-195 (PR 2) — le bloc Ville d'une page de ville de la carte : la ville
 * du monde, son `siteId`, et le présent de l'histoire (stabilité, fléaux,
 * réfugiés, guerre) que le régime, les événements et les rumeurs lisent.
 * Posé sur la page seulement, pas dans le monde gardé, pour ne pas alourdir
 * le bloc `generated_world` de chaque ville de la carte.
 */
export function villeAuPresent(site: AbstractWorld["sites"][number], resume: HistorySummary | undefined, world: MondeDeLaPage = SANS_CARTE) {
  const present = presentDe(site.id, resume, site.regionId);
  return { ...site.settlement, siteId: site.id, ...(present && resume ? { history_present: presentDeLaPage(site, present, resume, world) } : {}) };
}

/**
 * Le présent d'une ville tel que sa page le garde : celui de l'histoire, et ce
 * que les espèces de la carte y ajoutent. V4-32 : une lignée porte l'espèce de
 * son peuple, même si plus personne en ville ne se dit de ce peuple.
 */
export function presentDeLaPage(site: Pick<AbstractWorld["sites"][number], "id" | "settlement">, present: PresentDeVille, resume: HistorySummary, world: MondeDeLaPage): SettlementHistoryPresent {
  const { ancestry, ...reste } = presentPourLaVille(present);
  const especes = especesDuMonde(world);
  const lignees = ancestry && {
    ...ancestry,
    peoples: ancestry.peoples.map((p) => {
      const espece = especes.get(p.key);
      return espece ? { ...p, species: espece.key, ...(espece.language ? { language: espece.language } : {}) } : p;
    }),
  };
  // V4-376 : au cran des règles, les langues se lisent sur qui vit là et sur la carte ; l'histoire n'en garde rien.
  const gens = lignees?.peoples ?? present.peuples.map(([key, share]) => ({ share, species: especes.get(key)?.key, language: especes.get(key)?.language }));
  const languages = world.langues === "rules" ? parlersDeLaVilleSelonLesRegles({ peoples: gens, population: site.settlement.population, route: routeVers(world, site.id) }) : null;
  return { ...reste, ...(lignees ? { ancestry: lignees } : {}), ...(languages ? { languages } : {}), ...souvenirsDeLaVille(site.id, present.peuples, resume, world.cultures) };
}

/** V5-13 : ce que la carte dit du site d'une ville entre dans sa page à sa naissance, et n'y change plus. */
export const leSite = (site: SiteDeVille | null | undefined) => (site ? { site } : {});

/** Ce que la carte ajoute au présent d'une ville : les espèces de ses peuples, ses routes, et le cran des langues. */
export type MondeDeLaPage = Pick<AbstractWorld, "cultures" | "links" | "langues">;
const SANS_CARTE: MondeDeLaPage = { cultures: [], links: [] };

/** V4-41 — l'espèce des peuples de la ville, et ce que ses habitants les plus âgés ont vu. */
function souvenirsDeLaVille(siteId: string, peuples: ReadonlyArray<readonly [string, number]>, resume: HistorySummary, cultures: AbstractWorld["cultures"]) {
  const species = especesDeLaVille(peuples.map((p) => p[0]), especesDuMonde({ cultures }));
  const memory = memoireDeLaVille(resume, siteId, species);
  return { ...(species.length > 0 ? { species } : {}), ...(memory.length > 0 ? { memory } : {}) };
}

/**
 * V3.2-196 — le climat d'une ville après des années simulées : l'écart de
 * température et la sécheresse du présent nouveau remplacent ceux d'avant.
 * Rend `undefined` quand il ne reste rien.
 */
export function climatApres(climat: SettlementClimate | undefined, resume: HistorySummary | undefined, siteId: string, regionId?: string): SettlementClimate | undefined {
  const present = presentDe(siteId, resume, regionId);
  const reste: SettlementClimate = { ...(climat ?? {}) };
  delete reste.anomaly_c;
  delete reste.drought;
  if (present && present.ecartClimatC !== 0) reste.anomaly_c = Math.max(-10, Math.min(10, present.ecartClimatC));
  if (present?.secheresse) reste.drought = true;
  return Object.keys(reste).length > 0 ? reste : undefined;
}

/**
 * V3.2-196 — le bloc Ville d'une page déjà née, après des années simulées :
 * la population du monde à jour, le présent de l'histoire et son climat. Le
 * reste de la page (ce que le MJ y a écrit) ne bouge pas.
 */
export function villeApresLesAnnees(ville: SettlementBlockData, site: AbstractWorld["sites"][number], resume: HistorySummary | undefined, world: MondeDeLaPage = SANS_CARTE): SettlementBlockData {
  const present = presentDe(site.id, resume, site.regionId);
  const suite: SettlementBlockData = { ...ville, population: site.settlement.population };
  delete suite.history_present;
  if (present && resume) suite.history_present = presentDeLaPage(site, present, resume, world);
  const climat = climatApres(ville.climate, resume, site.id, site.regionId);
  delete suite.climate;
  if (climat) suite.climate = climat;
  return suite;
}
