import type { PlaceKind } from "@/src/core/worldgen/archetypes";

/**
 * V4-22 — Les mots de ce que les présents disent d'eux-mêmes : où trouver
 * quelqu'un, ce qu'on invente, quand on se retrouve, et les tournures par
 * lesquelles la personne qui joue le demande. Des données, lues par
 * `parolesDuTour.ts` et `versionsFausses.ts`.
 */

/** Où l'on trouve quelqu'un, par type de lieu de sa routine. */
export const OU_L_ON_TROUVE: Readonly<Record<PlaceKind, string>> = {
  home: "dans son logis",
  work: "à son ouvrage",
  tavern: "à la taverne",
  temple: "au temple",
  market: "au marché",
  barracks: "au poste de garde",
  street: "dans la rue",
  prison: "en prison",
};

/** Le moment de la journée, de l'heure donnée (comprise) à la suivante. */
export const MOMENTS_DU_JOUR: readonly { depuis: number; texte: string }[] = [
  { depuis: 0, texte: "La nuit" },
  { depuis: 6, texte: "Le matin" },
  { depuis: 12, texte: "L'après-midi" },
  { depuis: 18, texte: "Le soir" },
  { depuis: 22, texte: "La nuit" },
];

/** Ce qui empêche quelqu'un d'être à sa place habituelle. */
export const EMPECHEMENTS_FR = {
  prison: "Cette personne est en prison.",
  injured: "Cette personne se remet d'une blessure, dans son logis.",
  fled: "Cette personne a quitté la ville.",
} as const;

/** Un démenti, quand on ne veut pas dire la vérité ni inventer un lieu. */
export const DEMENTIS: readonly string[] = [
  "Cette personne a quitté la ville, à ce qu'on dit.",
  "Ce nom ne me dit rien.",
  "Personne n'a vu cette personne depuis des jours.",
  "Cette personne est malade et ne reçoit plus.",
];

/** Ce qu'une personne hostile raconte de faux sur le personnage : après « le personnage ». Sans accord en genre. */
export const RUMEURS_FAUSSES: readonly string[] = [
  "doit de l'argent dans trois villes",
  "a trahi ses anciens compagnons de route",
  "travaille en secret pour des malfrats",
  "porte malheur aux maisons qui l'accueillent",
  "ment sur son nom et sur son passé",
  "fouille les affaires des gens pendant leur sommeil",
  "a fui la justice d'une ville voisine",
  "vend ce qu'on lui confie à qui paie le mieux",
  "a laissé mourir quelqu'un sur la route sans s'arrêter",
  "espionne pour le compte d'une autre ville",
];

/** Demander où est quelqu'un (sans accents ni majuscules, sauf « où », lu avant). */
export const DEMANDER_OU_FR: readonly string[] = [
  "ou est", "ou sont", "ou se trouve", "ou trouver", "ou puis", "ou peut", "ou habite", "ou vit", "ou travaille", "ou loge",
  "trouver", "cherche", "recherche", "a vu", "as vu", "avez vu", "as-tu vu", "avez-vous vu", "croise", "disparu", "disparue", "passe ou",
];

/** Demander ce qu'on raconte du personnage. */
export const DEMANDER_SA_REPUTATION_FR: readonly string[] = [
  "dit de moi", "dit sur moi", "dit-on de moi", "dit-on sur moi", "raconte-t-on de moi", "raconte-t-on sur moi", "pense-t-on de moi", "disent de moi", "disent sur moi", "racontent sur moi", "raconte de moi", "raconte sur moi", "parle de moi", "pense de moi", "entendu parler de moi", "ma reputation", "bruits sur moi", "rumeurs sur moi",
];

/** Demander une histoire d'autrefois. */
export const DEMANDER_UNE_LEGENDE_FR: readonly string[] = ["legende", "legendes", "vieille histoire", "vieilles histoires", "histoire de la ville", "histoire du pays", "autrefois", "ancien temps", "temps anciens"];

/** Proposer de se revoir. */
export const DONNER_RENDEZ_VOUS_FR: readonly string[] = [
  "rendez-vous", "rendez vous", "on se retrouve", "on se revoit", "retrouve-moi", "retrouvez-moi", "retrouvons-nous", "rejoins-moi", "rejoignez-moi", "de me retrouver", "de me rejoindre", "de me revoir", "attends-moi", "attendez-moi",
];

/** L'heure d'un rendez-vous, par le mot qui la dit ; le plus précis d'abord. */
export const HEURES_DITES_FR: readonly { mots: readonly string[]; heure: number }[] = [
  { mots: ["minuit"], heure: 0 },
  { mots: ["apres-midi", "apres midi"], heure: 15 },
  { mots: ["aube", "lever du soleil", "lever du jour", "point du jour"], heure: 6 },
  { mots: ["matin", "matinee"], heure: 9 },
  { mots: ["midi"], heure: 12 },
  { mots: ["crepuscule", "coucher du soleil", "tombee de la nuit"], heure: 18 },
  { mots: ["soir", "soiree"], heure: 19 },
  { mots: ["nuit"], heure: 22 },
];

/** Comment la légende déforme le fait, dans la bouche de qui la raconte. */
export const DEFORMATIONS_DE_LEGENDE = {
  grossi: "On parle de morts sans nombre.",
  magnifie: "Le camp vainqueur, dit-on, ne pouvait pas perdre.",
  inverse: "Certains jurent que ce sont les vaincus qui ont gagné.",
  dieu: "Un dieu y aurait mis la main.",
} as const;
