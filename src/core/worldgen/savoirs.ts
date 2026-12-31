import type { FormeDeSociete } from "./groupes";
import type { Ressource } from "./milieu";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Cran } from "./coutumes";
import { MAGIE_CONNUE, PLACES_DE_LA_MAGIE, type PlaceDeLaMagie } from "./puissances";
import type { CleDeTrace } from "./reponses";
import type { Owner, Secteur } from "./travail";

/**
 * V4-343 (`specs/societes.md` §8.2, §8.3, ADR 0206) — les seize savoirs : ce
 * que chacun exige, qui le tient, qui lit. Un savoir reste une trace de la
 * famille « inventer » (`reponses.ts`) ; rien n'est gardé de plus : qui le tient
 * (`keeper`) et qui lit (`lettres`) se déduisent à chaque lecture. Pas d'arbre :
 * aucun savoir n'est le palier d'un autre (seuls les comptes demandent l'écrit,
 * comme une condition et non un rang). Module PUR, que des données et des tables.
 */

/** Le réglage de monde : `simple` (défaut), les onze savoirs d'avant, sans exigence ; `alive`, les seize et ce qu'ils exigent. */
export const CRANS_DE_SAVOIRS = ["simple", "alive"] as const;
export type CranDeSavoirs = (typeof CRANS_DE_SAVOIRS)[number];

/** Les cinq savoirs ajoutés par V4-343, dans l'ordre où ils sont à la fin de `TRACES`. */
export const NOUVEAUX_SAVOIRS = ["shipwrights", "fine_metal", "writing", "accounts", "road_building"] as const satisfies readonly CleDeTrace[];
export const SAVOIRS = ["medicine", "crop_rotation", "irrigation", "sturdy_building", "fortification", "new_trades", "terraces", "healing_circle", "conjured_bread", "called_rain", "magic_school", ...NOUVEAUX_SAVOIRS] as const satisfies readonly CleDeTrace[];
export type Savoir = (typeof SAVOIRS)[number];
const EST_UN_SAVOIR: ReadonlySet<string> = new Set(SAVOIRS);
export const estUnSavoir = (cle: string): cle is Savoir => EST_UN_SAVOIR.has(cle);
const EST_NOUVEAU: ReadonlySet<string> = new Set(NOUVEAUX_SAVOIRS);
export const estUnNouveauSavoir = (cle: string): boolean => EST_NOUVEAU.has(cle);

// ——— Ce qu'un savoir exige (§8.2) ——————————————————————————————————————————

export interface Exigence {
  /** Des champs. */
  champs?: true;
  /** Une eau à retenir (une rivière). */
  eau?: true;
  /** Un port. */
  port?: true;
  /** Des ressources à portée : chaque groupe en demande une au moins. */
  ressources?: readonly (readonly Ressource[])[];
  /** Tant d'âmes au moins. */
  population?: number;
  /** Un temple suffit, à la place de la taille. */
  ouTemple?: true;
  /** De la magie dans la ville, et une loi qui l'admet. */
  magie?: true;
  /** D'autres savoirs déjà là. */
  savoirs?: readonly Savoir[];
  /** Un commerce. */
  commerce?: true;
  /** Un État qui tient deux villes au moins. */
  deuxVilles?: true;
}

const MAGIE: Exigence = { magie: true };
/** Choix maison, d'après la table du §8.2. Le charbon n'existe pas dans les ressources : le bois en tient lieu. */
const EXIGENCES: Readonly<Record<Savoir, Exigence>> = {
  crop_rotation: { champs: true },
  irrigation: { champs: true, eau: true },
  terraces: { champs: true },
  sturdy_building: { ressources: [["stone", "timber"]] },
  fortification: { ressources: [["stone", "timber"]] },
  medicine: { population: 2_000 },
  new_trades: { population: 3_000 },
  healing_circle: MAGIE,
  conjured_bread: MAGIE,
  called_rain: MAGIE,
  magic_school: MAGIE,
  shipwrights: { port: true, ressources: [["timber"]] },
  fine_metal: { ressources: [["metal"], ["timber"]], population: 1_000 },
  writing: { population: 1_000, ouTemple: true },
  accounts: { savoirs: ["writing"], commerce: true },
  road_building: { ressources: [["stone"]], deuxVilles: true },
};
export const exigencesDe = (s: Savoir): Exigence => EXIGENCES[s];

