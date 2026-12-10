/**
 * V4-58 — Un lignage est une fiche à part, sous son espèce (Gab, 10 décembre
 * 2026). Avant, un personnage choisissait son lignage dans un choix du trait
 * d'espèce (`elven-lineage.lineage = drow`) ; désormais son espèce EST la fiche
 * de lignage (`elven-lineage-drow`), et la caractéristique d'incantation de
 * ses sorts se choisit sur cette fiche (`elven-lineage-drow.ability`).
 *
 * `convertirLignage` réécrit un bloc `character` de l'ancienne forme vers la
 * nouvelle : pur, pour être testé et rejoué par le script de conversion.
 */

/** Trait qui portait le choix, identifiant du choix, et fiche de lignage par option. */
const ANCIENS_CHOIX: readonly { trait: string; choix: string; fiches: Record<string, string> }[] = [
  {
    trait: "elven-lineage",
    choix: "lineage",
    fiches: { drow: "elven-lineage-drow", "wood-elf": "elven-lineage-wood-elf", "high-elf": "elven-lineage-high-elf" },
  },
  {
    trait: "gnomish-lineage",
    choix: "lineage",
    fiches: { "forest-gnome": "gnomish-lineage-forest-gnome", "rock-gnome": "gnomish-lineage-rock-gnome" },
  },
  {
    trait: "fiendish-legacy",
    choix: "legacy",
    fiches: { abyssal: "fiendish-legacy-abyssal", chthonic: "fiendish-legacy-chthonic", infernal: "fiendish-legacy-infernal" },
  },
  {
    trait: "giant-ancestry",
    choix: "ancestry",
    fiches: {
      cloud: "giant-ancestry-clouds-jaunt",
      fire: "giant-ancestry-fires-burn",
      frost: "giant-ancestry-frosts-chill",
      hill: "giant-ancestry-hills-tumble",
      stone: "giant-ancestry-stones-endurance",
      storm: "giant-ancestry-storms-thunder",
    },
  },
];

export type ConversionDeLignage =
  | { kind: "inchange" }
  | { kind: "converti"; data: Record<string, unknown>; avant: string | null; apres: string }
  | { kind: "refus"; raison: string };

const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const premier = (v: unknown): string | undefined => (Array.isArray(v) && typeof v[0] === "string" ? v[0] : undefined);

export function convertirLignage(data: unknown): ConversionDeLignage {
  if (!estObjet(data)) return { kind: "inchange" };
  const choices = estObjet(data.choices) ? data.choices : {};
  const species = estObjet(data.species) && typeof data.species.key === "string" ? data.species.key : null;

  for (const ancien of ANCIENS_CHOIX) {
    const cleChoix = `${ancien.trait}.${ancien.choix}`;
    const cleCarac = `${ancien.trait}.ability`;
    const option = premier(choices[cleChoix]);
    const fichesDuTrait = Object.values(ancien.fiches);
    // L'espèce désigne déjà la fiche de lignage (choisie dans l'assistant) : seule la caractéristique change de clé.
    const fiche = option !== undefined ? ancien.fiches[option] : species && fichesDuTrait.includes(species) ? species : undefined;
    if (option !== undefined && fiche === undefined) return { kind: "refus", raison: `option inconnue ${cleChoix} = ${option}` };
    if (fiche === undefined) continue;
    if (option !== undefined && species && fichesDuTrait.includes(species) && species !== fiche) {
      return { kind: "refus", raison: `l'espèce ${species} contredit ${cleChoix} = ${option}` };
    }
    if (!(cleChoix in choices) && !(cleCarac in choices) && species === fiche) continue;

    const nouveaux: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(choices)) {
      if (k === cleChoix) continue;
      if (k === cleCarac) nouveaux[`${fiche}.ability`] = v;
      else nouveaux[k] = v;
    }
    return { kind: "converti", data: { ...data, species: { kind: "rule", key: fiche }, choices: nouveaux }, avant: species, apres: fiche };
  }
  return { kind: "inchange" };
}
