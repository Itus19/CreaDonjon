import { SKILLS, SKILL_ABILITIES, type Ability } from "./abilities";
import { facteurDePoids } from "../butin/objetAssemble";
import type { Modifier } from "./sheet";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { EncumbranceRules } from "../schemas/rule-blocks/characterRules";

/**
 * Charge d'un personnage (V3.1-115) : les seuils viennent des règles de
 * personnage du ruleset (`character_rules.encumbrance`), jamais d'une
 * constante. En livres, unité native du SRD (l'écran convertit en kg).
 *
 * Capacité = FOR × `capacity_per_strength_lb`. Chaque palier s'applique
 * « en excès de » FOR × `above_per_strength_lb` (strictement) : le premier
 * rend « encombré », les suivants « lourdement encombré ». Règle 2024 : aucun
 * palier. Variante de 2014 : × 5 (vitesse −10) et × 10 (vitesse −20,
 * désavantage aux jets de FOR, DEX, CON).
 */
export type EncumbranceTier = "none" | "encumbered" | "heavily_encumbered";

export interface EncumbranceResult {
  carried: number;
  capacity: number;
  tier: EncumbranceTier;
  speedPenalty: number;
  disadvantageAbilities: readonly Ability[];
}

export function computeEncumbrance(strScore: number, carried: number, rules: EncumbranceRules, forceDesPorteurs = 0): EncumbranceResult {
  // V4-97 : des porteurs à gages prennent leur part, jusqu'à leur propre capacité (leur Force × le même facteur).
  const aide = Math.max(0, forceDesPorteurs) * rules.capacity_per_strength_lb;
  const capacity = strScore * rules.capacity_per_strength_lb + aide;
  const surSoi = Math.max(0, carried - aide);
  const tiers = [...rules.tiers].sort((a, b) => a.above_per_strength_lb - b.above_per_strength_lb);
  let reached = -1;
  tiers.forEach((tier, index) => {
    if (surSoi > strScore * tier.above_per_strength_lb) reached = index;
  });
  if (reached < 0) return { carried, capacity, tier: "none", speedPenalty: 0, disadvantageAbilities: [] };
  const tier = tiers[reached];
  return {
    carried,
    capacity,
    tier: reached === 0 ? "encumbered" : "heavily_encumbered",
    speedPenalty: tier.speed_penalty_ft,
    disadvantageAbilities: tier.disadvantage,
  };
}

/**
 * Traduit un `EncumbranceResult` en modificateurs (couche 6, meme couche que
 * l'armure — l'encombrement est une consequence de l'equipement porte) :
 * penalite de vitesse, et desavantage sur les sauvegardes et competences
 * gouvernees par une caracteristique en `disadvantageAbilities`.
 */
export function encumbranceModifiers(result: EncumbranceResult, source: string, label: string): Modifier[] {
  const modifiers: Modifier[] = [];
  if (result.speedPenalty > 0) {
    modifiers.push({ target: "speed", op: "add", value: -result.speedPenalty, layer: 6, source, label });
  }
  for (const ability of result.disadvantageAbilities) {
    modifiers.push({ target: `save.${ability}`, op: "disadvantage", layer: 6, source, label });
    // V3.1-46 : le jet de caractéristique lui-même (les compétences le lisent aussi).
    modifiers.push({ target: `check.${ability}`, op: "disadvantage", layer: 6, source, label });
  }
  for (const skill of SKILLS) {
    if (result.disadvantageAbilities.includes(SKILL_ABILITIES[skill])) {
      modifiers.push({ target: `skill.${skill}`, op: "disadvantage", layer: 6, source, label });
    }
  }
  return modifiers;
}

const LB_TO_KG = 0.45359237;

/**
 * Conversion d'affichage uniquement (UI, unite kg demandee par l'utilisateur)
 * — le calcul interne (`computeEncumbrance`) reste en livres, unite native
 * de la formule SRD (FOR x 15) : convertir les seuils eux-memes en kg
 * n'aurait rien change au resultat, mais aurait introduit un risque
 * d'arrondi dans le moteur pour aucun benefice. Arrondi a une decimale.
 */
export function lbToKg(lb: number): number {
  return Math.round(lb * LB_TO_KG * 10) / 10;
}

/**
 * Inverse de `lbToKg` — l'AUTEUR (formulaire de creation d'arme maison,
 * V2, retour utilisateur : "le poids dans les armes maison est en livres,
 * il faut que ce soit en kg") saisit un poids en kg, comme partout ailleurs
 * dans l'interface ; la donnee stockee reste en livres (meme raison que
 * `lbToKg` : unite native SRD, coherence avec `totalCarriedWeight` qui
 * somme des poids d'armes SRD et maison sans jamais convertir).
 */
export function kgToLb(kg: number): number {
  return Math.round((kg / LB_TO_KG) * 100) / 100;
}

const FT_TO_M = 0.3048;

/**
 * Meme principe que `lbToKg` (conversion d'affichage uniquement, V1-D7 sur
 * retour utilisateur : "il faudrait que les poids soient en kilogramme...
 * pareil pour les mesures de distances"). La portee d'une arme
 * (`weapon.range`, zQuantity) reste stockee en pieds (unite native du SRD) ;
 * seul l'affichage passe en metres. Arrondi a une decimale.
 */