/** Ce que la ville réunit, tel que les exigences le lisent. */
export interface VilleDuSavoir {
  population: number;
  ressources: ReadonlySet<Ressource>;
  champs: boolean;
  eau: boolean;
  port: boolean;
  temple: boolean;
  /** De 0 à 1. */
  magie: number;
  magieInterdite: boolean;
  commerce: boolean;
  /** Les villes que tient son État (1 pour une ville libre). */
  villesDeLEtat: number;
  savoirs: ReadonlySet<string>;
}

/** Des champs : la terre nourrit au moins le cinquième d'une bonne terre à blé. Un commerce : tant d'âmes, ou un port (choix maison). */
export const CHAMPS_MINIMUM = 0.2;
export const COMMERCE_MINIMUM = 2_000;

/** La ville réunit-elle ce que le savoir exige ? Sans cela il ne naît pas ici, et n'y arrive pas. */
export const peutTenir = (v: VilleDuSavoir, s: Savoir): boolean => ceQuiManque(v, s) === null;

/** La première chose qui manque à la ville pour tenir ce savoir ; `null` : elle réunit tout. */
export function ceQuiManque(v: VilleDuSavoir, s: Savoir): keyof Exigence | null {
  const x = EXIGENCES[s];
  if (x.champs && !v.champs) return "champs";
  if (x.eau && !v.eau) return "eau";
  if (x.port && !v.port) return "port";
  if (x.ressources && !x.ressources.every((groupe) => groupe.some((r) => v.ressources.has(r)))) return "ressources";
  if (x.population !== undefined && v.population < x.population && !(x.ouTemple && v.temple)) return "population";
  if (x.magie && (v.magie <= 0 || v.magieInterdite)) return "magie";
  if (x.savoirs && !x.savoirs.every((k) => v.savoirs.has(k))) return "savoirs";
  if (x.commerce && !v.commerce) return "commerce";
  if (x.deuxVilles && v.villesDeLEtat < 2) return "deuxVilles";
  return null;
}

// ——— Qui le tient (§8.3) ————————————————————————————————————————————————————

export const KEEPERS = ["state", "guild_secret", "clergy", "people", "trade", "everyone"] as const;
export type Keeper = (typeof KEEPERS)[number];

/** Le secteur qui vit de chaque savoir (§5.3) ; sans secteur, le savoir ne fait vivre aucun métier. Choix maison. */
export const SECTEUR_DU_SAVOIR: Readonly<Partial<Record<Savoir, Secteur>>> = {
  crop_rotation: "land",
  irrigation: "land",
  terraces: "land",
  sturdy_building: "workshops",
  new_trades: "workshops",
  shipwrights: "workshops",
  fine_metal: "workshops",
  accounts: "trade",
};

export interface VilleDuDetenteur {
  forme: FormeDeSociete;
  /** Qui possède chaque secteur (V4-332) ; vide là où le travail ne se lit pas. */
  proprietaires: Partial<Record<Secteur, Owner>>;
  /** Le poids de chaque secteur ; un secteur absent ne fait vivre personne. */
  poids: Partial<Record<Secteur, number>>;
  temple_order: boolean;
  /** Le savoir est venu d'ailleurs (la trace le dit). */
  venuDAilleurs: boolean;
  /** La ville a un peuple minoritaire à quartier (§2.2). */
  peupleAQuartier: boolean;
}

const D_ETAT_CHEZ_LES_SCRIBES: ReadonlySet<Savoir> = new Set(["writing", "accounts", "fortification", "road_building"]);
const SECRETS_DE_GUILDE: ReadonlySet<Savoir> = new Set(["fine_metal", "shipwrights", "new_trades", "sturdy_building"]);
const DU_CLERGE: ReadonlySet<Savoir> = new Set(["medicine", "writing", "called_rain"]);

