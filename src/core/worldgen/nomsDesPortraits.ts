/** Les portraits d'une société (`specs/societes.md` §1.8), à part de leur calcul : la page de la ville les cite. Module PUR. */
export const PORTRAITS = [
  "naturist", "modest", "ascetic", "festive", "devout", "oathbound", "legalist", "feuding", "warrior", "peaceful", "mercantile",
  "hospitable", "closed", "keepers_of_the_dead", "tombless", "woodland", "builder", "lettered", "pure", "equal", "corpse_eating",
] as const;
export type Portrait = (typeof PORTRAITS)[number];
