import { cleDEtat } from "./etats";
import { degatsDeChute } from "./survival";

/**
 * V4-182 (esquisse A) — une créature en l'air à la table : une marque sur sa
 * ligne de combat, `en_vol:<mètres>`, comme l'esquive ou l'aide. Elle reste
 * d'un tour à l'autre (aucun changement de tour ne l'éteint) ; « Marcher » ou
 * descendre à 0 m la retire. À terre ou neutralisée en l'air, la créature
 * tombe de sa hauteur (glossaire : Vol) : le MJ lance la chute.
 */
export const MARQUE_EN_VOL = "en_vol";
/** Un cran des flèches ▲▼ de la capsule : une case. */
export const PAS_DE_HAUTEUR = 1.5;
/** Plus haut, la chute ne fait pas plus mal (20d6 à 60 m) : une borne pour la saisie. */
export const HAUTEUR_MAX = 150;

/** Les états qui font tomber une créature en vol : À terre, et ceux qui la neutralisent. */
export const ETATS_QUI_FONT_TOMBER = ["prone", "incapacitated", "unconscious", "paralyzed", "petrified", "stunned"];

const arrondi = (m: number) => Math.round(m * 2) / 2;

export function marqueEnVol(metres: number): string {
  return `${MARQUE_EN_VOL}:${arrondi(metres)}`;
}

function lireMarque(c: unknown): number | null {
  if (typeof c !== "string" || !c.startsWith(`${MARQUE_EN_VOL}:`)) return null;
  const m = Number(c.slice(MARQUE_EN_VOL.length + 1));
  return Number.isFinite(m) && m > 0 ? m : null;
}

/** La hauteur de la créature (mètres), ou `null` si elle n'est pas en l'air. */
export function hauteurEnVol(conditions: unknown): number | null {
  if (!Array.isArray(conditions)) return null;
  for (const c of conditions) {
    const m = lireMarque(c);
    if (m !== null) return m;
  }
  return null;
}

/** Les états avec la nouvelle hauteur ; `null` ou 0 m : elle se pose (la marque tombe). */
export function avecHauteur(conditions: readonly string[], metres: number | null): string[] {
  const sans = conditions.filter((c) => !c.startsWith(`${MARQUE_EN_VOL}:`));
  return metres !== null && arrondi(metres) > 0 ? [...sans, marqueEnVol(Math.min(metres, HAUTEUR_MAX))] : sans;
}

/** Le nom de la marque à l'écran (« En l'air : 6 m »), ou `null` pour un autre état. */
export function libelleEnVol(condition: string): string | null {
  const m = lireMarque(condition);
  return m === null ? null : `En l'air : ${String(m).replace(".", ",")} m`;
}

/** La chute qui attend : en l'air ET à terre ou neutralisée ; 1d6 par 3 m (20d6 au plus). */
export function chuteALaTable(conditions: readonly string[]): { metres: number; des: number } | null {
  const metres = hauteurEnVol(conditions);
  if (metres === null) return null;
  const cles = conditions.map(cleDEtat);
  if (!cles.some((c) => ETATS_QUI_FONT_TOMBER.includes(c))) return null;
  return { metres, des: degatsDeChute({ metres }).des };
}
