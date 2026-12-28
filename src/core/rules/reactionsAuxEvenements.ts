import { evaluate } from "../formula";
import type { TurnUsage } from "./rollWindow";
import type { Activation, EventOperation, EventTrigger, ReactionEvent } from "../schemas/rule-blocks/playable";

/**
 * V4-109 (briques A8, A10, A13 ; ADR 0153) — réagir à un événement hors de
 * tout jet, tomber à 0 PV, regagner une ressource à l'Initiative. Module pur :
 * les dés viennent de l'appelant (le serveur, règle 8), le moteur tranche,
 * le récit raconte. Les mêmes fonctions servent au personnage et aux PNJ, en
 * solo comme à la table.
 */

/** L'événement tel que le voit celui qui pourrait réagir. */
export interface EvenementVu {
  event: ReactionEvent;
  /** La créature qui fait l'événement, vue de celui qui réagit (`self` : lui-même la subit ou la fait). */
  relation: "self" | "ally" | "enemy";
  /** La distance entre les deux, en mètres ; `null` : inconnue (sans plan), la portée ne filtre pas. */
  distanceM: number | null;
  /** V4-197 : le sort vise-t-il celui qui réagit (ou l'inclut-il dans sa zone) ? Absent : inconnu, on fait confiance. */
  viseCeluiQuiReagit?: boolean;
}

/** Ce déclencheur répond-il à cet événement ? Le sujet, puis la portée. */
export function declencheurRepond(t: EventTrigger, e: EvenementVu): boolean {
  if (t.event !== e.event) return false;
  if (t.subject === "self" ? e.relation !== "self" : t.subject === "any" ? e.relation === "self" : t.subject !== e.relation) return false;
  if (t.range && e.distanceM !== null && e.distanceM > t.range.value) return false;
  if (t.targets_self && e.viseCeluiQuiReagit === false) return false;
  return true;
}

/** Les activations d'une fiche qui répondent à l'événement, dans leur ordre. Celles d'un jet n'en sont jamais. */
export function reactionsAUnEvenement<T extends { ruleKey: string; activation: Activation }>(candidates: readonly T[], e: EvenementVu): T[] {
  return candidates.filter((c) => c.activation.trigger?.on === "event" && declencheurRepond(c.activation.trigger, e));
}

/** Un jet de sauvegarde déjà lancé par le serveur. */
export interface JetDeSauvegarde {
  d20: number;
  total: number;
  dd: number;
}

/**
 * `cancel` (Contresort) : sans sauvegarde, l'action est annulée ; avec, elle
 * l'est sur un échec (le total sous le DD). Le DD est déjà évalué par l'appelant
 * dans les nombres de celui qui réagit (`spell_save_dc`).
 */
export function annulationParSauvegarde(op: Extract<EventOperation, { op: "cancel" }>, p: { dc: number; d20: number; bonus: number }): { annule: boolean; jet: JetDeSauvegarde | null } {
  if (!op.save) return { annule: true, jet: null };
  const total = p.d20 + p.bonus;
  return { annule: total < p.dc, jet: { d20: p.d20, total, dd: p.dc } };
}

/**
 * V4-197 — la caractéristique de la sauvegarde d'une annulation : celle que la règle nomme (Contresort :
 * Constitution), ou la caractéristique d'incantation du lanceur (Voleur de sorts) ; inconnue, l'Intelligence.
 */
export function caracDeLaSauvegardeDAnnulation(op: Extract<EventOperation, { op: "cancel" }>, incantation: "str" | "dex" | "con" | "int" | "wis" | "cha" | null): "str" | "dex" | "con" | "int" | "wis" | "cha" {
  const a = op.save?.ability ?? "con";
  return a === "spellcasting" ? (incantation ?? "int") : a;
}

export type OpResterA1 = Extract<EventOperation, { op: "stay_at_1" }>;

