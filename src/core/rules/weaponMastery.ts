import { epuisementDesEtats } from "./epuisement";
import { MARQUE_DESARME } from "./desarmement";
import { libelleDeCombatParticulier } from "./combatsParticuliers";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import { libelleDeMarqueDeDegats, MARQUE_ANTRE } from "./legendaires";
import { DODGE_MARKER, esquiveActive, parseAideMarker, SHIELD_MARKER } from "./actionsCommunes";
import type { ResolvedEffect } from "./triggers";
import { STEADY_AIM_MARKER } from "./roublard";
import { MARQUE_ASSOMME } from "./armesEtArmures";
import { MARQUE_ETHERE } from "./clignotement";
import { VISEE_MOBILE_MARKER } from "./sousClassesRoublard";
import { MARQUE_IMMOBILISE, MARQUE_PIEDS_BLESSES, MARQUE_PRIS_AU_PIEGE, PIEDS_BLESSES_METRES } from "./objetsJetes";
import { MARQUE_CHATIMENT_DE_PROTECTION } from "./abri";
import { marquesDeCoupBrutalEteintes, nomDeMarqueDeCoupBrutal, vitesseAuJarret } from "./barbare";
import { defensesMultiattaqueEteintes, desavantageDeDefenseMultiattaque, lireDefenseMultiattaque } from "./rodeur";
import { lireMarqueDeLumiere, MARQUE_SOUFFLEE } from "./lumieres";
import { libelleEnVol } from "./enVol";
import { MARQUE_HESITATION, MARQUE_OUVERTURE, marquesDuMoineEteintes } from "./moine";
import { MARQUE_LETHARGIE } from "./lethargie";

/**
 * V3.1-148 — Les bottes des armes maîtrisées (SRD 5.2.1, « Weapon Mastery
 * Properties »), appliquées par le moteur. Une botte qui dure (Sape,
 * Vexation) pose une MARQUE dans les états de la cible : `botte:<genre>:<source>:<round>`,
 * la source étant le participant qui l'a posée. Les états d'un participant
 * passent par les changements signés (ADR 0041) : la même mécanique vaut au
 * nom d'un joueur.
 */

/**
 * `study` : la marque d'Attaques avisées (Guerrier 13, V4-70), qui vit et finit comme Vexation.
 * `slow` : Ralentissement (V4-119), qui finit comme la Sape, au début du prochain tour de son auteur.
 */
export type MasteryMarkerKind = "sap" | "vex" | "study" | "slow";
export type Advantage = "normal" | "advantage" | "disadvantage";

export function masteryMarker(kind: MasteryMarkerKind, source: string, round: number): string {
  return `botte:${kind}:${source}:${round}`;
}

export function parseMasteryMarker(condition: string): { kind: MasteryMarkerKind; source: string; round: number } | null {
  const m = /^botte:(sap|vex|study|slow):([^:]+):(\d+)$/.exec(condition);
  return m ? { kind: m[1] as MasteryMarkerKind, source: m[2]!, round: Number(m[3]) } : null;
}

/** Une arme maîtrisée : choisie dans une maîtrise d'armes (`<classe>.weapon_mastery`). */
export function isWeaponMastered(choices: Readonly<Record<string, unknown>>, weaponKey: string): boolean {
  return Object.entries(choices).some(([key, value]) => key.endsWith(".weapon_mastery") && Array.isArray(value) && value.includes(weaponKey));
}

export interface MasteryOutcome {
  effects: ResolvedEffect[];
  hints: string[];
  /** Renversement : la cible fait ce jet de sauvegarde ; échoué, elle est À terre. */
  toppleSave?: { ability: "con"; dc: number };
  /**
   * V4-119 — Poussée : le moteur repousse la cible de ces mètres (déplacement
   * forcé, brique C11, `deplacementForce.ts`), si sa taille le permet
   * (`pousseePossible`). L'indication reste pour la table, où le MJ déplace le jeton.
   */
  push?: { metres: number };
}

