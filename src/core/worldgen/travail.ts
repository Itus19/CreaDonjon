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

/** V4-334 — un secteur tel que l'histoire l'a laissé au présent, sur la page de la ville. */
export const zSecteurPresent = z.object({ sector: z.enum(SECTEURS), owner: z.enum(OWNERS), bond: z.enum(BONDS), wage_setter: z.enum(WAGE_SETTERS), entry: z.enum(ENTRIES) });
export type SecteurPresent = z.infer<typeof zSecteurPresent>;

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
  lois?: { wage_cap?: boolean; enclosure?: boolean };
  /** V4-333 (§5.6) : les bras manquent (un cinquième des gens perdu en dix ans) ou abondent (la ville est à saturation). */
  bras?: Bras;
  /** V4-333 (§5.9) : des morts relevés, ou des constructs, travaillent ici à la place des gens. */
  mortsAuTravail?: boolean;
  constructs?: boolean;
  ecrit?: LabourEcrit;
}

export const BRAS = ["short", "plenty"] as const;
export type Bras = (typeof BRAS)[number];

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
/** Les morts et les constructs comptent comme une part asservie qui ne se révolte ni ne fuit (§5.9, choix maison). */
export const PART_DES_MORTS = 0.15;
/** Au-dessous, on sait qui est de la commune (Ostrom, §5.6). */
export const AMES_D_UNE_COMMUNE = 2_000;

/** La part qui travaille sans être libre : les asservis, et les morts ou les constructs qui ont pris des places. */
const tenus = (v: VilleDuTravail) => v.asservis + (v.mortsAuTravail === true ? PART_DES_MORTS : 0) + (v.constructs === true ? PART_DES_MORTS : 0);

/**
 * Les trois conditions qui font tenir un commun (§5.6, d'après Ostrom) : on
 * sait qui en est, ceux qui en usent en font la règle, l'autorité au-dessus le
 * reconnaît. Qu'une seule tombe, et le commun passe à une maison.
 */
export function communTient(v: Pick<VilleDuTravail, "population" | "forme" | "valeurs" | "lois">): boolean {
  const onSaitQuiEnEst = v.population < AMES_D_UNE_COMMUNE || v.forme === "bands" || v.forme === "lineages";
  return onSaitQuiEnEst && !basse(v, "mutual_aid") && v.lois?.enclosure !== true;
}

// ——— D'où vient chaque axe (§5.3) ————————————————————————————————————————————

function ownerDe(v: VilleDuTravail, s: Secteur): Owner {
  const o = ownerDeLaTable(v, s);
  return o === "commons" && !communTient(v) ? "house" : o;
}

function ownerDeLaTable(v: VilleDuTravail, s: Secteur): Owner {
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
  const b = bondDeLaTable(v, s, owner);
  // §5.6 : quand les bras manquent, la terre se paie à gages ; quand ils abondent, les gages cèdent au loyer et à la pièce.
  if (v.bras === "short" && s === "land" && (b === "bonded" || b === "tenancy")) return "wage";
  if (v.bras === "plenty" && b === "wage" && (s === "land" || s === "workshops")) return s === "land" ? "tenancy" : "putting_out";
  return b;
}

