import { COVERAGE_BRICKS, type CoverageBrick } from "../schemas/rule-blocks/playable";
import { MECHANICAL_BLOCK_TYPES } from "./activation";
import { ECARTS_DES_ETATS, SRD_CONDITION_EFFECTS } from "./etats";

/**
 * V3.1-212 (ADR 0100) — ce que « jouable » veut dire, par catégorie de fiche.
 * Fonction pure : la vue du MJ et le rapport de couverture la partagent.
 * Calculé, jamais stocké (règle 16).
 */
export { COVERAGE_BRICKS, type CoverageBrick };

export type CoverageCategory =
  | "feature"
  | "spell"
  | "magic_item"
  | "weapon"
  | "armor"
  | "class"
  | "species"
  | "subclass"
  | "monster"
  | "condition"
  | "out_of_scope";

export type CoverageStateOf = "playable" | "partial" | "unevaluated" | "out_of_scope";

export interface CoverageGapOf {
  brick: CoverageBrick;
  /** Le passage de la règle (une lacune déclarée) ou le nom de l'action, du trait. */
  text: string;
  /** La règle d'où vient la lacune, quand elle est remontée d'une aptitude (espèce, sous-classe). */
  rule?: string;
}

export interface CoverageResult {
  state: CoverageStateOf;
  gaps: CoverageGapOf[];
}

/** Une lacune telle qu'elle vient du bloc `coverage` (la brique peut manquer, ou venir d'une donnée ancienne). */
export interface RawGap {
  text: string;
  missing: string;
  brick?: string;
}

export type CoverageFacts =
  | { category: "feature" | "spell" | "magic_item" | "weapon" | "armor" | "class"; blockTypes: readonly string[]; gaps: readonly RawGap[] }
  | { category: "species" | "subclass"; parts: readonly CoverageResult[] }
  | { category: "monster"; actions: readonly { name: string; attack: boolean; damage: boolean; /** V4-60 : le moteur la joue (briques, texte lu, incantation). */ played?: boolean }[]; traits: readonly { name: string; /** V4-258 : le moteur le joue (ses briques, son texte ou son nom). */ played?: boolean }[] }
  | { category: "condition"; key: string; /** V4-124 : la fiche porte ses briques (`condition_effects.effect`) : un état maison est alors joué. */ briques?: boolean }
  | { category: "out_of_scope" };

/**
 * Les états que le moteur joue en entier : Aveuglé et Invisible changent
 * l'avantage d'une attaque (perception, ADR 0078). Depuis V4-105, les autres
 * s'écrivent en briques (`etats.ts`) : joués, et « en partie » tant qu'il leur
 * reste un écart (`ECARTS_DES_ETATS`) ; l'Épuisement aussi depuis V4-118 (H9).
 */
export const ENGINE_CONDITIONS: readonly string[] = ["blinded", "invisible"];

const CLASSES_SRD = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"] as const;
const JOUEES_EN_CODE = new RegExp(`^(${CLASSES_SRD.join("|")})-(weapon-mastery|subclass|ability-score-improvement)$`);

/**
 * Les aptitudes du SRD 2024 que le moteur joue en code, sans brique sur leur
 * fiche : comme `ENGINE_CONDITIONS`, une liste fermée et testée.
 * - **Maîtrise des armes** : le choix des armes est proposé d'après la colonne
 *   de la classe (`resolvedRuleset.ts`), et la botte de l'arme maîtrisée
 *   s'applique à chaque attaque (`weaponMastery.ts`, V3.1-148).
 * - **Sous-classe de <classe>** : le choix de la sous-classe (création et
 *   montée de niveau) ; ce qu'elle apporte se joue par ses propres aptitudes,
 *   qui ont chacune leur état.
 * - **Amélioration de caractéristique** (V4-30) : la montée de niveau propose le
 *   choix aux niveaux de la classe (`asiFeatSources`, `resolvedRuleset.ts`) :
 *   +2/+1+1 ou un don général, qui a son propre état.
 * Une lacune déclarée sur la fiche l'emporte toujours (la règle reste partielle).
 */
export function playedByEngineCode(key: string): boolean {
  return JOUEES_EN_CODE.test(key) || APTITUDES_JOUEES_EN_CODE.includes(key);
}