const AIDES: Record<string, string> = {
  push: "Poussée : vous pouvez repousser la cible de 3 m en ligne droite (taille G ou moins).",
  slow: "Ralentissement : la Vitesse de la cible baisse de 3 m jusqu'au début de votre prochain tour.",
  cleave: "Enchaînement : une attaque de plus contre une autre créature à 1,5 m de la cible, une fois par tour, sans votre modificateur aux dégâts.",
  nick: "Coup double : l'attaque de l'arme légère en plus se fait pendant l'action d'attaque, pas en action bonus.",
};

/** Poussée et Ralentissement : 3 m (10 pieds) dans le SRD 5.2.1. */
const POUSSEE_METRES = 3;
const RALENTISSEMENT_METRES = 3;

/** Poussée : « une créature de taille Grande ou moins ». Taille inconnue : Moyenne, comme le personnage par défaut (`lutte.ts`). */
export function pousseePossible(taille: string | null): boolean {
  return taille !== "huge" && taille !== "gargantuan";
}

/**
 * V4-119 — Ralentissement : la Vitesse baisse de 3 m tant que la cible porte
 * une marque, « sans cumul » au-delà de 3 m même si plusieurs attaquants l'ont posée.
 */
export function vitesseRalentie(vitesseMetres: number, conditions: readonly string[]): number {
  // V4-125 : Visée appliquée met la Vitesse à 0 jusqu'à la fin du tour ; V4-197 : pas avec la Visée mobile.
  if (conditions.includes(STEADY_AIM_MARKER) && !conditions.includes(VISEE_MOBILE_MARKER)) return 0;
  // V4-132 : chausse-trappes et piège à mâchoires.
  if (conditions.includes(MARQUE_IMMOBILISE) || conditions.includes(MARQUE_PRIS_AU_PIEGE)) return 0;
  const ralenti = conditions.some((c) => parseMasteryMarker(c)?.kind === "slow");
  // V4-130 : Coup au jarret retire aussi 4,5 m (il s'ajoute au Ralentissement : deux effets différents).
  // V4-94 : l'Épuisement d'un PNJ (marque de sa ligne) retire 1,5 m par niveau.
  // V4-132 (SRD 5.1) : les pieds blessés par des chausse-trappes retirent 3 m, jusqu'à regagner un PV.
  const blesse = conditions.includes(MARQUE_PIEDS_BLESSES) ? PIEDS_BLESSES_METRES : 0;
  const epuise = Math.max(0, vitesseMetres - 1.5 * epuisementDesEtats(conditions) - blesse);
  const reste = vitesseAuJarret(ralenti ? Math.max(0, epuise - RALENTISSEMENT_METRES) : epuise, conditions);
  // V4-258 : la léthargie d'une aura réduit la Vitesse de moitié.
  return conditions.includes(MARQUE_LETHARGIE) ? reste / 2 : reste;
}

