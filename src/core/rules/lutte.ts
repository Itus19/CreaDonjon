import { normalizeForMatching } from "../linker/normalize";
import { premiereTournure } from "./actionsCommunes";
import type { ButDeCombat } from "./combatMinds";
import { profilDEtats, nePeutRienFaire } from "./etats";

/**
 * V4-68 — la LUTTE des règles 2024 (SRD 5.2.1, Frappe à mains nues) : empoigner,
 * pousser, s'échapper, se relever, lâcher prise. Pour le personnage comme
 * pour les PNJ (`docs/CAP.md` §2 ter). Fonctions PURES : les dés viennent du
 * serveur (règle 8), le service applique les états et les places.
 *
 * - Empoigner ou pousser : la cible, d'une taille au plus au-dessus, fait une
 *   sauvegarde de Force ou de Dextérité (à son choix : le moteur prend la
 *   meilleure) contre 8 + Force + maîtrise. Empoigner demande une main libre.
 *   Ratée : Empoignée (avec sa source), ou poussée de 1,5 m, ou À terre.
 *   Le geste remplace une attaque de l'action Attaquer.
 * - S'échapper : une action, un test d'Athlétisme ou d'Acrobaties contre le même DD.
 * - Se relever : la moitié de la Vitesse (impossible à Vitesse 0).
 * - Traîner : l'agrippeur déplace la cible à demi-vitesse, sauf une cible
 *   Très petite ou de deux tailles au moins plus petite.
 *
 * L'état Empoigné lui-même (Vitesse 0, désavantage contre les autres que sa
 * source) est écrit en briques dans `etats.ts` (V4-105).
 */

export const TAILLES = ["tiny", "small", "medium", "large", "huge", "gargantuan"] as const;
export type Taille = (typeof TAILLES)[number];

/** La taille d'un personnage dont la fiche ne la dit pas : Moyenne (les espèces du SRD sont Petites ou Moyennes). */
export const TAILLE_PJ_PAR_DEFAUT: Taille = "medium";

const MOTS_DE_TAILLE: readonly [RegExp, Taille][] = [
  [/\b(tiny|tres petite?|tp)\b/, "tiny"],
  [/\b(gargantuan|gargantuesque|gig)\b/, "gargantuan"],
  [/\b(huge|tres grande?|tg)\b/, "huge"],
  [/\b(small|petite?|p)\b/, "small"],
  [/\b(medium|moyenne?|m)\b/, "medium"],
  [/\b(large|grande?|g)\b/, "large"],
];

/** La taille lue sur une fiche (« Medium », « Très petite », « TG », « Medium or Small » : la première nommée). */
export function tailleDe(texte: string | null | undefined): Taille | null {
  if (!texte) return null;
  const t = normalizeForMatching(texte);
  let mieux: { taille: Taille; i: number } | null = null;
  for (const [re, taille] of MOTS_DE_TAILLE) {
    const m = re.exec(t);
    if (m && (!mieux || m.index < mieux.i)) mieux = { taille, i: m.index };
  }
  return mieux?.taille ?? null;
}

const rang = (t: Taille) => TAILLES.indexOf(t);

/** Le DD de l'empoignade, de la poussée et de l'évasion : 8 + modificateur de Force + bonus de maîtrise. */
export function ddDeLutte(p: { forMod: number; maitrise: number }): number {
  return 8 + p.forMod + p.maitrise;
}

/** Le bonus de maîtrise d'une créature d'après son FP (table du SRD) ; 2 quand la fiche n'en a pas. */
export function maitriseDuFp(fp: string | number | null | undefined): number {
  let n: number;
  if (typeof fp === "number") n = fp;
  else if (typeof fp === "string" && fp.trim() !== "") {
    const frac = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(fp);
    n = frac ? Number(frac[1]) / Number(frac[2]) : Number(fp.replace(",", "."));
  } else return 2;
  if (!Number.isFinite(n) || n < 5) return 2;
  return Math.min(9, 2 + Math.floor((n - 1) / 4));
}

