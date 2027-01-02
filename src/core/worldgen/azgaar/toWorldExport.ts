import type { WorldExport } from "../../schemas/worldExport";
import { histoireDuMonde, type PresentDuMonde } from "../history/histoireDuMonde";
import { aLaFin, type AvancementDuCalcul } from "../history/sim/pas";
import { worldToExport } from "../toWorldExport";
import { zAzgaarExport } from "./import";
import { avecLesEspeces, type PeupleDeCarte } from "./especesDesPeuples";
import { avecLesReglages, type ReglagesDuMonde } from "../reglagesDuMonde";
import type { EspeceDePeuple } from "../longevite";
import type { AbstractWorld } from "../world";
import type { SortDuMonde } from "../sortsDeLaVille";
import type { Chronicle } from "../history/simulate";
import { mondeDeLaCarte } from "./mondeDeLaCarte";
import { avecNosEmplacements } from "./nosEmplacements";
import { WORLD_AGE_MAX, WORLD_AGE_MIN } from "./bornes";
import { GREGORIAN_CALENDAR } from "../../calendar/defaultCalendar";
import type { CalendarConfig } from "../../calendar/types";
import { compresserInstantane, type SimSnapshot } from "../history/sim/instantane";

/** Ce que l'écran d'import annonce avant de créer le monde. */
export interface AzgaarWorldSummary {
  name: string;
  sites: number;
  /** Les villes qui ont leur page dès la création ; les autres naissent à la découverte. */
  notables: number;
  states: number;
  events: number;
  presentYear: number;
  /** V3.2-184 — l'année où commence l'histoire simulée. */
  startYear: number;
  /** V3.2-184 — la durée la plus courte qui couvre la plus vieille guerre de la carte. */
  minYears: number;
  /** V4-266 — d'où vient le présent d'une carte générée, et au bout de combien d'essais ; absent pour une carte importée. */
  present?: PresentDuMonde;
}

const DEFAULT_YEARS = WORLD_AGE_MIN;
const MAX_YEARS = WORLD_AGE_MAX;
/** Marge avant la plus vieille guerre d'Azgaar, pour que ses États aient le temps de naître. */
const MARGIN_YEARS = 20;

/**
 * La durée simulée : l'âge du monde demandé (300 ans par défaut), ou assez
 * pour couvrir la plus vieille guerre de la carte (la simulation écarte une
 * ancre plus ancienne que son début), jamais plus de 2 000 ans.
 */
export function historyYears(presentYear: number, anchorStartYears: readonly number[], requested: number = DEFAULT_YEARS): number {
  const oldest = anchorStartYears.length === 0 ? presentYear : Math.min(...anchorStartYears);
  return Math.min(MAX_YEARS, Math.max(Math.round(requested), presentYear - oldest + MARGIN_YEARS));
}

/**
 * G-7b — un fichier d'Azgaar (export « Complet ») devenu un monde importable :
 * lecture (§8.0), histoire couche 1 (§9.2 bis), puis format d'export de monde.
 * Pur : il tourne dans le navigateur (ADR 0109, G3), jamais dans une route.
 * La graine vient de la carte, donc la même carte donne le même monde.
 * V3.2-184 : `years`, l'âge du monde choisi sur l'écran « Nouvelle partie ».
 */
/** V4-41 : `especes`, l'espèce choisie pour chaque peuple (`c-1`…). */
export type OptionsDeCarte = { years?: number; instantane?: boolean; especes?: Record<string, EspeceDePeuple>; /** V5-38 : les sorts que l'histoire peut trouver. */ sorts?: readonly SortDuMonde[]; /** V4-277 : ce que l'histoire simule. */ reglages?: ReglagesDuMonde; /** V4-266 : la carte vient de l'app, son présent peut sortir de l'histoire (ADR 0214). Jamais pour une carte importée. */ presentLibre?: boolean };
export type ExportDeCarte = { data: WorldExport; summary: AzgaarWorldSummary; instantane?: SimSnapshot };

export function azgaarFileToWorldExport(json: unknown, options: OptionsDeCarte = {}): ExportDeCarte {
  return aLaFin(azgaarFileToWorldExportParSiecles(json, options));
}

