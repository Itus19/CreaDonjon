import { bandTierFor, type BandTier } from "./bands";
import type { PersonalityIntimacy } from "../schemas/blocks/personality";

/**
 * V3.2-137 — ce que la facette `intimacy` dit au narrateur : une ligne de
 * penchants nommés, jamais les nombres (règle 8, specs/psyche-pnj.md §3).
 * Seuls les penchants hors de la bande neutre y entrent, chacun avec ce qu'il
 * change au récit (idée de l'auteur, 5 décembre : une personne habituée à la
 * nudité la décrit sans s'arrêter, une personne surprise se trouble).
 *
 * L'orientation n'est pas ici : elle a sa ligne à elle (`orientationText`).
 * Le garde-fou (réglage « Récit », âge adulte) est celui de l'appelant.
 *
 * Module PUR.
 */

type Axe = "nudity_seen" | "nudity_self" | "modesty" | "commitment";

/** L'ordre de la ligne : ce qui oriente le plus souvent une description d'abord. */
const AXES: readonly Axe[] = ["nudity_seen", "nudity_self", "modesty", "commitment"];

interface Pole {
  /** « Nudité des autres : surprise » ; vide pour un axe dont le mot suffit (« Pudeur »). */
  label: string;
  /** Ce que la narration en fait. */
  effet: string;
}

const POLES: Record<Axe, { neg: Pole; pos: Pole }> = {
  nudity_seen: {
    neg: { label: "Nudité des autres : surprise", effet: "devant une personne nue, le récit marque le trouble (regard qui se détourne, gêne, silence)" },
    pos: { label: "Nudité des autres : habitude", effet: "une personne nue est décrite sans s'y arrêter, comme un détail parmi d'autres" },
  },
  nudity_self: {
    neg: { label: "Sa propre nudité : gêne", effet: "se dévêtir devant d'autres lui coûte (hésitation, mains qui couvrent)" },
    pos: { label: "Sa propre nudité : aisance", effet: "se dévêtir devant d'autres ne lui pose aucun problème" },
  },
  modesty: {
    neg: { label: "Pudeur", effet: "parle peu du corps et du désir, les allusions crues l'embarrassent" },
    pos: { label: "Liberté", effet: "parle du corps et du désir sans détour, les allusions crues ne l'embarrassent pas" },
  },
  commitment: {
    neg: { label: "Engagement", effet: "cherche des liens durables, se méfie des aventures sans lendemain" },
    pos: { label: "Légèreté", effet: "préfère les liens légers, sans promesse" },
  },
};

/** L'intensité d'une bande non neutre, accordée au féminin des mots de `POLES` (surprise, habitude, gêne, aisance, pudeur, liberté…). */
const INTENSITE: Record<Exclude<BandTier, "neutral">, string> = {
  slight_neg: "légère",
  strong_neg: "nette",
  extreme_neg: "très forte",
  slight_pos: "légère",
  strong_pos: "nette",
  extreme_pos: "très forte",
};

export function intimacyNarration(intimacy: PersonalityIntimacy | null | undefined): string | null {
  if (!intimacy) return null;
  const parts = AXES.flatMap((axe) => {
    const tier = bandTierFor(intimacy[axe]);
    if (tier === "neutral") return [];
    const pole = tier.endsWith("_neg") ? POLES[axe].neg : POLES[axe].pos;
    return [`${pole.label} ${INTENSITE[tier]} (${pole.effet})`];
  });
  return parts.length > 0 ? parts.join(" ; ") : null;
}
