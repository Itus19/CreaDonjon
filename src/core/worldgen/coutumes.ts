import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CleDeTrace } from "./reponses";
import { magieCouranteDeLaVille, SURCROIT_DE_LA_TORTURE } from "./savoirs";
import { deriveSeed } from "./seed";
import { rangDeValeur, valeursDe, type Valeur } from "./valeurs";

/**
 * V4-270 (`specs/societes.md` §1.3 et §1.4, ADR 0199) — les pratiques et leur
 * jugement gradué. Une société juge chaque pratique sur sept crans, du plus
 * attendu au plus rejeté ; le calcul suit `loiDeLaVille` (V4-47) pour que les
 * deux se lisent pareil : une base, deux à quatre valeurs pesées, les traces
 * présentes, un écart propre à la ville, puis des seuils fixes.
 *
 * Ce module ne lit ni la loi ni la servitude : les pratiques « lues ailleurs »
 * y sont marquées, et `jugementDeLaPratique` (`jugementDesCoutumes.ts`) les
 * résout. Rien n'est gardé (règle 16). Module PUR.
 *
 * Les nombres (bases, poids, seuils) sont des choix maison à régler au banc :
 * la spec donne les signes.
 */
export const CRANS = ["due", "accepted", "private", "frowned", "shunned", "punished", "unthinkable"] as const;
export type Cran = (typeof CRANS)[number];
export const rangDeCran = (c: Cran): number => CRANS.indexOf(c);

/** Les seuils de réprobation entre deux crans voisins, du dû vers l'impensable. */
const SEUILS = [-0.55, -0.15, 0.15, 0.45, 0.75, 1.05] as const;
/** L'écart propre à chaque ville, de part et d'autre. */
const ECART_LOCAL = 0.15;

/** V4-271 — le réglage de monde `coutumes` : `simple` (discrètes), rien de plus ne se juge ; `alive` (vivantes), les gens voient et jugent en partie. */
export const CRANS_DE_COUTUMES = ["simple", "alive"] as const;

export type FamilleDePratique = "sang" | "parole" | "corps" | "table" | "morts" | "hote" | "temps";
/** Les délits de coutume (§1.4), ajoutés à la fin de `DELITS`. */
export type DelitDeCoutume = "indecency" | "perjury" | "forbidden_fare" | "outrage_to_dead" | "breach_of_hospitality";

/** Où se lit une pratique qu'un autre système juge déjà : jamais deux calculs. */
export type Ailleurs = { loi: "murder" | "assault" | "theft" | "sacrilege" | "public_magic" } | { servitude: true } | { mort: Manieres };
export type Manieres = "bury" | "burn" | "expose" | "keep_home";
export const MANIERES: readonly Manieres[] = ["bury", "burn", "expose", "keep_home"];

export interface PratiqueDef {
  famille: FamilleDePratique;
  base: number;
  /** `+` rend la pratique plus rejetée, `−` plus admise. */
  poids: Partial<Record<Valeur, number>>;
  /** Une valeur qui ne pèse qu'au-delà de ce seuil (l'arbre vif ne compte que chez qui ménage la terre). */
  seuils?: Partial<Record<Valeur, number>>;
  traces?: Partial<Record<CleDeTrace, number>>;
  /** Le froid (vêtement) ou une terre rude (l'accueil) ajoutent leur poids, de 0 à 1. */
  froid?: number;
  rude?: number;
  /** Les crans qu'elle peut atteindre ; absent : de « admis » à « puni ». */
  crans?: readonly Cran[];
  /** V4-387 — une affaire de foyer : ni scandale entre villes, ni point de doctrine. L'histoire déjà vécue ne la lit pas. */
  duFoyer?: true;
  ailleurs?: Ailleurs;
  delit?: DelitDeCoutume;
}

export const ORDINAIRES: readonly Cran[] = ["accepted", "private", "frowned", "shunned", "punished"];
const AVEC_LE_DU: readonly Cran[] = ["due", ...ORDINAIRES];
const JUSQU_A_L_EFFROI: readonly Cran[] = [...ORDINAIRES, "unthinkable"];
const TOUS: readonly Cran[] = CRANS;

const P = <K extends string>(t: Record<K, PratiqueDef>) => t;

