import { z } from "zod";
import type { FamilleDeDenree } from "../economie/familles";
import type { Politique } from "../economie/politiques";
import type { FormeDeSociete } from "./groupes";
import type { Parente } from "./parente";
import type { Regime } from "./regimeAxes";
import { ADMISE, statutDeForme, type FormeDeServitude } from "./servitude";
import type { CleDInstitution } from "./societe";
import { rangDeValeur, type Valeur } from "./valeurs";

/**
 * V4-332 (`specs/societes.md` §5.2 à §5.5 et §5.7, ADR 0203) — comment on
 * travaille dans une ville : pour chacun de ses secteurs, qui possède, sur
 * quel lien on travaille, qui fixe le prix du travail et qui a le droit
 * d'exercer ; la part de ce que retient « qui possède » ; et les portes du
 * secours, pour qui n'a pas de revenu. Rien n'est gardé ni tiré : des tables
 * ordonnées, la première ligne vraie l'emporte. Toutes les tables sont des
 * choix maison (§5.13).
 *
 * Le moteur répartit ; il ne juge pas : aucun régime n'est « plus productif »
 * qu'un autre, et ni la récolte ni l'abondance ne lisent `owner` ou `bond`.
 *
 * Module PUR.
 */

/** Le réglage `travail` d'un monde : le monde d'avant ce ticket (aucun axe lu), ou des régimes de travail lus par l'histoire. */
export const CRANS_DE_TRAVAIL = ["simple", "alive"] as const;
export type CranDeTravail = (typeof CRANS_DE_TRAVAIL)[number];

// ——— Les secteurs et les axes ———————————————————————————————————————————————

export const SECTEURS = ["land", "wilds", "mines", "workshops", "trade"] as const;
export type Secteur = (typeof SECTEURS)[number];

/** Chaque famille dans un seul secteur. Le négoce prend les épices et tout ce qui se revend sans se faire ici. */
export const SECTEUR_DE_LA_FAMILLE: Readonly<Record<FamilleDeDenree, Secteur>> = {
  grain: "land",
  produce: "land",
  meat: "land",
  livestock: "land",
  fish: "wilds",
  timber: "wilds",
  stone: "mines",
  iron: "mines",
  salt: "mines",
  precious: "mines",
  cloth: "workshops",
  craft: "workshops",
  drink: "workshops",
  remedies: "workshops",
  luxury: "workshops",
  drugs: "workshops",
  spices: "trade",
};

/** Qui possède : chacun le sien ; un maître ou une maison ; le temple ; le prince ou l'État ; la commune ; la guilde ; une compagnie à parts. */
export const OWNERS = ["self", "house", "temple", "crown", "commons", "guild", "company"] as const;
export type Owner = (typeof OWNERS)[number];
/** Le lien. `bonded` ne nomme aucune forme de servitude : la forme est celle que la ville a déjà (V4-219). */
export const BONDS = ["own_account", "household", "bonded", "tenancy", "apprenticeship", "wage", "putting_out", "cooperative", "service_due"] as const;
export type Bond = (typeof BONDS)[number];
/** Qui fixe le prix du travail. */
export const WAGE_SETTERS = ["custom", "guild", "crown", "market"] as const;
export type WageSetter = (typeof WAGE_SETTERS)[number];
/** Qui a le droit d'exercer : tout le monde ; qui est reçu·e par la guilde ; un groupe (une caste). */
export const ENTRIES = ["open", "guild_closed", "reserved"] as const;
export type Entry = (typeof ENTRIES)[number];

export interface RegimeDeTravail {
  owner: Owner;
  bond: Bond;
  wage_setter: WageSetter;
  entry: Entry;
}

/** Le champ `labour` du bloc `settlement` : le MJ écrit un axe d'un secteur, les autres se déduisent d'après lui. */
const zRegimeEcrit = z.object({ owner: z.enum(OWNERS), bond: z.enum(BONDS), wage_setter: z.enum(WAGE_SETTERS), entry: z.enum(ENTRIES) }).partial().strict();
export const zLabourEcrit = z.object(Object.fromEntries(SECTEURS.map((s) => [s, zRegimeEcrit.optional()])) as Record<Secteur, z.ZodOptional<typeof zRegimeEcrit>>).strict();
export type LabourEcrit = z.infer<typeof zLabourEcrit>;

// ——— Ce qu'on lit d'une ville ————————————————————————————————————————————————