/** Ce que la botte de l'arme fait après un jet d'attaque. `mastery` : la clé de botte de l'arme, si elle est maîtrisée. */
export function masteryOnAttack(p: {
  mastery: string | null;
  verdict: "hit" | "miss";
  targetKey: string;
  sourceId: string;
  round: number;
  abilityMod: number;
  proficiencyBonus: number;
  damageType: string | null;
}): MasteryOutcome {
  const vide: MasteryOutcome = { effects: [], hints: [] };
  switch (p.mastery) {
    case "sap":
      return p.verdict === "hit"
        ? { effects: [{ action: "apply_condition", who: p.targetKey, key: masteryMarker("sap", p.sourceId, p.round) }], hints: ["Sape : la cible a le désavantage à son prochain jet d'attaque."] }
        : vide;
    case "vex":
      return p.verdict === "hit"
        ? { effects: [{ action: "apply_condition", who: p.targetKey, key: masteryMarker("vex", p.sourceId, p.round) }], hints: ["Vexation : avantage à votre prochain jet d'attaque contre cette cible."] }
        : vide;
    case "graze":
      return p.verdict === "miss" && p.abilityMod > 0
        ? {
            effects: [{ action: "deal_damage", who: p.targetKey, amount: p.abilityMod, ...(p.damageType ? { damage_type: p.damageType } : {}) }],
            hints: [`Écorchure : ${p.abilityMod} dégâts malgré le raté.`],
          }
        : vide;
    case "topple":
      return p.verdict === "hit" ? { effects: [], hints: [], toppleSave: { ability: "con", dc: 8 + p.abilityMod + p.proficiencyBonus } } : vide;
    case "slow":
      return p.verdict === "hit" ? { effects: [{ action: "apply_condition", who: p.targetKey, key: masteryMarker("slow", p.sourceId, p.round) }], hints: [AIDES.slow!] } : vide;
    case "push":
      return p.verdict === "hit" ? { effects: [], hints: [AIDES.push!], push: { metres: POUSSEE_METRES } } : vide;
    case "cleave":
      return p.verdict === "hit" ? { effects: [], hints: [AIDES[p.mastery]!] } : vide;
    case "nick":
      return { effects: [], hints: [AIDES.nick!] };
    default:
      return vide;
  }
}

/**
 * L'avantage du prochain jet d'attaque d'après les marques : l'attaquant sapé
 * a le désavantage ; la cible vexée PAR CET attaquant lui donne l'avantage.
 * Les deux s'annulent, avec le choix de la table aussi. La marque utilisée est consommée.
 */
export function advantageFromMarkers(p: {
  attackerSource: string;
  attackerConditions: readonly string[];
  targetConditions: readonly string[];
  chosen: Advantage;
  /** V4-66 : la cible voit-elle l'attaquant ? Esquiver ne vaut que contre qui elle voit (absent : oui). */
  targetSeesAttacker?: boolean;
}): {
  advantage: Advantage;
  removeFromAttacker: string[];
  removeFromTarget: string[];
  notes: string[];
} {
  const sape = p.attackerConditions.find((c) => parseMasteryMarker(c)?.kind === "sap");
  const deCetAttaquant = (kind: MasteryMarkerKind) =>
    p.targetConditions.find((c) => {
      const m = parseMasteryMarker(c);
      return m?.kind === kind && m.source === p.attackerSource;
    });
  const vexe = deCetAttaquant("vex");
  // V4-70 : Attaques avisées, l'avantage à la prochaine attaque contre la cible ratée.
  const etudie = deCetAttaquant("study");
  // V4-66 : l'attaquant aidé (Aider, à la table) : l'avantage à cette attaque, la marque est consommée.
  const aide = p.attackerConditions.find((c) => parseAideMarker(c) !== null);
  // V4-125 : Visée appliquée, l'avantage à sa prochaine attaque de ce tour ; consommée.
  const visee = p.attackerConditions.find((c) => c === STEADY_AIM_MARKER);
  // V4-172 : la cible ébranlée par une Frappe étourdissante : l'avantage au prochain jet contre elle, de qui que ce soit ; consommée.
  const ouverture = p.targetConditions.find((c) => c === MARQUE_OUVERTURE);
  const avantages = (p.chosen === "advantage" ? 1 : 0) + (vexe ? 1 : 0) + (etudie ? 1 : 0) + (aide ? 1 : 0) + (visee ? 1 : 0) + (ouverture ? 1 : 0);
  // V4-66 : la cible esquive (et voit l'attaquant) ; la marque dure jusqu'au début de son tour, rien n'est consommé.
  const esquive = p.targetSeesAttacker !== false && esquiveActive(p.targetConditions);
  // V4-173 (Défense contre les attaques multiples) : cet assaillant a déjà touché le rôdeur ce tour.
  const defenseMulti = desavantageDeDefenseMultiattaque(p.targetConditions, p.attackerSource);
  const desavantages = (p.chosen === "disadvantage" ? 1 : 0) + (sape ? 1 : 0) + (esquive ? 1 : 0) + (defenseMulti ? 1 : 0);
  const advantage: Advantage = avantages > 0 && desavantages > 0 ? "normal" : avantages > 0 ? "advantage" : desavantages > 0 ? "disadvantage" : "normal";
  return {
    advantage,
    removeFromAttacker: [...(sape ? [sape] : []), ...(aide ? [aide] : []), ...(visee ? [visee] : [])],
    removeFromTarget: [...(vexe ? [vexe] : []), ...(etudie ? [etudie] : []), ...(ouverture ? [ouverture] : [])],
    notes: [
      ...(sape ? ["Sapé : désavantage à ce jet."] : []),
      ...(vexe ? ["Cible vexée : avantage à ce jet."] : []),
      ...(etudie ? ["Attaques avisées : avantage à ce jet."] : []),
      ...(esquive ? ["La cible esquive : désavantage à ce jet."] : []),
      ...(defenseMulti ? ["Défense contre les attaques multiples : désavantage à ce jet."] : []),
      ...(aide ? ["Aidé : avantage à ce jet."] : []),
      ...(visee ? ["Visée appliquée : avantage à ce jet."] : []),
      ...(ouverture ? ["Cible ébranlée (Frappe étourdissante) : avantage à ce jet."] : []),
    ],
  };
}

