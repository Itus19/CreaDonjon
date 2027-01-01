/**
 * Moteur de fiche derivee (BACKLOG_V1 V1-B1, specs/wiki-liens-et-personnages.md
 * Partie B). Fonction pure : aucune lecture, aucun reseau. L'appelant (couche
 * service, a batir dans un ticket ulterieur) assemble `ResolvedRuleset` en
 * remontant les blocs de regles deja resolus (V1-A4) ; ce module ne connait
 * que des structures deja en memoire.
 *
 * Le contrat §B7 fige `DerivedSheet` avec un champ `sources: Source[]` par
 * valeur numerique — c'est la seule provenance prevue. Il ne prevoit rien
 * pour observer l'annulation avantage/desavantage de la couche 7 (§B4 regle
 * 6), pourtant explicitement testee par un cas dore du ticket. `rollState`
 * est donc un ajout deliberate sur `savingThrows`/`skills`, minimal et
 * directement motive par ce critere — pas une extension gratuite.
 */

import { niveauDePersonnage } from "./niveauDePersonnage";
import { BOTTES_EN_PLUS, cibleDeBotteEnPlus, type BotteEnPlus } from "./botteEnPlus";
import { abriDesModificateurs, cibleDAbriIgnore, CIBLE_ABRI, GENRES_D_ABRI_IGNORE, nomDeLAbri, type AbriIgnore } from "./abri";
export { resolveDeclaredModifiers } from "./modificateursDeclares";
import { capacitesDesModificateurs, type WorldCapabilities } from "./capacitesDeMonde";
import type { SoinsDeLaFiche } from "./clerc";
import { wieldingAllows, type Aura, type EquipmentCondition, type ModifierCondition, type Patch } from "../schemas/rule-blocks/primitives";
import { conditionVaut, figerAptitudes, type FaitsDuJet } from "./situation";
import { applyPatches } from "./patches";
import { cleDOutil } from "./outils";
import { armorTrainingsOf, capabilitiesOf, unmetPrerequisites, type PrerequisiteFacts } from "./prerequisites";
import { effetsDeLArmure, SEUILS_ARME_LOURDE, type CategorieDArmure } from "./armesEtArmures";
import type { Prerequisite } from "../schemas/rule-blocks/featBlocks";
import { computeEncumbrance, encumbranceModifiers, type EncumbranceResult } from "./encumbrance";
import type { CharacterRules, MulticlassPrerequisites } from "../schemas/rule-blocks/characterRules";
import type { FreeCast, FreeCastResolu } from "../schemas/rule-blocks/choices";
import { rollDice } from "../dice/roll";
import { computeSpellSlots } from "./spellSlots";
import type { Rng } from "../dice/rng";
import type { ActivationBlockData, RuleResource } from "../schemas/rule-blocks/playable";
import type { RollOption } from "../schemas/rule-blocks/rollOptions";
import type { Trigger } from "./triggers";
import type { ArmeDAptitude, ForcedSaveFailuresBlockData } from "../schemas/rule-blocks/blocks";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import { containsDice } from "../formula/inspect";

// --- Vocabulaire de base -------------------------------------------------

