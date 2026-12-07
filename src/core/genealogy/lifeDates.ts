import { zGameDate } from "../schemas/calendar";
import { ageAt } from "../calendar/age";
import type { GameDate } from "../calendar/types";

/**
 * Naissance et mort d'une fiche (V3.1-74, ADR 0063), lues dans son bloc
 * `character`. Une fiche sans ce bloc, ou sans ces champs, n'a pas de dates :
 * rien n'est inventé. « Défunt » = `death` renseigné, jamais un booléen à part
 * (règle 16). Lecture tolérante : une date mal formée est ignorée seule.
 */
export interface LifeDates {
  birth?: GameDate;
  death?: GameDate;
}

export function lifeDatesFromCharacter(data: unknown): LifeDates {
  const raw = (data ?? {}) as { birth?: unknown; death?: unknown };
  const birth = zGameDate.safeParse(raw.birth);
  const death = zGameDate.safeParse(raw.death);
  return {
    ...(birth.success ? { birth: birth.data } : {}),
    ...(death.success ? { death: death.data } : {}),
  };
}

/** Âge affiché : à la mort pour un défunt, à la date du jour du monde sinon. Sans naissance, ou sans date de référence : aucun. */
export function ageWithDeath(birth: GameDate | undefined, today: GameDate | null, death: GameDate | undefined): number | undefined {
  if (!birth) return undefined;
  const reference = death ?? today;
  return reference ? ageAt(birth, reference) : undefined;
}

/**
 * V3.2-137 — l'âge d'une fiche pour les garde-fous du récit (sexualité,
 * orientation, intimité réservées aux adultes) : l'âge dérivé de la naissance
 * à la date du jour du monde (règle 16), sinon l'ancien champ `age` (fiches
 * d'avant V3.1-48, ou âge saisi sans date du jour réglée, V3.2-183). Sans
 * l'un ni l'autre : `null`, et le garde-fou se ferme.
 */
export function ageFromCharacter(data: unknown, today: GameDate | null): number | null {
  const { birth, death } = lifeDatesFromCharacter(data);
  const derived = ageWithDeath(birth, today, death);
  if (derived !== undefined) return derived;
  const legacy = (data as { age?: unknown } | null)?.age;
  return typeof legacy === "number" ? legacy : null;
}
