import { ACTIVATION_ACHEVER, PAUME_VIBRATOIRE } from "@/src/core/rules/moine";
import { ACTIVATION_ATTAQUE_DU_FAMILIER, PACTE_DE_LA_CHAINE } from "@/src/core/rules/pacteDeLaChaine";
import { evaluate } from "@/src/core/formula/evaluate";
import type { FormulaNode } from "@/src/core/formula/ast";
import { UnknownReferenceError } from "@/src/core/formula/errors";
import { activationUnlocked, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { SheetResource } from "@/src/core/rules/sheet";
import { ACTIVATION_ARME_DE_PACTE, PACTE_DE_LA_LAME } from "@/src/core/rules/pacteDeLaLame";
import { ARME_SACREE, ARME_SACREE_ACTIVATION } from "@/src/core/rules/armeSacree";
import type { EffectNode } from "@/src/core/rules/triggers";
import type { Activation, ActivationBlockData, DurableEffectDuration } from "@/src/core/schemas/rule-blocks/playable";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { ciblesDuCombat, ciblesDuCombatJoueur, type TextesJetCible } from "@/lib/ui/jetCibleOutil";
import type { CibleDeJet } from "@/lib/ui/outilDes";
import { appliedEffectIds } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { repartirSurvivance } from "@/src/core/rules/clerc";

/**
 * V3.1-131 — la fiche jouable : un bouton par activation. Ici, ce qui se calcule
 * sans écran : le résumé d'une capacité (coût, cibles, DD, durée), les
 * ressources restantes, le résultat par cible et les effets de « Sur la scène ».
 * Le serveur revérifie tout (`POST …/actions/activate`) : ces calculs ne servent
 * qu'à afficher et à désactiver un bouton quand le refus est certain.
 */

/** Évaluer une formule sans jamais lancer de dé : le mode « average » n'appelle pas le RNG. */
const SANS_DES = {
  nextInt: (): number => {
    throw new Error("le mode average n'appelle jamais le RNG");
  },
};

const CARACTERISTIQUES = ["str", "dex", "con", "int", "wis", "cha"] as const;

/**
 * Les nombres que lisent les formules d'une activation, tels que le serveur les
 * pose : `level`, `ability.<car>` (le modificateur), `proficiency`, et
 * `spell_save_dc` quand le personnage lance des sorts.
 */
/** La clé, dans les nombres de la fiche, des mètres ajoutés à la portée d'un sort mineur (cible `spell_range.cantrip`). */
export const PORTEE_SORT_MINEUR = "spell_range.cantrip";

export function nombresDeLaFiche(p: {
  niveau: number;
  bonusMaitrise: number;
  modificateurs: Readonly<Record<(typeof CARACTERISTIQUES)[number], number>>;
  ddDeSort: number | null;
  /** V4-167 (Fureur élémentaire améliorée) : les mètres ajoutés à la portée d'un sort mineur (`cantripRangeBonusM`). */
  porteeSortMineur?: number;
}): Record<string, number> {
  const nombres: Record<string, number> = { level: p.niveau, proficiency: p.bonusMaitrise };
  if (p.ddDeSort !== null) nombres.spell_save_dc = p.ddDeSort;
  if (p.porteeSortMineur) nombres[PORTEE_SORT_MINEUR] = p.porteeSortMineur;
  for (const car of CARACTERISTIQUES) nombres[`ability.${car}`] = p.modificateurs[car];
  return nombres;
}

/**
 * V4-166 — les nombres que seul le serveur pose, au moment de jouer : l'emplacement dépensé, le montant choisi
 * (Imposition des mains), le niveau dans la classe qui accorde l'aptitude. Une formule qui les lit n'a pas de
 * valeur sur la carte, et ce n'est pas une erreur : la console ne s'en remplit plus.
 */
const NOMBRES_DU_JEU = new Set(["slot.level", "amount", "class.level"]);

/** La valeur moyenne d'une formule ; `null` si elle lit un nombre que la fiche ne connaît pas (l'erreur reste en console, sauf un nombre du jeu). */
export function evaluerNombre(formule: FormulaNode, nombres: Readonly<Record<string, number>>): number | null {
  try {
    return Math.floor(evaluate(formule, nombres, SANS_DES, "average").value);
  } catch (erreur) {
    if (erreur instanceof UnknownReferenceError && NOMBRES_DU_JEU.has(erreur.refName)) return null;
    console.error("Formule d'activation illisible côté fiche", erreur);
    return null;
  }
}

/** Les identifiants d'effets qui durent qu'une liste d'effets pose, branches de sauvegarde comprises. */
function effetsPoses(effets: readonly EffectNode[]): string[] {
  return effets.flatMap((e) => {
    if (e.action === "apply_effect") return [e.effect];
    if (e.action === "saving_throw") return [...effetsPoses(e.on_fail ?? []), ...effetsPoses(e.on_pass ?? [])];
    return [];
  });
}

/** La première sauvegarde qu'une liste d'effets demande (branches comprises). */
function premiereSauvegarde(effets: readonly EffectNode[]): Extract<EffectNode, { action: "saving_throw" }> | null {
  for (const e of effets) {
    if (e.action === "saving_throw") return e;
  }
  return null;
}

export interface ResumeActivation {
  action: Activation["cost"]["action"];
  couts: { cle: string; montant: number }[];
  /** `null` : l'activation vise celui qui la joue. */
  cibles: { genre: Activation["targets"]["kind"]; max: number | null } | null;
  /** La sauvegarde que les cibles tentent, avec son DD quand il se calcule. */
  sauvegarde: { caracteristique: string; dd: number | null } | null;
  duree: DurableEffectDuration | null;
}

/** Coût d'une activation ou de sa variante : les montants évalués, `null` si une formule est illisible. */
function coutsEvalues(cout: Activation["cost"], nombres: Readonly<Record<string, number>>): { cle: string; montant: number }[] {
  return cout.resources.flatMap((r) => {
    const montant = evaluerNombre(r.amount, nombres);
    return montant === null ? [] : [{ cle: r.key, montant }];
  });
}

/** La capacité en une ligne de faits : action, coût, cibles, DD, durée. Une variante change le coût et les effets. */
export function resumeActivation(
  bloc: ActivationBlockData,
  activation: Activation,
  nombres: Readonly<Record<string, number>>,
  variantId: string | null = null
): ResumeActivation {
  const variante = variantId ? activation.variants?.find((v) => v.id === variantId) : undefined;
  const cout = variante?.cost ?? activation.cost;
  const effets = variante ? variante.effects : activation.effects;

  const sauvegardeEffet = premiereSauvegarde(effets);
  const premierEffet = effetsPoses(effets)[0];
  const definition = premierEffet ? bloc.durable_effects.find((e) => e.id === premierEffet) : undefined;

  return {
    action: cout.action,
    couts: coutsEvalues(cout, nombres),
    cibles:
      activation.targets.kind === "self"
        ? null
        : { genre: activation.targets.kind, max: activation.targets.count ? evaluerNombre(activation.targets.count, nombres) : 1 },
    sauvegarde: sauvegardeEffet
      ? { caracteristique: sauvegardeEffet.ability.toLowerCase(), dd: evaluerNombre(sauvegardeEffet.dc, nombres) }
      : null,
    duree: definition?.duration ?? null,
  };
}

/**
 * Les activations à montrer. Celles qu'un jeton accorde (`token.grants`) ne se
 * montrent que tant qu'un effet actif en porte le jeton.
 */
export function activationsVisibles(bloc: ActivationBlockData, effets: readonly ActiveDurableEffect[], ruleKey: string): Activation[] {
  // V3.1-197 : la règle est celle du noyau, partagée avec le serveur ; le jeton doit venir de la même règle.
  // V4-146 (esquisse A) : l'Arme sacrée se prend dans l'outil d'attaque, plus par une carte à part.
  // V4-137 : l'arme de pacte a sa carte (`CarteArmeDePacte`), plus la carte générique.
  // V4-137 : une activation enchaînée par une autre (`follow_up`) n'a pas de carte : elle suit la réaction.
  // V4-138 : l'attaque du familier se joue depuis la carte du familier piloté, pas depuis une carte de la fiche.
  // V4-166 : « achever » la Paume vibratoire passe par la rangée qui nomme la créature qui vibre (`RangeesPaumeVibratoire`).
  return bloc.activations.filter(
    (a) => activationUnlocked(bloc, a.id, effets, ruleKey) && !(ruleKey === ARME_SACREE && a.id === ARME_SACREE_ACTIVATION) && !(ruleKey === PACTE_DE_LA_LAME && a.id === ACTIVATION_ARME_DE_PACTE) && !(ruleKey === PACTE_DE_LA_CHAINE && a.id === ACTIVATION_ATTAQUE_DU_FAMILIER) && !(ruleKey === PAUME_VIBRATOIRE && a.id === ACTIVATION_ACHEVER) && !bloc.activations.some((b) => b.follow_up === a.id),
  );
}

// --- ressources ------------------------------------------------------------

export interface RessourceRestante {
  cle: string;
  max: number;
  restants: number;
}

/** Les usages restants d'une ressource calculée : le maximum moins la table des usages consommés (`runtimeState.resources`). */
export function ressourceRestante(ressource: Pick<SheetResource, "key" | "max">, utilises: Readonly<Record<string, number>>): RessourceRestante {
  return { cle: ressource.key, max: ressource.max, restants: Math.max(0, ressource.max - (utilises[ressource.key] ?? 0)) };
}

/** La première ressource que le coût ne peut pas payer, sinon `null` : le bouton se désactive, le serveur tranche. */
export function ressourceManquante(
  couts: readonly { cle: string; montant: number }[],
  ressources: readonly SheetResource[],
  utilises: Readonly<Record<string, number>>
): string | null {
  for (const c of couts) {
    const ressource = ressources.find((r) => r.key === c.cle);
    const restants = ressource ? ressourceRestante(ressource, utilises).restants : 0;
    if (restants < c.montant) return c.cle;
  }
  return null;
}

// --- cibles ----------------------------------------------------------------

/** Les participants qu'un genre de cible permet de viser (le MJ voit tout le combat). */
export function ciblesActivationMj(
  genre: Activation["targets"]["kind"],
  participants: readonly CombatParticipantRow[],
  textes: Pick<TextesJetCible, "allie" | "adversaire">
): CibleDeJet[] {
  if (genre === "self") return [];
  const gardes = participants.filter((p) => (genre === "ally" ? p.is_ally : genre === "enemy" ? !p.is_ally : true));
  return ciblesDuCombat(gardes, textes);
}

/** Même tri pour une joueuse, sur la vue filtrée du combat (jamais de CA ni de PV d'adversaire). */
export function ciblesActivationJoueur(
  genre: Activation["targets"]["kind"],
  participants: readonly PlayerCombatParticipant[],
  textes: Pick<TextesJetCible, "allie" | "adversaire" | "blessure">
): CibleDeJet[] {
  if (genre === "self") return [];
  const gardes = participants.filter((p) => (genre === "ally" ? p.side === "ally" : genre === "enemy" ? p.side === "enemy" : true));
  return ciblesDuCombatJoueur(gardes, textes);
}

/** Coche ou décoche une cible sans dépasser le maximum (`null` : pas de plafond connu, le serveur tranche). */
export function basculerCible(choisies: readonly string[], id: string, max: number | null): string[] {
  if (choisies.includes(id)) return choisies.filter((c) => c !== id);
  if (max !== null && choisies.length >= max) return [...choisies];
  return [...choisies, id];
}

// --- créatures épargnées (V4-108, esquisse A) --------------------------------

/** La liste d'effets pose-t-elle une zone qui laisse désigner des créatures épargnées (Esprits gardiens) ? */
export function zoneEpargnable(bloc: ActivationBlockData, effects: readonly EffectNode[]): boolean {
  const ids = appliedEffectIds(effects);
  return (bloc.durable_effects ?? []).some((d) => ids.includes(d.id) && d.zone?.spare_chosen === true);
}

/** Une créature du combat qu'on peut épargner ; `allie` : cochée d'office. */
export interface Epargnable extends CibleDeJet {
  allie: boolean;
}

/** Les créatures du combat, sans le lanceur (la zone ne le touche jamais) ni les objets de sort ; les alliés cochés d'office. */
export function epargnablesMj(participants: readonly CombatParticipantRow[], lanceurEntityId: string, textes: Pick<TextesJetCible, "allie" | "adversaire">): Epargnable[] {
  const autres = participants.filter((p) => p.entity_id !== lanceurEntityId);
  return ciblesDuCombat(autres, textes).map((c) => ({ ...c, allie: autres.find((p) => p.id === c.id)?.is_ally === true }));
}

/** Même liste pour une joueuse, sur la vue filtrée du combat. */
export function epargnablesJoueur(participants: readonly PlayerCombatParticipant[], lanceurEntityId: string, textes: Pick<TextesJetCible, "allie" | "adversaire" | "blessure">): Epargnable[] {
  const autres = participants.filter((p) => p.entityId !== lanceurEntityId);
  return ciblesDuCombatJoueur(autres, textes).map((c) => ({ ...c, allie: autres.find((p) => p.id === c.id)?.side === "ally" }));
}

// --- résultat --------------------------------------------------------------

/** Un résultat par cible, tel que la réponse de `POST …/actions/activate` le rend. */
export interface CibleResultat {
  participantId: string;
  label: string;
  saved: boolean | null;
  applied: string[];
  save?: { roll: number; total: number; dc: number };
  /** V4-132 (SRD 5.1) : le verdict d'un jet d'attaque (la fiole lancée) ; `null` : CA inconnue. */
  hit?: boolean | null;
}

export interface LigneResultat {
  nom: string;
  /** `null` : pas de sauvegarde (effet automatique). */
  verdict: "reussite" | "echec" | null;
  appliques: string[];
  /** Les chiffres du jet, pour le MJ seulement. */
  jet: { total: number; dc: number } | null;
}

/**
 * Une ligne de résultat. Une joueuse ne voit que le verdict : le jet et le DD
 * d'un monstre restent au MJ (ADR 0070), même si la réponse en portait.
 */
export function ligneResultat(cible: CibleResultat, estMj: boolean): LigneResultat {
  return {
    nom: cible.label,
    verdict: cible.saved === null ? null : cible.saved ? "reussite" : "echec",
    appliques: cible.applied,
    jet: estMj && cible.save ? { total: cible.save.total, dc: cible.save.dc } : null,
  };
}

// --- sur la scène ----------------------------------------------------------

export type TempsRestant =
  | { genre: "rounds"; rounds: number }
  | { genre: "minutes"; minutes: number }
  | { genre: "heures"; heures: number }
  | { genre: "finDeTour" }
  | { genre: "repos" }
  | { genre: "permanent" };

/**
 * Combien de temps reste à un effet : des rounds, une fin de tour, un repos, ou
 * rien de chiffré. Un compte rond se lit dans l'unité de la règle : 600 rounds
 * font 1 heure, 100 rounds 10 minutes (1 minute = 10 rounds).
 */
export function tempsRestant(effet: Pick<ActiveDurableEffect, "remainingRounds" | "untilTurnEnd" | "untilRest">): TempsRestant {
  const r = effet.remainingRounds;
  if (r !== null) {
    if (r >= 600 && r % 600 === 0) return { genre: "heures", heures: r / 600 };
    if (r >= 10 && r % 10 === 0) return { genre: "minutes", minutes: r / 10 };
    return { genre: "rounds", rounds: r };
  }
  if (effet.untilTurnEnd) return { genre: "finDeTour" };
  if (effet.untilRest) return { genre: "repos" };
  return { genre: "permanent" };
}

/** V4-130 (esquisse A) : la Rage en cours ; son bouton la prolonge (action Bonus, sans usage) au lieu de la relancer. */
export function rageAProlonger(ruleKey: string, effets: readonly Pick<ActiveDurableEffect, "ruleKey" | "effectId">[]): boolean {
  return ruleKey === "barbarian-rage" && effets.some((e) => e.ruleKey === "barbarian-rage" && e.effectId === "rage");
}

// --- quantité choisie et états retirés (V4-146) ------------------------------

/**
 * V4-146 (esquisse A) : l'Imposition des mains en un geste — la quantité de PV
 * choisie, et les états que le Toucher réparateur retire aussi, chacun à son
 * prix. Rend le maximum de la quantité, les coûts à payer, et si le geste est
 * jouable (au moins 1 PV, ou 0 avec un état retiré ; au plus le maximum, s'il se lit). Le
 * serveur revérifie tout.
 */
export function gesteChoisi(
  activation: Activation,
  nombres: Readonly<Record<string, number>>,
  quantite: number,
  retraits: readonly string[]
): { max: number | null; couts: { cle: string; montant: number }[]; valide: boolean } {
  const max = activation.amount ? evaluerNombre(activation.amount.max, nombres) : null;
  const couts = coutsEvalues(activation.cost, activation.amount ? { ...nombres, amount: quantite } : nombres);
  const permis = activation.removable_conditions;
  if (permis && retraits.length > 0) {
    const prix = permis.cost_each * retraits.length;
    const deja = couts.find((c) => c.cle === permis.resource);
    if (deja) deja.montant += prix;
    else couts.push({ cle: permis.resource, montant: prix });
  }
  const plancher = retraits.length > 0 ? 0 : 1;
  // Un maximum que la fiche ne sait pas lire (`class.level` d'une classe parmi plusieurs) : le serveur le bornera.
  const valide = !activation.amount || (Number.isInteger(quantite) && quantite >= plancher && (max === null || quantite <= max));
  return { max, couts, valide };
}

/**
 * V4-171 (Survivance, esquisse 1A, choix de l'auteur) — l'aperçu de la réserve de soins : on coche,
 * le moteur répartit dans l'ordre coché, chacune jusqu'à la moitié de son maximum. `null` : l'activation
 * n'a pas de réserve (`heal` à `pool`) ou sa formule ne se lit pas. Une cible sans PV connus : `soin` nul.
 */
export function apercuDeReserve(
  effets: readonly EffectNode[],
  nombres: Readonly<Record<string, number>>,
  cochees: readonly { id: string; pv?: { current: number; max: number } }[],
): { reserve: number; parts: { id: string; soin: number | null }[]; reste: number } | null {
  const soin = effets.find((e): e is Extract<EffectNode, { action: "heal" }> => e.action === "heal" && e.pool === true);
  if (!soin) return null;
  // Une formule que la fiche ne sait pas lire (un nombre manquant) : pas d'aperçu, le serveur tranche au lancer.
  const reserve = evaluerNombre(soin.amount as FormulaNode, nombres);
  if (reserve === null) return null;
  const connues = cochees.flatMap((c) => (c.pv ? [{ id: c.id, ...c.pv }] : []));
  const parts = repartirSurvivance(reserve, connues);
  const donne = parts.reduce((n, x) => n + x.soin, 0);
  return { reserve, parts: cochees.map((c) => ({ id: c.id, soin: parts.find((x) => x.id === c.id)?.soin ?? null })), reste: reserve - donne };
}