// Defini dans `abilities.ts` (V3.1-120) : `encumbrance.ts` en a besoin, et
// ce fichier importe `encumbrance.ts`. Reexporte ici pour que tout le code
// qui l'importait de `sheet.ts` continue de le faire.
export { ABILITIES, ABILITY_LABELS, SKILL_ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";
import { TAILLES, type Taille } from "./tailles";
import { puitsInterieur } from "./magie";
import { harmonisationDeLaPartie, LIENS_DU_LIVRE, limiteDeLiens, type Harmonisation, type TempsDuLien } from "./harmonisation";
import { epreuveDActivation, factureEnMain, NIVEAU_DE_L_ARME_LOURDE, palierDePort, type EpreuveDActivation } from "./prerequisPratiques";
import { lectureSousDons, pvParVigueur, type DonsPortes } from "./dons";
import { bonusDeMaitriseAuNiveau, competencesDemandees, estForme, D20_DU_TALENT_FIABLE, lecteurDeCompetences, niveauDeLaTechnique, talentFiable, FOND_DE_LA_CARACTERISTIQUE, fichesDesCompetences, PALIERS_D_ARMURE, PV_DE_DEPART, PV_PAR_VIGUEUR, type CatalogueDeCompetences, type CompetenceDeLaFiche, type LecteurDeCompetences, type NiveauLu } from "./competences";
import { ABILITIES, ABILITY_LABELS, SKILL_ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";

// --- Modificateurs et empilement (§B4) -----------------------------------

export type ModifierOp =
  | "add"
  | "set"
  | "min"
  | "max"
  | "advantage"
  | "disadvantage"
  | "proficiency"
  | "expertise"
  /**
   * V3.1-46 : la moitié du bonus de maîtrise, arrondie vers le bas, sur un jet
   * qui n'inclut pas déjà la maîtrise (Touche-à-tout du barde). Cible `check`
   * (tout jet de caractéristique, compétences comprises) ou `check.<car>`.
   */
  | "half_proficiency";

export type StackingRule = "stack" | "highest" | "unique";
export type Layer = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Modifier {
  target: string;
  op: ModifierOp;
  /** Absent pour advantage/disadvantage/proficiency/expertise/half_proficiency — ce sont des drapeaux, pas des montants. */
  value?: number;
  /** Identifiant de provenance stable, ex. "item:ent_4c8a". Sert au regroupement "unique". */
  source: string;
  label: string;
  layer: Layer;
  /** Defaut "stack" si absent. */
  stacking?: StackingRule;
  /** V3.1-121 : `value` est par niveau de personnage (toutes classes), multipliee par `characterSheet()` (Ténacité naine : +1 PV max par niveau). */
  perLevel?: boolean;
  /**
   * V3.1-155 (ADR 0074) : la valeur DÉCLARÉE en formule (`max(1, {ability.cha})`, `1d4`).
   * `characterSheet()` la résout : le nombre va dans `value`, les dés dans `dice`.
   */
  formula?: FormulaNode;
  /** V3.1-155 : les dés de bonus, jamais réduits à un nombre ; lancés par le serveur à chaque jet concerné. */
  dice?: BonusDie[];
  /** V3.1-168 (ADR 0077) : ne s'applique que si l'équipement le permet ; `wielding` se lit au jet (`rollBonus`), selon l'arme. */
  when?: EquipmentCondition;
  /** V4-401 : ce que donne la matière ou la facture d'un objet assemblé, sans magie. Ne rend pas l'arme magique ; un bonus ne se cumule pas avec celui de la magie de l'objet (`leMeilleurSeul`). */
  craft?: true;
  /** V5-51 : sans classes, le niveau que ce bonus de facture demande dans la compétence de l'arme ; ignoré ailleurs. */
  demande?: number;
  /** V4-56 : une hausse de caractéristique peut porter le score jusqu'à ce plafond, au-delà de celui du ruleset (faveur épique : 30). */
  cap?: number;
  /** V4-106 (E6, E7) : ne joue que dans cette situation ; la fiche le met de côté (`situationalModifiers`), le jet le lit (`situation.ts`). */
  if?: ModifierCondition;
  /** V4-107 : ses dés de dégâts ont leur propre type (Marque du chasseur : force). */
  damageType?: string;
}

/** V3.1-155 (ADR 0074) : un dé de bonus (« + 1d4 », Bénédiction), avec sa source. */
export interface BonusDie {
  count: number;
  faces: number;
  label: string;
  source: string;
  /** V4-107 : des dégâts d'un autre type que ceux du jet, lancés et appliqués à part (`separerDesTypes`). */
  damageType?: string;
  /** V4-195 : un dé qu'on retire du jet (Imprécation : « 0 - 1d4 »), lancé comme les autres. */
  soustrait?: true;
}

export interface Source {
  label: string;
  value: number;
}

/** Un modificateur tel qu'une fiche de regle generique le declare (bloc `modifiers`, specs/regles-blocs.md) — cible/effet/valeur seulement, jamais source/etiquette/couche : ces trois-la dependent d'OU la fiche est accrochee sur un personnage, jamais de la fiche elle-meme. */
export interface DeclaredModifier {
  target: string;
  op: ModifierOp;
  /** V3.1-155 (ADR 0074) : un nombre, ou une formule évaluée par `characterSheet()`. */
  value?: number | FormulaNode;
  /** V3.1-121 : `value` est par niveau de personnage. Cle `snake_case` : c'est une donnee de fiche (bloc `modifiers`). */
  per_level?: boolean;
  /** V3.1-168 (ADR 0077) : condition d'équipement. */
  when?: EquipmentCondition;
  /** V4-130 (Champion primitif) : une hausse de caractéristique jusqu'à ce plafond, au-delà de celui du ruleset. */
  cap?: number;
  /** V4-106 (E6, E7) : la situation où il joue. */
  if?: ModifierCondition;
  /** V4-107 : le type de ses dégâts en plus. */
  damage_type?: string;
}

/**
 * Couche d'un modificateur declare par une aptitude generique
 * (specs/wiki-liens-et-personnages.md §B4), selon la provenance de la
 * feature qui le porte — meme prefixe de source que `extraFeatureKeys` dans
 * `resolvedRuleset.ts`. Un don (accorde par un historique, une amelioration
 * de caracteristique, ou tout futur mecanisme non encore prefixe) vit en
 * couche 5 ("augmentations de caracteristique et dons") ; une aptitude de
 * classe vit en couche 3. Espece/historique restent couche 2/4 mais ne
 * passent pas par cette fonction : leurs modificateurs sont deja produits
 * directement en couche 2/4 par `mapSpeciesModifiers`/`mapBackgroundModifiers`.
 */
/** DD et attaque des sorts : la seule formule du moteur (V3.1-50 : la fiche, les sorts d'un trait et les écrans de choix la partagent). */
export function spellNumbers(abilityMod: number, proficiencyBonus: number): { saveDc: number; attackBonus: number } {
  return { saveDc: 8 + proficiencyBonus + abilityMod, attackBonus: proficiencyBonus + abilityMod };
}

/**
 * Un objet dont les effets comptent : équipé (ou porté, pour un objet qui
 * n'exige pas d'être équipé, AG-19), et lié s'il demande un lien
 * (harmonisation). Un objet harmonisable non lié n'apporte rien.
 */
export function objetActif(e: Pick<EquippedItem, "equipped" | "requiresAttunement" | "attuned">): boolean {
  return e.equipped && (!e.requiresAttunement || e.attuned === true);
}

export function layerForFeatureSource(source: string): Layer {
  return source.startsWith("class:") ? 3 : 5;
}

/** Un sort qu'une aptitude accorde (V3.1-116 : option de lignage, sort choisi d'un don). */
export interface FeatureSpell {
  key: string;
  /** Niveau à partir duquel il est connu : de personnage, ou de `classKey` si l'aptitude vient d'une classe (V3.1-117). */
  atLevel: number;
  classKey?: string;
  /** Caractéristique d'incantation choisie pour cette aptitude. Absente : pas encore choisie. */
  ability?: Ability;
  alwaysPrepared: boolean;
  freeCast?: FreeCast;
  /** V4-197 (Sorts du Cercle de la Lune) : se lance aussi sous Forme sauvage. */
  inWildShape?: true;
  /** V4-197 (Carte stellaire) : accordé seulement tant que l'objet fabriqué ainsi nommé (`objetFabrique`) est tenu en main. */
  whileHolding?: string;
  /** V4-197 (Orateur animal) : seulement comme rituel. */
  ritualOnly?: true;
  /** V4-402 (sort enclos) : sans caractéristique choisie, il se lance avec celle des sorts du personnage, sinon sa meilleure caractéristique mentale. */
  mentalAbility?: true;
  /** V5-51 (sort enclos) : son poids et son élément ; sans classes, l'activer demande des Arcanes ou cet élément. */
  enclos?: { poids: number; element: string | null };
}

export interface ResolvedFeature {
  key: string;
  label: string;
  source: string;
  modifiers: Modifier[];
  /** V5-22 : les colonnes de classe que lit une technique, données par le palier de sa compétence. */
  columns?: Record<string, number>;
  prerequisites?: Prerequisite[];
  /** V3.1-116 : sorts accordés, filtrés par niveau dans `characterSheet()`. */
  spells?: FeatureSpell[];
  /** V3.1-129 (ADR 0060 §1) : ressources déclarées par la fiche (bloc de règle `resources`), maximum en formule. */
  resources?: RuleResource[];
  /** V3.1-131 : « cette règle se joue » (bloc `activation`), pour l'onglet Actions — lu avec les blocs déjà chargés. */
  activation?: ActivationBlockData;
  /** V3.1-207 : sauvegardes qui échouent d'office contre ses sorts (bloc `forced_save_failures`). */
  forcedSaveFailures?: ForcedSaveFailuresBlockData["failures"];
  /** V3.1-168 (ADR 0077) : les auras qu'étend la règle (bloc `modifiers`), appliquées aux autres par le serveur selon le plan. */
  auras?: Aura[];
  /** V3.1-168 : les retouches que cette règle apporte à d'autres (Aura étendue). */
  patches?: Patch[];
  /** V4-197 : les armes que donne la règle, sans objet du sac (Lames psychiques). */
  weapons?: ArmeDAptitude[];
  /** V4-167 : l'option retenue d'un choix à options (Fureur élémentaire : `primal-strike`), lue par `has_feature` en `<clé>=<option>`. */
  option?: string;
  /** V4-211 (brique A14) : ce que la règle propose de cocher au moment d'un jet (bloc `roll_options`). */
  rollOptions?: RollOption[];
  /**
   * V4-211 : la clé sous laquelle ses choix sont stockés, quand ce n'est pas la sienne. Une aptitude de sous-classe
   * garde `<sous-classe>.<identifiant du nom>` (`hunter.hunter-s-prey`), alors que les règles la citent par sa
   * fiche (`hunter-hunters-prey`) : `clesDesAptitudes` et `choixParRegle` font le pont.
   */
  choicePrefix?: string;
}

/**
 * V4-167 — les clés qu'une condition `has_feature` reconnaît : celle de chaque
 * règle, et pour un choix à options, `<clé>=<option>` (« la Fureur élémentaire,
 * avec Attaques primitives » : `choice:druid-elemental-fury.fury=primal-strike`).
 */
export function clesDesAptitudes(features: readonly Pick<ResolvedFeature, "key" | "option" | "choicePrefix">[]): string[] {
  const prefixes = features.filter((f) => f.choicePrefix !== undefined);
  return features.flatMap((f) => {
    if (!f.option) return [f.key];
    const cle = `${f.key}=${f.option}`;
    // V4-211 : le choix d'une aptitude de sous-classe se cite aussi par la clé de sa fiche.
    const regle = prefixes.find((r) => f.key.startsWith(`choice:${r.choicePrefix}.`));
    return regle ? [f.key, cle, `choice:${regle.key}${cle.slice(`choice:${regle.choicePrefix}`.length)}`] : [f.key, cle];
  });
}

/**
 * V4-211 — les réponses du personnage, citées aussi par la clé de la fiche qui les demande
 * (`land-circle-of-the-land-spells.land`) quand elles sont stockées sous celle de la sous-classe.
 */
export function choixParRegle(choices: CharacterBuild["choices"], features: readonly Pick<ResolvedFeature, "key" | "choicePrefix">[]): CharacterBuild["choices"] {
  const alias = features.flatMap((f) =>
    f.choicePrefix === undefined
      ? []
      : Object.entries(choices ?? {})
          .filter(([cle]) => cle.startsWith(`${f.choicePrefix}.`))
          .map(([cle, valeur]) => [`${f.key}${cle.slice(f.choicePrefix!.length)}`, valeur] as const)
  );
  return alias.length === 0 ? choices : { ...Object.fromEntries(alias), ...choices };
}

/** Un sort accordé par une aptitude, sur la fiche calculée (V3.1-116). DD et attaque se calculent avec SA caractéristique, pas celle de la classe. */
export interface GrantedSpell {
  key: string;
  featureKey: string;
  /** Libellé de l'aptitude qui l'accorde (« Lignage elfique (Drow) »). */
  label: string;
  ability?: Ability;
  saveDc?: number;
  attackBonus?: number;
  alwaysPrepared: boolean;
  freeCast?: FreeCastResolu;
  /** V4-197 : se lance aussi sous Forme sauvage. */
  inWildShape?: true;
  /** V4-197 (Orateur animal) : seulement comme rituel (sans emplacement, dix minutes de plus). */
  ritualOnly?: true;
  /** V5-51 : le jet à réussir pour l'activer, faute du niveau demandé (règles sans classes). */
  epreuve?: EpreuveDActivation;
}

export type Warning =
  | { kind: "unmet_prerequisite"; message: string; featureKey: string }
  /** V3.1-113 : plusieurs classes à emplacements, mais pas de table du multiclassé dans le ruleset. */
  | { kind: "missing_multiclass_table"; message: string }
  /** V3.1-115 : le ruleset n'a pas de fiche de règles de personnage ; plafond et charge ne sont pas appliqués. */
  | { kind: "missing_character_rules"; message: string }
  /** V3.1-129 : le maximum d'une ressource n'a pas pu se calculer (référence inconnue) ; elle compte pour 0. */
  | { kind: "resource_formula"; message: string; featureKey: string }
  /** V3.1-155 : la valeur d'un modificateur en formule n'a pas pu se calculer ; il compte pour 0. */
  | { kind: "modifier_formula"; message: string; source: string }
  /** V5-51 : sans classes, un objet dont le personnage n'a pas le niveau demandé. */
  | { kind: "skill_requirement"; message: string; source: string };

/** V3.1-129 (ADR 0060 §1) : une ressource du personnage, calculée depuis ses fiches — jamais stockée. */
export interface SheetResource {
  key: string;
  label: Record<string, string>;
  max: number;
  recharge: RuleResource["recharge"];
  /** ADR 0095 (V3.1-204) : regagner une utilisation en dépensant autre chose. */
  regain?: RuleResource["regain"];
  /** V4-111 (brique A5) : ce que rend une recharge, tiré par le serveur ; absent, tout. */
  recharge_amount?: RuleResource["recharge_amount"];
  /** V5-30 : ce que rend un repos court à une ressource du repos long, déjà calculé. */
  short_rest_amount?: number;
  /** V4-111 (brique A5) : le jet de la dernière charge (l'objet détruit ou devenu ordinaire). */
  last_charge?: RuleResource["last_charge"];
  /** V4-197 (Présage) : le dé tiré et noté à chaque Repos long. */
  rest_value?: RuleResource["rest_value"];
  /** Clé de la fiche (ou de l'objet) qui la déclare. */
  source: string;
}

// --- Ruleset resolu et build (§B1-B3) --------------------------------------

export interface ClassSpellcasting {
  ability: Ability;
  /** V3.1-113 (ADR 0045) : `pact` — magie de pacte, réserve séparée d'un seul niveau. Absent : emplacements ordinaires. */
  kind?: "slots" | "pact";
  /** V3.1-113 : poids dans le calcul du multiclassé. Absent : la classe ne compte pas (occultiste, non-lanceur). */
  casterWeight?: { fraction: "full" | "half" | "third"; rounding: "up" | "down" };
  /** Niveau de classe -> niveau d'emplacement -> nombre d'emplacements. */
  slotsByLevel: Record<number, Record<number, number>>;
}

export interface ResolvedClass {
  key: string;
  label: string;
  hitDie: number;
  /**
   * Regle de multiclassage (5e) : seule la premiere classe du personnage
   * accorde des maitrises de jets de sauvegarde. L'appelant fournit quand
   * meme la liste complete ; le moteur decide de l'appliquer ou non selon
   * la position de la classe dans `build.classes`.
   */
  savingThrowProficiencies: readonly Ability[];
  /**
   * V3.1-129 : les colonnes chiffrées de la progression (`class_progression`),
   * par niveau de classe — lues par `column.<clé>` dans le maximum d'une
   * ressource. Seules les lignes qui changent quelque chose ont à y figurer :
   * la dernière ligne atteinte vaut.
   */
  progression?: Record<number, Record<string, number>>;
  spellcasting?: ClassSpellcasting;
  /** V3.1-115 : prérequis pour entrer dans cette classe en multiclassant (bloc `class_basics`). Absent : aucun déclaré. */
  multiclassPrerequisites?: MulticlassPrerequisites;
  /** V3.1-115 : caractéristiques suggérées pour cette classe (bloc `class_basics`), affichées à la répartition. */
  suggestedAbilities?: Ability[];
}

export interface ResolvedRuleset {
  classes: Record<string, ResolvedClass>;
  features: Record<string, ResolvedFeature>;
  /** V3.1-115 (ADR 0046) : les règles de personnage du ruleset (plafonds, charge…). Absentes : la fiche le signale, sans inventer de valeur. */
  characterRules?: CharacterRules;
  /** V4-56 : les clés de maîtrise accordées hors modificateurs (« all-armor », « shields » d'une classe), pour les prérequis de formation. */
  proficiencyKeys?: readonly string[];
  /** V5-21 (ADR 0221) : les compétences d'un ruleset sans classes. Leur présence fait lire la fiche par la pratique ; absentes, rien ne change. */
  competences?: CatalogueDeCompetences;
  /** V5-25 : les dons et les tares de cette personne, avec leur fiche ; lus avec `competences` seulement. */
  dons?: DonsPortes;
  /** V5-30 : la magie de cette partie vient du monde (`sourcesDeLaPartie`) : qui canalise a sa réserve de points. Absent : les sorts et les emplacements du ruleset. */
  magieDuMonde?: true;
  /** V5-51 : combien d'objets se lient dans cette partie. Absent : trois, la règle du livre. */
  harmonisation?: Harmonisation;
}

export interface ClassLevel {
  key: string;
  level: number;
  subclass?: string;
  /**
   * PV gagnes niveau par niveau au-dela du tout premier niveau du
   * personnage (V2-G1, jet de de de vie) — dans l'ORDRE d'acquisition,
   * jamais recalcules : un jet est un fait qui s'est produit, pas une
   * valeur derivable. Absent ou plus court que le nombre de niveaux
   * concernes = personnage anterieur a cette fonctionnalite ou niveaux pas
   * encore joues ; `computeHitPoints` comble alors avec la moyenne, exactement
   * le calcul d'avant (aucun changement pour les personnages existants).
   */
  hpRolls?: number[];
}

export interface CharacterBuild {
  species: string;
  background?: string;
  classes: ClassLevel[];
  abilities: { assigned: Record<Ability, number> };
  /** Cles resolues (espece, historique, classe, dons) presentes dans `ruleset.features`. */
  featureKeys: string[];
  /** Reponses aux choix, cles qualifiees par origine (§B2), ex. "fighter.l1.c1". */
  choices?: Record<string, unknown>;
  /** V5-21 : les heures de pratique par compétence (`runtimeState.practice.hours`), lues seulement avec `ruleset.competences`. */
  heures?: Readonly<Record<string, number>>;
}

/** V4-197 — le nom d'un objet fabriqué par un effet d'une règle (`crafted {rule, effect}`), tel que le lisent les sorts tenus. */
/** Même forme que `grantedFeatureSpells` (subclass.ts) écrit dans `whileHolding`. */
export function objetFabrique(rule: string, effect: string): string {
  return `${rule}:${effect}`;
}

/** V4-197 — l'objet fabriqué que cette ligne du sac est, s'il est tenu en main (équipé à la main) ; sinon rien. */
export function fabriqueTenu(item: { equipped?: boolean; slot?: string; crafted?: { rule: string; effect: string } }): { fabriqueTenu?: string } {
  return item.crafted && item.equipped === true && item.slot !== undefined && /hand/.test(item.slot) ? { fabriqueTenu: objetFabrique(item.crafted.rule, item.crafted.effect) } : {};
}

export interface EquippedItem {
  key: string;
  /** V4-197 (Carte stellaire) : la ligne est un objet fabriqué tenu en main (`fabriqueTenu`). */
  fabriqueTenu?: string;
  label: string;
  equipped: boolean;
  modifiers: Modifier[];
  /** V3.1-129 : ressources déclarées par l'objet (Bâton de charges) ; comptées équipé, et lié s'il demande un lien. */
  resources?: RuleResource[];
  requiresAttunement?: boolean;
  attuned?: boolean;
  /** AG-19 (ADR 0107) : sorts accordés par l'objet (bloc « Objet équipable » d'un artéfact), comptés équipé, et lié s'il demande un lien. */
  spells?: FeatureSpell[];
  /** V4-402 : les déclencheurs d'un objet assemblé (abattre un ennemi, le début du tour), comptés équipé, et lié s'il demande un lien. */
  triggers?: Trigger[];
  /** V3.1-155 : la catégorie d'armure de l'objet (`Shield` pour un bouclier) — la CA sans armure en dépend. */
  armorCategory?: "Light" | "Medium" | "Heavy" | "Shield";
  /** V5-21 : la clé de règle de l'arme, pour lire la compétence de l'arme en main. */
  weaponKey?: string;
  /** V4-93 : la Force minimale de l'armure (vitesse réduite en dessous). */
  strengthMinimum?: number;
  /** V5-51 : ce que sa facture ôte au palier de Port d'armure (règles sans classes). */
  allegement?: number;
  /** V4-93 : l'armure donne le désavantage en Discrétion. */
  stealthDisadvantage?: boolean;
}

export interface ActiveEffect {
  key: string;
  label: string;
  modifiers: Modifier[];
  /** V3.1-158 : la règle qui a posé l'effet ; si le personnage la possède, ses formules lisent la table de sa classe (bonus de dégâts de la Rage). */
  ruleKey?: string;
}

// --- Fiche derivee (§B7) ----------------------------------------------------

export type RollState = "advantage" | "disadvantage" | "normal";

export interface AbilityResult {
  score: number;
  mod: number;
  sources: Source[];
}

export interface SavingThrowResult {
  mod: number;
  proficient: boolean;
  rollState: RollState;
  sources: Source[];
  /** V3.1-155 : dés de bonus (Bénédiction), lancés à chaque jet. */
  dice: BonusDie[];
}

/** V3.1-46 : un jet de caractéristique (Force, Dextérité…), hors compétence. */
export interface AbilityCheckResult {
  mod: number;
  /** La moitié de la maîtrise s'y ajoute (Touche-à-tout). */
  halfProficiency: boolean;
  rollState: RollState;
  sources: Source[];
  /** V3.1-155 : dés de bonus (Bénédiction), lancés à chaque jet. */
  dice: BonusDie[];
}

export interface SkillResult {
  mod: number;
  /** `half` : sans maîtrise, mais la moitié de la maîtrise s'ajoute (Touche-à-tout, V3.1-46). */
  proficiency: "none" | "half" | "proficient" | "expertise";
  rollState: RollState;
  sources: Source[];
  /** V3.1-155 : dés de bonus (Bénédiction), lancés à chaque jet. */
  dice: BonusDie[];
}

/** V3.2-269 : le test emploie-t-il une maîtrise (Savoir-faire) ? La demi-maîtrise de Touche-à-tout n'en est pas une. */
export function usesProficiency(skill: Pick<SkillResult, "proficiency">): boolean {
  return skill.proficiency === "proficient" || skill.proficiency === "expertise";
}

/**
 * V3.1-178 — les valeurs passives des règles 2024. Perception, Intuition,
 * Investigation : 10 + modificateur de la compétence, ±5 selon l'état du jet,
 * puis les bonus posés sur `passive.<compétence>`.
 */
export const PASSIVE_SKILLS = ["perception", "insight", "investigation"] as const;
export type PassiveSkill = (typeof PASSIVE_SKILLS)[number];
const PASSIVE_SKILL_LABELS: Record<PassiveSkill, string> = { perception: "Perception", insight: "Intuition", investigation: "Investigation" };

export interface PassiveResult {
  value: number;
  /** L'état du jet de la compétence (avantage : +5, désavantage : −5). */
  rollState: RollState;
  sources: Source[];
}

export interface DerivedSheet {
  /** V5-21 : les compétences d'une entité sans classe, avec leur niveau ; absent avec un ruleset à classes. */
  competences?: CompetenceDeLaFiche[];
  /** V5-33 : la magie vient du monde : elle se compose et se paie en points, sans emplacement ni préparation. */
  magieDuMonde?: true;
  abilities: Record<Ability, AbilityResult>;
  /** V4-56 : ce que les prérequis d'un don demandent (niveau, valeurs, capacités, formations), pour juger un don à prendre. */
  prerequisiteFacts: PrerequisiteFacts;
  proficiencyBonus: number;
  ac: { value: number; sources: Source[] };
  savingThrows: Record<Ability, SavingThrowResult>;
  /** V3.1-46 : les six jets de caractéristique. */
  abilityChecks: Record<Ability, AbilityCheckResult>;
  skills: Record<Skill, SkillResult>;
  /** V3.1-178 : Perception, Intuition et Investigation passives. */
  passives: Record<PassiveSkill, PassiveResult>;
  /** L'initiative : un test de Dextérité, plus ce qu'une règle pose sur `initiative` (Athlète accompli : l'avantage). */
  initiative: AbilityCheckResult;
  hitPoints: { max: number; hitDice: string; sources: Source[] };
  speed: { value: number; sources: Source[] };
  /** V4-93 : une armure portée sans formation : pas de sorts (le désavantage est déjà dans les jets). Absent : rien. */
  armureSansFormation?: { label: string };
  features: ResolvedFeature[];
  spellcasting?: {
    ability: Ability;
    saveDc: number;
    attackBonus: number;
    slots: Record<number, number>;
    /** V3.1-113 : réserve de pacte, séparée des emplacements ordinaires. */
    pactSlots?: { count: number; slotLevel: number };
  };
  /** V3.1-116 : sorts accordés par les aptitudes, au niveau atteint. */
  grantedSpells: GrantedSpell[];
  /** V4-402 : les déclencheurs que portent les objets actifs. */
  itemTriggers?: Trigger[];
  /** V4-197 (Carte stellaire) : les sorts accordés tant qu'un objet est tenu, retenus faute de l'avoir en main. Absent : aucun. */
  sortsATenir?: { key: string; featureKey: string; label: string }[];
  /** V3.1-129 : ressources déclarées par les règles du personnage. Seuls les usages consommés vivent dans l'état de jeu. */
  resources: SheetResource[];
  warnings: Warning[];
  encumbrance: EncumbranceResult;
  /** V3.1-155 (ADR 0074) : sens (en mètres), présents seulement s'ils valent plus que 0. */
  senses: Partial<Record<Sense, { value: number; sources: Source[] }>>;
  /**
   * V4-58 : la taille du personnage, lue sur la cible `size` (un rang de `TAILLES`, 0 = Très petite,
   * 2 = Moyenne par défaut, 5 = Gargantuesque) ; l'espèce la pose, un sort comme Agrandir pourra la décaler.
   */
  size: { value: Taille; sources: Source[] };
  /** V3.1-155 : vitesses spéciales (même unité que `speed`), présentes seulement si plus que 0. */
  speeds: Partial<Record<SpecialSpeed, { value: number; sources: Source[] }>>;
  /** V3.1-155 : maîtrises d'arme, d'armure ou d'outil accordées par une règle (`prof.weapon.martial`…). */
  grantedProficiencies: { target: string; label: string }[];
  /** V4-90 : les outils maîtrisés, en clés du SRD (`thieves-tools`) : classe, historique, choix, ou règle (`prof.tool.<clé>`). */
  toolProficiencies: string[];
  /** V5-50 : sans classe, le niveau et la maîtrise que lisent les règles du SRD qui ne viennent pas d'une technique (trait d'espèce, objet, sort gratuit). */
  reperes?: { level: number; proficiency: number };
  /** V5-50 : sans classe, le niveau que la pratique donne à chaque outil connu ; il remplace la caractéristique et la maîtrise. */
  niveauxDOutil?: Record<string, number>;
  /** V3.1-155 : les modificateurs résolus des cibles de jet (attaque, dégâts, critique), lus par `rollBonus`. */
  rollModifiers: Modifier[];
  /**
   * V4-106 (E6, E7) : les modificateurs qui ne jouent que dans une situation
   * (sauvegarde contre un état, allié au contact de la cible…), résolus mais
   * jamais appliqués d'office : `rollBonus` (avec `faits`) et
   * `sauvegardeEnSituation` les lisent au jet.
   */
  situationalModifiers: Modifier[];
  /** V3.1-164 (ADR 0076) : attaques par action Attaque (cible `attacks_per_action`, Attaque supplémentaire), 1 par défaut. */
  attacksPerAction: number;
  /** V5-22 : les attaques de l'action Attaque avec les seules armes d'une compétence ; absent sans technique de ce genre. */
  attaquesParCompetence?: { wielding: NonNullable<EquipmentCondition["wielding"]>; value: number }[];
  /** V4-137 (Lame assoiffée, Lame dévorante ; cible `attacks_per_action.pact`) : les attaques de l'action Attaque avec l'arme de pacte seulement ; 0 sans. */
  pactAttacksPerAction: number;
  /** V4-195 (Lenteur ; cible `spell_failure.somatic`) : la chance, en pourcentage, qu'un sort à composante somatique échoue ; absent : aucune. */
  spellFailureSomatic?: number;
  /** V4-195 (Hâte ; cible `extra_action.limited`) : une action en plus à chaque tour, limitée (une attaque, Foncer, Se désengager, Se cacher, Utiliser). */
  actionEnPlusLimitee?: true;
  /** V3.1-164 : les actions que la fiche peut prendre en action bonus (cibles `action_as_bonus.<action>`, Ruse). */
  bonusActionOptions: BonusActionOption[];
  /** V3.1-168 (ADR 0077) : types de dégâts résistés, doublés, ignorés — appliqués d'office par le moteur à tout dégât typé. */
  damageDefenses: DamageDefenses;
  /** V4-195 : les dégâts réduits d'un dé (Résistance), par type. */
  damageReduction: ReductionDeDegats[];
  /**
   * V4-247 (Armure d'Agathys ; cible `retaliation.melee.<type>`) : les dégâts que subit qui le touche d'une attaque au
   * corps à corps, tant qu'il lui reste des PV temporaires ; montant figé à la pose (l'emplacement).
   */
  retaliation: { type: string; amount: number; label: string }[];
  /** V3.1-180 (ADR 0078) : la lumière que le personnage émet (`light.bright`, `light.dim`, en mètres) ; `null` s'il n'en émet pas. */
  light: { bright: number; dim: number } | null;
  /** V3.1-180 (M15) : les étiquettes qui ne peuvent pas le viser (`untargetable.divination`). */
  untargetable: string[];
  /** V3.1-180 (M15) : les sorts précis auxquels il est immunisé (`immune.spell.<clé>`). */
  immuneSpells: string[];
  /** V4-125 (Esquive totale, cible `evasion`) : une sauvegarde de Dextérité pour moitié des dégâts n'en laisse aucun, ou la moitié si elle rate. */
  evasion: boolean;
  /** V4-118 (H1) : les caractéristiques que protège l'Esquive totale (`evasion` : la Dextérité ; `evasion.<car>` : une autre). Vide : aucune. */
  evasionAbilities: Ability[];
  /**
   * V4-197 — les colonnes de progression atteintes, toutes classes réunies (`column.<clé>` : dés psioniques, de
   * Supériorité…), pour les formules des activations ; la première classe l'emporte sur une clé commune.
   */
  columns: Record<string, number>;
  /** V4-118 (H3, cible `initiative.swap`) : aussitôt l'Initiative jouée, l'échanger avec un allié volontaire (Vigilant). */
  initiativeSwap: boolean;
  /** V4-118 (H5, cibles `spell_miss.half_damage[.cantrip]`) : un sort raté, ou réussi par la cible, inflige quand même la moitié de ses dégâts (Sort mineur appuyé : les sorts mineurs). */
  halfDamageOnSpellMiss: "none" | "cantrip" | "all";
  /** V4-118 (H10, cibles `cover.ignore[.ranged_weapon|.spell_attack]`) : les attaques qui ne voient pas l'abri partiel ou important de leur cible. Absent : aucune. */
  ignoredCover?: AbriIgnore[];
  /** V4-197 (Omniprésence, cible `cunning_strike.trip_second_target`) : un Croc-en-jambe de Frappe malicieuse vise aussi une seconde créature. */
  tripSecondTarget?: true;
  /**
   * V4-197 (Vengeur implacable, cibles `opportunity_hit.speed_zero` et `opportunity_hit.move_half`) : une attaque
   * d'Opportunité qui touche met la Vitesse de la cible à 0 jusqu'à la fin du tour, puis le porteur se déplace de la
   * moitié de sa Vitesse sans provoquer d'attaque d'Opportunité.
   */
  opportunityHit?: { speedZero: boolean; moveHalf: boolean };
  /** V4-197 (Ange vengeur, cible `fly.hover`) : son vol est stationnaire, il ne tombe pas À terre ou Neutralisé en l'air. */
  hover?: true;
  /** V4-195 (Lévitation, cible `levitation.max_m`) : la hauteur où le sort la porte (mètres), sans vitesse de vol. */
  levitationMaxM?: number;
  /** V4-197 (Chaos maîtrisé, cible `table.choose_of_two`) : une table qui le permet (`roll_table.choice_if`) se tire deux fois, l'un gardé. */
  doubleTirageDeTable?: true;
  /** V4-197 (Révélation incarnée : Déplacement sinueux) : se dégager d'une empoignade sans jet ni action, pour 1,50 m de déplacement (cible `escape.by_movement`). */
  evasionParLeDeplacement?: true;
  /** V4-197 (Vision ombreuse, cible `sight.unseen_by_darkvision`) : dans les Ténèbres, Invisible pour la vision dans le noir. */
  unseenByDarkvision?: true;
  /**
   * V4-197 (Vagabond des brumes, cible `teleport_companions.<sort>`) : chaque fois que le personnage lance ce sort,
   * sa téléportation peut emmener au moins ce nombre de créatures consentantes, par clé de sort. Absent : aucun.
   */
  teleportCompanions?: Record<string, number>;
  /**
   * V4-197 (Compagnon primitif) : le compagnon que ses aptitudes lui donnent, une bête qui le suit et n'agit que sur
   * ses ordres. Cibles `companion.creature.<clé>` (chaque fiche de créature au choix), `companion.primal_bond` (son
   * bonus de maîtrise aux sauvegardes de la bête), `companion.force_damage` (ses dégâts de force au choix),
   * `companion.common_action` (une action commune en plus de l'ordre), `companion.strikes` (ses frappes par ordre),
   * `companion.mark_bonus` (le bonus de la Marque du chasseur à sa première touche du tour) et
   * `companion.share_spells_m` (ses sorts sur lui-même touchent aussi la bête à cette distance). Absent : aucun compagnon.
   */
  compagnon?: { creatures: string[]; primalBond: boolean; forceDamage: boolean; commonAction: boolean; strikes: number; markBonus: boolean; shareSpellsM: number };
  /** V4-197 (Rossée de racines, cibles `weapon_mastery.extra.*`) : les bottes qu'il peut jouer en plus, à son tour, arme lourde ou polyvalente. */
  bottesEnPlus?: BotteEnPlus[];
  /** V4-197 (Rossée de racines, cible `reach.own_turn.heavy_versatile`) : les mètres d'allonge en plus à son tour, arme lourde ou polyvalente. */
  allongeASonTour?: number;
  /** V4-197 (Harmonisation élémentaire, cible `reach.unarmed`) : les mètres d'allonge en plus des attaques à mains nues. */
  allongeAMainsNues?: number;
  /** V4-152 : l'abri reçu d'une règle (cible `cover`) : 0, 2 (partiel) ou 5 (important) ; ajouté à la CA au moment de l'attaque. */
  cover: number;
  /** V4-125 (Insaisissable, cible `attacks_against.no_advantage`) : aucune attaque contre lui n'a l'avantage, sauf s'il est Neutralisé. */
  elusive: boolean;
  /** V4-126 (Réflexes de voleur, cible `initiative.second_turn`) : au premier round, un second tour à son rang d'Initiative moins cette valeur ; 0 sans la règle. */
  secondTurnOffset: number;
  /**
   * V4-125 — le saut (règles 2024), en pieds comme `speed` : en longueur, la
   * valeur de Force avec élan (la moitié sans) ; en hauteur, 3 + modificateur
   * de Force avec élan. Monte-en-l'air (cible `jump.dex`) lit la Dextérité.
   */
  jump: { ability: "str" | "dex"; long: number; high: number };
  /** V4-125, V5-51 : le nombre d'objets liés à la fois, d'après le réglage de la partie (3 ; Utilisation d'objets magiques : un de plus, cible `attunement_slots`) ; `null` : pas de limite. */
  attunementSlots: number | null;
  /** V5-51 : ce que demande un lien ; absent, un repos court. */
  attunementBond?: TempsDuLien;
  /** V4-167 (Fureur élémentaire améliorée, cible `spell_range.cantrip`) : les mètres ajoutés à la portée d'un sort mineur d'au moins 3 m (`porteeDuSortMineur`). */
  cantripRangeBonusM: number;
  /** V4-130 (Sens du danger, cible `danger_sense`) : l'avantage aux sauvegardes de Dextérité, sauf Neutralisé (`sensDuDangerJoue`). */
  dangerSense: boolean;
  /** V4-136 (Esprit occulte, cible `concentration_advantage`) : l'avantage aux sauvegardes de Constitution qui maintiennent la Concentration. */
  concentrationAdvantage: boolean;
  /**
   * V4-197 (Forme stellaire : Dragon, cibles `d20_floor.<clé>`) : le d20 compte au moins cette valeur pour ces jets —
   * `check.<carac>` (tests de caractéristique et de compétence), `concentration` (maintien de la Concentration).
   */
  planchersDuD20?: Readonly<Record<string, number>>;
  /** V4-173 (Chasseur implacable) : les sorts dont subir des dégâts ne rompt pas la Concentration (`concentration_kept.<sort>`). */
  concentrationKept: string[];
  /** V4-173 (Cauchemar de la horde) : les attaques d'opportunité contre le personnage ont le Désavantage. */
  opportunityDisadvantage: boolean;
  /** V4-173 (Infatigable) : chaque repos court retire un niveau d'Épuisement. */
  shortRestExhaustion: boolean;
  /** V4-130 (Puissance indomptable, cible `indomitable_might`) : un total de Force jamais sous la valeur de Force (`totalIndomptable`). */
  indomitableMight: boolean;
  /** V4-130 (Rage aveugle, cibles `immune_condition.<état>`) : les états qui ne le prennent pas. */
  conditionImmunities: string[];
  /** V4-130 : la catégorie d'armure portée (la Rage finit en armure lourde). */
  armorWorn: "none" | "light" | "medium" | "heavy";
  /** V4-110 (E12) : les capacités de monde (respirer sous l'eau, Transe…), chacune lue par un seul module (`capacitesDeMonde.ts`). */
  worldCapabilities: WorldCapabilities;
  /** V4-171 : les soins renforcés (cibles `heal.*` : Disciple de la Vie, Guérisseur béni, Guérison suprême), lus par `clerc.ts`. */
  healing: SoinsDeLaFiche;
  /** V4-172 (Arts martiaux, cible `martial_arts.die`) : les faces du dé d'Arts martiaux, sans armure ni bouclier ; absent : pas d'Arts martiaux. */
  martialArtsDie?: number;
  /**
   * V4-195 (Crosse des druides, cibles `spell_weapon.die` et `spell_weapon.count`) : le gourdin ou le bâton tenu
   * frappe avec ce dé, par la caractéristique d'incantation. Absent : pas de sort sur l'arme.
   */
  armeDeSort?: { count: number; faces: number; label: string; damageType?: string };
  /**
   * V4-195 (Modification d'apparence, cibles `natural_weapon.<type>`) : la frappe à mains nues inflige ce dé, de ce
   * type, par la caractéristique d'incantation (`frappeAvecArmeNaturelle`). Absent : la frappe ordinaire.
   */
  armeNaturelle?: { faces: number; damageType: string; label: string; /** V4-197 (Dégâts bardiques) : par la Dextérité si elle vaut mieux, jamais par la caractéristique d'incantation. */ finesse?: true };
  /** V4-172 (Frappes renforcées, cible `empowered_strikes`) : la frappe à mains nues peut infliger des dégâts de force. */
  empoweredStrikes?: boolean;
  /** V4-197 (Attaque supplémentaire de la Vaillance, cible `attack_action.cantrip`) : un sort mineur d'une action à la place d'une attaque. */
  cantripInAttack?: true;
  /** V4-197 (Magie de guerre améliorée, cible `attack_action.spell_two_attacks`) : un sort d'une action jusqu'à ce niveau à la place de deux attaques. */
  spellInAttack?: { maxLevel: number };
  /** V4-197 (Arme occulte, cible `disarm.immune`) : ne peut être désarmé tant qu'il n'est pas Neutralisé. */
  disarmImmune?: true;
  /** V4-401 (armure d'adamantium, cible `critical_against.never`) : un coup critique subi devient un coup normal. */
  sansCritiqueSubi?: true;
  /** V4-197 (Formes du cercle, cible `wild_shape.cr_max`) : le FP maximal de la Forme sauvage, s'il passe la table. */
  wildShapeCrMax?: number;
  /** V4-197 (Magie de guerre, cible `bonus_attack.after_action_spell`) : une attaque d'arme par l'action Bonus après un sort d'une action. */
  bonusAttackAfterSpell?: true;
  /** V4-197 (Frappes agiles, cible `unarmed_strike.after_bardic_inspiration`) : une frappe à mains nues offerte avec l'Inspiration dépensée. */
  agileStrikes?: true;
  /**
   * V4-197 (Maître télékinétique, cible `bonus_attack.while_concentrating`) : une attaque d'arme par l'action Bonus à
   * chaque tour, tant que le personnage se concentre sur l'un de ces sorts (ceux qu'accorde l'aptitude qui porte la cible).
   */
  bonusAttackWhileConcentrating?: string[];
  /**
   * V4-247 (Vif carquois, cible `bonus_attack.ranged`) : l'action Bonus paie ce nombre d'attaques d'une arme à
   * distance, l'action épuisée, tant que l'effet dure (il tient par la Concentration du sort).
   */
  rangedBonusAttacks?: number;
}

export interface DamageDefenses {
  resist: string[];
  vulnerable: string[];
  immune: string[];
  /** V4-195 : des dégâts d'un type réduits d'un montant déjà lancé (Résistance) ; posé par le serveur avant un coup, jamais par la fiche. */
  reduction?: { type: string; amount: number; label: string }[];
}

/** V4-195 (Résistance, le sort mineur ; cible `damage_reduction.<type>`) : des dégâts d'un type réduits d'un dé, lancé par le serveur à chaque coup. */
export interface ReductionDeDegats {
  type: string;
  count: number;
  faces: number;
  label: string;
}

/** V3.1-164 : les actions standard qu'une règle peut rendre disponibles en action bonus. */
/** V4-125 (Mains lestes du Voleur) : `sleight_of_hand` (un test d'Escamotage), `magic_item` (l'action Magie pour un objet magique). */
export const BONUS_ACTION_OPTIONS = ["dash", "disengage", "hide", "search", "use_object", "dodge", "sleight_of_hand", "magic_item"] as const;
export type BonusActionOption = (typeof BONUS_ACTION_OPTIONS)[number];

export const SENSES = ["darkvision", "blindsight", "tremorsense", "truesight"] as const;
export type Sense = (typeof SENSES)[number];
export const SPECIAL_SPEEDS = ["fly", "swim", "climb", "burrow"] as const;
export type SpecialSpeed = (typeof SPECIAL_SPEEDS)[number];

// --- Empilement generique (§B4 regles 1-5) ---------------------------------

const LAYER_ORDER: readonly Layer[] = [1, 2, 3, 4, 5, 6, 7];

function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/**
 * Empile les modificateurs numeriques d'une cible donnee (§B4). `set` efface
 * tout ce qui precede sur cette cible (regle 4) ; `min`/`max` sont des bornes
 * appliquees en dernier (regle 5), quelle que soit leur couche d'origine.
 */
function resolveTargetStack(
  target: string,
  modifiers: readonly Modifier[],
  base: number,
  baseLabel: string | null,
): { value: number; sources: Source[] } {
  // V3.1-155 : un modificateur fait seulement de dés n'a pas de nombre — ses dés vivent à part (`dice`).
  const relevant = modifiers.filter(
    (m) => m.target === target && m.value !== undefined && (m.op === "add" || m.op === "set" || m.op === "min" || m.op === "max"),
  );

  let value = base;
  let sources: Source[] = baseLabel === null ? [] : [{ label: baseLabel, value: base }];
  const mins: number[] = [];
  const maxes: number[] = [];

  for (const layer of LAYER_ORDER) {
    const inLayer = relevant.filter((m) => m.layer === layer);

    for (const m of inLayer) {
      if (m.op === "min") mins.push(m.value!);
      if (m.op === "max") maxes.push(m.value!);
    }

    const sets = inLayer.filter((m) => m.op === "set");
    if (sets.length > 0) {
      const winning = sets[sets.length - 1];
      value = winning.value!;
      sources = [{ label: winning.label, value: winning.value! }];
    }

    const adds = inLayer.filter((m) => m.op === "add");
    const stackAdds = adds.filter((m) => (m.stacking ?? "stack") === "stack");
    const highestAdds = adds.filter((m) => m.stacking === "highest");
    const uniqueAdds = adds.filter((m) => m.stacking === "unique");

    for (const m of stackAdds) {
      value += m.value!;
      sources.push({ label: m.label, value: m.value! });
    }
    if (highestAdds.length > 0) {
      const top = highestAdds.reduce((a, b) => (b.value! > a.value! ? b : a));
      value += top.value!;
      sources.push({ label: top.label, value: top.value! });
    }
    if (uniqueAdds.length > 0) {
      const first = uniqueAdds[0];
      value += first.value!;
      sources.push({ label: first.label, value: first.value! });
    }
  }

  if (mins.length > 0) value = Math.max(value, ...mins);
  if (maxes.length > 0) value = Math.min(value, ...maxes);

  return { value, sources };
}

/**
 * V4-193 — la même pile, pour qui n'a pas de fiche de personnage (un PNJ à fiche allégée qui porte Bouclier de la foi
 * ou Peau d'écorce) : `add`, `set`, puis les bornes `min` et `max`, sur sa valeur de départ.
 */
export function pileSurUneValeur(target: string, modifiers: readonly Modifier[], base: number): number {
  return resolveTargetStack(target, modifiers, base, null).value;
}

/**
 * Une pile posée SUR une valeur déjà calculée (caractéristique + maîtrise) :
 * les bonus chiffrés d'une sauvegarde ou d'une compétence (`add`, `set`,
 * `min`, `max`), avec les mêmes règles que `resolveTargetStack`. Les sources
 * de départ restent en tête ; un `set` les remplace, comme partout ailleurs.
 */
function stackOnto(target: string, modifiers: readonly Modifier[], base: number, baseSources: readonly Source[]): { value: number; sources: Source[] } {
  const r = resolveTargetStack(target, modifiers, base, null);
  const fixe = modifiers.some((m) => m.target === target && m.op === "set");
  return { value: r.value, sources: fixe ? r.sources : [...baseSources, ...r.sources] };
}

/**
 * Etat d'un jet (§B4 regle 6) : avantage et desavantage ne s'empilent jamais
 * et s'annulent mutuellement des qu'ils coexistent sur la meme cible.
 */
/** Avantage et désavantage d'une ou plusieurs cibles (une compétence est aussi un jet de sa caractéristique). */
export function resolveRollState(target: string | readonly string[], modifiers: readonly Modifier[]): RollState {
  const targets = typeof target === "string" ? [target] : target;
  const hasAdvantage = modifiers.some((m) => targets.includes(m.target) && m.op === "advantage");
  const hasDisadvantage = modifiers.some((m) => targets.includes(m.target) && m.op === "disadvantage");
  if (hasAdvantage && hasDisadvantage) return "normal";
  if (hasAdvantage) return "advantage";
  if (hasDisadvantage) return "disadvantage";
  return "normal";
}


// --- Points de vie (multiclassage, §B3 ; jet de de, V2-G1) -----------------

export function averageHitDie(faces: number): number {
  return Math.floor(faces / 2) + 1;
}

/** V3.1-176 : `max` (le dé entier) s'ajoute à la moyenne et au jet. */
export const HP_GAIN_CHOICES = ["average", "rolled", "max"] as const;
export type HpGainChoice = (typeof HP_GAIN_CHOICES)[number];

/** Un seul gain de PV (V2-G1) : la moyenne 5e (arrondie au superieur), le dé entier (V3.1-176), ou un jet reel via le RNG injecte — jamais `Math.random()` (CLAUDE.md regle 6). Pure : le RNG vient toujours de l'appelant (le serveur pour une vraie montee de niveau). */
export function resolveHpGain(choice: HpGainChoice, dieFaces: number, rng: Rng): number {
  if (choice === "average") return averageHitDie(dieFaces);
  if (choice === "max") return dieFaces;
  return rollDice(1, dieFaces, rng).total;
}

function computeHitPoints(
  build: CharacterBuild,
  ruleset: ResolvedRuleset,
  conMod: number,
  extraModifiers: readonly Modifier[],
): { max: number; hitDice: string; sources: Source[] } {
  let diceTotal = 0;
  const hitDiceParts: string[] = [];
  let totalLevel = 0;

  build.classes.forEach((cl, index) => {
    const klass = ruleset.classes[cl.key];
    if (!klass) return;
    totalLevel += cl.level;
    hitDiceParts.push(`${cl.level}d${klass.hitDie}`);

    // Seul le tout premier niveau du personnage (premiere classe, niveau 1)
    // prend le maximum du de de vie ; tous les autres niveaux — y compris
    // les suivants de la meme classe — prennent soit une valeur JETEE et
    // enregistree (`hpRolls`, V2-G1), soit a defaut la moyenne (§B3,
    // comportement inchange pour un personnage sans historique de jets).
    const levelsAtAverage = index === 0 ? cl.level - 1 : cl.level;
    if (index === 0) diceTotal += klass.hitDie;
    const rolls = cl.hpRolls ?? [];
    const recordedCount = Math.min(rolls.length, levelsAtAverage);
    for (let i = 0; i < recordedCount; i++) diceTotal += rolls[i];
    diceTotal += (levelsAtAverage - recordedCount) * averageHitDie(klass.hitDie);
  });

  const conTotal = conMod * totalLevel;
  const base = diceTotal + conTotal;
  const sources: Source[] = [
    { label: `Des de vie (${hitDiceParts.join(" + ")})`, value: diceTotal },
    { label: "Constitution", value: conTotal },
  ];

  const extra = resolveTargetStack("hp.max", extraModifiers, 0, null);
  const max = base + extra.value;

  return { max, hitDice: hitDiceParts.join(" + "), sources: [...sources, ...extra.sources] };
}

/** Ce que vaut une compétence voisine, en mots : la moitié à l'ordinaire. */
const partEnMots = (part: number | undefined): string => (part === undefined || part === 0.5 ? "moitié" : part === 0.75 ? "trois quarts" : "en partie");

/** V5-21 — les points de vie d'une entité sans classe : un socle, et tant par niveau de Vigueur. */
function pointsDeViePratiques(vigueur: string, niveau: number, dons: DonsPortes, extraModifiers: readonly Modifier[]): { max: number; hitDice: string; sources: Source[] } {
  const parVigueur = PV_PAR_VIGUEUR * niveau;
  const extra = resolveTargetStack("hp.max", extraModifiers, 0, null);
  const parDon = niveau > 0 ? pvParVigueur(dons).map((d) => ({ label: d.label, value: d.value * niveau })) : [];
  const total = PV_DE_DEPART + parVigueur + parDon.reduce((n, d) => n + d.value, 0) + extra.value;
  return { max: total, hitDice: "", sources: [{ label: "Base", value: PV_DE_DEPART }, { label: vigueur, value: parVigueur }, ...parDon, ...extra.sources] };
}

// --- Prerequis (§B5, V4-56) -----------------------------------------------

function checkPrerequisites(feature: ResolvedFeature, facts: PrerequisiteFacts): Warning[] {
  return unmetPrerequisites(feature.prerequisites ?? [], facts).map((u) => ({
    kind: "unmet_prerequisite" as const,
    featureKey: feature.key,
    message: `Prérequis non rempli pour « ${feature.label} » : ${u.reason}`,
  }));
}

// --- Fonction principale ----------------------------------------------------

/** V3.1-121 : un modificateur « par niveau » prend sa valeur finale ici, une seule fois, avant toute pile. Les sources affichent donc le total (« Ténacité naine 4 » au niveau 4). */
function scaleByLevel(m: Modifier, totalLevel: number): Modifier {
  return m.perLevel && m.value !== undefined ? { ...m, value: m.value * totalLevel } : m;
}

type Refs = Record<string, number>;

/** V3.1-155 (ADR 0074) : `…{choice:<clé>}` prend la réponse du personnage ; sans réponse, la cible ne vise rien. */
export function resolveChoiceTarget(target: string, choices: CharacterBuild["choices"]): string | null {
  const m = /\{choice:([^}|]+)(?:\|([^}]+))?\}/.exec(target);
  if (!m) return target;
  // Une réponse est une clé, ou une liste de clés (même lecture que `asKeyList`, choices.ts) : la première compte.
  const brut = choices?.[m[1]!];
  const v = Array.isArray(brut) ? brut.find((x): x is string => typeof x === "string") : brut;
  if (typeof v !== "string" || v === "") return null;
  // V4-167 (Protégé de dame Nature) : `{choice:<clé>|arid=fire,polar=cold}` traduit la réponse ; une réponse absente de la table ne donne rien.
  if (m[2] !== undefined) {
    const table = new Map(m[2].split(",").map((paire) => paire.split("=").map((x) => x.trim()) as [string, string]));
    const traduit = table.get(v.toLowerCase());
    return traduit ? target.replace(m[0], traduit) : null;
  }
  return target.replace(m[0], v.toLowerCase());
}

