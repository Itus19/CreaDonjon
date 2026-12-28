import { SeededRng } from "../dice/rng";
import type { Langue } from "../worldgen/langue";
import { givenName } from "../worldgen/history/lineages";

/**
 * V3.2-266 (reprend V3.1-225) — Le tirage de secours d'un figurant, sans table.
 *
 * Un personnage incident se tire au générateur `pnj` du monde (V3-C2) : nom
 * et trait viennent de ses tables, jamais du modèle (règle absolue 8). Mais
 * ce générateur ne naît que quand le MJ ouvre l'outil « Générateurs », et
 * avec des tables vides : une partie solo neuve n'en a pas. Sans secours, le
 * tirage échouait et la narration gardait des silhouettes que rien ne portait.
 *
 * Ce module est ce secours : une fonction pure de la graine, tirée par le
 * serveur et journalisée. Le prénom reprend les fragments des lignées
 * (`givenName`, V3.2-146) ou la langue de la ville (V4-37), le trait dit l'âge puis un détail visible d'une
 * liste fermée. Le générateur du monde, quand il a des tables, l'emporte
 * toujours : ceci ne sert que quand il ne peut rien rendre.
 */

const AGES = ["jeune", "d'âge mûr", "âgé·e"] as const;

/**
 * Des détails qu'on voit au premier regard, sans rien dire du métier ni des
 * intentions, chacun avec le titre qu'on donne à quelqu'un dont on ignore le
 * nom (V3.2-268, ADR 0144 : esquisse B).
 */
export const DETAILS_DE_SECOURS: readonly { trait: string; titre: string }[] = [
  { trait: "une cicatrice pâle au menton", titre: "La personne à la cicatrice" },
  { trait: "des mains calleuses", titre: "La personne aux mains calleuses" },
  { trait: "un manteau rapiécé aux coudes", titre: "La personne au manteau rapiécé" },
  { trait: "des cheveux tressés serré", titre: "La personne aux tresses" },
  { trait: "un regard qui ne tient pas en place", titre: "La personne au regard inquiet" },
  { trait: "une voix éraillée", titre: "La voix éraillée" },
  { trait: "des bottes couvertes de boue sèche", titre: "La personne aux bottes boueuses" },
  { trait: "un foulard rouge noué au cou", titre: "La personne au foulard rouge" },
  { trait: "le nez cassé, mal remis", titre: "La personne au nez cassé" },
  { trait: "des doigts tachés d'encre", titre: "La personne aux doigts d'encre" },
  { trait: "une démarche raide, d'une jambe", titre: "La personne qui boite" },
  { trait: "des taches de rousseur jusqu'aux oreilles", titre: "La personne rousselée" },
  { trait: "un rire bref et sonore", titre: "Le rire sonore" },
  { trait: "une odeur de fumée tenace", titre: "La personne qui sent la fumée" },
  { trait: "des bagues de cuivre à chaque main", titre: "La personne aux bagues de cuivre" },
  { trait: "un capuchon rabattu bas", titre: "La silhouette encapuchonnée" },
];

/** Les traits seuls, pour les tests et qui veut la liste. */
export const TRAITS_DE_SECOURS: readonly string[] = DETAILS_DE_SECOURS.map((d) => d.trait);

export interface FigurantDeSecours {
  name: string;
  trait: string;
  /** Le titre vu tant que le nom n'est pas appris (V3.2-268). */
  titre: string;
}

/** `langue` : celle de la ville où l'on est (V4-37), quand on la connaît. */
export function figurantDeSecours(seed: number, langue?: Langue | null): FigurantDeSecours {
  const rng = new SeededRng(seed);
  const name = givenName(rng, langue);
  const age = AGES[rng.nextInt(AGES.length)]!;
  const detail = DETAILS_DE_SECOURS[rng.nextInt(DETAILS_DE_SECOURS.length)]!;
  return { name: name.charAt(0).toUpperCase() + name.slice(1), trait: `${age}, ${detail.trait}`, titre: detail.titre };
}
