import { SeededRng } from "../dice/rng";
import { applyDelta } from "./apply";
import type { InterestEntry } from "./interests";

/**
 * V3.2-135 — la partie Intimité du questionnaire de psyché, facultative.
 *
 * L'orientation (attirance, sentiments, façon de vivre le couple) et la
 * situation se demandent DIRECTEMENT, à l'écran : les déduire de dilemmes
 * n'aurait pas de sens. Trois penchants se lisent en petits dilemmes :
 * - `modesty` : − pudeur, + liberté (facette `intimacy`) : ce qu'on montre et dit en public ;
 * - `commitment` : − engagement, + légèreté (facette `intimacy`) ;
 * - `nudity_self` : sa propre nudité, − gêne, + aisance. Deux dilemmes
 *   toujours posés ensemble : nu·e parmi des personnes nues, puis seule
 *   personne nue dans un espace mixte où les autres sont habillées (l'écart
 *   entre les deux dit quelque chose) ;
 * - `nudity_seen` : la nudité des autres, − surprise, + habitude ;
 * - `desire` : − aversion, + passion. Le désir n'a pas de champ à lui : c'est
 *   l'intérêt « sexualité » (V3.2-40), et ses questions ne sont posées que
 *   quand la sexualité a lieu d'être (romances, scènes intimes, âge adulte).
 *
 * Chaque axe est une échelle, pas un conflit de valeurs : la réponse du
 * milieu (« mesurée ») y a sa place et ne déplace rien.
 *
 * Approche sociologique (demande de l'auteur, 5 décembre) : les dilemmes
 * portent sur ce qu'on pense des normes et des conduites d'autrui, jamais sur
 * la façon dont on vit d'être regardé·e ou exposé·e, qui dépend du genre de la
 * personne et des rôles qu'on lui prête. Une même réponse doit avoir le même
 * sens pour tout le monde.
 *
 * Module PUR. La banque est de la DONNÉE éditoriale, relue par l'auteur.
 */

export const INTIMACY_AXES = ["modesty", "commitment", "nudity_self", "nudity_seen", "desire"] as const;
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
/** Le désir : un dilemme tiré, puis l'échelle (`DESIRE_SCALE`). */
export const DESIRE_QUESTIONS_PER_RUN = 1;

