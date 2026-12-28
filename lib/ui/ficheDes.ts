import type { ZoneDeSort } from "@/src/core/rules/npcSpells";
import { rollsForDisplay } from "@/src/core/dice/diceTool";
import { weaponAttackAbilityMod } from "@/src/core/rules/action";
import type { TraceStep } from "@/src/core/formula/evaluate";
import type { WeaponData } from "@/src/core/rules/srdMapping";
import { sortieSansDes, type SortieJet } from "@/lib/ui/outilDes";
import type { GenreSort, GesteDuSort } from "@/lib/ui/initiative";
import type { ParametresJetCible } from "@/lib/ui/jetCibleOutil";

/**
 * Logique pure des boutons d'attaque, de dégâts et de sort de la fiche
 * (V3.1-106) : ils ouvrent l'outil de dés au lieu de lancer directement. Rien
 * ici ne lance un dé ni ne tranche une règle (règle 8) : on décrit ce que le
 * serveur lancera et on met en forme ce qu'il a rendu (dés, paire d'avantage,
 * d20 gardé, par `rollsForDisplay`).
 */

/** « 1d8 » + 3 -> « 1d8+3 », omis si nul. */
export function formuleAvecModificateur(base: string, modificateur: number): string {
  if (modificateur === 0) return base;
  return `${base}${modificateur > 0 ? "+" : ""}${modificateur}`;
}

/** Une arme équipée, telle que l'outil de dés la décrit. */
export interface ArmeFiche {
  itemId: string;
  nom: string;
  /** Modificateur du d20 affiché dans la grille (même règle que la carte d'arme ; le serveur recalcule). */
  modificateurAttaque: number;
  /** Les dégâts à une main, modificateur compris : « 1d8+3 ». */
  formuleDegats: string;
  /** À deux mains (propriété polyvalente), `null` sinon. */
  formuleDeuxMains: string | null;
  /** V4-189 (esquisse A) : l'arme et ses munitions, pour montrer distance, portée et « Assommer » au jet ciblé. */
  tir?: ParametresJetCible["arme"];
}

export function armeFiche(params: {
  itemId: string;
  nom: string;
  weapon: WeaponData;
  strMod: number;
  dexMod: number;
  /** V4-137 : l'arme de pacte (propriété `pact`) frappe au Charisme s'il est meilleur. */
  chaMod?: number;
  proficiencyBonus: number;
}): ArmeFiche {
  const { weapon } = params;
  const mod = weaponAttackAbilityMod(weapon.properties, weapon.isRanged, params.strMod, params.dexMod, params.chaMod);
  return {
    itemId: params.itemId,
    nom: params.nom,
    modificateurAttaque: mod + params.proficiencyBonus,
    formuleDegats: formuleAvecModificateur(weapon.damageDice, mod),
    formuleDeuxMains: weapon.versatileDamageDice ? formuleAvecModificateur(weapon.versatileDamageDice, mod) : null,
  };
}

