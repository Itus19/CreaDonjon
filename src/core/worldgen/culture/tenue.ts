import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { productionDuBiome } from "../../economie/familles";
import { cultureDuPeuple } from "./peuple";
import { temperatureDe, v0 } from "./tirage";

/**
 * V4-270 (`specs/societes.md` §1.6) — la tenue d'une ville, déduite et jamais
 * tirée : le climat, la valeur `modesty`, la bienséance et le rang, la
 * richesse. Elle se dit en quatre mots fermés. Le froid couvre tout le monde
 * dehors, quelle que soit la pudeur ; les jours de fête, la parure monte d'un
 * cran. Module PUR.
 */

export const CORPS = ["nude", "barely", "light", "covered", "head_to_toe"] as const;
export type Corps = (typeof CORPS)[number];
export const TETES = ["bare", "coiffed", "covered", "veiled"] as const;
export type Tete = (typeof TETES)[number];
export const PARURES = ["none", "sober", "rich", "body_marks"] as const;
export type Parure = (typeof PARURES)[number];
export const MATIERES = ["wool", "linen", "leather", "fur", "silk"] as const;
export type Matiere = (typeof MATIERES)[number];

export interface Tenue {
  corps: Corps;
  tete: Tete;
  parure: Parure;
  matiere: Matiere;
}

type VilleDeTenue = Pick<SettlementBlockData, "seed" | "biome" | "climate" | "wealth" | "history_present">;

/** Ce que le corps montre d'après la seule pudeur (`modesty` haute : le corps montré). */
function corpsDeLaPudeur(m: number): Corps {
  if (m >= 0.6) return "nude";
  if (m >= 0.2) return "barely";
  if (m >= -0.2) return "light";
  if (m >= -0.6) return "covered";
  return "head_to_toe";
}

/** Par grand froid, dehors, on va au moins couvert. */
const FROID_QUI_COUVRE = 2;
const FROID_LEGER = 10;

function matiereDe(ville: VilleDeTenue, t: number): Matiere {
  if (t <= FROID_QUI_COUVRE) return "fur";
  const p = productionDuBiome(ville.biome);
  if (ville.wealth === "reputee" && p.luxury >= 2 && t >= 15) return "silk";
  if (t <= FROID_LEGER || (p.livestock >= 2 && t <= 15)) return "wool";
  if (p.grain <= 1 && p.meat >= 2) return "leather";
  return "linen";
}

/**
 * La tenue qu'on porte dans cette ville. `dedans` : à l'étuve ou chez soi, où
 * le froid ne couvre plus ; `fete` : un jour de fête, la parure monte d'un cran.
 */
export function tenueDeLaVille(ville: VilleDeTenue, options: { dedans?: boolean; fete?: boolean } = {}): Tenue {
  const t = temperatureDe(ville);
  let corps = corpsDeLaPudeur(v0(ville, "modesty"));
  if (!options.dedans && t <= FROID_QUI_COUVRE && CORPS.indexOf(corps) < CORPS.indexOf("covered")) corps = "covered";
  else if (!options.dedans && t <= FROID_LEGER && CORPS.indexOf(corps) < CORPS.indexOf("light")) corps = "light";
  const reserve = 0.5 * v0(ville, "decorum") + 0.3 * v0(ville, "purity") + 0.2 * v0(ville, "piety") - 0.3 * v0(ville, "modesty");
  const tete: Tete = reserve >= 0.55 ? "veiled" : reserve >= 0.2 ? "covered" : reserve >= -0.2 ? "coiffed" : "bare";
  const rang = v0(ville, "rank");
  let parure: Parure = cultureDuPeuple(ville).majorite === "body_mark" ? "body_marks" : ville.wealth === "reputee" && rang >= 0 ? "rich" : ville.wealth === "modeste" && rang < -0.3 ? "none" : "sober";
  if (options.fete) parure = parure === "none" ? "sober" : parure === "sober" ? "rich" : parure;
  return { corps, tete, parure, matiere: matiereDe(ville, t) };
}
