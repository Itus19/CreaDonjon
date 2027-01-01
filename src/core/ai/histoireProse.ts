import type { TextBlockData } from "../schemas/blocks/text";
import { nodeText } from "../richtext/nodeText";
import { fenceUntrustedData } from "./promptSafety";

/**
 * V3.2-194 (PR 3, lignes directrices : « la prose par l'IA ») — le MJ demande
 * à l'IA de récrire en prose la section « Histoire » d'une page. L'IA
 * rédige, le code décide (règles 8 et 9) : la prose devient une proposition
 * (`ai_proposals`), et elle est refusée d'office si elle cite une année ou
 * un nom que la liste datée ne contient pas. L'IA met en forme l'histoire du
 * moteur ; elle n'en invente pas.
 *
 * La vérification est volontairement prudente : elle préfère refuser une
 * prose honnête (le MJ redemande) que laisser passer une date inventée.
 */

/** Le texte de chaque paragraphe de la section, tel que le MJ le lit (« An 312 : … »). */
export function lignesDuBlocHistoire(bloc: TextBlockData): string[] {
  return bloc.segments.map((s) => s.content.map(nodeText).join("").trim()).filter((l) => l.length > 0);
}

/** Minuscules sans accents : « Écroulé » et « ecroule » sont le même mot. */
export function normaliser(mot: string): string {
  return mot.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Les mots d'un texte ; un trait d'union garde le nom composé entier (« Vieille-Tour »), l'apostrophe coupe (« d'Aldmar »). */
export function mots(texte: string): { mot: string; index: number }[] {
  const out: { mot: string; index: number }[] = [];
  for (const m of texte.matchAll(/\p{L}+(?:-\p{L}+)*/gu)) out.push({ mot: m[0], index: m.index ?? 0 });
  return out;
}

/** Les mots qui ouvrent couramment une phrase française : en tête de phrase, une majuscule n'en fait pas un nom. */
export const OUVERTURES = new Set(
  [
    "a", "alors", "ainsi", "apres", "au", "aucun", "aucune", "aujourd", "aussi", "aux", "avant", "bientot", "ce", "cela", "celle", "celui", "ces",
    "cet", "cette", "chaque", "d", "dans", "de", "depuis", "des", "du", "elle", "elles", "en", "enfin", "ensuite", "entre", "et", "il", "ils",
    "jamais", "jusqu", "l", "la", "le", "les", "leur", "leurs", "longtemps", "lorsque", "mais", "meme", "nul", "nulle", "on", "or", "par",
    "pendant", "personne", "peu", "plus", "pour", "puis", "quand", "qu", "rien", "sa", "ses", "son", "sous", "sur", "tant", "tout", "toute",
    "tous", "toutes", "un", "une", "vers",
  ]
);

/** Un mot est-il en tête de phrase : début du texte, ou après . ! ? … : « ou un saut de ligne. */
export function enTeteDePhrase(texte: string, index: number): boolean {
  const avant = texte.slice(0, index).replace(/[\s'’"«»(—–-]+$/u, "");
  return avant.length === 0 || /[.!?…:\n]$/u.test(avant);
}

export type VerificationProse = { ok: true } | { ok: false; annees: string[]; noms: string[] };

/**
 * Refuse une prose qui cite une année ou un nom absent de la liste :
 * - toute suite de chiffres doit être un nombre de la liste ;
 * - tout mot à majuscule doit être un mot de la liste (casse et accents
 *   ignorés). En tête de phrase, un mot d'ouverture courant passe, ainsi
 *   qu'un mot que la prose emploie aussi en minuscules.
 */
export function verifierProseHistoire(prose: string, lignes: readonly string[]): VerificationProse {
  const source = lignes.join("\n");
  const nombres = new Set([...source.matchAll(/\d+/g)].map((m) => m[0].replace(/^0+(?=\d)/, "")));
  const vocabulaire = new Set<string>();
  for (const { mot } of mots(source)) {
    vocabulaire.add(normaliser(mot));
    for (const part of mot.split("-")) vocabulaire.add(normaliser(part));
  }
  const minusculesDeLaProse = new Set(mots(prose).filter((m) => m.mot === m.mot.toLowerCase()).map((m) => normaliser(m.mot)));

  const annees = [...new Set([...prose.matchAll(/\d+/g)].map((m) => m[0].replace(/^0+(?=\d)/, "")).filter((n) => !nombres.has(n)))];
  const noms: string[] = [];
  for (const { mot, index } of mots(prose)) {
    if (!/^\p{Lu}/u.test(mot)) continue;
    const n = normaliser(mot);
    if (vocabulaire.has(n)) continue;
    if (enTeteDePhrase(prose, index) && (OUVERTURES.has(n) || minusculesDeLaProse.has(n))) continue;
    if (!noms.includes(mot)) noms.push(mot);
  }
  return annees.length === 0 && noms.length === 0 ? { ok: true } : { ok: false, annees, noms };
}

/** Le nom de l'outil que l'IA appelle : le même contrat que l'assistance rédactionnelle (V1-F3). */
export const OUTIL_PROSE_HISTOIRE = "propose_text";

const CONSIGNE_SYSTEME =
  "Tu récris en prose, en français, l'histoire d'un lieu ou d'un royaume d'un monde de jeu de rôle, pour le MJ. " +
  "Tu reçois une liste datée : c'est toute l'histoire connue. N'ajoute aucun fait, aucune année, aucun nom, aucun personnage qui n'y figure pas ; " +
  "tu peux omettre, regrouper et lier les faits, jamais en inventer. Écris les années en chiffres, comme dans la liste. " +
  `Un ou deux paragraphes, sans titre ni liste ni mise en forme, via l'outil ${OUTIL_PROSE_HISTOIRE}.`;

/** Le prompt : la liste datée encadrée comme donnée (règle 10), puis la consigne du MJ, texte de confiance. */
export function messagesProseHistoire(lignes: readonly string[], consigneMj: string): { role: "system" | "user"; content: string }[] {
  return [
    { role: "system", content: CONSIGNE_SYSTEME },
    { role: "user", content: [fenceUntrustedData("histoire-datee", lignes.join("\n")), "", `Consigne du MJ : ${consigneMj}`].join("\n") },
  ];
}