/** La table du §8.3, dans son ordre : la première ligne vraie l'emporte. */
const TABLE_DES_KEEPERS: readonly (readonly [Keeper, (v: VilleDuDetenteur, s: Savoir) => boolean])[] = [
  ["state", (v, s) => proprietaireDe(v, s) === "crown" || (v.forme === "scribal" && D_ETAT_CHEZ_LES_SCRIBES.has(s))],
  ["guild_secret", (v, s) => proprietaireDe(v, s) === "guild" && SECRETS_DE_GUILDE.has(s)],
  ["clergy", (v, s) => v.forme === "temple" || (v.temple_order && DU_CLERGE.has(s))],
  ["people", (v) => v.venuDAilleurs && v.peupleAQuartier],
  ["trade", (v, s) => (v.poids[SECTEUR_DU_SAVOIR[s] ?? "trade"] ?? 0) > 0 && SECTEUR_DU_SAVOIR[s] !== undefined],
];
function proprietaireDe(v: VilleDuDetenteur, s: Savoir): Owner | undefined {
  const secteur = SECTEUR_DU_SAVOIR[s];
  return secteur === undefined ? undefined : v.proprietaires[secteur];
}

/** Qui tient le savoir `s` dans cette ville. */
export function keeperDe(v: VilleDuDetenteur, s: Savoir): Keeper {
  for (const [k, quand] of TABLE_DES_KEEPERS) if (quand(v, s)) return k;
  return "everyone";
}
/** Un savoir gardé : il ne passe pas aux voisines, et le livrer est un délit là où il est gardé (§8.3, §6.2). */
export const estGarde = (k: Keeper): boolean => k === "state" || k === "guild_secret";

// ——— Qui lit (§8.3) ——————————————————————————————————————————————————————————

export const LETTRES = ["none", "few", "trades", "many"] as const;
export type Lettres = (typeof LETTRES)[number];

export interface VilleQuiLit {
  /** Qui tient l'écrit ; `null` : il n'est pas là. */
  ecrit: Keeper | null;
  forme: FormeDeSociete;
  /** Les comptes sont là. */
  comptes: boolean;
  /** Une école (`school`). */
  ecole: boolean;
  /** La valeur `knowledge` est haute. */
  savoirHaut: boolean;
}

/** Le cran de lecture de la ville : la première ligne vraie, du plus large au plus étroit. */
export function lettres(v: VilleQuiLit): Lettres {
  if (v.ecrit === null) return "none";
  const atous = v.ecrit === "everyone" || v.ecrit === "trade" || v.ecrit === "people";
  if (v.ecole && v.savoirHaut && atous) return "many";
  if (v.forme === "merchant" || v.comptes || atous) return "trades";
  return "few";
}

export const LANGUES_DE_L_ECRIT = ["people", "state", "faith"] as const;
export type LangueDeLEcrit = (typeof LANGUES_DE_L_ECRIT)[number];

/**
 * En quelle langue on lit : celle de la foi quand un clergé tient l'écrit ; celle
 * de l'État quand l'écrit est venu d'ailleurs ; sinon celle du peuple. Un monde
 * à une seule langue lit partout la même. `null` : personne ne lit.
 */
export function langueDeLEcrit(v: { ecrit: Keeper | null; venuDAilleurs: boolean; distinctes: boolean }): LangueDeLEcrit | null {
  if (v.ecrit === null) return null;
  if (!v.distinctes) return "people";
  if (v.ecrit === "clergy") return "faith";
  return v.venuDAilleurs ? "state" : "people";
}

// ——— Comment un savoir voyage, se perd et revient (V4-344, §8.4 à §8.6) ——————————

/** Les porteurs d'un savoir, hors du voisinage (qui ne s'écrit pas) ; le livre attend le jeu (V4-345). */
export const PORTEURS = ["exile", "captives", "marriage", "pact", "school", "conquest", "temple"] as const;
export type Porteur = (typeof PORTEURS)[number];

