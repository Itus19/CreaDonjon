import { SeededRng } from "../dice/rng";
import type { Exposure, WeatherCue } from "../weather/perceived";
import type { Weather } from "../weather/weather";
import { deriveSeed } from "../worldgen/seed";
import { CHAMPS_FR } from "@/src/i18n/plume/champsFr";
import { direLesGestes, type GesteADire } from "../plume/gesteDuPersonnage";
import { sAppuieSur, tirerLesTouches, type Deduction } from "../plume/sensible";
import type { VueADire } from "../plume/premiereVue";
import { conditionsVraies, type MomentDuJour, type Situation } from "../plume/conditions";
import { accordable, compter, type Accordable } from "../plume/accord";
import { developper } from "../plume/grammaire";
import type { Symbole } from "../plume/symboles";
import type { FaitDePresent } from "./presentsDuTour";
import type { GameTime, Lighting } from "./scene";
import { PLUME } from "@/src/i18n/plume";
import { BEAUCOUP, NOMBRES, TICS, TROP_DE_NOMS, UNE_DIZAINE } from "@/src/i18n/plume/sceneFr";

/**
 * V4-226 (`specs/moteur-de-jeu.md` §7 bis) — Le moteur dit la scène : des
 * faits déjà décidés entrent, un court texte sort. Il se lit quand aucun modèle
 * n'a raconté le tour, et n'est jamais relu comme une donnée (ADR 0148, point 4).
 *
 * Tout se tire à graine fixe (la partie, le tour, la sorte de phrase) : rejouer
 * le tour redonne le même texte. Une tournure du texte d'avant ne revient pas
 * dans celui-ci tant qu'il en reste une autre. Les tournures viennent de la
 * grammaire de la plume (V4-304, `specs/plume-du-moteur.md`).
 *
 * Le geste du personnage ouvre le texte (V4-319). Rien à dire (aucun geste lu,
 * personne ne bouge, le temps n'a pas changé) : pas de texte, sans remplissage.
 * Module PUR.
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
  /**
   * V4-307 — Ce qu'on peut sentir d'ici, quand le moteur l'a lu ; absent, le
   * texte n'a pas de touche sensible.
   */
  sensible?: Situation | null;
  /** V4-319 — Ce que le personnage vient de faire, tel que le moteur l'a lu : il ouvre le texte. Absent ou vide, rien n'en est dit. */
  geste?: GesteADire;
  /** V4-320 — Le lieu où l'on entre, à la première vue ou changé ; `dejaVu` : ses repères ont été dits, ils ne se redisent pas. */
  lieuVu?: VueADire & { dejaVu: boolean };
  /** V4-320 — Qui se voit pour la première fois, ou a changé. */
  vues?: readonly VueADire[];
  /** Les tournures du texte précédent (`TexteDeScene.tournures`). */
  dejaDites: readonly string[];
}

export interface TexteDeScene {
  texte: string;
  tournures: string[];
  /** Phrase par phrase, pour le banc de lecture (V4-312). `moule` : ses tournures, sans les noms ni les cases ; `null` pour une phrase venue d'ailleurs. */
  phrases: { texte: string; moule: string | null }[];
  /** V4-307 : la cause de chaque touche sensible du texte, pour le banc et la vérification. */
  causes: { champ: string; cause: string }[];
  /** V4-320 : ce qui a bien été décrit, une phrase coupée ne compte pas. */
  decrits: { id: string; facettes: readonly string[] }[];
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
  const [n, mot] = heures < 24 ? ([heures, "heure"] as const) : ([Math.round(heures / 24), "jour"] as const);
  return compter(n, mot)!;
}

