import { SeededRng } from "../dice/rng";
import type { Exposure, WeatherCue } from "../weather/perceived";
import type { Weather } from "../weather/weather";
import { deriveSeed } from "../worldgen/seed";
import type { FaitDePresent } from "./presentsDuTour";
import type { GameTime, Lighting } from "./scene";
import {
  ARRIVEES,
  BEAUCOUP,
  BROUILLARDS,
  CIELS,
  DECORS,
  DEPARTS,
  GESTES_AVEC_AIR,
  GESTES_SANS_AIR,
  GESTE_PUIS_PAROLE,
  LUMIERES,
  MOMENTS,
  NOMBRES,
  PASSAGES,
  PERCUS,
  PERSONNE_D_AUTRE,
  PLUSIEURS_PRESENCES,
  PRECIPITATIONS_FR,
  TICS,
  TROP_DE_NOMS,
  UNE_DIZAINE,
  UNE_PRESENCE,
  VENTS,
  VENUES,
  VOIX,
  type MomentDuJour,
} from "../../i18n/sceneFr";

/**
 * V4-226 (`specs/moteur-de-jeu.md` §7 bis) — Le moteur dit la scène : des
 * faits déjà décidés entrent, un court texte sort. Il se lit quand aucun modèle
 * n'a raconté le tour, et n'est jamais relu comme une donnée (ADR 0148, point 4).
 *
 * Tout se tire à graine fixe (la partie, le tour, la sorte de phrase) : rejouer
 * le tour redonne le même texte. Une tournure du texte d'avant ne revient pas
 * dans celui-ci tant qu'il en reste une autre.
 *
 * Rien à dire (personne ne bouge, le temps n'a pas changé) : pas de texte. Un
 * tour calme se lit dans ses faits, sans remplissage. Module PUR.
 */
export interface SceneADire {
  graine: number;
  /** L'identifiant du tour. */
  tour: string;
  moment: GameTime;
  lumiere: Lighting;
  lieu: string;
  piece: string | null;
  /** Le personnage vient d'entrer ici. */
  entre: boolean;
  /** Les minutes de jeu depuis le dernier texte ; `null` quand on ne le sait pas. */
  ecoulees: number | null;
  /** Ce que le personnage perçoit du temps ; `null` s'il n'y a rien de neuf à en dire. */
  meteo: { weather: Weather; exposure: Exposure; cues: readonly WeatherCue[] } | null;
  /** Ce que le plan montre en entrant. */
  reperes: readonly string[];
  /** Les autres personnes de la pièce ; `null` quand leur compte ne se dit pas. */
  presences: number | null;
  /** Les allées et venues, sous le nom que le personnage connaît. Un événement porte sa phrase entière. */
  mouvements: readonly { nom: string; change: "arrive" | "leave" | "event" }[];
  gestes: readonly Pick<FaitDePresent, "nom" | "geste" | "air" | "voix">[];
  /** Des phrases déjà faites, dites telles quelles : ce qu'un présent dit, qui répond à un appel. */
  phrases: readonly string[];
  /** Les tournures du texte précédent (`TexteDeScene.tournures`). */
  dejaDites: readonly string[];
}

export interface TexteDeScene {
  texte: string;
  tournures: string[];
}

/** Au-delà, les phrases les moins utiles sortent. */
export const PHRASES_MAX = 5;
/** En dessous, le temps qui passe ne se dit pas. */
const MINUTES_QUI_SE_DISENT = 60;
const NOMS_MAX = 3;

export function momentDuJour(hour: number): MomentDuJour {
  if (hour < 5 || hour >= 22) return "nuit";
  if (hour < 8) return "aube";
  if (hour < 12) return "matin";
  if (hour < 14) return "midi";
  return hour < 18 ? "apres_midi" : "soir";
}

/** « une heure », « trois heures », « deux jours » : arrondi, comme on le dit. */
export function dureeDite(minutes: number): string {
  const heures = Math.round(minutes / 60);
  const [n, mot] = heures < 24 ? [heures, "heure"] : [Math.round(heures / 24), "jour"];
  return `${n === 1 && mot === "jour" ? "un" : (NOMBRES[n] ?? n)} ${mot}${n > 1 ? "s" : ""}`;
}

