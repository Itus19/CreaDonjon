import {
  ALIGNMENT_WORD_LABELS_FR,
  CONDITION_LABELS_FR,
  DAMAGE_QUALIFIER_LABELS_FR,
  DAMAGE_TYPE_LABELS_FR,
  LANGUAGE_LABELS_FR,
  SKILL_LABELS_FR,
} from "@/src/i18n/fr";
import type { Skill } from "@/src/core/rules/sheet";
import type { LanguageKey } from "@/src/core/rules/srdMapping";
import { ftToM } from "@/src/core/rules/encumbrance";

/*
 * Les libellés français d'une fiche de créature du SRD (V1-E4), sortis de
 * `blockContentRenderer.tsx` par V4-60 pour servir aussi à la fiche standard
 * (`lib/ui/ficheCreature.ts`). Aucun texte inventé : une valeur inconnue reste
 * telle que la source l'écrit.
 */

/**
 * `stat_block.damage_resistances`/`damage_vulnerabilities`/`damage_immunities`
 * (V1-E4 retour utilisateur) : chaque entree est soit un type de degats
 * simple ("lightning", deja couvert par `DAMAGE_TYPE_LABELS_FR`), soit une
 * phrase composee ("bludgeoning, piercing, and slashing from nonmagical
 * weapons", couverte par `DAMAGE_QUALIFIER_LABELS_FR` — les 7 variantes qui
 * existent dans le SRD 5.1). Le texte brut reste affiche si aucune des deux
 * tables ne correspond, plutot que d'inventer une traduction.
 */
export function damageQualifierLabel(raw: string): string {
  const lower = raw.toLowerCase();
  return DAMAGE_TYPE_LABELS_FR[lower] ?? DAMAGE_QUALIFIER_LABELS_FR[lower] ?? raw;
}

/** `stat_block.condition_immunities` (V1-E4 retour utilisateur) -> libelle FR, memes 15 conditions que la barre laterale "CONDITION". */
export function conditionLabel(raw: string): string {
  return CONDITION_LABELS_FR[raw] ?? raw;
}

/**
 * `stat_block.skills[].name` (V1-E4 retour utilisateur point 3) n'est pas
 * une cle `Skill` snake_case comme `background.skill_proficiencies` : c'est
 * le libelle anglais brut du SRD, prefixe "Skill: " inclus (verifie dans
 * data/srd/srd-2014.json — le champ `proficiency.name` porte litteralement
 * "Skill: Perception"). On retire ce prefixe puis on normalise vers la
 * meme forme snake_case que `SKILL_LABELS_FR` avant de chercher le libelle.
 */
export function monsterSkillLabel(raw: string): string {
  const stripped = raw.replace(/^Skill:\s*/i, "");
  const key = stripped.toLowerCase().replace(/\s+/g, "_") as Skill;
  return SKILL_LABELS_FR[key] ?? stripped;
}

/**
 * Convertit chaque occurrence "N ft." d'un texte en metres (V1-E4 retour
 * utilisateur point 4) — meme conversion que `quantityText` (`ftToM`),
 * etendue ici a des champs de texte libre (`speed`/`senses`/`languages` du
 * `stat_block`) plutot qu'a une `Quantity` structuree.
 */
export function metricizeFeet(text: string): string {
  return text.replace(/(\d+(?:\.\d+)?)\s*ft\.?/gi, (_, n: string) => `${ftToM(Number(n))} m`);
}

/**
 * `stat_block.languages` (V1-E4 retour utilisateur point 3) est un texte
 * libre du SRD ("Deep Speech, telepathy 120 ft."), jamais une liste de
 * `LanguageKey` structuree — impossible a traduire par une simple recherche
 * de cle. On remplace les noms de langue connus (memes 16 valeurs que
 * `LANGUAGE_LABELS_FR`) et "telepathy" par leur forme FR, puis on convertit
 * les distances. Toute prose non reconnue (rare, quelques monstres a
 * langage particulier) reste en anglais plutot que d'inventer une
 * traduction — CLAUDE.md, contenu jamais invente.
 */
const LANGUAGE_EN_TO_FR: [string, string][] = (Object.keys(LANGUAGE_LABELS_FR) as LanguageKey[])
  .map((key): [string, string] => [
    key
      .split("-")
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(" "),
    LANGUAGE_LABELS_FR[key],
  ])
  .sort((a, b) => b[0].length - a[0].length);

export function translateLanguagesText(text: string): string {
  let result = metricizeFeet(text);
  for (const [en, fr] of LANGUAGE_EN_TO_FR) {
    result = result.replace(new RegExp(`\\b${en}\\b`, "g"), fr);
  }
  return result.replace(/\btelepathy\b/gi, "télépathie");
}

/**
 * `stat_block.alignment` (V1-E4 retour utilisateur — badge "Alignement")
 * n'est pas non plus une valeur fermee : "lawful evil", "unaligned", mais
 * aussi "any non-good alignment" ou "neutral good (50%) or neutral evil
 * (50%)". Substitution mot a mot (`ALIGNMENT_WORD_LABELS_FR`) plutot qu'une
 * table de correspondance exacte — donne le meme resultat sur les neuf
 * alignements simples ("lawful evil" -> "loyal mauvais") et reste lisible
 * sur les formulations composees, sans jamais inventer de texte absent de
 * la source (CLAUDE.md).
 */
export function alignmentLabel(raw: string): string {
  return raw
    .split(/([\s-]+)/)
    .map((token) => ALIGNMENT_WORD_LABELS_FR[token.toLowerCase()] ?? token)
    .join("");
}

/**
 * Meme alignement, en lignes empilables dans le badge (V1-E4 retour
 * utilisateur : « tu peux superposer les deux caracteristiques d'alignement
 * comme tu l'as fait pour la vitesse ? ») — une ligne par mot separe par un
 * espace dans la source ("lawful evil" -> "loyal"/"mauvais" sur deux lignes),
 * chaque mot traduit via `alignmentLabel`. Un alignement a un seul mot
 * ("unaligned") reste sur une seule ligne.
 */
export function alignmentLines(raw: string): string[] {
  return raw.split(/\s+/).map((token) => alignmentLabel(token));
}


