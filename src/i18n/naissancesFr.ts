import type { Foyer, Proche } from "@/src/core/family/family";
import type { FaconDeNaitre } from "@/src/core/worldgen/longevite";

/** V4-387 (`specs/societes.md` §4.6 bis) — les enfants d'un foyer, dits en mots. */

export const FACON_DE_NAITRE_FR: Readonly<Record<FaconDeNaitre, string>> = {
  twins: "Jumeaux fréquents",
  season: "Naissances au printemps",
  litter: "Naissances par portées",
};

const EN_LETTRES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];
const nombre = (n: number) => EN_LETTRES[n] ?? String(n);

/** La voie qui se dit sans gêne. */
function voieAuGrandJour(e: Pick<Proche, "voie" | "maniere">, un: boolean): string | null {
  switch (e.voie) {
    case "adoption":
      return un ? "Il est venu par adoption." : "Ils sont venus par adoption.";
    case "carried":
      return e.maniere === "gift" ? `Une proche ${un ? "l'a porté" : "les a portés"}, par amitié.` : e.maniere === "contract" ? `Une femme ${un ? "l'a porté" : "les a portés"}, par contrat.` : null;
    case "donor":
      return e.maniere === "open" ? `${un ? "Il est né" : "Ils sont nés"} avec l'aide d'un homme de confiance.` : null;
    case "shared":
      return `Nous sommes plusieurs à ${un ? "l'élever" : "les élever"}.`;
    case "rite":
      return `C'est un rite du temple qui ${un ? "l'a donné" : "les a donnés"}.`;
    default:
      return null;
  }
}

export interface CeQuOnDitDesSiens {
  /** Dit à tout le monde. */
  enfants: string | null;
  /** Dit à qui l'on se confie. */
  perdus: string | null;
  /** Ce que la maison cache : un donneur tenu secret, une femme contrainte. */
  cache: string | null;
}

/**
 * Ce qu'une personne dit de ses enfants (« J'ai deux enfants. ») et de ceux
 * qu'elle a perdus. `themesDurs` : la partie permet ces sujets ; sinon, une
 * contrainte ne se dit pas.
 */
export function ceQuOnDitDesSiens(f: Pick<Foyer, "proches" | "perdus">, themesDurs = false): CeQuOnDitDesSiens {
  const enfants = f.proches.filter((p) => p.lien === "child" && p.vivant);
  const n = enfants.length;
  const un = n === 1;
  const venu = enfants.find((e) => e.voie);
  // Ce que la ville ne reconnaît pas ne se dit pas à tout le monde.
  const voie = venu && !venu.horsUnion ? voieAuGrandJour(venu, un) : null;
  const perdus = f.perdus ?? 0;
  return {
    enfants: n === 0 ? null : [`J'ai ${nombre(n)} enfant${un ? "" : "s"}.`, voie].filter((x) => x !== null).join(" "),
    perdus: perdus === 0 ? null : perdus === 1 ? "Un de mes enfants est mort en bas âge." : `${nombre(perdus).charAt(0).toUpperCase()}${nombre(perdus).slice(1)} de mes enfants sont morts en bas âge.`,
    cache:
      venu?.maniere === "bondage"
        ? themesDurs ? "La femme qui a porté mes enfants n'était pas libre de refuser." : null
        : venu?.maniere === "secret"
          ? "Personne ici ne sait de quel homme sont nés mes enfants, et je le tais."
          : venu?.horsUnion
            ? `${voieAuGrandJour(venu, un)} On ne le verrait pas d'un bon œil, ici.`
            : null,
  };
}
