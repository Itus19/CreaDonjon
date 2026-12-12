import type { WeaponData } from "./srdMapping";

/**
 * V4-172 — le moine, en fonctions PURES : les armes de Moine, la frappe à
 * mains nues au dé d'Arts martiaux, le Déluge de coups compté dans le tour,
 * les choix de la phrase en solo et ce que l'Initiative rend.
 *
 * Le dé d'Arts martiaux vient de la fiche (cible `martial_arts.die`, posée
 * seulement sans armure ni bouclier) : rien ici ne connaît la classe.
 */

export const ARTS_MARTIAUX = "monk-martial-arts";
export const CREDO = "monk-monks-focus";
export const DEVIATION = "monk-deflect-attacks";
export const PARADE_ENERGETIQUE = "monk-deflect-energy";
export const FRAPPE_ETOURDISSANTE = "monk-stunning-strike";
export const CREDO_ACCRU = "monk-heightened-focus";
export const TECHNIQUE_DE_LA_PAUME = "open-hand-technique";
export const PAUME_VIBRATOIRE = "open-hand-quivering-palm";
export const DEFENSE_SUPERIEURE = "monk-superior-defense";
/** L'effet de la Défense supérieure : il tombe sous Neutralisé, comme la Forme sauvage (`formeSauvageAuTour.ts`). */
export const EFFET_DEFENSE_SUPERIEURE = "superior-defense";

/** La ressource des points de Credo (`resources` de la fiche Credo du Moine). */
export const RESSOURCE_CREDO = "focus";
/** L'effet qui dure posé sur la créature qui vibre (Paume vibratoire). */
export const EFFET_VIBRATIONS = "quivering-palm";

/**
 * La propriété que porte une arme de Moine (ou la frappe à mains nues) tant
 * que les Arts martiaux s'appliquent : lue comme Finesse pour la
 * caractéristique (`weaponAttackAbility`), et par `when.wielding` (Frappe
 * étourdissante : « une arme de Moine ou à mains nues »).
 */
export const PROPRIETE_ARTS_MARTIAUX = "martial-arts";
/** La propriété de la frappe à mains nues elle-même (Paume vibratoire : « à mains nues »). */
export const PROPRIETE_MAINS_NUES = "unarmed";

/** Une arme de Moine : une arme courante de corps à corps, ou une arme de guerre de corps à corps Légère. */
export function estArmeDeMoine(w: Pick<WeaponData, "isRanged" | "category" | "properties">): boolean {
  if (w.isRanged) return false;
  if (w.category === "simple") return true;
  return w.category === "martial" && w.properties.includes("light");
}

/** La moyenne d'une formule `NdM` ; `null` pour une autre forme (jamais remplacée). */
function moyenne(formule: string): number | null {
  const m = /^(\d*)d(\d+)$/i.exec(formule.trim());
  if (!m) return null;
  const n = m[1] === "" ? 1 : Number(m[1]);
  return (n * (Number(m[2]) + 1)) / 2;
}

/** Le dé d'Arts martiaux remplace les dégâts de l'arme s'il fait mieux en moyenne (« vous pouvez lancer 1d6 à la place »). */
function meilleursDegats(formule: string, de: number): string {
  const actuelle = moyenne(formule);
  return actuelle !== null && actuelle >= (de + 1) / 2 ? formule : `1d${de}`;
}

/**
 * Une arme tenue par un moine sous Arts martiaux : une arme de Moine gagne la
 * propriété `martial-arts` (Dextérité permise) et le dé d'Arts martiaux quand
 * il fait mieux ; une autre arme reste telle quelle.
 */
export function sousArtsMartiaux(w: WeaponData, de: number): WeaponData {
  if (!estArmeDeMoine(w)) return w;
  return {
    ...w,
    damageDice: meilleursDegats(w.damageDice, de),
    versatileDamageDice: w.versatileDamageDice === null ? null : meilleursDegats(w.versatileDamageDice, de),
    properties: [...w.properties, PROPRIETE_ARTS_MARTIAUX],
  };
}

/**
 * La frappe à mains nues d'un moine, en arme : le dé d'Arts martiaux,
 * contondants (de force avec Frappes renforcées, qui en laissent le choix :
 * le moteur prend la force, que presque rien ne résiste).
 */
export function frappeDuMoine(de: number, renforcee: boolean): WeaponData {
  return {
    damageDice: `1d${de}`,
    damageType: renforcee ? "force" : "bludgeoning",
    versatileDamageDice: null,
    properties: [PROPRIETE_ARTS_MARTIAUX, PROPRIETE_MAINS_NUES],
    isRanged: false,
    masteryKey: null,
  };
}

/** Les Arts martiaux ne valent que si le moine ne tient que des armes de Moine (rien, ou seulement elles). */
export function artsMartiauxPermis(armesTenues: readonly Pick<WeaponData, "isRanged" | "category" | "properties">[]): boolean {
  return armesTenues.every(estArmeDeMoine);
}

// --- le Déluge de coups, compté dans le tour ---------------------------------------

/**
 * Le Déluge ouvert ce tour, rangé dans les usages « une fois » du tour
 * (`turn_usage.once`) : `<tour>|<frappes restantes>`. Rien de neuf dans le
 * budget du tour, dont la base contrôle les clés.
 */
