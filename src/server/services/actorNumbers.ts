import "server-only";
import { deDuNiveauDeMoine } from "@/src/core/rules/moine";
import { grantingClassLevel } from "@/src/core/rules/sheet";
import { bonusDeMaitriseAuNiveau, niveauDeLaTechnique } from "@/src/core/rules/competences";
import { ABILITIES } from "@/src/core/rules/abilities";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { niveauDe } from "@/src/server/services/niveauDePersonnage";

/**
 * V3.1-160 — les nombres que lisent les formules d'une règle jouée par un
 * personnage : niveau, `class.level` (le niveau dans la classe qui accorde la
 * règle, V3.1-133), maîtrise, Vitesse (mètres), DD de sorts, modificateurs et sauvegardes.
 * Partagé par l'activation au clic et par les réactions.
 */
export function actorNumbersFor(ctx: Pick<CharacterActionContext, "characterData" | "sheet"> & Partial<Pick<CharacterActionContext, "competences">>, ruleKey: string): Record<string, number> {
  const sheet = ctx.sheet;
  const classesDuPerso = ctx.characterData.classes.flatMap((c) => (c.class.kind === "rule" ? [{ key: c.class.key, level: c.level }] : []));
  const source = sheet.features.find((f) => f.key === ruleKey)?.source ?? "";
  // V5-22 : une technique lit le niveau de classe que lui donne le palier de sa compétence.
  const technique = niveauDeLaTechnique(source);
  // V5-50 : ce qui ne vient pas d'une technique (un objet, un sort) lit le niveau auquel la personne se compare.
  const niveau = niveauDe({ characterData: ctx.characterData, competences: ctx.competences });
  const numbers: Record<string, number> = {
    level: technique ?? (ctx.competences ? niveau : ctx.characterData.classes.reduce((s, c) => s + c.level, 0)),
    "class.level": grantingClassLevel(source, classesDuPerso),
    proficiency: technique || ctx.competences ? bonusDeMaitriseAuNiveau(technique ?? niveau) : sheet.proficiencyBonus,
    // La Vitesse en mètres, celle du plan (Athlète accompli : la moitié après un critique).
    speed: feetToPlanMetres(sheet.speed.value),
    // V4-117 : le bonus d'attaque des sorts aussi (celui de l'effet `attack` d'un sort, et d'une créature convoquée).
    // V4-107 : et le modificateur de sa caractéristique d'incantation (Arme spirituelle : 1d8 + ce modificateur).
    ...(sheet.spellcasting
      ? { spell_save_dc: sheet.spellcasting.saveDc, spell_attack_bonus: sheet.spellcasting.attackBonus, spell_ability_mod: sheet.abilities[sheet.spellcasting.ability].mod }
      : {}),
    // V4-136 : le nombre d'emplacements de pacte (Rouerie magique : la moitié, arrondie au supérieur).
    ...(sheet.spellcasting?.pactSlots ? { "pact_slots.max": sheet.spellcasting.pactSlots.count } : {}),
    // V4-195 (Lueur d'espoir) : les soins qu'il reçoit valent leur maximum (lu par l'exécuteur, effet `heal`).
    ...(sheet.healing.receivedMax ? { "heal.received_max": 1 } : {}),
    // V4-197 (Chaos maîtrisé) : lu par la condition d'un double tirage (`roll_table.choice_if`) ; toujours posé, 0 sans l'aptitude.
    "table.choose_of_two": sheet.doubleTirageDeTable ? 1 : 0,
  };
  // V4-172 : le dé d'Arts martiaux du niveau de Moine, pour les formules (Métabolisme surnaturel, Déviation d'assaut).
  const moine = classesDuPerso.find((c) => c.key === "monk")?.level ?? 0;
  if (moine > 0) numbers.martial_arts_die = deDuNiveauDeMoine(moine);
  // V4-197 (dés de Supériorité) : le niveau dans chaque classe, pour une règle choisie hors de sa classe (une manœuvre).
  for (const c of classesDuPerso) numbers[`class.${c.key}.level`] = c.level;
  // V4-197 : les colonnes de progression atteintes (dé d'Énergie psionique, dés de Supériorité).
  for (const [k, v] of Object.entries(sheet.columns ?? {})) numbers[`column.${k}`] = v;
  for (const a of ABILITIES) {
    numbers[`ability.${a}`] = sheet.abilities[a].mod;
    numbers[`save.${a}`] = sheet.savingThrows[a].mod;
  }
  return numbers;
}
