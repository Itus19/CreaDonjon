/**
 * V3.2-108 — Les motifs (specs/intrigues.md §3, ADR 0127).
 *
 * Ce qui pousse une personne, dans une liste fermée que le moteur sait lire :
 * le casting d'une intrigue choisit son instigateur d'après ce motif. Les
 * neuf premiers viennent de l'analyse de 750 quêtes de Doran et Parberry
 * (2011) ; les quatre derniers, un monde médiéval-fantastique les réclame.
 *
 * Les aspirations en texte libre du bloc `personality` restent pour le récit :
 * le moteur ne lit jamais un texte libre.
 */
export const MOTIVES = [
  "knowledge",
  "comfort",
  "reputation",
  "serenity",
  "protection",
  "conquest",
  "wealth",
  "ability",
  "equipment",
  "revenge",
  "faith",
  "love",
  "duty",
] as const;
export type Motive = (typeof MOTIVES)[number];
