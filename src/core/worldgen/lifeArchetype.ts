import { infoboxValueText, type InfoboxEntry } from "../schemas/blocks/infobox";
import { archetypeParCle } from "./archetypes";

/**
 * V3.2-37 — L'archétype de vie sur la fiche (`specs/vie-du-monde.md` §4.4,
 * décision 3).
 *
 * Il remplace l'ancien archétype visuel (deux pôles dominants) : même place,
 * même forme (un nom, une couleur de jeton), mais il désigne désormais un
 * profil de vie avec sa routine (`archetypes.ts`).
 *
 * Ordre de lecture : le choix fait à la main (champ `routine` du bloc
 * `personality`) ; sinon le métier lu dans l'infobox ; sinon rien, et la
 * personne « reste où elle est », comme avant ce ticket.
 *
 * Module PUR.
 */

/** Les libellés d'infobox qui disent un métier. */
const LIBELLES_METIER = ["metier", "profession", "occupation", "emploi", "fonction", "role", "travail"];

/**
 * Racines de métiers, du plus précis au plus vague : la première qui
 * commence un mot l'emporte. Une racine couvre le féminin (« forgeron »
 * trouve « forgeronne », « pretre » trouve « pretresse »).
 */
const RACINES: readonly (readonly [string, readonly string[]])[] = [
  ["marchand_ambulant", ["marchand ambulant", "marchande ambulante", "colporte", "camelot", "forain"]],
  ["personnel_de_lieu", ["aubergiste", "tavernier", "taverniere", "serveu", "palefrenier", "cuisinie", "barman", "hotelier", "hoteliere", "chambriere", "valet", "intendant", "majordome", "ermite"]],
  ["garde", ["garde", "sergent", "soldat", "capitaine", "milicien", "guet", "sentinelle", "lieutenant", "geolier"]],
  ["pretre", ["pretr", "moine", "moniale", "acolyte", "clerc", "chapelain", "abbe", "abbesse", "eveque", "druide", "nonne"]],
  ["pelerin", ["pelerin"]],
  ["saltimbanque", ["saltimbanque", "jongleu", "acrobate", "bateleu", "montreur"]],
  ["mercenaire", ["mercenaire", "condottiere", "spadassin"]],
  ["refugie", ["refugie", "exile"]],
  ["noble", ["noble", "baron", "comte", "duc", "duchesse", "marquis", "seigneur", "dame de", "chevalier", "roi", "reine", "prince", "bourgmestre"]],
  ["revendeur", ["revendeu", "dealer", "trafiquant de drogue", "trafiquante de drogue", "marchand d opium", "marchande d opium"]],
  ["malfrat", ["voleu", "brigand", "bandit", "contrebandie", "receleu", "assassin", "malfrat", "coupe-jarret", "tire-laine", "pickpocket"]],
  ["messager", ["messager", "messagere", "coursier", "coursiere", "heraut", "crieu"]],
  ["marchand_etabli", ["marchand", "commercant", "negociant", "boutiquie", "epicie", "drapier", "changeu", "preteu", "banquie", "apothicaire", "libraire"]],
  ["artisan", ["forgeron", "menuisie", "charpentie", "tisserand", "tailleu", "cordonnie", "tanneu", "potier", "potiere", "verrier", "orfevre", "boulange", "boucher", "bouchere", "brasseu", "meunie", "macon", "armurie", "artisan", "joaillie", "sculpteu", "couturie", "scribe", "alchimiste", "apprenti"]],
  ["journalier", ["journalie", "docke", "debardeu", "paysan", "fermier", "fermiere", "berger", "bergere", "pecheu", "bucheron", "mineu", "porteu", "manoeuvre", "mendiant", "laboureu"]],
  ["pilier_de_bar", ["ivrogne", "pilier de bar", "poivrot"]],
  ["joueur", ["joueu", "parieu", "tricheu"]],
  ["voyageur", ["voyageu", "aventurie", "mercenaire", "explorat", "barde", "menestrel"]],
  ["enfant", ["enfant", "gamin", "orphelin"]],
  ["vieillard", ["vieillard", "vieille", "retraite", "ancien"]],
];

function normaliser(texte: string): string {
  return ` ${texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z-]+/g, " ")
    .trim()} `;
}

/** L'archétype de vie qu'un métier écrit en clair suggère ; `null` si rien n'est lisible. */
export function archetypeDuMetier(metier: string): string | null {
  const texte = normaliser(metier);
  for (const [cle, racines] of RACINES) {
    if (racines.some((r) => texte.includes(` ${r}`))) return cle;
  }
  return null;
}

/** Le métier écrit dans l'infobox (entrée « Métier », « Profession »…), ou `null`. */
export function metierDesEntrees(entries: readonly InfoboxEntry[]): string | null {
  const entree = entries.find((e) => LIBELLES_METIER.includes(normaliser(e.label).trim()));
  const texte = entree ? infoboxValueText(entree.value).trim() : "";
  return texte === "" ? null : texte;
}

/**
 * La couleur de jeton de chaque archétype, par famille de vie
 * (`src/styles/tokens.css`, jamais une couleur en dur).
 */
export const VIE_COULEURS: Readonly<Record<string, string>> = {
  personnel_de_lieu: "--vie-travail",
  artisan: "--vie-travail",
  journalier: "--vie-travail",
  marchand_etabli: "--vie-travail",
  garde: "--vie-ordre",
  noble: "--vie-ordre",
  pretre: "--vie-foi",
  pelerin: "--vie-foi",
  voyageur: "--vie-errance",
  marchand_ambulant: "--vie-errance",
  messager: "--vie-errance",
  mercenaire: "--vie-errance",
  refugie: "--vie-errance",
  saltimbanque: "--vie-loisir",
  pilier_de_bar: "--vie-loisir",
  joueur: "--vie-loisir",
  malfrat: "--vie-ombre",
  revendeur: "--vie-ombre",
  enfant: "--vie-age",
  vieillard: "--vie-age",
};

export interface ArchetypeDeVie {
  /** La clé d'archétype ; `null` : la personne reste où elle est. */
  key: string | null;
  name: string;
  /** D'où vient l'archétype : choisi à la main, déduit du métier, ou aucun. */
  source: "main" | "metier" | "aucun";
  colorVar: string;
}

export const RESTE_OU_IL_EST = "Reste sur place";

export function archetypeDeVie(input: { routine: string | null; metier: string | null }): ArchetypeDeVie {
  const main = input.routine ? archetypeParCle(input.routine) : null;
  if (main) return { key: main.key, name: main.label, source: "main", colorVar: VIE_COULEURS[main.key] ?? "--pole-neutral" };
  const deduite = input.metier ? archetypeDuMetier(input.metier) : null;
  const metier = deduite ? archetypeParCle(deduite) : null;
  if (metier) return { key: metier.key, name: metier.label, source: "metier", colorVar: VIE_COULEURS[metier.key] ?? "--pole-neutral" };
  return { key: null, name: RESTE_OU_IL_EST, source: "aucun", colorVar: "--pole-neutral" };
}
