import type { TargetFilter } from "../schemas/rule-blocks/effectVocabulary";
import { cleDEtat } from "./etats";
import { TAILLES, type Taille } from "./lutte";

/**
 * V3.1-110 (ADR 0044) — la restriction de cible d'un effet : Charme-personne
 * ne vise qu'un humanoïde, et pas un humanoïde immunisé à Charmé. Vérifiée
 * AVANT toute demande de sauvegarde (V3.1-111) : un refus ne lance aucun dé.
 *
 * V4-107 (brique B3) — UNE fonction, `filtreDeCible`, lit le filtre fermé du
 * vocabulaire commun (`zTargetFilter`) pour toute fiche : l'activation d'une
 * aptitude (`planActivation`), le sort (`isValidTarget`, qui la rejoint), la
 * créature. S'y ajoute `exclureChoisies`, les créatures qu'on épargne d'une
 * zone (Façonneur de sorts, Sculpter les sorts).
 *
 * Fonction pure. Le profil de la cible est lu par l'appelant : type de
 * créature du bloc de stats (ou « humanoid » pour un PJ, toutes les espèces
 * jouables l'étant), immunités d'état du bloc de stats, taille, PV, états.
 */
export interface TargetRestriction extends TargetFilter {
  immune_conditions_block?: string[];
}

export interface TargetProfile {
  /** `null` : type inconnu (saisie libre du MJ). */
  creatureType: string | null;
  conditionImmunities: string[];
  /** V4-107 : absent ou `null` : inconnue. */
  size?: string | null;
  /** V4-107 : ses PV ; absent : inconnus. */
  hp?: { current: number; max: number } | null;
  /** V4-107 : a-t-elle une tête ? Absent ou `null` : on ne sait pas. */
  hasHead?: boolean | null;
  /** V4-107 : les états qu'elle porte ; absent : inconnus. */
  conditions?: readonly string[];
}

export type TargetRefusal =
  | "creature_type_not_allowed"
  | "creature_type_excluded"
  | "condition_immunity"
  /** V4-107 (B3) */
  | "size_too_large"
  | "not_wounded"
  /** V4-171 */
  | "not_bloodied"
  | "too_many_hp"
  | "no_head"
  | "condition_missing"
  /** V4-195 */
  | "condition_excluded";

export type TargetCheck = { ok: true } | { ok: false; reason: TargetRefusal; detail: string };

/** « Humanoid (goblinoid) » → « humanoid » : le premier mot, en minuscules. Vide → `null`. */
export function creatureTypeOf(raw: string): string | null {
  const first = raw.trim().split(/[\s(]+/)[0]?.toLowerCase() ?? "";
  return first === "" ? null : first;
}

const norm = (value: string) => value.trim().toLowerCase();

/** Les quatorze types du SRD, leur nom français (sans accent ni tiret) vers la clé anglaise. */
const TYPES_FR: Record<string, string> = {
  aberration: "aberration",
  bete: "beast",
  celeste: "celestial",
  artificiel: "construct",
  creature_artificielle: "construct",
  dragon: "dragon",
  elementaire: "elemental",
  fee: "fey",
  fielon: "fiend",
  geant: "giant",
  humanoide: "humanoid",
  monstruosite: "monstrosity",
  vase: "ooze",
  plante: "plant",
  mort_vivant: "undead",
};

/**
 * V4-180 — le type d'un bloc de stats, saisi en français ou en anglais
 * (« Humanoïde (gobelinoïde) », « Mort-vivant », « Beast »), en clé du SRD
 * (`humanoid`, `undead`, `beast`) ; vide : `null`.
 */
export function typeDeCreatureSrd(raw: string): string | null {
  const t = raw.trim().toLowerCase().split("(")[0]!.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, "_");
  if (t === "") return null;
  return TYPES_FR[t] ?? t.split("_")[0]!;
}

/** V4-95 : les sous-types du SRD qu'une règle vise par leur nom (l'Armure démoniaque contre les démons), français vers clé. */
const SOUS_TYPES_FR: Record<string, string> = { demon: "demon", demons: "demon", diable: "devil", diables: "devil", devil: "devil" };

/**
 * V4-95 — le type d'un bloc de stats ET ses sous-types entre parenthèses (« Fiélon (démon) » → `fiend`, `demon`),
 * en clés du SRD ; un sous-type que rien ne vise garde son mot. Vide : aucune.
 */
