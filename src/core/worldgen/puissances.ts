import { z } from "zod";
import type { Teinte } from "../nature/teintes";

/**
 * V4-42 (specs/histoire-du-monde.md §26) — les puissances qui ne sont ni un
 * État ni un peuple, et la magie dans la société : ce qui en est commun à
 * l'histoire et au jeu. Que des données et des phrases : la vie des puissances
 * est dans `history/sim/puissances.ts`.
 *
 * Aucun chiffre de règle (règle 8) : un genre dit un type de créature, et la
 * fiche vient du ruleset de la partie. Les listes sont dans l'ordre des
 * données gardées : on ajoute à la fin, on ne retire jamais.
 *
 * Module PUR.
 */
export const GENRES_DE_PUISSANCE = ["dragon", "archmage", "undead_lord", "fiend", "guardian"] as const;
export type GenreDePuissance = (typeof GENRES_DE_PUISSANCE)[number];

/** Ce qu'elle fait de sa région. */
export const CONDUITES = ["depopulates", "ransoms", "protects", "rules"] as const;
export type Conduite = (typeof CONDUITES)[number];

/** Comment elle finit. */
export const FINS_DE_PUISSANCE = ["slain", "asleep", "gone"] as const;
export type FinDePuissance = (typeof FINS_DE_PUISSANCE)[number];

export interface PuissanceDef {
  /** « un dragon », « un fiélon ». */
  nom: string;
  /** Les conduites possibles, avec leur poids. */
  conduites: readonly (readonly [Conduite, number])[];
  teintes: readonly Teinte[];
  /** Ce que son départ fait de la terre. */
  terre?: "cursed" | "sacred";
}

export const PUISSANCES: Readonly<Record<GenreDePuissance, PuissanceDef>> = {
  dragon: { nom: "un dragon", conduites: [["ransoms", 5], ["depopulates", 3], ["protects", 1]], teintes: ["fire", "cold", "storm"] },
  archmage: { nom: "un mage hors du commun", conduites: [["rules", 4], ["protects", 3], ["ransoms", 2]], teintes: ["mind", "storm", "light"] },
  undead_lord: { nom: "un seigneur des morts", conduites: [["depopulates", 4], ["rules", 2]], teintes: ["death", "shadow"], terre: "cursed" },
  fiend: { nom: "un fiélon", conduites: [["depopulates", 3], ["ransoms", 2], ["rules", 2]], teintes: ["fire", "shadow"], terre: "cursed" },
  guardian: { nom: "un gardien des lieux", conduites: [["protects", 1]], teintes: ["life", "light"], terre: "sacred" },
};

/** Une puissance hostile : elle prend des vies ou des biens. */
export const hostile = (c: Conduite): boolean => c === "depopulates" || c === "ransoms";

/** « y prend des vies », pour la page d'une ville, la frise et le récit. */
export const PHRASE_DE_LA_CONDUITE: Readonly<Record<Conduite, string>> = {
  depopulates: "vide le pays de ses gens",
  ransoms: "rançonne le pays",
  protects: "protège le pays",
  rules: "règne sur le pays",
};

/** « Mort de Vorath », « Départ de Vorath » : le titre de sa fin. */
export const NOM_DE_LA_FIN: Readonly<Record<FinDePuissance, string>> = { slain: "Mort", asleep: "Sommeil", gone: "Départ" };

/** Une puissance en place au présent, telle que la page d'une ville la garde. */
export const zPuissancePresente = z.object({
  kind: z.enum(GENRES_DE_PUISSANCE),
  name: z.string().min(1).max(120),
  conduct: z.enum(CONDUITES),
  since: z.number().int(),
  /** Elle siège ici même ; sinon, la ville est de la région qu'elle tient. */
  seat: z.boolean(),
  /** Le fait de l'histoire (`power_rise:…`). */
  source: z.string().min(1).max(200),
});
export type PuissancePresente = z.infer<typeof zPuissancePresente>;

/** « Vorath, un dragon, rançonne le pays depuis l'an 1120 ». */
export function direLaPuissance(p: PuissancePresente): string {
  return `${p.name}, ${PUISSANCES[p.kind].nom}, ${PHRASE_DE_LA_CONDUITE[p.conduct]} depuis l'an ${p.since}`;
}

// ——— La magie dans la société ———

/** La place de la magie dans une ville, en mots ; le rang est celui des données gardées. */
export const PLACES_DE_LA_MAGIE = ["absent", "rare", "known", "everywhere"] as const;
export type PlaceDeLaMagie = (typeof PLACES_DE_LA_MAGIE)[number];
const SEUILS_DE_LA_MAGIE = [0.15, 0.4, 0.65] as const;
/** À partir d'ici, une ville a de vrais mages : on y tente de grands sorts, et une cour s'en sert à la guerre. */
export const MAGIE_CONNUE = SEUILS_DE_LA_MAGIE[1];

export const placeDeLaMagie = (magie: number): PlaceDeLaMagie => PLACES_DE_LA_MAGIE[SEUILS_DE_LA_MAGIE.filter((s) => magie >= s).length]!;

/** Combien de gens la pratiquent, pour mille. */
export const PRATIQUANTS_POUR_MILLE: Readonly<Record<PlaceDeLaMagie, number>> = { absent: 0, rare: 2, known: 8, everywhere: 20 };

export const PHRASE_DE_LA_MAGIE: Readonly<Record<PlaceDeLaMagie, string>> = {
  absent: "On n'y pratique pas la magie",
  rare: "La magie y est rare",
  known: "La magie y est connue, et a ses praticiens",
  everywhere: "La magie y est partout dans la vie des gens",
};

// ——— Les terres marquées ———

/** Une ville marquée : maudite ou sacrée, depuis quand. */
export const zTerreMarquee = z.object({ sacred: z.boolean(), since: z.number().int() });
export type TerreMarqueePresente = z.infer<typeof zTerreMarquee>;

export const direLaTerreMarquee = (t: TerreMarqueePresente): string => `${t.sacred ? "Terre sacrée" : "Terre maudite"} depuis l'an ${t.since}`;
