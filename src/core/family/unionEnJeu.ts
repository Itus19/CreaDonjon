import { z } from "zod";
import { PALIERS_DE_VIE, SERVICES_SRD, type PalierDeVie, type TablesDeServices } from "../rules/servicesSrd";
import type { Aisance } from "../worldgen/condition";
import type { UsagesDeLIntime } from "../worldgen/intime";
import type { LoiDeFamille, Parente } from "../worldgen/parente";
import type { CalculFamilial, Foyer, Genre } from "./family";
import { heritiersDe, maisonQuiAdopte, type RegleDHeritage } from "./heritage";

/**
 * V4-331 (`specs/societes.md` §4.9) — la parenté en jeu : ce que coûte une
 * union et qui y répond, qui a droit à une seconde, quel toit s'ouvre, ce qui
 * revient à chacun d'une maison, et qui une maison sans enfant adopte.
 *
 * Aucune de ces règles ne sait qui est le personnage : un PNJ qui demande,
 * hérite ou adopte passe par les mêmes. Aucun montant ne vient d'un modèle :
 * tous sont des trains de vie du SRD (V4-97).
 *
 * Module PUR.
 */

// ——— La maison et son train de vie ————————————————————————————————————————————

const PALIER_DE_L_AISANCE: Readonly<Record<Aisance, PalierDeVie>> = { destitute: "miserable", poor: "pauvre", enough: "modeste", comfortable: "confortable", wealthy: "riche" };

/** Le train de vie d'une maison, d'après l'aisance de la personne qui la représente ; une maison noble vit au-dessus de tout le monde. */
export const palierDeLaMaison = (aisance: Aisance, archetype: string | null): PalierDeVie => (archetype === "noble" && aisance !== "destitute" && aisance !== "poor" ? "aristocratique" : PALIER_DE_L_AISANCE[aisance]);

/** Ce que coûte un an de ce train de vie, en cuivre : la mesure de toutes les sommes de la parenté (choix maison du §4.9). */
export const anDeTrainDeVie = (palier: PalierDeVie, joursParAn: number, tables: TablesDeServices = SERVICES_SRD): number => tables.trainDeVieCp[palier] * joursParAn;

// ——— Ce qu'une union demande ——————————————————————————————————————————————————

export const zTermesDeLUnion = z.object({
  echange: z.enum(["dowry", "bridewealth", "service", "none"]),
  /** Qui donne : la personne qui demande, ou celle qu'on demande. */
  donne: z.enum(["demande", "demandee"]).nullable(),
  montantCp: z.number().int().min(0),
  /** Les jours de service dus aux beaux-parents. */
  jours: z.number().int().min(0),
  arrange: z.enum(["state", "temple", "families", "persons"]),
  /** La loi interdit la dot et le prix de l'union. */
  interdit: z.literal(true).optional(),
});
export type TermesDeLUnion = z.infer<typeof zTermesDeLUnion>;

export interface PartieDeLUnion {
  /** Absent : on ne le sait pas, ou il est neutre. */
  genre?: Genre;
  palier: PalierDeVie;
}

/**
 * Qui tient la place de l'époux. Entre une femme et un homme, l'homme ; quand
 * le genre ne le dit pas (deux personnes de même genre, un genre neutre ou
 * inconnu), celle qui demande.
 */
export const tientLaPlaceDeLEpoux = (demande: Genre | undefined, demandee: Genre | undefined): "demande" | "demandee" => (demande === "f" && demandee === "m" ? "demandee" : "demande");

/** Un service d'une saison chez les gens modestes, de six mois chez les gens aisés, d'un an au-dessus. */
const partDeLAnnee = (palier: PalierDeVie): number => {
  const rang = PALIERS_DE_VIE.indexOf(palier);
  return rang <= PALIERS_DE_VIE.indexOf("modeste") ? 1 / 4 : palier === "confortable" ? 1 / 2 : 1;
};

