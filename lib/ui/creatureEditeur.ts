import type { ActionEntry } from "@/src/core/schemas/rule-blocks";
import type { CreatureActionPlay } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import type { ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { sensesFromStatBlock } from "@/src/core/rules/perception";
import { blocsVersBrouillon, brouillonVersBlocs, cleDepuisLibelle, idLibre, type Brouillon, type BrouillonActivation } from "@/lib/ui/briquesRegle";

/**
 * V4-63, PR 6 — ce que les éditeurs des blocs d'une créature calculent sans
 * réseau : le type et son sous-type, le bonus de maîtrise d'après le FP, les
 * sens en mètres, l'identifiant d'une action neuve, et ce que fait une action
 * (cibles et effets de `play`) lu et réécrit par les briques des aptitudes.
 */

/** Les tailles du SRD, comme le bloc les stocke. */
export const TAILLES_CREATURE = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"] as const;

/** Les types du SRD, comme le bloc les stocke (« Dragon (Chromatic) » : le type, puis son sous-type entre parenthèses). */
export const TYPES_CREATURE = ["Aberration", "Beast", "Celestial", "Construct", "Dragon", "Elemental", "Fey", "Fiend", "Giant", "Humanoid", "Monstrosity", "Ooze", "Plant", "Undead"] as const;

/** Les facteurs de puissance du livre, une pastille chacun. */
export const FP_COURANTS = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)] as const;

export function fpEcrit(fp: number): string {
  return fp === 0.125 ? "1/8" : fp === 0.25 ? "1/4" : fp === 0.5 ? "1/2" : String(fp);
}

/** « Dragon (Chromatic) » → `{ type: "Dragon", sousType: "Chromatic" }`. Un type hors liste reste tel quel. */
export function typeEtSousType(texte: string): { type: string; sousType: string } {
  const m = /^\s*([^()]+?)\s*(?:\(([^)]*)\))?\s*$/.exec(texte);
  if (!m) return { type: texte.trim(), sousType: "" };
  const brut = m[1] ?? "";
  const connu = TYPES_CREATURE.find((t) => t.toLowerCase() === brut.toLowerCase());
  return { type: connu ?? brut, sousType: (m[2] ?? "").trim() };
}

export function typeEcrit(type: string, sousType: string): string {
  return sousType.trim() ? `${type} (${sousType.trim()})` : type;
}

/** Le bonus de maîtrise d'une créature d'après son FP : +2 jusqu'au FP 4, puis +1 tous les 4 FP. */
export function maitriseDuFp(fp: number): number {
  return 2 + Math.floor((Math.max(fp, 1) - 1) / 4);
}

export const SENS = ["darkvision", "blindsight", "tremorsense", "truesight"] as const;
export type Sens = (typeof SENS)[number];

/** Les sens du bloc en mètres (`sensesFromStatBlock`, « 60 ft. » ou « 18 m »), et la Perception passive. */
export function sensEnMetres(senses: Readonly<Record<string, string>> | undefined): { metres: Partial<Record<Sens, number>>; passive: number | null } {
  const lus = sensesFromStatBlock(senses);
  return { metres: lus.senses, passive: lus.passivePerception };
}

/**
 * Un sens réécrit en mètres (« 18 m », que relit `sensesFromStatBlock`) ; les
 * autres clés se gardent telles quelles. `undefined` : le sens s'enlève.
 */
export function avecSens(senses: Readonly<Record<string, string>> | undefined, sens: Sens | "passive_perception", valeur: number | undefined): Record<string, string> | undefined {
  const suivant: Record<string, string> = { ...(senses ?? {}) };
  if (valeur === undefined) delete suivant[sens];
  else suivant[sens] = sens === "passive_perception" ? String(valeur) : `${String(valeur).replace(".", ",")} m`;
  return Object.keys(suivant).length > 0 ? suivant : undefined;
}

/** L'identifiant d'une action ou d'un trait neuf, tiré de son nom, libre dans le bloc (une multiattaque le cite). */
export function idDEntree(nom: string, pris: Iterable<string>): string {
  const base = cleDepuisLibelle(nom) || "action";
  return idLibre(base.slice(0, 70), new Set(pris));
}

const ID = "action";

/** Ce que fait une action (`play.targets`, `play.effects`), lu comme une activation du brouillon d'aptitude. */
export function effetsDActionVersBrouillon(play: CreatureActionPlay | undefined): { brouillon: Brouillon; activation: BrouillonActivation } {
  const b = blocsVersBrouillon([
    {
      blockType: "activation",
      data: {
        activations: [{ id: ID, label: { fr: "Action" }, cost: { action: "action", resources: [] }, targets: play?.targets ?? { kind: "creature" }, effects: play?.effects ?? [], variants: null }],
        durable_effects: [],
      } satisfies ActivationBlockData,
    },
  ]);
  return { brouillon: b, activation: b.activations[0]! };
}

export type ResultatEffetsDAction = { ok: true; targets: CreatureActionPlay["targets"]; effects: CreatureActionPlay["effects"] } | { ok: false; erreurs: string[] };

/**
 * Les cibles et effets réécrits. Une action de créature n'a pas d'effet qui
 * dure (le moteur ne lit ni `durable_effects` ni variantes sur `play`) : une
 * brique qui en poserait un est refusée plutôt que perdue.
 */
export function brouillonVersEffetsDAction(brouillon: Brouillon, activation: BrouillonActivation, nomsEtats: Readonly<Record<string, string>>): ResultatEffetsDAction {
  if (activation.effets.length === 0) return { ok: true, targets: undefined, effects: undefined };
  const r = brouillonVersBlocs({ ...brouillon, activations: [{ ...activation, label: activation.label.trim() || "Action", variantes: [] }] }, nomsEtats);
  if (!r.ok) return r;
  const a = r.activation?.activations[0];
  if (!a) return { ok: true, targets: undefined, effects: undefined };
  if ((r.activation?.durable_effects ?? []).length > 0) return { ok: false, erreurs: ["Une action de créature ne pose pas encore d'effet qui dure : impose un état à la place."] };
  return { ok: true, targets: a.targets, effects: a.effects };
}

/** Une action neuve : un nom, son identifiant, et une action au sens du tour. */
export function actionNeuve(pris: Iterable<string>, legendaire: boolean): ActionEntry {
  const id = idDEntree(legendaire ? "action-legendaire" : "action", pris);
  return { id, name: "", description: "", play: { cost: legendaire ? "legendary" : "action" } };
}

/** `sleight_of_hand` → « Sleight of Hand », le nom que porte le bloc du SRD (relu par `competenceDuNom`). */
export function nomDeCompetence(cle: string): string {
  return cle
    .split("_")
    .map((m, i) => (i > 0 && m === "of" ? m : m.charAt(0).toUpperCase() + m.slice(1)))
    .join(" ");
}

/** Le modificateur d'une valeur de caractéristique. */
export function modificateur(valeur: number): number {
  return Math.floor((valeur - 10) / 2);
}

/** Une liste de mots (défenses, immunités) basculée sans tenir compte de la casse ; `undefined` quand elle est vide. */
export function basculerMot(liste: readonly string[] | undefined, mot: string): string[] | undefined {
  const l = liste ?? [];
  const deja = l.some((x) => x.toLowerCase() === mot.toLowerCase());
  const suivante = deja ? l.filter((x) => x.toLowerCase() !== mot.toLowerCase()) : [...l, mot];
  return suivante.length > 0 ? suivante : undefined;
}