export interface DecisionDeChute {
  reste: boolean;
  /** Le fait, en clair, pour le fil et le journal ; `null` quand il n'y a rien à dire (la règle ne joue pas). */
  fait: string | null;
  /** La ressource dépensée (Acharnement), à écrire par l'appelant. */
  depense: string | null;
  jet: JetDeSauvegarde | null;
}

/**
 * `stay_at_1` : celui qui tombe à 0 PV sans être tué sur le coup reste à 1 PV.
 * D'abord les exceptions (types de dégâts, coup critique), puis la ressource
 * qui paie, puis la sauvegarde (son DD lit `event.damage`, les dégâts subis).
 */
export function decisionDeChute(
  op: OpResterA1,
  p: {
    label: string;
    qui: string;
    degats: number;
    critique: boolean;
    types: readonly string[];
    ressource?: { key: string; disponible: boolean };
    sauvegarde?: { d20: number; bonus: number };
    /** V4-130 (Rage implacable) : les PV gardés, deux fois le niveau de barbare ; 1 par défaut. */
    pv?: number;
  }
): DecisionDeChute {
  const reste = `Reste à ${p.pv ?? 1} PV.`;
  const exclus = op.unless?.damage_types ?? [];
  const typeExclu = p.types.find((t) => exclus.includes(t.toLowerCase()));
  if (typeExclu || (op.unless?.critical && p.critique)) {
    return { reste: false, fait: `${p.qui} tombe à 0 PV : ${p.label} ne joue pas (${typeExclu ? `dégâts ${TYPES_FR[typeExclu] ?? typeExclu}` : "coup critique"}).`, depense: null, jet: null };
  }
  if (p.ressource && !p.ressource.disponible) return { reste: false, fait: null, depense: null, jet: null };
  if (op.save) {
    if (!p.sauvegarde) return { reste: false, fait: null, depense: null, jet: null };
    const dd = Math.trunc(evaluate(op.save.dc, { "event.damage": p.degats }, { nextInt: () => 0 }, "roll").value);
    const total = p.sauvegarde.d20 + p.sauvegarde.bonus;
    const jet = { d20: p.sauvegarde.d20, total, dd };
    const reussi = total >= dd;
    return {
      reste: reussi,
      fait: `${p.qui} tombe à 0 PV : ${p.label}, sauvegarde de ${CARAC_FR[op.save.ability]} ${total} contre DD ${dd}, ${reussi ? `réussite. ${reste}` : "échec."}`,
      depense: p.ressource?.key ?? null,
      jet,
    };
  }
  return { reste: true, fait: `${p.qui} tombe à 0 PV : ${p.label}, ${reste.charAt(0).toLowerCase()}${reste.slice(1)}`, depense: p.ressource?.key ?? null, jet: null };
}

const CARAC_FR = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" } as const;
const TYPES_FR: Record<string, string> = { radiant: "radiants", fire: "de feu", acid: "d'acide", necrotic: "nécrotiques", force: "de force" };

/**
 * La Robustesse de mort-vivant d'un bloc de stats, lue dans son texte (anglais
 * du SRD ou français) : « tombe à 0 PV » + « sauvegarde de Constitution (DD 5
 * plus les dégâts) » + « tombe à 1 PV à la place ». Les exceptions (radiant,
 * coup critique) sont lues si le texte les nomme. Rend `null` pour tout autre trait.
 */
