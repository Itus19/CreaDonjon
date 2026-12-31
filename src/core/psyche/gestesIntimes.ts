import { A_SA_PERSONNE_FR, ACCESSOIRES_FR, GESTES_INTIMES_FR, type MotDeLIntime } from "@/src/i18n/intimeFr";
import { aPlat, alternative, lecteurDeGestes, parLePronom, quiEstNomme, type GesteLu } from "./gestesDuTour";

/**
 * V4-388 — L'intime que la phrase annonce : le même lecteur prudent que les
 * autres gestes, sur son propre lexique. Une demande dite à voix haute (« Puis-je
 * vous embrasser ? ») vaut le geste : c'est bien ce que la scène attend. Rien de
 * ce qui est tapé n'est gardé ni recopié. Module PUR.
 */
const lire = lecteurDeGestes(GESTES_INTIMES_FR);

const FIN = "([^?!.»”\"]*)";
const POUR_SOI = new RegExp(`(?:puis-je|pourrais-je|est-ce que je peux|je peux|(?:tu veux|veux-tu|voulez-vous|vous voulez) que je|je lui demande (?:si je peux|la permission de))\\s+${FIN}`, "giu");
const POUR_DEUX = new RegExp(`(?:veux-tu|tu veux|voulez-vous|vous voulez|voudrais-tu|voudriez-vous)\\s+${FIN}`, "giu");
const MA_CHAMBRE = /(?:veux-tu|tu veux|voulez-vous|voudrais-tu|voudriez-vous|viens|venez|montons|suis-moi|suivez-moi|rejoins-moi|rejoignez-moi)(?:\s[^?!.»”"]*)?\s(?:ma chambre|mon lit)/giu;
const JE_T_AIME = /(?<![\p{L}'’])je (?:t['’]|vous )aime(?![\p{L}-])(?!\s+(?:bien|beaucoup))/giu;
const TU_ES_BEAU = /(?<![\p{L}'’])(?:(?:tu es|vous êtes) (?:si |tellement |vraiment )?(?:belle|beau|magnifique|ravissante?)|tu me plais|vous me plaisez)(?![\p{L}-])/giu;

/** La même demande, dite comme un geste : « puis-je t'embrasser » devient « je vais l'embrasser ». */
function aVoixHaute(phrase: string): string {
  const envers = (x: string) => x.replace(/(?<![\p{L}'’])(?:t['’])/giu, "l'").replace(/(?<![\p{L}'’])(?:te|vous) (?=\p{L})/giu, "le ").replace(/(?<=\bavec )(?:toi|vous|moi)(?!\p{L})/giu, "elle");
  const demandes: string[] = [];
  const note = (dite: string) => (...m: string[]) => {
    demandes.push(dite.replace("$1", () => envers(m[1] ?? "")));
    return "";
  };
  phrase
    .replace(MA_CHAMBRE, note("Je l'invite dans ma chambre."))
    .replace(JE_T_AIME, note("Je lui dis que je l'aime."))
    .replace(TU_ES_BEAU, note("Je lui dis qu'elle est belle."))
    .replace(POUR_SOI, note("Je vais $1."))
    .replace(POUR_DEUX, note("Je vais $1."));
  return demandes.length > 0 ? `${demandes.join(" ")} ${phrase}` : phrase;
}

export interface IntimeLu {
  mot: MotDeLIntime;
  /** Envers qui ; vide : la phrase ne le dit pas, et seule une scène ouverte y répond. */
  cibles: string[];
  /** Un accessoire que la phrase nomme, tel que la plume l'écrit, et les mots qui le trouvent dans un sac. */
  accessoire: { cle: string; mots: readonly string[]; objet: string } | null;
}
interface Presents {
  phrase: string;
  presents: readonly { id: string; noms: readonly string[] }[];
  precedentes: readonly string[];
}

const SIEN = new RegExp(`(?:sa|son|ses|leurs?) (?:${alternative(A_SA_PERSONNE_FR)})`, "u");
const TOI = /^\s*(?:avec |contre |a |de |d')?(?:lui|elle|iel)(?![\p{L}-])/u;
const EUX = /^\s*(?:avec |contre |a |d')?(?:eux|elles|iels)(?![\p{L}-])/u;
/** Une scène à plusieurs ne se devine que là où la phrase nomme chaque personne. */
const A_PLUSIEURS: ReadonlySet<MotDeLIntime> = new Set(["invitation", "nuit"]);

/** Le geste intime de la phrase, le dernier dit : « je lui prends la main et je l'embrasse » est un baiser. `null` : aucun. */
export function lireLIntime(p: Presents): IntimeLu | null {
  const dite = aVoixHaute(p.phrase.normalize("NFC"));
  const g = lire(dite).at(-1);
  if (!g) return null;
  const plate = aPlat(dite);
  const accessoire = ACCESSOIRES_FR.find((a) => new RegExp(`(?<!\\p{L})(?:${alternative(a.mots)})`, "u").test(plate)) ?? null;
  return { mot: g.geste, cibles: ciblesDe(g, { ...p, phrase: dite, precedentes: [p.phrase, ...p.precedentes] }, plate), accessoire };
}

function ciblesDe(g: GesteLu<MotDeLIntime>, p: Presents, plate: string): string[] {
  const nomme = quiEstNomme(g, p);
  if (nomme) {
    const suite = /^\s+et\s+(?:avec\s+|a\s+)?[^,.;!?]*/u.exec(plate.slice(g.fin));
    const autre = suite && A_PLUSIEURS.has(g.geste) ? quiEstNomme({ debut: g.fin, fin: g.fin + suite[0].length }, p) : null;
    return autre && autre !== nomme ? [nomme, autre] : [nomme];
  }
  const suite = plate.slice(g.debut, g.fin);
  const sien = SIEN.test(plate.slice(Math.max(0, g.debut - 24), g.fin));
  const pronom = g.pronom ?? (EUX.test(suite) ? "plusieurs" : TOI.test(suite) || sien ? "un" : null);
  if (pronom === null) return [];
  const qui = parLePronom({ debut: g.debut, pronom }, p);
  // « les » ne vaut que pour deux personnes, et seulement où l'on peut être plusieurs.
  return pronom === "plusieurs" ? (qui.length === 2 && A_PLUSIEURS.has(g.geste) ? qui : []) : qui;
}

/** Sans rien lire de la scène : la phrase peut-elle être intime ? */
export const peutEtreIntime = (phrase: string): boolean => lire(aVoixHaute(phrase.normalize("NFC"))).length > 0;
