/**
 * V4-305 — Le lexique de la plume : seulement les mots que les tournures
 * accordent (`specs/plume-du-moteur.md` §7). Un mot employé et absent d'ici fait
 * échouer les tests. Les formes régulières se calculent (`accord.ts`) ; on
 * n'écrit que ce que la règle ne trouve pas.
 *
 * Au-delà de cinq cents mots, s'arrêter et demander (ADR 0198, point 7).
 */
export interface FicheDeVerbe {
  /** Tu, il, nous, ils (« vous » suit « nous »), quand la règle ne les donne pas. */
  present?: readonly [tu: string, il: string, nous: string, ils: string];
  /** « vous êtes », « vous dites » : le « vous » qui ne suit pas « nous ». */
  vous?: string;
  participe?: string;
  /** Passé composé avec « être » : le participe s'accorde. Un verbe en « se » l'est d'office. */
  etre?: true;
  /** « appelle », « jette » : la consonne double au lieu de l'accent. */
  double?: true;
}
export interface FicheDeNom {
  genre: "f" | "m";
  pluriel?: string;
}
export interface Lexique {
  noms: Readonly<Record<string, FicheDeNom>>;
  /** Le masculin et le féminin singuliers ; le reste se déduit. */
  adjectifs: Readonly<Record<string, string>>;
  verbes: Readonly<Record<string, FicheDeVerbe>>;
}

const f = (...mots: string[]) => mots.map((m) => [m, { genre: "f" as const }] as const);
const m = (...mots: string[]) => mots.map((x) => [x, { genre: "m" as const }] as const);

export const LEXIQUE: Lexique = {
  noms: Object.fromEntries([
    // La tête d'un nom de lieu écrit sans article : « Auberge du Pont » se dit « l'Auberge du Pont ».
    ...f("abbaye", "académie", "arène", "auberge", "bibliothèque", "boutique", "caserne", "cave", "chapelle", "cité", "citadelle", "cour", "crypte", "cuisine", "échoppe", "écurie", "église", "ferme", "forge", "forteresse", "grange", "grotte", "guilde", "halle", "maison", "mine", "place", "porte", "prison", "ruelle", "rue", "salle", "taverne", "tour", "villa"),
    ...m("atelier", "camp", "campement", "château", "cimetière", "donjon", "entrepôt", "fort", "hameau", "manoir", "marché", "monastère", "moulin", "palais", "phare", "poste", "quartier", "refuge", "relais", "repaire", "sanctuaire", "temple", "théâtre", "tombeau", "village"),
    // Ce qui se compte.
    ...f("heure"),
    ...m("jour"),
  ]),
  adjectifs: {
    capturé: "capturée",
    ébranlé: "ébranlée",
    entravé: "entravée",
    inconscient: "inconsciente",
    protégé: "protégée",
    saisi: "saisie",
    secoué: "secouée",
    stabilisé: "stabilisée",
  },
  verbes: {
    repartir: { etre: true, present: ["repars", "repart", "repartons", "repartent"], participe: "reparti" },
    entrer: { etre: true },
  },
};

/** Les mots devant lesquels on n'élide pas, au singulier : « la halle », « de huit », « le onze ». Un nom propre en h s'élide (« d'Hilda »), sauf s'il est ici. */
export const SANS_ELISION: ReadonlySet<string> = new Set(
  "hache hachette haie haillon haine hallebarde halle halte hamac hameau hanche hangar harceleur hardi hareng hargneux haricot harnais harpe harpie hasard hâte hausse haut haute hauteur havre heaume hérisson hernie héron héros herse hêtre heurt hibou hideux hiérarchie hobgobelin halfelin hochet homard horde hors hotte houe houle housse huche huit huitaine huitième hurlement hurleur hutte onze onzième oui ouistiti".split(" ")
);
