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
export const GENRES_DE_PACTE = ["defence", "marriage", "tutelage", "supply"] as const;
export type GenreDePacte = (typeof GENRES_DE_PACTE)[number];

export const CATALOGUE_DES_PACTES: Record<GenreDePacte, { nom: string; change: string; /** Une référence relue, ou « maison ». */ source: string }> = {
  defence: { nom: "pacte de défense", change: "chacun entre en guerre si l'autre est attaqué", source: "maison" },
  marriage: { nom: "mariage d'alliance", change: "les deux maisons se rapprochent, et chacune a un droit sur le trône de l'autre", source: "maison" },
  supply: { nom: "accord d'approvisionnement", change: "une denrée qui manque arrive par une route convenue, tant que la route est ouverte", source: "maison" },
  tutelage: { nom: "tutelle", change: "qui est sous tutelle verse un tribut et suit son suzerain à la guerre", source: "maison" },
};

export const FINS_DE_PACTE = ["enemy_gone", "threat_gone", "absent", "member_gone", "submitted", "war", "road_war", "road_lost", "siege", "port", "band", "embargo", "bad_harvest", "better_offer", "unpaid", "source_lost", "no_need"] as const;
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
  const nom = CATALOGUE_DES_PACTES[genre].nom;
  return `${nom[0]!.toUpperCase()}${nom.slice(1)} entre ${membres.length < 2 ? membres.join("") : `${membres.slice(0, -1).join(", ")} et ${membres[membres.length - 1]!}`}${contre ? `, contre ${contre}` : ""}`;
}