/** Les cinquante pratiques du §1.4 (validées par l'auteur le 30 décembre) et celle du §4.2, en sept familles. L'ordre est stable : on ajoute à la fin. */
export const PRATIQUES = P({
  // — Le sang et la force —
  kill_kin: { famille: "sang", base: 0, poids: {}, ailleurs: { loi: "murder" } },
  kill_stranger: { famille: "sang", base: 0.75, poids: { openness: 0.4, law: 0.3, warlike: -0.4 }, traces: { closed_gates: -0.1 }, crans: JUSQU_A_L_EFFROI },
  kill_yielding: { famille: "sang", base: 0.45, poids: { oath: 0.4, concord: 0.3, warlike: -0.4 }, crans: JUSQU_A_L_EFFROI },
  blood_feud: { famille: "sang", base: 0.2, poids: { law: 0.4, concord: 0.3, kinship: -0.4 }, traces: { revenge_oath: -0.2 }, crans: AVEC_LE_DU },
  duel: { famille: "sang", base: 0.1, poids: { law: 0.3, concord: 0.3, rank: -0.3, warlike: -0.3 } },
  torture_truth: { famille: "sang", base: 0.35, poids: { candour: -0.3, freedom: 0.4, law: -0.2 }, traces: { inquisition: -0.2 } },
  torture_show: { famille: "sang", base: 0.3, poids: { concord: 0.3, freedom: 0.4, rank: -0.3 } },
  strike: { famille: "sang", base: 0, poids: {}, ailleurs: { loi: "assault" } },
  bear_arms: { famille: "sang", base: 0, poids: { concord: 0.3, law: 0.3, warlike: -0.4, freedom: -0.2 }, crans: AVEC_LE_DU },
  enslave: { famille: "sang", base: 0, poids: {}, ailleurs: { servitude: true } },
  trophies: { famille: "sang", base: 0.15, poids: { ancestors: 0.3, purity: 0.3, warlike: -0.4 } },
  kill_beast: { famille: "sang", base: 0, poids: { nature: 0.6 } },
  fell_tree: { famille: "sang", base: -0.2, poids: { nature: 2.5 }, seuils: { nature: 0.6 }, traces: { forest_law: 0.5 } },
  // — Le bien et la parole —
  steal: { famille: "parole", base: 0, poids: {}, ailleurs: { loi: "theft" } },
  trespass: { famille: "parole", base: 0.2, poids: { law: 0.3, kinship: 0.3, mutual_aid: -0.3 } },
  vandalise: { famille: "parole", base: 0.45, poids: { craft: 0.4, law: 0.3 } },
  break_oath: { famille: "parole", base: 0.3, poids: { oath: 0.5, piety: 0.3, law: 0.2 }, traces: { revenge_oath: 0.2 }, crans: JUSQU_A_L_EFFROI, delit: "perjury" },
  betray: { famille: "parole", base: 0.55, poids: { oath: 0.4, kinship: 0.4 }, crans: JUSQU_A_L_EFFROI },
  lie_kin: { famille: "parole", base: 0.15, poids: { candour: 0.4, oath: 0.2 } },
  lie_stranger: { famille: "parole", base: -0.15, poids: { candour: 0.4, openness: 0.2, commerce: 0.2 } },
  haggle: { famille: "parole", base: -0.3, poids: { commerce: -0.4, candour: 0.3, decorum: 0.3 }, crans: AVEC_LE_DU },
  usury: { famille: "parole", base: 0.1, poids: { piety: 0.4, mutual_aid: 0.3, commerce: -0.4 } },
  beg: { famille: "parole", base: 0.1, poids: { labour: 0.4, rank: 0.3, mutual_aid: -0.3 } },
  foreign_tongue: { famille: "parole", base: 0, poids: { openness: -0.4, concord: 0.3 }, traces: { closed_gates: 0.2 } },
  blaspheme: { famille: "parole", base: 0, poids: {}, ailleurs: { loi: "sacrilege" } },
  magic_in_public: { famille: "parole", base: 0, poids: {}, ailleurs: { loi: "public_magic" } },
  // — Le corps et le vêtement —
  nude_bathing: { famille: "corps", base: 0.1, poids: { modesty: -0.5, purity: -0.3, decorum: 0.3 }, crans: AVEC_LE_DU },
  public_nudity: { famille: "corps", base: 0.55, poids: { modesty: -0.6, decorum: 0.3, piety: 0.3 }, froid: 0.3, traces: { chaste_orders: 0.2 }, crans: AVEC_LE_DU, delit: "indecency" },
  bare_head: { famille: "corps", base: -0.2, poids: { modesty: -0.4, piety: 0.3, decorum: 0.2 } },
  veiled_face: { famille: "corps", base: 0, poids: { candour: 0.3, openness: 0.3, modesty: 0.3 }, crans: AVEC_LE_DU },
  body_marks: { famille: "corps", base: 0, poids: { purity: 0.4, decorum: 0.3, craft: -0.3, ancestors: -0.3 } },
  // — La table —
  forbidden_meat: { famille: "table", base: 0.2, poids: { purity: 0.4, piety: 0.3, ancestors: 0.2 }, delit: "forbidden_fare" },
  drunkenness: { famille: "table", base: 0.1, poids: { decorum: 0.3, purity: 0.3, merriment: -0.4 } },
  break_fast: { famille: "table", base: 0.2, poids: { piety: 0.4, purity: 0.3, sacrifice: 0.2 }, delit: "forbidden_fare" },
  eat_sapient: { famille: "table", base: 0.9, poids: { purity: 0.3, ancestors: 0.3 }, traces: { cannibalism: -0.8 }, crans: TOUS },
  refuse_shared_meal: { famille: "table", base: 0.1, poids: { mutual_aid: 0.3, openness: 0.3, decorum: 0.3 } },
  // — Les morts —
  bury: { famille: "morts", base: 0, poids: { purity: 0.3 }, ailleurs: { mort: "bury" } },
  burn: { famille: "morts", base: 0, poids: { purity: 0.3, ancestors: 0.2 }, ailleurs: { mort: "burn" } },
  expose: { famille: "morts", base: 0.1, poids: { purity: 0.3, ancestors: 0.3 }, ailleurs: { mort: "expose" } },
  keep_home: { famille: "morts", base: 0.1, poids: { purity: 0.3, ancestors: -0.6 }, ailleurs: { mort: "keep_home" } },
  touch_dead: { famille: "morts", base: 0, poids: { purity: 0.5, ancestors: 0.3 } },
  disturb_dead: { famille: "morts", base: 0.4, poids: { ancestors: 0.4, piety: 0.3, knowledge: -0.3 }, traces: { remembrance: 0.2 }, crans: JUSQU_A_L_EFFROI, delit: "outrage_to_dead" },
  raise_dead: { famille: "morts", base: 0.1, poids: { ancestors: 0.5, knowledge: -0.3 } },
  speak_with_dead: { famille: "morts", base: 0.1, poids: { ancestors: -0.4, purity: 0.3 } },
  animate_dead: { famille: "morts", base: 0.5, poids: { ancestors: 0.3, purity: 0.3, piety: 0.3, knowledge: -0.3 }, traces: { magic_ban: 0.2 }, crans: JUSQU_A_L_EFFROI, delit: "outrage_to_dead" },
  // — L'hôte et le sang versé —
  refuse_shelter: { famille: "hote", base: 0.1, poids: { mutual_aid: 0.3, sacrifice: 0.3, openness: 0.3 }, rude: 0.3, crans: JUSQU_A_L_EFFROI },
  harm_guest: { famille: "hote", base: 0.65, poids: { oath: 0.4, mutual_aid: 0.3 }, crans: JUSQU_A_L_EFFROI, delit: "breach_of_hospitality" },
  blood_price: { famille: "hote", base: 0, poids: { law: 0.4, commerce: -0.3, kinship: -0.3 } },
  // — Le temps —
  work_on_rest_day: { famille: "temps", base: 0, poids: { piety: 0.4, law: 0.2, labour: -0.3, commerce: -0.3 } },
  skip_feast: { famille: "temps", base: -0.1, poids: { concord: 0.3, merriment: 0.3, freedom: -0.3 } },
  // — Ajoutée par la parenté (V4-328, §4.2) : s'unir hors de son peuple ou de son espèce —
  wed_outsider: { famille: "hote", base: 0, poids: { openness: -0.4, purity: 0.3, kinship: 0.3 } },
  // — Limiter les naissances (V4-387, §4.6 bis) : la limite de l'État les fait admettre, la prime les fait rejeter —
  prevent_birth: { famille: "corps", base: -0.1, poids: { piety: 0.3, kinship: 0.3, freedom: -0.3, knowledge: -0.3 }, traces: { birth_law: -0.4, birth_reward: 0.2, chaste_orders: 0.1 }, crans: AVEC_LE_DU, duFoyer: true },
  end_pregnancy: { famille: "corps", base: 0.2, poids: { piety: 0.4, kinship: 0.3, freedom: -0.4, purity: 0.2 }, traces: { birth_law: -0.5, birth_reward: 0.3 }, duFoyer: true },
  entrust_child: { famille: "hote", base: -0.15, poids: { mutual_aid: -0.4, kinship: 0.4 }, traces: { birth_law: -0.1 }, duFoyer: true },
  abandon_child: { famille: "hote", base: 0.6, poids: { kinship: 0.3, mutual_aid: 0.3, piety: 0.2 }, traces: { birth_law: -0.3 }, crans: JUSQU_A_L_EFFROI, duFoyer: true },
});
export type Pratique = keyof typeof PRATIQUES;
export const CLES_DE_PRATIQUES = Object.keys(PRATIQUES) as Pratique[];

