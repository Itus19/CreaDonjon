import { attitudeDnd, type AttitudeDnd } from "../rules/influence";
import { psycheRevealedByInsight, type PsycheConvictions, type PsychePersonnalite } from "./psycheDecouverte";

/**
 * V5-40 — lire les pensées : ce que la cible pense de qui lance, et UNE chose
 * qu'elle garde pour elle (son aspiration la plus forte encore inconnue, sinon
 * ce qu'elle a de plus marqué). Le moteur choisit, jamais l'IA. Module PUR.
 */
export interface Pensees {
  attitude: AttitudeDnd;
  /** La facette apprise ; `null` : rien que le personnage ne sache déjà. */
  secret: string | null;
}

export function pensees(p: { axes: unknown; personality: PsychePersonnalite | null; worldview: PsycheConvictions | null; connues: ReadonlySet<string> }): Pensees {
  const brut = p.axes && typeof p.axes === "object" ? (p.axes as Record<string, unknown>).friendship_hostility : null;
  // Tout ce qu'une Perspicacité parfaite percevrait, dont on ne garde qu'une chose.
  const lisibles = psycheRevealedByInsight({ margin: 10, personality: p.personality, worldview: p.worldview, known: p.connues });
  return { attitude: attitudeDnd({ amitie: typeof brut === "number" ? brut : null }), secret: lisibles.find((f) => f.startsWith("aspiration:")) ?? lisibles[0] ?? null };
}
