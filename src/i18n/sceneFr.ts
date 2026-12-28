import type { WeatherCue } from "@/src/core/weather/perceived";
import type { Precipitation, Sky, Wind } from "@/src/core/weather/weather";
import type { Lighting } from "@/src/core/rules/scene";

/**
 * V4-226 — Les tournures de la scène dite par le moteur, lues par
 * `src/core/rules/texteDeScene.ts`. Des données, jamais du code.
 *
 * Les règles d'écriture (`specs/moteur-de-jeu.md` §7 bis), vérifiées par
 * `texteDeScene.test.ts` :
 * - au moins trois tournures par sorte, pour ne pas redire celle du tour d'avant ;
 *   six pour un geste, qui peut servir trois fois dans un tour ;
 * - une tournure ne dit que ce que le moteur a décidé : ni odeur, ni bruit, ni
 *   objet inventés ;
 * - sans « tu » ni « il » : la phrase tient quelle que soit la personne du récit ;
 * - un nom ne reçoit jamais d'accord ni de préposition : son genre est inconnu,
 *   et « de », « à » demanderaient une élision ou une contraction.
 *
 * Entre accolades, ce que le module remplit : une tournure ne porte que les
 * cases de sa sorte.
 */

export type MomentDuJour = "aube" | "matin" | "midi" | "apres_midi" | "soir" | "nuit";

/** `{ou}` : le lieu, ou la pièce et son lieu. */
export const ARRIVEES: readonly string[] = ["Voici {ou}.", "L'arrivée se fait ici : {ou}.", "Un pas de plus, et c'est là : {ou}.", "Le décor change : {ou}.", "Nouvel endroit : {ou}."];

export const MOMENTS: Readonly<Record<MomentDuJour, readonly string[]>> = {
  aube: ["Le jour commence à peine.", "C'est l'heure où l'on se lève.", "L'aube est encore proche."],
  matin: ["La matinée suit son cours.", "On est au matin.", "La journée est encore longue."],
  midi: ["Midi est là, ou tout proche.", "On est au milieu de la journée.", "La journée en est à sa moitié."],
  apres_midi: ["L'après-midi s'étire.", "On est dans l'après-midi.", "La journée a passé son milieu."],
  soir: ["Le soir est là.", "La journée touche à sa fin.", "On est à l'heure où l'ouvrage s'arrête."],
  nuit: ["Il fait nuit.", "C'est la nuit.", "À cette heure, d'ordinaire, on dort."],
};

/** Ce qu'on y voit, quand ce n'est pas le plein jour. */
export const LUMIERES: Readonly<Record<Exclude<Lighting, "bright">, readonly string[]>> = {
  dim: ["On y voit à moitié.", "La lumière est faible.", "La pénombre mange les détails."],
  dark: ["On n'y voit rien.", "L'obscurité est complète.", "Tout est noir."],
};

/** `{duree}` : « une heure », « trois heures », « deux jours ». */
export const PASSAGES: readonly string[] = ["Le temps a passé : {duree}.", "Il s'est écoulé {duree}.", "{duree} plus tard."];

/** Dehors, ce qui tombe du ciel. */
export const PRECIPITATIONS_FR: Readonly<Record<Exclude<Precipitation, "none">, readonly string[]>> = {
  drizzle: ["Une bruine tombe.", "Il bruine.", "Une pluie très fine mouille tout."],
  rain: ["Il pleut.", "La pluie tombe.", "Une pluie régulière mouille tout."],
  downpour: ["Il pleut à verse.", "La pluie tombe dru.", "Une pluie battante noie les alentours."],
  thunderstorm: ["L'orage est là.", "Il pleut à verse, et le tonnerre gronde.", "Un orage éclate au-dessus des têtes."],
  snow: ["Il neige.", "La neige tombe.", "Des flocons descendent."],
  sleet: ["Un grésil cingle les visages.", "Il tombe du grésil.", "Pluie et neige tombent mêlées."],
  hail: ["Il grêle.", "La grêle tombe.", "Des grêlons rebondissent partout."],
};
export const BROUILLARDS: readonly string[] = ["Le brouillard cache les lointains.", "Un brouillard enveloppe tout.", "On n'y voit pas loin : le brouillard est là."];
export const VENTS: Readonly<Record<Extract<Wind, "wind" | "gale">, readonly string[]>> = {
  wind: ["Le vent souffle.", "Un vent soutenu passe.", "Il y a du vent."],
  gale: ["Le vent souffle en tempête.", "Il faut lutter contre le vent.", "Une tempête de vent balaie les alentours."],
};
/** Dehors, quand rien ne tombe. Le ciel de nuit n'a pas les mêmes mots. */
export const CIELS: Readonly<Record<"jour" | "nuit", Readonly<Record<Sky, readonly string[]>>>> = {
  jour: {
    clear: ["Le ciel est dégagé.", "Pas un nuage.", "Le ciel est clair."],
    hazy: ["Un voile couvre le ciel.", "Le ciel est voilé.", "Le ciel est pâle, sous un voile."],
    cloudy: ["Des nuages passent.", "Le ciel est nuageux.", "Les nuages occupent le ciel."],
    overcast: ["Le ciel est couvert.", "Le ciel est bas et gris.", "Les nuages ne laissent aucun trou."],
  },
  nuit: {
    clear: ["Les étoiles sont là.", "La nuit est claire.", "Aucun nuage ne cache les étoiles."],
    hazy: ["Un voile brouille les étoiles.", "Les étoiles se devinent à peine.", "Le ciel de nuit est voilé."],
    cloudy: ["Des nuages passent devant les étoiles.", "Le ciel de nuit est nuageux.", "Les étoiles vont et viennent entre les nuages."],
    overcast: ["Aucune étoile : le ciel est couvert.", "La nuit est sans étoiles.", "Les nuages cachent tout le ciel."],
  },
};

