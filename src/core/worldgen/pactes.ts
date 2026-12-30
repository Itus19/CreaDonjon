import { DE_LA_FAMILLE, type FamilleDeDenree } from "../economie/familles";
import type { Paiement } from "./approvisionnement";
import { deNom } from "./history/lieuxAventure";

/**
 * V4-279 (`specs/societes.md` §3, ADR 0201) — ce qui lie deux États : le
 * catalogue fermé des pactes, la menace qui en fait naître un, et qui signe
 * avec qui. Les pactes vivants sont gardés par `history/sim/pactes.ts` ; le
 * nom en mots et la force d'une alliance ne se gardent jamais.
 *
 * Module PUR.
 */

/** Le réglage du monde : l'entente chiffrée d'avant, ou des pactes nommés. */
export const CRANS_DE_DIPLOMATIE = ["simple", "alive"] as const;
export type CranDeDiplomatie = (typeof CRANS_DE_DIPLOMATIE)[number];

/** Ceux que le moteur connaît aujourd'hui ; les autres du §3.3 s'ajoutent à la fin, avec leur code. */
export const GENRES_DE_PACTE = ["defence", "marriage", "tutelage", "supply", "truce", "trade", "tolls", "guarantee", "non_aggression", "offence", "coinage", "passage", "waters", "extradition", "ransom"] as const;
export type GenreDePacte = (typeof GENRES_DE_PACTE)[number];

export const CATALOGUE_DES_PACTES: Record<GenreDePacte, { nom: string; change: string; /** Une référence relue, ou « maison ». */ source: string }> = {
  defence: { nom: "pacte de défense", change: "chacun entre en guerre si l'autre est attaqué", source: "maison" },
  marriage: { nom: "mariage d'alliance", change: "les deux maisons se rapprochent, et chacune a un droit sur le trône de l'autre", source: "maison" },
  supply: { nom: "accord d'approvisionnement", change: "une denrée qui manque arrive par une route convenue, tant que la route est ouverte", source: "maison" },
  truce: { nom: "trêve jurée", change: "aucun des deux ne prend les armes contre l'autre avant son terme", source: "maison" },
  trade: { nom: "traité de commerce", change: "les routes entre eux restent ouvertes en plein, et leurs taxes ne frappent pas les denrées de l'autre", source: "maison" },
  tolls: { nom: "union de péages", change: "on ne paie plus qu'une fois pour traverser leurs terres, et le trafic monte", source: "maison" },
  guarantee: { nom: "garantie", change: "le plus grand entre en guerre si le plus petit est attaqué ; le plus petit ne choisit plus ses pactes", source: "maison" },
  non_aggression: { nom: "pacte de non-agression", change: "aucun des deux n'attaque l'autre pendant dix ans", source: "maison" },
  offence: { nom: "pacte d'attaque", change: "ils ont cinq ans pour ouvrir ensemble la guerre, et se partageront les villes prises", source: "maison" },
  coinage: { nom: "monnaie reconnue", change: "la monnaie la plus faible suit la plus forte, et ses prix s'en rapprochent", source: "maison" },
  passage: { nom: "droit de passage", change: "les convois et les soldats traversent, et la route reste ouverte malgré la guerre", source: "maison" },
  waters: { nom: "accord sur les eaux", change: "l'eau du fleuve se partage, et la sécheresse mord moins", source: "maison" },
  extradition: { nom: "remise des fugitifs", change: "un banni ou un évadé n'est plus à l'abri chez l'autre", source: "maison" },
  ransom: { nom: "rachat des captifs", change: "la moitié des captifs rentre chez elle, contre paiement", source: "maison" },
  tutelage: { nom: "tutelle", change: "qui est sous tutelle verse un tribut et suit son suzerain à la guerre", source: "maison" },
};

/** Les pactes qui gardent les routes ouvertes. */
export const ROUTES_OUVERTES: ReadonlySet<string> = new Set<GenreDePacte>(["trade", "tolls", "passage"]);

export const FINS_DE_PACTE = ["enemy_gone", "threat_gone", "absent", "member_gone", "submitted", "war", "road_war", "road_lost", "siege", "port", "band", "embargo", "bad_harvest", "better_offer", "unpaid", "source_lost", "no_need", "term", "perjury", "guarantor_weak", "estranged", "war_over", "debased", "long_drought", "regime_changed", "broke", "hegemon", "decreed"] as const;
export type FinDePacte = (typeof FINS_DE_PACTE)[number];

