import { SERVICES_SRD, type TablesDeServices, type TailleDeLieu } from "../rules/servicesSrd";
import { tailleDuLieu } from "../rules/sortsPayants";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { GenreDePassage } from "../worldgen/passages";
import type { WardKind } from "../worldgen/ville/quartiers";
import { FAMILLES_NOURRICIERES, type FamilleDeDenree } from "./familles";
import type { Marche } from "./prix";

/**
 * V4-349 (`specs/societes.md` §10.2 et §10.3, ADR 0208) — le prix d'un service
 * sort de sa ville : le prix des règles, fois un facteur borné, recalculé à la
 * lecture et jamais gardé (règle 16). Un seul gage du jour pour qui engage, qui
 * travaille et qui vit de ses bras.
 *
 * Rien ne bouge tant que le réglage de monde `services` n'est pas `alive` : la
 * ville ne porte alors pas `history_present.services`, et chaque lecture rend
 * les prix de la table. Les objets et les sorts payants n'en dépendent jamais.
 *
 * Toutes les bornes sont des choix maison. Module PUR.
 */

export const SERVICES = ["lodging", "meal", "lifestyle", "bath", "stable", "passage", "rent"] as const;
export type Service = (typeof SERVICES)[number];
export const TERMES = ["wealth", "size", "food", "crowd", "ward"] as const;
export type Terme = (typeof TERMES)[number];

/** Ce que lit chaque service ; un sort payant n'y est pas, exprès : son prix reste celui des règles (V4-97). */
export const TERMES_DU_SERVICE: Readonly<Record<Service, readonly Terme[]>> = {
  lodging: ["wealth", "size", "crowd", "ward"],
  meal: ["wealth", "food", "crowd", "ward"],
  lifestyle: ["wealth", "size", "food", "ward"],
  bath: ["wealth", "size", "ward"],
  stable: ["wealth", "food", "crowd"],
  passage: ["wealth", "crowd"],
  /** Un loyer ne suit pas le prix du pain (V4-350). */
  rent: ["wealth", "size", "ward"],
};

type Bornes = readonly [min: number, max: number];
export const BORNES_DU_TERME: Readonly<Record<Terme, Bornes>> = { wealth: [0.8, 1.3], size: [0.9, 1.1], food: [0.7, 1.7], crowd: [1, 1.3], ward: [0.7, 1.5] };
/** Plus serré que les denrées (0,5 à 3) : un service est surtout du travail et un toit. */
export const BORNES_DU_SERVICE: Bornes = [0.6, 2];
export const BORNES_DU_GAGE: Bornes = [0.6, 1.6];
const borner = (x: number, [min, max]: Bornes): number => Math.min(max, Math.max(min, x));

const DE_LA_TAILLE: Readonly<Record<TailleDeLieu, number>> = { village: 0.9, bourgade: 1, ville: 1.1 };
/** Les lits manquent quand il vient du monde ; le plus fort des passages compte, ils ne s'ajoutent pas. */
const DU_PASSAGE: Readonly<Record<GenreDePassage, number>> = { foire: 1.3, pelerinage: 1.2, saisonniers: 1.1, refugies: 1.1, transhumance: 1 };
/** Un quartier sans toits à louer (un parc, la campagne) ne change rien. */
export const DU_QUARTIER: Readonly<Record<WardKind, number>> = {
  slum: 0.7, gate: 0.7, farm: 0.7, village: 0.8, craftsmen: 0.9, military: 0.9, market: 1, temple: 1, park: 1, countryside: 1, merchant: 1.2, administration: 1.2, patriciate: 1.5, castle: 1.5,
};

/** Ce qu'il faut savoir d'une ville pour y mettre un prix. */
export interface VilleDesServices {
  taille: TailleDeLieu;
  /** Sa richesse, rapportée à la moyenne du monde. */
  richesse: number;
  /** Le facteur moyen des denrées de bouche ici, avant de l'amortir. */
  vivres: number;
  /** Pour le fourrage. */
  grain?: number;
  passages: ReadonlySet<GenreDePassage>;
  epidemie: boolean;
  /** Le prix du travail d'ici (§5.10), rapporté aux gages ordinaires. */
  travail: { journee: number; qualifie: number };
}

/** Le facteur moyen des denrées de bouche d'un marché. */
export const moyenneDesVivres = (marche: Marche): number => [...FAMILLES_NOURRICIERES].reduce((somme, f) => somme + marche[f].facteur, 0) / FAMILLES_NOURRICIERES.size;

type VilleLue = Pick<SettlementBlockData, "population" | "zone" | "history_present">;

/**
 * La ville telle que ses prix la lisent ; `null` : le monde est resté au
 * réglage simple. `marche` : son marché du jour, quand l'appelant l'a ; sinon
 * les vivres tels que son présent les garde.
 */