/**
 * V3.2-219 — des aptitudes nommées que le moteur joue en code :
 * - **Savoir rituel** (`wizard-ritual-adept`) : un rituel du grimoire part sans
 *   être préparé ni dépenser d'emplacement (`slotCastMode`, `castSoloSpell`).
 * - **Incantation du magicien** (`wizard-spellcasting`) : grimoire, sorts
 *   préparés seuls lancés par emplacement, changement au repos long.
 * - **Appel de familier** (`find-familiar`, V3.2-220) : page du wiki, suit le
 *   personnage, Aider en combat, disparaît à 0 PV, éclaireur (`soloFamilier.ts`).
 * - **Attaques avisées** (`fighter-studied-attacks`, V4-70) : un raté pose la
 *   marque « Étudié », qui donne l'avantage à la prochaine attaque contre la
 *   cible (`studiedAttackMark`, `advantageFromMarkers`), au solo et à la table.
 * - **Frappe malicieuse améliorée** (`rogue-improved-cunning-strike`, V4-125) :
 *   deux effets de Frappe malicieuse à la fois (`frappesMax`, `roublard.ts`).
 * - **Sort mineur appuyé**, **Façonneur de sorts** (Évocateur) et **Mémorisation
 *   de sort** (Magicien 5), V4-129 : la moitié des dégâts d'un sort mineur raté
 *   ou sauvegardé, les épargnés d'une évocation, un échange de sort préparé au
 *   repos court (`magicien.ts`, `checkMemorisation`), au solo et à la table.
 * - **Coup brutal** et ses deux améliorations, **Frénésie** (Berserker), V4-130 :
 *   l'avantage renoncé, le d10 et l'effet choisi, les d6 en Rage téméraire
 *   (`barbare.ts`, `barbareAuJet.ts`), au solo et à la table.
 * - **Faveur d'attaque irrésistible** et **Faveur de mémoire magique**, V4-133 :
 *   la Résistance physique ignorée et la Frappe écrasante au critique, le d4
 *   qui épargne l'emplacement (`faveursEpiques.ts`), au solo et à la table.
 * - **Incantation de l'ensorceleur** et **Apothéose arcanique**, V4-134 : les
 *   emplacements, le DD et l'attaque au Charisme comme toute classe lanceuse ;
 *   une option de Métamagie gratuite par tour pendant la Sorcellerie innée
 *   (`coutDesMetamagies`, `ensorceleur.ts`), au solo et à la table.
 * - **Magie de pacte** (Occultiste 1), V3.1-113 : la réserve de pacte séparée,
 *   rendue au repos court (`computeSpellSlots`, `castSpell`, `shortRest`) ; et
 *   **Maître de l'occulte** (Occultiste 20), V4-136 : la Rouerie magique rend
 *   tous les emplacements de pacte (activation `cunning-master` de
 *   `warlock-magical-cunning`, réservée par `has_feature`).
 * - **Incantation du barde** et **Secrets magiques** (Barde 10), V4-145 : les
 *   emplacements, le DD et l'attaque au Charisme comme toute classe lanceuse ;
 *   dès le niveau 10, les sorts préparés se choisissent aussi dans les listes du
 *   clerc, du druide et du magicien (`listesDesSecretsMagiques`, `budgetSorts.ts`).
 * - **Verbe de la création** (Barde 20), V4-151 : les deux mots de pouvoir
 *   toujours préparés, et une seconde cible à 3 m de la première
 *   (`ciblesDuMot`, `motsDePouvoir.ts`), au solo et à la table.
 * - **Incantation du paladin**, V4-146 : les emplacements d'un demi-lanceur
 *   (arrondis au supérieur), les sorts préparés de la colonne, le Charisme,
 *   comme toute classe lanceuse (`computeSpellSlots`, `budgetSorts`).
 * - **Incantation du druide** et **Incantation animale**, V4-167 : la Sagesse,
 *   les sorts préparés comme toute classe lanceuse ; sous Forme sauvage, un sort
 *   ne part qu'avec Incantation animale et sans composante coûteuse
 *   (`sortPermisSousForme`, `druide.ts`), au solo et à la table.
 * - **Incantation du rôdeur**, **Tueur implacable** (Rôdeur 20) et **Proie
 *   supérieure** (Chasseur 11), V4-173 : la Sagesse et les emplacements d'un
 *   demi-lanceur comme toute classe lanceuse ; le d10 de la Marque du chasseur
 *   (`has_feature` figé par la fiche) ; la force de la Marque portée aussi à une
 *   autre créature à 9 m de la proie, une fois par tour (`secondeProie`,
 *   `rodeur.ts`), au solo et à la table ; **Savoir du chasseur** (Chasseur 3) :
 *   les défenses de la proie marquée, rendues à la seule rôdeuse tant que la
 *   Marque tient (`savoirDuChasseurALaTable`).
 * - **Incantation du clerc**, **Intervention divine** et **Intervention divine
 *   suprême**, V4-171 : la Sagesse et les sorts préparés comme toute classe
 *   lanceuse ; un sort de clerc de niveau 5 au plus (ou Souhait) lancé sans
 *   emplacement ni composante matérielle, une fois par repos long, 2d4 repos
 *   longs après un Souhait (`interventionPermise`, `castSpell`), au solo et à
 *   la table.
 * - **Les huit options de Métamagie** héritées du SRD 2014 (`metamagic-*`), que le
 *   tri de V4-69 a gardées : V4-134 les joue en code avec leur règle 2024, au
 *   lancer, au solo (par la phrase) et à la table (les pastilles), payées en
 *   points de sorcellerie (`METAMAGIES`, `ensorceleur.ts`) ; V4-191 les compte.
 */
