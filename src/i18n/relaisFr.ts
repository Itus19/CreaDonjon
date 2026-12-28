/**
 * V4-214 — Les mots des routes : comment se dit chaque cran de trafic, et les
 * enseignes des relais. Du texte seulement ; le moteur choisit.
 */
export const TRAFIC_FR = {
  desert: "Presque personne n'y passe : l'herbe a repris la chaussée et les ornières sont vieilles.",
  peu_frequente: "Peu de monde y passe : quelques traces de pas, de loin en loin une charrette.",
  ordinaire: "On y croise du monde sans s'y bousculer : des gens du pays, un colporteur, une charrette de foin.",
  frequente: "Beaucoup de monde y passe : des chariots, des troupeaux, des gens à pied, et des relais pour les loger.",
  grand_axe: "C'est un grand axe : les convois s'y suivent du matin au soir, et on y entend parler les gens de tout le pays.",
} as const;

export const ROUTE_MAL_GARDEE_FR = "Personne ne semble la garder.";

/** « Relais » d'abord : le nom dit au moteur que le lieu est une auberge (`placeTypeOf`). */
export const ENSEIGNES_DE_RELAIS_FR = {
  sujets: ["du Cerf", "du Sanglier", "du Bœuf", "du Cheval", "du Renard", "du Héron", "du Loup", "du Coq", "de l'Ours", "du Bélier", "du Hibou", "du Lièvre"],
  suites: ["blanc", "noir", "roux", "gris", "couché", "dormant", "boiteux", "couronné", "bleu", "sans queue", "assoiffé", "bavard"],
} as const;
