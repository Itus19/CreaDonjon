import { SeededRng } from "../dice/rng";
import { chanceDEtrePris } from "../economie/marcheNoir";
import { normalizeForMatching } from "../linker/normalize";
import { PRATIQUES, type Pratique, type PratiqueDef } from "../worldgen/coutumes";
import { DD_DU_DEGRE, plusBas, type DegreDeLOmbre, type Envers, type GenreDInterdit } from "../worldgen/envers";
import type { Delit } from "../worldgen/loi";
import { deriveSeed } from "../worldgen/seed";
import { CRANS_DE_CONFIANCE, MARQUES_MAX, RENCONTRES_MAX, rangDeConfiance, type CranDeConfiance, type Epreuve, type Milieu, type Milieux } from "./milieuxEtat";

/**
 * V4-339 (`specs/societes.md` §6.7 et §6.9) — ce que le personnage fait de
 * l'envers d'une ville : la confiance de chaque milieu qu'il a rencontré, en
 * quatre crans, l'épreuve qu'on lui demande, le risque de chaque visite, et la
 * marque que laisse une trahison.
 *
 * On ne garde que des faits de la partie, dans la scène, pour qu'« Annuler ce
 * tour » les défasse : jamais ce qu'est l'envers lui-même, qui se relit sur la
 * ville (règle 16) et **ne part jamais au client** (règle 5). Module PUR.
 */

export * from "./milieuxEtat";

type Ici = { cityId: string; ban: string };
const memeMilieu = (a: Ici, b: Ici): boolean => a.cityId === b.cityId && a.ban === b.ban;
export const milieuDe = (m: Milieux | undefined, ici: Ici): Milieu | undefined => m?.rencontres.find((x) => memeMilieu(x, ici));
export const milieuxDeLaVille = (m: Milieux | undefined, cityId: string): Milieu[] => (m?.rencontres ?? []).filter((x) => x.cityId === cityId);

/** Un milieu connu, à jour ; le plus anciennement touché s'oublie au-delà de vingt. */
export const avecLeMilieu = (m: Milieux, x: Milieu): Milieux => ({ ...m, rencontres: [...m.rencontres.filter((y) => !memeMilieu(y, x)), x].slice(-RENCONTRES_MAX) });

// ——— La marque de qui a trahi ————————————————————————————————————————————————

/** Sans carte, le bruit d'une trahison met un mois à gagner les autres villes. */
const JOURS_SANS_CARTE = 30;
const ANS_D_UNE_RAFLE = 10;

/**
 * Le milieu d'ici sait-il que le personnage a livré les siens ailleurs ? Sur
 * place, tout de suite ; dans une autre ville où la même chose est interdite,
 * quand la route a porté le mot. `delai` : des heures, `null` si rien n'y
 * parvient, `undefined` si l'on ne connaît pas la route.
 */
export const estMarque = (m: Milieux | undefined, ici: Ici, jour: number, delai: (cityId: string) => number | null | undefined): boolean =>
  (m?.marques ?? []).some((x) => {
    if (x.ban !== ici.ban) return false;
    if (x.cityId === ici.cityId) return true;
    const heures = delai(x.cityId);
    return heures !== null && jour - x.jour >= (heures === undefined ? JOURS_SANS_CARTE : heures / 24);
  });

/** Le degré d'ici, une rafle née de la partie comprise : un cran plus bas pour dix ans. */
export const degreIci = (m: Milieux | undefined, ici: Ici, e: Pick<Envers, "degre">, p: { population: number; jour: number; joursParAn: number }): DegreDeLOmbre =>
  (m?.marques ?? []).some((x) => memeMilieu(x, ici) && p.jour - x.jour < ANS_D_UNE_RAFLE * p.joursParAn) ? plusBas(e.degre, p.population) : e.degre;

// ——— Entrer ———————————————————————————————————————————————————————————————————

