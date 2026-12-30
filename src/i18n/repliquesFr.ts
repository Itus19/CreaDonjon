import type { SorteDeReplique } from "@/src/core/rules/conversation";
import type { Maniere } from "@/src/core/rules/repliques";

/**
 * V4-229 — Lire la manière de parler d'une fiche, et introduire une réplique
 * dans le fait. Ce que disent les présents est dans `plume/repliquesFr.ts`.
 */

/** La façon de parler écrite sur la fiche est un texte libre : ces racines disent sa manière, la première trouvée l'emporte. */
export const MOTS_DES_MANIERES_FR: readonly (readonly [Maniere, readonly string[]])[] = [
  ["hesitant", ["hesit", "cherchant ses mots", "chevrot", "silences", "timide", "begai", "balbuti", "humble", "craintif", "essouffle"]],
  ["bavard", ["volubile", "bavard", "digression", "enjoleur", "foire", "coupant la parole", "theatral", "trop fort", "exuberan", "intarissable", "sonore", "image"]],
  ["pose", ["poli", "precis", "solennel", "pose", "recherche", "distant", "doux", "soutenu", "elegant", "pieuse", "courtois", "mesure"]],
  ["bref", ["sec", "bref", "bourru", "las", "voix basse", "du bout des levres", "droit au fait", "sans detour", "court", "froid", "laconique", "taciturne"]],
  ["familier", ["familier", "chaleureux", "simple", "tout a trac", "vif", "argot", "direct", "franc", "marchandeur", "populaire", "enjoue"]],
];

/** Ce qui introduit la réplique dans le fait : « Bran refuse : « … » ». */
export const VERBES_DES_REPLIQUES_FR: Readonly<Record<SorteDeReplique, string>> = {
  se_presenter: "se présente",
  renseigner: "répond",
  nouvelle: "raconte",
  oui_dire: "rapporte un ouï-dire",
  se_confier: "se confie",
  offrir_travail: "propose du travail",
  montrer_carte: "montre ce qu'on trouve ici",
  refuser: "refuse de répondre",
  eluder: "élude",
  ignorer: "ne sait pas",
  renvoyer: "ne sait pas, et dit où demander",
  rien_de_plus: "n'a rien de plus à dire",
  deja_dit: "se répète",
  prendre_conge: "prend congé",
  saluer: "salue",
  hesiter: "hésite",
};