/**
 * Au changement de tour : Sape et Ralentissement expirent au début du prochain tour de son auteur ; Vexation (et « Étudié ») à la fin de son prochain tour.
 * V4-66 : l'esquive (`dodging`) tombe au début du tour de son porteur (`bearer`, la ligne qui la porte).
 */
export function expiredMasteryMarkers(conditions: readonly string[], p: { startingSource: string | null; endingSource: string | null; round: number; bearer?: string }): string[] {
  // V4-130 : les marques du Coup brutal tombent au début du prochain tour de leur source.
  const brutales = new Set(marquesDeCoupBrutalEteintes(conditions, { startingSource: p.startingSource }));
  // V4-173 : la Défense contre les attaques multiples tombe à la fin du tour de l'assaillant.
  const defensesMulti = new Set(defensesMultiattaqueEteintes(conditions, p.endingSource));
  // V4-172 : l'hésitation au début du tour de son porteur (l'ouverture tombe avec son effet).
  const duMoine = new Set(marquesDuMoineEteintes(conditions, { startingSource: p.startingSource, ...(p.bearer !== undefined ? { bearer: p.bearer } : {}) }));
  return conditions.filter((c) => {
    if (brutales.has(c) || defensesMulti.has(c) || duMoine.has(c)) return true;
    // V4-152 : le Châtiment de protection tombe lui aussi au début du tour suivant de son porteur.
    // V4-132 : « Vitesse 0 jusqu'au début de son prochain tour » (chausse-trappes, piège à mâchoires).
    if (c === DODGE_MARKER || c === SHIELD_MARKER || c === MARQUE_CHATIMENT_DE_PROTECTION || c === MARQUE_IMMOBILISE) return p.bearer !== undefined && p.bearer === p.startingSource;
    // V4-125 : Visée appliquée tombe à la fin du tour de son porteur.
    if (c === STEADY_AIM_MARKER || c === VISEE_MOBILE_MARKER) return p.bearer !== undefined && p.bearer === p.endingSource;
    const aide = parseAideMarker(c);
    if (aide) return aide.aidant === p.startingSource;
    const m = parseMasteryMarker(c);
    if (!m) return false;
    if (m.kind === "sap" || m.kind === "slow") return m.source === p.startingSource;
    return m.source === p.endingSource && p.round > m.round;
  });
}