/**
 * V4-118 (brique étroite H2) — la forme plurielle : `{choice:*.<suffixe>}` prend
 * les réponses de TOUS les choix dont la clé finit par `.<suffixe>` (une
 * manifestation prise deux fois désigne deux sorts) ; une cible par réponse.
 * Sans joker, la lecture de `resolveChoiceTarget` (zéro ou une cible).
 */
export function resolveChoiceTargets(target: string, choices: CharacterBuild["choices"]): string[] {
  const m = /\{choice:\*\.([^}|]+)\}/.exec(target);
  if (!m) {
    const une = resolveChoiceTarget(target, choices);
    return une === null ? [] : [une];
  }
  const suffixe = `.${m[1]!}`;
  const reponses = Object.entries(choices ?? {})
    .filter(([k]) => k.endsWith(suffixe))
    .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
    .filter((v): v is string => typeof v === "string" && v !== "");
  return [...new Set(reponses)].map((v) => target.replace(m[0], v.toLowerCase()));
}

function evalSide(side: number | FormulaNode, refs: Refs): number {
  return typeof side === "number" ? side : Math.floor(evaluate(side, refs, SANS_DE, "average").value);
}

/**
 * V3.1-155 (ADR 0074) — la valeur d'un modificateur en formule, résolue :
 * le nombre dans `value`, les dés de bonus dans `dice` (« 1d4 + 1 » → 1 et
 * 1d4). Une formule incalculable compte 0 et lève un avertissement.
 */