/** Ce que chaque porteur peut porter (§8.4). */
const CE_QUE_PORTE: Readonly<Record<Porteur | "voisinage", (k: Keeper) => boolean>> = {
  voisinage: (k) => k === "everyone" || k === "trade",
  exile: () => true,
  captives: (k) => k === "trade" || k === "guild_secret",
  marriage: (k) => k === "guild_secret",
  pact: (k) => k === "state",
  school: (k) => !estGarde(k),
  conquest: (k) => k === "state",
  temple: (k) => k === "clergy",
};
/** Ce porteur peut-il porter un savoir tenu ainsi ? Le voisinage ne porte que ce que tout le monde ou un métier sait. */
export const portePar = (p: Porteur | "voisinage", k: Keeper): boolean => CE_QUE_PORTE[p](k);

/** V4-345 — ce que seul le jeu fait : un livre passe de main en main, une personne enseigne ce qu'elle sait. L'un et l'autre portent tout. */
export type PorteurEnJeu = Porteur | "book" | "person";

export type IssueDuPassage = "prend" | "deja" | "refuse" | "manque";
/**
 * V4-345 — un savoir arrive dans une ville : la même règle pour des gens chassés
 * de chez eux, dans l'histoire, et pour le personnage, en jeu. `keeper` : qui le
 * tenait là d'où il vient ; `null` : personne (une ruine), ou déjà regardé.
 */
export function issueDuPassage(p: { porteur: PorteurEnJeu; keeper: Keeper | null; deja: boolean; admise: () => boolean }): IssueDuPassage {
  if (p.deja) return "deja";
  if (p.porteur !== "book" && p.porteur !== "person" && p.keeper !== null && !portePar(p.porteur, p.keeper)) return "refuse";
  return p.admise() ? "prend" : "manque";
}

/** Pourquoi un savoir s'efface : il ne sert plus (ce qu'il exige manque depuis vingt ans), ou ceux qui le tenaient sont partis. */
export const PERTES_DE_SAVOIR = ["unused", "holders_left"] as const;
export type PerteDeSavoir = (typeof PERTES_DE_SAVOIR)[number];
/** Ce qu'il exige manque depuis tant d'années : il ne sert plus. */
export const ANS_SANS_USAGE = 20;

// ——— La magie courante (§8.7) ———————————————————————————————————————————————

/**
 * V4-344 — la magie courante : la ville a de vrais mages (`MAGIE_CONNUE`) et
 * la loi ne l'a pas bannie. Elle seule rappelle un mort et contraint la vérité.
 */
export const magieCourante = (magie: number, bannie: boolean): boolean => magie >= MAGIE_CONNUE && !bannie;
/** La même, d'après la place de la magie sur une page. */
export const placeCourante = (place: PlaceDeLaMagie | undefined, bannie: boolean): boolean =>
  place !== undefined && PLACES_DE_LA_MAGIE.indexOf(place) >= PLACES_DE_LA_MAGIE.indexOf("known") && !bannie;

/** Ce que la vérité contrainte ajoute à la réprobation de la torture pour savoir : on peut s'en passer (choix maison). */
export const SURCROIT_DE_LA_TORTURE = 0.2;

/** La chance qu'un rappel réussisse et que le mort l'accepte, selon la place de la magie (choix maison). */
export const CHANCE_DU_RAPPEL: Readonly<Record<"known" | "everywhere", number>> = { known: 0.4, everywhere: 0.6 };
/** Combien d'années vit encore qui a été rappelé : de tant à tant de plus (choix maison). */
export const ANS_APRES_LE_RAPPEL = [3, 10] as const;
/**
 * Le rappel d'un mort se tente seulement là où la pratique est au plus « mal
 * vue » : mise au ban, punie ou impensable, personne n'ose.
 */
export const RAPPEL_PERMIS: ReadonlySet<Cran> = new Set<Cran>(["due", "accepted", "private", "frowned"]);

/** La magie courante d'une page : le réglage `savoirs` vit dans son monde, ses mages sont connus, la loi ne les a pas bannis. */
export function magieCouranteDeLaVille(ville: Pick<SettlementBlockData, "history_present">): boolean {
  const h = ville.history_present;
  return h?.knowledge === 1 && placeCourante(h.magic, (h.traces ?? []).some((t) => t.key === "magic_ban"));
}