/** Ce qu'une ville porte, pour juger : ses valeurs, ses traces, son climat et son lieu. */
export type VilleQuiJuge = Pick<SettlementBlockData, "seed" | "biome" | "climate" | "history_present"> & Pick<Partial<SettlementBlockData>, "customs">;

/** V4-271 — la réprobation au cœur d'un cran, pour un jugement que le MJ a écrit. */
const AU_COEUR: Record<Cran, number> = { due: -0.7, accepted: -0.35, private: 0, frowned: 0.3, shunned: 0.6, punished: 0.88, unthinkable: 1.2 };

const RUDES = new Set(["hot_desert", "cold_desert", "tundra", "glacier"]);
const froidDe = (v: VilleQuiJuge): number => froidDeLaTemperature(v.climate?.mean_temp_c);
const rudeDe = (v: VilleQuiJuge): number => rudeDuLieu(v.biome, froidDe(v));

/** Les valeurs nouvelles manquent dans un monde plus ancien : elles pèsent zéro, et les délits de coutume n'y existent pas. */
export const porteSesValeurs = (v: VilleQuiJuge): boolean => v.history_present?.values !== undefined;

/**
 * Ce qu'il faut d'une ville pour la juger, sans page : ses vingt-huit valeurs
 * (−1 à 1, dans l'ordre de `VALEURS`, zéro pour une valeur qu'elle ne porte
 * pas), ses traces, son froid et sa terre rude (0 à 1). La simulation juge
 * ainsi ses capitales (`sim/scandales.ts`) avec le même calcul que la page.
 */