export const INTIMACY_QUESTIONS: readonly IntimacyQuestion[] = [
  {
    id: "baiser-en-public",
    axis: "modesty",
    text: "Sur la place du marché, un couple s'embrasse longuement devant tout le monde.",
    choices: [
      { text: "Ça ne se fait pas : certaines choses restent entre quatre murs.", sign: -1 },
      { text: "Tu détournes le regard : chacun ses usages.", sign: 0 },
      { text: "Tu souris : l'amour n'a pas à se cacher.", sign: 1 },
    ],
  },
  {
    id: "confidences-a-table",
    axis: "modesty",
    text: "Au repas, quelqu'un raconte sans détour sa nuit de noces.",
    choices: [
      { text: "Tu changes de sujet : ça ne regarde personne.", sign: -1 },
      { text: "Tu écoutes, un peu mal à l'aise.", sign: 0 },
      { text: "Tu ris et tu poses des questions.", sign: 1 },
    ],
  },
  {
    id: "tenues-d-ete",
    axis: "modesty",
    text: "Le conseil de la ville veut interdire les tenues légères pendant les fêtes d'été.",
    choices: [
      { text: "Tu approuves : la décence protège tout le monde.", sign: -1 },
      { text: "Ça t'est égal : tu t'habilles comme d'habitude.", sign: 0 },
      { text: "Tu t'y opposes : chacun s'habille comme bon lui semble.", sign: 1 },
    ],
  },
  {
    id: "bains-tous-nus",
    axis: "nudity_self",
    text: "Aux bains de la ville, tout le monde est nu. Tu es la seule personne à porter encore ta tunique.",
    choices: [
      { text: "Tu la gardes, tant pis pour les regards.", sign: -1 },
      { text: "Tu l'ôtes, un peu raide.", sign: 0 },
      { text: "Tu l'ôtes sans y penser.", sign: 1 },
    ],
  },
  {
    id: "seul-nu-aux-bains",
    axis: "nudity_self",
    text: "Aux bains, où le nu et le maillot se côtoient, tu te baignes nu·e. Peu à peu, les autres personnes nues s'en vont et un groupe en tenue s'installe : tu restes la seule personne nue.",
    choices: [
      { text: "Tu te rhabilles.", sign: -1 },
      { text: "Tu restes nu·e, mais tu n'es pas vraiment à l'aise.", sign: 0 },
      { text: "Tu restes nu·e, parfaitement à l'aise.", sign: 1 },
    ],
  },
  {
    id: "baignade-des-pecheurs",
    axis: "nudity_seen",
    text: "Une famille de pêcheurs se baigne nue dans la rivière, à deux pas du chemin.",
    choices: [
      { text: "Tu rougis et tu presses le pas.", sign: -1 },
      { text: "Tu salues poliment, sans t'attarder.", sign: 0 },
      { text: "Tu salues comme si de rien n'était.", sign: 1 },
    ],
  },
  {
    id: "atelier-du-sculpteur",
    axis: "nudity_seen",
    text: "Dans l'atelier du sculpteur, les modèles posent sans vêtements entre deux conversations.",
    choices: [
      { text: "Tu ressors aussitôt, mal à l'aise.", sign: -1 },
      { text: "Tu restes, en regardant surtout les statues.", sign: 0 },
      { text: "Tu bavardes avec les modèles comme avec n'importe qui.", sign: 1 },
    ],
  },
  {
    id: "bains-a-l-etranger",
    axis: "nudity_seen",
    text: "En voyage, tu découvres une ville où l'on se baigne nu dans les fontaines publiques.",
    choices: [
      { text: "Tu ne sais plus où poser les yeux.", sign: -1 },
      { text: "Tu t'y fais au bout de quelques jours.", sign: 0 },
      { text: "Tu n'y prêtes même pas attention.", sign: 1 },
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
    id: "couple-qui-se-separe",
    axis: "commitment",
    text: "Un couple de tes amis se sépare après vingt ans, sans dispute, simplement lassé.",
    choices: [
      { text: "Quel gâchis : on ne défait pas une vie à deux.", sign: -1 },
      { text: "C'est triste, mais ça les regarde.", sign: 0 },
      { text: "Tant mieux : on ne reste pas ensemble par habitude.", sign: 1 },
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
    id: "conversation-au-coin-du-feu",
    axis: "desire",
    text: "Au coin du feu, la conversation glisse vers les plaisirs de la chair.",
    choices: [
      { text: "Tu t'ennuies vite : le sujet t'indiffère.", sign: -1 },
      { text: "Tu écoutes avec intérêt, sans t'y attarder.", sign: 0 },
      { text: "Tu t'animes : c'est l'un de tes sujets favoris.", sign: 1 },
    ],
  },
  {
    id: "voeu-de-chastete",
    axis: "desire",
    text: "Un vœu de chasteté t'ouvrirait les portes d'un ordre prestigieux.",
    choices: [
      { text: "Tu le prononces sans peine.", sign: -1 },
      { text: "Tu hésites longuement.", sign: 0 },
      { text: "Jamais : c'est trop te demander.", sign: 1 },
    ],
  },
];

/**
 * La dernière question du désir, sur une échelle de 1 à 10 (demande de
 * l'auteur, 5 décembre) : toujours posée quand le désir l'est, après les
 * dilemmes. 1 pousse d'un cran vers l'aversion, 10 d'un cran vers le désir,
 * le milieu presque pas.
 */
export const DESIRE_SCALE = {
  id: "manque-apres-la-route",
  text: "Après des mois de route en solitaire, à quel point la tendresse et la sexualité t'ont-elles manqué ?",
  min: 1,
  max: 10,
} as const;

/** Le delta d'une réponse à l'échelle : de −`INTIME_CRAN` (1) à +`INTIME_CRAN` (10), linéaire. */
export function desireScaleDelta(value: number): number {
  const v = Math.min(DESIRE_SCALE.max, Math.max(DESIRE_SCALE.min, Math.round(value)));
  const milieu = (DESIRE_SCALE.min + DESIRE_SCALE.max) / 2;
  return Math.round(((v - milieu) / (DESIRE_SCALE.max - milieu)) * INTIME_CRAN);
}

/**
 * Deux dilemmes par axe (un seul pour le désir, que l'échelle complète),
 * tirés à graine fixe ; la nudité personnelle pose toujours sa paire ; le
 * désir seulement si la sexualité a lieu d'être.
 */
export function drawIntimacyQuestions(seed: number, options: { desire: boolean }, bank: readonly IntimacyQuestion[] = INTIMACY_QUESTIONS): IntimacyQuestion[] {
  const rng = new SeededRng(seed);
  return INTIMACY_AXES.filter((axis) => axis !== "desire" || options.desire).flatMap((axis) => {
    const pool = bank.filter((q) => q.axis === axis);
    // La nudité personnelle : la paire entière, dans l'ordre (parmi des personnes nues, puis habillées).
    if (axis === "nudity_self") return pool;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, axis === "desire" ? DESIRE_QUESTIONS_PER_RUN : INTIMACY_QUESTIONS_PER_AXIS);
  });
}

/**
 * Les trois penchants d'après les réponses (`answers[id]` = 0, 1 ou 2), en
 * partant de zéro et amortis comme un souvenir (`applyDelta`). `null` : aucun
 * dilemme de cet axe n'a reçu de réponse (la fiche garde ce qu'elle a).
 * `manque` : la réponse à l'échelle du désir, comptée en dernier.
 */
export function intimacyFromAnswers(questions: readonly IntimacyQuestion[], answers: Readonly<Record<string, 0 | 1 | 2>>, manque: number | null = null): Record<IntimacyAxis, number | null> {
  const out: Record<IntimacyAxis, number | null> = { modesty: null, commitment: null, nudity_self: null, nudity_seen: null, desire: null };
  for (const q of questions) {
    const answer = answers[q.id];
    if (answer === undefined) continue;
    out[q.axis] = applyDelta(out[q.axis] ?? 0, q.choices[answer].sign * INTIME_CRAN);
  }
  if (manque !== null) out.desire = applyDelta(out.desire ?? 0, desireScaleDelta(manque));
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