export interface VilleDuTravail {
  forme: FormeDeSociete;
  /** Les vingt-huit valeurs, dans l'ordre de `VALEURS` ; `null` pèse zéro. */
  valeurs: readonly (number | null)[];
  population: number;
  /** L'emprise du pouvoir, de −1 à 1. */
  emprise: number;
  institutions: readonly { cle: CleDInstitution; force: number }[];
  /** Les politiques d'édit en vigueur dans la ville. */
  politiques: readonly { policy: Politique; family: FamilleDeDenree }[];
  /** La loi de servitude de l'État (rangs de `FORMES_DE_SERVITUDE`) ; `null` : on n'en sait rien, rien n'est admis. */
  servitude: readonly number[] | null;
  /** La part de la ville tenue par une forme dure, de 0 à 1. */
  asservis: number;
  /** Le poids de chaque secteur dans ce que la ville fait vivre ; un secteur à zéro n'y est pas. */
  poids: Readonly<Record<Secteur, number>>;
  /** Qui recueille qui reste seul (axe `care` de la parenté, §4.6) ; absent : on ne sait pas, personne. */
  care?: Parente["care"];
  /** Qui a voix (axe du régime, §2.4) ; absent : un monde où la politique est restée simple, personne. */
  voice?: Regime["voice"];
  /** Ce que la rente de l'État (tribut, régie, péage, butin) rapporte par tête, en années du pain d'une personne. */
  renteParTete?: number;
  /** Les lois du travail du §5.7 en vigueur (V4-333). */
  lois?: { wage_cap?: boolean };
  ecrit?: LabourEcrit;
}

/** « Haute » au-dessus, « basse » au-dessous de l'opposé : le seuil de la parenté (§4.3), que la page garde au dixième. */
const SEUIL = 0.25;
const val = (v: Pick<VilleDuTravail, "valeurs">, cle: Valeur) => v.valeurs[rangDeValeur(cle)] ?? 0;
const haute = (v: Pick<VilleDuTravail, "valeurs">, cle: Valeur) => val(v, cle) >= SEUIL;
const basse = (v: Pick<VilleDuTravail, "valeurs">, cle: Valeur) => val(v, cle) <= -SEUIL;
const a = (v: Pick<VilleDuTravail, "institutions">, cle: CleDInstitution) => v.institutions.some((i) => i.cle === cle && i.force > 0);
const admise = (v: Pick<VilleDuTravail, "servitude">, f: FormeDeServitude) => v.servitude !== null && statutDeForme(v.servitude, f) === ADMISE;
const edit = (v: Pick<VilleDuTravail, "politiques">, p: (x: VilleDuTravail["politiques"][number]) => boolean) => v.politiques.some(p);
const regieOuMonopole = (x: { policy: Politique }) => x.policy === "state_run" || x.policy === "monopoly";

/** Au plus haut de son emprise, le pouvoir tient aussi le bois et l'eau (`empriseDe` : `mobilizes`). */
const EMPRISE_AU_PLUS_HAUT = 0.7;
/** Au-delà, une compagnie à parts tient le négoce là où l'on aime le commerce. */
const GRANDE_VILLE = 10_000;
/** Au-delà de ce cinquième, la part asservie fait tourner ce que tient une maison. */
const PART_QUI_ASSERVIT = 0.2;

// ——— D'où vient chaque axe (§5.3) ————————————————————————————————————————————

function ownerDe(v: VilleDuTravail, s: Secteur): Owner {
  const f = v.forme;
  switch (s) {
    case "land":
      if (f === "temple") return "temple";
      if (f === "bands" || f === "lineages" || (haute(v, "mutual_aid") && basse(v, "rank"))) return "commons";
      if (edit(v, (x) => x.policy === "state_run" && x.family === "grain")) return "crown";
      if (f === "slave" || f === "castes" || haute(v, "rank")) return "house";
      return "self";
    case "wilds":
      if (v.emprise >= EMPRISE_AU_PLUS_HAUT) return "crown";
      if (haute(v, "rank")) return "house";
      return "commons";
    case "mines":
      if (edit(v, (x) => regieOuMonopole(x) && SECTEUR_DE_LA_FAMILLE[x.family] === "mines")) return "crown";
      if (f === "merchant") return "company";
      if (f === "bands" || f === "lineages") return "commons";
      return "house";
    case "workshops":
      if (a(v, "craft_guilds")) return "guild";
      if (f === "temple") return "temple";
      if (f === "slave" || haute(v, "commerce")) return "house";
      return "self";
    case "trade":
      // Choix maison : la régie d'une denrée tient aussi son négoce, quelle que soit la famille (le sel de Kharsel).
      if (edit(v, regieOuMonopole)) return "crown";
      if (a(v, "merchant_guild")) return "guild";
      if (haute(v, "commerce") && v.population > GRANDE_VILLE) return "company";
      return "self";
  }
}