export interface JugeLeger {
  valeurs: ArrayLike<number>;
  traces: ReadonlySet<CleDeTrace>;
  froid: number;
  rude: number;
  /** V4-344 (§8.7) : la magie courante y contraint la vérité ; la torture pour savoir est jugée plus durement. */
  verite?: boolean;
}

/** L'écart propre à une ville pour une pratique, tiré de sa graine (−ECART_LOCAL à ECART_LOCAL). */
export const bruitDeLaCoutume = (graine: number, pratique: Pratique): number => ((deriveSeed(graine, "coutume", pratique) % 2_001) / 1_000 - 1) * ECART_LOCAL;

/** Chaque pratique en tableaux plats, compilée une fois : la page et la simulation la lisent sans rien allouer. */
interface PratiqueCompilee {
  base: number;
  rangs: number[];
  poids: number[];
  /** `NaN` : la valeur pèse entière ; sinon, seulement au-delà du seuil. */
  seuils: number[];
  traces: [CleDeTrace, number][];
  froid: number;
  rude: number;
}
let COMPILEES: Map<Pratique, PratiqueCompilee> | null = null;
function compilee(pratique: Pratique): PratiqueCompilee {
  COMPILEES ??= new Map(
    (Object.keys(PRATIQUES) as Pratique[]).map((p) => {
      const def: PratiqueDef = PRATIQUES[p];
      const cles = Object.keys(def.poids) as Valeur[];
      return [p, { base: def.base, rangs: cles.map(rangDeValeur), poids: cles.map((c) => def.poids[c]!), seuils: cles.map((c) => def.seuils?.[c] ?? Number.NaN), traces: Object.entries(def.traces ?? {}) as [CleDeTrace, number][], froid: def.froid ?? 0, rude: def.rude ?? 0 }];
    }),
  );
  return COMPILEES.get(pratique)!;
}