function bondDeLaTable(v: VilleDuTravail, s: Secteur, owner: Owner): Bond {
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
      if (tenus(v) > PART_QUI_ASSERVIT || (admise(v, "serfdom") && s === "land")) return "bonded";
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

/** Le seul propriétaire d'un secteur, sans le reste de son régime (V4-233 : l'histoire ne demande souvent que lui). */
export const proprietaireDuSecteur = (v: VilleDuTravail, s: Secteur): Owner => v.ecrit?.[s]?.owner ?? ownerDe(v, s);

/** Le régime d'un secteur. Un axe écrit par le MJ l'emporte, et les axes suivants se déduisent d'après lui. */
export function regimeDeTravail(v: VilleDuTravail, s: Secteur): RegimeDeTravail {
  const e = v.ecrit?.[s];
  const owner = proprietaireDuSecteur(v, s);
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

// ——— Le prix du travail et le visage du grief (§5.10) ———————————————————————————

/** Le prix du travail bouge d'au plus trois dixièmes (choix maison). */
export const ECART_DU_PRIX = 0.3;
/** La guilde paie ses membres au-dessus du marché. */
const PRIME_DE_LA_GUILDE = 0.1;

/**
 * Ce que vaut le travail dans ce secteur, rapporté aux gages ordinaires de
 * V4-97 : les bras qui manquent le font monter, ceux qui abondent le font
 * baisser ; l'usage ne bouge pas ; la couronne plafonne sous `wage_cap` ; la
 * guilde paie ses membres plus haut. Borné à ±30 %.
 */
export function facteurDuPrixDuTravail(v: VilleDuTravail, s: Secteur): number {
  const r = regimeDeTravail(v, s);
  const marche = v.bras === "short" ? 1 + ECART_DU_PRIX : v.bras === "plenty" ? 1 - ECART_DU_PRIX : 1;
  const f = r.wage_setter === "custom" ? 1 : r.wage_setter === "crown" ? Math.min(1, marche) : r.wage_setter === "guild" ? marche + PRIME_DE_LA_GUILDE : marche;
  return Math.min(1 + ECART_DU_PRIX, Math.max(1 - ECART_DU_PRIX, f));
}

/** Le visage que prend le grief de qui travaille, selon le lien (§5.10) ; l'échelle de la contestation ne change pas. */
export const VISAGES_DU_GRIEF = ["strike", "withheld_dues", "sabotage", "journeymen_leave", "flight"] as const;
export type VisageDuGrief = (typeof VISAGES_DU_GRIEF)[number];
const VISAGE: Readonly<Partial<Record<Bond, VisageDuGrief>>> = { wage: "strike", tenancy: "withheld_dues", putting_out: "sabotage", apprenticeship: "journeymen_leave", bonded: "flight" };
export const visageDuGrief = (b: Bond): VisageDuGrief | null => VISAGE[b] ?? null;

/** Le lien du secteur qui pèse le plus dans la ville : celui de « qui travaille ». `null` : la ville n'a aucun secteur. */
export function lienDominant(v: VilleDuTravail): Bond | null {
  let meilleur: Secteur | null = null;
  for (const s of SECTEURS) if (v.poids[s] > 0 && (meilleur === null || v.poids[s] > v.poids[meilleur])) meilleur = s;
  return meilleur === null ? null : regimeDeTravail(v, meilleur).bond;
}

// ——— Ce qui fait changer un régime (§5.6) ———————————————————————————————————————

/** Les causes d'un changement, dans l'ordre où on les essaie. */
export const CAUSES_DU_TRAVAIL = ["hands_short", "hands_plenty", "enclosure", "wage_cap", "edict", "guild", "captives", "bonded_fade", "abolition", "dead_labour", "constructs", "commons_lost", "values"] as const;
export type CauseDuTravail = (typeof CAUSES_DU_TRAVAIL)[number];

/** Ce que chaque cause fait passer de la ville d'après dans celle d'avant. */
const ESSAIS: readonly [CauseDuTravail, (avant: VilleDuTravail, apres: VilleDuTravail) => VilleDuTravail][] = [
  ["hands_short", (a, b) => ({ ...a, bras: b.bras })],
  ["enclosure", (a, b) => ({ ...a, lois: { ...a.lois, enclosure: b.lois?.enclosure } })],
  ["wage_cap", (a, b) => ({ ...a, lois: { ...a.lois, wage_cap: b.lois?.wage_cap } })],
  ["edict", (a, b) => ({ ...a, politiques: b.politiques })],
  ["guild", (a, b) => ({ ...a, institutions: b.institutions })],
  ["captives", (a, b) => ({ ...a, asservis: b.asservis })],
  ["abolition", (a, b) => ({ ...a, servitude: b.servitude })],
  ["dead_labour", (a, b) => ({ ...a, mortsAuTravail: b.mortsAuTravail })],
  ["constructs", (a, b) => ({ ...a, constructs: b.constructs })],
  ["commons_lost", (a, b) => ({ ...a, population: b.population })],
];

const memeRegime = (x: RegimeDeTravail, y: RegimeDeTravail) => x.owner === y.owner && x.bond === y.bond && x.wage_setter === y.wage_setter && x.entry === y.entry;

/**
 * Le premier secteur dont le régime a changé entre deux lectures de la ville,
 * et la cause : le premier fait qui, changé seul, suffit à le faire changer.
 * Une part asservie qui monte vient des captifs, une part qui fond de la paix
 * (`bonded_fade`) ; une loi de servitude qui change, de l'abolition ; ce que rien de cela n'explique tient
 * aux valeurs (ou à la forme, qui en découle). `seul` : ne regarder que ce
 * secteur. `null` : rien n'a bougé.
 */
export function changementDuTravail(avant: VilleDuTravail, apres: VilleDuTravail, seul?: Secteur): { secteur: Secteur; de: RegimeDeTravail; a: RegimeDeTravail; cause: CauseDuTravail } | null {
  for (const s of seul === undefined ? SECTEURS : [seul]) {
    if (apres.poids[s] <= 0 || avant.poids[s] <= 0) continue;
    const de = regimeDeTravail(avant, s);
    const a = regimeDeTravail(apres, s);
    if (memeRegime(de, a)) continue;
    let cause: CauseDuTravail = "values";
    for (const [c, essai] of ESSAIS) {
      if (memeRegime(regimeDeTravail(essai(avant, apres), s), de)) continue;
      cause = c === "hands_short" ? (apres.bras === "plenty" || (apres.bras === undefined && avant.bras === "short") ? "hands_plenty" : "hands_short") : c === "captives" && apres.asservis < avant.asservis ? "bonded_fade" : c;
      break;
    }
    return { secteur: s, de, a, cause };
  }
  return null;
}

// ——— Ce que la magie change au travail (§5.9) ———————————————————————————————————

/** Des morts relevés travaillent là où les relever est au plus « mal vu » et où quelqu'un sait le faire. */
export const mortsAuTravail = (relever: "admise" | "mal_vue" | "interdite", savoir: boolean): boolean => relever !== "interdite" && savoir;
/** Des constructs, dans une ville riche où l'ouvrage et le savoir sont hauts. */
export const constructsAuTravail = (v: Pick<VilleDuTravail, "valeurs">, richesse: number): boolean => richesse >= 0.3 && haute(v, "craft") && haute(v, "knowledge");

/** Une espèce vit au moins tant pour qu'une maîtrise ne se libère pas ; une autre si peu qu'elle n'y arrivera jamais. */
export const VIE_DES_MAITRES = 250;
export const VIE_COURTE = 100;
/**
 * Les maîtres à longue vie (§5.9) : la guilde de la ville est tenue par un
 * peuple qui vit trois siècles, et un autre peuple, de vie courte, fait au
 * moins un cinquième des gens : ses compagnons ne passeront jamais maîtres.
 */
export function maitresALongueVie(v: VilleDuTravail, peuples: readonly { part: number; vie: number; regne: boolean }[]): boolean {
  if (v.poids.workshops <= 0 || regimeDeTravail(v, "workshops").owner !== "guild") return false;
  const maitres = peuples.find((p) => p.regne);
  return maitres !== undefined && maitres.vie >= VIE_DES_MAITRES && peuples.some((p) => !p.regne && p.vie < VIE_COURTE && p.part >= 0.2);
}
