import { z } from "zod";
import type { Mores } from "./moeurs";
import type { CranDeParente } from "./parente";

/**
 * V4-44 (specs/histoire-du-monde.md §23) — qui monte sur le trône, et ce qui
 * arrive quand la règle ne suffit plus. Quatre lois de succession, liées aux
 * mœurs de la capitale ; trois façons de dire qui peut régner. Module PUR.
 */

/** Rangs stables (l'état et le résumé les gardent) : on ajoute à la fin. */
export const LOIS_DE_SUCCESSION = ["primogeniture", "partition", "election", "designation"] as const;
export type LoiDeSuccession = (typeof LOIS_DE_SUCCESSION)[number];

/** Qui peut régner : tout le monde, les hommes seuls, les femmes seules. */
export const ELIGIBLES = ["all", "men", "women"] as const;
export type Eligibles = (typeof ELIGIBLES)[number];

/** V4-330 (`specs/societes.md` §4.5) — un trône naît comme les maisons de la ville où il naît : le nom y passe par le père, la mère, ou les deux. */
export const ELIGIBLES_SELON_LA_FILIATION: Readonly<Record<CranDeParente<"descent">, Eligibles>> = { father: "men", mother: "women", both: "all" };

/** Ce qui a mis le trône en jeu : la cause lisible d'une crise. */
export const RAISONS_DE_CRISE = ["no_heir", "rival_heirs", "disputed_vote", "disputed_choice"] as const;
export type RaisonDeCrise = (typeof RAISONS_DE_CRISE)[number];

/** Le trône d'un royaume au présent, tel que la page d'une ville le garde. */
export const zTrone = z.object({
  law: z.enum(LOIS_DE_SUCCESSION),
  heirs: z.enum(ELIGIBLES),
  /** Une régence ou une crise en cours, son début, et pour une crise ce qui l'a ouverte. */
  trouble: z.object({ kind: z.enum(["regency", "crisis"]), since: z.number().int(), reason: z.enum(RAISONS_DE_CRISE).nullable(), source: z.string().min(1).max(400) }).optional(),
});
export type Trone = z.infer<typeof zTrone>;

/** Les poids de chaque loi d'après les mœurs (axes dans l'ordre de `MORES_AXES`, en dixièmes). */
function poidsDesLois(m: Mores): number[] {
  const [nouveau, liberte, , , entraide, force] = m.map((v) => v / 10) as [number, number, number, number, number, number];
  return [
    // L'aînesse : la tradition et l'ordre.
    1 - 0.6 * nouveau - 0.4 * liberte,
    // Le partage : la tradition et l'entraide, chaque enfant a sa part.
    0.7 - 0.4 * nouveau + 0.5 * entraide,
    // L'élection : la liberté.
    0.5 + 0.9 * liberte,
    // La désignation : la force, la nouveauté, l'autorité d'une seule personne.
    0.5 + 0.4 * nouveau - 0.4 * liberte + 0.3 * force,
  ].map((p) => Math.max(0.05, p));
}

/** La loi d'un royaume, tirée d'après les mœurs de sa capitale (`u` de 0 à 1). */
export function loiDesMoeurs(m: Mores, u: number): LoiDeSuccession {
  const poids = poidsDesLois(m);
  let reste = u * poids.reduce((a, b) => a + b, 0);
  for (const [k, p] of poids.entries()) {
    reste -= p;
    if (reste < 0) return LOIS_DE_SUCCESSION[k]!;
  }
  return "primogeniture";
}

/** Qui peut régner : d'autant plus souvent tout le monde que la société est neuve et libre ; sinon les hommes ou les femmes, à égalité. */
export function eligiblesDesMoeurs(m: Mores, u: number): Eligibles {
  const ferme = Math.min(0.75, Math.max(0.1, 0.4 - (0.25 * m[0]) / 10 - (0.2 * m[1]) / 10));
  return u >= ferme ? "all" : u < ferme / 2 ? "men" : "women";
}

export const NOM_DE_LA_LOI: Record<LoiDeSuccession, string> = {
  primogeniture: "l'aînesse",
  partition: "le partage entre héritiers",
  election: "l'élection",
  designation: "la désignation",
};

const PHRASE_DE_LA_LOI: Record<LoiDeSuccession, string> = {
  primogeniture: "Le trône va à l'aînesse",
  partition: "Le royaume se partage entre les enfants du trône",
  election: "Le trône se gagne par élection",
  designation: "Qui règne choisit qui lui succède",
};

const PHRASE_DES_ELIGIBLES: Record<Eligibles, string> = { all: "", men: ", et seuls les hommes règnent", women: ", et seules les femmes règnent" };

/** « Le trône va à l'aînesse, et seules les femmes règnent. » */
export function phraseDuTrone(t: Pick<Trone, "law" | "heirs">): string {
  return `${PHRASE_DE_LA_LOI[t.law]}${PHRASE_DES_ELIGIBLES[t.heirs]}.`;
}

export const PHRASE_DE_LA_RAISON: Record<RaisonDeCrise, string> = {
  no_heir: "personne n'était là pour hériter",
  rival_heirs: "plusieurs prétendent au trône",
  disputed_vote: "le vote est contesté",
  disputed_choice: "le choix de la succession est contesté",
};

/** Ce qui se passe au trône en ce moment ; `null` quand tout va bien. */
export function phraseDuTrouble(t: Trone): string | null {
  if (!t.trouble) return null;
  if (t.trouble.kind === "regency") return `Une régence gouverne depuis l'an ${t.trouble.since} : qui a hérité est encore enfant.`;
  return `Le trône est disputé depuis l'an ${t.trouble.since}${t.trouble.reason ? ` : ${PHRASE_DE_LA_RAISON[t.trouble.reason]}` : ""}.`;
}
