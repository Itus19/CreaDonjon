import { z } from "zod";
import { CRANS_DE_CANALISATION, type CranDeCanalisation } from "../worldgen/canalisation";
import type { CatalogueDeCompetences } from "./competences";
import { BUDGET_DE_DONS, type DonDuJeu, type DonPorte, type DonsPortes } from "./dons";
import type { JeuDeNaissance } from "./naitre";

/**
 * V5-37 (`specs/regles-sans-classes.md` §8) — ce que la partie fixe à sa
 * création pour toute entité sans classe : qui peut canaliser, le budget de
 * dons, les heures de départ. Module PUR.
 */
export const HEURES_DE_DEPART_MAX = 200_000;
export const zReglagesDeNaissance = z
  .object({
    channeling: z.enum(CRANS_DE_CANALISATION).default("learned"),
    gift_budget: z.number().int().min(0).max(6).default(BUDGET_DE_DONS),
    /** Un total pour tout le monde ; `null` : d'après l'âge de chaque personne. */
    starting_hours: z.number().int().min(0).max(HEURES_DE_DEPART_MAX).nullable().default(null),
  })
  .strict();
export type ReglagesDeNaissance = z.infer<typeof zReglagesDeNaissance>;
/** Ce que joue une partie d'avant ce réglage. */
export const NAISSANCE_PAR_DEFAUT: ReglagesDeNaissance = zReglagesDeNaissance.parse({});

export const donDeCanaliser = (dons: DonsPortes): boolean => dons.some(({ don }) => don.opens_channeling === true);

/** Les compétences que ce monde ferme à cette personne : celles qui canalisent, quand la magie n'est pas à tout le monde. */
export function competencesFermees(catalogue: CatalogueDeCompetences, dons: DonsPortes, cran: CranDeCanalisation): string[] {
  if (cran === "learned" || cran === "common" || (cran === "reserved" && donDeCanaliser(dons))) return [];
  return catalogue.filter((c) => c.roles?.includes("channeling")).map((c) => c.key);
}

/**
 * Ses dons, avec ce que le monde lui ferme : un plafond de zéro sur la
 * Canalisation, lu comme celui d'une tare. La fiche et la pratique n'ont rien
 * d'autre à savoir du réglage.
 */
export function donsDansCeMonde(catalogue: CatalogueDeCompetences, dons: DonsPortes, cran: CranDeCanalisation): DonsPortes {
  const fermees = competencesFermees(catalogue, dons, cran);
  if (fermees.length === 0) return dons;
  const ferme: DonDuJeu = { key: "world:channeling", name: "Sans magie en soi", kind: "flaw", cost: 0, caps: fermees.map((skill) => ({ skill, level: 0 })) };
  return [...dons, { don: ferme }];
}

const plafonneLaMagie = (jeu: Pick<JeuDeNaissance, "competences">, d: DonDuJeu): boolean => d.caps?.some((p) => p.level === 0 && jeu.competences.some((c) => c.key === p.skill && c.roles?.includes("channeling"))) ?? false;

/**
 * Les règles telles qu'elles s'offrent à qui naît dans ce monde. Sans magie,
 * ni la Canalisation, ni ses écoles, ni ses dons ; réservée, pas de tare qui
 * ferme ce qui est déjà fermé ; ailleurs, pas de don pour ouvrir ce qui
 * l'est à tout le monde.
 */
export function jeuDansCeMonde<J extends JeuDeNaissance>(jeu: J, cran: CranDeCanalisation): J {
  const ouverte = cran === "learned" || cran === "common";
  return {
    ...jeu,
    dons: jeu.dons.filter((d) => (cran === "reserved" || d.opens_channeling !== true) && (ouverte || !plafonneLaMagie(jeu, d))),
    ...(cran === "none"
      ? { competences: jeu.competences.filter((c) => !c.roles?.includes("channeling")), origines: jeu.origines.filter((o) => !o.needs?.includes("magic_school")) }
      : {}),
  };
}

/** Le don qu'il faut, dans un monde qui réserve la magie, à qui l'a pourtant apprise ; aucun ailleurs. */
export const donPourCanaliser = (jeu: Pick<JeuDeNaissance, "dons">, cran: CranDeCanalisation): DonPorte[] => (cran === "reserved" ? jeu.dons.filter((d) => d.opens_channeling === true && !d.lineage).slice(0, 1).map((d) => ({ key: d.key })) : []);
