import type { NatureMagique } from "../schemas/rule-blocks/magicBlocks";
import type { CatalogueDeCompetences } from "./competences";
import { CLES_DE_POUVOIR, ETATS_MAGIQUES, VERBES, type CleDePouvoir, type EtatMagique } from "./pouvoirsMagiques";

/** Des éléments et des intentions inventés pour les tests (V5-31) : les vrais sont des données du ruleset de l'auteur. */
const nature = (damage: NatureMagique["damage"], save: NatureMagique["save"], opens: CleDePouvoir[], conditions: EtatMagique[] = []): NatureMagique => ({ damage, save, opens, conditions });
export const ETAT_D_ESSAI: EtatMagique = "blinded";
export const MAGIE_D_ESSAI: CatalogueDeCompetences = [
  { key: "c-puits", name: "Puits d'essai", family: "puits", roles: ["channeling"], magic: { kind: "well", backlash: { action: "roll_table", label: "Contrecoup", die: 2, entries: [{ from: 1, to: 1, label: "Rien", effects: [] }, { from: 2, to: 2, label: "Choc", effects: [{ action: "deal_damage", who: "self", amount: { op: "dice", count: { op: "ref", name: "overcast" }, faces: 6 }, damage_type: "force" }] }] } } },
  ...VERBES.map((verb) => ({ key: `i-${verb}`, name: verb, family: "intentions", magic: { kind: "intention" as const, verb } })),
  { key: "e-feu", name: "Feu d'essai", family: "elements", magic: { kind: "element", ...nature(["fire"], "reflexes", ["damage", "light"]), mixes: [{ with: "e-eau", key: "vapeur", name: "Vapeur", ...nature(["fire"], "vigor", ["damage", "unseen"]) }] } },
  { key: "e-eau", name: "Eau d'essai", family: "elements", magic: { kind: "element", ...nature(["cold"], "vigor", ["damage", "heal"]) } },
  { key: "e-tout", name: "Tout d'essai", family: "elements", magic: { kind: "element", ...nature(["force"], "will", [...CLES_DE_POUVOIR], [...ETATS_MAGIQUES]) } },
];

/** Les sorts de référence de la spécification (§7.2) : leur composition et ce qu'elle doit coûter. */
export const SORTS_DE_REFERENCE: readonly { nom: string; cout: number; composition: Record<string, unknown> }[] = [
  { nom: "Boule de feu", cout: 5, composition: { intention: "i-harm", elements: ["e-feu"], pouvoir: "damage", tranches: 4, zone: { forme: "sphere", taille: 6 } } },
  { nom: "Trait de feu", cout: 2, composition: { intention: "i-harm", elements: ["e-feu"], pouvoir: "damage", tranches: 2, jet: "attack" } },
  { nom: "Vague qui repousse", cout: 2, composition: { intention: "i-harm", elements: ["e-tout"], pouvoir: "damage", tranches: 1, metres: 3, zone: { forme: "cone", taille: 5 } } },
  { nom: "Soins", cout: 2, composition: { intention: "i-heal", elements: ["e-eau"], pouvoir: "heal", tranches: 3, cible: "touch" } },
  { nom: "Bouclier", cout: 2, composition: { intention: "i-protect", elements: ["e-tout"], pouvoir: "shield", duree: "minute" } },
  { nom: "Armure magique", cout: 3, composition: { intention: "i-protect", elements: ["e-tout"], pouvoir: "armor", duree: "hour" } },
  { nom: "Cécité", cout: 4, composition: { intention: "i-hinder", elements: ["e-tout"], pouvoir: "hinder", etat: "blinded", duree: "minute" } },
  { nom: "Paralysie", cout: 8, composition: { intention: "i-hinder", elements: ["e-tout"], pouvoir: "hinder", etat: "paralyzed", duree: "minute" } },
  { nom: "Saut dans la brume", cout: 3, composition: { intention: "i-move", elements: ["e-tout"], pouvoir: "blink", vitesse: "bonus_action" } },
  { nom: "Bénédiction", cout: 4, composition: { intention: "i-strengthen", elements: ["e-tout"], pouvoir: "bless", cible: 3, duree: "minute" } },
  { nom: "Hâte", cout: 4, composition: { intention: "i-strengthen", elements: ["e-tout"], pouvoir: "haste", duree: "minute" } },
  { nom: "Invisibilité", cout: 4, composition: { intention: "i-deceive", elements: ["e-tout"], pouvoir: "unseen", cible: "touch", duree: "hour" } },
  { nom: "Détection de la magie", cout: 1, composition: { intention: "i-perceive", elements: ["e-tout"], pouvoir: "sense_magic" } },
  { nom: "Dissipation", cout: 5, composition: { intention: "i-undo", elements: ["e-tout"], pouvoir: "dispel", niveau: 3 } },
];
