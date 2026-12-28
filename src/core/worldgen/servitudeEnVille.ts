import { SeededRng } from "../dice/rng";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { deriveSeed } from "./seed";
import { ADMISE, FORMES_DE_SERVITUDE, FORMES_DURES, INTERDITE, statutDeForme, type FormeDeServitude, type ServitudePresente } from "./servitude";
import { direLeFait, type ReglagesDeViolence } from "./violenceEnVille";

/**
 * V4-219 (specs/histoire-du-monde.md §13.6) — la servitude vue de près : ce que
 * la loi du lieu en dit, d'où viennent les gens tenus, et le statut d'une
 * personne tirée. Tout se redéduit du bloc Ville et de la graine de la personne
 * (règle 16). Réservé au MJ. Module PUR.
 */

const NOM_DE_LA_FORME: Record<FormeDeServitude, string> = {
  chattel: "l'esclavage",
  serfdom: "le servage",
  debt_bondage: "la servitude pour dette",
  indenture: "l'engagement à terme",
  penal_labour: "le travail forcé des condamnés",
  corvee: "la corvée",
  war_captives: "la vente des captifs de guerre",
  temple_servitude: "le don de personnes à un temple",
};
const liste = (mots: readonly string[]): string => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** La part de gens tenus, en mots : jamais un nombre. */
export function motDeLaPart(share: number): string | null {
  return share < 1 ? null : share < 5 ? "quelques personnes tenues" : share < 15 ? "des gens tenus dans beaucoup de maisons" : "une grande part de la ville tenue par d'autres";
}

/** « Admise, marché ouvert, des gens tenus dans beaucoup de maisons » : pour une page de MJ. */
export function servitudeEnMots(s: ServitudePresente): string {
  const statuts = FORMES_DURES.map((f) => statutDeForme(s.law, f));
  const loi = statuts.includes(ADMISE) ? "admise" : statuts.every((x) => x === INTERDITE) ? "interdite" : "tolérée";
  const marche = s.market === "open" ? "marché ouvert" : s.market === "hidden" ? "traite cachée" : null;
  return majuscule([loi, marche, motDeLaPart(s.share)].filter((x) => x !== null).join(" · "));
}

/** Ce que le récit en reçoit : la loi, la part, l'origine, le marché. */
export function phraseDeLaServitude(s: ServitudePresente, r: ReglagesDeViolence): string {
  const de = (statut: number) => FORMES_DE_SERVITUDE.filter((f) => statutDeForme(s.law, f) === statut).map((f) => NOM_DE_LA_FORME[f]);
  const admises = de(ADMISE);
  const interdites = FORMES_DURES.filter((f) => statutDeForme(s.law, f) === INTERDITE).map((f) => NOM_DE_LA_FORME[f]);
  const loi = [admises.length > 0 ? `La loi admet ${liste(admises)}.` : "", interdites.length > 0 ? `Elle interdit ${liste(interdites)}.` : ""].filter((x) => x !== "").join(" ");
  const part = motDeLaPart(s.share);
  const gens = part === null ? "On n'y voit personne de tenu." : `${majuscule(part)}${s.origin ? `, dont beaucoup viennent de ${s.origin}` : ""}.`;
  const marche =
    s.market === "open"
      ? direLeFait({ sobre: "Un marché y vend des gens au grand jour.", cru: "On les y montre enchaînés, et l'on regarde leurs dents et leurs mains.", dur: "Des familles y sont séparées, et la ville passe sans s'arrêter." }, r)
      : s.market === "hidden"
        ? "La traite y passe en cachette, de nuit et par des gens qui nient."
        : "";
  return [loi, gens, marche].filter((x) => x !== "").join(" ");
}

export const STATUTS = ["enslaved", "serf", "freed", "former_captive", "trader", "master"] as const;
export type StatutDUnePersonne = (typeof STATUTS)[number];

export interface PersonneDuStatut {
  seed: number;
  age: number;
  /** L'âge où son espèce devient adulte. */
  adulte: number;
  /** Tient le lieu : ni tenue par quelqu'un, ni serve. */
  chef: boolean;
}

/** Une grande ville a peu de serfs : le servage tient à la terre. */
const SERFS = 0.08;
const SERFS_POPULATION_MAX = 5_000;

/**
 * Le statut d'une personne calculée, le même à chaque visite, ou `null` : la
 * plupart des gens sont simplement libres. Les gens tenus suivent la part de la
 * ville ; affranchis, anciens captifs et maîtres en découlent. Jamais un enfant.
 */
export function statutDeLaPersonne(p: PersonneDuStatut, ville: SettlementBlockData): StatutDUnePersonne | null {
  const s = ville.history_present?.bondage;
  if (s === undefined || p.age < p.adulte) return null;
  const rng = new SeededRng(deriveSeed(p.seed, "bondage_status"));
  const u = rng.nextInt(10_000) / 10_000;
  const part = s.share / 100;
  const tranches: readonly (readonly [StatutDUnePersonne, number])[] = p.chef
    ? [
        ["master", part > 0 ? Math.min(0.6, 0.1 + 2 * part) : 0],
        ["trader", s.market === "open" ? 0.06 : s.market === "hidden" ? 0.03 : 0],
        ["freed", 0.2 * part],
      ]
    : [
        ["enslaved", part],
        ["freed", 0.2 * part],
        ["former_captive", 0.15 * part + (s.origin !== null ? 0.02 : 0)],
        ["trader", s.market === "open" ? 0.02 : s.market === "hidden" ? 0.01 : 0],
        ["serf", statutDeForme(s.law, "serfdom") === ADMISE && ville.population <= SERFS_POPULATION_MAX ? SERFS : 0],
      ];
  let seuil = 0;
  for (const [statut, chance] of tranches) {
    seuil += chance;
    if (u < seuil) return statut;
  }
  return null;
}

/** Le statut d'une personne, tel que la partie permet de le dire. */
export function direLeStatut(statut: StatutDUnePersonne, s: ServitudePresente, r: ReglagesDeViolence): string {
  const cache = statutDeForme(s.law, "chattel") === INTERDITE;
  switch (statut) {
    case "enslaved":
      return direLeFait(
        {
          sobre: `N'est pas libre : quelqu'un tient cette personne et vit de son travail${cache ? ", contre la loi et en cachette" : ""}. Elle ne peut ni partir ni toucher un salaire.`,
          cru: "Ses poignets gardent la marque des fers.",
          dur: "On lui a donné un autre nom que le sien.",
        },
        r
      );
    case "serf":
      return "Tient à une terre et à qui la possède : ne peut s'en aller, se marier ni changer de métier sans permission.";
    case "freed":
      return direLeFait({ sobre: "A été tenu·e par un maître et ne l'est plus : a gagné ou reçu sa liberté, et en garde la preuve sur soi.", cru: "Une marque au fer reste sous la manche.", dur: "Des proches sont encore tenus." }, r);
    case "former_captive":
      return direLeFait({ sobre: `A été pris·e et emmené·e${s.origin ? " loin de son pays" : ""}, puis s'est échappé·e ou a été racheté·e.`, cru: "Dort près de la porte et sursaute aux chaînes.", dur: "D'autres de la même file ne sont pas arrivés." }, r);
    case "trader":
      return cache || s.market !== "open" ? "Vend des gens en cachette et le nierait devant n'importe qui." : "Fait commerce de gens, au grand jour, et tient cela pour un métier comme un autre.";
    case "master":
      return cache ? "Tient des gens contre la loi et le cache." : "Possède des gens et n'y voit rien à dire.";
  }
}
