import { z } from "zod";
import { EMPTY_TURN_BUDGET, budgetForTurn } from "./turnBudget";
import type { TurnUsage } from "./rollWindow";

/**
 * V4-160 — corriger à la main en combat. Une correction écrit un chiffre et
 * ne joue aucune règle : ni concentration, ni réaction, ni déclencheur. Elle
 * va au journal marquée « à la main ». Ici, les fonctions pures : ce que
 * « rendre » remet dans le compte du tour, et la phrase du journal.
 */

/** Ce qu'on rend à une créature pendant son tour. */
export const RENDUS_AU_TOUR = ["action", "bonus", "reaction", "movement"] as const;
export type RenduAuTour = (typeof RENDUS_AU_TOUR)[number];

/** Une correction : un chiffre posé tel quel, ou un morceau du tour rendu. */
export const zCorrection = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hp"), value: z.number().int().min(0).max(9999) }).strict(),
  z.object({ kind: z.literal("temp_hp"), value: z.number().int().min(0).max(9999) }).strict(),
  z.object({ kind: z.literal("initiative"), value: z.number().int().min(-10).max(50) }).strict(),
  /** La CA de la ligne de combat : un PJ ne la stocke jamais sur sa fiche (règle 16), elle tombe avec le combat. */
  z.object({ kind: z.literal("ac"), value: z.number().int().min(0).max(40) }).strict(),
  z.object({ kind: z.literal("exhaustion"), value: z.number().int().min(0).max(6) }).strict(),
  z.object({ kind: z.literal("inspiration"), value: z.number().int().min(0).max(20) }).strict(),
  z.object({ kind: z.literal("restore"), what: z.enum(RENDUS_AU_TOUR) }).strict(),
]);
export type Correction = z.infer<typeof zCorrection>;

/**
 * Rendre un morceau du tour : l'action (et l'action Attaque rouverte),
 * l'action bonus, la réaction ou le mouvement. Jamais plus qu'un tour neuf :
 * ce qui n'était pas dépensé reste tel quel. Le reste du tour est gardé.
 */
export function rendreAuTour(usage: TurnUsage, quoi: RenduAuTour, ownStamp: string): TurnUsage {
  if (quoi === "reaction") return { ...usage, reaction_at: null };
  const budget = budgetForTurn(usage.budget, ownStamp);
  switch (quoi) {
    case "action":
      return { ...usage, budget: { ...budget, action: Math.max(budget.action, EMPTY_TURN_BUDGET.action), attacks: 0 } };
    case "bonus":
      // L'action bonus rendue rouvre aussi l'attaque en plus d'une arme Légère.
      return { ...usage, budget: { ...budget, bonus: Math.max(budget.bonus, EMPTY_TURN_BUDGET.bonus), lightAttack: budget.lightAttack === false ? true : budget.lightAttack } };
    case "movement":
      return { ...usage, budget: { ...budget, moved: 0 } };
  }
}

const NOMS: Record<Exclude<Correction["kind"], "restore">, string> = {
  hp: "PV",
  temp_hp: "PV temporaires",
  initiative: "initiative",
  ac: "CA",
  exhaustion: "épuisement",
  inspiration: "inspiration",
};

const RENDUS: Record<RenduAuTour, string> = {
  action: "son action",
  bonus: "son action bonus",
  reaction: "sa réaction",
  movement: "son mouvement",
};

/** La phrase du journal : « À la main : PV de Brunhild, 30 → 25. » */
export function decrireCorrection(nom: string, c: Correction, avant: number | null): string {
  if (c.kind === "restore") return `À la main : ${nom} retrouve ${RENDUS[c.what]}.`;
  const quoi = c.kind === "ac" ? `CA de ${nom} pour ce combat` : `${NOMS[c.kind]} de ${nom}`;
  return `À la main : ${quoi}, ${avant ?? "?"} → ${c.value}.`;
}