/** Le DD de lutte d'une créature d'après sa fiche allégée : 8 + Force (sa valeur) + maîtrise (lue d'après le FP). */
export function ddDeLaFiche(fiche: { abilities: { str: number }; challenge_rating?: string | number | null }): number {
  return ddDeLutte({ forMod: Math.floor((fiche.abilities.str - 10) / 2), maitrise: maitriseDuFp(fiche.challenge_rating) });
}

/** Les types de créature qui ont des mains pour empoigner (les bêtes et les vases empoignent par leurs attaques, V4-104). */
const AVEC_MAINS = /\b(humanoid|humanoide|giant|geant|fiend|fielon|celestial|celeste|fey|fee|undead|mort vivant|construct|artificiel)\b/;

export function aDesMains(typeDeCreature: string | null | undefined): boolean {
  return typeDeCreature ? AVEC_MAINS.test(normalizeForMatching(typeDeCreature)) : false;
}

export type GesteDeLutte = "grapple" | "shove_prone" | "shove_away" | "escape" | "stand" | "release";
export const GESTES_DE_LUTTE: readonly GesteDeLutte[] = ["grapple", "shove_prone", "shove_away", "escape", "stand", "release"];

/** La phrase demande-t-elle un geste de lutte ? Lexique fermé (ADR 0145), le même lecteur que les actions communes. */
export function lireGesteDeLutte(texte: string, lexique: Readonly<Record<GesteDeLutte, readonly string[]>>): { geste: GesteDeLutte; reste: string } | null {
  const lue = premiereTournure(texte, lexique, GESTES_DE_LUTTE);
  return lue ? { geste: lue.cle, reste: lue.reste } : null;
}

/** Les mots qui peuvent suivre « je l'empoigne » sans nommer personne : la prise, la manière. */
const MOTS_DE_PRISE = new Set([
  "a", "au", "aux", "par", "le", "la", "les", "l", "de", "du", "des", "d", "son", "sa", "ses", "un", "une", "et", "pour", "en", "avec", "sur", "contre", "mes", "deux", "mains",
  "bras", "cou", "col", "taille", "gorge", "jambe", "jambes", "epaule", "epaules", "main", "poignet", "poignets", "cheveux", "tunique", "ceinture", "corps", "nuque",
  "fermement", "violemment", "brutalement", "fort", "vite", "rapidement", "lui", "immobiliser", "arreter", "maitriser", "terre", "sol", "arriere", "loin",
  "etreinte", "prise", "croc", "croche", "pied", "coup", "tete", "dos", "ventre", "renverser", "faire", "tomber",
]);

/**
 * Qui est visé : l'ennemi dont un mot (trois lettres ou plus) suit la
 * tournure ; sinon, si rien d'autre n'est nommé (« je l'empoigne par le col »),
 * l'ennemi au contact (`auContact`, son index). Un objet nommé (« je saisis mon
 * épée », « je pousse la porte ») n'est pas une cible : `null`.
 */
export function cibleDeLutte(reste: string, noms: readonly string[], auContact: number | null): number | null {
  const mots = reste.split(/[^a-z0-9]+/).filter((m) => m.length > 0);
  const longs = new Set(mots.filter((m) => m.length >= 3));
  const trouve = noms.findIndex((n) => normalizeForMatching(n).split(/[^a-z0-9]+/).some((m) => m.length >= 3 && longs.has(m)));
  if (trouve !== -1) return trouve;
  if (mots.some((m) => !MOTS_DE_PRISE.has(m))) return null;
  return auContact;
}

/**
 * Peut-on empoigner (une main libre) ou pousser cette cible ? Elle ne doit pas
 * dépasser d'une taille celle de qui la saisit. Une taille inconnue ne bloque pas.
 */
export function empoignadePossible(p: { tailleSoi: Taille; tailleCible: Taille | null; mainLibre: boolean; geste: "grapple" | "shove" }): { ok: true } | { ok: false; raison: "taille" | "main" } {
  if (p.tailleCible !== null && rang(p.tailleCible) > rang(p.tailleSoi) + 1) return { ok: false, raison: "taille" };
  if (p.geste === "grapple" && !p.mainLibre) return { ok: false, raison: "main" };
  return { ok: true };
}