const majuscule = (s: string) => (s === "" ? s : s[0]!.toLocaleUpperCase("fr") + s.slice(1));
const enumerer = (noms: readonly string[]) => (noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`);

/** Le nombre de personnes, avec le « de » quand il en faut un. */
function nombreDit(n: number): string {
  return NOMBRES[n] ?? (n < 13 ? UNE_DIZAINE : BEAUCOUP);
}

/** Ce que le temps donne à dire : dehors le ciel, dedans ce qui traverse les murs. */
function tournuresDuTemps(meteo: NonNullable<SceneADire["meteo"]>, moment: MomentDuJour): [string, readonly string[]] | null {
  const { weather, exposure, cues } = meteo;
  if (exposure !== "outdoor") return cues[0] ? [`percu-${cues[0]}`, PERCUS[cues[0]]] : null;
  if (weather.precipitation !== "none") return [`precipitation-${weather.precipitation}`, PRECIPITATIONS_FR[weather.precipitation]];
  if (weather.fog) return ["brouillard", BROUILLARDS];
  if (weather.wind === "wind" || weather.wind === "gale") return [`vent-${weather.wind}`, VENTS[weather.wind]];
  const quand = moment === "nuit" ? "nuit" : "jour";
  return [`ciel-${quand}-${weather.sky}`, CIELS[quand][weather.sky]];
}

/** Une clé qui change quand ce qu'on perçoit du temps change. */
export function cleDuTemps(meteo: NonNullable<SceneADire["meteo"]>): string {
  // Le jour et la nuit n'y comptent pas : c'est l'heure qui les dit.
  return tournuresDuTemps(meteo, "midi")?.[0] ?? "rien";
}

/** Plus le rang est grand, plus vite la phrase cède sa place. */
const RANG = { phrase: 0, mouvement: 1, arrivee: 2, geste: 3, passage: 4, temps: 5, decor: 6, lumiere: 7, presences: 8, moment: 9 } as const;

export function direLaScene(s: SceneADire): TexteDeScene | null {
  const phrases: { rang: number; texte: string; tournure?: string }[] = [];
  const dites = new Set(s.dejaDites);
  const dire = (rang: number, sorte: string, tournures: readonly string[], cases: Readonly<Record<string, string>> = {}, repere = "") => {
    const rng = new SeededRng(deriveSeed(s.graine, "scene", s.tour, sorte, repere));
    const cles = tournures.map((_, i) => `${sorte}:${i}`);
    const neuves = cles.filter((c) => !dites.has(c));
    const cle = (neuves.length > 0 ? neuves : cles)[rng.nextInt(neuves.length > 0 ? neuves.length : cles.length)]!;
    // Deux gestes du même tour ne prennent pas la même tournure non plus.
    dites.add(cle);
    const texte = tournures[cles.indexOf(cle)]!.replace(/\{(\w+)\}/g, (_, nom: string) => cases[nom] ?? "");
    phrases.push({ rang, texte: majuscule(texte), tournure: cle });
  };

  const moment = momentDuJour(s.moment.hour);
  const longtemps = s.ecoulees !== null && s.ecoulees >= MINUTES_QUI_SE_DISENT;
  if (longtemps) dire(RANG.passage, "passage", PASSAGES, { duree: dureeDite(s.ecoulees!) });
  if (s.entre) dire(RANG.arrivee, "arrivee", ARRIVEES, { ou: s.piece ? `${s.piece}, ${s.lieu}` : s.lieu });
  if (s.entre || longtemps) {
    dire(RANG.moment, `moment-${moment}`, MOMENTS[moment]);
    if (s.lumiere !== "bright") dire(RANG.lumiere, `lumiere-${s.lumiere}`, LUMIERES[s.lumiere]);
  }
  const temps = s.meteo && tournuresDuTemps(s.meteo, moment);
  if (temps) dire(RANG.temps, ...temps);
  if (s.entre) {
    if (s.reperes.length > 0) dire(RANG.decor, "decor", DECORS, { reperes: s.reperes.join(" ; ") });
    if (s.presences === 0) dire(RANG.presences, "personne", PERSONNE_D_AUTRE);
    else if (s.presences === 1) dire(RANG.presences, "une-presence", UNE_PRESENCE);
    else if (s.presences !== null) dire(RANG.presences, "presences", PLUSIEURS_PRESENCES, { nombre: nombreDit(s.presences) });
  }

  for (const [change, sorte, tournures] of [
    ["leave", "depart", DEPARTS],
    ["arrive", "venue", VENUES],
  ] as const) {
    const noms = [...new Set(s.mouvements.filter((m) => m.change === change).map((m) => m.nom))];
    if (noms.length === 0) continue;
    const forme = noms.length === 1 ? "une" : "plusieurs";
    dire(RANG.mouvement, `${sorte}-${forme}`, tournures[forme], { noms: noms.length > NOMS_MAX ? TROP_DE_NOMS : enumerer(noms) });
  }
  for (const m of s.mouvements) if (m.change === "event") phrases.push({ rang: RANG.mouvement, texte: majuscule(m.nom) });

  const restantes = [...s.phrases];
  for (const g of s.gestes) {
    // La même personne agit puis parle : une phrase, un seul nom. Une négation (« n'a rien entendu ») garde la sienne.
    const i = restantes.findIndex((p) => p.startsWith(`${g.nom} `) && !/^n(?:e |')/.test(p.slice(g.nom.length + 1)));
    if (i >= 0) {
      const [parole] = restantes.splice(i, 1);
      dire(RANG.phrase, "geste-parole", GESTE_PUIS_PAROLE, { nom: g.nom, geste: g.geste, suite: parole!.slice(g.nom.length + 1) }, g.nom);
    } else if (g.air) dire(RANG.geste, "geste-air", GESTES_AVEC_AIR, { nom: g.nom, geste: g.geste, air: g.air }, g.nom);
    else dire(RANG.geste, "geste", GESTES_SANS_AIR, { nom: g.nom, geste: g.geste }, g.nom);
    if (g.voix) dire(RANG.geste, "voix", VOIX, { voix: g.voix.replace(...TICS) }, g.nom);
  }
  for (const p of restantes) phrases.push({ rang: RANG.phrase, texte: p });

  if (phrases.length === 0) return null;
  const gardees = new Set([...phrases].sort((a, b) => a.rang - b.rang).slice(0, PHRASES_MAX));
  const dans = phrases.filter((p) => gardees.has(p));
  return { texte: dans.map((p) => p.texte).join(" "), tournures: dans.flatMap((p) => p.tournure ?? []) };
}

/** Ce que le journal garde de la scène dite : le texte, et de quoi ne rien redire au tour suivant. */
export interface SceneAuJournal {
  /** `null` : rien n'a bougé, il n'y a pas de texte. */
  texte: string | null;
  tournures: string[];
  /** L'heure du texte, pour dire le temps passé. */
  moment: GameTime;
  /** Le temps qu'il faisait, en une clé (`cleDuTemps`). */
  meteo: string | null;
  /** Les allées et venues déjà dites, tant qu'aucun récit ne les a marquées. */
  nouvelles: string[];
}

/** Relue du journal : tout ce qui n'a pas la forme attendue compte comme absent. */
export function lireLaSceneDite(valeur: unknown): SceneAuJournal | null {
  if (typeof valeur !== "object" || valeur === null) return null;
  const v = valeur as Record<string, unknown>;
  const m = v.moment as Partial<GameTime> | null | undefined;
  if (typeof m?.day !== "number" || typeof m.hour !== "number" || typeof m.minute !== "number") return null;
  const mots = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);
  return {
    texte: typeof v.texte === "string" && v.texte !== "" ? v.texte : null,
    tournures: mots(v.tournures),
    moment: { day: m.day, hour: m.hour, minute: m.minute },
    meteo: typeof v.meteo === "string" ? v.meteo : null,
    nouvelles: mots(v.nouvelles),
  };
}
