import { SeededRng } from "../dice/rng";
import { applyDelta } from "./apply";
import type { InterestEntry } from "./interests";

/**
 * V3.2-135 — la partie Intimité du questionnaire de psyché, facultative.
 *
 * L'orientation (attirance, sentiments, façon de vivre le couple) et la
 * situation se demandent DIRECTEMENT, à l'écran : les déduire de dilemmes
 * n'aurait pas de sens. Trois penchants se lisent en petits dilemmes :
 * - `modesty` : − pudeur, + liberté (facette `intimacy`) ;
 * - `commitment` : − engagement, + légèreté (facette `intimacy`) ;
 * - `desire` : − aversion, + passion. Le désir n'a pas de champ à lui : c'est
 *   l'intérêt « sexualité » (V3.2-40), et ses questions ne sont posées que
 *   quand la sexualité a lieu d'être (romances, scènes intimes, âge adulte).
 *
 * Chaque axe est une échelle, pas un conflit de valeurs : la réponse du
 * milieu (« mesurée ») y a sa place et ne déplace rien.
 *
 * Module PUR. La banque est de la DONNÉE éditoriale, relue par l'auteur.
 */

export const INTIMACY_AXES = ["modesty", "commitment", "desire"] as const;
export type IntimacyAxis = (typeof INTIMACY_AXES)[number];

export interface IntimacyChoice {
  text: string;
  sign: -1 | 0 | 1;
}

export interface IntimacyQuestion {
  id: string;
  axis: IntimacyAxis;
  text: string;
  /** Toujours dans l'ordre −, mesuré, +. */
  choices: readonly [IntimacyChoice, IntimacyChoice, IntimacyChoice];
}

/** Un cran d'intimité : deux réponses dans le même sens donnent un penchant net (bande forte), jamais extrême. */
export const INTIME_CRAN = 35;
export const INTIMACY_QUESTIONS_PER_AXIS = 2;

export const INTIMACY_QUESTIONS: readonly IntimacyQuestion[] = [
  {
    id: "bains-mixtes",
    axis: "modesty",
    text: "Aux bains publics, la seule cuve libre est mixte.",
    choices: [
      { text: "Tu repasses plus tard : il y a des choses qu'on ne montre pas.", sign: -1 },
      { text: "Tu y entres en gardant ta chemise.", sign: 0 },
      { text: "Tu te déshabilles sans y penser : un corps est un corps.", sign: 1 },
    ],
  },
  {
    id: "chanson-paillarde",
    axis: "modesty",
    text: "À la taverne, on entonne une chanson paillarde et on te tend le refrain.",
    choices: [
      { text: "Tu rougis et tu changes de table.", sign: -1 },
      { text: "Tu souris sans chanter.", sign: 0 },
      { text: "Tu chantes le couplet le plus cru, plus fort que tout le monde.", sign: 1 },
    ],
  },
  {
    id: "regard-insistant",
    axis: "modesty",
    text: "Quelqu'un te dévisage avec insistance, l'air intéressé.",
    choices: [
      { text: "Tu détournes les yeux, mal à l'aise.", sign: -1 },
      { text: "Tu fais mine de ne rien remarquer.", sign: 0 },
      { text: "Tu lui rends son regard, avec un sourire qui en dit long.", sign: 1 },
    ],
  },
  {
    id: "promesse-retour",
    axis: "commitment",
    text: "Avant un long voyage, la personne que tu fréquentes te demande de promettre de revenir.",
    choices: [
      { text: "Tu promets, et tu reviendras quoi qu'il en coûte.", sign: -1 },
      { text: "Tu promets d'essayer.", sign: 0 },
      { text: "Tu ne promets rien : la route décidera.", sign: 1 },
    ],
  },
  {
    id: "rencontre-de-passage",
    axis: "commitment",
    text: "Une rencontre de passage te plaît beaucoup, mais tu repars demain.",
    choices: [
      { text: "Tu restes : on ne croise pas ça deux fois.", sign: -1 },
      { text: "Vous échangez vos noms, au cas où.", sign: 0 },
      { text: "Tu profites de la soirée et tu repars le cœur léger.", sign: 1 },
    ],
  },
  {
    id: "ancienne-flamme",
    axis: "commitment",
    text: "Une ancienne flamme reparaît, des années après.",
    choices: [
      { text: "Tu n'as jamais vraiment cessé d'y penser.", sign: -1 },
      { text: "Tu prends de ses nouvelles avec plaisir, sans plus.", sign: 0 },
      { text: "Tu as du mal à te souvenir de son nom.", sign: 1 },
    ],
  },
  {
    id: "chambre-unique",
    axis: "desire",
    text: "L'auberge n'a plus qu'une chambre, et la personne qui t'attire propose de la partager.",
    choices: [
      { text: "Tu dors à l'écurie.", sign: -1 },
      { text: "Tu acceptes, et rien de plus.", sign: 0 },
      { text: "Tu acceptes, et tu espères bien plus.", sign: 1 },
    ],
  },
  {
    id: "maison-close",
    axis: "desire",
    text: "Ton escorte veut finir la soirée à la maison close du port.",
    choices: [
      { text: "Tu attends dehors, sans comprendre ce qu'on y trouve.", sign: -1 },
      { text: "Tu suis pour boire un verre.", sign: 0 },
      { text: "Tu connais déjà le nom de la patronne.", sign: 1 },
    ],
  },
  {
    id: "mois-de-route",
    axis: "desire",
    text: "Après des mois de route en solitaire, que te manque-t-il le plus ?",
    choices: [
      { text: "Pas grand-chose : le désir n'a jamais beaucoup compté pour toi.", sign: -1 },
      { text: "Une conversation et un bon repas.", sign: 0 },
      { text: "Une peau contre la tienne.", sign: 1 },
    ],
  },
];

