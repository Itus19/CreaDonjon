import { SeededRng } from "../dice/rng";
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
 * (`givenName`, V3.2-146), le trait dit l'âge puis un détail visible d'une
 * liste fermée. Le générateur du monde, quand il a des tables, l'emporte
 * toujours : ceci ne sert que quand il ne peut rien rendre.
 */

const AGES = ["jeune", "d'âge mûr", "âgé·e"] as const;

/** Des détails qu'on voit au premier regard, sans rien dire du métier ni des intentions. */
export const TRAITS_DE_SECOURS: readonly string[] = [
  "une cicatrice pâle au menton",
  "des mains calleuses",
  "un manteau rapiécé aux coudes",
  "des cheveux tressés serré",
  "un regard qui ne tient pas en place",
  "une voix éraillée",
  "des bottes couvertes de boue sèche",
  "un foulard rouge noué au cou",
  "le nez cassé, mal remis",
  "des doigts tachés d'encre",
  "une démarche raide, d'une jambe",
  "des taches de rousseur jusqu'aux oreilles",
  "un rire bref et sonore",
  "une odeur de fumée tenace",
  "des bagues de cuivre à chaque main",
  "un capuchon rabattu bas",
];

export interface FigurantDeSecours {
  name: string;
  trait: string;
}

export function figurantDeSecours(seed: number): FigurantDeSecours {
  const rng = new SeededRng(seed);
  const name = givenName(rng);
  const age = AGES[rng.nextInt(AGES.length)]!;
  const detail = TRAITS_DE_SECOURS[rng.nextInt(TRAITS_DE_SECOURS.length)]!;
  return { name: name.charAt(0).toUpperCase() + name.slice(1), trait: `${age}, ${detail}` };
}