/** Ce qui s'échange pour cette union et qui y répond : dit avant que rien ne soit demandé. */
export function termesDeLUnion(p: {
  parente: Pick<Parente, "exchange">;
  arrange: UsagesDeLIntime["arranged_by"];
  lois?: Partial<Record<LoiDeFamille, number>> | undefined;
  demande: PartieDeLUnion;
  demandee: PartieDeLUnion;
  joursParAn: number;
  tables?: TablesDeServices;
}): TermesDeLUnion {
  const rien = { donne: null, montantCp: 0, jours: 0, arrange: p.arrange };
  const { exchange } = p.parente;
  if (exchange === "none") return { echange: "none", ...rien };
  if ((exchange === "dowry" || exchange === "bridewealth") && p.lois?.no_bride_price !== undefined) return { echange: "none", ...rien, interdit: true };
  const epoux = tientLaPlaceDeLEpoux(p.demande.genre, p.demandee.genre);
  const epouse = epoux === "demande" ? "demandee" : "demande";
  // La dot vient de la maison de l'épouse ; le prix et le service, de l'époux.
  const donne = exchange === "dowry" ? epouse : epoux;
  const recoit = donne === "demande" ? p.demandee : p.demande;
  if (exchange === "service") return { echange: "service", donne, montantCp: 0, jours: Math.max(1, Math.round(p.joursParAn * partDeLAnnee(recoit.palier))), arrange: p.arrange };
  return { echange: exchange, donne, montantCp: anDeTrainDeVie(recoit.palier, p.joursParAn, p.tables), jours: 0, arrange: p.arrange };
}

/** Les mêmes termes, vus de l'autre personne. */
export const vuDeLAutre = (t: TermesDeLUnion): TermesDeLUnion => ({ ...t, donne: t.donne === null ? null : t.donne === "demande" ? "demandee" : "demande" });

/** Rien ne s'échange et personne d'autre n'a son mot à dire : il n'y a rien à annoncer. */
export const rienAAnnoncer = (t: TermesDeLUnion): boolean => t.echange === "none" && !t.interdit && t.arrange === "persons";

/** Ce qui se paie le jour des noces, et ce qui devient une dette entre les deux maisons. On paie tout, ou l'on doit tout : personne ne vide sa bourse sans l'avoir dit. */
export const payerLEchange = (montantCp: number, moyensCp: number): { payeCp: number; detteCp: number } => (moyensCp >= montantCp ? { payeCp: montantCp, detteCp: 0 } : { payeCp: 0, detteCp: montantCp });

// ——— La seconde union —————————————————————————————————————————————————————————

/** Qui a déjà quelqu'un peut-il, ici, s'unir de nouveau ? `aLesMoyens` : la richesse qui va avec plusieurs épouses (§4.3). */
export function aDroitAUneAutreUnion(unions: Parente["unions"], qui: { genre?: Genre | undefined; aLesMoyens: boolean }): boolean {
  switch (unions) {
    case "one":
      return false;
    case "many_wives":
      return qui.genre !== "f" && qui.aLesMoyens;
    case "many_husbands":
      return qui.genre !== "m";
    case "group":
    case "free":
      return true;
  }
}

// ——— Le toit ——————————————————————————————————————————————————————————————————

/** La maison de l'autre s'ouvre-t-elle à cette personne une fois unie ? `apart` ne donne rien ; dans une grande maison ou chez l'époux, on suit la lignée. */
export function toitQuiSOuvre(parente: Pick<Parente, "residence" | "descent">, tientLaPlaceDe: "epoux" | "epouse"): boolean {
  switch (parente.residence) {
    case "apart":
      return false;
    case "his":
      return tientLaPlaceDe === "epouse";
    case "hers":
      return tientLaPlaceDe === "epoux";
    // Qui n'a pas de grande maison entre dans celle de l'autre, d'où que vienne le nom.
    case "longhouse":
      return true;
  }
}

/** Qui survit garde-t-il son toit ? Là où la mère et les siens commandent, le veuf retourne chez les siens (§4.4). */
export const gardeLeToit = (authority: Parente["authority"]): boolean => authority !== "mothers_kin";

// ——— Hériter ——————————————————————————————————————————————————————————————————