/**
 * V4-107 — les modificateurs d'une créature sans fiche de personnage (un PNJ
 * qui porte la Marque du chasseur), calculés avec ses nombres ; une formule
 * qui ne se calcule pas vaut 0, comme sur une fiche.
 */
export function materialiserModificateurs(mods: readonly Modifier[], refs: Readonly<Record<string, number>>): Modifier[] {
  const ignores: Warning[] = [];
  return mods.map((m) => materializeModifier(m, { ...refs }, ignores));
}

/** V4-195 — les termes d'une somme, avec leur signe : « 0 - 1d4 » donne 0 (+) et 1d4 (−). */
function termesSignes(n: FormulaNode, signe: 1 | -1 = 1): { term: FormulaNode; signe: 1 | -1 }[] {
  if (n.op === "add") return [...termesSignes(n.args[0], signe), ...termesSignes(n.args[1], signe)];
  if (n.op === "sub") return [...termesSignes(n.args[0], signe), ...termesSignes(n.args[1], signe === 1 ? -1 : 1)];
  return [{ term: n, signe }];
}

function materializeModifier(m: Modifier, refs: Refs, warnings: Warning[]): Modifier {
  if (!m.formula) return m;
  const { formula, ...rest } = m;
  let value = 0;
  let hasNumber = false;
  const dice: BonusDie[] = [];
  try {
    for (const { term, signe } of termesSignes(formula)) {
      if (!containsDice(term)) {
        value += signe * evaluate(term, refs, SANS_DE, "average").value;
        hasNumber = true;
        continue;
      }
      if (term.op !== "dice") throw new Error("un dé de bonus s'écrit seul, ajouté à un nombre (« 1d4 + 1 ») ou retiré (« 0 - 1d4 »)");
      const count = evalSide(term.count, refs);
      const faces = evalSide(term.faces, refs);
      if (faces < 1 || count < 0) throw new Error(`dé invalide (${count}d${faces})`);
      if (count > 0) dice.push({ count, faces, label: m.label, source: m.source, ...(m.damageType ? { damageType: m.damageType } : {}), ...(signe < 0 ? { soustrait: true as const } : {}) });
    }
  } catch (err) {
    warnings.push({ kind: "modifier_formula", source: m.source, message: `${m.label} : ${err instanceof Error ? err.message : String(err)}` });
    return { ...rest, value: 0 };
  }
  return { ...rest, ...(hasNumber || dice.length === 0 ? { value: Math.floor(value) } : {}), ...(dice.length > 0 ? { dice } : {}) };
}

/** Les dés de bonus d'un jet : une règle `unique` ne compte qu'une fois par source. */
function collectDice(targets: readonly string[], modifiers: readonly Modifier[]): BonusDie[] {
  const out: BonusDie[] = [];
  const vus = new Set<string>();
  for (const m of modifiers) {
    if (!targets.includes(m.target) || m.op !== "add" || !m.dice) continue;
    if (m.stacking === "unique" || m.stacking === "highest") {
      if (vus.has(m.source)) continue;
      vus.add(m.source);
    }
    out.push(...m.dice);
  }
  return out;
}

export type RollQuery = (
  | {
      roll: "attack";
      kind: "weapon" | "spell";
      /** V3.1-168 : les propriétés de l'arme du jet (`finesse`…), pour les modificateurs `when.wielding`. */ properties?: readonly string[];
      /** V4-130 : la caractéristique de l'attaque (`attack.weapon.str`, Témérité : l'avantage aux attaques basées sur la Force). */ ability?: Ability;
    }
  | { roll: "damage"; kind: "weapon" | "spell"; ability?: Ability; damageType?: string; properties?: readonly string[]; /** V4-129 : l'école du sort (Évocation améliorée). */ school?: string; /** V4-167 : un sort mineur (`damage.spell.cantrip`, Incantation surpuissante). */ cantrip?: boolean; /** V4-171 : les listes du sort (`damage.spell.cantrip.cleric`). */ lists?: readonly string[]; /** V4-118 (H2) : la clé du sort (`damage.spell.key.<clé>`, Décharge déchirante). */ spellKey?: string }
) & {
  /** V4-106 (E7) : les faits du jet (allié au contact de la cible, états de la cible…) ; absents, aucun modificateur en situation ne joue. */
  faits?: FaitsDuJet;
  /** V4-59 (ADR 0157) : l'objet du sac qui fait le jet (`item:<id>`), pour les modificateurs `when.this_item` (Arme +1). Absent : aucun ne compte. */
  item?: string;
};

/**
 * V4-181 — l'arme de cet objet du sac est-elle magique ? Un modificateur « avec cette arme » vient de l'objet
 * lui-même (Arme +1) ou d'un effet lié à lui (Arme magique, Arme sacrée). La couche orange du Mur prismatique
 * arrête son tir ; la rouge et le Mur de vent, non.
 */
export function armeMagique(sheet: Pick<DerivedSheet, "rollModifiers">, itemId: string): boolean {
  // V4-184 : la pénalité de rouille (Antennes de l'oxydeur) porte sur l'arme sans la rendre magique.
  return sheet.rollModifiers.some((m) => m.when?.this_item === true && m.source === `item:${itemId}` && !m.craft && !(m.op === "add" && (m.value ?? 0) < 0));
}

export interface RollBonusResult {
  value: number;
  dice: BonusDie[];
  sources: Source[];
  rollState: RollState;
  /** Le plus petit d20 naturel qui fait un critique (20 par défaut, 19 pour le Critique amélioré). */
  critRange: number;
  /** ADR 0119 — chaque dé de dégâts compte au moins cette valeur (Armes à deux mains : 3), `null` sans plancher. */
  dieMin: number | null;
}

/**
 * V3.1-155 (ADR 0074) — ce qu'un jet d'attaque ou de dégâts reçoit des
 * règles du personnage : bonus chiffré, dés de bonus, avantage, plage de
 * critique. `damage.<genre>.<car>` vise une attaque faite avec cette
 * caractéristique (la Rage) ; `damage.<genre>.<type>`, un type de dégâts.
 */
export function rollBonus(sheet: Pick<DerivedSheet, "rollModifiers"> & Partial<Pick<DerivedSheet, "situationalModifiers">>, q: RollQuery): RollBonusResult {
  const targets =
    q.roll === "attack"
      ? ["attack", `attack.${q.kind}`, ...(q.ability ? [`attack.${q.kind}.${q.ability}`] : [])]
      : ["damage", `damage.${q.kind}`, ...(q.ability ? [`damage.${q.kind}.${q.ability}`] : []), ...(q.damageType ? [`damage.${q.kind}.${q.damageType.toLowerCase()}`] : []), ...(q.school ? [`damage.${q.kind}.school.${q.school.toLowerCase()}`] : []), ...(q.cantrip ? [`damage.${q.kind}.cantrip`, ...(q.lists ?? []).map((l) => `damage.${q.kind}.cantrip.${l}`)] : []), ...(q.spellKey ? [`damage.${q.kind}.key.${q.spellKey}`] : [])];
  // V4-106 (E7) : un modificateur en situation entre au jet quand les faits du jet la remplissent.
  const enSituation = q.faits ? (sheet.situationalModifiers ?? []).filter((m) => m.if && conditionVaut(m.if, q.faits!)) : [];
  const retenus = [...sheet.rollModifiers, ...enSituation]
    .filter((m) => targets.includes(m.target))
    // V3.1-168 : « avec une arme de finesse » ne compte que si l'arme du jet l'est.
    .filter((m) => !m.when?.wielding || wieldingAllows(m.when.wielding, q.properties ?? []))
    // V4-59 (ADR 0157) : « avec cette arme » ne compte que pour un jet fait avec l'objet qui le porte.
    .filter((m) => !m.when?.this_item || (q.item !== undefined && m.source === q.item))
    // V4-95 (Hache du berserker) : « avec une autre arme que celle-ci » ne compte que pour un jet fait avec un autre objet.
    .filter((m) => !m.when?.other_item || (q.item !== undefined && m.source !== q.item))
    .map((m) => ({ ...m, target: "roll" }));
  // V4-401 : le bonus de facture et celui de la magie de la même arme ne se cumulent pas.
  const matched = leMeilleurSeul(retenus, (m) => m.when?.this_item === true);
  const { value, sources } = resolveTargetStack("roll", matched, 0, null);
  const crits =
    q.roll === "attack"
      ? sheet.rollModifiers.filter((m) => (m.target === "crit_range" || m.target === `crit_range.${q.kind}`) && m.op === "set" && m.value !== undefined && deCetObjet(m, q.item) && wieldingAllows(m.when?.wielding, q.properties)).map((m) => m.value!)
      : [];
  return {
    value,
    dice: collectDice(["roll"], matched),
    sources,
    rollState: q.roll === "attack" ? resolveRollState("roll", matched) : "normal",
    critRange: Math.min(20, ...crits),
    dieMin: damageDieMin(sheet.rollModifiers, q),
  };
}