/** La réprobation d'une pratique pour un juge sans page, `bruit` compris. */
export function reprobationLegere(pratique: Pratique, juge: JugeLeger, bruit: number): number {
  const c = compilee(pratique);
  let r = c.base;
  for (let k = 0; k < c.rangs.length; k++) {
    const v = juge.valeurs[c.rangs[k]!] ?? 0;
    const seuil = c.seuils[k]!;
    r += c.poids[k]! * (Number.isNaN(seuil) ? v : Math.max(0, v - seuil));
  }
  for (let k = 0; k < c.traces.length; k++) if (juge.traces.has(c.traces[k]![0])) r += c.traces[k]![1];
  return r + c.froid * juge.froid + c.rude * juge.rude + bruit + (juge.verite && pratique === "torture_truth" ? SURCROIT_DE_LA_TORTURE : 0);
}

/** Le juge sans page d'une ville qui a une page. */
export function jugeDeLaVille(ville: VilleQuiJuge): JugeLeger {
  return { valeurs: valeursDe(ville.history_present).map((v) => v ?? 0), traces: new Set((ville.history_present?.traces ?? []).map((t) => t.key)), froid: froidDe(ville), rude: rudeDe(ville), ...(magieCouranteDeLaVille(ville) ? { verite: true } : {}) };
}

/** La réprobation d'une pratique pesée par ses valeurs dans cette ville (sans ce qu'en disent la loi ou la servitude). */
export function reprobation(pratique: Pratique, ville: VilleQuiJuge): number {
  const ecrit = ville.customs?.crans?.[pratique];
  if (ecrit) return AU_COEUR[ecrit];
  return reprobationLegere(pratique, jugeDeLaVille(ville), bruitDeLaCoutume(ville.seed, pratique));
}

/** Le froid (0 à 1) d'une température moyenne, et la terre rude d'un biome : pour un juge sans page. */
export const froidDeLaTemperature = (t: number | undefined): number => (t === undefined ? 0 : Math.max(0, Math.min(1, (8 - t) / 12)));
export const rudeDuLieu = (biome: string, froid: number): number => Math.max(RUDES.has(biome) ? 1 : 0, froid);

/** Le cran d'une réprobation, ramené au plus proche de ceux que la pratique permet. */
/** Le cran brut d'une réprobation (rang de `CRANS`), avant d'être ramené aux crans permis. */
export function rangBrutDeLaReprobation(r: number): number {
  let brut = 0;
  for (let k = 0; k < SEUILS.length; k++) if (r >= SEUILS[k]!) brut += 1;
  return brut;
}

export function cranDeLaReprobation(r: number, permis: readonly Cran[] = ORDINAIRES): Cran {
  let brut = 0;
  for (let k = 0; k < SEUILS.length; k++) if (r >= SEUILS[k]!) brut += 1;
  let meilleur = permis[0]!;
  for (const c of permis) if (Math.abs(rangDeCran(c) - brut) < Math.abs(rangDeCran(meilleur) - brut)) meilleur = c;
  return meilleur;
}

/** Le jugement d'une pratique par ses seules valeurs (une pratique « lue ailleurs » le prend dans `jugementDesCoutumes.ts`). */
export function jugementPropre(pratique: Pratique, ville: VilleQuiJuge): Cran {
  const ecrit = ville.customs?.crans?.[pratique];
  if (ecrit) return ecrit;
  const def: PratiqueDef = PRATIQUES[pratique];
  return cranDeLaReprobation(reprobation(pratique, ville), def.crans ?? ORDINAIRES);
}

/** Les pratiques qui mènent à un délit de coutume. */
export const PRATIQUES_DU_DELIT: Record<DelitDeCoutume, readonly Pratique[]> = {
  indecency: ["public_nudity"],
  perjury: ["break_oath"],
  forbidden_fare: ["forbidden_meat", "break_fast"],
  outrage_to_dead: ["disturb_dead", "animate_dead"],
  breach_of_hospitality: ["harm_guest"],
};

/**
 * Le jugement le plus dur des pratiques qui mènent à ce délit, et sa
 * réprobation : `null` dans un monde sans valeurs nouvelles, où le délit
 * n'existe pas.
 */
export function jugementDuDelit(delit: DelitDeCoutume, ville: VilleQuiJuge): { cran: Cran; reprobation: number } | null {
  if (!porteSesValeurs(ville)) return null;
  return PRATIQUES_DU_DELIT[delit]
    .map((p) => ({ cran: jugementPropre(p, ville), reprobation: reprobation(p, ville) }))
    .reduce((a, b) => (rangDeCran(b.cran) > rangDeCran(a.cran) ? b : a));
}