export function ftToM(ft: number): number {
  return Math.round(ft * FT_TO_M * 10) / 10;
}

/** Inverse de `ftToM`, meme raison que `kgToLb` — saisie en metres (portee d'arme maison), stockage en pieds. */
export function mToFt(m: number): number {
  return Math.round((m / FT_TO_M) * 10) / 10;
}

/**
 * Poids total porte : pour un objet de reference de regle, le poids vient
 * de `weightByKey` (resolu cote serveur/client depuis la fiche de regle,
 * `parseItemWeight`) ; pour un objet en ligne, son propre champ `weight`.
 * 0 si non resolu ou non renseigne — jamais une erreur, jamais une
 * estimation devinee.
 */
export function totalCarriedWeight(items: readonly InventoryItem[], weightByKey: Record<string, number | null>): number {
  let total = 0;
  for (const item of items) {
    const ref = (item as { ref?: { kind: "rule"; key: string } }).ref;
    const unitWeight = ref ? (weightByKey[ref.key] ?? 0) : ((item as { weight?: { value: number } }).weight?.value ?? 0);
    total += unitWeight * item.qty * facteurDePoids(item);
  }
  return total;
}

/**
 * V4-116 (brique G1, « contenir ») — la cible de modificateur d'un objet qui
 * contient sans que son contenu pèse (Sac sans fond : 500 lb) : `set`, en
 * livres, `when.this_item`. Lue ici seulement.
 */
export const CIBLE_CONTENANCE = "contain.lb";

/** La contenance (lb) qu'une liste de modificateurs donne à l'objet ; `null` : il ne contient pas ainsi. */
export function contenanceDesModificateurs(mods: readonly { target: string; op?: string; value?: unknown }[]): number | null {
  const m = mods.find((x) => x.target === CIBLE_CONTENANCE && x.op === "set" && typeof x.value === "number" && x.value > 0);
  return m ? (m.value as number) : null;
}

/**
 * V4-196 — les contenances du sac, par identifiant d'objet : la fiche magique
 * posée sur la ligne (`magic`) ou sa référence de règle porte-t-elle un
 * `contain.lb` (Sac sans fond) ? Lu par le serveur (`characterActions`) et
 * par la fiche (charge et onglet Sac), au même endroit.
 */
export function contenancesDuSac(items: readonly InventoryItem[], modificateursParCle: Readonly<Record<string, { modifiers: readonly { target: string; op?: string; value?: unknown }[] } | null | undefined>>): Record<string, number> {
  const contenances: Record<string, number> = {};
  for (const item of items) {
    const ref = (item as { ref?: { kind: string; key?: string } }).ref;
    const cle = item.magic?.kind === "rule" ? item.magic.key : ref?.kind === "rule" && ref.key ? ref.key : null;
    const contenance = cle ? contenanceDesModificateurs(modificateursParCle[cle]?.modifiers ?? []) : null;
    if (contenance !== null) contenances[item.id] = contenance;
  }
  return contenances;
}

/**
 * Le poids porté quand certains objets contiennent sans que leur contenu pèse
 * (V4-116) : un contenant (`containers`) dont l'`id` est celui d'un objet du
 * sac doté d'une contenance (`contenanceParObjet`, lb) garde son poids propre
 * (le sac : 15 lb), et ce qu'il contient ne compte pas, tant que le total
 * reste dans la contenance. Au-delà, le SRD dit le sac détruit : le contenu
 * compte alors en entier, et le contenant est rendu dans `surcharges` pour que
 * l'appelant le dise.
 */
export function poidsPorteAvecContenants(
  items: readonly InventoryItem[],
  weightByKey: Record<string, number | null>,
  containers: readonly { id: string; contains: readonly string[] }[],
  contenanceParObjet: Readonly<Record<string, number>>
): { total: number; surcharges: string[] } {
  const poidsDe = (item: InventoryItem) => {
    const ref = (item as { ref?: { kind: "rule"; key: string } }).ref;
    return (ref ? (weightByKey[ref.key] ?? 0) : ((item as { weight?: { value: number } }).weight?.value ?? 0)) * item.qty * facteurDePoids(item);
  };
  const parId = new Map(items.map((i) => [i.id, i]));
  const sansPoids = new Set<string>();
  const surcharges: string[] = [];
  for (const c of containers) {
    const contenance = contenanceParObjet[c.id];
    if (contenance === undefined || !parId.has(c.id)) continue;
    const dedans = c.contains.filter((id) => id !== c.id && parId.has(id));
    const poids = dedans.reduce((s, id) => s + poidsDe(parId.get(id)!), 0);
    if (poids > contenance) {
      surcharges.push(c.id);
      continue;
    }
    for (const id of dedans) sansPoids.add(id);
  }
  const total = items.filter((i) => !sansPoids.has(i.id)).reduce((s, i) => s + poidsDe(i), 0);
  return { total, surcharges };
}
