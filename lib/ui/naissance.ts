import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { GameDate } from "@/src/core/calendar/types";
import { birthYearFromAge } from "@/src/core/calendar/age";
import { ageWithDeath } from "@/src/core/genealogy/lifeDates";

/**
 * Âge et naissance d'une fiche à la saisie (V3.1-48, ADR 0063, V3.2-181) :
 * logique pure des champs « Âge », « Année de naissance », « Jour » et
 * « Mois » de `BirthFields`. Chaque fonction rend le morceau de bloc à
 * écrire (`patchCharacter`), ou `null` quand la saisie ne s'écrit pas.
 *
 * L'âge se dérive de la naissance et de la date du jour du monde (règle 16) :
 * saisir l'âge écrit l'année, saisir l'année recalcule l'âge. Sans date du
 * jour réglée, rien ne relie les deux : l'âge saisi se garde dans l'ancien
 * champ `age`, l'année à part.
 */
export type PatchNaissance = Pick<Partial<CharacterBlockData>, "age" | "birth">;

function birthDate(year: number, month: number | null, day: number | null): GameDate {
  return { year, month, day, precision: month === null ? "year" : day === null ? "month" : "day", end: null, label: null };
}

/** Avec une date du jour, l'âge se dérive : l'ancien champ disparaît. Sans elle, il reste la seule trace de l'âge saisi. */
function ecrireNaissance(year: number, month: number | null, day: number | null, today: GameDate | null): PatchNaissance {
  return { birth: birthDate(year, month, day), ...(today ? { age: undefined } : {}) };
}

/** L'âge affiché : dérivé de la naissance (arrêté à la mort, V3.1-74), sinon l'ancien champ. */
export function ageAffiche(character: CharacterBlockData, today: GameDate | null): number | undefined {
  return (character.birth ? ageWithDeath(character.birth, today, character.death) : undefined) ?? character.age;
}

/** Saisie de l'âge (`undefined` = champ vidé). Un mois ou un jour jamais saisi n'est pas inventé : la naissance reste « en l'an … ». */
export function patchAge(character: CharacterBlockData, next: number | undefined, today: GameDate | null): PatchNaissance {
  if (!today) return { age: next };
  if (next === undefined) return { birth: undefined, age: undefined };
  const month = character.birth?.month ?? null;
  const day = month === null ? null : (character.birth?.day ?? null);
  return ecrireNaissance(birthYearFromAge(next, month, day, today), month, day, today);
}

/** Saisie de l'année de naissance, texte brut du champ. Une valeur non entière ne s'écrit pas. */
export function patchAnneeNaissance(character: CharacterBlockData, raw: string, today: GameDate | null): PatchNaissance | null {
  const texte = raw.trim();
  if (texte === "") return { birth: undefined };
  const n = Number(texte);
  if (!Number.isInteger(n)) return null;
  return ecrireNaissance(n, character.birth?.month ?? null, character.birth?.day ?? null, today);
}

/** Saisie du jour ou du mois : garde l'âge affiché, donc décale l'année si l'anniversaire passe de l'autre côté du jour présent. */
export function patchJourMois(character: CharacterBlockData, month: number | null, day: number | null, today: GameDate | null): PatchNaissance | null {
  const birth = character.birth;
  if (!birth) return null;
  const dayKept = month === null ? null : day;
  const age = ageAffiche(character, today);
  const year = today && age !== undefined ? birthYearFromAge(age, month, dayKept, today) : birth.year;
  return ecrireNaissance(year, month, dayKept, today);
}
