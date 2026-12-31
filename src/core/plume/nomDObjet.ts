import { ADJECTIF_DE_PROPRIETE, COMPLEMENT_DE_MATIERE, LEXIQUE_DES_OBJETS } from "@/src/i18n/plume/objetsFr";
import { poidsDeMagie, rareteDe } from "../butin/rarete";
import type { ObjetFait } from "../butin/recette";
import { TABLES_DU_BUTIN, type TablesDuButin } from "../butin/tables";
import { SeededRng } from "../dice/rng";
import { langueTiree, nommer, type Langue } from "../worldgen/langue";
import { deriveSeed } from "../worldgen/seed";
import { accordable, accorderLAdjectif } from "./accord";

/**
 * V4-405 (specs/butin-procedural.md §8 et §9) — le nom d'un objet assemblé, écrit par le moteur : la base, un adjectif
 * accordé pour sa propriété la plus forte, sa matière. « Hachette de fer », « Épée longue ardente d'argent ». Module PUR.
 */

/** La propriété la plus lourde parmi celles qu'on connaît ; à égalité, la première. */
function dominante(made: Pick<ObjetFait, "props">): string | null {
  const connues = (made.props ?? []).filter((p) => p.known && Object.hasOwn(ADJECTIF_DE_PROPRIETE, p.key));
  const poids = (p: (typeof connues)[number]) => poidsDeMagie({ props: [p] });
  return connues.reduce<(typeof connues)[number] | null>((a, b) => (a === null || poids(b) > poids(a) ? b : a), null)?.key ?? null;
}

/** L'adjectif accordé à la base ; `null` quand on ignore le genre de la base et que le mot en a deux. */
function adjectifPour(base: string, propriete: string): string | null {
  const [m, f, suite] = ADJECTIF_DE_PROPRIETE[propriete]!;
  const x = accordable(base, {}, LEXIQUE_DES_OBJETS);
  const mot = accorderLAdjectif(m, f, x.genre, x.nombre);
  return mot && (suite ? `${mot} ${suite}` : mot);
}

/** Ce que la matière ajoute, sauf si la base la dit déjà (« Armure de cuir »). */
function complementDeMatiere(base: string, matiere: string): string | null {
  const dit = Object.hasOwn(COMPLEMENT_DE_MATIERE, matiere) ? COMPLEMENT_DE_MATIERE[matiere]! : null;
  return dit && !base.toLocaleLowerCase("fr").includes(dit.replace(/^d(?:e |')/, "")) ? dit : null;
}

/**
 * Le nom courant d'un objet. Il ne dit que la base, la matière et ce qu'on a reconnu (règle 5) : une propriété qui n'est
 * pas `known` n'y laisse rien.
 */
export function nomCourant(base: string, made: Pick<ObjetFait, "material" | "props">): string {
  const propriete = dominante(made);
  const adjectif = propriete && adjectifPour(base, propriete);
  const matiere = complementDeMatiere(base, made.material);
  // « Marteau d'acier, tueur de dragons » : la matière se lirait comme celle du dragon.
  if (adjectif && ADJECTIF_DE_PROPRIETE[propriete]![2]) return `${[base, matiere].filter(Boolean).join(" ")}, ${adjectif}`;
  return [base, adjectif, matiere].filter(Boolean).join(" ");
}

/** Son nom propre se dit-il ? Il est écrit sur l'objet : il attend qu'on ait lu l'inscription (V4-407), sauf s'il l'a reçu dans notre main (V4-410). */
export const nomPropreConnu = (made: Pick<ObjetFait, "name" | "read" | "named">): string | null => (made.name && (made.read === true || made.named) ? made.name : null);

const A_UN_NOM: ReadonlySet<string> = new Set(["rare", "very_rare", "legendary"]);

/**
 * Le nom propre d'un objet rare ou mieux, dans la langue du peuple qui l'a fait ; `null` : il n'en a pas. Même recette et
 * même graine, même nom. À écrire dans `made.name` quand on tire l'objet.
 */
export function nomPropre(made: Pick<ObjetFait, "seed" | "props" | "flaws">, langue: Langue | null, tables: TablesDuButin = TABLES_DU_BUTIN): string | null {
  const rarete = rareteDe(made, tables);
  if (!rarete || !A_UN_NOM.has(rarete)) return null;
  return nomDonne(made, langue);
}

/** Le nom qu'il prend, quelle que soit sa rareté : un haut fait le lui vaut (V4-410). */
export function nomDonne(made: Pick<ObjetFait, "seed">, langue: Langue | null): string {
  const rng = new SeededRng(deriveSeed(made.seed >>> 0, "nom-propre"));
  return nommer(langue ?? langueTiree(rng), "people", rng);
}
