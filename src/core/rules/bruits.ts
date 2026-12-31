import { normalizeForMatching } from "../linker/normalize";
import { nommeLaVille, parleDuFait } from "../worldgen/nouvelles";
import type { ParoleDIci } from "../worldgen/paroleEnVille";
import { biaisDeLaVoix, type Biais, type InteretDuFait, type SujetInterdit, type Voix } from "../worldgen/voix";
import { BRUITS_MAX, type Bruit, type Bruits, type GenreDeSujet } from "./bruitsEtat";
import { graviteDe, type FaitProche } from "./tamisDuPresent";
import { etapesDesHeures } from "../worldgen/nouvelles";
import { deriveSeed } from "../worldgen/seed";
import { phraseDuBruit, phraseDuDementi, PHRASE_DU_BRUIT_ETOUFFE } from "../../i18n/bruitsFr";

/**
 * V4-348 (`specs/societes.md` §9.7 et §9.8) — les bruits : ce qu'une personne
 * fait dire, par quelle voix, à quel prix, et ce qui s'ensuit. Le personnage et
 * les PNJ passent par `lancerUnBruit`. Le moteur sait toujours s'il est vrai :
 * il ne l'est que s'il redit un fait que le moteur tient. Aucun texte de modèle
 * n'en crée ni n'en change un. Module PUR ; les dés viennent du serveur.
 */

export * from "./bruitsEtat";

export const bruitsVides = (semaine: number): Bruits => ({ liste: [], semaine });

// ——— Ce que dit la personne qui joue ——————————————————————————————————————————