export function robustesseDesTraits(traits: readonly { name: string; text: string }[]): { label: string; op: OpResterA1 } | null {
  for (const t of traits) {
    const x = t.text.toLowerCase();
    const aZero = /\b0 (hit points?|points? de vie)/.test(x);
    const unPv = /\b1 (hit point|point de vie)/.test(x);
    const dd = /\((?:dc|dd) 5 (?:plus|\+)/.exec(x);
    if (!aZero || !unPv || !dd) continue;
    const carac = /constitution/.test(x) ? "con" : null;
    if (!carac) continue;
    const types = ["radiant", "fire"].filter((ty) => (ty === "radiant" ? /radiant/.test(x) : /\bfire\b|\bde feu\b/.test(x)));
    const critique = /critical hit|coup critique/.test(x);
    const unless = types.length > 0 || critique ? { ...(types.length > 0 ? { damage_types: types } : {}), ...(critique ? { critical: true as const } : {}) } : undefined;
    return {
      label: t.name,
      op: { op: "stay_at_1", save: { ability: carac, dc: { op: "add", args: [{ op: "num", value: 5 }, { op: "ref", name: "event.damage" }] } }, ...(unless ? { unless } : {}) },
    };
  }
  return null;
}

/**
 * Une activation au déclencheur `initiative` vaut-elle d'être jouée d'office ?
 * Son coût doit être payable, et un regain doit rendre quelque chose : Rage
 * persistante ne se dépense pas quand aucune Rage ne manque. `used` : les
 * utilisations consommées, par clé ; `maxima` : les maximums de la fiche.
 */
export function initiativeUtile(activation: Activation, used: Readonly<Record<string, number>>, maxima: readonly { key: string; max: number }[]): boolean {
  const max = (k: string) => maxima.find((m) => m.key === k)?.max ?? 0;
  for (const c of activation.cost.resources) {
    const montant = c.amount.op === "num" ? c.amount.value : 1;
    if ((used[c.key] ?? 0) + montant > max(c.key)) return false;
  }
  const regains = activation.effects.filter((e) => e.action === "restore_resource");
  if (regains.length === 0) return true;
  return regains.some((e) => {
    if (e.action !== "restore_resource") return false;
    const deja = used[e.key] ?? 0;
    if (e.up_to) {
      const voulu = e.up_to.op === "num" ? e.up_to.value : 0;
      return max(e.key) - deja < voulu;
    }
    return deja > 0;
  });
}

/** Le déclencheur de Contresort (SRD 5.2.1), pour les PNJ qui le portent dans leur incantation (texte, pas de bloc). */
export const DECLENCHEUR_CONTRESORT: EventTrigger = { on: "event", event: "spell_cast", subject: "any", range: { value: 18, unit: "m" } };
/** La clé de règle de Contresort. */
export const CONTRESORT = "counterspell";

/** La distance d'une zone abstraite du solo, faute de plan : « loin » est au-delà de toute portée de 18 m. */
export function distanceDeZone(zone: "engaged" | "near" | "far" | null): number | null {
  return zone === "engaged" ? 1.5 : zone === "near" ? 9 : zone === "far" ? 30 : null;
}

/**
 * V4-109 — la règle des PNJ, décidée par le moteur (symétrie PJ/PNJ, ADR 0104) :
 * un PNJ contre le sort d'un ennemi quand il le peut — debout et libre d'agir,
 * sa réaction libre ce round, Contresort encore dans ses usages, le lanceur à
 * 18 m — et seulement un sort d'au moins le niveau 1 qui a des composantes : un
 * sort mineur ne vaut pas son Contresort.
 */
export function pnjContreLeSort(p: { peutAgir: boolean; reactionLibre: boolean; usagesRestants: number | null; niveauDuSort: number; composantes: readonly string[]; distanceM: number | null }): boolean {
  if (!p.peutAgir || !p.reactionLibre) return false;
  if (p.usagesRestants !== null && p.usagesRestants <= 0) return false;
  if (p.niveauDuSort < 1 || p.composantes.length === 0) return false;
  return declencheurRepond(DECLENCHEUR_CONTRESORT, { event: "spell_cast", relation: "enemy", distanceM: p.distanceM });
}

/**
 * V4-109 (esquisse A, choix de l'auteur) — l'offre d'une réaction à un événement, à la table : posée sur la
 * ligne de qui peut réagir (`turn_usage.once`, clé `reaction:<règle>:<ligne source>`, datée du tour), comme
 * l'attaque d'opportunité (`opportunite:`). Elle ne vaut que le tour de l'événement.
 */
const OFFRE_REACTION = "reaction:";
export interface OffreDeReaction {
  regle: string;
  sourceId: string;
}
export const cleDOffre = (o: OffreDeReaction): string => `${OFFRE_REACTION}${o.regle}:${o.sourceId}`;

export function poserOffreDeReaction(usage: TurnUsage, offre: OffreDeReaction, stamp: string): TurnUsage {
  const gardes = Object.entries(usage.once).filter(([cle, quand]) => !cle.startsWith(OFFRE_REACTION) || quand === stamp);
  return { ...usage, once: { ...Object.fromEntries(gardes), [cleDOffre(offre)]: stamp } };
}

/** Les offres datées du tour en cours. Une règle ne porte pas de « : » (clés kebab-case) ; la ligne source est le reste. */
export function offresDeReaction(once: Readonly<Record<string, string>>, stamp: string): OffreDeReaction[] {
  return Object.entries(once).flatMap(([cle, quand]) => {
    if (!cle.startsWith(OFFRE_REACTION) || quand !== stamp) return [];
    const reste = cle.slice(OFFRE_REACTION.length);
    const i = reste.indexOf(":");
    return i > 0 ? [{ regle: reste.slice(0, i), sourceId: reste.slice(i + 1) }] : [];
  });
}

/** La réponse retire l'offre ; `reactionAt` (on réagit) date la réaction du même geste. */
export function retirerOffreDeReaction(usage: TurnUsage, offre: OffreDeReaction, reactionAt?: string): TurnUsage {
  const once = Object.fromEntries(Object.entries(usage.once).filter(([cle]) => cle !== cleDOffre(offre)));
  return { ...usage, once, ...(reactionAt ? { reaction_at: reactionAt } : {}) };
}

/**
 * V4-197 (Revitalisation) — l'offre de rattraper une créature de son camp tombée à 0 PV : sa règle porte ce préfixe
 * (`rattraper--<règle>`), pour que l'offre se reconnaisse sans nommer la règle (une règle personnelle, hors de Git).
 */
const PREFIXE_RATTRAPAGE = "rattraper--";
export const regleDeRattrapage = (ruleKey: string): string => `${PREFIXE_RATTRAPAGE}${ruleKey}`;
/** La règle qui rattrape, ou `null` si l'offre n'en est pas une. */
export function regleQuiRattrape(regle: string): string | null {
  return regle.startsWith(PREFIXE_RATTRAPAGE) && regle.length > PREFIXE_RATTRAPAGE.length ? regle.slice(PREFIXE_RATTRAPAGE.length) : null;
}

/**
 * V4-197 (Branches de l'arbre) — l'offre d'attirer la créature qui commence son tour (`attirer--<règle>`), reconnue
 * de la même façon, sans nommer la règle.
 */
/**
 * V4-197 (Vengeance aveuglante) — l'offre de relever la créature qui va faire son jet contre la mort (`venger--<règle>`),
 * reconnue de la même façon, sans nommer la règle.
 */
const PREFIXE_VENGEANCE = "venger--";
export const regleDeVengeance = (ruleKey: string): string => `${PREFIXE_VENGEANCE}${ruleKey}`;
/** La règle qui venge, ou `null` si l'offre n'en est pas une. */
export function regleQuiVenge(regle: string): string | null {
  return regle.startsWith(PREFIXE_VENGEANCE) && regle.length > PREFIXE_VENGEANCE.length ? regle.slice(PREFIXE_VENGEANCE.length) : null;
}

const PREFIXE_ATTIRANCE = "attirer--";
export const regleDAttirance = (ruleKey: string): string => `${PREFIXE_ATTIRANCE}${ruleKey}`;
/** La règle qui attire, ou `null` si l'offre n'en est pas une. */
export function regleQuiAttire(regle: string): string | null {
  return regle.startsWith(PREFIXE_ATTIRANCE) && regle.length > PREFIXE_ATTIRANCE.length ? regle.slice(PREFIXE_ATTIRANCE.length) : null;
}
