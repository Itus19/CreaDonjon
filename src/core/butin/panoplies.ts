import { z } from "zod";
import donnees from "@/data/butin/panoplies.json";
import { resolveDeclaredModifiers } from "../rules/modificateursDeclares";
import type { EquippedItem } from "../rules/sheet";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { lirePropriete, zPropriete, type Propriete } from "./proprietes";
import { PANOPLIE_MAX, PANOPLIE_MIN, type PieceDePanoplie } from "./recette";

/**
 * V4-411 (specs/butin-procedural.md §12) — les panoplies : l'effet d'ensemble des objets d'un même ordre. Il grandit avec
 * le nombre de pièces portées et redescend quand on en ôte une : rien n'est gardé, tout se compte sur le sac (règle 16).
 * Fonctions PURES.
 */
const zBonus = z.array(zPropriete.extend({ purpose: z.string() }));
/** Le bonus d'ensemble, par ce pour quoi les pièces ont été faites. */
const BONUS: ReadonlyMap<string, Propriete> = new Map(zBonus.parse(donnees.bonuses).map(({ purpose, ...p }) => [purpose, p]));

export interface PanopliePortee {
  id: string;
  nom: string;
  taille: number;
  portees: number;
  /** Ce que donne chaque nombre de pièces, de deux à la panoplie complète. */
  paliers: { pieces: number; texte: string }[];
}

type Ligne = Pick<InventoryItem, "id" | "made" | "equipped" | "qty">;
/** Deux fois la même pièce ne compte pas double. */
const portees = (items: readonly Ligne[], id: string): number =>
  new Set(items.flatMap((i) => (i.equipped && i.qty > 0 && i.made?.set?.id === id ? [i.made.set.piece] : []))).size;

function paliersDe(s: PieceDePanoplie): PanopliePortee["paliers"] {
  const bonus = BONUS.get(s.purpose);
  return bonus ? Array.from({ length: s.size - PANOPLIE_MIN + 1 }, (_, k) => k + PANOPLIE_MIN).map((n) => ({ pieces: n, texte: lirePropriete(bonus, { tier: n }).texte })) : [];
}

/** La panoplie d'une pièce, et où l'on en est ; `null` : cette ligne n'en fait pas partie, ou on ne le sait pas. */
export function panoplieDeLaLigne(item: Ligne, sac: readonly Ligne[]): PanopliePortee | null {
  const s = item.made?.set;
  return s ? { id: s.id, nom: s.name, taille: s.size, portees: portees(sac, s.id), paliers: paliersDe(s) } : null;
}

/** Ce que les panoplies portées ajoutent à la fiche : un objet de plus chacune, dès la deuxième pièce. */
export function objetsDesPanoplies(items: readonly Ligne[]): EquippedItem[] {
  const vues = new Map(items.flatMap((i) => (i.equipped && i.made?.set ? [[i.made.set.id, i.made.set] as const] : [])));
  return [...vues.values()].flatMap((s) => {
    const n = Math.min(portees(items, s.id), s.size, PANOPLIE_MAX);
    const bonus = BONUS.get(s.purpose);
    if (n < PANOPLIE_MIN || !bonus) return [];
    return [{ key: `set:${s.id}`, label: s.name, equipped: true, modifiers: resolveDeclaredModifiers(lirePropriete(bonus, { tier: n }).effets.modifiers, `set:${s.id}`, s.name, 6) }];
  });
}
