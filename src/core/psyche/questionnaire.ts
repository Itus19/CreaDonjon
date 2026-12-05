import { SeededRng } from "../dice/rng";
import { applyDelta } from "./apply";
import { INTEREST_KEYS, type InterestEntry, type InterestKey } from "./interests";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS, type PersonalityPoleKey, type WorldviewPoleKey } from "./keys";

/**
 * V3.2-36 — Le questionnaire de psyché à la Ultima IV (specs/vie-du-monde.md §10).
 *
 * Une suite de dilemmes, chacun opposant deux valeurs, plus une troisième
 * réponse de compromis (V3.2-136, choix de l'auteur) : éviter de trancher est
 * déjà un trait, donc le compromis marque au moins un AUTRE pôle (prudence,
 * dissimulation, diplomatie…), jamais un milieu vide. Chaque réponse
 * déplace deux pôles d'un cran (`CRAN`), du tempérament (bloc
 * `personality`) ou des convictions (bloc `worldview`, l'équivalent des
 * vertus d'Ultima IV, décision 15). Dix dilemmes tirés d'une banque de
 * trente (décision 18), puis les aspirations (décision 16), les centres
 * d'intérêt et, facultative, l'intimité.
 *
 * Le questionnaire est une aide à la création, pas une vérité : le résultat
 * se corrige à la main, et l'IA n'y répond jamais à la place de quelqu'un.
 *
 * Module PUR. La banque est de la DONNÉE éditoriale, relue par l'auteur.
 */

export type PoleKey = PersonalityPoleKey | WorldviewPoleKey;

/** Un cran : un peu moins qu'une bande (`bandTierFor`, ~22) ; trois réponses dans le même sens donnent un trait fort. */
export const CRAN = 20;

export interface DilemmaChoice {
  text: string;
  /** Deux pôles, chacun à +1 ou −1 cran. */
  deltas: Partial<Record<PoleKey, 1 | -1>>;
}

/** Une réponse : 0 et 1 les deux valeurs opposées, 2 le compromis. */
export type DilemmaAnswer = 0 | 1 | 2;

export interface Dilemma {
  id: string;
  text: string;
  /** Les deux valeurs opposées, puis le compromis (V3.2-136). */
  choices: readonly [DilemmaChoice, DilemmaChoice, DilemmaChoice];
}

/** L'ordre d'affichage : le compromis entre les deux valeurs qu'il départage. */
export const DISPLAY_ORDER: readonly DilemmaAnswer[] = [0, 2, 1];

/**
 * La banque. Rappel des signes : `curiosity_caution` + curiosité,
 * `altruism_selfishness` + altruisme, `empathy_hardness` + empathie,
 * `impulse_prudence` + impulsivité, `extraversion_reserve` + extraversion,
 * `authority_independence` + autorité, `frankness_concealment` + franchise ;
 * `order_freedom` + liberté, `mercy_justice` + justice, `sacred_profane` +
 * profane, `tradition_progress` + progrès, `individual_collective` +
 * collectif, `wealth_honor` + honneur, `peace_force` + force.
 */