/** On ne redescend jamais en rencontrant quelqu'un de plus. */
export function entrer(m: Milieux, p: Ici & { nom: string | null; jour: number; confiance: "outsider" | "introduced"; contact: Milieu["contact"] }): Milieux {
  const deja = milieuDe(m, p);
  if (deja && rangDeConfiance(deja.confiance) >= rangDeConfiance(p.confiance)) return deja.contact || !p.contact ? m : avecLeMilieu(m, { ...deja, contact: p.contact });
  return avecLeMilieu(m, { ...(deja ?? {}), cityId: p.cityId, ban: p.ban, nom: p.nom, confiance: p.confiance, jour: p.jour, contact: p.contact ?? deja?.contact ?? null });
}

const DD_MAX = 25;
const DD_MIN = 8;
/** Le DD d'une recherche ; ce que chacun tait se cherche aussi, en vain, et rien ne le dit. */
export function ddDuMilieu(p: { degre: DegreDeLOmbre; population: number; quelquUnIci: boolean }): number {
  const base = DD_DU_DEGRE[p.degre] ?? DD_MAX;
  return Math.min(DD_MAX, Math.max(DD_MIN, base + (p.population < 1_000 ? 2 : 0) - (p.quelquUnIci ? 4 : 0)));
}
/** Ce qui ne se trouve pas, même avec un bon jet : cela se confie. */
export const seTrouve = (degre: DegreDeLOmbre): boolean => DD_DU_DEGRE[degre] !== null;

/** Ce que le mauvais nom ouvre, et ce que le bon ouvre : on ne se fie pas aux mêmes gens pour un trafic et pour une foi. */
const AFFAIRES: ReadonlySet<GenreDInterdit> = new Set(["goods", "substance", "vice"]);
export const genreDuBan = (ban: string): GenreDInterdit => ban.slice(0, ban.indexOf(":")) as GenreDInterdit;
/** Un trafic, un vice : ce dont vivent ceux qui parlent argot (V4-383). */
export const estUneAffaire = (ban: string): boolean => AFFAIRES.has(genreDuBan(ban));
const cleDuBan = (ban: string): string => ban.slice(ban.indexOf(":") + 1);

/** Une personne sur trois se fie à qui elle ne connaît pas : toujours la même (V4-326). */
const SE_FIE = 3;

export interface QuiDemande {
  marque: boolean;
  /** Le personnage est de ce groupe : de cette foi, de ce peuple, de cet art. */
  enEst: boolean;
  /** Ce que la ville dit de lui ; `null` : rien. */
  humeur: "craint" | "admire" | "meprise" | "partage" | null;
}
/**
 * Cette personne, qui en est, y mène-t-elle le personnage ? Au dernier degré,
 * on ne le confie qu'à qui l'on aime assez, ou aux siens.
 */
export function yMene(q: QuiDemande, elle: { graine: number; estime: boolean }, ici: { ban: string; degre: DegreDeLOmbre }): boolean {
  if (q.marque) return false;
  if (q.enEst || elle.estime) return true;
  if (!seTrouve(ici.degre)) return false;
  const renom = AFFAIRES.has(genreDuBan(ici.ban)) ? q.humeur === "craint" || q.humeur === "meprise" : q.humeur === "admire";
  return renom || deriveSeed(elle.graine, "confiance") % SE_FIE === 0;
}

// ——— L'épreuve ——————————————————————————————————————————————————————————————————

const EPREUVES_DU_TRAFIC: readonly Epreuve[] = ["carry", "pay", "silence"];
const EPREUVES_DES_GENS: readonly Epreuve[] = ["shelter", "carry", "silence"];
/** Ce qu'on demande à qui veut prouver sa foi en payant : le prix d'un beau service, en cuivre. */
const PRIX_DE_L_EPREUVE = [500, 1_000, 2_000] as const;
/** Se taire se prouve avec le temps. */
export const JOURS_DE_SILENCE = 10;
/** Au-delà, on tient la promesse pour rompue. */
export const JOURS_POUR_L_EPREUVE = 30;
/** Entre l'épreuve passée et la pleine confiance. */
export const JOURS_POUR_LA_CONFIANCE = 30;

