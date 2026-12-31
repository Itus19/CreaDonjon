import { COUT_DU_NIVEAU } from "./pouvoirsMagiques";
import type { CatalogueDeCompetences, LecteurDeCompetences, NiveauLu } from "./competences";
import type { Modifier } from "./sheet";

/**
 * V5-51 (`specs/butin-procedural.md` §13, `specs/regles-sans-classes.md` §6) —
 * sans classes, « Force 15 » et « réservé aux magiciens » n'ont plus de sens :
 * les prérequis d'un objet se lisent sur les compétences. Module PUR.
 */

/** Une arme lourde se manie à partir de ce niveau : Puissance au corps à corps, Réflexes à distance. */
export const NIVEAU_DE_L_ARME_LOURDE = 6;

/** Ce que demande le bonus de facture d'une arme, dans son groupe d'armes : fine, de maître, chef-d'œuvre. */
export const NIVEAU_DE_LA_FACTURE = { fine: 3, master: 6, masterpiece: 9 } as const;

/** Un prérequis manqué, dit par la fiche. */
export interface PrerequisManque {
  message: string;
}

/**
 * Les modificateurs de facture que la main ne sait pas encore employer : le bonus tombe, une pénalité (facture
 * grossière) reste. `arme` : la compétence de cette arme.
 */
export function factureEnMain(modifiers: readonly Modifier[], objet: string, arme: NiveauLu): { gardes: Modifier[]; manque: PrerequisManque | null } {
  const tombe = (m: Modifier) => m.demande !== undefined && arme.level < m.demande;
  const demande = modifiers.find(tombe)?.demande;
  if (demande === undefined) return { gardes: [...modifiers], manque: null };
  return {
    gardes: modifiers.filter((m) => !tombe(m)),
    manque: { message: `${objet} : la qualité de l'ouvrage ne sert qu'à partir de ${arme.key === null ? "sa compétence d'arme" : arme.name} ${demande}${arme.key === null ? "" : ` (tu as ${arme.level})`}.` },
  };
}

/** Le palier de Port d'armure d'une armure, moins ce que sa facture lui ôte (« prérequis de port −1 »). */
export const palierDePort = (palier: number, allegement = 0): number => Math.max(0, palier - allegement);

/** Le type de dégâts qui désigne chaque élément du fonds des propriétés (`butin/elements.ts`), pour retrouver sa compétence dans CE ruleset. */
export const DEGATS_DE_L_ELEMENT: Readonly<Record<string, string>> = { fire: "fire", water: "cold", air: "lightning", earth: "bludgeoning", light: "radiant", shadow: "necrotic", life: "poison", mind: "psychic", space: "force" };

/** Le jet demandé à qui ne sait pas d'office : `null`, l'objet répond sans jet. */
export interface EpreuveDActivation {
  dc: number;
  bonus: number;
  /** La compétence qui parle : la meilleure d'Arcanes et de l'élément. */
  competence: string;
  demande: number;
}
const DD_DE_L_EPREUVE = 10;

/** Ce que pèse un sort de ce niveau dans un objet : ce qu'il coûte à composer. */
export const poidsDuSort = (niveau: number): number => COUT_DU_NIVEAU[Math.max(0, Math.min(COUT_DU_NIVEAU.length - 1, niveau))]!;

/**
 * Activer une propriété à charges : Arcanes, ou l'élément du sort, à la moitié de son poids ; sinon d20 + ce niveau
 * contre 10 + le poids.
 */
export function epreuveDActivation(catalogue: CatalogueDeCompetences, l: Pick<LecteurDeCompetences, "test" | "lire">, sort: { poids: number; element?: string | null; degats?: readonly string[] }): EpreuveDActivation | null {
  const types = [...(sort.degats ?? []), ...(sort.element ? [DEGATS_DE_L_ELEMENT[sort.element] ?? ""] : [])];
  const elements = catalogue.filter((c) => c.magic?.kind === "element" && c.magic.damage.some((d) => types.includes(d))).map((c) => l.lire(c.key));
  const meilleure = [l.test("arcana"), ...elements].reduce((a, b) => (b.level > a.level ? b : a));
  const demande = Math.ceil(sort.poids / 2);
  if (meilleure.level >= demande) return null;
  return { dc: DD_DE_L_EPREUVE + sort.poids, bonus: meilleure.level, competence: meilleure.key === null ? "Arcanes" : meilleure.name, demande };
}

/** « Réservé aux magiciens » : sans classes, un objet réservé à qui lance des sorts demande d'avoir pratiqué la magie (Canalisation, un élément, une intention). */
export const pratiqueLaMagie = (catalogue: CatalogueDeCompetences, l: Pick<LecteurDeCompetences, "propres">): boolean => catalogue.some((c) => (c.magic !== undefined || c.roles?.includes("channeling")) && (l.propres[c.key] ?? 0) > 0);