/** Dedans ou à l'abri : seulement ce qui traverse les murs, ou tombe à côté. */
export const PERCUS: Readonly<Record<WeatherCue, readonly string[]>> = {
  rain_on_roof: ["La pluie tambourine sur le toit.", "On entend la pluie au-dehors.", "La pluie bat les volets."],
  hail_on_roof: ["La grêle crépite sur le toit.", "On entend la grêle au-dehors.", "La grêle frappe les volets."],
  thunder: ["Le tonnerre gronde au-dehors.", "La pluie bat les murs, et le tonnerre roule.", "On entend l'orage."],
  snow_light: ["Dehors, il neige.", "La neige éclaire les fenêtres d'une lumière blanche.", "La neige étouffe les bruits du dehors."],
  sleet_on_windows: ["Le grésil cingle les vitres.", "Dehors, il tombe du grésil.", "On entend le grésil contre les fenêtres."],
  wind_howls: ["Le vent hurle au-dehors.", "Les volets tremblent sous le vent.", "La tempête secoue les murs."],
  wind_whistles: ["Le vent siffle sous la porte.", "On entend le vent au-dehors.", "Le vent cherche les fentes."],
  fog_at_windows: ["Le brouillard colle aux fenêtres.", "Dehors, le brouillard cache tout.", "Les fenêtres donnent sur du brouillard."],
  cold_seeps: ["Le froid passe les murs.", "Il fait froid, même ici.", "Un froid mordant entre malgré les murs."],
  stifling_heat: ["La chaleur est étouffante.", "Il fait trop chaud, même à l'ombre.", "L'air est lourd de chaleur."],
  precipitation_nearby: ["Cela tombe juste à côté, sans atteindre l'abri.", "L'abri tient : rien ne tombe ici.", "Le ciel se vide à deux pas de l'abri."],
  wind_felt: ["Le vent atteint l'abri.", "Le vent passe jusqu'ici.", "L'abri n'arrête pas le vent."],
};

/** `{reperes}` : ce que le plan de la pièce montre. */
export const DECORS: readonly string[] = ["Ce qui se remarque d'abord : {reperes}.", "Au premier regard : {reperes}.", "À portée de vue : {reperes}."];

/** Combien de monde. `{nombre}` : « deux », « cinq », « une dizaine de ». */
export const PERSONNE_D_AUTRE: readonly string[] = ["Personne d'autre ici.", "L'endroit est désert.", "Aucune autre présence."];
export const UNE_PRESENCE: readonly string[] = ["Une seule personne est là.", "Il y a quelqu'un.", "Une présence, une seule."];
export const PLUSIEURS_PRESENCES: readonly string[] = ["Il y a {nombre} personnes.", "{nombre} personnes sont là.", "On compte {nombre} personnes."];
export const NOMBRES: readonly string[] = ["zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
export const UNE_DIZAINE = "une dizaine de";
export const BEAUCOUP = "plus d'une douzaine de";

/** `{noms}` : une personne, ou plusieurs. */
export const DEPARTS: Readonly<Record<"une" | "plusieurs", readonly string[]>> = {
  une: ["{noms} s'en va.", "{noms} quitte les lieux.", "Un départ : {noms}."],
  plusieurs: ["{noms} s'en vont.", "{noms} quittent les lieux.", "Des départs : {noms}."],
};
export const VENUES: Readonly<Record<"une" | "plusieurs", readonly string[]>> = {
  une: ["{noms} arrive.", "{noms} entre dans la scène.", "Une arrivée : {noms}."],
  plusieurs: ["{noms} arrivent.", "{noms} entrent dans la scène.", "Des arrivées : {noms}."],
};
/** Au-delà de trois, on ne nomme plus. */
export const TROP_DE_NOMS = "plusieurs personnes";

/** Ce que fait un présent. `{air}` : « las », « méfiant » ; les tournures sans air servent quand il n'a pas changé. */
export const GESTES_AVEC_AIR: readonly string[] = [
  "{nom} {geste}, l'air {air}.",
  "{nom}, l'air {air}, {geste}.",
  "L'air {air}, {nom} {geste}.",
  "{nom} a l'air {air} et {geste}.",
  "Pendant ce temps, {nom} {geste}, l'air {air}.",
  "De son côté, {nom}, l'air {air}, {geste}.",
];
export const GESTES_SANS_AIR: readonly string[] = [
  "{nom} {geste}.",
  "Pendant ce temps, {nom} {geste}.",
  "Au même moment, {nom} {geste}.",
  "De son côté, {nom} {geste}.",
  "À cet instant, {nom} {geste}.",
  "{nom}, de son côté, {geste}.",
];
/** Quand la même personne parle ensuite : un seul nom pour deux verbes. */
export const GESTE_PUIS_PAROLE: readonly string[] = ["{nom} {geste}, puis {suite}", "D'abord, {nom} {geste} ; puis {suite}", "{nom} {geste} et, l'instant d'après, {suite}"];
/** `{voix}` : sa façon de parler, la première fois qu'on l'entend. */
export const VOIX: readonly string[] = ["Sa façon de parler : {voix}.", "À l'oreille : {voix}.", "On remarque sa voix : {voix}."];
/** « tics : » est un mot de fiche : dans la scène, ce sont des mots qui reviennent. */
export const TICS: readonly [string, string] = [" ; tics : ", ", avec des mots qui reviennent : "];
