import { SeededRng } from "../dice/rng";
import type { Exposure, WeatherCue } from "../weather/perceived";
import { VENT_DU_FR } from "../weather/front";
import type { Weather } from "../weather/weather";
import { deriveSeed } from "../worldgen/seed";
import { CHAMPS_FR } from "@/src/i18n/plume/champsFr";
import { direLesGestes, type GesteADire, type GesteDit } from "../plume/gesteDuPersonnage";
import { sAppuieSur, tirerLesTouches, type Deduction } from "../plume/sensible";
import type { Passage } from "../plume/memoire";
import type { VueADire } from "../plume/premiereVue";
import { conditionsVraies, type MomentDuJour, type Situation } from "../plume/conditions";
import { accordable, nomme, type Accordable } from "../plume/accord";
import { developper, enMemoire, laPlusAncienne, retenir } from "../plume/grammaire";
import type { Genre } from "../plume/fait";
import { attaqueDe, INDISPENSABLE, longueurVisee, planifier, sEnchaine, suivreLesMentions, type ElementDuRecit } from "../plume/plan";
import type { Symbole } from "../plume/symboles";
import { dureeDite, majuscule } from "../plume/duree";
import type { FaitDePresent } from "./presentsDuTour";
import type { GameTime, Lighting } from "./scene";
import { PLUME } from "@/src/i18n/plume";
import type { RegistreDuRecit, RichesseDeLaPlume } from "../campaigns/recit";
import { MOTS_EN_SITUATION } from "@/src/i18n/plume/motsEnSituationFr";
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
 * Le plan (V4-306, `plume/plan.ts`) décide de ce qui se dit, dans quel ordre,
 * et de ce qui va d'un trait. Le geste du personnage ouvre le texte (V4-319). Rien à dire (aucun geste lu,
 * personne ne bouge, le temps n'a pas changé) : pas de texte, sans remplissage.
 * Module PUR.
 */
export interface SceneADire {
  /** V4-308 — Le ton réglé pour la partie ; absent, les tournures ordinaires. */
  registre?: RegistreDuRecit;
  /** V4-316 : `breve`, une phrase de moins, et rien de ce qui se sent. */
  richesse?: RichesseDeLaPlume;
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
  /** `genre` et `reprises` (« l'aubergiste ») : seulement ce que le personnage sait (V4-306, règle 5). */
  gestes: readonly (Pick<FaitDePresent, "nom" | "geste" | "air" | "voix"> & { genre?: Genre; reprises?: readonly string[] })[];
  /** Des phrases déjà faites, dites telles quelles : ce qu'un présent dit, qui répond à un appel. */
  phrases: readonly string[];
  /**
   * V4-307 — Ce qu'on peut sentir d'ici, quand le moteur l'a lu ; absent, le
   * texte n'a pas de touche sensible.
   */
  sensible?: Situation | null;
  /** V4-319 — Ce que le personnage vient de faire, tel que le moteur l'a lu : il ouvre le texte. Absent ou vide, rien n'en est dit. */
  geste?: GesteADire;
  /** V4-315 — Ce qui a pris des heures ou des jours, déjà raconté (`tempsLong.ts`) : il suit le geste et dit lui-même le temps passé. */
  tempsLong?: readonly GesteDit[];
  /** V4-320 — Le lieu où l'on entre, à la première vue ou changé ; `dejaVu` : ses repères ont été dits, ils ne se redisent pas. */
  lieuVu?: VueADire & { dejaVu: boolean };
  /** V4-320 — Qui se voit pour la première fois, ou a changé. */
  vues?: readonly VueADire[];
  /** V4-311 — Ce que le récit se rappelle : après le geste, près du lieu, ou près de la personne. */
  rappels?: readonly { ou: "geste" | "lieu" | "personne"; vue: VueADire }[];
  /** Les tournures lues récemment, la plus ancienne d'abord (`memoire.ts`). */
  dejaDites: readonly string[];
}