/**
 * V4-195 (Malédiction) — les dés de dégâts qu'un sort ajoute à UNE cible, d'après les faits de cette cible
 * (`damage.spell_target`, sous condition) : un sort à sauvegarde lance ses dés une fois pour toutes ses cibles,
 * ce dé-ci se lance à part pour chacune. Le modificateur `damage` (les attaques) n'en fait pas partie.
 */
export function desSurLaCibleDuSort(sheet: Partial<Pick<DerivedSheet, "situationalModifiers">>, faits: FaitsDuJet): BonusDie[] {
  const pris = (sheet.situationalModifiers ?? []).filter((m) => m.target === "damage.spell_target" && m.if && conditionVaut(m.if, faits));
  return collectDice(["damage.spell_target"], pris);
}

/** Combat à deux armes : le modificateur de caractéristique s'ajoute-t-il aux dégâts de l'attaque en plus d'une arme Légère ? */
export function lightExtraAddsAbility(sheet: Pick<DerivedSheet, "rollModifiers">): boolean {
  return sheet.rollModifiers.some((m) => m.target === "light_extra.ability_damage" && m.op === "set" && (m.value ?? 0) > 0);
}

/** V4-401 : un modificateur « avec cette arme » (`when.this_item`) ne compte que pour un jet fait avec l'objet qui le porte. */
function deCetObjet(m: Modifier, item: string | undefined): boolean {
  return !m.when?.this_item || (item !== undefined && m.source === item);
}

/**
 * V4-401 (specs/butin-procedural.md §4.1) — le bonus de facture d'un objet et le bonus magique du même objet, sur une
 * même cible : le plus grand seul compte. `magique` dit quels autres modificateurs viennent de la magie de l'objet ;
 * une pénalité (facture grossière, rouille) compte toujours.
 */
export function leMeilleurSeul(modifiers: readonly Modifier[], magique: (m: Modifier) => boolean): Modifier[] {
  const estUnBonus = (m: Modifier) => m.op === "add" && !m.damageType && (m.value ?? 0) > 0;
  const total = (l: readonly Modifier[]) => l.reduce((s, m) => s + m.value!, 0);
  const ecartes = new Set<Modifier>();
  for (const cible of new Set(modifiers.map((m) => m.target))) {
    const bonus = modifiers.filter((m) => m.target === cible && estUnBonus(m));
    const facture = bonus.filter((m) => m.craft);
    const magie = bonus.filter((m) => !m.craft && magique(m));
    if (facture.length === 0 || magie.length === 0) continue;
    for (const m of total(facture) > total(magie) ? magie : facture) ecartes.add(m);
  }
  return modifiers.filter((m) => !ecartes.has(m));
}

/** Le plancher des dés de dégâts : le plus haut `die_min.<genre>` posé, si l'arme du jet satisfait sa condition. */
function damageDieMin(modifiers: readonly Modifier[], q: RollQuery): number | null {
  if (q.roll !== "damage") return null;
  const planchers = modifiers
    .filter((m) => (m.target === "die_min" || m.target === `die_min.${q.kind}`) && m.op === "set" && m.value !== undefined)
    .filter((m) => !m.when?.wielding || wieldingAllows(m.when.wielding, q.properties ?? []))
    .filter((m) => deCetObjet(m, q.item))
    .map((m) => m.value!);
  return planchers.length > 0 ? Math.max(...planchers) : null;
}

