import { WRONG_KINDS } from "./wrongs";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { HOUSE_TEMPLATES } from "./gabaritsDeMaison";
import { DETTE_DU_PACTE } from "./gabaritsDePacte";
import { zIntrigueTemplate, type IntrigueTemplate, type IntrigueTemplateInput } from "./template";

/**
 * V4-236 — Les cinq gabarits de suite (specs/intrigues.md §18.3, ADR 0184).
 *
 * Un gabarit de suite ne se tire jamais au sort : il naît d'un tort
 * (`germerDUnTort`). Son instigateur est le porteur du tort, sa cible en est
 * l'auteur ; les autres rôles se distribuent comme d'habitude. Quand
 * l'auteur est inconnu, l'intrigue commence par une recherche (§14) et sa
 * cible reste vide jusqu'à ce qu'il soit trouvé.
 *
 * Les rôles d'instigateur et de cible n'ont pas de condition : le tort est le
 * lien. L'issue écrit à son tour un tort (une mort par l'état `dead`, les
 * autres par un effet `wrong`), qui fait le chapitre suivant.
 *
 * Écarts de la spec, assumés : `represailles` répond à toutes les natures
 * sauf la mort (une geôle, un serment rompu, une dépossession ordinaire
 * appellent aussi une riposte) ; `prix_du_sang` répond aussi à une
 * dépossession. Les libellés sont provisoires, comme ceux de la banque :
 * l'IA les habille à la naissance (V3.2-111).
 */

const porteur = (label: string) => ({ key: "instigateur", kind: "instigator" as const, label });
const auteur = (label: string) => ({ key: "cible", kind: "target" as const, label, playerEligible: true });

const SAUF_LA_MORT = WRONG_KINDS.filter((k) => k !== "death");