export const DILEMMAS: readonly Dilemma[] = [
  {
    id: "faux-temoignage",
    text: "Un ami te demande de mentir pour lui devant le juge. Sans ton témoignage, il sera condamné pour un vol qu'il a bien commis.",
    choices: [
      { text: "Tu mens : on ne livre pas un ami.", deltas: { altruism_selfishness: 1, authority_independence: -1 } },
      { text: "Tu dis la vérité : la loi vaut pour tout le monde.", deltas: { mercy_justice: 1, frankness_concealment: 1 } },
      { text: "Tu dis au juge que tu ne te souviens de rien.", deltas: { frankness_concealment: -1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "porte-scellee",
    text: "Au fond d'une crypte, une porte scellée porte un avertissement gravé dans une langue morte.",
    choices: [
      { text: "Tu l'ouvres : il faut savoir ce qu'elle cache.", deltas: { curiosity_caution: 1, impulse_prudence: 1 } },
      { text: "Tu la laisses : certains sceaux protègent les vivants.", deltas: { curiosity_caution: -1, sacred_profane: -1 } },
      { text: "Tu recopies l'inscription pour la faire traduire, et tu reviendras.", deltas: { impulse_prudence: -1, tradition_progress: 1 } },
    ],
  },
  {
    id: "voleur-affame",
    text: "Tu surprends un enfant des rues en train de voler ta bourse. Il est maigre à faire peur.",
    choices: [
      { text: "Tu le laisses filer, et tu lui donnes quelques pièces.", deltas: { empathy_hardness: 1, mercy_justice: -1 } },
      { text: "Tu le remets au guet : voler reste voler.", deltas: { empathy_hardness: -1, mercy_justice: 1 } },
      { text: "Tu reprends ta bourse, puis tu lui paies un repas en le sermonnant.", deltas: { altruism_selfishness: 1, authority_independence: 1 } },
    ],
  },
  {
    id: "chef-de-guerre",
    text: "La caravane a perdu son guide. Les autres se tournent vers toi.",
    choices: [
      { text: "Tu prends la tête et tu donnes les ordres.", deltas: { authority_independence: 1, extraversion_reserve: 1 } },
      { text: "Tu refuses : chacun peut choisir sa route, toi la tienne.", deltas: { authority_independence: -1, order_freedom: 1 } },
      { text: "Tu réunis tout le monde pour qu'on choisisse ensemble.", deltas: { individual_collective: 1, extraversion_reserve: 1 } },
    ],
  },
  {
    id: "secret-de-famille",
    text: "Tu découvres que ta sœur a trompé son mari. Elle te supplie de te taire.",
    choices: [
      { text: "Tu te tais : ce n'est pas ton histoire.", deltas: { frankness_concealment: -1, individual_collective: -1 } },
      { text: "Tu lui dis de parler, sinon tu le feras.", deltas: { frankness_concealment: 1, wealth_honor: 1 } },
      { text: "Tu te tais, à condition qu'elle y mette fin.", deltas: { mercy_justice: -1, authority_independence: 1 } },
    ],
  },
  {
    id: "fete-du-village",
    text: "Le village fête la moisson toute la nuit. Tu es invité·e, mais tu ne connais presque personne.",
    choices: [
      { text: "Tu y vas, et tu finis par danser sur les tables.", deltas: { extraversion_reserve: 1, impulse_prudence: 1 } },
      { text: "Tu restes à l'écart, avec un livre et une chandelle.", deltas: { extraversion_reserve: -1, curiosity_caution: 1 } },
      { text: "Tu passes saluer par politesse, puis tu rentres tôt.", deltas: { tradition_progress: -1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "rite-ancien",
    text: "Le prêtre du village exige que chacun participe au rite du solstice, comme l'ont fait les ancêtres.",
    choices: [
      { text: "Tu y participes, avec ferveur.", deltas: { sacred_profane: -1, tradition_progress: -1 } },
      { text: "Tu n'y vois qu'une vieille superstition, et tu le dis.", deltas: { sacred_profane: 1, frankness_concealment: 1 } },
      { text: "Tu y assistes par respect, sans y croire.", deltas: { frankness_concealment: -1, individual_collective: 1 } },
    ],
  },
  {
    id: "machine-nouvelle",
    text: "Un artisan propose un moulin mécanique qui ferait le travail de dix ouvriers. Les ouvriers menacent de le brûler.",
    choices: [
      { text: "Tu défends le moulin : le monde doit avancer.", deltas: { tradition_progress: 1, individual_collective: -1 } },
      { text: "Tu soutiens les ouvriers : leur pain d'abord.", deltas: { tradition_progress: -1, individual_collective: 1 } },
      { text: "Tu proposes que le moulin emploie les ouvriers à le faire tourner.", deltas: { altruism_selfishness: 1, curiosity_caution: 1 } },
    ],
  },
  {
    id: "duel-d-honneur",
    text: "Un noble t'insulte en public et te provoque en duel. Tu pourrais aussi bien tourner les talons.",
    choices: [
      { text: "Tu acceptes : ta parole et ton nom valent plus que ta peau.", deltas: { wealth_honor: 1, peace_force: 1 } },
      { text: "Tu tournes les talons : un mot ne vaut pas une vie.", deltas: { peace_force: -1, impulse_prudence: -1 } },
      { text: "Tu réponds par un mot d'esprit qui fait rire toute la salle.", deltas: { extraversion_reserve: 1, peace_force: -1 } },
    ],
  },
  {
    id: "tresor-du-temple",
    text: "Des pillards ont abandonné l'or d'un temple en fuyant. Personne ne t'a vu le trouver.",
    choices: [
      { text: "Tu le gardes : la chance sourit à qui la saisit.", deltas: { wealth_honor: -1, altruism_selfishness: -1 } },
      { text: "Tu le rapportes au temple.", deltas: { wealth_honor: 1, sacred_profane: -1 } },
      { text: "Tu en gardes une part pour ta peine et tu rapportes le reste.", deltas: { wealth_honor: -1, frankness_concealment: -1 } },
    ],
  },
  {
    id: "blesse-ennemi",
    text: "Après l'escarmouche, un soldat ennemi gît blessé et te demande de l'eau.",
    choices: [
      { text: "Tu le soignes de ton mieux.", deltas: { empathy_hardness: 1, peace_force: -1 } },
      { text: "Tu passes ton chemin : il aurait fait pareil.", deltas: { empathy_hardness: -1, peace_force: 1 } },
      { text: "Tu lui donnes à boire, puis tu le fais prisonnier.", deltas: { mercy_justice: 1, authority_independence: 1 } },
    ],
  },
  {
    id: "rumeur-du-marche",
    text: "Au marché, on raconte qu'un étranger empoisonne les puits. La foule s'échauffe.",
    choices: [
      { text: "Tu exiges des preuves avant qu'on le touche.", deltas: { mercy_justice: 1, impulse_prudence: -1 } },
      { text: "Tu te ranges avec la foule : mieux vaut prévenir.", deltas: { individual_collective: 1, impulse_prudence: 1 } },
      { text: "Tu éloignes discrètement l'étranger de la foule.", deltas: { empathy_hardness: 1, frankness_concealment: -1 } },
    ],
  },
  {
    id: "carte-perdue",
    text: "Tu trouves une carte qui mène à une ruine inexplorée, à dix jours de marche par des terres hostiles.",
    choices: [
      { text: "Tu pars dès l'aube.", deltas: { curiosity_caution: 1, impulse_prudence: 1 } },
      { text: "Tu la vends à un explorateur et tu gardes ton confort.", deltas: { curiosity_caution: -1, wealth_honor: -1 } },
      { text: "Tu montes une expédition et tu cherches des compagnons.", deltas: { extraversion_reserve: 1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "dernier-pain",
    text: "L'hiver est rude. Il te reste un pain ; ta voisine et ses enfants n'ont plus rien.",
    choices: [
      { text: "Tu partages ce pain.", deltas: { altruism_selfishness: 1, individual_collective: 1 } },
      { text: "Tu le gardes : si tu tombes, tu ne pourras aider personne.", deltas: { altruism_selfishness: -1, impulse_prudence: -1 } },
      { text: "Tu leur donnes la moitié et tu gardes l'autre.", deltas: { empathy_hardness: 1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "edit-du-seigneur",
    text: "Le seigneur interdit les rassemblements après la nuit tombée. Tes amis veulent quand même se réunir.",
    choices: [
      { text: "Tu les rejoins : cet édit est injuste.", deltas: { order_freedom: 1, authority_independence: -1 } },
      { text: "Tu restes chez toi : sans ordre, c'est le chaos.", deltas: { order_freedom: -1, impulse_prudence: -1 } },
      { text: "Tu proposes de vous réunir chez toi, discrètement.", deltas: { frankness_concealment: -1, extraversion_reserve: 1 } },
    ],
  },
  {
    id: "maitre-cruel",
    text: "Ton maître d'apprentissage frappe les plus jeunes. Il te forme bien, et tu lui dois ton métier.",
    choices: [
      { text: "Tu le dénonces devant la guilde.", deltas: { frankness_concealment: 1, empathy_hardness: 1 } },
      { text: "Tu serres les dents et tu termines ta formation.", deltas: { frankness_concealment: -1, tradition_progress: -1 } },
      { text: "Tu protèges les plus jeunes en douce, sans rien dire à la guilde.", deltas: { altruism_selfishness: 1, empathy_hardness: 1 } },
    ],
  },
  {
    id: "promesse-a-un-mourant",
    text: "Un mourant te fait promettre de porter une lettre à l'autre bout du royaume. Personne ne saura si tu le fais.",
    choices: [
      { text: "Tu tiens parole, quoi qu'il en coûte.", deltas: { wealth_honor: 1, sacred_profane: -1 } },
      { text: "Tu la brûles : les morts n'ont plus besoin de rien.", deltas: { wealth_honor: -1, sacred_profane: 1 } },
      { text: "Tu paies un messager sûr pour la porter.", deltas: { wealth_honor: 1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "assassin-tyran",
    text: "On t'offre l'occasion de tuer un tyran pendant son sommeil. Sa mort pourrait aussi plonger le pays dans la guerre.",
    choices: [
      { text: "Tu frappes : un tyran de moins.", deltas: { peace_force: 1, order_freedom: 1 } },
      { text: "Tu renonces : on ne bâtit rien sur un meurtre.", deltas: { peace_force: -1, order_freedom: -1 } },
      { text: "Tu préviens ses ennemis et tu leur laisses la décision.", deltas: { authority_independence: -1, frankness_concealment: -1 } },
    ],
  },
  {
    id: "masque-de-bal",
    text: "Au bal masqué, personne ne sait qui tu es. Tu pourrais être quelqu'un d'autre pour une nuit.",
    choices: [
      { text: "Tu en profites pour jouer un tout autre rôle.", deltas: { frankness_concealment: -1, extraversion_reserve: 1 } },
      { text: "Tu restes toi-même, masque ou pas.", deltas: { frankness_concealment: 1, extraversion_reserve: -1 } },
      { text: "Tu restes toi-même, mais tu dis tout haut ce que tu tais à visage découvert.", deltas: { frankness_concealment: 1, impulse_prudence: 1 } },
    ],
  },
  {
    id: "erreur-du-capitaine",
    text: "Le capitaine du navire s'apprête à prendre une route que tu sais dangereuse.",
    choices: [
      { text: "Tu le contredis devant tout l'équipage.", deltas: { authority_independence: 1, frankness_concealment: 1 } },
      { text: "Tu obéis : à bord, un seul commande.", deltas: { order_freedom: -1, authority_independence: -1 } },
      { text: "Tu vas lui parler en privé.", deltas: { empathy_hardness: 1, extraversion_reserve: -1 } },
    ],
  },
  {
    id: "heritage",
    text: "Ton père te lègue sa forge, comme son père avant lui. Toi, tu rêves de partir étudier les étoiles.",
    choices: [
      { text: "Tu reprends la forge : la lignée continue.", deltas: { tradition_progress: -1, individual_collective: 1 } },
      { text: "Tu vends la forge et tu pars.", deltas: { tradition_progress: 1, curiosity_caution: 1 } },
      { text: "Tu gardes la forge et tu étudies les étoiles le soir.", deltas: { curiosity_caution: 1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "complot-a-la-cour",
    text: "Tu entends des courtisans comploter contre une rivale. Prévenir celle-ci te ferait des ennemis puissants.",
    choices: [
      { text: "Tu la préviens en secret.", deltas: { altruism_selfishness: 1, frankness_concealment: -1 } },
      { text: "Tu te tais et tu gardes l'information pour plus tard.", deltas: { altruism_selfishness: -1, wealth_honor: -1 } },
      { text: "Tu fais échouer le complot sans qu'on sache que c'est toi.", deltas: { frankness_concealment: -1, authority_independence: 1 } },
    ],
  },
  {
    id: "loup-blesse",
    text: "Un loup blessé à la patte s'est réfugié dans ta grange. Les bergers veulent l'abattre.",
    choices: [
      { text: "Tu le soignes et le relâches en forêt.", deltas: { empathy_hardness: 1, order_freedom: 1 } },
      { text: "Tu le livres aux bergers : leurs bêtes passent avant.", deltas: { empathy_hardness: -1, individual_collective: 1 } },
      { text: "Tu le caches jusqu'à ce qu'un montreur de bêtes l'emmène loin d'ici.", deltas: { empathy_hardness: 1, impulse_prudence: -1 } },
    ],
  },
  {
    id: "pari-fou",
    text: "Un inconnu te propose de doubler tes économies sur un seul lancer de dés.",
    choices: [
      { text: "Tu joues : la vie est trop courte.", deltas: { impulse_prudence: 1, wealth_honor: -1 } },
      { text: "Tu refuses poliment.", deltas: { impulse_prudence: -1, curiosity_caution: -1 } },
      { text: "Tu mises une seule pièce, pour le plaisir du jeu.", deltas: { extraversion_reserve: 1, curiosity_caution: 1 } },
    ],
  },
  {
    id: "juge-et-coupable",
    text: "Tu es juge. L'accusé a volé pour soigner sa fille ; la loi prévoit qu'on lui coupe la main.",
    choices: [
      { text: "Tu appliques la loi, le cœur lourd.", deltas: { mercy_justice: 1, order_freedom: -1 } },
      { text: "Tu le relâches, contre l'avis de tous.", deltas: { mercy_justice: -1, authority_independence: 1 } },
      { text: "Tu le condamnes à des travaux au service de la ville.", deltas: { tradition_progress: 1, individual_collective: 1 } },
    ],
  },
  {
    id: "orateur-de-place",
    text: "Sur la place, un orateur appelle à renverser le conseil. La foule hésite.",
    choices: [
      { text: "Tu montes sur la fontaine pour lui répondre.", deltas: { extraversion_reserve: 1, order_freedom: -1 } },
      { text: "Tu écoutes de loin, sans te mêler à rien.", deltas: { extraversion_reserve: -1, impulse_prudence: -1 } },
      { text: "Tu demandes à l'orateur ce qu'il propose à la place.", deltas: { curiosity_caution: 1, frankness_concealment: 1 } },
    ],
  },
  {
    id: "guerison-interdite",
    text: "Un sorcier propose de guérir ta mère avec une magie que le temple condamne.",
    choices: [
      { text: "Tu acceptes : sa vie avant les dogmes.", deltas: { sacred_profane: 1, altruism_selfishness: 1 } },
      { text: "Tu refuses : certaines portes ne s'ouvrent pas.", deltas: { sacred_profane: -1, curiosity_caution: -1 } },
      { text: "Tu demandes conseil au prêtre avant de décider.", deltas: { impulse_prudence: -1, sacred_profane: -1 } },
    ],
  },
  {
    id: "mercenaire-paye",
    text: "On te paie grassement pour escorter un marchand d'esclaves.",
    choices: [
      { text: "Tu refuses, et tu le fais savoir.", deltas: { wealth_honor: 1, frankness_concealment: 1 } },
      { text: "Tu acceptes : l'argent n'a pas d'odeur.", deltas: { wealth_honor: -1, empathy_hardness: -1 } },
      { text: "Tu acceptes, et tu libères les captifs en route.", deltas: { altruism_selfishness: 1, frankness_concealment: -1 } },
    ],
  },
  {
    id: "milice-du-quartier",
    text: "Les voleurs se multiplient dans ton quartier. Des voisins montent une milice et te demandent de les rejoindre.",
    choices: [
      { text: "Tu les rejoins et tu fais tes rondes.", deltas: { individual_collective: 1, peace_force: 1 } },
      { text: "Tu préfères t'occuper de ta propre porte.", deltas: { individual_collective: -1, extraversion_reserve: -1 } },
      { text: "Tu soignes les blessés des rondes, sans porter d'arme.", deltas: { empathy_hardness: 1, peace_force: -1 } },
    ],
  },
  {
    id: "livre-interdit",
    text: "Un libraire te glisse un livre interdit par l'Église. Le posséder vaut le cachot.",
    choices: [
      { text: "Tu le prends et tu le lis la nuit.", deltas: { curiosity_caution: 1, tradition_progress: 1 } },
      { text: "Tu le lui rends sans un mot.", deltas: { curiosity_caution: -1, order_freedom: -1 } },
      { text: "Tu le feuillettes dans la boutique, sans l'emporter.", deltas: { curiosity_caution: 1, impulse_prudence: -1 } },
    ],
  },
];

/** Dix dilemmes par passage (décision 18). */
export const DILEMMAS_PER_RUN = 10;

/**
 * Tire les dilemmes d'un passage à graine fixe, en couvrant le plus de pôles
 * possible : on prend d'abord, dans un ordre mélangé, ceux qui touchent un
 * pôle encore jamais touché.
 */
export function drawDilemmas(seed: number, count = DILEMMAS_PER_RUN, bank: readonly Dilemma[] = DILEMMAS): Dilemma[] {
  const rng = new SeededRng(seed);
  const shuffled = [...bank];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const touched = new Set<string>();
  const poles = (d: Dilemma) => d.choices.flatMap((c) => Object.keys(c.deltas));
  const picked: Dilemma[] = [];
  const rest: Dilemma[] = [];
  for (const d of shuffled) {
    if (picked.length < count && poles(d).some((p) => !touched.has(p))) {
      picked.push(d);
      poles(d).forEach((p) => touched.add(p));
    } else rest.push(d);
  }
  return [...picked, ...rest].slice(0, count);
}

export interface PoleResult {
  personality: Record<PersonalityPoleKey, number>;
  worldview: Record<WorldviewPoleKey, number>;
}

const PERSONALITY_SET = new Set<string>(PERSONALITY_POLE_KEYS);

/**
 * Les pôles d'après les réponses (`answers[dilemmaId]` = 0, 1 ou 2), en partant
 * de zéro, chaque cran amorti comme un souvenir (`applyDelta`) : trois crans
 * dans le même sens donnent un trait fort, jamais un extrême d'un coup.
 */
export function polesFromAnswers(dilemmas: readonly Dilemma[], answers: Readonly<Record<string, DilemmaAnswer>>): PoleResult {
  const personality = Object.fromEntries(PERSONALITY_POLE_KEYS.map((k) => [k, 0])) as Record<PersonalityPoleKey, number>;
  const worldview = Object.fromEntries(WORLDVIEW_POLE_KEYS.map((k) => [k, 0])) as Record<WorldviewPoleKey, number>;
  for (const d of dilemmas) {
    const answer = answers[d.id];
    if (answer === undefined) continue;
    for (const [key, sign] of Object.entries(d.choices[answer].deltas)) {
      if (PERSONALITY_SET.has(key)) personality[key as PersonalityPoleKey] = applyDelta(personality[key as PersonalityPoleKey], sign! * CRAN);
      else worldview[key as WorldviewPoleKey] = applyDelta(worldview[key as WorldviewPoleKey], sign! * CRAN);
    }
  }
  return { personality, worldview };
}

/** Les deux pôles prioritaires d'un résultat : les plus marqués, s'ils le sont (hors bande neutre). */
export function priorityFromResult(poles: Record<PersonalityPoleKey, number>): PersonalityPoleKey[] {
  return PERSONALITY_POLE_KEYS.filter((k) => Math.abs(poles[k]) > 11)
    .sort((a, b) => Math.abs(poles[b]) - Math.abs(poles[a]))
    .slice(0, 2);
}

/**
 * Les aspirations : trois questions, une par horizon (décision 16), chacune
 * avec des propositions et un champ libre.
 */
export const ASPIRATION_QUESTIONS = [
  {
    horizon: "life",
    text: "Que veux-tu de ta vie ?",
    options: ["Laisser un nom dans les chroniques", "Fonder une famille et la protéger", "Devenir riche", "Maîtriser un art mieux que quiconque", "Trouver la paix", "Venger un tort ancien"],
  },
  {
    horizon: "arc",
    text: "Que poursuis-tu en ce moment ?",
    options: ["Rembourser une dette", "Retrouver quelqu'un", "Fuir son passé", "Gagner la confiance d'un puissant", "Percer un secret", "Trouver un toit et un métier"],
  },
  {
    horizon: "session",
    text: "Que veux-tu ce soir ?",
    options: ["Un bon repas et un lit", "De la compagnie", "Une occasion de gagner quelques pièces", "Qu'on te laisse tranquille", "Des nouvelles du pays", "Une bagarre"],
  },
] as const;

/** Intensité d'un intérêt choisi : « ce qui te fait perdre la notion du temps » devient une passion, « ce que tu ne supportes pas » une aversion forte. */
export const INTEREST_PASSION = 70;
export const INTEREST_DISGUST = -60;
export const MAX_PASSIONS = 3;
export const MAX_DISGUSTS = 2;

/**
 * Les centres d'intérêt d'après les deux questions de la fin (§10.2). Un
 * intérêt choisi des deux côtés s'annule. `exclure` retire la sexualité
 * quand elle n'a pas lieu d'être (§10.2, règle des trois conditions).
 */
export function interestsFromAnswers(passions: readonly InterestKey[], disgusts: readonly InterestKey[], exclure: readonly InterestKey[] = []): InterestEntry[] {
  const p = [...new Set(passions)].filter((k) => !exclure.includes(k)).slice(0, MAX_PASSIONS);
  const d = [...new Set(disgusts)].filter((k) => !exclure.includes(k) && !p.includes(k)).slice(0, MAX_DISGUSTS);
  return INTEREST_KEYS.flatMap((key) => (p.includes(key) ? [{ key, value: INTEREST_PASSION }] : d.includes(key) ? [{ key, value: INTEREST_DISGUST }] : []));
}
