import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { porteSesValeurs, rangDeCran, type Cran, type Pratique } from "./coutumes";
import { fetesDeLAnnee } from "./culture/fetes";
import { aUnArtDArmes, cultureDuPeuple } from "./culture/peuple";
import { jugementsDeLaVille } from "./jugementDesCoutumes";
import { NB_NOUVELLES_VALEURS, NB_VALEURS, rangDeValeur, valeurDe, type Valeur } from "./valeurs";

/**
 * V4-270 (`specs/societes.md` §1.8) — le nom qu'on donne à une société quand
 * quelques valeurs et jugements passent ensemble un seuil. Déduit, jamais
 * gardé ; calculé pour une ville, et pour un État sur sa capitale. Au plus
 * deux portraits, les plus nets d'abord. Un monde sans valeurs nouvelles n'en
 * a aucun. Module PUR.
 */

export const PORTRAITS = [
  "naturist", "modest", "ascetic", "festive", "devout", "oathbound", "legalist", "feuding", "warrior", "peaceful", "mercantile",
  "hospitable", "closed", "keepers_of_the_dead", "tombless", "woodland", "builder", "lettered", "pure", "equal", "corpse_eating",
] as const;
export type Portrait = (typeof PORTRAITS)[number];

/**
 * « Haut » et « bas », réglés au banc d'Anteau (la spec dit ±0,5 et laisse le
 * banc régler les nombres) : les mœurs et l'intime s'écartent loin en deux
 * mille ans, les valeurs nouvelles dérivent autour de leurs penchants et
 * passent rarement ±0,4. Chacune a donc son seuil.
 */
export const SEUIL_DES_MOEURS = 0.7;
export const SEUIL_DES_VALEURS = 0.3;
/** La pudeur s'écarte bien plus que les autres valeurs nouvelles (elle suit le plaisir et la foi, et le froid d'Anteau la tire vers le bas) : son seuil est plus haut, réglé au banc. */
const SEUILS_PROPRES: Partial<Record<Valeur, number>> = { modesty: 0.4 };
const seuilDe = (v: Valeur): number => SEUILS_PROPRES[v] ?? (rangDeValeur(v) < NB_VALEURS - NB_NOUVELLES_VALEURS ? SEUIL_DES_MOEURS : SEUIL_DES_VALEURS);

type Condition =
  | { valeur: Valeur; haut: true }
  | { valeur: Valeur; bas: true }
  | { valeur: Valeur; auMoins: number }
  | { pratique: Pratique; crans: readonly Cran[] }
  | { pratique: Pratique; auMoins: Cran }
  | { pratique: Pratique; auPlus: Cran }
  | { fait: Fait };

type Fait = "jeune" | "six_fetes" | "art_d_armes" | "savoir" | "expose_ou_burn";

const H = (valeur: Valeur): Condition => ({ valeur, haut: true });
const B = (valeur: Valeur): Condition => ({ valeur, bas: true });
const C = (pratique: Pratique, ...crans: Cran[]): Condition => ({ pratique, crans });
const PUNI: Cran[] = ["punished", "unthinkable"];