/** L'acte que ce milieu demande ; il ne change pas si l'on redemande. */
export function epreuveDe(x: Pick<Milieu, "cityId" | "ban" | "jour">, graine: number): { acte: Epreuve; montantCp: number } {
  const rng = new SeededRng(deriveSeed(graine, "epreuve", x.cityId, x.ban, x.jour));
  const liste = AFFAIRES.has(genreDuBan(x.ban)) ? EPREUVES_DU_TRAFIC : EPREUVES_DES_GENS;
  const acte = liste[rng.nextInt(liste.length)]!;
  return { acte, montantCp: acte === "pay" ? PRIX_DE_L_EPREUVE[rng.nextInt(PRIX_DE_L_EPREUVE.length)]! : 0 };
}

const sansEpreuve = ({ epreuve: _e, ...x }: Milieu): Milieu => {
  void _e;
  return x;
};
export const reussirLEpreuve = (x: Milieu, jour: number): Milieu => ({ ...sansEpreuve(x), confiance: "tested", jour });

/** Pourquoi la confiance tombe (§6.7) : une dette ou une promesse rompue, une rafle après une visite, être vu avec la garde. */
export const perdreUnCran = (x: Milieu, jour: number): Milieu => ({ ...sansEpreuve(x), confiance: CRANS_DE_CONFIANCE[Math.max(0, rangDeConfiance(x.confiance) - 1)]!, jour });

export type SuiteDuTemps = { milieu: Milieu; quoi: "silence_kept" | "trusted" | "promise_broken" };
/** Ce que les jours ont fait : un silence tenu, une confiance entière, une promesse oubliée. */
export function murir(m: Milieux, jour: number): { milieux: Milieux; suites: SuiteDuTemps[] } {
  const suites: SuiteDuTemps[] = [];
  const rencontres = m.rencontres.map((x) => {
    let y = x;
    let quoi: SuiteDuTemps["quoi"] | null = null;
    if (x.epreuve?.acte === "silence" && jour - x.epreuve.jour >= JOURS_DE_SILENCE) [y, quoi] = [reussirLEpreuve(x, jour), "silence_kept"];
    else if (x.epreuve && x.epreuve.acte !== "silence" && jour - x.epreuve.jour > JOURS_POUR_L_EPREUVE) [y, quoi] = [perdreUnCran(x, jour), "promise_broken"];
    // Il faut être revenu : la confiance entière demande du temps, et des visites.
    else if (x.confiance === "tested" && jour - x.jour >= JOURS_POUR_LA_CONFIANCE && x.visite !== undefined && x.visite > x.jour) [y, quoi] = [{ ...x, confiance: "trusted", jour }, "trusted"];
    if (quoi) suites.push({ milieu: y, quoi });
    return y;
  });
  return suites.length > 0 ? { milieux: { ...m, rencontres }, suites } : { milieux: m, suites };
}

// ——— Fréquenter, protéger, trahir ———————————————————————————————————————————————

/** Une personne étrangère se remarque ; les siens savent la faire entrer sans bruit (choix maison). */
const VU_SELON_LA_CONFIANCE: Readonly<Record<CranDeConfiance, number>> = { outsider: 1.5, introduced: 1, tested: 0.7, trusted: 0.5 };
export const JOURS_DE_LA_GARDE_PAYEE = 30;

/** La chance d'être pris à une visite : `chanceDEtrePris` généralisée ; nulle là où la garde ferme les yeux. */
export function risqueDeLaVisite(p: { degre: DegreDeLOmbre; pression: number; confiance: CranDeConfiance; couvert: boolean }): number {
  if (p.degre === "open_secret") return 0;
  return Math.min(0.6, chanceDEtrePris({ repression: p.pression, lots: 1 }) * VU_SELON_LA_CONFIANCE[p.confiance] * (p.couvert ? 0.5 : 1));
}
/** Cacher quelqu'un, c'est l'avoir chez soi : deux fois le risque d'une visite. */
export const RISQUE_DE_CACHER = 2;