const APTITUDES_JOUEES_EN_CODE: readonly string[] = [
  "wizard-ritual-adept",
  "wizard-spellcasting",
  "find-familiar",
  "fighter-studied-attacks",
  "rogue-improved-cunning-strike",
  "evoker-potent-cantrip",
  "evoker-sculpt-spells",
  "wizard-memorize-spell",
  "barbarian-brutal-strike",
  "barbarian-improved-brutal-strike-1",
  "barbarian-improved-brutal-strike-2",
  "berserker-frenzy",
  "boon-of-irresistible-offense",
  "boon-of-spell-recall",
  "sorcerer-spellcasting",
  "sorcerer-arcane-apotheosis",
  "warlock-pact-magic",
  "warlock-eldritch-master",
  "bard-spellcasting",
  "bard-magical-secrets",
  "bard-words-of-creation",
  "paladin-spellcasting",
  "druid-spellcasting",
  "druid-beast-spells",
  "ranger-spellcasting",
  "ranger-foe-slayer",
  "hunter-superior-hunters-prey",
  "hunter-hunters-lore",
  "cleric-spellcasting",
  "cleric-divine-intervention",
  "cleric-greater-divine-intervention",
  "metamagic-careful-spell",
  "metamagic-distant-spell",
  "metamagic-empowered-spell",
  "metamagic-extended-spell",
  "metamagic-heightened-spell",
  "metamagic-quickened-spell",
  "metamagic-subtle-spell",
  "metamagic-twinned-spell",
];

const PAR_TYPE: Record<string, CoverageCategory> = {
  feature: "feature",
  feat: "feature",
  spell: "spell",
  magic_item: "magic_item",
  weapon: "weapon",
  armor: "armor",
  class: "class",
  species: "species",
  subclass: "subclass",
  monster: "monster",
  condition: "condition",
};

/** Le type d'une fiche (`entry_type`) → sa catégorie ; historique, monture, règle générale, équipement : hors du compte. */
export function coverageCategoryOf(entryType: string): CoverageCategory {
  return PAR_TYPE[entryType] ?? "out_of_scope";
}

const brique = (b: string | undefined): CoverageBrick => ((COVERAGE_BRICKS as readonly string[]).includes(b ?? "") ? (b as CoverageBrick) : "other");

export function coverageOf(f: CoverageFacts): CoverageResult {
  switch (f.category) {
    case "out_of_scope":
      return { state: "out_of_scope", gaps: [] };
    case "condition": {
      if (ENGINE_CONDITIONS.includes(f.key)) return { state: "playable", gaps: [] };
      // V4-105 : un état écrit en briques est joué ; ce qui en reste à jouer est une lacune.
      if (!SRD_CONDITION_EFFECTS[f.key]) return { state: f.briques ? "playable" : "unevaluated", gaps: [] };
      const gaps = (ECARTS_DES_ETATS[f.key] ?? []).map((text) => ({ brick: "other" as const, text }));
      return { state: gaps.length > 0 ? "partial" : "playable", gaps };
    }
    case "monster": {
      const gaps: CoverageGapOf[] = [
        ...f.actions.filter((a) => !a.played && !a.attack && !a.damage).map((a) => ({ brick: "monster_action" as const, text: a.name })),
        ...f.traits.filter((t) => !t.played).map((t) => ({ brick: "monster_trait" as const, text: t.name })),
      ];
      return { state: gaps.length > 0 ? "partial" : "playable", gaps };
    }
    case "species":
    case "subclass": {
      if (f.parts.length === 0 || f.parts.every((p) => p.state === "unevaluated")) return { state: "unevaluated", gaps: [] };
      const gaps = f.parts.flatMap((p) => p.gaps);
      return { state: f.parts.every((p) => p.state === "playable") ? "playable" : "partial", gaps };
    }
    default: {
      const gaps = f.gaps.map((g) => ({ brick: brique(g.brick), text: g.text }));
      if (gaps.length > 0) return { state: "partial", gaps };
      return { state: f.blockTypes.some((t) => (MECHANICAL_BLOCK_TYPES as readonly string[]).includes(t)) ? "playable" : "unevaluated", gaps };
    }
  }
}

export interface CoverageTally {
  playable: number;
  partial: number;
  unevaluated: number;
  /** Les fiches comptées (hors `out_of_scope`). */
  total: number;
  byBrick: Partial<Record<CoverageBrick, number>>;
}

/** Le compte d'un lot de résultats : par état, et les lacunes par brique. */
export function coverageTally(results: readonly CoverageResult[]): CoverageTally {
  const t: CoverageTally = { playable: 0, partial: 0, unevaluated: 0, total: 0, byBrick: {} };
  for (const r of results) {
    if (r.state === "out_of_scope") continue;
    t[r.state] += 1;
    t.total += 1;
    for (const g of r.gaps) t.byBrick[g.brick] = (t.byBrick[g.brick] ?? 0) + 1;
  }
  return t;
}