export function villeDesServices(ville: VilleLue, jour: { marche?: Pick<Marche, FamilleDeDenree> | null; passages?: ReadonlySet<GenreDePassage> } = {}): VilleDesServices | null {
  const s = ville.history_present?.services;
  if (!s) return null;
  const epidemie = ville.history_present?.epidemic;
  return {
    taille: tailleDuLieu(ville),
    richesse: s.wealth,
    vivres: jour.marche ? moyenneDesVivres(jour.marche) : s.food,
    ...(jour.marche ? { grain: jour.marche.grain.facteur } : {}),
    passages: jour.passages ?? new Set(),
    epidemie: epidemie != null && epidemie.end === null,
    travail: { journee: s.labour, qualifie: s.skilled },
  };
}

function valeurDuTerme(v: VilleDesServices, terme: Terme, service: Service, quartier: WardKind | null): number {
  switch (terme) {
    case "wealth":
      return v.richesse;
    case "size":
      return DE_LA_TAILLE[v.taille];
    case "food":
      return Math.sqrt(service === "stable" ? (v.grain ?? v.vivres) : v.vivres);
    case "crowd":
      return v.epidemie ? 1 : Math.max(1, ...[...v.passages].map((g) => DU_PASSAGE[g]));
    case "ward":
      return quartier === null ? 1 : DU_QUARTIER[quartier];
  }
}

/** Ce que ce service coûte ici, rapporté au prix des règles : de 0,6 à 2. `quartier` : `null`, on ne sait pas où, le prix ordinaire de la ville. */
export function facteurDesServices(v: VilleDesServices | null, service: Service, quartier: WardKind | null = null): number {
  if (v === null) return 1;
  return borner(
    TERMES_DU_SERVICE[service].reduce((f, t) => f * borner(valeurDuTerme(v, t, service, quartier), BORNES_DU_TERME[t]), 1),
    BORNES_DU_SERVICE
  );
}

/** Le prix d'un service, au cuivre près. Un prix écrit à la main l'emporte toujours, sans facteur. */
export function prixDuService(p: { reglesCp: number; ecritCp?: number | null; ville: VilleDesServices | null; service: Service; quartier?: WardKind | null }): number {
  return p.ecritCp ?? Math.round(p.reglesCp * facteurDesServices(p.ville, p.service, p.quartier ?? null));
}

/** La table des règles, le train de vie au prix d'ici (V4-351) ; inchangée au réglage simple. */
export function tablesDIci(v: VilleDesServices | null, quartier: WardKind | null, tables: TablesDeServices = SERVICES_SRD): TablesDeServices {
  if (v === null) return tables;
  const f = facteurDesServices(v, "lifestyle", quartier);
  return { ...tables, trainDeVieCp: Object.fromEntries(Object.entries(tables.trainDeVieCp).map(([p, cp]) => [p, Math.round(cp * f)])) as TablesDeServices["trainDeVieCp"] };
}

// ——— Le gage du jour —————————————————————————————————————————————————————————

const facteurDuGage = (v: VilleDesServices | null, qualifie: boolean): number =>
  v === null ? 1 : borner(borner(v.richesse, BORNES_DU_TERME.wealth) * (qualifie ? v.travail.qualifie : v.travail.journee), BORNES_DU_GAGE);

/** **Le** prix d'une journée de travail ici, en cuivre : pour qui engage, pour qui travaille, et pour ce que gagnent les gens. */
export function gageDuJour(v: VilleDesServices | null, qualifie: boolean, tables: TablesDeServices = SERVICES_SRD): number {
  return Math.round((qualifie ? tables.gagesCp.qualifie : tables.gagesCp.sansFormation) * facteurDuGage(v, qualifie));
}

/** Ce que paie une journée de manœuvre, en journées de vie pauvre. Vaut 1 dans la table des règles. */
export function rapportDeVie(v: VilleDesServices | null, tables: TablesDeServices = SERVICES_SRD): number {
  return (tables.gagesCp.sansFormation * facteurDuGage(v, false)) / (tables.trainDeVieCp.pauvre * facteurDesServices(v, "lifestyle"));
}

/** Au-dessus, qui travaille vit modestement et met de côté ; en dessous, une journée de travail ne paie plus une journée de vie. */
export const RAPPORT_AISE = 1.3;
export const RAPPORT_DE_MISERE = 0.8;
/** De combien de crans l'aisance de qui vit de ses bras bouge ici : −1, 0 ou 1. */
export function cranDuRapport(rapport: number): -1 | 0 | 1 {
  return rapport < RAPPORT_DE_MISERE ? -1 : rapport > RAPPORT_AISE ? 1 : 0;
}