const RAW: IntrigueTemplateInput[] = [
  {
    key: "vengeance_de_sang",
    label: "La vengeance de sang",
    summary: "Un proche de la victime retrouve celui qui l'a tuée, et veut sa mort.",
    follows: { wrongs: ["death"], answer: "avenge" },
    roles: [
      porteur("Celle ou celui qui venge"),
      auteur("L'auteur du tort"),
      { key: "complice", kind: "accomplice", label: "Le bras loué", optional: true, conditions: [{ kind: "archetype", in: ["malfrat"] }] },
      { key: "temoin", kind: "witness", label: "Celui qui a vu les préparatifs", optional: true, playerEligible: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "pilier_de_bar", "journalier"] }] },
    ],
    stages: [
      { key: "renseigner", label: "On se renseigne", weeks: { min: 1, max: 2 }, clues: [{ key: "questions", label: "Quelqu'un pose des questions, avec insistance, sur un certain soir", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "epier", label: "On épie", weeks: { min: 1, max: 3 }, clues: [{ key: "silhouette", label: "Une silhouette qui revient chaque soir dans la même rue", on: { place: "street", of: "cible" }, difficulty: "medium" }] },
      { key: "armer", label: "On s'arme", weeks: { min: 1, max: 2 }, clues: [{ key: "lame", label: "Une lame achetée sans marchander", on: { place: "work", of: "instigateur" }, difficulty: "medium" }] },
      { key: "embuscade", label: "L'embuscade", weeks: { min: 1, max: 1 }, clues: [{ key: "guet", label: "Un guetteur posté au coin, qui fait mine de rien", on: { role: "temoin" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "dead" }, { kind: "regime", aggregate: "stability", delta: -2 }],
      failure: [{ kind: "wrong", wrong: "injury", victim: "instigateur", author: "cible", gravity: "marquant" }],
    },
  },
  {
    key: "represailles",
    label: "Les représailles",
    summary: "On rend le coup reçu : un bien détruit, un affront public.",
    follows: { wrongs: SAUF_LA_MORT, answer: "avenge" },
    roles: [
      porteur("Celle ou celui qui rend le coup"),
      auteur("L'auteur du tort"),
      { key: "complice", kind: "accomplice", label: "Celui qui prête la main", optional: true, conditions: [{ kind: "relation", types: ["friend_of", "serves", "sibling_of"], to: "instigateur", direction: "any" }] },
    ],
    stages: [
      { key: "ruminer", label: "On rumine", weeks: { min: 1, max: 3 }, clues: [{ key: "colere", label: "Une colère qu'on ne cache plus à la maison", on: { place: "home", of: "instigateur" }, difficulty: "easy" }] },
      { key: "preparer", label: "On prépare le coup", weeks: { min: 1, max: 2 }, clues: [{ key: "achat", label: "Un achat qui n'a rien à voir avec le métier de l'acheteur", on: { place: "market" }, difficulty: "medium" }] },
      { key: "coup", label: "Le coup", weeks: { min: 1, max: 1 }, clues: [{ key: "menace", label: "Une menace griffonnée, laissée en évidence", on: { place: "work", of: "cible" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "ruin", victim: "cible", author: "instigateur", gravity: "notable" }, { kind: "attitude", from: "cible", toward: "instigateur", affinity: -20, fear: 10 }],
      failure: [{ kind: "attitude", from: "cible", toward: "instigateur", affinity: -15 }],
    },
  },
  {
    key: "plainte_devant_la_justice",
    label: "La plainte",
    summary: "On porte l'affaire devant la justice de la ville.",
    follows: { wrongs: [...WRONG_KINDS], answer: "complain" },
    roles: [
      porteur("Le plaignant"),
      auteur("L'accusé"),
      { key: "temoin", kind: "witness", label: "Le témoin appelé", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: ["knows", "friend_of", "works_at"], to: "instigateur", direction: "any" }] },
    ],
    stages: [
      { key: "plainte", label: "La plainte est déposée", weeks: { min: 1, max: 2 }, clues: [{ key: "affiche", label: "Une convocation clouée à la porte du tribunal", on: { place: "street" }, difficulty: "easy" }] },
      { key: "temoins", label: "Les témoins sont entendus", weeks: { min: 1, max: 3 }, clues: [{ key: "rumeur_proces", label: "On ne parle que du procès à venir", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "jugement", label: "Le jugement", weeks: { min: 1, max: 1 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "imprisoned" }, { kind: "regime", aggregate: "legitimacy", delta: 2 }],
      failure: [{ kind: "wrong", wrong: "humiliation", victim: "instigateur", author: "cible" }, { kind: "regime", aggregate: "legitimacy", delta: -2 }],
    },
  },
  {
    key: "prix_du_sang",
    label: "Le prix du sang",
    summary: "On exige réparation : de l'argent, un aveu, le bien rendu.",
    follows: { wrongs: ["death", "injury", "theft", "ruin", "dispossession"], answer: "demand_redress" },
    roles: [porteur("Celle ou celui qui demande réparation"), auteur("Celui qui doit payer")],
    stages: [
      { key: "demande", label: "La demande est portée", weeks: { min: 1, max: 2 }, clues: [{ key: "visite", label: "Une visite qu'on n'attendait pas, et qui repart les mains vides", on: { place: "home", of: "cible" }, difficulty: "easy" }] },
      { key: "marchandage", label: "Le marchandage", weeks: { min: 1, max: 3 }, clues: [{ key: "intermediaire", label: "Un intermédiaire qui fait la navette entre deux maisons", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "paiement", label: "Le paiement, ou le refus", weeks: { min: 1, max: 1 } },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "instigateur", toward: "cible", affinity: 5, trust: 5 }, { kind: "regime", aggregate: "cohesion", delta: 1 }],
      failure: [{ kind: "attitude", from: "instigateur", toward: "cible", affinity: -20 }],
    },
  },
  {
    key: "chantage_du_temoin",
    label: "Le chantage du témoin",
    summary: "Celui qui a vu se tait, contre de l'argent, et en demande toujours plus.",
    follows: { wrongs: [...WRONG_KINDS], answer: "blackmail" },
    roles: [porteur("Le maître chanteur"), auteur("Celui qui paie pour qu'on se taise")],
    stages: [
      { key: "lettre", label: "La lettre", weeks: { min: 1, max: 2 }, clues: [{ key: "lettre_anonyme", label: "Une lettre sans signature, froissée puis gardée", on: { place: "home", of: "cible" }, difficulty: "medium" }] },
      { key: "premier_paiement", label: "Le premier paiement", weeks: { min: 1, max: 3 }, clues: [{ key: "bourse", label: "Une bourse qui change de mains au marché", on: { place: "market" }, difficulty: "hard" }] },
      { key: "exigence", label: "L'exigence qui monte", weeks: { min: 2, max: 4 }, clues: [{ key: "train_de_vie", label: "Un train de vie soudain au-dessus de ses moyens", on: { role: "instigateur" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "theft", victim: "cible", author: "instigateur" }],
      failure: [{ kind: "wrong", wrong: "injury", victim: "instigateur", author: "cible", gravity: "marquant" }],
    },
  },
];

/** Les gabarits de suite, validés au chargement. */
export const FOLLOW_UP_TEMPLATES: readonly IntrigueTemplate[] = RAW.map((t) => zIntrigueTemplate.parse(t));

/** Tous les gabarits, ceux qu'on tire au sort, ceux de suite, ceux de maison et la dette d'un pacte (V5-35) : c'est la liste où l'on cherche un gabarit par sa clé. */
export const ALL_INTRIGUE_TEMPLATES: readonly IntrigueTemplate[] = [...INTRIGUE_TEMPLATES, ...FOLLOW_UP_TEMPLATES, ...HOUSE_TEMPLATES, DETTE_DU_PACTE];

/** Le gabarit d'une clé, tiré au sort, de suite ou de maison. */
export function templateByKey(key: string): IntrigueTemplate | undefined {
  return ALL_INTRIGUE_TEMPLATES.find((t) => t.key === key);
}

/** Un gabarit dont l'issue tue (un état `dead` à la réussite) : seul un tort de mort, ou légendaire, peut l'ouvrir (§13.2). */
export function isLethalTemplate(t: IntrigueTemplate): boolean {
  return t.outcomes.success.some((e) => e.kind === "state" && e.state === "dead");
}