export const ONCE_DELUGE = "moine:deluge";

/** Deux frappes ; trois avec Credo accru (niveau 10). */
export function frappesDuDeluge(aptitudes: readonly string[]): number {
  return aptitudes.includes(CREDO_ACCRU) ? 3 : 2;
}

/** Les frappes du Déluge qui restent ce tour (0 : aucun Déluge ouvert ce tour). */
export function frappesRestantes(once: Readonly<Record<string, string>>, stamp: string): number {
  const v = once[ONCE_DELUGE];
  if (!v) return 0;
  const [quand, n] = v.split("|");
  return quand === stamp ? Math.max(0, Number(n) || 0) : 0;
}

/** Ouvrir le Déluge (le point de Credo et l'action Bonus se paient ailleurs). */
export function ouvrirLeDeluge(once: Readonly<Record<string, string>>, stamp: string, frappes: number): Record<string, string> {
  return { ...once, [ONCE_DELUGE]: `${stamp}|${frappes}` };
}

/** Une frappe du Déluge de faite ; `faite: false` s'il n'en restait plus (signalé, jamais bloquant). */
export function frapperDuDeluge(once: Readonly<Record<string, string>>, stamp: string): { once: Record<string, string>; faite: boolean } {
  const restantes = frappesRestantes(once, stamp);
  if (restantes <= 0) return { once: { ...once }, faite: false };
  return { once: { ...once, [ONCE_DELUGE]: `${stamp}|${restantes - 1}` }, faite: true };
}

// --- la phrase du solo ---------------------------------------------------------------

export type GesteDuMoine = "flurry" | "bonus_strike" | "stunning" | "addle" | "push" | "topple" | "quivering";

const MOTS: Record<GesteDuMoine, RegExp> = {
  flurry: /d[ée]luge(\s+de\s+coups)?|rafale\s+de\s+coups/i,
  bonus_strike: /(action\s+bonus|en\s+plus|second\s+coup|autre\s+coup)/i,
  stunning: /[ée]tourdi(r|ssante|s|t)?\b|[ée]tourdissant/i,
  addle: /h[ée]sitation|d[ée]s[ée]quilibr/i,
  push: /bourrade|repouss/i,
  topple: /renvers|faire\s+tomber|le\s+faire\s+chuter|[àa]\s+terre/i,
  quivering: /paume\s+vibratoire|vibrations?/i,
};

/** Les gestes de moine que nomme la phrase, parmi ceux que la fiche permet. Une seule Technique de la Paume (la première nommée). */
export function gestesDeLaPhrase(texte: string, permis: readonly GesteDuMoine[]): GesteDuMoine[] {
  const trouves = (Object.keys(MOTS) as GesteDuMoine[]).filter((g) => permis.includes(g) && MOTS[g].test(texte));
  const techniques: GesteDuMoine[] = ["addle", "push", "topple"];
  const premiere = trouves.filter((g) => techniques.includes(g)).sort((a, b) => texte.search(MOTS[a]) - texte.search(MOTS[b]))[0];
  return trouves.filter((g) => !techniques.includes(g) || g === premiere);
}

/** Ce que la fiche du moine permet de nommer. */
export function gestesPermis(aptitudes: readonly string[]): GesteDuMoine[] {
  return [
    ...(aptitudes.includes(ARTS_MARTIAUX) ? (["bonus_strike"] as const) : []),
    ...(aptitudes.includes(CREDO) ? (["flurry"] as const) : []),
    ...(aptitudes.includes(FRAPPE_ETOURDISSANTE) ? (["stunning"] as const) : []),
    ...(aptitudes.includes(TECHNIQUE_DE_LA_PAUME) ? (["addle", "push", "topple"] as const) : []),
    ...(aptitudes.includes(PAUME_VIBRATOIRE) ? (["quivering"] as const) : []),
  ];
}

/** La variante de l'activation Technique de la Paume pour un geste. */
export const VARIANTE_DE_TECHNIQUE: Partial<Record<GesteDuMoine, string>> = { addle: "addle", push: "push", topple: "topple" };

/**
 * Attaques lestes : le DD de la Lutte et de la Bousculade d'un moine sous Arts
 * martiaux se calcule avec la Dextérité si elle est meilleure (« vous pouvez »).
 */
export function modDeLutte(sheet: { abilities: { str: { mod: number }; dex: { mod: number } }; martialArtsDie?: number }): number {
  return sheet.martialArtsDie !== undefined ? Math.max(sheet.abilities.str.mod, sheet.abilities.dex.mod) : sheet.abilities.str.mod;
}

/**
 * Le dé d'Arts martiaux d'après le niveau de Moine (colonne de la table du
 * moine) : pour les formules qui le lancent hors d'une attaque (Métabolisme
 * surnaturel, Déviation d'assaut, Plénitude physique), même en armure.
 * 0 : pas de niveau de Moine.
 */
export function deDuNiveauDeMoine(niveau: number): number {
  if (niveau <= 0) return 0;
  return niveau >= 17 ? 12 : niveau >= 11 ? 10 : niveau >= 5 ? 8 : 6;
}
