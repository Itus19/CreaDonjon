import { enTeteDePhrase, mots, normaliser, OUVERTURES } from "../ai/histoireProse";
import { jetonsEstimes } from "../ai/cransDuRecit";
import { nettoyerRecit } from "../ai/conteuse";
import { fenceUntrustedData } from "../ai/promptSafety";
import type { RegistreDuRecit } from "../campaigns/recit";
import { LEXIQUE } from "@/src/i18n/plume/lexiqueFr";
import { TOURNURES, TOURNURES_DE_L_INTIME, TOURNURES_DU_COMBAT, TOURNURES_DU_PERSONNAGE, TOURNURES_DU_TEMPS_LONG } from "@/src/i18n/plume";
import { CASE } from "./grammaire";

/**
 * V4-317 (specs/plume-du-moteur.md §11) — Un modèle minuscule récrit le texte
 * de la plume, et un garde compare les deux.
 *
 * Le modèle n'a rien à inventer : il lit un texte fini et l'écrit autrement. Le
 * garde n'essaie pas de comprendre ce qu'il rend ; il vérifie ce qui se compte
 * (les noms, les nombres, les paroles, la longueur, à qui l'on parle). Au
 * moindre doute il refuse, et le texte de la plume, déjà à l'écran, y reste.
 * Le texte accepté s'affiche ; le moteur ne le relit jamais (ADR 0148).
 *
 * Ce qu'il ne voit pas : un sens retourné avec les mêmes noms et les mêmes
 * nombres. C'est pourquoi les faits restent lisibles sous le récit.
 *
 * Module PUR.
 */

const TON: Record<RegistreDuRecit, string> = {
  sobre: "Le ton est sobre.",
  apre: "Le ton est âpre et direct.",
  soutenu: "Le ton est soutenu.",
};

/** Courte et stable, pour qu'un serveur local réutilise ce qu'il a déjà lu : seul le ton y change, et il est réglé par la partie. */
export function consigneDeReformulation(registre: RegistreDuRecit): string {
  return [
    "Tu récris un passage de récit en français, pour qu'il se lise d'un trait.",
    "Dis exactement la même chose, dans le même ordre, au présent, avec à peu près la même longueur.",
    "Garde chaque nom et chaque nombre tels quels. N'ajoute personne, aucun nom, aucun objet, aucun événement.",
    "Ce qui est entre « » est une parole : recopie-la mot pour mot.",
    "Garde la même façon de s'adresser au personnage.",
    TON[registre],
    "Réponds par le passage récrit, seul, sans titre ni explication.",
  ].join("\n");
}

/** Ce qui part au modèle : la consigne, puis le texte de la plume, encadré comme une donnée (règle 10). */
export function demandeDeReformulation(texte: string, registre: RegistreDuRecit): { messages: { role: "system" | "user"; content: string }[]; jetonsMax: number } {
  return {
    messages: [
      { role: "system", content: consigneDeReformulation(registre) },
      { role: "user", content: fenceUntrustedData("recit-a-recrire", texte) },
    ],
    // Un garde-fou contre une sortie qui s'emballe ; la longueur, elle, est jugée par le garde.
    jetonsMax: jetonsEstimes(texte) * 2 + 100,
  };
}

export type MotifDeRefus = "vide" | "nom_perdu" | "nom_ajoute" | "nombre" | "parole" | "longueur" | "adresse" | "langue";
export type Reformulation = { ok: true; texte: string } | { ok: false; motif: MotifDeRefus; detail?: string };

/** Sous ce seuil de mots, un texte n'a rien à gagner à être récrit : « Rien d'autre. » */
const MOTS_MIN = 8;
export const vautDEtreReformule = (texte: string): boolean => mots(horsParoles(texte)).length >= MOTS_MIN;

const PAROLE = /«([^«»]*)»/gu;
const horsParoles = (texte: string) => texte.replace(PAROLE, " ");
const parolesDe = (texte: string) => [...texte.matchAll(PAROLE)].map((m) => m[1]!.trim());