/** Deux questions par axe, tirées à graine fixe ; le désir seulement si la sexualité a lieu d'être. */
export function drawIntimacyQuestions(seed: number, options: { desire: boolean }, bank: readonly IntimacyQuestion[] = INTIMACY_QUESTIONS): IntimacyQuestion[] {
  const rng = new SeededRng(seed);
  return INTIMACY_AXES.filter((axis) => axis !== "desire" || options.desire).flatMap((axis) => {
    const pool = bank.filter((q) => q.axis === axis);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, INTIMACY_QUESTIONS_PER_AXIS);
  });
}

/**
 * Les trois penchants d'après les réponses (`answers[id]` = 0, 1 ou 2), en
 * partant de zéro et amortis comme un souvenir (`applyDelta`). `null` : aucun
 * dilemme de cet axe n'a reçu de réponse (la fiche garde ce qu'elle a).
 */
export function intimacyFromAnswers(questions: readonly IntimacyQuestion[], answers: Readonly<Record<string, 0 | 1 | 2>>): Record<IntimacyAxis, number | null> {
  const out: Record<IntimacyAxis, number | null> = { modesty: null, commitment: null, desire: null };
  for (const q of questions) {
    const answer = answers[q.id];
    if (answer === undefined) continue;
    out[q.axis] = applyDelta(out[q.axis] ?? 0, q.choices[answer].sign * INTIME_CRAN);
  }
  return out;
}

/**
 * Pose le désir sur l'intérêt « sexualité » : il remplace celui choisi plus
 * tôt dans le questionnaire. Zéro le retire (l'indifférence ne se stocke
 * pas) ; `null` (questions sautées) laisse la liste telle quelle.
 */
export function withDesire(interests: readonly InterestEntry[], desire: number | null): InterestEntry[] {
  if (desire === null) return [...interests];
  const rest = interests.filter((e) => e.key !== "sexuality");
  return desire === 0 ? rest : [...rest, { key: "sexuality", value: desire }];
}
