import type { WeaponData } from "./srdMapping";
import type { FrappeDuMoine, TechniqueDuMoine } from "../schemas/techniquesDuMoine";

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

/**
 * La frappe à mains nues de toute créature, hors Arts martiaux (SRD 5.2) : 1 + Force contondants, sans dé
 * (la formule « 1 », le modificateur de Force ajouté comme pour toute arme ; un critique ne double rien).
 */
export function frappeSansArtsMartiaux(): WeaponData {
  return { damageDice: "1", damageType: "bludgeoning", versatileDamageDice: null, properties: [PROPRIETE_MAINS_NUES], isRanged: false, masteryKey: null };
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

/** Ce que la phrase du solo garde pour une attaque du moine, et ce qu'elle écarte (dit au joueur). */
export interface ChoixDuMoine {
  frappe: FrappeDuMoine | null;
  techniques: TechniqueDuMoine[];
  ecartes: string[];
}

/**
 * À la pose d'une attaque : la frappe d'action Bonus ou du Déluge (à mains
 * nues seulement), et les techniques jouées si le coup porte. Frappe
 * étourdissante : arme de Moine ou mains nues ; Paume vibratoire : mains nues ;
 * Technique de la Paume : une frappe du Déluge seulement (SRD 5.2.1).
 * `null` : rien de moine dans la phrase, ou une arme qui n'en est pas une.
 */
export function choixDuMoineALaPose(texte: string, aptitudes: readonly string[], arme: { mainsNues: boolean; armeDeMoine: boolean }): ChoixDuMoine | null {
  if (!arme.mainsNues && !arme.armeDeMoine) return null;
  const gestes = gestesDeLaPhrase(texte, gestesPermis(aptitudes));
  if (gestes.length === 0) return null;
  const ecartes: string[] = [];
  let frappe: FrappeDuMoine | null = null;
  if (gestes.includes("flurry") || gestes.includes("bonus_strike")) {
    if (arme.mainsNues) frappe = gestes.includes("flurry") ? "flurry" : "bonus";
    else ecartes.push(`${gestes.includes("flurry") ? "Déluge de coups" : "Frappe en action Bonus"} écarté : à mains nues seulement`);
  }
  const techniques: TechniqueDuMoine[] = [];
  if (gestes.includes("stunning")) techniques.push("stunning");
  for (const t of ["addle", "push", "topple"] as const) {
    if (!gestes.includes(t)) continue;
    if (frappe === "flurry") techniques.push(t);
    else ecartes.push("Technique de la Paume écartée : seulement sur une frappe du Déluge de coups");
  }
  if (gestes.includes("quivering")) {
    if (arme.mainsNues) techniques.push("quivering");
    else ecartes.push("Paume vibratoire écartée : à mains nues seulement");
  }
  return { frappe, techniques, ecartes };
}

/** La Plénitude physique (Credo de la Paume, niveau 6). */
export const PLENITUDE_PHYSIQUE = "open-hand-wholeness-of-body";

/** Un geste du moine dit par une phrase libre du solo : l'aptitude et son activation. */
export interface GesteLibreDuMoine {
  regle: string;
  activation: string;
  nom: string;
}

const FIN_DES_VIBRATIONS = /(achev|mets?\s+fin|met\s+fin|fais\s+[ée]clater|d[ée]clench|lib[èe]re).{0,40}vibration|vibrations?.{0,40}(achev|fin\b|[ée]clat|d[ée]clench)/i;

/**
 * Patience défensive, Porté par le vent (avec un point de Credo quand la
 * phrase le dit : « en dépensant du Credo », « avec un point »), Plénitude
 * physique, et la fin de la Paume vibratoire. `null` : rien de cela, ou une
 * aptitude absente de la fiche.
 */
export function gesteLibreDuMoine(texte: string, aptitudes: readonly string[]): GesteLibreDuMoine | null {
  const avecCredo = /credo|un\s+point|1\s+point/i.test(texte);
  if (aptitudes.includes(PAUME_VIBRATOIRE) && FIN_DES_VIBRATIONS.test(texte)) return { regle: PAUME_VIBRATOIRE, activation: "quivering-palm-end", nom: "Paume vibratoire" };
  if (aptitudes.includes(PLENITUDE_PHYSIQUE) && /pl[ée]nitude\s+physique/i.test(texte)) return { regle: PLENITUDE_PHYSIQUE, activation: "wholeness-of-body", nom: "Plénitude physique" };
  if (aptitudes.includes(CREDO) && /patience\s+d[ée]fensive/i.test(texte))
    return { regle: CREDO, activation: avecCredo ? "patient-defense-focus" : "patient-defense", nom: avecCredo ? "Patience défensive (1 point de Credo)" : "Patience défensive" };
  if (aptitudes.includes(CREDO) && /port[ée]e?\s+par\s+le\s+vent/i.test(texte))
    return { regle: CREDO, activation: avecCredo ? "step-of-the-wind-focus" : "step-of-the-wind", nom: avecCredo ? "Porté par le vent (1 point de Credo)" : "Porté par le vent" };
  return null;
}

// --- Marques posées sur la ligne de la cible (limites comblées, V4-172) -------------------------

/**
 * Frappe étourdissante sauvegardée : « le prochain jet d'attaque contre la cible
 * a l'Avantage » jusqu'au début du prochain tour du moine. Une marque sur la
 * ligne de la cible, `moine:ouverture:<ligne du moine>`, lue à toute attaque
 * (solo et table, la cible PNJ comme PJ) par `advantageFromMarkers`, consommée
 * par la première attaque, éteinte au début du tour du moine.
 */
export function marqueDOuverture(sourceLigne: string): string {
  return `moine:ouverture:${sourceLigne}`;
}

export function sourceDOuverture(condition: string): string | null {
  const m = /^moine:ouverture:(.+)$/.exec(condition);
  return m ? m[1]! : null;
}

/**
 * Hésitation (Technique de la Paume) : « pas d'attaque d'Opportunité jusqu'au
 * début de son tour suivant ». Une marque sur la ligne de la cible, éteinte au
 * début de SON tour ; sa Réaction reste libre pour tout le reste.
 */
export const MARQUE_HESITATION = "moine:hesite";

/** Les marques du moine qui tombent à ce changement de tour : l'ouverture au début du tour du moine, l'hésitation au début du tour de son porteur. */
export function marquesDuMoineEteintes(conditions: readonly string[], p: { startingSource: string | null; bearer?: string }): string[] {
  return conditions.filter((c) => {
    if (c === MARQUE_HESITATION) return p.bearer !== undefined && p.bearer === p.startingSource;
    const source = sourceDOuverture(c);
    return source !== null && source === p.startingSource;
  });
}

/**
 * Déviation d'assaut (renvoi) : « une créature à 1,50 m de vous si l'attaque
 * était au corps à corps, ou à 18 m qui n'est pas derrière un Abri total si
 * elle était à distance ». L'assaillant visé : à 1,50 m (cases voisines,
 * diagonales comprises), le renvoi vaut toujours ; plus loin, l'attaque était à
 * distance : 18 m au plus, sans Abri total. Une position inconnue (pas de plan) :
 * la table tranche, le renvoi joue.
 */
export function renvoiPossible(p: { moine: { x: number; y: number } | null; assaillant: { x: number; y: number } | null; abriTotal: boolean }): boolean {
  if (!p.moine || !p.assaillant) return true;
  const d = Math.max(Math.abs(p.moine.x - p.assaillant.x), Math.abs(p.moine.y - p.assaillant.y));
  if (d <= 1.5 + 1e-9) return true;
  return d <= 18 + 1e-9 && !p.abriTotal;
}

/** L'effet « Emporte quelqu'un » (Porté par le vent, avec Credo accru). */
export const EFFET_EMPORTE = "wind-carry";

/**
 * Porté par le vent avec Credo accru : « une créature consentante dans un
 * rayon de 1,50 m, de taille G ou inférieure », déplacée avec le moine jusqu'à
 * la fin de son tour. Le moteur ne demande pas laquelle : il prend la seule
 * alliée debout au contact de la place d'où le moine part (cases voisines,
 * diagonales comprises), de taille G au plus (inconnue : Moyenne). Deux
 * alliées ou plus : aucune, la table choisit à la main. Rend l'identifiant de
 * sa ligne, ou `null`.
 */
export function emporteeParLeVent(p: {
  moineId: string;
  depart: { x: number; y: number };
  lignes: readonly { id: string; allie: boolean; pv: number | null; taille?: string | null; place: { x: number; y: number } | null }[];
}): string | null {
  const proches = p.lignes.filter(
    (l) =>
      l.id !== p.moineId &&
      l.allie &&
      (l.pv ?? 1) > 0 &&
      l.taille !== "huge" &&
      l.taille !== "gargantuan" &&
      l.place !== null &&
      Math.max(Math.abs(l.place.x - p.depart.x), Math.abs(l.place.y - p.depart.y)) <= 1.5 + 1e-9,
  );
  return proches.length === 1 ? proches[0]!.id : null;
}