export function characterSheet(
  build: CharacterBuild,
  ruleset: ResolvedRuleset,
  equipment: EquippedItem[],
  activeEffects: ActiveEffect[],
  /** Poids total porte (§ encombrement) — 0 par defaut, aucun appelant existant n'est affecte. */
  carriedWeight = 0,
  /** V4-97 : la Force cumulée des porteurs à gages, qui prennent leur part de la charge. */
  forceDesPorteurs = 0,
): DerivedSheet {
  const totalLevel = build.classes.reduce((sum, c) => sum + c.level, 0);
  // V5-21 (specs/regles-sans-classes.md §2 et §6) : sans classe, chaque valeur part d'une compétence. Les six
  // caractéristiques n'en sont plus que l'ombre : leur modificateur est le niveau de la compétence de fond.
  const lecture = lectureSousDons(ruleset.dons ?? []);
  const pratique = ruleset.competences ? lecteurDeCompetences(ruleset.competences, build.heures ?? {}, lecture) : null;
  const proficiencyBonus = pratique ? 0 : bonusDeMaitriseAuNiveau(totalLevel);
  // V5-50 : un trait d'espèce ou un objet compte ses usages et ses dés au niveau auquel la personne se compare.
  const reperes = pratique ? ((level) => ({ level, proficiency: bonusDeMaitriseAuNiveau(level) }))(niveauDePersonnage([], { catalogue: ruleset.competences!, lecteur: pratique })) : null;
  const lus = reperes ?? { level: totalLevel, proficiency: proficiencyBonus };

  // V3.1-168 (ADR 0077) : les retouches des aptitudes (Aura étendue) s'appliquent avant tout calcul.
  const features = applyPatches(build.featureKeys.map((k) => ruleset.features[k]).filter((f): f is ResolvedFeature => f != null));
  const choix = choixParRegle(build.choices, features);
  // V3.1-168 : ce que l'équipement permet (`when`) — la catégorie d'armure portée, un bouclier.
  const armurePortee = equipment.find((e) => e.equipped && e.armorCategory !== undefined && e.armorCategory !== "Shield")?.armorCategory;
  const categorie = armurePortee ? (armurePortee.toLowerCase() as "light" | "medium" | "heavy") : "none";
  const avecBouclier = equipment.some((e) => e.equipped && e.armorCategory === "Shield");
  const equipementPermet = (w: EquipmentCondition | undefined): boolean =>
    !w || ((w.armor === undefined || w.armor.includes(categorie)) && (w.shield === undefined || w.shield === avecBouclier));

  // V5-22 : hors des jets et du compte des attaques (jugés arme par arme), une technique d'arme vaut tant qu'une arme de sa compétence est en main.
  const enMain = pratique ? equipment.filter((e) => e.equipped && e.weaponKey !== undefined).map((e) => pratique.arme(e.weaponKey!)) : [];
  const armesPratiquees = pratique && enMain.length === 0 ? [pratique.arme(null)] : enMain;
  const competenceEnMain = (m: Modifier): boolean => {
    const demandees = competencesDemandees(m.when);
    return demandees.length === 0 || /^(attack|damage|crit_range|die_min|light_extra|attacks_per_action)(\.|$)/.test(m.target) || armesPratiquees.some((a) => a.key !== null && demandees.includes(a.key));
  };

  // Regle de multiclassage : seule la premiere classe accorde des maitrises
  // de sauvegarde (§B4 layer 3).
  const firstClass = build.classes[0] ? ruleset.classes[build.classes[0].key] : undefined;
  const savingThrowProficiencyMods: Modifier[] = (firstClass?.savingThrowProficiencies ?? []).map((ability) => ({
    target: `save.${ability}`,
    op: "proficiency",
    source: `class:${firstClass!.key}`,
    label: firstClass!.label,
    layer: 3,
  }));

  // V3.1-155 (ADR 0074) : chaque modificateur garde la provenance de sa règle
  // (`class:<clé>`) pour ses formules : `class.level` et `column.*` en dépendent.
  type Brut = { m: Modifier; origin?: string };
  // V4-93 : les formations d'armure, lues avant tout calcul (un bouclier sans formation ne donne pas sa CA).
  // Une fiche sans classe (PNJ allégé) n'a pas de formations connues : on ne lui retire rien.
  const clesDeMaitrise = [
    ...features.flatMap((f) => f.modifiers),
    ...activeEffects.flatMap((e) => e.modifiers),
    ...equipment.filter(objetActif).flatMap((e) => e.modifiers),
  ].flatMap((m) => (m.op === "proficiency" ? [resolveChoiceTarget(m.target, choix) ?? m.target] : []));
  // Connues seulement si le ruleset a lu des maîtrises de classe : une classe maison sans liste ne pénalise personne.
  // V5-21 : sans classe, l'armure se porte sans malus à partir d'un palier ; un ruleset sans compétence d'armure ne pénalise personne.
  const formationsConnues = pratique ? pratique.role("armor").key !== null : build.classes.length > 0 && (ruleset.proficiencyKeys?.length ?? 0) > 0;
  // V5-51 : une armure de belle facture se porte un palier plus tôt.
  const armureEquipee = equipment.find((e) => e.equipped && e.armorCategory !== undefined && e.armorCategory !== "Shield");
  const formationsDePratique = pratique ? ["prof.armor.shield", ...PALIERS_D_ARMURE.filter((p) => pratique.role("armor").level >= palierDePort(p.level, armureEquipee?.allegement)).map((p) => p.cle)] : [];
  const formationsDArmure = armorTrainingsOf([...clesDeMaitrise, ...(ruleset.proficiencyKeys ?? []), ...formationsDePratique]);
  const effetsArmure = effetsDeLArmure({
    armure: armureEquipee ? { categorie: categorie as CategorieDArmure, ...(armureEquipee.strengthMinimum !== undefined && !pratique ? { forceMinimale: armureEquipee.strengthMinimum } : {}), ...(armureEquipee.stealthDisadvantage ? { desavantageDiscretion: true } : {}) } : null,
    bouclier: avecBouclier,
    formations: formationsDArmure,
    formationsConnues,
    // La Force est relue plus bas, une fois les caractéristiques résolues ; ici seuls comptent la formation et le bouclier.
    force: Number.POSITIVE_INFINITY,
    label: armureEquipee?.label ?? "",
    source: armureEquipee ? `item:${armureEquipee.key}` : "armor",
  });
  const sansCaDeBouclier = (e: EquippedItem, m: Modifier) => effetsArmure.bouclierSansFormation && e.armorCategory === "Shield" && m.target === "ac";
  // V5-51 : sans classes, un bel ouvrage ne sert qu'à qui sait manier cette arme ; la fiche dit pourquoi.
  const prerequisManques: Warning[] = [];
  const modificateursDe = (e: EquippedItem): Modifier[] => {
    if (!pratique || e.weaponKey === undefined) return e.modifiers;
    const { gardes, manque } = factureEnMain(e.modifiers, e.label, pratique.arme(e.weaponKey));
    if (manque) prerequisManques.push({ kind: "skill_requirement", source: `item:${e.key}`, message: manque.message });
    return gardes;
  };
  const tousLesBruts: Brut[] = [
    ...features.flatMap((f) => f.modifiers.map((m): Brut => ({ m, origin: f.source }))),
    ...savingThrowProficiencyMods.map((m): Brut => ({ m })),
    ...equipment.filter(objetActif).flatMap((e) => modificateursDe(e).filter((m) => !sansCaDeBouclier(e, m)).map((m): Brut => ({ m }))),
    ...activeEffects.flatMap((e) => {
      const origin = e.ruleKey ? features.find((f) => f.key === e.ruleKey)?.source : undefined;
      return e.modifiers.map((m): Brut => (origin ? { m, origin } : { m }));
    }),
  ].filter((b) => equipementPermet(b.m.when) && competenceEnMain(b.m)).flatMap((b) => {
    // V4-118 (H2) : un joker de choix donne une cible par réponse.
    return resolveChoiceTargets(b.m.target, choix).map((target) => (target === b.m.target ? b : { ...b, m: { ...b.m, target } }));
  });
  // V4-173 : une condition `has_feature` se fige ici, avec les règles du personnage (Tueur implacable).
  const aptitudesDuPerso = clesDesAptitudes(features);
  const figes = tousLesBruts.flatMap((b): Brut[] => {
    if (!b.m.if) return [b];
    const reste = figerAptitudes(b.m.if, aptitudesDuPerso);
    if (reste === false) return [];
    if (reste === true) {
      const m: Modifier = { ...b.m };
      delete m.if;
      return [{ ...b, m }];
    }
    return [{ ...b, m: { ...b.m, if: reste } }];
  });
  // V4-106 (E6, E7) : un modificateur en situation n'entre dans aucune valeur de la fiche ; il est résolu à part, plus bas.
  const brutsEnSituation = figes.filter((b) => b.m.if !== undefined);
  const bruts = figes.filter((b) => b.m.if === undefined);
  const formulaWarnings: Warning[] = [];
  const refsFor = (origin: string | undefined, extra: Refs): Refs => {
    const classLevel = grantingClassLevel(origin ?? "", build.classes);
    const technique = niveauDeLaTechnique(origin);
    const refs: Refs = { level: technique ?? lus.level, proficiency: technique ? bonusDeMaitriseAuNiveau(technique) : lus.proficiency, "class.level": classLevel, ...extra };
    if (technique) for (const f of features) if (f.source === origin) for (const [k, v] of Object.entries(f.columns ?? {})) refs[`column.${k}`] = v;
    if (origin?.startsWith("class:")) {
      for (const [k, v] of Object.entries(progressionAt(ruleset.classes[origin.slice("class:".length)]?.progression, classLevel))) refs[`column.${k}`] = v;
    }
    return refs;
  };
  const materialize = (liste: readonly Brut[], extra: Refs): Modifier[] =>
    liste.map((b) => scaleByLevel(materializeModifier(b.m, refsFor(b.origin, extra), formulaWarnings), lus.level));
  // Temps 1 : les caractéristiques — leurs formules ne lisent pas les caractéristiques.
  const pourCaracteristiques = (b: Brut) => b.m.target.startsWith("ability.");
  const pourVitessesSpeciales = (b: Brut) => b.m.target.startsWith("speed.");
  const allModifiers: Modifier[] = materialize(bruts.filter(pourCaracteristiques), {});

  // Couche 1 : caracteristiques attribuees, plus couches 2/5 (espece, ASI/dons).
  const abilities = {} as Record<Ability, AbilityResult>;
  for (const ability of ABILITIES) {
    const fond = pratique?.fond(FOND_DE_LA_CARACTERISTIQUE[ability]);
    const { value, sources } = resolveTargetStack(
      `ability.${ability}`,
      allModifiers,
      fond ? 10 + 2 * fond.level : build.abilities.assigned[ability],
      fond ? fond.name : "Valeur attribuée",
    );
    // V3.1-115 : le plafond du ruleset, sauf si un objet FIXE la valeur (« Force 19 »), qui peut le dépasser.
    // V5-21 : une compétence de fond n'a pas de plafond.
    const rulesetCap = pratique ? undefined : ruleset.characterRules?.ability_score_cap;
    // V4-56 : une hausse qui porte son propre plafond (faveur épique : 30) le relève pour cette caractéristique.
    const raised = allModifiers.filter((m) => m.target === `ability.${ability}` && m.cap !== undefined).map((m) => m.cap!);
    const cap = rulesetCap !== undefined && raised.length > 0 ? Math.max(rulesetCap, ...raised) : rulesetCap;
    const fixedByItem = allModifiers.some((m) => m.target === `ability.${ability}` && m.op === "set");
    const score = cap !== undefined && !fixedByItem ? Math.min(value, cap) : value;
    abilities[ability] = { score, mod: abilityModifier(score), sources };
  }

  // Temps 2 : le reste, qui lit les caractéristiques (et le DD des sorts de la première classe incantatrice).
  const abilityRefs: Refs = {};
  for (const a of ABILITIES) abilityRefs[`ability.${a}`] = abilities[a].mod;
  const casterAbility = build.classes.map((cl) => ruleset.classes[cl.key]).find((k) => k?.spellcasting)?.spellcasting?.ability;
  if (casterAbility) abilityRefs.spell_save_dc = spellNumbers(abilities[casterAbility].mod, proficiencyBonus).saveDc;
  // V5-31 : le niveau de chaque intention, que lit l'armure magique.
  for (const c of pratique ? ruleset.competences! : []) if (c.magic?.kind === "intention") abilityRefs[`intention.${c.magic.verb}`] = pratique!.lire(c.key).level;
  // Sans classes, Réflexes compte déjà parmi les défenses : une base sans armure (« 13 + Dex ») ne l'ajoute pas une seconde fois.
  const pourBaseSansArmure = (b: Brut) => pratique !== null && b.m.target.startsWith("ac.unarmored");
  const ordinaires = bruts.filter((b) => !pourCaracteristiques(b) && !pourVitessesSpeciales(b));
  allModifiers.push(...materialize(ordinaires.filter((b) => !pourBaseSansArmure(b)), abilityRefs), ...materialize(ordinaires.filter(pourBaseSansArmure), { ...abilityRefs, "ability.dex": 0 }));
  const situationalModifiers = materialize(brutsEnSituation, abilityRefs);

  // Encombrement (couche 6) : depend du score de Force resolu ci-dessus,
  // ajoute donc ses propres modificateurs (vitesse, desavantage) apres coup
  // plutot que d'etre precalcule avec le reste — n'affecte jamais ability.*,
  // ac, ni hp.max, seulement savingThrows/skills/speed ci-dessous.
  const encumbrance: EncumbranceResult = ruleset.characterRules
    ? computeEncumbrance(abilities.str.score, carriedWeight, ruleset.characterRules.encumbrance, forceDesPorteurs)
    : { carried: carriedWeight, capacity: 0, tier: "none", speedPenalty: 0, disadvantageAbilities: [] };
  allModifiers.push(...encumbranceModifiers(encumbrance, "encumbrance", "Encombrement"));
  // V4-93 : l'armure portée (Force minimale, Discrétion, sans formation), après la Force résolue ; et l'arme lourde sous 13.
  const effetsArmureForce = armureEquipee
    ? effetsDeLArmure({
        armure: { categorie: categorie as CategorieDArmure, ...(armureEquipee.strengthMinimum !== undefined && !pratique ? { forceMinimale: armureEquipee.strengthMinimum } : {}), ...(armureEquipee.stealthDisadvantage ? { desavantageDiscretion: true } : {}) },
        bouclier: false,
        formations: formationsDArmure,
        formationsConnues,
        force: abilities.str.score,
        label: armureEquipee.label,
        source: `item:${armureEquipee.key}`,
      })
    : null;
  if (effetsArmureForce) allModifiers.push(...effetsArmureForce.modificateurs);
  // V5-51 : sans classes, la Force minimale d'une armure devient un palier de Port d'armure, et l'arme lourde demande Puissance ou Réflexes.
  const lourde = (portee: "melee" | "ranged") => {
    const a = portee === "melee" ? ("str" as const) : ("dex" as const);
    if (pratique) return { manque: abilities[a].mod < NIVEAU_DE_L_ARME_LOURDE, requis: `${pratique.fond(FOND_DE_LA_CARACTERISTIQUE[a]).name} ${NIVEAU_DE_L_ARME_LOURDE}` };
    return portee === "melee" ? { manque: abilities.str.score < SEUILS_ARME_LOURDE.force, requis: `Force ${SEUILS_ARME_LOURDE.force}` } : { manque: abilities.dex.score < SEUILS_ARME_LOURDE.dexterite, requis: `Dextérité ${SEUILS_ARME_LOURDE.dexterite}` };
  };
  for (const portee of ["melee", "ranged"] as const) {
    const l = lourde(portee);
    if (l.manque) allModifiers.push({ target: "attack.weapon", op: "disadvantage", when: { wielding: `heavy-${portee}` }, layer: 6, source: "weapon-property-heavy", label: `Arme lourde (${l.requis} requise)` });
  }

  // Classe d'armure : base 10 + Dex, ecrasee par un "set" d'armure lourde le cas echeant.
  // V3.1-155 (ADR 0074) : sans armure, une CA « sans armure » (Barbare, Moine)
  // peut remplacer la base ; la meilleure l'emporte (une seule base à la fois).
  const porteArmure = equipment.some((e) => e.equipped && e.armorCategory !== undefined && e.armorCategory !== "Shield");
  const porteBouclier = equipment.some((e) => e.equipped && e.armorCategory === "Shield");
  let acBase = pratique ? 10 : 10 + abilities.dex.mod;
  let acLabel = pratique ? "Base" : "Base (10 + Dex)";
  if (!porteArmure) {
    for (const m of allModifiers) {
      const vise = m.target === "ac.unarmored" || (m.target === "ac.unarmored_no_shield" && !porteBouclier);
      if (vise && m.op === "set" && m.value !== undefined && m.value > acBase) {
        acBase = m.value;
        acLabel = m.label;
      }
    }
  }
  // V5-21 : la moitié de la meilleure compétence entre l'esquive, le bouclier porté et l'arme en main, par-dessus l'armure.
  if (pratique) {
    const parades: NiveauLu[] = [
      { ...pratique.fond("reflexes"), level: abilities.dex.mod },
      ...(avecBouclier ? [pratique.role("shield")] : []),
      ...armesPratiquees,
      ...(porteArmure ? [] : allModifiers.filter((m) => m.target === "ac.unarmored_defense").map((m) => ({ key: null, name: m.label, level: m.value ?? 0, borrowed: false }))),
    ];
    const meilleure = parades.reduce((a, b) => (b.level > a.level ? b : a));
    if (meilleure.level > 1) allModifiers.push({ target: "ac", op: "add", value: Math.floor(meilleure.level / 2), source: "practice", label: `${meilleure.name} (moitié)`, layer: 7 });
  }
  const ac = resolveTargetStack("ac", allModifiers, acBase, acLabel);

  // V4-152 : l'abri reçu d'une règle (Châtiment de protection) : le plus fort, aux sauvegardes de Dextérité ;
  // la CA le lit à part, au moment de l'attaque, au plus fort avec celui du plan (`abriLePlusFort`).
  const cover = abriDesModificateurs(allModifiers);
  const sourceDeLAbri = allModifiers.find((m) => m.target === CIBLE_ABRI && (m.value ?? 0) >= cover);
  const abriEnSauvegarde: Modifier[] =
    cover > 0 ? [{ target: "save.dex", op: "add", value: cover, source: sourceDeLAbri?.source ?? CIBLE_ABRI, label: `${nomDeLAbri(cover)}${sourceDeLAbri ? ` (${sourceDeLAbri.label})` : ""}`, layer: 7 }] : [];

  const savingThrows = {} as Record<Ability, SavingThrowResult>;
  for (const ability of ABILITIES) {
    const target = `save.${ability}`;
    // V3.1-155 : `save` vise les six sauvegardes (Aura de protection, Bénédiction).
    const saveMods = [...allModifiers, ...abriEnSauvegarde].map((m) => (m.target === "save" ? { ...m, target } : m));
    const proficient = saveMods.some((m) => m.target === target && m.op === "proficiency");
    const base = abilities[ability].mod + (proficient ? proficiencyBonus : 0);
    const baseSources: Source[] = [{ label: ABILITY_LABELS[ability], value: abilities[ability].mod }];
    if (proficient) baseSources.push({ label: "Maitrise", value: proficiencyBonus });
    // Les bonus chiffrés (« +1 aux sauvegardes ») passent par la même pile que la CA.
    const { value: mod, sources } = stackOnto(target, saveMods, base, baseSources);
    savingThrows[ability] = { mod, proficient, rollState: resolveRollState(target, saveMods), sources, dice: collectDice([target], saveMods) };
  }

  // V3.1-46 : la moitié de la maîtrise (Touche-à-tout) sur les jets de caractéristique sans maîtrise.
  const halfProficiency = Math.floor(proficiencyBonus / 2);
  const halfProficiencyApplies = (ability: Ability) =>
    allModifiers.some((m) => m.op === "half_proficiency" && (m.target === "check" || m.target === `check.${ability}`));
  const halfProficiencyLabel = (ability: Ability) =>
    allModifiers.find((m) => m.op === "half_proficiency" && (m.target === "check" || m.target === `check.${ability}`))?.label ?? "Moitie de la maitrise";

  // V4-175 : un nombre ajouté à `check` (tous les tests de caractéristique) ou à `check.<car>` (le malus du retour
  // d'entre les morts) vaut pour le test nu comme pour les compétences de cette caractéristique.
  const nombresDeTest = (ability: Ability, cible: string) =>
    allModifiers.filter((m) => m.op === "add" && (m.target === "check" || m.target === `check.${ability}`)).map((m) => ({ ...m, target: cible }));

  const abilityChecks = {} as Record<Ability, AbilityCheckResult>;
  for (const ability of ABILITIES) {
    const half = halfProficiencyApplies(ability);
    const baseSources: Source[] = [{ label: ABILITY_LABELS[ability], value: abilities[ability].mod }];
    if (half) baseSources.push({ label: halfProficiencyLabel(ability), value: halfProficiency });
    const cible = `check.${ability}`;
    const { value: mod, sources } = stackOnto(cible, nombresDeTest(ability, cible), abilities[ability].mod + (half ? halfProficiency : 0), baseSources);
    abilityChecks[ability] = {
      mod,
      halfProficiency: half,
      rollState: resolveRollState(`check.${ability}`, allModifiers),
      sources,
      dice: collectDice([`check.${ability}`, "check"], allModifiers),
    };
  }

  const skills = {} as Record<Skill, SkillResult>;
  for (const skill of SKILLS) {
    const target = `skill.${skill}`;
    const governing = SKILL_ABILITIES[skill];
    const expertise = allModifiers.some((m) => m.target === target && m.op === "expertise");
    const proficient = expertise || allModifiers.some((m) => m.target === target && m.op === "proficiency");
    const half = !proficient && halfProficiencyApplies(governing);
    const multiplier = expertise ? 2 : 1;
    // V5-21 : la compétence du ruleset qui couvre ce test, ou la moitié d'une voisine.
    const pratiquee = pratique?.test(skill);
    const base = pratiquee ? pratiquee.level : abilities[governing].mod + (proficient ? proficiencyBonus * multiplier : half ? halfProficiency : 0);
    const baseSources: Source[] = [pratiquee ? { label: `${pratiquee.name}${pratiquee.borrowed ? ` (${partEnMots(lecture.partDUneVoisine)})` : ""}`, value: pratiquee.level } : { label: ABILITY_LABELS[governing], value: abilities[governing].mod }];
    if (proficient && !pratiquee) baseSources.push({ label: expertise ? "Expertise" : "Maitrise", value: proficiencyBonus * multiplier });
    if (half) baseSources.push({ label: halfProficiencyLabel(governing), value: halfProficiency });
    const { value: mod, sources } = stackOnto(target, [...allModifiers, ...nombresDeTest(governing, target)], base, baseSources);
    skills[skill] = {
      mod,
      proficiency: expertise ? "expertise" : proficient || (pratiquee && estForme(pratiquee)) ? "proficient" : half ? "half" : "none",
      // Une compétence est un jet de sa caractéristique : un avantage sur la Force vaut pour l'Athlétisme.
      rollState: resolveRollState([target, `check.${governing}`], allModifiers),
      sources,
      dice: collectDice([target, `check.${governing}`, "check"], allModifiers),
    };
    // V4-130 (Savoir primal, pendant la Rage : cible `skill_str.<compétence>`) : le test peut se faire avec la Force ;
    // la fiche garde la meilleure façon (l'avantage compté comme +4, son espérance à peu près).
    if (governing !== "str" && allModifiers.some((m) => m.target === `skill_str.${skill}` && (m.value ?? 0) > 0)) {
      const halfStr = !proficient && halfProficiencyApplies("str");
      const baseStr = abilities.str.mod + (proficient ? proficiencyBonus * multiplier : halfStr ? halfProficiency : 0);
      const sourcesStr: Source[] = [{ label: `${ABILITY_LABELS.str} (Savoir primal)`, value: abilities.str.mod }, ...baseSources.slice(1)];
      const alt = stackOnto(target, allModifiers, baseStr, sourcesStr);
      const rollStateStr = resolveRollState([target, "check.str"], allModifiers);
      const poids = (v: number, r: RollState) => v + (r === "advantage" ? 4 : r === "disadvantage" ? -4 : 0);
      if (poids(alt.value, rollStateStr) > poids(mod, skills[skill].rollState)) {
        skills[skill] = { ...skills[skill], mod: alt.value, sources: alt.sources, rollState: rollStateStr, dice: collectDice([target, "check.str", "check"], allModifiers) };
      }
    }
  }

  // V3.1-178 : chaque valeur passive part du jet actif de sa compétence
  // (maîtrise, expertise, bonus compris), puis l'avantage vaut +5, le
  // désavantage −5, et une règle peut viser la valeur passive seule.
  const passives = {} as Record<PassiveSkill, PassiveResult>;
  for (const skill of PASSIVE_SKILLS) {
    const actif = skills[skill];
    const rollState = resolveRollState([`passive.${skill}`, `skill.${skill}`, `check.${SKILL_ABILITIES[skill]}`], allModifiers);
    const ajustement = rollState === "advantage" ? 5 : rollState === "disadvantage" ? -5 : 0;
    const baseSources: Source[] = [
      { label: "Base", value: 10 },
      { label: PASSIVE_SKILL_LABELS[skill], value: actif.mod },
    ];
    if (ajustement !== 0) baseSources.push({ label: ajustement > 0 ? "Avantage" : "Désavantage", value: ajustement });
    const { value, sources } = stackOnto(`passive.${skill}`, allModifiers, 10 + actif.mod + ajustement, baseSources);
    passives[skill] = { value, rollState, sources };
  }

  // L'initiative est un test de Dextérité (règles 2024) : il part de ce test (Touche-à-tout compris),
  // puis prend les bonus posés sur `initiative` ; l'avantage de l'un ou de l'autre compte.
  const testDex = abilityChecks.dex;
  const { value: initiativeMod, sources: initiativeSources } = stackOnto("initiative", allModifiers, testDex.mod, testDex.sources);
  const initiative: AbilityCheckResult = {
    mod: initiativeMod,
    halfProficiency: testDex.halfProficiency,
    rollState: resolveRollState(["initiative", "check.dex"], allModifiers),
    sources: initiativeSources,
    dice: collectDice(["initiative", "check.dex", "check"], allModifiers),
  };

  const hitPoints = pratique ? pointsDeViePratiques(pratique.fond("vigor").name, abilities.con.mod, ruleset.dons ?? [], allModifiers) : computeHitPoints(build, ruleset, abilities.con.mod, allModifiers);
  const vitesse = resolveTargetStack("speed", allModifiers, 30, "Vitesse de base");
  // V4-195 (Hâte) : la Vitesse doublée (cible `speed_doubled`), avant une éventuelle moitié.
  const vitesseDoublee = allModifiers.find((m) => m.target === "speed_doubled" && (m.value ?? 0) > 0);
  const vitesseAvantMoitie = vitesseDoublee ? { value: vitesse.value * 2, sources: [...vitesse.sources, { label: vitesseDoublee.label, value: vitesse.value }] } : vitesse;
  // V4-172 (Frappe étourdissante réussie) : la Vitesse réduite de moitié (cible `speed_halved`).
  const vitesseMoitie = allModifiers.find((m) => m.target === "speed_halved" && (m.value ?? 0) > 0);
  const speed = vitesseMoitie
    ? { value: Math.floor(vitesseAvantMoitie.value / 2), sources: [...vitesseAvantMoitie.sources, { label: vitesseMoitie.label, value: Math.floor(vitesseAvantMoitie.value / 2) - vitesseAvantMoitie.value }] }
    : vitesseAvantMoitie;

  // Temps 3 : les vitesses spéciales, qui peuvent lire la vitesse au sol (« vitesse de vol égale à votre vitesse »).
  // V4-197 (Faucon) : `armor.worn` (1 en armure, 0 sinon), pour une vitesse « à condition de ne pas porter d'armure ».
  allModifiers.push(...materialize(bruts.filter(pourVitessesSpeciales), { ...abilityRefs, speed: speed.value, "armor.worn": categorie === "none" ? 0 : 1 }));
  const speeds: DerivedSheet["speeds"] = {};
  for (const sp of SPECIAL_SPEEDS) {
    if (!allModifiers.some((m) => m.target === `speed.${sp}`)) continue;
    const r = resolveTargetStack(`speed.${sp}`, allModifiers, 0, null);
    if (r.value > 0) speeds[sp] = r;
  }
  const senses: DerivedSheet["senses"] = {};
  for (const se of SENSES) {
    if (!allModifiers.some((m) => m.target === `sense.${se}`)) continue;
    // V4-197 (Artiste des ombres) : « 18 m, ou 18 m de plus si vous l'aviez déjà » — un `add` s'ajoute APRÈS les
    // portées « au moins » des traits (`min`), jamais absorbé par elles.
    const ajouts = allModifiers.filter((m) => m.target === `sense.${se}` && m.op === "add" && typeof m.value === "number");
    const r0 = resolveTargetStack(`sense.${se}`, allModifiers.filter((m) => !ajouts.includes(m)), 0, null);
    const r = ajouts.length === 0 ? r0 : { value: r0.value + ajouts.reduce((t, m) => t + (m.value as number), 0), sources: [...r0.sources, ...ajouts.map((m) => ({ label: m.label, value: m.value as number }))] };
    if (r.value > 0) senses[se] = r;
  }
  const rangDeTaille = resolveTargetStack("size", allModifiers, TAILLES.indexOf("medium"), null);
  const size: DerivedSheet["size"] = {
    value: TAILLES[Math.max(0, Math.min(TAILLES.length - 1, Math.round(rangDeTaille.value)))],
    sources: rangDeTaille.sources,
  };
  const grantedProficiencies: DerivedSheet["grantedProficiencies"] = [];
  for (const m of allModifiers) {
    if (m.op === "proficiency" && m.target.startsWith("prof.") && !grantedProficiencies.some((g) => g.target === m.target)) {
      grantedProficiencies.push({ target: m.target, label: m.label });
    }
  }
  // V3.1-168 : un modificateur conditionné par l'arme tenue ne vaut que pour les jets (lu par `rollBonus`).
  // V4-70 : `death_save` (Survivant) se lit avec les autres jets, par `deathSaveRules`.
  const rollModifiers = allModifiers.filter((m) => /^(attack|damage|crit_range|die_min|light_extra|death_save)(\.|$)/.test(m.target));
  // V3.1-168 (ADR 0077) : résistances, vulnérabilités, immunités aux types de dégâts (la Rage en pose pendant qu'elle dure).
  const defensesDe = (prefixe: string) => [...new Set(allModifiers.filter((m) => m.target.startsWith(prefixe) && (m.value ?? 1) > 0).map((m) => m.target.slice(prefixe.length)))].sort();
  // `immune.spell.<clé>` est une immunité à un SORT (M15, plus bas), pas à un type de dégâts.
  const damageDefenses = { resist: defensesDe("resist."), vulnerable: defensesDe("vulnerable."), immune: defensesDe("immune.").filter((t) => !t.startsWith("spell.")) };
  const damageReduction: ReductionDeDegats[] = allModifiers
    .filter((m) => m.target.startsWith("damage_reduction.") && m.op === "add" && m.dice)
    .flatMap((m) => m.dice!.filter((d) => !d.soustrait).map((d) => ({ type: m.target.slice("damage_reduction.".length), count: d.count, faces: d.faces, label: m.label })));
  const retaliation = allModifiers
    .filter((m) => m.target.startsWith("retaliation.melee.") && m.op === "add" && (m.value ?? 0) > 0)
    .map((m) => ({ type: m.target.slice("retaliation.melee.".length), amount: m.value!, label: m.label }));
  // V3.1-180 (ADR 0078) : la lumière émise ; les cibles et sorts qui ne peuvent pas le viser.
  const rayon = (cible: string) => (allModifiers.some((m) => m.target === cible) ? resolveTargetStack(cible, allModifiers, 0, null).value : 0);
  const light = rayon("light.bright") > 0 || rayon("light.dim") > 0 ? { bright: rayon("light.bright"), dim: rayon("light.dim") } : null;
  const untargetable = defensesDe("untargetable.");
  const immuneSpells = defensesDe("immune.spell.");
  // V3.1-164 (ADR 0076) : le plus grand nombre d'attaques l'emporte (Attaque supplémentaire, puis au niveau 11).
  // V4-195 (Lenteur) : une seule attaque par action Attaque, quoi que donnent les aptitudes (`attacks_per_action.one`).
  const uneSeuleAttaque = allModifiers.some((m) => m.target === "attacks_per_action.one" && (m.value ?? 0) > 0);
  const attacksPerAction = uneSeuleAttaque ? 1 : Math.max(1, ...allModifiers.filter((m) => m.target === "attacks_per_action" && m.value !== undefined && (m.op === "set" || m.op === "max") && competencesDemandees(m.when).length === 0).map((m) => m.value!));
  const attaquesParCompetence = uneSeuleAttaque ? [] : allModifiers.flatMap((m) => (m.target === "attacks_per_action" && m.value !== undefined && (m.op === "set" || m.op === "max") && competencesDemandees(m.when).length > 0 ? [{ wielding: m.when!.wielding!, value: m.value }] : []));
  // V4-137 : avec l'arme de pacte seulement (Lame assoiffée : 2, Lame dévorante : 3).
  const pactAttacksPerAction = uneSeuleAttaque ? 0 : Math.max(0, ...allModifiers.filter((m) => m.target === "attacks_per_action.pact" && m.value !== undefined && (m.op === "set" || m.op === "max")).map((m) => m.value!));
  // V4-195 (Lenteur) : la plus haute chance d'échec posée l'emporte, bornée à 100 %.
  const actionEnPlusLimitee = allModifiers.some((m) => m.target === "extra_action.limited" && (m.value ?? 0) > 0);
  const echecGestuel = Math.min(100, Math.max(0, ...allModifiers.filter((m) => m.target === "spell_failure.somatic" && m.value !== undefined).map((m) => m.value!)));
  const bonusActionOptions = BONUS_ACTION_OPTIONS.filter((a) => allModifiers.some((m) => m.target === `action_as_bonus.${a}` && (m.value ?? 0) > 0));
  // V4-125 : les drapeaux du roublard, posés par une règle (`set` à 1).
  const drapeau = (cible: string) => allModifiers.some((m) => m.target === cible && (m.value ?? 0) > 0);
  // V4-118 (H1) : `evasion` vaut la Dextérité, `evasion.<car>` une autre caractéristique.
  const evasionAbilities = ABILITIES.filter((a) => drapeau(`evasion.${a}`) || (a === "dex" && drapeau("evasion")));
  const evasion = evasionAbilities.includes("dex");
  // V4-118 (H3, H5) : l'échange d'Initiative, la moitié des dégâts d'un sort raté.
  const initiativeSwap = drapeau("initiative.swap");
  const ignoredCover = GENRES_D_ABRI_IGNORE.filter((g) => drapeau(cibleDAbriIgnore(g)));
  const halfDamageOnSpellMiss: DerivedSheet["halfDamageOnSpellMiss"] = drapeau("spell_miss.half_damage") ? "all" : drapeau("spell_miss.half_damage.cantrip") ? "cantrip" : "none";
  const tripSecondTarget = drapeau("cunning_strike.trip_second_target");
  const opportuniteVitesseZero = drapeau("opportunity_hit.speed_zero");
  const opportuniteDemiDeplacement = drapeau("opportunity_hit.move_half");
  const hover = drapeau("fly.hover");
  const doubleTirageDeTable = drapeau("table.choose_of_two");
  const evasionParLeDeplacement = drapeau("escape.by_movement");
  const unseenByDarkvision = drapeau("sight.unseen_by_darkvision");
  let levitationMaxM = 0;
  for (const m of allModifiers) if (m.target === "levitation.max_m" && (m.op === "set" || m.op === "max") && typeof m.value === "number") levitationMaxM = Math.max(levitationMaxM, m.value);
  const teleportCompanions: Record<string, number> = {};
  for (const m of allModifiers) {
    if (!m.target.startsWith("teleport_companions.") || (m.op !== "set" && m.op !== "max") || typeof m.value !== "number") continue;
    const sort = m.target.slice("teleport_companions.".length);
    teleportCompanions[sort] = Math.max(teleportCompanions[sort] ?? 0, m.value);
  }
  const creaturesDuCompagnon = [...new Set(allModifiers.filter((m) => m.target.startsWith("companion.creature.") && (m.value ?? 0) > 0).map((m) => m.target.slice("companion.creature.".length)))];
  const plusGrand = (cible: string) => Math.max(0, ...allModifiers.filter((m) => m.target === cible && typeof m.value === "number").map((m) => m.value as number));
  const compagnon: DerivedSheet["compagnon"] =
    creaturesDuCompagnon.length > 0
      ? {
          creatures: creaturesDuCompagnon,
          primalBond: drapeau("companion.primal_bond"),
          forceDamage: drapeau("companion.force_damage"),
          commonAction: drapeau("companion.common_action"),
          strikes: Math.max(1, plusGrand("companion.strikes")),
          markBonus: drapeau("companion.mark_bonus"),
          shareSpellsM: plusGrand("companion.share_spells_m"),
        }
      : undefined;
  const bottesEnPlus = BOTTES_EN_PLUS.filter((b) => drapeau(cibleDeBotteEnPlus(b)));
  const allongeASonTour = Math.max(0, ...allModifiers.filter((m) => m.target === "reach.own_turn.heavy_versatile" && typeof m.value === "number").map((m) => m.value as number));
  const allongeAMainsNues = Math.max(0, ...allModifiers.filter((m) => m.target === "reach.unarmed" && typeof m.value === "number").map((m) => m.value as number));
  const elusive = drapeau("attacks_against.no_advantage");
  // V4-126 : le décalage du second tour du round 1 (10 pour le Voleur), le plus grand l'emporte.
  const secondTurnOffset = Math.max(0, ...allModifiers.filter((m) => m.target === "initiative.second_turn" && m.value !== undefined).map((m) => m.value!));
  // V4-130 : Sens du danger, Puissance indomptable ; les immunités aux états (Rage aveugle).
  const dangerSense = drapeau("danger_sense");
  const concentrationAdvantage = drapeau("concentration_advantage");
  const planchersDuD20: Record<string, number> = {};
  for (const m of allModifiers) if (m.target.startsWith("d20_floor.") && (m.value ?? 0) > 1) planchersDuD20[m.target.slice("d20_floor.".length)] = Math.max(planchersDuD20[m.target.slice("d20_floor.".length)] ?? 0, Math.min(20, m.value!));
  // V5-22 (Talent fiable) : au niveau 10 d'une compétence, le d20 de ses tests compte au moins 10.
  if (pratique) {
    for (const s of SKILLS) if (talentFiable(pratique.test(s))) planchersDuD20[`skill.${s}`] = D20_DU_TALENT_FIABLE;
    for (const a of ABILITIES) if (talentFiable(pratique.fond(FOND_DE_LA_CARACTERISTIQUE[a]))) planchersDuD20[`check.${a}`] = Math.max(planchersDuD20[`check.${a}`] ?? 0, D20_DU_TALENT_FIABLE);
  }
  const concentrationKept = defensesDe("concentration_kept.");
  const opportunityDisadvantage = drapeau("opportunity_attacks_against.disadvantage");
  const shortRestExhaustion = drapeau("short_rest.exhaustion");
  const indomitableMight = drapeau("indomitable_might");
  const conditionImmunities = defensesDe("immune_condition.");
  // V4-110 : les capacités de monde, des étiquettes fermées (un drapeau, ou une portée pour la vue).
  const worldCapabilities = capacitesDesModificateurs(allModifiers);
  // V4-171 : la plus haute valeur posée l'emporte (deux règles qui donnent la même chose ne s'additionnent pas).
  const plusHaut = (cible: string) => Math.max(0, ...allModifiers.filter((m) => m.target === cible && m.value !== undefined).map((m) => m.value!));
  const healing: SoinsDeLaFiche = { slotBonus: plusHaut("heal.slot_bonus"), selfOnOthers: plusHaut("heal.self_on_others"), maxDice: drapeau("heal.max_dice"), ...(drapeau("heal.received_max") ? { receivedMax: true } : {}) };
  const sautDex = drapeau("jump.dex");
  const sautCarac = sautDex ? abilities.dex : abilities.str;
  // V4-172 (Porté par le vent avec un point de Credo) : la distance de saut doublée pour ce tour (cible `jump.double`).
  const sautFois = drapeau("jump.double") ? 2 : 1;
  // V4-197 (Athlète d'exception) : des pieds de plus aux deux sauts (cible `jump.bonus`, additionnée), après le doublement.
  const sautEnPlus = allModifiers.filter((m) => m.target === "jump.bonus" && m.op === "add" && m.value !== undefined).reduce((t, m) => t + m.value!, 0);
  const jump = { ability: sautDex ? ("dex" as const) : ("str" as const), long: sautCarac.score * sautFois + sautEnPlus, high: Math.max(0, 3 + sautCarac.mod) * sautFois + sautEnPlus };
  // V4-172 : le plus grand dé d'Arts martiaux posé (le moine multiclassé n'en a qu'un).
  const desArtsMartiaux = allModifiers.filter((m) => m.target === "martial_arts.die" && m.value !== undefined && m.value > 0 && (m.op === "set" || m.op === "max")).map((m) => m.value!);
  const martialArtsDie = desArtsMartiaux.length > 0 ? Math.max(...desArtsMartiaux) : undefined;
  const empoweredStrikes = drapeau("empowered_strikes");
  const cantripInAttack = drapeau("attack_action.cantrip");
  const niveauxDansLAttaque = allModifiers.filter((m) => m.target === "attack_action.spell_two_attacks" && (m.value ?? 0) > 0).map((m) => m.value ?? 0);
  const disarmImmune = drapeau("disarm.immune");
  const sansCritiqueSubi = drapeau("critical_against.never");
  const frDeForme = allModifiers.filter((m) => m.target === "wild_shape.cr_max" && (m.value ?? 0) > 0).map((m) => m.value!);
  const bonusAttackAfterSpell = drapeau("bonus_attack.after_action_spell");
  const sortsDeConcentrationArmee = [
    ...new Set(features.filter((f) => f.modifiers.some((m) => m.target === "bonus_attack.while_concentrating" && (m.value ?? 0) > 0)).flatMap((f) => (f.spells ?? []).map((sp) => sp.key))),
  ];
  const agileStrikes = drapeau("unarmed_strike.after_bardic_inspiration");
  const rangedBonusAttacks = Math.max(0, ...allModifiers.filter((m) => m.target === "bonus_attack.ranged" && m.op === "add").map((m) => m.value ?? 0));
  // V4-195 (Crosse des druides) : le plus grand dé posé ; son nombre de dés (2d6 au niveau 17), 1 par défaut.
  const facesDeSort = allModifiers.filter((m) => m.target === "spell_weapon.die" && (m.value ?? 0) > 0 && (m.op === "set" || m.op === "max"));
  const armeDeSort = facesDeSort.length > 0
    ? { faces: Math.max(...facesDeSort.map((m) => m.value!)), count: Math.max(1, ...allModifiers.filter((m) => m.target === "spell_weapon.count" && (m.value ?? 0) > 0).map((m) => m.value!)), label: facesDeSort[0]!.label, ...(drapeau("spell_weapon.force") ? { damageType: "force" } : {}) }
    : undefined;
  // V4-195 (Modification d'apparence) : l'arme naturelle posée, le plus grand dé l'emporte.
  // V4-197 (Dégâts bardiques, cibles `unarmed_strike.<type>`) : le même dé à mains nues, mais par la Dextérité (finesse).
  const naturelles = allModifiers
    .filter((m) => (m.target.startsWith("natural_weapon.") || /^unarmed_strike\.(bludgeoning|piercing|slashing)$/.test(m.target)) && (m.value ?? 0) > 0 && (m.op === "set" || m.op === "max"))
    .sort((a, b) => b.value! - a.value!);
  const armeNaturelle = naturelles[0]
    ? naturelles[0].target.startsWith("unarmed_strike.")
      ? { faces: naturelles[0].value!, damageType: naturelles[0].target.slice("unarmed_strike.".length), label: naturelles[0].label, finesse: true as const }
      : { faces: naturelles[0].value!, damageType: naturelles[0].target.slice("natural_weapon.".length), label: naturelles[0].label }
    : undefined;
  const cantripRangeBonusM = allModifiers.some((m) => m.target === "spell_range.cantrip") ? resolveTargetStack("spell_range.cantrip", allModifiers, 0, null).value : 0;
  // V5-51 : le réglage de la partie dit la limite ; une règle qui en accorde quatre au lieu de trois en ajoute un.
  const harmonisation = harmonisationDeLaPartie(ruleset.harmonisation, pratique !== null);
  const liensDuReglage = limiteDeLiens(harmonisation, pratique ? abilities.wis.mod : 0);
  const liensEnPlus = allModifiers.some((m) => m.target === "attunement_slots") ? resolveTargetStack("attunement_slots", allModifiers, LIENS_DU_LIVRE, null).value - LIENS_DU_LIVRE : 0;
  const attunementSlots = liensDuReglage === null ? null : liensDuReglage + liensEnPlus;

  // V4-90 : les outils maîtrisés, lus sur les maîtrises du ruleset (classe, historique, choix) et des règles.
  // V5-50 : sans classe, un outil se maîtrise par la compétence qui l'apprend, dès son premier niveau.
  const niveauxDOutil = pratique ? Object.fromEntries((ruleset.competences ?? []).flatMap((c) => c.tools ?? []).flatMap((cle) => ((l) => (!l.borrowed && l.level > 0 ? [[cle, l.level]] : []))(pratique.outil(cle)))) : null;
  const toolProficiencies = [
    ...new Set(
      [...Object.keys(niveauxDOutil ?? {}), ...(ruleset.proficiencyKeys ?? []), ...grantedProficiencies.map((g) => g.target.replace(/^prof\.tool\./, ""))].flatMap((k) => {
        const cle = cleDOutil(k);
        return cle ? [cle] : [];
      })
    ),
  ];

  const prerequisiteFacts: PrerequisiteFacts = {
    level: totalLevel,
    scores: Object.fromEntries(ABILITIES.map((a) => [a, abilities[a].score])) as Record<Ability, number>,
    capabilities: capabilitiesOf(build.classes.map((cl) => ruleset.classes[cl.key]?.spellcasting), build.featureKeys),
    armorTrainings: armorTrainingsOf([...grantedProficiencies.map((g) => g.target), ...(ruleset.proficiencyKeys ?? [])]),
    // V4-136 : le niveau dans chaque classe (Manifestations occultes : « Occultiste de niveau 5 ou plus »).
    classLevels: Object.fromEntries(build.classes.map((cl) => [cl.key, cl.level])),
  };
  const warnings: Warning[] = [...features.flatMap((f) => checkPrerequisites(f, prerequisiteFacts)), ...formulaWarnings, ...prerequisManques];
  if (!ruleset.characterRules) {
    warnings.push({ kind: "missing_character_rules", message: "Ce ruleset n'a pas de règles de personnage : plafond de caractéristique et charge ne sont pas appliqués." });
  }

  // V3.1-113 : emplacements de toutes les classes (multiclassé, pacte à part).
  // La caractéristique reste celle de la première classe incantatrice.
  let spellcasting: DerivedSheet["spellcasting"];
  const firstCaster = build.classes.map((cl) => ruleset.classes[cl.key]).find((k) => k?.spellcasting);
  if (firstCaster?.spellcasting) {
    const ability = firstCaster.spellcasting.ability;
    const computed = computeSpellSlots(
      build.classes.map((cl) => ({ key: cl.key, level: cl.level, spellcasting: ruleset.classes[cl.key]?.spellcasting })),
      ruleset.characterRules?.multiclass_spell_slots
    );
    if (computed.missingMulticlassTable) {
      warnings.push({ kind: "missing_multiclass_table", message: "Plusieurs classes lancent des sorts, mais ce ruleset n'a pas de table du multiclassé : emplacements non calculés." });
    }
    // V4-134 : un bonus au DD des sorts (Sorcellerie innée) s'ajoute au calcul de base.
    const nombres = spellNumbers(abilities[ability].mod, proficiencyBonus);
    spellcasting = {
      ability,
      ...nombres,
      saveDc: stackOnto("spell_dc", allModifiers, nombres.saveDc, []).value,
      slots: computed.slots,
      ...(computed.pact ? { pactSlots: computed.pact } : {}),
    };
  }

  // AG-19 : un objet actif accorde ses sorts comme une aptitude, sous sa clé d'objet (`item:<id>`).
  const sourcesDeSorts = [
    ...features,
    ...equipment.filter(objetActif).map((e) => ({ key: `item:${e.key}`, label: e.label, spells: e.spells })),
  ];
  const sortRetenu = (s: FeatureSpell) => s.whileHolding !== undefined && !equipment.some((e) => e.fabriqueTenu === s.whileHolding);
  const niveauPourLeSort = (f: object, s: FeatureSpell) => (s.classKey ? (build.classes.find((c) => c.key === s.classKey)?.level ?? 0) : (("source" in f && typeof f.source === "string" ? niveauDeLaTechnique(f.source) : null) ?? totalLevel));
  // V4-197 (Carte stellaire, esquisse A) : les sorts retenus tant que l'objet n'est pas en main, montrés grisés.
  const sortsATenir = sourcesDeSorts.flatMap((f) =>
    (f.spells ?? [])
      .filter((s) => sortRetenu(s) && s.atLevel <= niveauPourLeSort(f, s))
      .map((s) => ({ key: s.key, featureKey: f.key, label: f.label })),
  );
  const mentale = spellcasting?.ability ?? (["int", "wis", "cha"] as const).reduce((a, b) => (abilities[b].mod > abilities[a].mod ? b : a));
  const caracteristiqueDuSort = (s: FeatureSpell): Ability | undefined => s.ability ?? (s.mentalAbility ? mentale : undefined);
  const grantedSpells: GrantedSpell[] = sourcesDeSorts.flatMap((f) =>
    (f.spells ?? [])
      .map((s) => ({ s, niveau: niveauPourLeSort(f, s) }))
      .filter(({ s, niveau }) => s.atLevel <= niveau)
      // V4-197 (Carte stellaire) : un sort accordé tant qu'un objet est tenu tombe quand il est rangé, perdu ou lâché.
      .filter(({ s }) => !sortRetenu(s))
      .map(({ s, niveau }) => ({
        key: s.key,
        featureKey: f.key,
        label: f.label,
        alwaysPrepared: s.alwaysPrepared,
        ...(s.inWildShape ? { inWildShape: true as const } : {}),
        ...(s.ritualOnly ? { ritualOnly: true as const } : {}),
        ...((e) => (e ? { epreuve: e } : {}))(pratique && s.enclos ? epreuveDActivation(ruleset.competences!, pratique, s.enclos) : null),
        // V4-167 (Ressourcement) : le lancer gratuit peut venir plus tard que le sort.
        ...(s.freeCast && (s.freeCast.from_level ?? 1) <= niveau ? lancerGratuitResolu(s.freeCast, s.classKey ? progressionAt(ruleset.classes[s.classKey]?.progression, niveau) : {}, Object.fromEntries(ABILITIES.map((a) => [a, abilities[a].mod]))) : {}),
        ...((carac) => (carac ? { ability: carac, ...spellNumbers(abilities[carac].mod, proficiencyBonus) } : {}))(caracteristiqueDuSort(s)),
      }))
  );
  // V4-402 : les déclencheurs des objets actifs, que le serveur fait partir avec ceux des aptitudes.
  const itemTriggers = equipment.filter(objetActif).flatMap((e) => e.triggers ?? []);

  const resources = computeResources({ build, ruleset, features, equipment, abilities, proficiencyBonus: lus.proficiency, totalLevel: lus.level, spellSaveDc: spellcasting?.saveDc, pratique, warnings });

  return {
    ...(pratique ? { competences: fichesDesCompetences(ruleset.competences!, pratique) } : {}),
    ...(pratique && ruleset.magieDuMonde ? { magieDuMonde: true as const } : {}),
    ...(reperes ? { reperes } : {}),
    ...(effetsArmureForce?.sansFormation && armureEquipee ? { armureSansFormation: { label: armureEquipee.label } } : {}),
    abilities, proficiencyBonus, ac, savingThrows, abilityChecks, skills, passives, initiative, hitPoints, speed, features, spellcasting, grantedSpells, ...(itemTriggers.length > 0 ? { itemTriggers } : {}), ...(sortsATenir.length > 0 ? { sortsATenir } : {}), resources, warnings, encumbrance,
    senses, size, speeds, grantedProficiencies, toolProficiencies, ...(niveauxDOutil ? { niveauxDOutil } : {}), rollModifiers, situationalModifiers, attacksPerAction, pactAttacksPerAction, ...(attaquesParCompetence.length > 0 ? { attaquesParCompetence } : {}), ...(echecGestuel > 0 ? { spellFailureSomatic: echecGestuel } : {}), ...(actionEnPlusLimitee ? { actionEnPlusLimitee: true as const } : {}), bonusActionOptions, damageDefenses, damageReduction, retaliation, light, untargetable, immuneSpells,
    evasion, evasionAbilities, columns: colonnesAtteintes(build, ruleset), initiativeSwap, halfDamageOnSpellMiss, ...(tripSecondTarget ? { tripSecondTarget: true as const } : {}), ...(ignoredCover.length > 0 ? { ignoredCover } : {}),
    ...(opportuniteVitesseZero || opportuniteDemiDeplacement ? { opportunityHit: { speedZero: opportuniteVitesseZero, moveHalf: opportuniteDemiDeplacement } } : {}),
    ...(hover ? { hover: true as const } : {}), ...(levitationMaxM > 0 ? { levitationMaxM } : {}), ...(doubleTirageDeTable ? { doubleTirageDeTable: true as const } : {}), ...(evasionParLeDeplacement ? { evasionParLeDeplacement: true as const } : {}), ...(unseenByDarkvision ? { unseenByDarkvision: true as const } : {}), ...(Object.keys(teleportCompanions).length > 0 ? { teleportCompanions } : {}), ...(compagnon ? { compagnon } : {}), ...(bottesEnPlus.length > 0 ? { bottesEnPlus } : {}), ...(allongeASonTour > 0 ? { allongeASonTour } : {}), ...(allongeAMainsNues > 0 ? { allongeAMainsNues } : {}), ...(Object.keys(planchersDuD20).length > 0 ? { planchersDuD20 } : {}), elusive, secondTurnOffset, cover, jump, attunementSlots, ...(harmonisation.bond !== "short_rest" ? { attunementBond: harmonisation.bond } : {}), cantripRangeBonusM, dangerSense, concentrationAdvantage, concentrationKept, opportunityDisadvantage, shortRestExhaustion, indomitableMight, conditionImmunities, armorWorn: categorie, worldCapabilities, healing,
    ...(martialArtsDie !== undefined ? { martialArtsDie } : {}),
    ...(armeDeSort ? { armeDeSort } : {}),
    ...(armeNaturelle ? { armeNaturelle } : {}),
    ...(cantripInAttack ? { cantripInAttack: true as const } : {}),
    ...(niveauxDansLAttaque.length > 0 ? { spellInAttack: { maxLevel: Math.max(...niveauxDansLAttaque) } } : {}),
    ...(disarmImmune ? { disarmImmune: true as const } : {}),
    ...(sansCritiqueSubi ? { sansCritiqueSubi: true as const } : {}),
    ...(frDeForme.length > 0 ? { wildShapeCrMax: Math.max(...frDeForme) } : {}),
    ...(bonusAttackAfterSpell ? { bonusAttackAfterSpell: true as const } : {}),
    ...(sortsDeConcentrationArmee.length > 0 ? { bonusAttackWhileConcentrating: sortsDeConcentrationArmee } : {}),
    ...(rangedBonusAttacks > 0 ? { rangedBonusAttacks } : {}),
    ...(agileStrikes ? { agileStrikes: true as const } : {}),
    ...(empoweredStrikes ? { empoweredStrikes } : {}),
    prerequisiteFacts,
  };
}

