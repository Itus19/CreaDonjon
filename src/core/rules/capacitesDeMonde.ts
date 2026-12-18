/**
 * V4-110 (brique E12, `docs/briques-de-regles.md`) — les capacités de monde.
 *
 * Une partie de ce qu'une règle accorde n'est ni un jet ni un nombre :
 * respirer sous l'eau, tomber lentement, marcher sur l'eau, finir son repos
 * long en quatre heures, se cacher derrière plus grand que soi, ne rien
 * entendre, voir dans les ténèbres. Chacune est une ÉTIQUETTE FERMÉE, posée
 * comme une cible de modificateur (`set` à 1, ou une portée en mètres pour la
 * vue) : la fiche (`characterSheet()`) les rassemble dans
 * `worldCapabilities`, et un seul module les lit chacune (`LECTEUR_DE_CAPACITE`).
 *
 * Une capacité nouvelle entre ici au troisième cas concret (règle des trois),
 * avec son lecteur et son test ; jamais de texte libre. Fonctions pures.
 */

export const WORLD_CAPABILITIES = [
  /** Respirer sous l'eau (Cape de la raie manta, Respiration aquatique) : ne se noie pas. */
  "breathe.water",
  /** Tomber lentement (Anneau de feuille morte, Feuille morte) : aucune chute ne blesse. */
  "fall.slow",
  /** Marcher sur un liquide comme sur un sol ferme (Anneau de marche sur l'eau) : ni nage ni noyade en surface. */
  "walk.water",
  /** Transe (elfe) : le repos long se termine en quatre heures. */
  "rest.trance",
  /** Discrétion naturelle (halfelin) : se cacher derrière une créature plus grande d'une taille au moins. */
  "hide.behind_larger",
  /** Ne rien entendre (Assourdi) : un test qui demande l'ouïe rate, un bruit ne réveille pas. */
  "hearing.none",
  /** Vision du diable (occultiste) : voir normalement dans la lumière faible et les ténèbres, à cette portée (mètres). */
  "sight.darkness",
  /** V4-172 (Chute ralentie, moine) : par une Réaction, les dégâts d'une chute diminuent de cette valeur (5 × niveau de Moine). */
  "fall.reduce",
  /** V4-172 (Autosubsistance, moine) : se passer de nourriture et d'eau ne donne pas d'Épuisement. */
  "sustenance.none",
  /** V4-195 (Détection de l'invisibilité) : voir les créatures et objets Invisibles, à cette portée (mètres). */
  "sight.invisible",
  /** V4-92 : natif de la haute altitude (montagnard d'origine, règle maison) : ni marche ralentie, ni limite d'acclimatation. */
  "altitude.native",
] as const;

export type WorldCapability = (typeof WORLD_CAPABILITIES)[number];

/** Les capacités d'une fiche : la valeur de chacune (1 pour un drapeau, des mètres pour la vue) ; absente, elle manque. */
export type WorldCapabilities = Partial<Record<WorldCapability, number>>;

/** Le module qui lit chaque capacité : la liste fermée et ses lecteurs, côte à côte (critère du ticket). */
export const LECTEUR_DE_CAPACITE: Readonly<Record<WorldCapability, string>> = {
  "breathe.water": "survival.ts (milieuAquatique)",
  "fall.slow": "survival.ts (degatsDeChute)",
  "walk.water": "survival.ts (milieuAquatique)",
  "rest.trance": "sleepRest.ts (dureeDuReposLong)",
  "hide.behind_larger": "cache.ts (peutSeCacherEnCombat)",
  "hearing.none": "perception.ts (estSourd), lu par sleepInterrupt.ts (premierReveil)",
  "sight.darkness": "perception.ts (canSee)",
  "fall.reduce": "survival.ts (consequencesDuMilieu)",
  "sustenance.none": "survival.ts (finirLesJournees)",
  "sight.invisible": "perception.ts (canSee)",
  "altitude.native": "milieu.ts (estAcclimate, dangersDuLieu)",
};

/** La capacité en mots, pour les faits du tour (le récit la raconte, l'écran l'affiche). */
export const PHRASE_DE_CAPACITE: Readonly<Record<WorldCapability, string>> = {
  "breathe.water": "respire sous l'eau",
  "fall.slow": "tombe lentement, sans dégâts de chute",
  "walk.water": "marche sur l'eau comme sur un sol ferme",
  "rest.trance": "finit son repos long en quatre heures de transe",
  "hide.behind_larger": "peut se cacher derrière une créature plus grande",
  "hearing.none": "n'entend rien",
  "sight.darkness": "voit dans les ténèbres, même magiques",
  "fall.reduce": "amortit ses chutes (Chute ralentie)",
  "sustenance.none": "se passe de manger et de boire sans s'épuiser",
  "sight.invisible": "voit l'invisible",
  "altitude.native": "vit en haute altitude depuis toujours",
};

export function estCapaciteDeMonde(cible: string): cible is WorldCapability {
  return (WORLD_CAPABILITIES as readonly string[]).includes(cible);
}

/**
 * Les capacités qu'une liste de modificateurs accorde. Une valeur nulle ou
 * négative ne pose rien ; de deux portées, la plus grande l'emporte (deux
 * sources ne s'additionnent pas : on voit, ou on respire, ou non).
 */
export function capacitesDesModificateurs(mods: readonly { target: string; op?: string; value?: unknown }[]): WorldCapabilities {
  const caps: WorldCapabilities = {};
  for (const m of mods) {
    if (!estCapaciteDeMonde(m.target)) continue;
    const v = m.value === undefined ? 1 : typeof m.value === "number" ? m.value : 0;
    if (v <= 0) continue;
    caps[m.target] = Math.max(caps[m.target] ?? 0, v);
  }
  return caps;
}

export function aLaCapacite(caps: WorldCapabilities | undefined | null, c: WorldCapability): boolean {
  return (caps?.[c] ?? 0) > 0;
}