type IssueDeJet = "fail" | "advantage" | "disadvantage" | "normal" | null;

/**
 * Le meilleur de plusieurs jets possibles (Force ou Dextérité pour la
 * sauvegarde ; Athlétisme ou Acrobaties pour s'échapper) : le plus fort
 * bonus, l'avantage comptant environ +5 et le désavantage -5 ; un jet raté
 * d'office (Paralysé) ne se choisit jamais s'il y en a un autre.
 */
export function meilleurJet<K extends string>(options: readonly { cle: K; bonus: number; issue: IssueDeJet }[]): { cle: K; bonus: number; issue: IssueDeJet } {
  const valeur = (o: { bonus: number; issue: IssueDeJet }) => (o.issue === "fail" ? -Infinity : o.bonus + (o.issue === "advantage" ? 5 : o.issue === "disadvantage" ? -5 : 0));
  return [...options].sort((a, b) => valeur(b) - valeur(a))[0]!;
}

/** Se relever coûte la moitié de la Vitesse (règles 2024). */
export function coutPourSeRelever(vitesse: number): number {
  return Math.max(0, vitesse / 2);
}

/** La Vitesse de l'agrippeur qui traîne sa prise : la moitié, sauf une prise Très petite ou de deux tailles au moins plus petite. */
export function vitesseEnTrainant(vitesse: number, tailleSoi: Taille, tailleTraine: Taille | null): number {
  if (tailleTraine !== null && (tailleTraine === "tiny" || rang(tailleTraine) <= rang(tailleSoi) - 2)) return vitesse;
  return vitesse / 2;
}

/**
 * L'empoignade prend-elle fin d'elle-même ? L'agrippeur tombe (0 PV) ou est
 * Neutralisé, ou la prise n'est plus à son contact (poussée, téléportée).
 * `auContact` : `null` quand on ne sait pas (sans plan, entre deux PNJ).
 */
export function empoignadeRompue(p: { sourcePv: number; sourceEtats: readonly string[]; auContact: boolean | null }): boolean {
  if (p.sourcePv <= 0) return true;
  if (nePeutRienFaire(profilDEtats({ conditions: p.sourceEtats.map((key) => ({ key, sourceId: null })) }))) return true;
  return p.auContact === false;
}

/**
 * La lutte dans la liste fermée des tactiques d'un PNJ (ADR 0122) : qui veut
 * ARRÊTER sans tuer (la garde, qui capture) empoigne d'abord, puis jette à
 * terre sa prise (empoignée, elle ne peut se relever) ; ensuite il frappe.
 * Loin, il s'approche d'abord. `null` : pas de lutte, la tactique d'attaque.
 */
export function tactiqueDeLutte(p: {
  but: ButDeCombat;
  peutEmpoigner: boolean;
  zone: "engaged" | "near" | "far";
  cibleEmpoigneeParSoi: boolean;
  cibleATerre: boolean;
}): "grapple" | "shove_prone" | null {
  if (p.but !== "arreter" || !p.peutEmpoigner || p.zone === "far") return null;
  if (!p.cibleEmpoigneeParSoi) return "grapple";
  if (!p.cibleATerre) return "shove_prone";
  return null;
}

/**
 * Un PNJ empoigné se dégage-t-il (son action) plutôt que d'agir ? Oui s'il
 * fuit ou veut survivre (empoigné, il ne peut s'éloigner), s'il vise un autre
 * que son agrippeur (désavantage), ou si sa cible n'est pas à son contact
 * (Vitesse 0, il ne peut l'approcher). Sinon il frappe son agrippeur.
 */
export function doitSeDegager(p: { but: ButDeCombat; fuit: boolean; viseLAgrippeur: boolean; auContactDeSaCible: boolean }): boolean {
  if (p.fuit || p.but === "survivre") return true;
  return !p.viseLAgrippeur || !p.auContactDeSaCible;
}