export function etiquettesDeCreature(raw: string): string[] {
  const type = typeDeCreatureSrd(raw);
  if (!type) return [];
  const entre = /\(([^)]+)\)/.exec(raw)?.[1] ?? "";
  const sous = entre
    .split(/[,;/]/)
    .map((m) => m.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, "_"))
    .filter((m) => m !== "")
    .map((m) => SOUS_TYPES_FR[m] ?? m);
  return [...new Set([type, ...sous])];
}

const estTaille = (t: string): t is Taille => (TAILLES as readonly string[]).includes(t);

/**
 * V4-107 (B3) — la cible passe-t-elle le filtre ? Un fait inconnu (type, taille,
 * PV, tête, états) ne refuse jamais : on ne refuse pas sans savoir, la table
 * tranche. Une immunité connue à un état que l'effet impose refuse toujours.
 */
export function filtreDeCible(filtre: TargetRestriction, target: TargetProfile): TargetCheck {
  const type = target.creatureType === null ? null : norm(target.creatureType);

  if (type !== null && filtre.creature_types && filtre.creature_types.length > 0) {
    if (!filtre.creature_types.map(norm).includes(type)) return { ok: false, reason: "creature_type_not_allowed", detail: type };
  }
  if (type !== null && filtre.exclude_creature_types?.map(norm).includes(type)) {
    return { ok: false, reason: "creature_type_excluded", detail: type };
  }
  const immunities = target.conditionImmunities.map(norm);
  const blocked = filtre.immune_conditions_block?.map(norm).find((condition) => immunities.includes(condition));
  if (blocked) return { ok: false, reason: "condition_immunity", detail: blocked };

  const taille = target.size ? norm(target.size) : null;
  if (filtre.max_size && taille !== null && estTaille(taille) && TAILLES.indexOf(taille) > TAILLES.indexOf(filtre.max_size)) {
    return { ok: false, reason: "size_too_large", detail: taille };
  }
  if (filtre.wounded && target.hp && target.hp.current >= target.hp.max) return { ok: false, reason: "not_wounded", detail: `${target.hp.current}/${target.hp.max}` };
  if (filtre.bloodied && target.hp && target.hp.current > Math.floor(target.hp.max / 2)) return { ok: false, reason: "not_bloodied", detail: `${target.hp.current}/${target.hp.max}` };
  if (filtre.hp_at_most !== undefined && target.hp && target.hp.current > filtre.hp_at_most) return { ok: false, reason: "too_many_hp", detail: `${target.hp.current}` };
  if (filtre.has_head && target.hasHead === false) return { ok: false, reason: "no_head", detail: "" };
  if (filtre.conditions && target.conditions) {
    const portes = target.conditions.map(cleDEtat);
    if (!filtre.conditions.some((c) => portes.includes(cleDEtat(c)))) return { ok: false, reason: "condition_missing", detail: filtre.conditions.join(", ") };
  }
  if (filtre.exclude_conditions && target.conditions) {
    const exclu = etatExclu(filtre.exclude_conditions, target.conditions);
    if (exclu) return { ok: false, reason: "condition_excluded", detail: exclu };
  }
  return { ok: true };
}

function etatExclu(exclus: readonly string[], portes: readonly string[]): string | null {
  const cles = portes.map(cleDEtat);
  return exclus.map(cleDEtat).find((c) => cles.includes(c)) ?? null;
}

/**
 * V4-195 (Motif hypnotique) — la créature porte-t-elle un état que le filtre exclut ?
 * Pour l'appelant qui connaît les états d'une ligne sans en bâtir le profil (une zone en solo, le choix d'un PNJ).
 */
export function exclueParSesEtats(filtre: TargetFilter | null | undefined, etats: readonly string[]): boolean {
  return filtre?.exclude_conditions ? etatExclu(filtre.exclude_conditions, etats) !== null : false;
}

/** V3.1-110 : la restriction d'un sort (`mechanics.target`) ; depuis V4-107, le filtre commun. */
export function isValidTarget(effect: { target?: TargetRestriction }, target: TargetProfile): TargetCheck {
  return effect.target ? filtreDeCible(effect.target, target) : { ok: true };
}

/**
 * V4-107 (B3) — les créatures qu'on épargne d'une zone : au plus `max` parmi
 * celles choisies, et seulement celles qui sont dans la zone, dans l'ordre du
 * choix, sans doublon (Façonneur de sorts : 1 + le niveau du sort).
 */
export function exclureChoisies(dansLaZone: readonly string[], choisies: readonly string[], max: number): { gardees: string[]; epargnees: string[] } {
  const epargnees = [...new Set(choisies)].filter((id) => dansLaZone.includes(id)).slice(0, Math.max(0, max));
  return { gardees: dansLaZone.filter((id) => !epargnees.includes(id)), epargnees };
}
