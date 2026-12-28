import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { deriveSeed } from "../worldgen/seed";

/**
 * V4-26 (ADR 0148) — Le portrait d'un PNJ sans modèle : des traits tirés à
 * graine fixe dans des listes fermées, assemblés par gabarit. Le même PNJ a
 * toujours la même tête, et sa page n'est jamais vide.
 *
 * Le moteur ne contredit pas ce qui est déjà écrit : un trait dont la page
 * parle (« ses yeux verts », « chauve ») n'est pas tiré. Une page qui dit une
 * espèce sans cheveux n'en reçoit pas.
 *
 * V4-31 remplacera les listes uniques par une répartition par peuple et par
 * lieu, et rangera les traits en données ; ici ils ne sont qu'écrits.
 *
 * Module PUR.
 */

const STATURES = ["Petite taille", "Taille plutôt petite", "Taille moyenne", "Taille moyenne", "Taille plutôt haute", "Très haute taille"] as const;
const CARRURES = ["silhouette maigre", "silhouette sèche", "carrure ordinaire", "carrure ordinaire", "carrure solide", "épaules larges", "corpulence ronde"] as const;
const TEINTS = ["teint pâle", "teint clair", "teint rougi par le grand air", "teint hâlé", "teint mat", "peau brune", "peau noire"] as const;
const CHEVEUX = ["noirs", "bruns", "bruns", "châtains", "châtains", "blonds", "roux"] as const;
const CHEVEUX_DE_L_AGE = ["gris", "gris", "blancs", "poivre et sel"] as const;
const COIFFURES = ["coupés court", "attachés sur la nuque", "tressés serré", "longs et lâches", "en désordre", "soigneusement peignés"] as const;
const YEUX = ["bruns", "bruns", "noirs", "noisette", "gris", "verts", "bleus"] as const;
const SIGNES = [
  "une cicatrice pâle au menton",
  "des mains calleuses",
  "des taches de rousseur",
  "le nez cassé, mal remis",
  "des doigts tachés d'encre",
  "une dent en moins sur le devant",
  "une démarche un peu raide",
  "des sourcils épais",
  "une vieille brûlure au poignet",
  "un grain de beauté près de l'œil",
  "des rides de rire au coin des yeux",
  "une fossette à la joue",
] as const;

/** Ce qui, dans un texte (sans accents ni majuscules), dit déjà le trait. */
const DEJA_DIT = {
  stature: /\b(taille|petite?s?|grande?s?|geante?|trapue?|haute?)\b/,
  carrure: /\b(maigre|mince|sec|seche|gros|grosse|ronde?|corpulen\w*|carrure|epaules|silhouette|trapue?|massi[fv]e?|robuste|muscle\w*)\b/,
  teint: /\b(teint|peau)\b/,
  cheveux: /\b(cheveux|chevelure|chauve|crane|tresses?|rouss?e?|roux|blonde?|brune?|tignasse)\b/,
  yeux: /\b(yeux|borgne|aveugle)\b/,
  signe: /\b(cicatrice|balafre|brulure|tatoua\w*|tatoue\w*|bosse|boite|nez|rousseur|calleuses|encre)\b/,
} as const;
const SANS_CHEVEUX = /\b(drakeides?|sangdragon|kobolds?|hommes?-lezards?|forgeliers?|tortues?|aarakocras?|squelettes?|gobelins?)\b/;
/** Lu sur le texte accentué : « âgé·e » n'est pas « d'âge mûr ». */
const GRAND_AGE = /âgé|\bvieux|\bvieil|septuagénaire|octogénaire/i;

export interface PortraitDeSecoursInput {
  /** L'identifiant de l'entité : la graine en découle. */
  entityId: string;
  /** Tout ce que la page et le libellé disent déjà. Ne sert qu'à ne pas contredire : rien n'en est recopié. */
  dejaDit: string;
  /** Les objets portés à la vue de tous. */
  worn: readonly string[];
}

const enListe = (mots: readonly string[]): string => (mots.length < 2 ? mots.join("") : `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}`);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export function portraitDeSecours(input: PortraitDeSecoursInput): string {
  const dit = normalizeForMatching(input.dejaDit).toLowerCase();
  const libre = (trait: keyof typeof DEJA_DIT) => !DEJA_DIT[trait].test(dit);
  // Une graine par trait : taire un trait déjà dit ne change pas les autres.
  const tirer = (trait: string, liste: readonly string[]) => liste[new SeededRng(deriveSeed(0, input.entityId, "portrait", trait)).nextInt(liste.length)]!;

  const allure = [
    ...(libre("stature") ? [tirer("stature", STATURES)] : []),
    ...(libre("carrure") ? [tirer("carrure", CARRURES)] : []),
    ...(libre("teint") && !SANS_CHEVEUX.test(dit) ? [tirer("teint", TEINTS)] : []),
  ];
  const visage = [
    ...(libre("cheveux") && !SANS_CHEVEUX.test(dit) ? [`cheveux ${tirer("cheveux", GRAND_AGE.test(input.dejaDit) ? CHEVEUX_DE_L_AGE : CHEVEUX)}, ${tirer("coiffure", COIFFURES)}`] : []),
    ...(libre("yeux") ? [`yeux ${tirer("yeux", YEUX)}`] : []),
  ];
  const phrases = [
    ...(allure.length > 0 ? [majuscule(allure.join(", "))] : []),
    ...(visage.length > 0 ? [majuscule(visage.join(" ; "))] : []),
    ...(libre("signe") ? [`On remarque ${tirer("signe", SIGNES)}`] : []),
    ...(input.worn.length > 0 ? [`À la vue de tous : ${enListe(input.worn)}`] : []),
  ];
  // Une page qui dit déjà tout, sans rien porter de visible : une phrase vraie plutôt qu'un bloc vide.
  return phrases.length > 0 ? `${phrases.join(". ")}.` : "Rien d'autre ne se remarque au premier regard.";
}