export const PHRASE_DE_LA_FIN: Record<FinDePacte, string> = {
  enemy_gone: "L'ennemi commun est tombé.",
  threat_gone: "La menace est passée.",
  absent: "On a appelé à l'aide, et personne n'est venu.",
  member_gone: "Un des signataires n'est plus.",
  submitted: "Un des signataires s'est soumis à l'ennemi commun.",
  war: "Les signataires se sont fait la guerre.",
  road_war: "La guerre a fermé la route.",
  road_lost: "La route ne mène plus nulle part.",
  siege: "Une ville de la route est tenue par des soldats.",
  port: "Le port où l'on chargeait est abîmé.",
  band: "Une bande tient la route.",
  embargo: "Les portes se sont fermées entre deux pays de la route.",
  bad_harvest: "La récolte a manqué, et le vendeur garde son grain.",
  better_offer: "Un autre a payé plus cher.",
  unpaid: "On n'a pas payé.",
  source_lost: "La ville qui livrait a changé de maître.",
  no_need: "On n'en manque plus.",
  term: "Il est arrivé à son terme.",
  perjury: "L'un d'eux a pris les armes malgré sa parole.",
  guarantor_weak: "Le garant n'est plus assez fort pour protéger personne.",
  estranged: "L'entente s'est usée.",
  war_over: "La guerre qui l'avait fait naître est finie.",
  debased: "La bonne monnaie a perdu son titre à son tour.",
  long_drought: "La sécheresse a trop duré, et l'amont a gardé son eau.",
  regime_changed: "On n'y fait plus la loi de la même façon.",
  broke: "Un trésor vide a repris son péage.",
  hegemon: "Le plus fort a mis les autres sous sa tutelle.",
  decreed: "On en a décidé ainsi.",
};

/** Le plafond d'un monde ; au-delà, rien ne naît tant que rien n'est mort. */
export const PACTES_MAX = 48;
/** Un pacte de défense se resserre à six : plus nombreux, personne ne se sent tenu (choix maison). */
export const MEMBRES_MAX = 6;

/** Au-dessus, on cherche avec qui se défendre ; sous la moitié, on n'y pense plus. */
export const MENACE = 0.6;
export const MENACE_PASSEE = 0.3;
const RAPPORT_MAX = 3;
/** Une rancune de trois (une capitale perdue) brouille autant qu'une guerre. */
const RANCUNE_PLEINE = 3;
const GOUT_DE_LA_FORCE = 0.4;

/**
 * Ce qu'un voisin fait craindre : sa force auprès de la nôtre, la brouille et
 * la rancune entre nous, et le goût de la force de sa capitale. On craint le
 * plus menaçant, pas le plus fort (d'après Walt, cité de mémoire : choix
 * maison). Zéro s'il n'est pas plus fort, ou si rien ne nous oppose.
 */
export function menaceDe(t: { forceIci: number; forceLa: number; relation: number; rancune: number; gout: number }): number {
  if (t.forceLa <= t.forceIci) return 0;
  const brouille = Math.max(0, -t.relation) + Math.min(1, t.rancune / RANCUNE_PLEINE);
  return Math.min(RAPPORT_MAX, t.forceLa / Math.max(1e-9, t.forceIci)) * brouille * (1 + GOUT_DE_LA_FORCE * t.gout);
}

/** Ce qui rapproche deux États, hors de tout intérêt : l'entente, la foi, la façon de faire la loi, des mœurs voisines. */
export function affiniteDe(t: { relation: number; memeFoi: boolean; memePouvoir: boolean; /** L'écart des mœurs des deux capitales, 0 à 1. */ ecart: number }): number {
  return t.relation + (t.memeFoi ? 0.3 : 0) + (t.memePouvoir ? 0.2 : 0) - t.ecart;
}

/** `menace` : la plus petite des deux, puisqu'il faut que chacun craigne. Elle compte double. */
export const signeraient = (menace: number, affinite: number): boolean => menace >= MENACE && 2 * menace + affinite >= 1;

/** Ce que l'acheteur donne en échange, après « contre ». */
export const PHRASE_DU_PAIEMENT: Record<Paiement, string> = { barter: "une denrée qui manque à l'autre", coin: "des pièces", credit: "une dette", submission: "sa soumission" };

/** Les membres d'une tutelle : qui est tenu, puis qui tient ; d'un accord d'approvisionnement : qui achète, puis qui livre. */
export function direLePacte(genre: GenreDePacte, membres: readonly string[], contre: string | null, famille?: FamilleDeDenree): string {
  if (genre === "supply") return `Accord d'approvisionnement : ${membres[1] ?? ""} livre ${famille ? DE_LA_FAMILLE[famille][1] : "une denrée"} à ${membres[0] ?? ""}`;
  if (genre === "tutelage") return `${membres[0] ?? ""} sous la tutelle ${deNom(membres[1] ?? "")}`;
  if (genre === "guarantee") return `${membres[1] ?? ""} garantit ${membres[0] ?? ""}`;
  if (genre === "coinage") return `${membres[0] ?? ""} suit la monnaie ${deNom(membres[1] ?? "")}`;
  if (genre === "passage") return `Droit de passage ${deNom(membres[0] ?? "")} chez ${membres[1] ?? ""}${contre ? `, contre ${contre}` : ""}`;
  const nom = CATALOGUE_DES_PACTES[genre].nom;
  return `${nom[0]!.toUpperCase()}${nom.slice(1)} entre ${membres.length < 2 ? membres.join("") : `${membres.slice(0, -1).join(", ")} et ${membres[membres.length - 1]!}`}${contre ? `, contre ${contre}` : ""}`;
}