/** Ce qui revient à une personne d'une maison dont quelqu'un meurt. */
export interface PartDHeritage {
  /** `all` : toute la maison ; `share` : sa part ; `place` : sa place, rien ne se divise ; `passed` : rien, la maison va à quelqu'un d'autre ; `nothing` : personne n'hérite ici. */
  droit: "all" | "share" | "place" | "passed" | "nothing";
  partCp: number;
  /** Combien de personnes se partagent la maison, elle comprise. */
  entre: number;
  heritierId: string | null;
}

/**
 * La part d'une personne, PNJ ou personnage. Là où le couple décide ensemble,
 * qui survit garde tout ; sinon c'est la règle de la ville où se tient la
 * maison. `domaineCp` : un an de son train de vie.
 */
export function partDHeritage(p: { foyer: Foyer; regle: RegleDHeritage; calc?: CalculFamilial; personne: string; domaineCp: number }): PartDHeritage {
  const conjoints = p.foyer.proches.filter((x) => x.lien === "spouse" && x.vivant);
  if (p.regle.authority === "couple" && conjoints.length > 0) {
    const sien = conjoints.some((c) => c.id === p.personne);
    return { droit: sien ? "all" : "passed", partCp: sien ? p.domaineCp : 0, entre: 1, heritierId: conjoints[0]!.id };
  }
  if (p.regle.inheritance === "none") return { droit: "nothing", partCp: 0, entre: 0, heritierId: null };
  const h = heritiersDe(p.foyer, p.regle, p.calc);
  const appelee = h.parts.includes(p.personne);
  if (p.regle.inheritance === "undivided") {
    // Le conjoint reste aussi dans la maison : rien ne change pour lui.
    const place = appelee || conjoints.some((c) => c.id === p.personne);
    return { droit: place ? "place" : "passed", partCp: 0, entre: h.parts.length, heritierId: null };
  }
  if (!appelee) return { droit: "passed", partCp: 0, entre: h.parts.length, heritierId: h.unique ?? h.parts[0] ?? null };
  return h.parts.length === 1 ? { droit: "all", partCp: p.domaineCp, entre: 1, heritierId: p.personne } : { droit: "share", partCp: Math.floor(p.domaineCp / h.parts.length), entre: h.parts.length, heritierId: h.unique };
}

const FAVEUR: Readonly<Record<Aisance, number>> = { destitute: -0.15, poor: -0.05, enough: 0, comfortable: 0.1, wealthy: 0.2 };

/**
 * Contester un partage devant qui juge. L'usage a raison presque partout ; la
 * loi du partage égal donne raison à qui la réclame, le domaine indivisible lui
 * donne tort. L'aisance pèse, comme devant toute justice. `jet` dans [0, 1).
 */
export function contesterLePartage(p: { lois: Partial<Record<LoiDeFamille, number>> | undefined; aisance: Aisance; jet: number }): boolean {
  const base = p.lois?.equal_shares !== undefined ? 0.75 : p.lois?.entail !== undefined ? 0.05 : 0.2;
  return p.jet < Math.min(0.95, Math.max(0.05, base + FAVEUR[p.aisance]));
}

// ——— Adopter ——————————————————————————————————————————————————————————————————

/** L'écart d'âge entre qui adopte et qui est adopté. */
export const ECART_D_ADOPTION = 12;

/**
 * Une maison sans enfant peut-elle proposer à cette personne d'en être ? Une
 * nièce ou un neveu adulte passe d'abord (`heritiersDe`) : on ne cherche
 * dehors que si la maison n'a personne des siens à adopter.
 */
export function proposeraitDAdopter(p: { foyer: Foyer; regle: RegleDHeritage; calc: CalculFamilial; ageDeLAdopte: number | null; adulte: boolean }): boolean {
  if (!p.adulte || p.ageDeLAdopte === null || p.foyer.age - p.ageDeLAdopte < ECART_D_ADOPTION) return false;
  return maisonQuiAdopte(p.foyer, p.regle) && heritiersDe(p.foyer, p.regle, p.calc).adopte === null;
}
