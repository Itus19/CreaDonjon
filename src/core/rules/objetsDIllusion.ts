/**
 * V4-196 (brique G2) — les illusions que pose un objet ou une créature plutôt
 * qu'un sort : le Tarot fantasmagorique (une lame tirée au d100 par le serveur)
 * et la Mimique (Changement d'aspect). Fonctions PURES ; les dés viennent du
 * serveur (règle 8).
 *
 * SRD 5.2.1 FR, « Tarot fantasmagorique » : l'illusion d'une créature,
 * inoffensive, persiste jusqu'à sa dissipation ; toute interaction physique la
 * perce ; l'action Étude la perce sur un test d'Intelligence (Investigation)
 * DD 15. Un jeu complet a 34 lames.
 *
 * SRD 5.2.1 FR, « Mimique » : Changement d'aspect (objet de taille M ou P) ;
 * Engluage, forme d'objet : qui la touche lui adhère, Agrippé (évasion DD 13).
 * Le SRD ne donne aucun DD pour reconnaître la mimique sous sa forme d'objet :
 * le moteur prend 10 + sa Discrétion (+5), soit 15 (choix du moteur, V4-196).
 */

/** La table « Tarot fantasmagorique » : 01–03 Archimage … 97–00 la personne qui a tiré la carte. */
export const LAMES_DU_TAROT: readonly { de: number; a: number; apparence: string }[] = [
  "un archimage",
  "un assassin",
  "un basilic",
  "un berserker",
  "un capitaine bandit",
  "un chevalier",
  "un combattant gnoll",
  "un combattant gobelin",
  "un combattant gobelours",
  "un combattant hobgobelin",
  "un combattant kobold",
  "un dragon rouge adulte",
  "un druide",
  "un ecclésiastique",
  "une érinye",
  "un ettin",
  "un géant des collines",
  "un géant des nuages",
  "un géant du feu",
  "un géant du givre",
  "un golem de fer",
  "une guenaude nocturne",
  "un incube",
  "une liche",
  "une méduse",
  "un naga gardien",
  "un ogre",
  "un oni",
  "une succube",
  "un troll",
  "un vétéran",
  "une vouivre",
  "le double de la personne qui a tiré la lame",
].map((apparence, i, toutes) => ({ de: i * 3 + 1, a: i === toutes.length - 1 ? 100 : i * 3 + 3, apparence }));

export const TAROT = { cle: "deck-of-illusions", nom: "Tarot fantasmagorique", dd: 15, lames: 34 } as const;

/** La lame que montre ce d100 (1 à 100). */
export function lameDuTarot(d100: number): string {
  const n = Math.min(100, Math.max(1, Math.trunc(d100)));
  return LAMES_DU_TAROT.find((l) => n >= l.de && n <= l.a)!.apparence;
}

export const MIMIQUE = { cle: "mimic", nom: "Mimique", dd: 15, evasionDd: 13 } as const;

/** Ce que dit le geste qui touche une mimique déguisée : elle se révèle et adhère (Engluage). */
export function phraseDEngluage(qui: string, apparence: string, evasionDd: number): string {
  return `${qui} touche ${apparence} : c'est une mimique, qui se révèle et adhère à ${qui}, Agrippé·e (évasion DD ${evasionDd}, avec Désavantage).`;
}