/** Un maximum ne lance jamais de dé : un `dice` dans la formule est une faute de donnée, signalée comme une référence inconnue. */
const SANS_DE: Rng = {
  nextInt() {
    throw new Error("un maximum de ressource ne lance pas de dé");
  },
};

/**
 * V4-173 — le lancer gratuit d'un sort accordé, sa colonne de classe lue (Ennemi juré : `class_specific_favored_enemies`).
 * Une colonne absente ou nulle : pas de lancer gratuit (jamais un nombre inventé).
 */
function lancerGratuitResolu(fc: FreeCast, colonnes: Readonly<Record<string, number>>, mods: Readonly<Record<string, number>> = {}): { freeCast?: FreeCastResolu } {
  if (typeof fc.uses !== "object") return { freeCast: { ...fc, uses: fc.uses } };
  // V4-197 (Carte stellaire) : autant que le modificateur de la caractéristique, au moins une fois.
  if ("ability" in fc.uses) return { freeCast: { ...fc, uses: Math.max(1, mods[fc.uses.ability] ?? 0) } };
  const n = colonnes[fc.uses.column] ?? 0;
  return n > 0 ? { freeCast: { ...fc, uses: n } } : {};
}

/** V4-197 — les colonnes atteintes de chaque classe du personnage, la première classe l'emportant (`DerivedSheet.columns`). */
function colonnesAtteintes(build: CharacterBuild, ruleset: ResolvedRuleset): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of build.featureKeys) for (const [c, v] of Object.entries(ruleset.features[k]?.columns ?? {})) out[c] = Math.max(out[c] ?? 0, v);
  for (const c of [...build.classes].reverse()) Object.assign(out, progressionAt(ruleset.classes[c.key]?.progression, c.level));
  return out;
}