function bondDe(v: VilleDuTravail, s: Secteur, owner: Owner): Bond {
  switch (owner) {
    case "self":
      return haute(v, "kinship") ? "household" : "own_account";
    case "commons":
      return v.forme === "bands" || v.forme === "lineages" ? "service_due" : "cooperative";
    case "guild":
      return "apprenticeship";
    case "company":
      return "wage";
    case "house":
      if (v.asservis > PART_QUI_ASSERVIT || (admise(v, "serfdom") && s === "land")) return "bonded";
      if (s === "land") return "tenancy";
      if (s === "workshops") return "putting_out";
      return "wage";
    case "temple":
      if (admise(v, "temple_servitude")) return "bonded";
      return s === "land" ? "tenancy" : "service_due";
    case "crown":
      return admise(v, "corvee") || admise(v, "penal_labour") ? "bonded" : "wage";
  }
}

const PRIX_DE_L_USAGE: ReadonlySet<Bond> = new Set(["household", "service_due", "tenancy", "bonded"]);

function wageSetterDe(v: VilleDuTravail, bond: Bond): WageSetter {
  if (v.lois?.wage_cap === true) return "crown";
  if (bond === "apprenticeship") return "guild";
  if (basse(v, "novelty") || PRIX_DE_L_USAGE.has(bond)) return "custom";
  return "market";
}

/** §5.7 : la caste tient son métier ; la guilde ferme le sien, et la licence d'un édit aussi. */
function entryDe(v: VilleDuTravail, s: Secteur, owner: Owner): Entry {
  if (v.forme === "castes") return "reserved";
  if (owner === "guild" || edit(v, (x) => x.policy === "licensed" && SECTEUR_DE_LA_FAMILLE[x.family] === s)) return "guild_closed";
  return "open";
}

/** Le régime d'un secteur. Un axe écrit par le MJ l'emporte, et les axes suivants se déduisent d'après lui. */
export function regimeDeTravail(v: VilleDuTravail, s: Secteur): RegimeDeTravail {
  const e = v.ecrit?.[s];
  const owner = e?.owner ?? ownerDe(v, s);
  const bond = e?.bond ?? bondDe(v, s, owner);
  return { owner, bond, wage_setter: e?.wage_setter ?? wageSetterDe(v, bond), entry: e?.entry ?? entryDe(v, s, owner) };
}

/** Les régimes des secteurs que la ville a, dans l'ordre de `SECTEURS`. */
export function regimesDeTravail(v: VilleDuTravail): Partial<Record<Secteur, RegimeDeTravail>> {
  const out: Partial<Record<Secteur, RegimeDeTravail>> = {};
  for (const s of SECTEURS) if (v.poids[s] > 0) out[s] = regimeDeTravail(v, s);
  return out;
}

/**
 * Le poids de chaque secteur d'après ce que la ville produit de chaque famille
 * (`productionDe`, de 0 à 4). Les cartes ne nomment presque jamais les métiers
 * d'une ville : la production, elle, est toujours là. Le négoce ajoute un cran
 * dans une vraie ville, qui revend ce qu'elle ne fait pas (choix maison).
 */
export const VILLE_QUI_REVEND = 2_000;
export function poidsDesSecteurs(production: Readonly<Record<FamilleDeDenree, number>>, population: number): Record<Secteur, number> {
  const p: Record<Secteur, number> = { land: 0, wilds: 0, mines: 0, workshops: 0, trade: 0 };
  for (const [f, n] of Object.entries(production) as [FamilleDeDenree, number][]) p[SECTEUR_DE_LA_FAMILLE[f]] += n;
  p.trade += negoceDeLaVille(population);
  return p;
}
/** Le cran de négoce qu'une vraie ville ajoute à ce qu'elle produit. */
export const negoceDeLaVille = (population: number): number => (population >= VILLE_QUI_REVEND ? 1 : 0);

// ——— La part des possédants (§5.4) ——————————————————————————————————————————

/** Ce que le propriétaire retient du fruit du travail. */
export function partRetenue(r: Pick<RegimeDeTravail, "owner" | "bond">): number {
  switch (r.owner) {
    case "house":
      return r.bond === "bonded" ? 0.6 : r.bond === "tenancy" ? 0.5 : 0.4;
    case "company":
      return 0.4;
    case "guild":
    case "crown":
    case "temple":
      return 0.3;
    case "self":
      return 0.15;
    case "commons":
      return 0.1;
  }
}
/** Ce que retiennent la couronne et le temple va à leur caisse, pas à une classe. */
const A_UNE_CAISSE: ReadonlySet<Owner> = new Set(["crown", "temple"]);