/** Un sort préparé, tel que l'outil de dés le décrit. */
export interface SortFiche {
  spellKey: string;
  nom: string;
  /** Niveau de l'emplacement choisi sur la carte (0 : sort mineur, sans emplacement). */
  niveauLance: number;
  /** Les dégâts (ou le soin) au niveau choisi, `null` pour un sort utilitaire. */
  formuleDegats: string | null;
  /** Ce que le sort sait faire contre une cible (`classerSort`) ; `null` : rien de ciblable. */
  genre: GenreSort | null;
  /** V4-175 : le geste d'un sort sans attaque ni sauvegarde (relever, dissiper, déceler) ; absent, prononcer. */
  geste?: GesteDuSort;
  /** V4-175 (esquisse A) : le délai d'un sort qui relève, en minutes ; la liste des cibles montre la pastille. */
  delaiMinutes?: number;
  /** Bonus du d20 d'attaque de sort affiché dans la grille. */
  modificateurAttaque: number;
  /** V3.1-205 : l'école (`spell_casting.school`), pour proposer ce qu'un sort lancé déclenche ; `null` si inconnue. */
  ecole: string | null;
  /** V4-197 : les listes de classes du sort (`spell_casting.classes`), pour ce qui ne suit qu'un sort d'une liste (la Bouffée de magie sauvage). */
  listes?: readonly string[];
  /** V4-197 (Magie envoûtante) : le sort se lance par l'action (son temps d'incantation) ; absent : inconnu. */
  parAction?: boolean;
  /** V4-197 (Âme radiante) : les types des dégâts du sort (`radiant`) ; absents : aucun connu. */
  typesDegats?: readonly string[];
  /** V4-197 (Sorts psychiques) : les types que ses dégâts peuvent prendre par une aptitude du lanceur ; une pastille chacun. */
  conversions?: readonly string[];
  /** V4-144 : la zone du sort (`spell_casting.area`) ; présente, le lancer ciblé coche plusieurs créatures. */
  zone?: ZoneDeSort | null;
  /** V4-151 : deux cibles cochées au plus (le Verbe de la création). */
  ciblesMax?: number;
}

// ---- ce que le serveur a rendu -------------------------------------------------

interface JetRendu {
  total: number;
  trace: TraceStep[];
}

interface Contexte {
  who: string;
  what: string;
}

/**
 * Une attaque de la fiche : les dés, la paire d'avantage, le d20 gardé. Il n'y a
 * pas de CA à battre ici (la fiche ne vise personne) : seul un 20 naturel
 * (réussite, or) ou un 1 naturel (échec) colore la case.
 */
export function sortieAttaque(attack: JetRendu & { isCritical: boolean; isCriticalFail: boolean }, contexte: Contexte): SortieJet {
  const affiche = rollsForDisplay([attack]);
  return {
    ...contexte,
    chips: [],
    total: affiche?.total ?? attack.total,
    dc: null,
    verdict: attack.isCritical ? "success" : attack.isCriticalFail ? "fail" : null,
    hidden: false,
    trace: affiche?.trace ?? [],
    pair: affiche?.pair ?? null,
    naturalD20: affiche?.naturalD20 ?? null,
    dcPrivate: false,
  };
}

/** Des dégâts de la fiche : les dés, sans verdict (un jet de dégâts ne réussit ni n'échoue). */
export function sortieDegats(damage: JetRendu, contexte: Contexte): SortieJet {
  const affiche = rollsForDisplay([damage]);
  return {
    ...contexte,
    chips: [],
    total: affiche?.total ?? damage.total,
    dc: null,
    verdict: null,
    hidden: false,
    trace: affiche?.trace ?? [],
    pair: null,
    naturalD20: null,
    dcPrivate: false,
  };
}

/** Un sort lancé : ses dégâts s'il en a, sinon un texte seul (l'emplacement est dépensé, rien à montrer). */
export function sortieSort(damage: JetRendu | undefined, contexte: Contexte, texteSansDegats: string): SortieJet {
  return damage ? sortieDegats(damage, contexte) : sortieSansDes(contexte.who, texteSansDegats);
}

/** Le 1 naturel rate toujours : la bande ne propose pas les dégâts. Sinon la table juge de la touche (aucune CA ici). */
export function degatsProposes(attack: { isCriticalFail: boolean }): boolean {
  return !attack.isCriticalFail;
}

/** Les sorts qui se ciblent avec « Cibler » : l'attaque (dégâts compris), la sauvegarde de la cible, le soin. */
export function genreCiblableDuLancer(genre: GenreSort | null): "spell_save" | "heal" | "spell_effect" | null {
  // V4-151 : un mot de pouvoir aussi (« Prononcer »), sans jet du lanceur.
  return genre === "spell_save" || genre === "heal" || genre === "spell_effect" ? genre : null;
}
