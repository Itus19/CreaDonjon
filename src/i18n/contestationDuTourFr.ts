/**
 * V4-277 (`specs/societes.md` §2.10) — Se mêler d'une loi qu'on conteste, tel
 * qu'une phrase l'annonce. Des données, lues par `src/core/rules/faitsDuTour.ts`.
 * Sans accents ; la première personne du présent et l'infinitif.
 */
export interface GesteDeContestation {
  sens: "aider" | "briser";
  /** Ce que le geste vaut, en degrés de l'échelle : une signature compte peu, tenir une grève beaucoup. */
  force: number;
  present: readonly string[];
  infinitif: readonly string[];
  objets: readonly string[];
}

const SUPPLIQUES = ["supplique", "petition", "requete", "doleances", "cahier de doleances"];
const GENS = ["meneur", "meneuse", "meneurs", "meneuses", "greviste", "grevistes", "emeutier", "emeutiere", "emeutiers", "revolte", "revoltee", "revoltes", "revoltees", "petitionnaires", "mecontents", "contestataires"];
const GREVE = ["greve", "greve de la guilde", "arret de travail"];

export const GESTES_DE_CONTESTATION: readonly GesteDeContestation[] = [
  { sens: "aider", force: 0.25, present: ["signe", "appose mon nom sur", "appose mon nom a", "mets mon nom sur", "mets ma croix sur"], infinitif: ["signer", "apposer mon nom sur", "apposer mon nom a", "mettre mon nom sur", "mettre ma croix sur"], objets: SUPPLIQUES },
  { sens: "aider", force: 0.5, present: ["porte", "presente", "remets", "defends", "soutiens", "fais signer", "lis a voix haute"], infinitif: ["porter", "presenter", "remettre", "defendre", "soutenir", "faire signer", "lire a voix haute"], objets: SUPPLIQUES },
  { sens: "aider", force: 0.5, present: ["parle pour", "parle au nom", "plaide pour", "prends la parole pour", "prends la defense", "defends", "soutiens", "encourage", "harangue"], infinitif: ["parler pour", "parler au nom", "plaider pour", "prendre la parole pour", "prendre la defense", "defendre", "soutenir", "encourager", "haranguer"], objets: GENS },
  { sens: "aider", force: 0.5, present: ["cache", "abrite", "heberge", "mets a l'abri", "fais fuir", "previens"], infinitif: ["cacher", "abriter", "heberger", "mettre a l'abri", "faire fuir", "prevenir"], objets: GENS },
  { sens: "aider", force: 1, present: ["tiens", "soutiens", "rejoins", "organise", "appelle a", "lance", "prolonge"], infinitif: ["tenir", "soutenir", "rejoindre", "organiser", "appeler a", "lancer", "prolonger"], objets: GREVE },
  { sens: "briser", force: 1, present: ["brise", "casse", "romps", "fais cesser", "etouffe"], infinitif: ["briser", "casser", "rompre", "faire cesser", "etouffer"], objets: GREVE },
  { sens: "briser", force: 0.5, present: ["dechire", "brule", "vole", "fais disparaitre", "jette au feu"], infinitif: ["dechirer", "bruler", "voler", "faire disparaitre", "jeter au feu"], objets: SUPPLIQUES },
  { sens: "briser", force: 1, present: ["denonce", "livre", "vends", "trahis", "arrete", "disperse"], infinitif: ["denoncer", "livrer", "vendre", "trahir", "arreter", "disperser"], objets: GENS },
];

/** Ce que le moteur dit au récit quand le geste compte. `cause` : « Les gens de métier contestent l'édit « … ». » */
export const phraseDuGesteDeContestation = (sens: GesteDeContestation["sens"], cause: string): string =>
  sens === "aider" ? `${cause} Le geste du personnage donne du poids à leur affaire, et cela se saura.` : `${cause} Le geste du personnage affaiblit leur affaire, et cela se saura.`;