/** De quoi la garde accuse qui l'on y prend : la peine est celle de la loi du lieu (V4-47). */
export function delitDuBan(ban: string): Delit {
  const cle = cleDuBan(ban);
  switch (genreDuBan(ban)) {
    case "goods":
    case "substance":
    case "vice":
    case "knowledge":
      return "smuggling";
    case "faith":
    case "current":
      return "sacrilege";
    case "magic":
      return "public_magic";
    case "union":
    case "love":
      return "forbidden_union";
    case "custom":
      return cle.startsWith("trade_") || cle === "prevent_birth" || cle === "end_pregnancy" ? "smuggling" : ((PRATIQUES[cle as Pratique] as PratiqueDef | undefined)?.delit ?? "indecency");
    // Couvrir qui la loi cherche : le délit de qui soustrait quelqu'un à la garde.
    case "dissent":
    case "people":
    case "flight":
      return "jailbreak";
  }
}

/** Ce que la garde donne pour un milieu livré, en cuivre : plus elle le poursuit, plus elle paie. */
export const prixDeLaTrahison = (pression: number): number => 100 * Math.round(10 + 40 * pression);

/** Livrer un milieu : on en sort, et la marque reste. */
export const trahir = (m: Milieux, ici: Ici, jour: number): Milieux => ({
  ...m,
  rencontres: m.rencontres.filter((x) => !memeMilieu(x, ici)),
  marques: [...m.marques.filter((x) => !memeMilieu(x, ici)), { cityId: ici.cityId, ban: ici.ban, jour }].slice(-MARQUES_MAX),
});

// ——— La phrase —————————————————————————————————————————————————————————————————