/**
 * V4-166 : les marques des aptitudes de monstre et des murs (`declencheursDeMonstre.ts`, `creationDeSpectre.ts`,
 * `zones.ts`), clés écrites ici sans importer ces fichiers (cycle). Sans elles, l'écran affichait la clé.
 */
const MARQUES_DE_MONSTRE: Readonly<Record<string, string>> = {
  disparu: "Disparu",
  ralenti_par_souffle: "Ralenti par un souffle",
  affaibli_par_souffle: "Affaibli par un souffle",
  entrave_par_prise: "Entravé par la prise",
  sur_le_plan_ethere: "Sur le Plan Éthéré",
  dans_un_demi_plan: "Bannie dans un demi-plan",
  soins_bloques: "Ne peut pas regagner de points de vie",
  hors_du_temps: "Hors du temps",
  en_laisse: "Tenue en duel",
  forme_gazeuse: "Forme gazeuse",
  arbre_anime: "Arbre animé",
  spectre_leve: "Esprit levé en spectre",
  pan: "Pan de mur abîmé",
  couche: "Couche de mur entamée",
  brule: "Case brûlée",
};

/** Le nom d'un état à l'écran : une marque de botte se lit « Sapé », « Vexé » ou « Étudié », un autre état reste tel quel. */
export function conditionLabel(condition: string): string {
  if (condition === DODGE_MARKER) return "Esquive";
  // V4-197 (Désarmement) : l'arme est à terre, une action pour la ramasser.
  if (condition === MARQUE_DESARME) return "Désarmé";
  if (condition === MARQUE_CHATIMENT_DE_PROTECTION) return "Châtiment de protection";
  if (condition === SHIELD_MARKER) return "Bouclier";
  if (condition === STEADY_AIM_MARKER) return "Visée appliquée";
  if (condition === VISEE_MOBILE_MARKER) return "Visée mobile";
  if (condition === MARQUE_IMMOBILISE) return "Vitesse 0";
  if (condition === MARQUE_PRIS_AU_PIEGE) return "Pris au piège";
  if (condition === MARQUE_PIEDS_BLESSES) return "Pieds blessés (−3 m)";
  // V4-189 : l'Inconscient assommé (à 1 PV), réveillé par des soins ou un repos court.
  if (condition === MARQUE_ASSOMME) return "K.-O. : se réveille aux soins ou après un repos court";
  if (condition === MARQUE_ANTRE) return "Dans son antre";
  // V4-195 : Clignotement, sur le Plan Éthéré jusqu'au début de son tour.
  if (condition === MARQUE_ETHERE) return "Sur le Plan Éthéré";
  // V4-184 : l'amulette du gardien protecteur et sa Protection (`declencheursDeMonstre.ts`, préfixes lus ici sans cycle).
  if (condition.startsWith("amulette:")) return "Porte l'amulette du gardien";
  // V4-184 : envoûté par le Chant d'une harpie (`declencheursDeMonstre.ts`, MARQUE_D_ATTIRANCE).
  if (condition.startsWith("attire_par:")) return "Envoûté par un chant";
  // V4-184 : la Vue du cœur d'un esprit follet (`marqueDeCoeurLu`).
  if (condition.startsWith("coeur_lu:")) return "Cœur sondé";
  const protege = /^protege_par:[^:]+:(\d+)$/.exec(condition);
  if (protege) return `Protégé (+${protege[1]} à la CA)`;
  // V4-94 : l'Épuisement d'une créature, tenu sur sa ligne (« Épuisement 2 »).
  const epuise = epuisementDesEtats([condition]);
  if (epuise > 0) return `Épuisement ${epuise}`;
  if (parseAideMarker(condition)) return "Aidé";
  // V4-182 : en l'air à la table (« En l'air : 6 m »).
  const enVol = libelleEnVol(condition);
  if (enVol) return enVol;
  // V4-188 : le combat monté et l'eau (« En selle », « Monture contrôlée », « Sous l'eau »).
  const particulier = libelleDeCombatParticulier(condition);
  if (particulier) return particulier;
  if (lireDefenseMultiattaque(condition)) return "Défense contre les attaques multiples";
  if (condition === MARQUE_HESITATION) return "Hésitant";
  if (condition === MARQUE_LETHARGIE) return "Léthargique (Vitesse de moitié)";
  if (condition === MARQUE_OUVERTURE) return "Ébranlé";
  const subi = libelleDeMarqueDeDegats(condition);
  if (subi) return subi;
  const brutale = nomDeMarqueDeCoupBrutal(condition);
  if (brutale) return brutale;
  // V4-166 : la lumière que tient une créature sans fiche (« Torche allumée »), ou sa flamme soufflée.
  const lumiere = lireMarqueDeLumiere(condition);
  if (lumiere) return lumiere.lumiere.allumee;
  if (condition.startsWith(MARQUE_SOUFFLEE)) return "Flamme soufflée";
  const deMonstre = MARQUES_DE_MONSTRE[condition.split(":")[0]!];
  if (deMonstre) return deMonstre;
  const m = parseMasteryMarker(condition);
  // V4-166 : un état de la SRD se lit en français (« Entravé »), jamais par sa clé (« restrained ») ; un état maison reste tel quel.
  if (!m) return CONDITION_LABELS_FR[condition.charAt(0).toUpperCase() + condition.slice(1)] ?? condition;
  return m.kind === "sap" ? "Sapé" : m.kind === "vex" ? "Vexé" : m.kind === "slow" ? "Ralenti" : "Étudié";
}

