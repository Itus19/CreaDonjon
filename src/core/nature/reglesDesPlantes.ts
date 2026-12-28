import { parseFormula } from "../formula/parser";
import { poisonDuSrd, type Poison } from "../rules/afflictions";
import { zEffectPayload, type EffectPayload } from "../schemas/rule-blocks/effectVocabulary";
import type { Modifier } from "../schemas/rule-blocks/primitives";
import { alteration } from "./alterations";
import type { CleDAlteration } from "./clesDAlteration";

/**
 * V4-99 (ADR 0149 §6) — ce que fait une plante altérée. Règles maison de
 * l'auteur, dites dans le vocabulaire d'effets commun (V4-61) quand elles
 * posent un effet ou soignent, et par un poison du SRD quand elles
 * empoisonnent. `data/nature/` ne garde que le nom, le signe et la teinte ;
 * tous les nombres sont ici. La phrase que lit la personne qui joue est dans
 * `messages/` (`solo.nature.alterations`), et un test vérifie les durées.
 */
export interface RegleDePlante {
  /** Ce qu'une portion mangée, appliquée ou brûlée fait à qui s'en sert. */
  charge?: EffectPayload;
  /** Un poison du SRD, avalé. */
  poison?: string;
  /** Des niveaux d'Épuisement, le prix de la Liane-mère. */
  epuisement?: number;
  /** Une portion nourrit pour la journée. */
  nourrit?: true;
  /** Une portion tient lieu de toutes les matières d'un ouvrage fait avec l'un de ces outils, et en donne tant de fois la quantité. */
  ouvrage?: { outils: readonly string[]; doses: number };
}

/** Les matières qu'une portion remplace, au plus : de quoi faire une potion ou un poison basique, pas une armure de plates. */
export const MATIERES_D_UNE_PORTION_CP = 5000;

const HERBORISTE = ["herbalism-kit"] as const;

/** Un effet qui dure sur soi, sans concentration. */
function dure(cle: CleDAlteration, heures: number, modifiers: Modifier[]): EffectPayload {
  const nom = alteration(cle).name!;
  return zEffectPayload.parse({
    targets: { kind: "self" },
    effects: [{ action: "apply_effect", who: "self", effect: cle }],
    durable_effects: [{ id: cle, label: { fr: nom, en: nom }, conditions: [], modifiers, duration: heures < 1 ? { unit: "minute", amount: Math.round(heures * 60) } : { unit: "hour", amount: heures }, concentration: false, ends_on: [], token: null }],
  });
}

const soigne = (formule: string): EffectPayload => zEffectPayload.parse({ targets: { kind: "self" }, effects: [{ action: "heal", who: "self", amount: parseFormula(formule) }] });

export const REGLES_DES_PLANTES: Readonly<Record<CleDAlteration, RegleDePlante>> = {
  better_edible: { nourrit: true },
  // Deux doses de Potion de guérison soignent comme une Potion de guérison supérieure (SRD : 2d4 + 2, puis 4d4 + 4).
  better_medicinal: { ouvrage: { outils: HERBORISTE, doses: 2 } },
  // Le cran au-dessus du gabarit des plantes toxiques (« Sang d'assassin », DD 10).
  better_toxic: { poison: "torpor", ouvrage: { outils: ["poisoners-kit"], doses: 2 } },
  better_timber: { ouvrage: { outils: ["carpenters-tools", "woodcarvers-tools"], doses: 1 } },
  better_fiber: { ouvrage: { outils: ["weavers-tools", "leatherworkers-tools"], doses: 1 } },
  better_dye: { ouvrage: { outils: ["painters-supplies", "calligraphers-supplies", "weavers-tools"], doses: 1 } },
  better_aromatic: { ouvrage: { outils: ["alchemists-supplies", "cooks-utensils"], doses: 1 } },
  // Aucune règle ne suit la fatigue d'une monture : ce fourrage vaut son prix, dix fois celui de l'ordinaire.
  better_fodder: {},
  spoiled: { poison: "assassins-blood" },
  moon_tear: { charge: soigne("2d4 + 2"), ouvrage: { outils: HERBORISTE, doses: 3 } },
  bloodleaf: { charge: dure("bloodleaf", 24, [{ target: "death_save", op: "advantage" }]) },
  frostbloom: { charge: dure("frostbloom", 1, [{ target: "resist.fire", op: "add", value: 1 }]) },
  emberwort: { charge: dure("emberwort", 1, [{ target: "resist.cold", op: "add", value: 1 }]) },
  nightlight: { charge: dure("nightlight", 8, [{ target: "light.dim", op: "max", value: 3 }]) },
  drowsehollow: { poison: "essence-of-ether" },
  liars_herb: { charge: dure("liars_herb", 1, [{ target: "skill.insight", op: "advantage" }]) },
  echo_root: { charge: dure("echo_root", 1, [{ target: "skill.arcana", op: "advantage" }]) },
  hushleaf: { charge: dure("hushleaf", 1, [{ target: "skill.stealth", op: "advantage" }]) },
  breathweed: { charge: dure("breathweed", 1 / 6, [{ target: "breathe.water", op: "set", value: 1 }]) },
  iron_thorn: { ouvrage: { outils: ["smiths-tools", "woodcarvers-tools"], doses: 1 } },
  mother_vine: { charge: soigne("4d4 + 4"), epuisement: 1 },
};

/** Le poison de cette altération, au nom que voit le personnage. */
export function poisonDeLAlteration(cle: CleDAlteration, label: string): Poison | null {
  const p = REGLES_DES_PLANTES[cle].poison;
  const gabarit = p ? poisonDuSrd(p) : null;
  return gabarit ? { ...gabarit, nom: `Poison (${label.toLowerCase()})` } : null;
}