const texteDe = (phrase: string) => normalizeForMatching(phrase).replace(/[’`]/g, "'");
const EN_CACHETTE = /\b(cache(?:e|s|es)?|en cachette|interdit(?:e|s|es)?|secret(?:s)?|secrete(?:s)?|clandestin(?:e|s|es)?|pourchasse(?:e|s|es)?|persecute(?:e|s|es)?|proscrit(?:e|s|es)?)\b/;

/** Comment on nomme chaque interdit ; un mot trop courant ne vaut que si la phrase dit qu'on se cache. */
const MOTS: readonly { ban: RegExp; mot: RegExp; discret?: true }[] = [
  { ban: /^substance:/, mot: /\b(fumeries?|opium|drogues?|revendeu(?:r|se)s?)\b/ },
  { ban: /^vice:gambling$/, mot: /\b(tripots?|(?:maisons?|salles?|cercles?|tables?) de jeux?|parieu(?:r|se)s?)\b/ },
  { ban: /^vice:brothels$/, mot: /\b(maisons? (?:closes?|de passe)|bordels?|lupanars?)\b/ },
  { ban: /^vice:pits$/, mot: /\b(fosses? (?:de|a|aux) combats?|combats? (?:clandestins?|a mains nues))\b/ },
  { ban: /^magic:/, mot: /\b(mages?|magicien(?:ne)?s?|sorci(?:er|ere)s?|arcanistes?|grimoires?|magie)\b/, discret: true },
  { ban: /^love:/, mot: /\b(amours?|amants?|amantes?|aiment)\b/, discret: true },
  { ban: /^union:/, mot: /\b(unions?|mariages?|noces|marie(?:r|nt))\b/, discret: true },
  { ban: /^dissent:/, mot: /\b(resistance|resistants?|opposants?|opposantes?|opposition|conjures?|conspirat\w+|dissident(?:e|s|es)?|insurges?)\b/ },
  { ban: /^flight:/, mot: /\b(fugitifs?|fugitives?|passeu(?:r|se)s?|en fuite|evade(?:e|s|es)?|filieres?)\b/ },
  { ban: /^(?:faith|current):/, mot: /\b(cultes?|fois?|fideles|croyants?|rites?)\b/, discret: true },
  { ban: /^people:/, mot: /\b(peuples?|minorite|communaute)\b/, discret: true },
  { ban: /^custom:(?:prevent_birth|end_pregnancy)$/, mot: /\b(guerisseu(?:r|se)s?|sages?-femmes?|herboristes?|remedes?|faiseuses? d'anges?)\b/, discret: true },
  { ban: /^custom:extra_child$/, mot: /\b(enfants? caches?|enfants? de trop|berceaux? caches?)\b/, discret: true },
  { ban: /^custom:(?:entrust|abandon)_child$/, mot: /\b(nourrices?|enfants? (?:trouve|abandonne|confie|laisse)s?|orphelin\w*)\b/, discret: true },
  { ban: /^goods:|^custom:trade_/, mot: /\b(contreband\w*|marche (?:noir|clandestin)|sous le manteau)\b/ },
];

/** L'interdit que la phrase nomme, parmi ceux de la ville ; `null` : aucun. Une foi ou un peuple se nomme aussi par son nom. */
export function banNomme(phrase: string, bans: readonly { ban: string; nom: string | null }[]): string | null {
  const t = texteDe(phrase);
  const parNom = bans.find((b) => b.nom !== null && t.includes(texteDe(b.nom)));
  if (parNom) return parNom.ban;
  const discret = EN_CACHETTE.test(t);
  return bans.find((b) => MOTS.some((m) => m.ban.test(b.ban) && m.mot.test(t) && (!m.discret || discret)))?.ban ?? null;
}

const CHERCHER = /\b(cherch\w*|trouv\w*|enquet\w*|me renseign\w*|fouin\w*|ou (?:sont|se cach\w*|trouver)|piste)\b/;
const PARLER = /\b(demand\w*|interrog\w*|renseign\w*|questionn\w*|parl\w*|offre un verre|paie un verre)\b/;
/** « Je cherche les opposants » : par quelle compétence ; `null` : la phrase ne cherche rien. */
export function chercheUnMilieu(phrase: string): "investigation" | "persuasion" | null {
  const t = texteDe(phrase);
  return CHERCHER.test(t) ? (PARLER.test(t) ? "persuasion" : "investigation") : null;
}

export const GESTES_DU_MILIEU = ["betray", "bribe", "lie", "shelter", "prove", "carry", "pay", "introduce", "visit"] as const;
export type GesteDuMilieu = (typeof GESTES_DU_MILIEU)[number];
const GESTES: Readonly<Record<GesteDuMilieu, RegExp>> = {
  // Livrer quelqu'un passe avant tout le reste : « je livre » seul porte un paquet.
  betray: /\bje (?:les? |la |l')?(?:denonce|trahis|vends?)\b[^.?!]*|\bje (?:les? |la )?livre\b[^.?!]*\b(?:a la|aux?) (?:garde|gardes|guet|autorites|juges?)\b|\bje donne\b[^.?!]*\bnoms?\b[^.?!]*\b(?:garde|gardes|guet|autorites)\b/,
  bribe: /\bje (?:paie|paye|soudoie|graisse|achete)\b[^.?!]*\b(?:garde|gardes|guet|sergents?|patrouille)\b/,
  lie: /\bje (?:mens|raconte des histoires|detourne)\b[^.?!]*\b(?:garde|gardes|guet|patrouille)\b/,
  shelter: /\bje (?:les? |la |l'|leur )?(?:cache|abrite|heberge|planque|donne asile|donne refuge)\b/,
  prove: /\b(?:gagner|meriter|prouver)\b[^.?!]*\b(?:confiance|loyaute|bonne foi)\b|\bfaire mes preuves\b|\b(?:etre|devenir) des (?:votres|leurs)\b|\bque (?:dois|puis)-je faire pour\b/,
  carry: /\bje (?:porte|livre|remets|transporte|depose)\b[^.?!]*\b(?:paquet|colis|message|lettre|pli|sac|commission)\b/,
  pay: /\bje (?:paie|paye|verse|donne)\b[^.?!]*\b(?:part|somme|du|epreuve|qu'on (?:me )?demande|pieces?)\b/,
  introduce: /\b(?:presente|mene|conduis|emmene|introduis|recommande)(?:z)?[- ]moi\b|\bme (?:presenter|mener|conduire|introduire|recommander|faire entrer)\b/,
  visit: /\bje (?:vais|retourne|me rends|rejoins|retrouve|frequente|passe|assiste|participe)\b/,
};
export function gesteDuMilieu(phrase: string): GesteDuMilieu | null {
  const t = texteDe(phrase);
  return GESTES_DU_MILIEU.find((g) => GESTES[g].test(t)) ?? null;
}