/** La table du §1.8, en données. */
export const CE_QUI_FAIT_LE_PORTRAIT: Record<Portrait, readonly Condition[]> = {
  naturist: [C("public_nudity", "accepted", "due"), H("modesty"), { valeur: "pleasure", auMoins: -0.25 }],
  modest: [C("public_nudity", ...PUNI), { pratique: "bare_head", auMoins: "frowned" }, B("modesty")],
  ascetic: [C("drunkenness", ...PUNI), { fait: "jeune" }, B("merriment"), H("piety")],
  festive: [H("merriment"), { fait: "six_fetes" }, C("drunkenness", "accepted", "due")],
  devout: [H("piety"), C("blaspheme", ...PUNI), { pratique: "work_on_rest_day", auMoins: "shunned" }],
  oathbound: [H("oath"), C("break_oath", ...PUNI), H("candour")],
  legalist: [H("law"), C("blood_feud", ...PUNI), C("duel", ...PUNI), H("concord")],
  feuding: [H("kinship"), C("blood_feud", "accepted", "due"), B("law")],
  warrior: [H("warlike"), C("duel", "accepted", "due"), C("bear_arms", "accepted", "due"), { fait: "art_d_armes" }],
  peaceful: [B("warlike"), C("bear_arms", ...PUNI), H("concord")],
  mercantile: [H("commerce"), C("usury", "accepted", "due"), H("openness")],
  hospitable: [C("refuse_shelter", ...PUNI), C("harm_guest", "unthinkable")],
  closed: [B("openness"), { pratique: "foreign_tongue", auMoins: "shunned" }, { pratique: "kill_stranger", auPlus: "frowned" }],
  keepers_of_the_dead: [H("ancestors"), C("keep_home", "due"), { pratique: "raise_dead", auMoins: "shunned" }],
  tombless: [B("ancestors"), { fait: "expose_ou_burn" }, { pratique: "disturb_dead", auPlus: "frowned" }],
  woodland: [H("nature"), { pratique: "fell_tree", auMoins: "shunned" }, C("kill_beast", "frowned")],
  builder: [H("craft"), H("labour"), C("vandalise", ...PUNI)],
  lettered: [H("knowledge"), H("eloquence"), { fait: "savoir" }],
  pure: [H("purity"), { pratique: "touch_dead", auMoins: "shunned" }, C("forbidden_meat", ...PUNI)],
  equal: [B("rank"), H("freedom"), C("beg", "accepted", "due")],
  corpse_eating: [C("eat_sapient", "accepted", "due")],
};

type VilleDuPortrait = SettlementBlockData;

/** Les portraits de la ville, au plus deux, les plus nets d'abord. */
export function portraitsDe(ville: VilleDuPortrait): Portrait[] {
  if (!porteSesValeurs(ville)) return [];
  const juges = jugementsDeLaVille(ville);
  const culture = cultureDuPeuple(ville);
  const fetes = fetesDeLAnnee(ville);
  const faits: Record<Fait, boolean> = {
    jeune: fetes.some((f) => f.genre === "fast"),
    six_fetes: fetes.length >= 6,
    art_d_armes: aUnArtDArmes(culture),
    savoir: (ville.history_present?.society?.institutions ?? []).some((i) => i.key === "school") || (ville.history_present?.traces ?? []).some((t) => t.key === "magic_school"),
    expose_ou_burn: juges.expose === "due" || juges.burn === "due",
  };
  /** La marge d'une condition : négative, elle n'est pas tenue ; un jugement tenu compte pour une marge fixe. */
  const marge = (c: Condition): number => {
    if ("valeur" in c) {
      const v = valeurDe(ville.history_present, c.valeur) ?? 0;
      if ("haut" in c) return v - seuilDe(c.valeur);
      if ("bas" in c) return -seuilDe(c.valeur) - v;
      return v - c.auMoins;
    }
    if ("pratique" in c) {
      const j = juges[c.pratique];
      const tenu = "crans" in c ? c.crans.includes(j) : "auMoins" in c ? rangDeCran(j) >= rangDeCran(c.auMoins) : rangDeCran(j) <= rangDeCran(c.auPlus);
      return tenu ? 0.5 : -1;
    }
    return faits[c.fait] ? 0.5 : -1;
  };
  const nets: [Portrait, number][] = [];
  for (const p of PORTRAITS) {
    const m = Math.min(...CE_QUI_FAIT_LE_PORTRAIT[p].map(marge));
    if (m >= 0) nets.push([p, m]);
  }
  return nets.sort((a, b) => b[1] - a[1] || PORTRAITS.indexOf(a[0]) - PORTRAITS.indexOf(b[0])).slice(0, 2).map(([p]) => p);
}