/** La dernière ligne de progression atteinte au niveau `level` (colonnes `column.<clé>`). */
function progressionAt(progression: ResolvedClass["progression"], level: number): Record<string, number> {
  if (!progression) return {};
  const niveaux = Object.keys(progression)
    .map(Number)
    .filter((n) => n <= level)
    .sort((a, b) => a - b);
  const out: Record<string, number> = {};
  for (const n of niveaux) Object.assign(out, progression[n]);
  return out;
}

/**
 * V3.1-129 (ADR 0060 §1) — les ressources déclarées, calculées depuis les
 * fiches du personnage et ses objets équipés (liés s'ils le demandent).
 * Références : `level` (personnage), `class.level` et `column.<clé>` (classe
 * qui accorde la fiche, lue dans le préfixe `class:` de sa source),
 * `proficiency`, `ability.<car>` (modificateur), `spell_save_dc`. Deux fiches
 * qui déclarent la même clé : une seule ligne, le plus grand maximum ; à
 * maximum égal, la recharge la plus généreuse et le regain de l'une (V4-145).
 */
/**
 * V3.1-133 — le niveau « de la classe » d'une règle (`class.level` dans ses
 * formules) : le niveau dans la classe qui l'accorde (`source` « class:<clé> »),
 * sinon le niveau total. Partagé par les maximums de ressources et par
 * l'activation (« 1d10 + votre niveau de Guerrier »).
 */
export function grantingClassLevel(source: string, classes: readonly { key: string; level: number }[]): number {
  const technique = niveauDeLaTechnique(source);
  if (technique !== null) return technique;
  const total = classes.reduce((s, c) => s + c.level, 0);
  if (!source.startsWith("class:")) return total;
  const cle = source.slice("class:".length);
  return classes.find((c) => c.key === cle)?.level ?? 0;
}

/** V4-145 — de la recharge la moins généreuse à la plus généreuse (`computeResources`, deux fiches de même clé). */
const RECHARGE_RANG: Record<RuleResource["recharge"], number> = { never: 0, dawn: 1, long_rest: 2, short_rest_one: 3, initiative: 4, short_rest: 5 };

function computeResources(p: {
  build: CharacterBuild;
  ruleset: ResolvedRuleset;
  features: readonly ResolvedFeature[];
  equipment: readonly EquippedItem[];
  abilities: Record<Ability, AbilityResult>;
  proficiencyBonus: number;
  totalLevel: number;
  spellSaveDc: number | undefined;
  /** V5-30 : la lecture des compétences, dans un ruleset sans classes. */
  pratique: LecteurDeCompetences | null;
  warnings: Warning[];
}): SheetResource[] {
  const base: Record<string, number> = { level: p.totalLevel, proficiency: p.proficiencyBonus };
  for (const a of ABILITIES) base[`ability.${a}`] = p.abilities[a].mod;
  if (p.spellSaveDc !== undefined) base.spell_save_dc = p.spellSaveDc;

  const sources: { key: string; classKey: string | null; technique?: number | null; columns?: Record<string, number>; resources: readonly RuleResource[] }[] = [
    ...p.features.map((f) => ({ key: f.key, technique: niveauDeLaTechnique(f.source), ...(f.columns ? { columns: f.columns } : {}), classKey: f.source.startsWith("class:") ? f.source.slice("class:".length) : null, resources: f.resources ?? [] })),
    ...p.equipment
      .filter(objetActif)
      .map((e) => ({ key: e.key, classKey: null, resources: e.resources ?? [] })),
    ...(p.pratique && p.ruleset.magieDuMonde ? puitsInterieur(p.ruleset.competences ?? [], p.pratique, p.ruleset.dons ?? []) : []).map((s) => ({ key: s.key, classKey: null, technique: s.niveau, resources: s.resources })),
  ];

  const byKey = new Map<string, SheetResource>();
  for (const src of sources) {
    if (src.resources.length === 0) continue;
    const classLevel = src.technique ?? (src.classKey ? grantingClassLevel(`class:${src.classKey}`, p.build.classes) : p.totalLevel);
    const refs: Record<string, number> = { ...base, "class.level": classLevel };
    if (src.technique) Object.assign(refs, { level: src.technique, proficiency: bonusDeMaitriseAuNiveau(src.technique) }, Object.fromEntries(Object.entries(src.columns ?? {}).map(([k, v]) => [`column.${k}`, v])));
    if (src.classKey) {
      for (const [k, v] of Object.entries(progressionAt(p.ruleset.classes[src.classKey]?.progression, classLevel))) refs[`column.${k}`] = v;
    }
    for (const r of src.resources) {
      let max: number;
      let auReposCourt = 0;
      try {
        max = Math.max(0, Math.floor(evaluate(r.max, refs, SANS_DE, "average").value));
        if (r.short_rest_amount) auReposCourt = Math.max(0, Math.floor(evaluate(r.short_rest_amount, refs, SANS_DE, "average").value));
      } catch (err) {
        max = 0;
        p.warnings.push({
          kind: "resource_formula",
          featureKey: src.key,
          message: `Maximum de « ${r.key} » incalculable : ${err instanceof Error ? err.message : String(err)}`,
        });
      }
      const existing = byKey.get(r.key);
      if (!existing || max > existing.max) byKey.set(r.key, {
          key: r.key, label: r.label, max, recharge: r.recharge,
          ...(r.regain ? { regain: r.regain } : {}),
          ...(r.recharge_amount ? { recharge_amount: r.recharge_amount } : {}),
          ...(auReposCourt > 0 ? { short_rest_amount: auReposCourt } : {}),
          ...(r.last_charge ? { last_charge: r.last_charge } : {}),
          ...(r.rest_value ? { rest_value: r.rest_value } : {}),
          source: src.key,
        });
      else if (max === existing.max) {
        // V4-145 (Source d'inspiration) : à maximum égal, une seconde fiche peut rendre la ressource plus
        // souvent ou la faire regagner autrement ; la ligne garde la recharge la plus généreuse et le premier regain.
        const recharge = RECHARGE_RANG[r.recharge] > RECHARGE_RANG[existing.recharge] ? r.recharge : existing.recharge;
        byKey.set(r.key, { ...existing, recharge, ...(!existing.regain && r.regain ? { regain: r.regain } : {}) });
      }
    }
  }
  return [...byKey.values()];
}