/**
 * La part de la richesse que tient « qui possède » : la moyenne, pondérée par
 * le poids de chaque secteur, de ce que retient le propriétaire. La part de la
 * couronne et du temple n'y entre pas (elle va à une caisse) ; une ville sans
 * secteur vaut zéro.
 */
export function partDesPossedants(v: VilleDuTravail): number {
  let total = 0;
  let retenu = 0;
  for (const s of SECTEURS) {
    const w = v.poids[s];
    if (w <= 0) continue;
    const r = regimeDeTravail(v, s);
    total += w;
    if (!A_UNE_CAISSE.has(r.owner)) retenu += w * partRetenue(r);
  }
  return total > 0 ? retenu / total : 0;
}

// ——— Les portes du secours (§5.5) ———————————————————————————————————————————

/** Dans l'ordre où une personne sans revenu les essaie. */
export const PORTES_DU_SECOURS = ["common_share", "dole", "guild_chest", "temple_share", "kin", "alms"] as const;
export type PorteDuSecours = (typeof PORTES_DU_SECOURS)[number];

/** La rente par tête qui paie le grain : une année de pain par personne (choix maison). */
export const RENTE_QUI_NOURRIT = 1;

const aPartDeChacun = (r: RegimeDeTravail) => r.owner === "commons" && r.bond === "service_due";

/** Les portes que la ville a, dans l'ordre de `PORTES_DU_SECOURS`. */
export function portesDuSecours(v: VilleDuTravail): PorteDuSecours[] {
  const out: PorteDuSecours[] = [];
  const partage = SECTEURS.some((s) => v.poids[s] > 0 && aPartDeChacun(regimeDeTravail(v, s)));
  if (partage) out.push("common_share");
  if ((v.renteParTete ?? 0) >= RENTE_QUI_NOURRIT && v.voice !== undefined && v.voice !== "none") out.push("dole");
  if (a(v, "craft_guilds") || a(v, "merchant_guild")) out.push("guild_chest");
  if ((a(v, "temple_order") || a(v, "relief_house")) && !basse(v, "piety")) out.push("temple_share");
  if (v.care === "kin" || v.care === "house") out.push("kin");
  // Choix maison : là où chacun reçoit sa part, personne ne mendie (les Aulnes, §5.12).
  if (!basse(v, "mutual_aid") && !partage) out.push("alms");
  return out;
}

/** Ce qu'une personne est ici : chaque porte a son public. */
export interface PersonneDevantLeSecours {
  /** Née ici, adoptée, unie ici (§4.9). */
  desNotres: boolean;
  /** Inscrite comme citoyenne (axe `belonging`). */
  citoyen?: boolean;
  membreDeGuilde?: boolean;
  /** Elle a de la parenté dans la ville. */
  parente?: boolean;
}

const OUVRE: Readonly<Record<PorteDuSecours, (p: PersonneDevantLeSecours) => boolean>> = {
  common_share: (p) => p.desNotres,
  dole: (p) => p.citoyen === true,
  guild_chest: (p) => p.membreDeGuilde === true,
  temple_share: () => true,
  kin: (p) => p.parente === true,
  alms: () => true,
};

/** La première porte qui s'ouvre pour elle ; `null` : elle descend les pentes de `condition.ts`. Même fonction pour le personnage et un PNJ. */
export function secoursDe(p: PersonneDevantLeSecours, v: VilleDuTravail): PorteDuSecours | null {
  return portesDuSecours(v).find((porte) => OUVRE[porte](p)) ?? null;
}

// ——— Les métiers impurs (§5.7) ——————————————————————————————————————————————

/** Liste fermée : qui touche les morts, qui tue les bêtes, qui tanne, qui vide les fosses, qui exécute. */
export const METIERS_IMPURS = ["corpse_handling", "slaughter", "tanning", "nightsoil", "execution"] as const;
export type MetierImpur = (typeof METIERS_IMPURS)[number];

/** Les métiers impurs de la ville : les cinq là où le pur compte, aucun ailleurs. */
export function metiersImpurs(v: Pick<VilleDuTravail, "valeurs">): readonly MetierImpur[] {
  return haute(v, "purity") ? METIERS_IMPURS : [];
}