/** Les mots que la plume emploie d'elle-même : en tête de phrase, leur majuscule n'en fait pas un nom. */
let ordinaires: ReadonlySet<string> | null = null;
function motsOrdinaires(): ReadonlySet<string> {
  if (ordinaires) return ordinaires;
  const vus = new Set([...OUVERTURES, ...LIAISONS, ...NOMBRES.keys()]);
  for (const lots of [TOURNURES, TOURNURES_DU_PERSONNAGE, TOURNURES_DU_COMBAT, TOURNURES_DU_TEMPS_LONG, TOURNURES_DE_L_INTIME]) {
    for (const lot of lots) for (const t of lot.textes) for (const { mot } of mots(t.replace(CASE, " "))) vus.add(normaliser(mot));
  }
  for (const liste of Object.values(LEXIQUE)) for (const mot of Object.keys(liste)) vus.add(normaliser(mot));
  return (ordinaires = vus);
}
/** Ce qu'un modèle met volontiers en tête de phrase, et que la plume n'écrit pas forcément. */
const LIAISONS = [
  "autour", "cependant", "certains", "certaines", "dehors", "dedans", "derriere", "devant", "deja", "encore", "finalement", "ici", "maintenant", "malgre", "non", "oui", "parfois", "partout", "pourtant", "plusieurs", "beaucoup", "puisque", "alentour", "tous", "toutes", "celui", "ceux", "celles", "parmi", "presque", "jusque",
  "quelques", "quelqu", "quelque", "sans", "si", "soudain", "toujours", "voici", "voila", "ca", "comme", "car", "chacun", "chacune", "tandis", "aussitot", "lentement", "doucement", "brusquement", "seul", "seule",
];

interface MotAMajuscule {
  mot: string;
  cle: string;
  enTete: boolean;
}
function majuscules(texte: string): MotAMajuscule[] {
  return mots(texte).flatMap(({ mot, index }) => (/^\p{Lu}/u.test(mot) ? [{ mot, cle: normaliser(mot), enTete: enTeteDePhrase(texte, index) }] : []));
}

/** Les noms du texte de la plume : une majuscule en pleine phrase, ou en tête quand la plume n'emploie pas ce mot. */
export function nomsDe(texte: string): Map<string, string> {
  return new Map(majuscules(texte).flatMap((m) => (m.enTete && motsOrdinaires().has(m.cle) ? [] : [[m.cle, m.mot] as const])));
}

/** « Un » et « une » n'y sont pas : ce sont presque toujours des articles. */
const NOMBRES = new Map(
  ["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"]
    .map((mot, i): [string, string] => [mot, String(i + 2)])
    .concat([["vingt", "20"], ["trente", "30"], ["quarante", "40"], ["cinquante", "50"], ["soixante", "60"], ["cent", "100"], ["mille", "1000"], ["minuit", "minuit"], ["midi", "midi"]])
);

/** Les nombres d'un texte, en chiffres ou en lettres, chacun une fois. Un nombre composé (« vingt-trois ») se compare tel qu'il est écrit. */
export function nombresDe(texte: string): Set<string> {
  const chiffres = [...texte.matchAll(/\d+/g)].map((m) => m[0].replace(/^0+(?=\d)/, ""));
  const lettres = mots(texte).flatMap(({ mot }) => {
    const m = normaliser(mot);
    const simple = NOMBRES.get(m);
    return simple ? [simple] : m.split("-").some((bout) => NOMBRES.has(bout)) ? [m] : [];
  });
  return new Set([...chiffres, ...lettres]);
}

/** À qui le récit parle : le modèle ne passe pas du « tu » au « vous », ni à la première personne. */
const ADRESSES: Record<string, string> = { je: "je", j: "je", moi: "je", mon: "je", nous: "nous", notre: "nous", nos: "nous", tu: "tu", toi: "tu", ton: "tu", tes: "tu", vous: "vous", votre: "vous", vos: "vous" };
const adressesDe = (texte: string) => new Set(mots(texte).flatMap(({ mot }) => ADRESSES[mot.toLowerCase()] ?? []));

