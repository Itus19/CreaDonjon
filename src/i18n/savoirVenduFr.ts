import type { SorteDeFait } from "@/src/core/reputation/savoirVendu";

/**
 * V4-275 — Les mots du savoir comme monnaie. Ce que dit une personne ne tutoie
 * ni ne vouvoie : son niveau de langue (V4-318) s'en charge autour.
 */
export const LIBELLE_DU_FAIT_FR: Readonly<Record<SorteDeFait, (nom: string) => string>> = {
  secret: (nom) => `Le secret de ${nom}`,
  affaire: (nom) => `L'affaire dont l'indice était ici : ${nom}`,
  nouvelle: (ville) => `Ce qui s'est passé à ${ville}`,
  lieu: (nom) => `Où se trouve ${nom}`,
  recit: (nom) => `La vérité sur ${nom}`,
  trafic: (nom) => `Le commerce caché de ${nom}`,
};

export const DEMANDES_FR = {
  "ask-secret": "Un secret du groupe",
  "ask-recette": "Une recette",
  "ask-adresse": "Une adresse",
  "ask-service": "Faire classer mon affaire",
  "ask-lecon": "Qu'on m'enseigne ce qu'on sait",
} as const;

export const noteDuRenom = (groupes: readonly { nom: string; renom: number }[]): string => `Ton renom : ${groupes.map((g) => `${g.nom}, ${g.renom}`).join(" ; ")}. Aucun tour n'est passé.`;
export const NOTE_DE_L_OFFRE_FR = "Que veux-tu lui proposer ? Aucun tour n'est passé.";
export const RIEN_A_DEMANDER_FR = "Tu n'as pas assez de renom auprès des siens pour demander quoi que ce soit. Aucun tour n'est passé.";

/** Ce que la personne répond ; une phrase tirée parmi celles de l'issue. */
export const REPONSES_FR = {
  achete_pieces: ["Voilà qui vaut son prix : {prix}.", "C'est bon à savoir. {prix}, et personne n'a rien entendu.", "Marché conclu : {prix}."],
  achete_renom: ["C'est noté, et ce ne sera pas oublié.", "Voilà un service qui compte. Les miens le sauront.", "Personne d'autre n'était venu le dire. Cela se retiendra."],
  deja: ["Cela, on le sait déjà.", "Rien de neuf : la chose est connue chez les miens.", "Cela a déjà été dit, et payé."],
  indifferent: ["Cela ne me regarde pas.", "Qu'est-ce que j'en ferais ?", "Il faudra trouver quelqu'un que cela intéresse."],
  protege: ["Cela touche les miens. Ils sauront qui en fait commerce.", "Mauvaise porte : on ne vend pas les miens."],
  soi: ["C'est donc de moi qu'il s'agit. Cela ne s'oubliera pas."],
  sans_renom: ["Il faudrait d'abord avoir fait quelque chose pour les miens.", "Pas encore. Cela se mérite."],
  plafond: ["J'ai déjà beaucoup donné. Il faut voir quelqu'un d'autre des miens.", "Pas davantage, pas de ma part."],
  rien: ["Là, je n'ai rien qui puisse servir.", "Je n'ai rien de tel à offrir."],
} as const;

export const ACCORDS_FR = {
  secret_institution: (nom: string, veut: string) => `Entre nous, voici ce que l'on veut vraiment (${nom}) : ${veut}.`,
  secret_faction: (texte: string) => `Cela ne sort pas d'ici. ${texte}`,
  secret_tort: (victime: string) => `On cherche encore qui a fait du tort à cette personne : ${victime}. Un nom vaudrait cher.`,
  adresse: (lieu: string) => `Il y a une porte que peu de gens connaissent. Le nom à retenir : ${lieu}.`,
  lecon: "Tu as fait assez pour les miens. Viens quand tu veux : je t'apprendrai ce que je sais.",
  service: "L'affaire est classée. La garde a mieux à faire.",
  recette: (objet: string) => `Voici comment cela se fait, et chez qui trouver de quoi. L'objet : ${objet}.`,
};
/** Ce que le moteur ajoute au fait du tour, hors des guillemets. */
export const SUITES_FR = {
  gain: (nom: string, prix: string) => `${nom} verse ${prix} au personnage.`,
  renom: (groupe: string, n: number) => `Le renom du personnage monte auprès de ce groupe : ${groupe} (+${n}).`,
  depense: (groupe: string, n: number) => `Le personnage dépense ${n} de renom auprès de ce groupe : ${groupe}.`,
  recette: (objet: string) => `Le personnage tient désormais la recette de cet objet : ${objet}. Ses matières se trouvent chez n'importe quel marchand.`,
};