const majuscule = (s: string) => (s === "" ? s : s[0]!.toLocaleUpperCase("fr") + s.slice(1));
const enumerer = (noms: readonly string[]) => (noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`);

/** Le nombre de personnes, avec le « de » quand il en faut un. */
function nombreDit(n: number): string {
  return NOMBRES[n] ?? (n < 13 ? UNE_DIZAINE : BEAUCOUP);
}

/** Ce que le temps donne à dire : dehors le ciel, dedans ce qui traverse les murs. La clé le désigne d'un tour à l'autre. */
function ditDuTemps(meteo: NonNullable<SceneADire["meteo"]>, moment: MomentDuJour): { cle: string; symbole: Symbole; situation: Situation } | null {
  const { weather, exposure, cues } = meteo;
  const [percu] = cues;
  if (exposure !== "outdoor") return percu ? { cle: `percu-${percu}`, symbole: "temps.percu", situation: { percu } } : null;
  if (weather.precipitation !== "none") return { cle: `precipitation-${weather.precipitation}`, symbole: "temps.precipitation", situation: { precipitation: weather.precipitation } };
  if (weather.fog) return { cle: "brouillard", symbole: "temps.brouillard", situation: { brouillard: true } };
  if (weather.wind === "wind" || weather.wind === "gale") return { cle: `vent-${weather.wind}`, symbole: "temps.vent", situation: { vent: weather.wind } };
  return { cle: `ciel-${moment === "nuit" ? "nuit" : "jour"}-${weather.sky}`, symbole: "temps.ciel", situation: { ciel: weather.sky } };
}

/** Une clé qui change quand ce qu'on perçoit du temps change. */
export function cleDuTemps(meteo: NonNullable<SceneADire["meteo"]>): string {
  // Le jour et la nuit n'y comptent pas : c'est l'heure qui les dit.
  return ditDuTemps(meteo, "midi")?.cle ?? "rien";
}

/** Plus le rang est grand, plus vite la phrase cède sa place. */
const RANG = { personnage: -1, phrase: 0, mouvement: 1, arrivee: 2, vue: 2.5, geste: 3, passage: 4, temps: 5, touche: 5, decor: 6, lumiere: 7, presences: 8, moment: 9 } as const;

/** Comment une touche se retient d'un texte à l'autre, parmi les tournures. */
const CHAMP = "champ:";
/** Dans la même pièce, une touche ne vient qu'une fois sur tant. */
const UNE_TOUCHE_SUR = 3;

/** Les phrases qui peuvent porter une touche en complément. */
const SE_GLISSE: ReadonlySet<Symbole> = new Set<Symbole>(["arrivee", "geste.avec_air", "geste.sans_air"]);

export function direLaScene(s: SceneADire): TexteDeScene | null {
  const phrases: { rang: number; texte: string; tournures: string[]; detail?: string; touche?: Deduction; vue?: VueADire }[] = [];
  const dejaDites = new Set(s.dejaDites);
  const moment = momentDuJour(s.moment.hour);
  const temps = s.meteo && ditDuTemps(s.meteo, moment);
  const vraies = conditionsVraies({ ...s.sensible, moment, lumiere: s.lumiere, ...temps?.situation });
  const longtemps = s.ecoulees !== null && s.ecoulees >= MINUTES_QUI_SE_DISENT;

  // V4-307 : ce qui se sent, tiré avant le reste pour qu'une phrase puisse le porter et qu'aucune ne le redise.
  const rngDesTouches = new SeededRng(deriveSeed(s.graine, "scene", s.tour, "touches"));
  const touches = s.sensible
    ? tirerLesTouches({
        vraies,
        dejaDits: new Set(s.dejaDites.filter((t) => t.startsWith(CHAMP)).map((t) => t.slice(CHAMP.length))),
        combien: s.entre || longtemps ? 2 : rngDesTouches.nextInt(UNE_TOUCHE_SUR) === 0 ? 1 : 0,
        rng: rngDesTouches,
      })
    : [];
  const unMot = (d: Deduction, sorte: keyof (typeof CHAMPS_FR)["penombre"]) => {
    const mots = CHAMPS_FR[d.champ][sorte];
    const i = rngDesTouches.nextInt(mots.length);
    return { texte: mots[i]!, id: `${d.champ}.${sorte}:${i}` };
  };
  /** La touche qui cherche une phrase où se glisser ; `null` une fois placée. */
  const aGlisser = touches.find((d) => CHAMPS_FR[d.champ].fonds.length > 0);
  let fond: { texte: string; id: string; touche: Deduction } | null = aGlisser ? { ...unMot(aGlisser, "fonds"), touche: aGlisser } : null;
  /** Ce qu'une touche dit déjà : la lumière, le temps. */
  const redirait = (situation: Situation) => touches.some((d) => sAppuieSur(d, conditionsVraies(situation)));

  /** `sorte` et `repere` font la graine : la même phrase du même tour se tire pareil. */
  const dire = (rang: number, sorte: string, symbole: Symbole, cases: Readonly<Record<string, string>> = {}, repere = "", noms: Readonly<Record<string, Accordable>> = {}) => {
    const rng = new SeededRng(deriveSeed(s.graine, "scene", s.tour, sorte, repere));
    const glissee = fond && SE_GLISSE.has(symbole) ? fond : null;
    const dite = glissee
      ? developper(PLUME, { symbole, vraies: new Set([...vraies, "fond"]), cases: { ...cases, fond: glissee.texte }, noms, dejaDites, rng })
      : developper(PLUME, { symbole, vraies, cases, noms, dejaDites, rng });
    if (!dite) return;
    if (glissee && dite.texte.includes(glissee.texte)) {
      fond = null;
      phrases.push({ rang, texte: majuscule(dite.texte), tournures: [...dite.tournures, `${CHAMP}${glissee.touche.champ}`], detail: glissee.id, touche: glissee.touche });
      for (const t of dite.tournures) dejaDites.add(t);
      return;
    }
    // Deux gestes du même tour ne prennent pas la même tournure non plus.
    for (const t of dite.tournures) dejaDites.add(t);
    phrases.push({ rang, texte: majuscule(dite.texte), tournures: dite.tournures });
  };

  const duPersonnage = s.geste ? direLesGestes(s.geste, { graine: s.graine, tour: s.tour, dejaDites }) : [];
  for (const g of duPersonnage) {
    for (const t of g.tournures) dejaDites.add(t);
    phrases.push({ rang: RANG.personnage, ...g });
  }
  /** Une chose décrite tient en une seule entrée : ses phrases sortent ou restent ensemble. */
  const decrire = (vue: VueADire) => {
    const rng = new SeededRng(deriveSeed(s.graine, "scene", s.tour, "vue", vue.id));
    const dites = vue.phrases.flatMap((p) => {
      const d = developper(PLUME, { symbole: p.symbole, vraies: conditionsVraies(p.situation), cases: p.cases, dejaDites, rng, garder: (t) => t.si.includes("deux_traits") === (p.situation.deux_traits === true) });
      for (const t of d?.tournures ?? []) dejaDites.add(t);
      return d ? [d] : [];
    });
    if (dites.length === 0) return;
    const detail = vue.phrases.flatMap((p) => p.detail ?? []).join("+");
    phrases.push({ rang: RANG.vue, texte: dites.map((d) => majuscule(d.texte)).join(" "), tournures: dites.flatMap((d) => d.tournures), ...(detail ? { detail } : {}), vue });
  };

  if (longtemps) dire(RANG.passage, "passage", "passage", { duree: dureeDite(s.ecoulees!) });
  if (s.entre) dire(RANG.arrivee, "arrivee", "arrivee", { ou: s.piece ? `${s.piece}, ${s.lieu}` : s.lieu }, "", s.piece ? {} : { lieu: accordable(s.lieu) });
  if (s.entre && s.lieuVu) decrire(s.lieuVu);
  if (s.entre || longtemps) {
    dire(RANG.moment, `moment-${moment}`, "moment");
    if (s.lumiere !== "bright" && !redirait({ lumiere: s.lumiere })) dire(RANG.lumiere, `lumiere-${s.lumiere}`, "lumiere");
  }
  const tempsDejaDit = temps !== null && redirait(temps.situation);
  if (temps && !tempsDejaDit) dire(RANG.temps, temps.cle, temps.symbole);
  const placeDesTouches = phrases.length;
  if (s.entre) {
    if (s.reperes.length > 0 && !s.lieuVu?.dejaVu) dire(RANG.decor, "decor", "decor", { reperes: s.reperes.join(" ; ") });
    if (s.presences === 0) dire(RANG.presences, "personne", "presences.aucune");
    else if (s.presences === 1) dire(RANG.presences, "une-presence", "presences.une");
    else if (s.presences !== null) dire(RANG.presences, "presences", "presences.plusieurs", { nombre: nombreDit(s.presences) });
  }

  for (const v of s.vues ?? []) decrire(v);
  for (const [change, sorte] of [["leave", "depart"], ["arrive", "venue"]] as const) {
    const noms = [...new Set(s.mouvements.filter((m) => m.change === change).map((m) => m.nom))];
    if (noms.length === 0) continue;
    const forme = noms.length === 1 ? "une" : "plusieurs";
    dire(RANG.mouvement, `${sorte}-${forme}`, `${sorte}.${forme}`, { noms: noms.length > NOMS_MAX ? TROP_DE_NOMS : enumerer(noms) }, "", noms.length === 1 ? { qui: accordable(noms[0]!) } : {});
  }
  for (const m of s.mouvements) if (m.change === "event") phrases.push({ rang: RANG.mouvement, texte: majuscule(m.nom), tournures: [] });

  const restantes = [...s.phrases];
  for (const g of s.gestes) {
    // La même personne agit puis parle : une phrase, un seul nom. Une négation (« n'a rien entendu ») garde la sienne.
    const i = restantes.findIndex((p) => p.startsWith(`${g.nom} `) && !/^n(?:e |')/.test(p.slice(g.nom.length + 1)));
    if (i >= 0) {
      const [parole] = restantes.splice(i, 1);
      dire(RANG.phrase, "geste-parole", "geste.puis_parole", { nom: g.nom, geste: g.geste, suite: parole!.slice(g.nom.length + 1) }, g.nom);
    } else if (g.air) dire(RANG.geste, "geste-air", "geste.avec_air", { nom: g.nom, geste: g.geste, air: g.air }, g.nom);
    else dire(RANG.geste, "geste", "geste.sans_air", { nom: g.nom, geste: g.geste }, g.nom);
    if (g.voix) dire(RANG.geste, "voix", "voix", { voix: g.voix.replace(...TICS) }, g.nom);
  }
  for (const p of restantes) phrases.push({ rang: RANG.phrase, texte: p, tournures: [] });

  // Un tour où rien ne bouge n'a pas de texte : une touche ne suffit pas à en faire un.
  if (phrases.length === 0 && !tempsDejaDit) return null;
  const seules = touches.filter((d) => !phrases.some((p) => p.touche === d)).map((touche) => {
    const [nom, adjectif, verbe, image] = [unMot(touche, "noms"), unMot(touche, "adjectifs"), unMot(touche, "verbes"), unMot(touche, "images")];
    const dite = developper(PLUME, { symbole: "touche", vraies, cases: { nom: nom.texte, adjectif: adjectif.texte, verbe: verbe.texte, image: image.texte }, dejaDites, rng: rngDesTouches })!;
    for (const t of dite.tournures) dejaDites.add(t);
    const mots = dite.texte.startsWith(nom.texte) ? [nom, ...(dite.texte.includes(`, ${adjectif.texte}, `) ? [adjectif] : []), verbe] : [image];
    return { rang: RANG.touche, texte: majuscule(dite.texte), tournures: [...dite.tournures, `${CHAMP}${touche.champ}`], detail: mots.map((m) => m.id).join("+"), touche };
  });
  phrases.splice(placeDesTouches, 0, ...seules);

  const gardees = new Set([...phrases].sort((a, b) => a.rang - b.rang).slice(0, PHRASES_MAX + duPersonnage.length + Math.min(2, phrases.filter((p) => p.vue).length)));
  const dans = phrases.filter((p) => gardees.has(p));
  return {
    texte: dans.map((p) => p.texte).join(" "),
    tournures: dans.flatMap((p) => p.tournures),
    phrases: dans.map((p) => ({ texte: p.texte, moule: p.tournures.length > 0 ? [...p.tournures, ...(p.detail ? [p.detail] : [])].join("+") : null })),
    decrits: [
      ...dans.flatMap((p) => (p.vue ? [{ id: p.vue.id, facettes: p.vue.facettes }] : [])),
      // Un lieu sans rien à en dire est vu quand même : ses repères, eux, ont été dits.
      ...(s.entre && s.lieuVu && s.lieuVu.phrases.length === 0 ? [{ id: s.lieuVu.id, facettes: s.lieuVu.facettes }] : []),
    ],
    causes: dans.flatMap((p) => (p.touche ? [{ champ: p.touche.champ, cause: p.touche.cause }] : [])),
  };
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