/** Un modèle minuscule glisse parfois vers l'anglais : un seul de ces mots suffit à le voir, aucun n'est français. */
const MOTS_ANGLAIS = new Set(["the", "and", "of", "with", "his", "her", "is", "are", "you", "your", "they", "their"]);

const enMots = (texte: string) => mots(texte).map((m) => normaliser(m.mot));

/** Deux paroles dont la moitié des mots se retrouvent : la même, mal recopiée. */
function memeParole(a: string, b: string): boolean {
  const [x, y] = [new Set(enMots(a)), new Set(enMots(b))];
  const communs = [...x].filter((m) => y.has(m)).length;
  return communs * 2 >= Math.max(x.size, y.size);
}

/** Une entrée en matière (« Voici le passage récrit : ») sur sa propre ligne, et des guillemets d'une autre typographie. */
function mettreEnForme(brut: string): string | null {
  const net = nettoyerRecit(brut)
    ?.replace(/^[^\n«]{0,120}:\s*\n+/u, "")
    .replace(/[“"]([^“”"]*)[”"]/gu, "« $1 »")
    .trim();
  // Le passage entier rendu entre guillemets.
  const entier = net && /^«([^«»]*)»$/u.exec(net);
  return (entier ? entier[1]!.trim() : net) || null;
}

/**
 * Le garde. Les paroles d'abord : mal recopiées, elles reprennent leur texte
 * exact (les voix de V4-309 restent intactes) ; manquantes ou déplacées, elles
 * font refuser. Le reste se juge hors des paroles.
 */
export function garderLaReformulation(original: string, brut: string): Reformulation {
  const rendu = mettreEnForme(brut);
  if (rendu === null) return { ok: false, motif: "vide" };

  const dites = parolesDe(original);
  const rendues = parolesDe(rendu);
  if (dites.length !== rendues.length || dites.some((d, i) => !memeParole(d, rendues[i]!))) return { ok: false, motif: "parole" };
  let rang = 0;
  const texte = rendu.replace(PAROLE, () => `« ${dites[rang++]!} »`);

  const [avant, apres] = [horsParoles(original), horsParoles(texte)];
  const vocabulaire = new Set([...enMots(original), ...enMots(original).flatMap((m) => m.split("-"))]);
  const rendus = new Set([...enMots(apres), ...enMots(apres).flatMap((m) => m.split("-"))]);
  const enMinuscules = new Set(mots(apres).flatMap(({ mot }) => (mot === mot.toLowerCase() ? [normaliser(mot)] : [])));

  const ajoute = majuscules(apres).find((m) => !vocabulaire.has(m.cle) && !(m.enTete && (motsOrdinaires().has(m.cle) || enMinuscules.has(m.cle))));
  if (ajoute) return { ok: false, motif: "nom_ajoute", detail: ajoute.mot };
  const perdu = [...nomsDe(avant)].find(([cle]) => !rendus.has(cle));
  if (perdu) return { ok: false, motif: "nom_perdu", detail: perdu[1] };

  const [nombres, nombresRendus] = [nombresDe(avant), nombresDe(apres)];
  const ecart = [...nombres].find((n) => !nombresRendus.has(n)) ?? [...nombresRendus].find((n) => !nombres.has(n));
  if (ecart !== undefined) return { ok: false, motif: "nombre", detail: ecart };

  const adresses = adressesDe(avant);
  const autre = [...adressesDe(apres)].find((a) => !adresses.has(a));
  if (autre) return { ok: false, motif: "adresse", detail: autre };

  const [longueur, longueurRendue] = [mots(avant).length, mots(apres).length];
  if (longueurRendue < longueur * 0.6 || longueurRendue > longueur * 1.6 + 8) return { ok: false, motif: "longueur", detail: `${longueur} → ${longueurRendue}` };
  if (enMots(apres).some((m) => MOTS_ANGLAIS.has(m) && !vocabulaire.has(m))) return { ok: false, motif: "langue" };

  return { ok: true, texte };
}