/** V3.2-197 — le même import, rendu siècle par siècle pendant la simulation de l'histoire (Web Worker, ou fil principal par tranches). */
export function* azgaarFileToWorldExportParSiecles(json: unknown, options: OptionsDeCarte = {}): Generator<AvancementDuCalcul, ExportDeCarte> {
  const parsed = zAzgaarExport.safeParse(json);
  if (!parsed.success) throw new Error("Ce fichier n'est pas une carte Azgaar lisible : exportez-la au format JSON « Complet ».");
  const { world: surSaCarte, geometrie } = mondeDeLaCarte(json, parsed.data);
  const habiller = (w: AbstractWorld, especes: OptionsDeCarte["especes"]): AbstractWorld => ({ ...avecLesReglages(avecLesEspeces(w, especes), options.reglages), ...(options.sorts && options.sorts.length > 0 ? { sorts: [...options.sorts] } : {}) });
  // V5-17, V5-68, V5-81 : là où le présent sort de l'histoire, tout naît de la terre, pourvu que la carte la dise.
  const notre = options.presentLibre === true && geometrie ? avecNosEmplacements(parsed.data, surSaCarte, geometrie) : null;
  const deLaCarte = habiller(surSaCarte, notre ? especesDuRepli(surSaCarte, notre.peuples, options.especes) : options.especes);
  const carte: AbstractWorld = { ...(notre ? habiller(notre.world, options.especes) : deLaCarte), ...(options.presentLibre === true ? { presentLibre: true } : {}), ...(notre ? { terreLibre: true as const } : {}) };
  const duree = (w: AbstractWorld, voulue = options.years) => historyYears(w.presentYear, w.anchors.map((a) => a.startYear), voulue);
  const { world, chronicle, present } = yield* histoireDuMonde(carte, { years: duree(carte), instantane: options.instantane === true }, { world: deLaCarte, years: duree(deLaCarte) });
  // Un monde trois fois raté retrouve les villes de la carte, et son dessin.
  const dessin = notre && world.terreLibre ? notre.geometrie : geometrie;
  const name = parsed.data.info.mapName?.trim() || "Monde Azgaar";
  const placees = new Set(villesPlacees(world, chronicle).map((s) => s.id));
  const data = worldToExport(world, { name, chronicle, geometry: dessin && { ...dessin, sites: dessin.sites.filter((s) => placees.has(s.id)) } });
  // V3.2-184 : la carte connaît son année présente ; le monde la prend pour « aujourd'hui » (l'âge des personnages s'y calcule).
  // Le jour et le mois ne sont pas inventés ici : l'écran « Nouvelle partie » les règle ensuite selon le choix fait.
  const calendar: CalendarConfig = { ...GREGORIAN_CALENDAR, currentDate: { year: world.presentYear, month: null, day: null, precision: "year", end: null, label: null } };
  return {
    data: { ...data, world: { ...data.world, calendar } },
    ...(chronicle.instantane ? { instantane: chronicle.instantane } : {}),
    summary: { name, sites: world.sites.length, notables: world.sites.filter((s) => s.notable).length, states: world.states.length, events: chronicle.events.length, presentYear: world.presentYear, startYear: chronicle.startYear, minYears: duree(carte, 0), ...(present ? { present } : {}) },
  };
}

/** Les espèces choisies pour nos peuples, données à ceux de la carte quand elle reprend la main : du plus étendu au moins étendu. */
function especesDuRepli(carte: AbstractWorld, nos: readonly PeupleDeCarte[], especes: OptionsDeCarte["especes"]): OptionsDeCarte["especes"] {
  if (!especes) return undefined;
  const villes = (id: string) => carte.sites.filter((s) => s.cultureId === id).length;
  const siens = carte.cultures.map((c) => ({ id: c.id, n: villes(c.id) })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
  return Object.fromEntries(siens.flatMap(({ id }, k) => (especes[nos[k % nos.length]!.id] ? [[id, especes[nos[k % nos.length]!.id]!]] : [])));
}

/** Les villes que la carte montre : toutes, sauf, au présent libre, un site où l'histoire n'a jamais rien fondé. */
function villesPlacees(world: AbstractWorld, chronicle: Chronicle): ReadonlyArray<{ id: string }> {
  if (!world.presentLibre) return world.sites;
  const vecues = new Set((chronicle.summary?.towns ?? []).map((t) => t[0]));
  return world.sites.filter((s) => vecues.has(s.id));
}

/**
 * V3.2-196 — le monde importable, avec l'état de sa simulation au présent,
 * compressé dans le bloc `generated_world` (`simulation`) : l'histoire
 * continue de là pendant les absences et les années de jeu. Asynchrone pour
 * la seule compression (`CompressionStream`) ; tourne dans le navigateur.
 */
export async function azgaarFileToWorldExportAvecInstantane(json: unknown, options: Omit<OptionsDeCarte, "instantane"> = {}): Promise<{ data: WorldExport; summary: AzgaarWorldSummary }> {
  return avecLInstantaneGarde(azgaarFileToWorldExport(json, { ...options, instantane: true }));
}

/** L'instantané compressé posé dans le bloc `world_season` (V3.2-196, V4-285) ; partagé avec le calcul en Web Worker (V3.2-197). */
export async function avecLInstantaneGarde({ data, summary, instantane }: ExportDeCarte): Promise<{ data: WorldExport; summary: AzgaarWorldSummary }> {
  if (!instantane) return { data, summary };
  const simulation = await compresserInstantane(instantane);
  const blocks = data.blocks.map((b) => (b.blockType === "world_season" ? { ...b, data: { ...(b.data as Record<string, unknown>), simulation } } : b));
  return { data: { ...data, blocks }, summary };
}