/**
 * V4-70 — Attaques avisées (Guerrier 13) : « si vous ratez une attaque contre
 * une créature, vous avez l'avantage à votre prochain jet d'attaque contre
 * elle avant la fin de votre prochain tour ». Une marque comme Vexation, posée
 * sur un raté ; `advantageFromMarkers` la lit et la consomme.
 */
export function studiedAttackMark(p: { studied: boolean; verdict: "hit" | "miss"; targetKey: string; sourceId: string; round: number }): ResolvedEffect[] {
  if (!p.studied || p.verdict !== "miss") return [];
  return [{ action: "apply_condition", who: p.targetKey, key: masteryMarker("study", p.sourceId, p.round) }];
}

/** Botte tactique (Guerrier 9) : les trois bottes qui peuvent remplacer celle de l'arme. */
export const TACTICAL_MASTERIES = ["push", "sap", "slow"] as const;
export type TacticalMastery = (typeof TACTICAL_MASTERIES)[number];

/**
 * V4-70 — en solo, la phrase choisit la botte tactique (les choix passent par
 * le texte du tour, jamais par un écran) : « pour le repousser », « je le
 * pousse », « pour le ralentir », « en le sapant ». Rien de reconnu : `null`,
 * la botte de l'arme s'applique.
 */
export function tacticalMasteryFromText(text: string): TacticalMastery | null {
  const t = text.toLowerCase();
  if (/\b(re)?pouss(e|er|ant|es|ez)\b/.test(t)) return "push";
  if (/\bralenti(r|ssant|s|t)?\b/.test(t)) return "slow";
  if (/\bsap(e|er|ant|es|ez)\b/.test(t)) return "sap";
  return null;
}

/**
 * La botte jouée par une attaque : celle de l'arme si elle est maîtrisée ;
 * avec Botte tactique, une des trois bottes permises la remplace (« quand vous
 * attaquez avec une arme dont vous pouvez employer la botte »). Arme non
 * maîtrisée, ou sans botte : aucune.
 */
export function effectiveMastery(p: { weaponMastery: string | null; mastered: boolean; override: TacticalMastery | null; tacticalMaster: boolean }): string | null {
  if (!p.mastered || !p.weaponMastery) return null;
  if (p.override && p.tacticalMaster && (TACTICAL_MASTERIES as readonly string[]).includes(p.override)) return p.override;
  return p.weaponMastery;
}