export const GESTES_DE_LA_PAROLE = ["deny", "silence", "placard", "preach", "pay", "write", "spread"] as const;
export type GesteDeLaParole = (typeof GESTES_DE_LA_PAROLE)[number];
const PAYEES = "(?:crieu(?:r|se)s?|barde?s?|menestrels?|trouveres?|conteu(?:r|se)s?|colporteu(?:r|se)s?|troupes?|comedien(?:ne)?s?|saltimbanques?)";
const GESTES: Readonly<Record<GesteDeLaParole, RegExp>> = {
  deny: /\bje (?:demens|fais dementir|retablis la verite)\b|\bje (?:veux|vais|cherche a|tente de) (?:faire )?dementir\b/,
  silence: /\bj(?:e (?:les? |la )?|')(?:paie|paye|soudoie|achete|menace|intimide|fais taire|fais pression)\b[^.?!]*\b(?:taise|taisent|taire|silence|tienne sa langue|bruits?|rumeurs?)\b|\bj'etouffe\b[^.?!]*\b(?:bruits?|rumeurs?)\b/,
  placard: /\bje placarde\b|\bj'affiche\b|\bje (?:colle|cloue|pose|ecris|fais ecrire)\b[^.?!]*\b(?:placards?|affiches?|libelles?|murs?)\b/,
  preach: /\bje (?:preche|fais precher)\b|\bje (?:demande|convaincs|persuade|prie)\b[^.?!]*\bprecher\b/,
  pay: new RegExp(`\\bj(?:e |')(?:paie|paye|engage|charge|embauche|loue)\\b[^.?!]*\\b${PAYEES}\\b`),
  write: /\bj'(?:ecris|envoie)\b[^.?!]*\b(?:lettre|a|aux?)\b/,
  spread: /\bje (?:fais courir|lance|repands|seme|fais circuler|propage|glisse)\b[^.?!]*\b(?:bruits?|rumeurs?)\b|\bje (?:raconte|dis|repete) partout\b/,
};

export interface ParoleLancee {
  geste: GesteDeLaParole;
  /** Ce qu'il fait dire, tel qu'il l'a écrit ; `null` : il ne l'a pas dit. */
  dit: string | null;
}

/** Le geste que la phrase annonce, et ce qu'elle fait dire ; `null` : elle parle d'autre chose. */
export function lireLaParole(phrase: string): ParoleLancee | null {
  // Ce qu'il fait dire ne compte pas dans la lecture du geste : « le bruit que le seigneur fait taire… ».
  const m = /(?:\s(?:que\s+|qu['’]\s*)|\s*:\s*)[«"“]?\s*([^]+)$/u.exec(phrase);
  const avant = normalizeForMatching(m && m.index > 0 ? phrase.slice(0, m.index) : phrase).replace(/[’`]/g, "'");
  const tout = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (/\?\s*$/.test(phrase) || /\bje ne \w+(?: \w+)? (?:pas|rien|aucun)\b/.test(avant)) return null;
  const geste = GESTES_DE_LA_PAROLE.find((g) => GESTES[g].test(g === "silence" ? tout : avant));
  if (!geste) return null;
  const dit = (m?.[1] ?? "").replace(/[»"”.\s!]+$/u, "").trim();
  // « J'écris à Lise que… » : une lettre sans rien dire dedans n'est pas un bruit.
  if (geste === "write" && dit.length === 0) return null;
  return { geste, dit: dit.length >= 3 && geste !== "silence" ? dit.slice(0, 200) : null };
}

/** Qui l'on paie pour le dire. */
export function voixPayee(phrase: string): "crier" | "pedlars" | "stage" {
  const t = normalizeForMatching(phrase);
  return /\bcrieu(?:r|se)/.test(t) ? "crier" : /\b(?:troupe|comedien|saltimbanque)/.test(t) ? "stage" : "pedlars";
}
/** Menacer se joue au dé ; payer se paie. */
export const menace = (phrase: string): boolean => /\b(?:menace|intimide|fais pression|fais taire)\b/.test(normalizeForMatching(phrase));

// ——— De qui, et en quel sens ——————————————————————————————————————————————————

const POUVOIR = /\b(?:roi|reine|prince|princesse|duc|duchesse|comte|comtesse|baron|baronne|seigneurs?|dame du lieu|souverain\w*|regente?|couronne|conseil|pouvoir|gouvern\w*|gardes?|guet|juges?|impots?|collecteurs?)\b/;
const FOI = /\b(?:pretres?|pretresses?|temples?|eglises?|clerges?|fois?|dieux|deesses?|cultes?|moines?)\b/;
const GUILDE = /\b(?:guildes?|corporations?|metiers?|artisan(?:e|s|es)?|forgeron(?:ne)?s?|marchand(?:e|s|es)?|boulang\w+|tisserand\w*|maitres?)\b/;
/** Ce qu'une phrase sur le pouvoir touche en plus de lui, parmi les six sujets qu'on tait. */
const SUJETS: readonly (readonly [SujetInterdit, RegExp])[] = [
  ["defeat", /\b(?:defaites?|deroutes?|perdu la (?:guerre|bataille)|armee (?:est )?(?:detruite|battue))\b/],
  ["famine", /\b(?:famines?|disettes?|greniers?|affam\w+|manqu\w+ de (?:pain|grain))\b/],
  ["succession", /\b(?:heritiers?|heritieres?|successions?|usurp\w+|batards?|batardes?|trone)\b/],
];
const FLATTE = /\b(?:genereu\w+|justes?|braves?|courageu\w+|honnetes?|sauve\w*|protege\w*|nourri\w*|bon|bonne|bons|bonnes|sages?|heros|heroine|benie?|meilleure?s?|excellente?s?|solides?)\b/;
const NEGATION = /\b(?:ne|n'\w+|pas|jamais|rien|aucune?|sans)\b/;

export interface SujetLu {
  genre: GenreDeSujet;
  id: string | null;
  nom: string;
}

/** De qui parle la phrase : une personne du wiki que l'on nomme, sinon le pouvoir, la foi, les métiers ; sinon de personne. */
export function sujetDuBruit(dit: string, p: { connus: readonly { id: string; nom: string }[]; ville: string }): SujetLu {
  const t = normalizeForMatching(dit);
  const nomme = [...p.connus].filter((x) => x.nom.length >= 3 && ` ${t} `.includes(` ${normalizeForMatching(x.nom)} `)).sort((a, b) => b.nom.length - a.nom.length)[0];
  if (nomme) return { genre: "person", id: nomme.id, nom: nomme.nom.slice(0, 200) };
  if (POUVOIR.test(t) || SUJETS.some(([, re]) => re.test(t))) return { genre: "power", id: null, nom: `le pouvoir de ${p.ville}`.slice(0, 200) };
  if (FOI.test(t)) return { genre: "faith", id: null, nom: `la foi de ${p.ville}`.slice(0, 200) };
  if (GUILDE.test(t)) return { genre: "guild", id: null, nom: `les gens de métier de ${p.ville}`.slice(0, 200) };
  return { genre: "matter", id: null, nom: p.ville.slice(0, 200) };
}

/** Un bruit fait du tort, sauf s'il loue sans détour. */
export const blesseSonSujet = (dit: string): boolean => {
  const t = normalizeForMatching(dit).replace(/[’`]/g, "'");
  return !FLATTE.test(t) || NEGATION.test(t);
};

/** Les noms propres d'une phrase, pour chercher la page de qui l'on nomme : au plus deux. */
export const nomsPropres = (dit: string): string[] => [...new Set((dit.match(/\p{Lu}[\p{L}'’-]+(?:\s+(?:de|du|des|la|le|d['’])?\s*\p{Lu}[\p{L}'’-]+)*/gu) ?? []).filter((m) => m.length >= 3))].slice(0, 2);

/** Le sujet interdit qu'il touche, s'il fait du tort. */
export function sujetTouche(b: Pick<Bruit, "sujet" | "dit" | "blesse">): SujetInterdit | null {
  if (!b.blesse) return null;
  if (b.sujet.genre === "faith") return "faith";
  if (b.sujet.genre !== "power") return null;
  return SUJETS.find(([, re]) => re.test(normalizeForMatching(b.dit)))?.[0] ?? "ruler";
}
export function interetDuBruit(b: Pick<Bruit, "sujet" | "dit" | "blesse">): InteretDuFait {
  const effet = b.blesse ? "wounds" : "serves";
  return { pouvoir: b.sujet.genre === "power" ? effet : "none", foi: b.sujet.genre === "faith" ? effet : "none", sujet: sujetTouche(b) };
}

/** Un fait que le moteur tient : une nouvelle que le personnage a sue, ou ce qui se passe ici. */
export interface FaitTenu {
  key: string;
  /** La ville où cela s'est passé. */
  ville: string;
  /** C'est la ville même où l'on parle : inutile de la nommer. */
  ici: boolean;
}
/** Le moteur le sait-il vrai ? Seulement quand la phrase redit un fait qu'il tient, sans le nier. Tout le reste est inventé (choix maison). */
export const estVrai = (dit: string, faits: readonly FaitTenu[]): boolean => {
  const t = normalizeForMatching(dit).replace(/[’`]/g, "'");
  return !/\b(?:pas|jamais|aucune?)\b/.test(t) && faits.some((f) => parleDuFait(dit, f.key) && (f.ici || nommeLaVille(dit, f.ville)));
};

// ——— Par quelle voix, à quel prix ————————————————————————————————————————————————

export const VOIX_DU_GESTE: Readonly<Record<Exclude<GesteDeLaParole, "pay" | "deny" | "silence">, Voix>> = { spread: "market", placard: "placards", preach: "sermon", write: "letters" };

/** Ce qu'une voix demande, en journées de train de vie modeste (choix maison). Une troupe apprend une pièce ; une feuille ne coûte que l'encre : il écrit la langue qu'on parle ici (V4-345). */
export const JOURNEES_DE_LA_VOIX: Readonly<Record<Voix, number>> = { market: 0, crier: 3, pedlars: 6, stage: 20, sermon: 0, letters: 2, placards: 0 };
/** Se taire coûte plus que parler. */
export const JOURNEES_DU_SILENCE = 10;

/** Pourquoi une voix ne le dira pas : elle n'existe pas ici, ou il blesse qui la tient. */
export function refusDeLaVoix(parole: ParoleDIci, voix: Voix, i: InteretDuFait): "absent" | "wounded" | null {
  if (!parole.voix.some((v) => v.voix === voix)) return "absent";
  // Le crieur parle pour le pouvoir, la troupe joue par sa permission ; le prêche, pour sa foi.
  if ((voix === "crier" || (voix === "stage" && parole.regime.proclamation === "official_story")) && i.pouvoir === "wounds") return "wounded";
  if (voix === "crier" && parole.regime.proclamation === "none") return "absent";
  return voix === "sermon" && i.foi === "wounds" ? "wounded" : null;
}

/** Le biais que le bruit prend en route : celui de qui paie est neutre, on dit ce qu'il a demandé. */
export const biaisDuBruit = (parole: ParoleDIci, voix: Voix, i: InteretDuFait): Biais => {
  const b = biaisDeLaVoix(voix, i, { regime: parole.regime, interdits: parole.interdits, foiLesee: parole.foiLesee, confiance: true, payeur: "plain" });
  // Un placard ou un prêche ne prend le pouvoir à partie que si le bruit en parle.
  return b === "silent" || (b !== "pious" && i.pouvoir === "none" && i.foi === "none") ? "plain" : b;
};

// ——— Les jets ———————————————————————————————————————————————————————————————————

const DD_MIN = 8;
const DD_MAX = 25;
const borner = (x: number): number => Math.min(DD_MAX, Math.max(DD_MIN, Math.round(x)));
export type BruitLu = Pick<Bruit, "sujet" | "dit" | "blesse" | "vrai">;

/** D'après ce que les gens croient déjà : on ne médit pas sans peine de qui l'on estime. `legitimite` : de −100 à 100. */
function estimeDuSujet(sujet: SujetLu, legitimite: number): number {
  if (sujet.genre === "power") return legitimite / 20;
  return sujet.genre === "matter" ? 0 : sujet.genre === "person" ? 2 : 4;
}
/** Le DD pour qu'un bruit prenne au marché, ou pour qu'une personne qui prêche le reprenne. */
export function ddDuBruit(b: BruitLu, p: { legitimite: number; dejaDit: boolean; preche?: boolean }): number {
  const estime = estimeDuSujet(b.sujet, p.legitimite);
  return borner(12 + (b.blesse ? estime : -estime) - (b.vrai ? 4 : 0) - (p.dejaDit ? 2 : 0) + (p.preche ? 2 : 0));
}
/** On dément mal ce qui est vrai, et ce qui a pris de la force. */
export const ddDuDementi = (b: Pick<Bruit, "vrai" | "force">): number => 12 + (b.vrai ? 5 : 0) + (b.force === 2 ? 3 : 0);
export const DD_DE_LA_MENACE = 13;

// ——— Lancer, démentir, faire taire ——————————————————————————————————————————————

const HEURES_D_UN_BRUIT = 24 * 7 * 12;
const vivant = (b: Bruit, heure: number): boolean => heure - b.heure < HEURES_D_UN_BRUIT;

/** Un bruit naît : la même fonction pour le personnage et pour un PNJ. Les plus vieux s'oublient. */
export function lancerUnBruit(bruits: Bruits, b: Omit<Bruit, "id" | "force" | "indices">): { bruits: Bruits; bruit: Bruit } {
  const bruit: Bruit = { ...b, id: `b${b.heure}-${deriveSeed(0, "bruit", b.par, b.dit, b.cityId, b.heure).toString(36)}`, force: 1, indices: 0 };
  return { bruit, bruits: { ...bruits, liste: [...bruits.liste.filter((x) => vivant(x, b.heure) && x.id !== bruit.id), bruit].slice(-BRUITS_MAX) } };
}
export const remplacer = (bruits: Bruits, b: Bruit): Bruits => ({ ...bruits, liste: bruits.liste.map((x) => (x.id === b.id ? b : x)) });

/** Les heures de route jusqu'à la ville où l'on est ; `undefined` : la carte ne le dit pas. */
export type Route = (cityId: string) => number | null | undefined;
/** Hors de la carte, un bruit met un mois. */
const HEURES_SANS_CARTE = 24 * 30;
/** Depuis combien d'heures il court ici ; `null` : il n'y est pas arrivé, ou n'y viendra pas. */
export function courtIci(b: Bruit, p: { cityId: string; heure: number; route: Route }): number | null {
  if (b.vers !== undefined && b.vers !== p.cityId) return null;
  if (!vivant(b, p.heure)) return null;
  const route = b.cityId === p.cityId ? 0 : p.route(b.cityId);
  if (route === null) return null;
  const depuis = p.heure - b.heure - (route ?? HEURES_SANS_CARTE);
  return depuis < 0 ? null : depuis;
}
const seDit = (b: Bruit): boolean => b.etouffe === undefined && b.dementi?.tenu !== true;

/** Le bruit d'ici dont parle la phrase : celui qui partage le plus de mots avec elle ; sinon celui qui touche le personnage ; sinon le dernier. */
export function bruitVise(bruits: Bruits | undefined, phrase: string, p: { cityId: string; heure: number; route: Route; pcEntityId: string }): Bruit | null {
  const mots = new Set(normalizeForMatching(phrase).split(/[^a-z0-9]+/).filter((m) => m.length >= 4));
  const note = (b: Bruit): number => 2 * normalizeForMatching(`${b.dit} ${b.sujet.nom}`).split(/[^a-z0-9]+/).filter((m) => mots.has(m)).length + (b.sujet.id === p.pcEntityId ? 1 : 0);
  return (bruits?.liste ?? []).filter((b) => seDit(b) && courtIci(b, p) !== null).reduce<Bruit | null>((m, b) => (m === null || note(b) >= note(m) ? b : m), null);
}
export const dementir = (b: Bruit, p: { jour: number; par: "pc" | "target"; tenu: boolean }): Bruit => ({ ...b, dementi: p });
export const etouffer = (b: Bruit, jour: number): Bruit => ({ ...b, etouffe: jour });
export const parleDeja = (bruits: Bruits | undefined, sujet: SujetLu, p: { cityId: string; heure: number }): boolean =>
  (bruits?.liste ?? []).some((b) => b.cityId === p.cityId && b.sujet.genre === sujet.genre && b.sujet.id === sujet.id && sujet.genre !== "matter" && vivant(b, p.heure));

// ——— Les semaines qui passent ————————————————————————————————————————————————————

/** Ce que sait celui qu'on a payé, ce qu'on a vu d'une main qui colle : chaque voix cache plus ou moins qui parle. */
const DISCRETION: Readonly<Record<Voix, number>> = { sermon: 13, crier: 13, stage: 14, pedlars: 15, placards: 16, market: 17, letters: 19 };
/** Ce que chacun peut mettre à chercher, ou à faire démentir. */
const MOYENS: Readonly<Record<GenreDeSujet, number>> = { power: 4, faith: 3, guild: 2, person: 1, matter: 0 };
/** La cible fait démentir au bout d'une semaine, le temps d'entendre et de payer. */
const JOURS_AVANT_LE_DEMENTI = 7;
const JOURS_AVANT_L_ENQUETE = 3;
/** Un bruit étouffé s'échappe : une chance sur cinq par semaine. */
const FUITE = 17;
/** On ne rejoue pas plus d'une saison d'absence. */
const SEMAINES_MAX = 13;

export type SuiteDuBruit = { quoi: "leaked" | "denied" | "found_out"; bruit: Bruit };

/** Une semaine et plus : le bruit étouffé qui s'échappe, le démenti de la cible, l'enquête sur l'auteur. `d20` : le dé du serveur. */
export function vivreLesBruits(bruits: Bruits, p: { semaine: number; d20: () => number }): { bruits: Bruits; suites: SuiteDuBruit[] } {
  const depuis = Math.max(bruits.semaine, p.semaine - SEMAINES_MAX);
  if (p.semaine <= depuis) return { bruits, suites: [] };
  const suites: SuiteDuBruit[] = [];
  let liste = bruits.liste;
  for (let s = depuis + 1; s <= p.semaine; s++) {
    const jour = s * 7;
    liste = liste.flatMap((avant): Bruit[] => {
      let b = avant;
      const age = jour - Math.floor(b.heure / 24);
      if (!vivant(b, jour * 24)) return [];
      if (age < 0) return [b];
      if (b.etouffe !== undefined && jour > b.etouffe && p.d20() >= FUITE) {
        const { etouffe: _e, ...reste } = b;
        void _e;
        b = { ...reste, force: 2 };
        suites.push({ quoi: "leaked", bruit: b });
      }
      const vise = b.sujet.genre !== "matter" && b.blesse;
      if (vise && !b.dementi && b.etouffe === undefined && b.sujet.id !== b.auteur.id && b.par === "pc" && age >= JOURS_AVANT_LE_DEMENTI) {
        b = dementir(b, { jour, par: "target", tenu: p.d20() + 2 * MOYENS[b.sujet.genre] >= ddDuDementi(b) });
        suites.push({ quoi: "denied", bruit: b });
      }
      if (vise && b.par === "pc" && b.decouvert === undefined && age >= JOURS_AVANT_L_ENQUETE && p.d20() + MOYENS[b.sujet.genre] >= DISCRETION[b.voix]) {
        b = b.indices === 0 ? { ...b, indices: 1 } : { ...b, indices: 2, decouvert: jour };
        if (b.decouvert !== undefined) suites.push({ quoi: "found_out", bruit: b });
      }
      return [b];
    });
  }
  return { bruits: { ...bruits, liste, semaine: p.semaine }, suites };
}

/** Ce qu'il pèse sur l'histoire, une fois qu'il a tenu une semaine sans démenti ; `null` : rien. */
export function poidsDuBruit(b: Bruit, contestee: boolean): { genre: "contest_helped" | "contest_broken"; force: number } | { genre: "choc_de_regime"; agregat: "stability" | "prosperity"; force: number } | null {
  if (b.siteId === null || b.vers !== undefined || b.etouffe !== undefined || b.dementi?.tenu || b.sujet.genre === "person" || b.sujet.genre === "matter") return null;
  if (contestee && b.sujet.genre !== "guild") return { genre: b.blesse ? "contest_helped" : "contest_broken", force: 0.5 * b.force };
  return { genre: "choc_de_regime", agregat: b.sujet.genre === "guild" ? "prosperity" : "stability", force: (b.blesse ? -4 : 4) * b.force };
}

// ——— Ce qui s'en dit ici ————————————————————————————————————————————————————————

/** Les bruits qui courent dans cette ville, leurs démentis et ceux qu'on a voulu étouffer, parmi les faits de la semaine. */
export function faitsDesBruits(bruits: Bruits | undefined, p: { cityId: string; jour: number; heure: number; route: Route; parole: ParoleDIci }): FaitProche[] {
  return (bruits?.liste ?? []).flatMap((b): FaitProche[] => {
    const depuis = courtIci(b, p);
    if (depuis === null || b.etouffe !== undefined) return [];
    const arrive = p.jour - Math.floor(depuis / 24);
    const loin = b.cityId !== p.cityId;
    const commun = { villeId: p.cityId, genre: "bruit", gravite: b.force * graviteDe("bruit"), sauts: loin ? etapesDesHeures((p.heure - b.heure) - depuis) : 0, ...(loin ? { ailleurs: true, origine: b.cityId } : {}), ...(b.par === "pc" ? { deLui: true } : {}), sujets: [`bruit:${b.id}`] };
    const voix: Voix = loin && b.voix !== "letters" ? "pedlars" : b.voix;
    const faits: FaitProche[] = [
      {
        ...commun,
        // Un bruit qui s'échappe se redit : ce n'est plus le même fait.
        id: `bruit:${b.id}:${b.force}`,
        jour: arrive,
        voix,
        phrase: (b.force === 2 ? PHRASE_DU_BRUIT_ETOUFFE : (x: string) => x)(phraseDuBruit(b, { voix, biais: biaisDuBruit(p.parole, voix, interetDuBruit(b)), loin })).slice(0, 300),
      },
    ];
    // Un démenti part du même endroit : il met la même route.
    const route = p.heure - b.heure - depuis;
    if (b.dementi && p.heure - b.dementi.jour * 24 >= route) faits.push({ ...commun, id: `dementi:${b.id}`, jour: Math.min(p.jour, b.dementi.jour + Math.ceil(route / 24)), voix, phrase: phraseDuDementi(b, { tenu: b.dementi.tenu, par: b.dementi.par }).slice(0, 300) });
    return faits;
  });
}
