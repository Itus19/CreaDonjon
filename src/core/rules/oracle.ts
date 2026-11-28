import type { Rng } from "../dice/rng";

/**
 * V3.2-101 (ADR 0125) — l'oracle oui/non du moteur.
 *
 * Certaines actions libres ne testent aucune compétence du personnage, mais
 * leur issue dépend d'un monde que rien ne fixe encore : « y a-t-il une porte
 * de derrière ? », « le marché est-il ouvert ? ». Sans oracle, c'est le
 * modèle qui tranche (manque M8 du backlog du solo). Ici, comme un MJ qui
 * lance un dé derrière l'écran, le modèle ne fait que classer la probabilité
 * dans une liste fermée ; le serveur lance le d20 et ce module dit la
 * réponse (règle absolue 8 : jamais un nombre ni une issue venus du modèle).
 *
 * Les seuils : la réponse est oui si le d20 atteint le seuil, avec une marge
 * de deux de chaque côté pour les « mais », et les extrêmes pour les « et ».
 */

export const ORACLE_LIKELIHOODS = ["improbable", "incertain", "probable"] as const;
export type OracleLikelihood = (typeof ORACLE_LIKELIHOODS)[number];

export type OracleAnswer = "oui_et" | "oui" | "oui_mais" | "non_mais" | "non" | "non_et";

/** Oui à partir de ce résultat : 30 %, 50 % et 70 % de oui sur un d20. */
const YES_FROM: Record<OracleLikelihood, number> = { improbable: 15, incertain: 11, probable: 7 };

/** Largeur de la bande « mais », de chaque côté du seuil. */
const MARGE_MAIS = 2;

export function oracleAnswer(likelihood: OracleLikelihood, d20: number): OracleAnswer {
  if (d20 >= 20) return "oui_et";
  if (d20 <= 1) return "non_et";
  const seuil = YES_FROM[likelihood];
  if (d20 >= seuil) return d20 < seuil + MARGE_MAIS ? "oui_mais" : "oui";
  return d20 >= seuil - MARGE_MAIS ? "non_mais" : "non";
}

export interface OracleDraw {
  likelihood: OracleLikelihood;
  d20: number;
  answer: OracleAnswer;
}

/** Le tirage : le d20 vient de la source d'entropie du serveur (`serverRng`), jamais de `Math.random`. */
export function consultOracle(likelihood: OracleLikelihood, rng: Rng): OracleDraw {
  const d20 = rng.nextInt(20) + 1;
  return { likelihood, d20, answer: oracleAnswer(likelihood, d20) };
}

const ANSWER_TEXT: Record<OracleAnswer, string> = {
  oui_et: "OUI, ET — oui, avec un avantage inattendu",
  oui: "OUI",
  oui_mais: "OUI, MAIS — oui, avec une complication ou un prix",
  non_mais: "NON, MAIS — non, avec une consolation ou une piste",
  non: "NON",
  non_et: "NON, ET — non, et la situation empire un peu",
};

/** Le début de tout fait d'oracle : le contexte du tour y reconnaît qu'il faut la consigne (`ORACLE_INSTRUCTION`). */
export const ORACLE_FACT_PREFIX = "Oracle du moteur";

/** Le fait du tour, montré dans le fil et donné au narrateur : la probabilité, le dé, la réponse. */
export function oracleFact(draw: OracleDraw): string {
  return `${ORACLE_FACT_PREFIX} (jugé ${draw.likelihood}, d20 : ${draw.d20}) : ${ANSWER_TEXT[draw.answer]}.`;
}

/**
 * La consigne du narrateur, une seule fois par tour. Le wiki reste
 * prioritaire (ADR 0104) : l'oracle ne répond qu'à ce que le monde ne fixe
 * pas encore.
 */
export const ORACLE_INSTRUCTION =
  "Consigne : l'oracle du moteur a tranché l'action du joueur. Raconte cette réponse sans la changer : un « oui » se réalise, un « non » ne se réalise pas, un « mais » ajoute la complication ou la consolation, un « et » l'amplifie. Seul ce que le wiki établit déjà (description, pièces, secrets du MJ) l'emporte sur elle.";