export interface TexteDeScene {
  texte: string;
  tournures: string[];
  /** Phrase par phrase, pour le banc de lecture (V4-312). `moule` : ses tournures, sans les noms ni les cases ; `null` pour une phrase venue d'ailleurs. */
  phrases: { texte: string; moule: string | null }[];
  /** V4-307 : la cause de chaque touche sensible du texte, pour le banc et la vérification. */
  causes: { champ: string; cause: string }[];
  /** V4-320 : ce qui a bien été décrit ; une phrase restée sans tournure ne compte pas. */
  decrits: { id: string; facettes: readonly string[] }[];
}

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

const enumerer = (noms: readonly string[]) => (noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`);

/** Le nombre de personnes, avec le « de » quand il en faut un. */
function nombreDit(n: number): string {
  return NOMBRES[n] ?? (n < 13 ? UNE_DIZAINE : BEAUCOUP);
}

/** Ce que le temps donne à dire : dehors le ciel, dedans ce qui traverse les murs. La clé le désigne d'un tour à l'autre. */
function ditDuTemps(meteo: NonNullable<SceneADire["meteo"]>, moment: MomentDuJour): { cle: string; symbole: Symbole; situation: Situation; cases?: Readonly<Record<string, string>> } | null {
  const { weather, exposure, cues } = meteo;
  const [percu] = cues;
  if (exposure !== "outdoor") return percu ? { cle: `percu-${percu}`, symbole: "temps.percu", situation: { percu } } : null;
  if (weather.precipitation !== "none") return { cle: `precipitation-${weather.precipitation}`, symbole: "temps.precipitation", situation: { precipitation: weather.precipitation } };
  if (weather.fog) return { cle: "brouillard", symbole: "temps.brouillard", situation: { brouillard: true } };
  if (weather.wind === "wind" || weather.wind === "gale") return { cle: `vent-${weather.wind}`, symbole: "temps.vent", situation: { vent: weather.wind, ...(weather.windFrom ? { vent_situe: true } : {}) }, ...(weather.windFrom ? { cases: { venu: VENT_DU_FR[weather.windFrom] } } : {}) };
  return { cle: `ciel-${moment === "nuit" ? "nuit" : "jour"}-${weather.sky}`, symbole: "temps.ciel", situation: { ciel: weather.sky } };
}

/** Une clé qui change quand ce qu'on perçoit du temps change. */
export function cleDuTemps(meteo: NonNullable<SceneADire["meteo"]>): string {
  // Le jour et la nuit n'y comptent pas : c'est l'heure qui les dit.
  return ditDuTemps(meteo, "midi")?.cle ?? "rien";
}

/**
 * Ce que pèse chaque sorte de phrase, et son rang de lecture (V4-306). L'arrivée, les allées et venues et ce qui
 * se dit sont toujours dits ; le reste cède sa place, du plus léger au plus lourd.
 */
const PLACE = {
  passage: { ordre: 0, poids: 4 },
  arrivee: { ordre: 1, poids: INDISPENSABLE },
  // Une description a sa place en plus (V4-320) : elle ne vient qu'une fois.
  lieu_vu: { ordre: 1.5, poids: INDISPENSABLE },
  vue: { ordre: 9.5, poids: INDISPENSABLE },
  // Un souvenir ne revient pas de sitôt (V4-311) : lui aussi a sa place en plus.
  rappel_geste: { ordre: -1, poids: INDISPENSABLE },
  rappel_lieu: { ordre: 1.7, poids: INDISPENSABLE },
  rappel_personne: { ordre: 9.4, poids: INDISPENSABLE },
  moment: { ordre: 2, poids: 1 },
  lumiere: { ordre: 3, poids: 2 },
  temps: { ordre: 4, poids: 3 },
  touche: { ordre: 5, poids: 3 },
  decor: { ordre: 6, poids: 4 },
  presences: { ordre: 7, poids: 2 },
  mouvement: { ordre: 8, poids: INDISPENSABLE },
  evenement: { ordre: 9, poids: INDISPENSABLE },
  geste: { ordre: 10, poids: 3 },
  voix: { ordre: 10, poids: 4 },
  parole: { ordre: 11, poids: INDISPENSABLE },
} as const;
/** Sa fatigue ou sa faim regardent le personnage de plus près que l'odeur du lieu. */
const CE_QUE_SENT_LE_CORPS = 4;
type SorteDePhrase = keyof typeof PLACE;

type Geste = SceneADire["gestes"][number];
/** Un élément du plan, et de quoi l'écrire. */
interface Element extends ElementDuRecit {
  sorte: SorteDePhrase;
  symbole?: Symbole;
  cases?: Readonly<Record<string, string>>;
  noms?: Readonly<Record<string, Accordable>>;
  geste?: Geste;
  touche?: Deduction;
  vue?: VueADire;
  /** Une phrase déjà faite. */
  texte?: string;
}
interface Ecrite {
  texte: string;
  tournures: string[];
  detail?: string;
  touche?: Deduction;
}

/** Comment une touche se retient d'un texte à l'autre, parmi les tournures. */
const CHAMP = "champ:";
/** Dans la même pièce, une touche ne vient qu'une fois sur tant. */
const UNE_TOUCHE_SUR = 3;

/** Les phrases qui peuvent porter une touche en complément. */
const SE_GLISSE: ReadonlySet<Symbole | undefined> = new Set<Symbole>(["arrivee", "geste.avec_air", "geste.sans_air"]);

/** Ce que le plan peut dire d'un trait. La façon de parler suit son geste : « sa » voix ne doit désigner que cette personne. */
function seFondent(a: Element, b: Element): boolean {
  if (b.geste?.voix || a.geste?.voix) return false;
  if (b.sorte === "moment") return a.sorte === "arrivee";
  return b.sorte === "geste" && (a.sorte === "presences" ? a.symbole !== "presences.aucune" : a.sorte === "geste" || a.symbole === "venue.une");
}

/** « essuie une chope, l'air las ». */
const gesteEtAir = (g: Geste) => (g.air ? `${g.geste}, l'air ${g.air}` : g.geste);
/** Une incise se referme avant ce qui suit : « essuie une chope, l'air las, et Bran sort ». */
const fermerLIncise = (texte: string, geste: string | undefined) => (geste?.includes(",") ? texte.replace(new RegExp(`(${geste.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?= (?:et|pendant|alors|tandis) )`, "u"), "$1,") : texte);

export function direLaScene(s: SceneADire): TexteDeScene | null {
  const dejaDites = enMemoire(s.dejaDites);
  const moment = momentDuJour(s.moment.hour);
  const temps = s.meteo && ditDuTemps(s.meteo, moment);
  const vraies = conditionsVraies({ ...s.sensible, registre: s.registre ?? null, moment, lumiere: s.lumiere, ...temps?.situation });
  const longtemps = s.ecoulees !== null && s.ecoulees >= MINUTES_QUI_SE_DISENT;

  // V4-307 : ce qui se sent, tiré avant le reste pour qu'une phrase puisse le porter et qu'aucune ne le redise.
  const rngDesTouches = new SeededRng(deriveSeed(s.graine, "scene", s.tour, "touches"));
  const touches = s.sensible && s.richesse !== "breve"
    ? tirerLesTouches({
        vraies,
        dejaDits: enMemoire([...dejaDites].filter((t) => t.startsWith(CHAMP)).map((t) => t.slice(CHAMP.length))),
        combien: s.entre || longtemps ? 2 : rngDesTouches.nextInt(UNE_TOUCHE_SUR) === 0 ? 1 : 0,
        rng: rngDesTouches,
      })
    : [];
  const unMot = (d: Deduction, sorte: keyof (typeof CHAMPS_FR)["penombre"]) => {
    const tous = CHAMPS_FR[d.champ][sorte].map((texte, i) => ({ texte, id: `${d.champ}.${sorte}:${i}` }));
    // V4-308 : les mots de ce lieu et de ce registre d'abord, tant qu'il en reste de neufs.
    const dIci = MOTS_EN_SITUATION.filter((m) => m.champ === d.champ && m.si.every((c) => vraies.has(c))).flatMap((m) => (m[sorte] ?? []).map((texte, i) => ({ texte, id: `${d.champ}.${sorte}.${m.cle}:${i}` })));
    const neufsDIci = dIci.filter((m) => !dejaDites.has(m.id));
    const neufs = neufsDIci.length > 0 ? neufsDIci : tous.filter((m) => !dejaDites.has(m.id));
    return neufs.length > 0 ? neufs[rngDesTouches.nextInt(neufs.length)]! : laPlusAncienne(tous, (m) => m.id, dejaDites);
  };
  /** Ce qu'une touche dit déjà : la lumière, le temps. */
  const redirait = (situation: Situation) => touches.some((d) => sAppuieSur(d, conditionsVraies(situation)));
  const tempsDejaDit = temps !== null && redirait(temps.situation);

  // 1. Ce qu'il y a à dire.
  const lieu = nomme(accordable(s.lieu)) ?? s.lieu;
  const elements: Element[] = [];
  const ajouter = (sorte: SorteDePhrase, e: Omit<Partial<Element>, "sorte">): Element => {
    const element: Element = { id: String(elements.length), sorte, ...PLACE[sorte], ...e };
    elements.push(element);
    return element;
  };
  if (longtemps && !s.tempsLong?.length) ajouter("passage", { symbole: "passage", cases: { duree: dureeDite(s.ecoulees!) } });
  const arrivee = s.entre ? ajouter("arrivee", { symbole: "arrivee", cases: { ou: s.piece ? `${s.piece}, ${lieu}` : lieu }, noms: s.piece ? {} : { lieu: accordable(s.lieu) } }) : null;
  if (s.entre && s.lieuVu && s.lieuVu.phrases.length > 0) ajouter("lieu_vu", { vue: s.lieuVu });
  if (s.entre || longtemps) {
    // On arrive À cette heure : les deux vont ensemble.
    ajouter("moment", { symbole: "moment", ...(arrivee ? { lien: { vers: arrivee.id, sorte: "simultane" as const } } : {}) });
    if (s.lumiere !== "bright" && !redirait({ lumiere: s.lumiere })) ajouter("lumiere", { symbole: "lumiere" });
  }
  if (temps && !tempsDejaDit) ajouter("temps", { symbole: temps.symbole, ...(temps.cases ? { cases: temps.cases } : {}) });
  let presences: Element | null = null;
  if (s.entre) {
    if (s.reperes.length > 0 && !s.lieuVu?.dejaVu) ajouter("decor", { symbole: "decor", cases: { reperes: s.reperes.join(" ; ") } });
    if (s.presences !== null)
      presences = ajouter("presences", s.presences === 0 ? { symbole: "presences.aucune" } : s.presences === 1 ? { symbole: "presences.une" } : { symbole: "presences.plusieurs", cases: { nombre: nombreDit(s.presences) } });
  }
  for (const [change, sorte] of [["leave", "depart"], ["arrive", "venue"]] as const) {
    const noms = [...new Set(s.mouvements.filter((m) => m.change === change).map((m) => m.nom))];
    if (noms.length === 0) continue;
    const seul = noms.length === 1 ? noms[0]! : null;
    ajouter("mouvement", {
      symbole: `${sorte}.${seul === null ? "plusieurs" : "une"}`,
      cases: { noms: noms.length > NOMS_MAX ? TROP_DE_NOMS : enumerer(noms) },
      ...(seul === null ? {} : { acteur: seul, noms: { qui: accordable(seul) } }),
    });
  }
  // Deux fois la même chose le même jour se dit une fois.
  for (const nom of new Set(s.mouvements.filter((m) => m.change === "event").map((m) => m.nom))) ajouter("evenement", { texte: majuscule(nom) });

  for (const { ou, vue } of s.rappels ?? []) ajouter(`rappel_${ou}`, { vue });
  for (const vue of s.vues ?? []) ajouter("vue", { vue });

  const restantes = [...s.phrases];
  let gesteDAvant: Element | null = null;
  for (const g of s.gestes) {
    // La même personne agit puis parle : une phrase, un seul nom. Une négation (« n'a rien entendu ») garde la sienne.
    const i = restantes.findIndex((p) => p.startsWith(`${g.nom} `) && !/^n(?:e |')/.test(p.slice(g.nom.length + 1)));
    const parole = i >= 0 ? restantes.splice(i, 1)[0]!.slice(g.nom.length + 1) : null;
    const element: Element = parole
      ? ajouter("parole", { symbole: "geste.puis_parole", acteur: g.nom, cases: { geste: g.geste, suite: parole } })
      : // Les gestes d'un même tour se font au même moment : le moteur les a tirés ensemble.
        ajouter("geste", { symbole: g.air ? "geste.avec_air" : "geste.sans_air", acteur: g.nom, geste: g, cases: { geste: g.geste, ...(g.air ? { air: g.air } : {}) }, ...(gesteDAvant ?? presences ? { lien: { vers: (gesteDAvant ?? presences)!.id, sorte: "simultane" as const } } : {}) });
    if (!parole) gesteDAvant = element;
    if (g.voix) ajouter("voix", { ordre: element.ordre, symbole: "voix", cases: { voix: g.voix.replace(...TICS) }, lien: { vers: element.id, sorte: "suite" } });
  }
  for (const p of restantes) ajouter("parole", { texte: p });

  // 2. Le plan. Un tour où rien ne bouge n'a pas de texte : une touche ne suffit pas à en faire un.
  if (elements.length === 0 && !tempsDejaDit && !s.geste?.gestes.length && !s.tempsLong?.length) return null;
  const longueur = longueurVisee(s.entre ? "arrivee" : longtemps ? "temps_passe" : "calme", s.registre, s.richesse) + elements.filter((e) => e.vue).length;
  const seules = touches.map((touche, i): Element => ({ id: `touche-${i}`, sorte: "touche", ...PLACE.touche, touche, ...(touche.champ.startsWith("corps_") ? { poids: CE_QUE_SENT_LE_CORPS } : {}) }));
  const prevoir = (dites: readonly Element[]) => planifier([...elements, ...dites], { longueur, seFondent: (a, b) => seFondent(a, b) && !(aGlisser && b.sorte === "moment") }).phrases;
  /** La touche qui cherche une phrase où se glisser. */
  let aGlisser: Element | null = seules.find((x) => CHAMPS_FR[x.touche!.champ].fonds.length > 0) ?? null;
  let prevues = prevoir(seules.filter((x) => x !== aGlisser));
  if (aGlisser && !prevues.some((p) => p.elements.length === 1 && SE_GLISSE.has(p.elements[0].symbole))) {
    aGlisser = null;
    prevues = prevoir(seules);
  }

  // 3. L'écriture, phrase après phrase : chacune sait par quoi s'ouvrait celle d'avant, et qui elle nommait.
  const connus = new Map(s.gestes.map((g) => [g.nom, g]));
  const tousLesNoms = [...new Set([...connus.keys(), ...s.mouvements.filter((m) => m.change !== "event").map((m) => m.nom), ...[...(s.rappels ?? []).map((r) => r.vue), ...(s.vues ?? [])].flatMap((v) => v.phrases[0]?.cases.nom ?? []), ...(s.geste?.personne === "il" ? [s.geste.nom] : [])])];
  const mentions = suivreLesMentions([...connus.values()].map((g) => ({ nom: g.nom, accord: accordable(g.nom, { genre: g.genre ?? "inconnu" }), reprises: g.reprises ?? [] })));
  let avant: { texte: string; attaque: string } | null = null;
  const ecrites: Ecrite[] = [];
  const poser = (e: Ecrite, nommes: readonly string[] = [], commeNommes: readonly string[] = []) => {
    for (const t of e.tournures) retenir(dejaDites, t);
    ecrites.push(e);
    const bas = e.texte.toLocaleLowerCase("fr");
    mentions.phraseDite([...new Set([...nommes, ...tousLesNoms.filter((n) => bas.includes(n.toLocaleLowerCase("fr")))])]);
    avant = { texte: e.texte, attaque: attaqueDe(e.texte, [...tousLesNoms, ...commeNommes]) };
  };
  /** `repere` fait la graine : la même phrase du même tour se tire pareil. */
  const ecrire = (symbole: Symbole, repere: string, d: { cases?: Readonly<Record<string, string>>; noms?: Readonly<Record<string, Accordable>>; nommes?: readonly string[]; dits?: readonly string[]; glisser?: Element | null }): "dite" | "glissee" | null => {
    const rng = new SeededRng(deriveSeed(s.graine, "scene", s.tour, symbole, repere));
    const fond = d.glisser ? unMot(d.glisser.touche!, "fonds") : null;
    const dite = developper(PLUME, {
      symbole,
      vraies: fond ? new Set([...vraies, "fond"]) : vraies,
      cases: { ...d.cases, ...(fond ? { fond: fond.texte } : {}) },
      ...(d.noms ? { noms: d.noms } : {}),
      dejaDites,
      rng,
      convient: (texte) => sEnchaine(avant, texte, [...tousLesNoms, ...(d.dits ?? [])]),
    });
    if (!dite) return null;
    dite.texte = fermerLIncise(dite.texte, d.cases?.geste);
    const glissee = fond !== null && dite.texte.includes(fond.texte);
    poser(
      glissee
        ? { texte: majuscule(dite.texte), tournures: [...dite.tournures, fond.id, `${CHAMP}${d.glisser!.touche!.champ}`], detail: fond.id, touche: d.glisser!.touche! }
        : { texte: majuscule(dite.texte), tournures: dite.tournures },
      d.nommes,
      d.dits
    );
    return glissee ? "glissee" : "dite";
  };
  const ecrireLaTouche = (touche: Deduction) => {
    const [nom, adjectif, verbe, image] = [unMot(touche, "noms"), unMot(touche, "adjectifs"), unMot(touche, "verbes"), unMot(touche, "images")];
    const cases = { nom: nom.texte, adjectif: adjectif.texte, verbe: verbe.texte, image: image.texte };
    const dite = developper(PLUME, { symbole: "touche", vraies, cases, dejaDites, rng: rngDesTouches, convient: (texte) => sEnchaine(avant, texte, tousLesNoms) })!;
    const mots = dite.texte.startsWith(nom.texte) ? [nom, ...(dite.texte.includes(`, ${adjectif.texte}, `) ? [adjectif] : []), verbe] : [image];
    poser({ texte: majuscule(dite.texte), tournures: [...dite.tournures, ...mots.map((m) => m.id), `${CHAMP}${touche.champ}`], detail: mots.map((m) => m.id).join("+"), touche });
  };
  const ecrireDeux = (a: Element, b: Element) => {
    if (b.sorte === "moment") return ecrire("arrivee.moment", "", { cases: a.cases!, noms: a.noms! });
    const g = b.geste!;
    const [un, autre] = [mentions.nommer(a.acteur ?? g.nom), mentions.nommer(g.nom)];
    const commun = { nommes: a.acteur ? [a.acteur, g.nom] : [g.nom], dits: [un] };
    if (a.sorte === "presences") return ecrire(a.symbole === "presences.une" ? "presences.une_et_geste" : "presences.et_geste", g.nom, { ...commun, cases: { ...a.cases, nom: autre, geste: gesteEtAir(g) } });
    if (a.sorte === "mouvement") return ecrire("venue.et_geste", g.nom, { ...commun, cases: { nom: un, geste: gesteEtAir(g) }, noms: a.noms! });
    if (a.acteur === b.acteur) return ecrire("geste.deux", g.nom, { ...commun, cases: { nom: un, geste: gesteEtAir(a.geste!), suite: gesteEtAir(g) } });
    return ecrire("geste.ensemble", a.acteur!, { ...commun, cases: { geste: gesteEtAir(a.geste!), suite: gesteEtAir(g) }, noms: { qui: accordable(un), autre: accordable(autre) } });
  };

  for (const g of s.geste ? direLesGestes(s.geste, { graine: s.graine, tour: s.tour, registre: s.registre, richesse: s.richesse, dejaDites }) : []) poser(g);
  for (const phrase of s.tempsLong ?? []) poser(phrase);
  const decrits: TexteDeScene["decrits"] = [];
  /** Le nom entier dans chaque phrase : ses tournures le mettent où un pronom n'irait pas (« devant Bran »). */
  const decrire = (vue: VueADire) => {
    let dit = false;
    for (const p of vue.phrases) {
      const dite = developper(PLUME, {
        symbole: p.symbole,
        vraies: conditionsVraies({ ...p.situation, registre: s.registre ?? null }),
        cases: p.cases,
        dejaDites,
        rng: new SeededRng(deriveSeed(s.graine, "scene", s.tour, p.symbole, vue.id)),
        // Deux traits à dire : une tournure qui n'en porte qu'un perdrait l'autre.
        // V4-390 : une plaie à dire se dit.
        garder: (t) => t.si.includes("deux_traits") === (p.situation.deux_traits === true) && (p.cases.plaie === undefined || t.texte.includes("{plaie}")),
        convient: (texte) => sEnchaine(avant, texte, tousLesNoms),
      });
      if (!dite) continue;
      dit = true;
      poser({ texte: majuscule(dite.texte), tournures: [...dite.tournures, ...(vue.marque ? [vue.marque] : [])], ...(p.detail ? { detail: p.detail } : {}) }, p.cases.nom ? [p.cases.nom] : []);
    }
    if (dit) decrits.push({ id: vue.id, facettes: vue.facettes });
  };
  // Un lieu dont la fiche ne dit rien est vu quand même : ses repères se diront.
  if (s.entre && s.lieuVu && s.lieuVu.phrases.length === 0) decrits.push({ id: s.lieuVu.id, facettes: s.lieuVu.facettes });

  const ecrireUn = (a: Element) => {
    if (a.vue) return decrire(a.vue);
    if (a.touche) return ecrireLaTouche(a.touche);
    if (a.texte !== undefined) return poser({ texte: a.texte, tournures: [] });
    const nom = a.acteur && a.sorte !== "mouvement" ? mentions.nommer(a.acteur) : null;
    const issue = ecrire(a.symbole!, a.acteur ?? "", {
      cases: { ...a.cases, ...(nom ? { nom } : {}) },
      noms: a.noms ?? {},
      nommes: a.acteur ? [a.acteur] : [],
      dits: nom ? [nom] : [],
      glisser: SE_GLISSE.has(a.symbole) ? aGlisser : null,
    });
    if (issue === "glissee") aGlisser = null;
  };
  for (const { elements: [a, b] } of prevues) {
    // Un nom que la phrase double ne sait pas accorder : chacune la sienne.
    if (b && ecrireDeux(a, b)) continue;
    ecrireUn(a);
    if (b) ecrireUn(b);
  }
  // Aucune phrase ne l'a prise : elle ferme le texte, s'il reste de la place.
  if (aGlisser && prevues.length < longueur) ecrireLaTouche(aGlisser.touche!);

  if (ecrites.length === 0) return null;
  return {
    texte: ecrites.map((p) => p.texte).join(" "),
    tournures: ecrites.flatMap((p) => p.tournures),
    phrases: ecrites.map((p) => ({ texte: p.texte, moule: p.tournures.length > 0 ? [...p.tournures, ...(p.detail ? [p.detail] : [])].join("+") : null })),
    decrits,
    causes: ecrites.flatMap((p) => (p.touche ? [{ champ: p.touche.champ, cause: p.touche.cause }] : [])),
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
  /** V4-311 — En entrant : où, et avec combien de monde. Et les gestes qui se remarquent quand on les refait. */
  passage?: Passage;
  gestes?: string[];
  /** V4-316 — Pourquoi elle a dit ce qui se sent ; écrit seulement au réglage qui le montre. */
  causes?: string[];
}

/** Relue du journal : tout ce qui n'a pas la forme attendue compte comme absent. */
export function lireLaSceneDite(valeur: unknown): SceneAuJournal | null {
  if (typeof valeur !== "object" || valeur === null) return null;
  const v = valeur as Record<string, unknown>;
  const m = v.moment as Partial<GameTime> | null | undefined;
  if (typeof m?.day !== "number" || typeof m.hour !== "number" || typeof m.minute !== "number") return null;
  const mots = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);
  const causes = mots(v.causes);
  return {
    texte: typeof v.texte === "string" && v.texte !== "" ? v.texte : null,
    tournures: mots(v.tournures),
    moment: { day: m.day, hour: m.hour, minute: m.minute },
    meteo: typeof v.meteo === "string" ? v.meteo : null,
    nouvelles: mots(v.nouvelles),
    ...(causes.length > 0 ? { causes } : {}),
  };
}
