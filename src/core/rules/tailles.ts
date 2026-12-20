import { normalizeForMatching } from "../linker/normalize";

/**
 * Les six tailles de créature, de la plus petite à la plus grande (SRD 5.2.1).
 * Sorties de `lutte.ts` (V4-58) pour que la fiche (`sheet.ts`) lise la taille
 * d'un personnage sans dépendre du module de lutte.
 */
export const TAILLES = ["tiny", "small", "medium", "large", "huge", "gargantuan"] as const;
export type Taille = (typeof TAILLES)[number];

/** V4-184 : le nom français d'une taille, pour le journal (« Grande »). */
export const TAILLES_FR: Record<Taille, string> = { tiny: "Très petite", small: "Petite", medium: "Moyenne", large: "Grande", huge: "Très grande", gargantuan: "Gargantuesque" };

/** La taille d'un personnage dont la fiche ne la dit pas : Moyenne (les espèces du SRD sont Petites ou Moyennes). */
export const TAILLE_PJ_PAR_DEFAUT: Taille = "medium";

const MOTS_DE_TAILLE: readonly [RegExp, Taille][] = [
  [/\b(tiny|tres petite?|tp)\b/, "tiny"],
  [/\b(gargantuan|gargantuesque|gig)\b/, "gargantuan"],
  [/\b(huge|tres grande?|tg)\b/, "huge"],
  [/\b(small|petite?|p)\b/, "small"],
  [/\b(medium|moyenne?|m)\b/, "medium"],
  [/\b(large|grande?|g)\b/, "large"],
];

/** La taille lue sur une fiche (« Medium », « Très petite », « TG », « Medium or Small » : la première nommée). */
export function tailleDe(texte: string | null | undefined): Taille | null {
  if (!texte) return null;
  const t = normalizeForMatching(texte);
  let mieux: { taille: Taille; i: number } | null = null;
  for (const [re, taille] of MOTS_DE_TAILLE) {
    const m = re.exec(t);
    if (m && (!mieux || m.index < mieux.i)) mieux = { taille, i: m.index };
  }
  return mieux?.taille ?? null;
}

