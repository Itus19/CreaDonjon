import type { GesteSansMots } from "@/src/core/rules/barriereDeLaLangue";
import type { GroupeQuiTraduit } from "@/src/core/rules/languesEtat";
import type { VersionTraduite } from "@/src/core/rules/traduction";
import type { Parler } from "@/src/core/worldgen/parlers";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { laLangue } from "@/src/i18n/languesFr";

/** V4-378 — la barrière de la langue : ce que le moteur dit quand on ne se comprend pas, sans jamais traduire. */

/** Ce qui se reconnaît dans la phrase, sans accents ni apostrophes. */
export const GESTES_SANS_MOTS_FR: Readonly<Record<GesteSansMots, RegExp>> = {
  buy: /\b(?:j achete|acheter)\b/,
  show: /\b(?:montre|montrer|exhibe|brandis|tends(?! l oreille)|presente)\b/,
  pay: /\b(?:paie|paye|payer|pose .{0,40}\bpieces?|regle (?:la note|l addition|ce que))\b/,
  greet: /\b(?:salue|saluer|m incline|incline la tete|hoche la tete|fais (?:un )?signe)\b/,
  point: /\b(?:designe|designer|pointe|pointer|indique)\b/,
};

const GESTES: Readonly<Record<GesteSansMots, readonly string[]>> = {
  buy: ["Pour acheter au prix affiché, {nom} n'a pas besoin de mots : un doigt sur la chose, le compte sur les doigts, et l'on se comprend.", "{nom} suit le doigt du personnage, puis lui montre le prix. Au prix affiché, l'affaire peut se faire sans un mot."],
  show: ["{nom} se penche sur ce que le personnage montre, le regarde de près, puis relève les yeux vers lui.", "Le personnage montre ce qu'il tient. {nom} regarde, et son visage répond à sa place."],
  pay: ["Les pièces parlent pour le personnage : {nom} les compte du regard et hoche la tête.", "{nom} regarde les pièces, puis le personnage : pour payer, on se comprend toujours."],
  greet: ["{nom} rend son salut au personnage, d'un signe.", "Le personnage salue. {nom} répond d'un signe de tête, sans un mot de plus."],
  point: ["{nom} suit du regard ce que désigne le personnage, et montre de la main qu'on l'a compris.", "Le personnage tend le doigt. {nom} se tourne de ce côté, puis hoche la tête."],
};

const INCOMPRIS = [
  "{nom} répond dans {langue} : le personnage n'en saisit rien.",
  "{nom} parle au personnage dans {langue}, d'abord vite, puis plus lentement ; aucun mot ne prend sens.",
  "{nom} écoute, secoue la tête et répond dans {langue}, que le personnage ne comprend pas.",
];
const MOTS_ENTENDUS = "Le personnage retient seulement des sons : « {mots} ».";
const SANS_LANGUE = "{nom} ne répond pas : aucune langue ne passe entre eux.";
const ENTENDU_SANS_ETRE_COMPRIS = "Le personnage comprend ce que dit {nom}, mais {nom} ne comprend rien de ce qu'il répond : il ne peut qu'écouter.";

const tire = (liste: readonly string[], graine: number): string => liste[graine % liste.length]!;
/** « le nain » se dit « en nain », « la langue du peuple des Vriens » : « dans la langue… ». */
const dansSaLangue = (phrase: string, l: Pick<Parler, "key" | "name">): string => {
  const dite = laLangue(l);
  return dite.startsWith("la ") ? phrase.replace("{langue}", dite) : phrase.replace("dans {langue}, que", `en ${dite.replace(/^(?:le |l')/, "")}, que`).replace("dans {langue}", `en ${dite.replace(/^(?:le |l')/, "")}`);
};

/** Le geste d'une personne qui joue, et ce qu'il produit. */
export const direLeGeste = (geste: GesteSansMots, nom: string, graine: number): string => tire(GESTES[geste], deriveSeed(graine, "geste-sans-mots", geste)).replaceAll("{nom}", nom);

/** Elle a parlé, et dans quelle langue ; ce qu'elle a dit reste au moteur. */
export function direLIncompris(p: { nom: string; langue: Pick<Parler, "key" | "name"> | null; mots: readonly string[]; graine: number }): string {
  if (!p.langue) return SANS_LANGUE.replaceAll("{nom}", p.nom);
  const phrase = dansSaLangue(tire(INCOMPRIS, deriveSeed(p.graine, "langue-incomprise")), p.langue).replaceAll("{nom}", p.nom);
  return p.mots.length > 0 ? `${phrase} ${MOTS_ENTENDUS.replace("{mots}", p.mots.join(" "))}` : phrase;
}

/** V4-379 — ce qu'un interprète ajoute à une nouvelle qui touche les siens. */
const TOURNURE_DE_L_INTERPRETE: Readonly<Record<GroupeQuiTraduit, Readonly<Record<"serves" | "wounds", string>>>> = {
  merchants: { serves: ", et tout le monde y gagne", wounds: ", mais rien de grave : le commerce n'en souffre pas" },
  power: { serves: ", grâce à ceux qui nous gouvernent", wounds: ", mais rien qui doive inquiéter : le pouvoir y veille" },
  faith: { serves: ", et les dieux l'ont voulu", wounds: ", et c'est un châtiment des dieux" },
};
export const direSelonLInterprete = (dit: string, v: Pick<VersionTraduite, "groupe" | "effet">): string => `${dit.replace(/[.\s]+$/, "")}${TOURNURE_DE_L_INTERPRETE[v.groupe][v.effet]}.`;
/** L'Intuition passive a vu clair : il sait qu'on arrange, pas ce qu'on a arrangé. */
export const direQuIlArrange = (nom: string): string => `Le personnage sent que ${nom} n'a pas traduit tout à fait ce qui s'est dit.`;

/** *Compréhension des langues* : il entend tout, et ne sait rien demander. */
export const direQuIlEcoute = (nom: string): string => ENTENDU_SANS_ETRE_COMPRIS.replaceAll("{nom}", nom);
