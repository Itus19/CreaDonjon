import { clamp } from "../psyche/apply";
import { jugementDuDelit, jugementPropre, type DelitDeCoutume } from "./coutumes";
import { magieCouranteDeLaVille, RAPPEL_PERMIS } from "./savoirs";
import { etatQuiParleDeLaVille, regimeDeLaParole } from "./voix";
import { raisonDuZele, zeleDuTrone } from "./troneEnVille";
import type { DeedKind } from "../reputation/natures";
import { SeededRng } from "../dice/rng";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { INTIMATE_AXES, type IntimateAxis } from "./intime";
import { MORES_AXES, type MoresAxis } from "./moeurs";
import { effectiveEquilibrium, initialRegime, type RegimeValues } from "./regime";
import type { CleDeTrace } from "./reponses";
import { deriveSeed } from "./seed";

/**
 * V4-47 (specs/vie-du-monde.md §18) — la loi d'une ville : ce qu'elle punit,
 * de quelle peine, avec quel zèle, et qui y échappe.
 *
 * Tout découle de ses mœurs (V4-35), de son régime et des traces de ses
 * crises (V4-36), plus un écart à graine fixe : deux villes voisines n'ont
 * pas exactement les mêmes usages. Rien n'est stocké (règle 16). Les peines
 * lisent l'équilibre de la ville, qui ne bouge pas d'une semaine à l'autre ;
 * le zèle et la corruption lisent son régime du jour.
 *
 * Module PUR.
 */

/** L'ordre des clés est celui de l'affichage. Elles servent aussi de facettes découvertes (`law:theft`). */
export const DELITS_DE_LOI = ["murder", "assault", "theft", "fraud", "smuggling", "sacrilege", "public_magic", "jailbreak", "forbidden_union"] as const;
export type DelitDeLoi = (typeof DELITS_DE_LOI)[number];
/** V4-270 (`specs/societes.md` §1.4) — les cinq délits de coutume, à la fin : ils n'existent dans une ville que si une pratique qui y mène y est punie. */
export const DELITS_DE_COUTUME = ["indecency", "perjury", "forbidden_fare", "outrage_to_dead", "breach_of_hospitality"] as const satisfies readonly DelitDeCoutume[];
/** V4-342 — déserter : n'existe que là où quelqu'un doit ses armes. À la fin : les affaires gardées citent la clé, mais l'affichage suit cet ordre. */
/** V4-346 : `sedition`, dire ce que le pouvoir tait, toujours à la fin. */
export const DELITS = [...DELITS_DE_LOI, ...DELITS_DE_COUTUME, "desertion", "sedition"] as const;
export type Delit = (typeof DELITS)[number];
const deCoutume = (d: Delit): d is DelitDeCoutume => (DELITS_DE_COUTUME as readonly string[]).includes(d);

/** De la plus légère à la plus lourde. */
export const PEINES = ["tolerated", "fine", "jail", "banishment", "death"] as const;
export type Peine = (typeof PEINES)[number];
export const rangDePeine = (p: Peine): number => PEINES.indexOf(p);

/** Qui la garde laisse passer : personne, qui vit richement, ou seulement la noblesse. */
export const PRIVILEGES = ["none", "rich", "nobles"] as const;
export type Privilege = (typeof PRIVILEGES)[number];

export interface LoiDeLaVille {
  peines: Record<Delit, Peine>;
  /** L'amende de chaque délit, en cuivre : due quand la peine est une amende, et base d'un pot-de-vin. */
  amendesCp: Record<Delit, number>;
  /** De 0 à 1 : la chance qu'un acte vu amène la garde. */
  zele: number;
  /** De 0 à 1 ; à partir de `SEUIL_DU_POT_DE_VIN`, la garde se laisse acheter. */
  corruption: number;
  privilege: Privilege;
  /** V4-325 : pourquoi elle est plus zélée qu'à l'ordinaire, en fin de phrase ; absent sans trouble au trône. */
  raisonDuZele?: string;
  /** V4-344 (§8.7) : la magie courante y éprouve les témoignages ; qui vit richement n'y achète plus son jugement. */
  veriteContrainte?: true;
  /** V4-344 : la peine du meurtre d'une victime qu'on a rappelée, celle des coups, là où rappeler un mort n'est pas mis au ban. */
  meurtreDuRappele?: Peine;
}

interface DelitDef {
  nom: string;
  /** Le nom avec son article, pour une phrase : « le vol ». */
  avecArticle: string;
  /** Sa gravité aux yeux d'une ville aux mœurs mesurées ; les seuils sont ceux de `peineDe`. */
  base: number;
  moeurs: Partial<Record<MoresAxis, number>>;
  traces?: Partial<Record<CleDeTrace, number>>;
  amendeCp: number;
  /** La peine la plus légère possible : on tolère une rixe ou un sort, pas un vol ni un meurtre. */
  plancher: Peine;
  /** V4-49 — les usages de l'intime qui pèsent dessus. */
  intimes?: Partial<Record<IntimateAxis, number>>;
  /** La peine la plus lourde possible, pour un délit qu'on ne paie jamais de sa vie. */
  plafond?: Peine;
}

const DEFS: Record<DelitDeLoi, DelitDef> = {
  murder: { nom: "Meurtre", avecArticle: "le meurtre", base: 0.8, moeurs: { freedom: -0.35, warlike: 0.15, mutual_aid: 0.1 }, amendeCp: 20_000, plancher: "jail" },
  assault: { nom: "Coups et blessures", avecArticle: "les coups et blessures", base: -0.12, moeurs: { warlike: -0.5, freedom: -0.25 }, amendeCp: 500, plancher: "tolerated" },
  theft: { nom: "Vol", avecArticle: "le vol", base: 0.02, moeurs: { freedom: -0.45, mutual_aid: 0.2, novelty: -0.15 }, traces: { debt_relief: -0.1 }, amendeCp: 1_000, plancher: "fine" },
  fraud: { nom: "Escroquerie", avecArticle: "l'escroquerie", base: -0.05, moeurs: { freedom: -0.3, mutual_aid: 0.3 }, amendeCp: 1_000, plancher: "fine" },
  // V4-88 : la fraude et la contrebande. Une ville libre ou marchande n'y voit qu'une amende.
  smuggling: { nom: "Contrebande", avecArticle: "la contrebande", base: -0.05, moeurs: { freedom: -0.4, openness: -0.15 }, traces: { closed_gates: 0.1 }, amendeCp: 1_500, plancher: "fine" },
  sacrilege: { nom: "Sacrilège", avecArticle: "le sacrilège", base: -0.15, moeurs: { piety: 0.9, freedom: -0.25 }, traces: { inquisition: 0.35, religious_peace: 0.2, lost_faith: -0.3 }, amendeCp: 1_500, plancher: "tolerated" },
  public_magic: { nom: "Magie en pleine rue", avecArticle: "la magie en pleine rue", base: -0.75, moeurs: { novelty: -0.6, piety: 0.35, freedom: -0.25 }, traces: { inquisition: 0.35, scapegoats: 0.25 }, amendeCp: 500, plancher: "tolerated" },
  jailbreak: { nom: "Évasion", avecArticle: "l'évasion", base: 0.2, moeurs: { freedom: -0.45 }, amendeCp: 2_500, plancher: "fine" },
  // V4-49 : un usage se blâme avant de se punir ; seule une société qui réprime en fait un délit.
  forbidden_union: { nom: "Union hors de l'usage", avecArticle: "les unions hors de l'usage", base: -0.75, moeurs: { freedom: -0.35, piety: 0.25 }, intimes: { acceptance: -0.45, couple: -0.25, pleasure: -0.35 }, traces: { inquisition: 0.25, chaste_orders: 0.15, imposed_unions: 0.2, free_unions: -0.4 }, amendeCp: 1_000, plancher: "tolerated", plafond: "banishment" },
};

/** V4-270 — les délits de coutume : leur nom, et leur amende de base en cuivre. La peine vient du jugement de la pratique. */
const COUTUMES: Record<DelitDeCoutume, Pick<DelitDef, "nom" | "avecArticle" | "amendeCp">> = {
  indecency: { nom: "Indécence", avecArticle: "l'indécence", amendeCp: 500 },
  perjury: { nom: "Parjure", avecArticle: "le parjure", amendeCp: 2_000 },
  forbidden_fare: { nom: "Table interdite", avecArticle: "la table interdite", amendeCp: 300 },
  outrage_to_dead: { nom: "Outrage aux morts", avecArticle: "l'outrage aux morts", amendeCp: 1_500 },
  breach_of_hospitality: { nom: "Hospitalité rompue", avecArticle: "l'hospitalité rompue", amendeCp: 2_500 },
};
const DESERTION: Pick<DelitDef, "nom" | "avecArticle" | "amendeCp"> = { nom: "Désertion", avecArticle: "la désertion", amendeCp: 3_000 };
/** Les armées où l'on doit ses jours ; une compagnie n'a qu'un contrat. */
const LEVEES_QUI_OBLIGENT: ReadonlySet<string> = new Set(["paid", "all_adults", "all_free", "caste", "slave_soldiers", "sworn"]);
const SEDITION: Pick<DelitDef, "nom" | "avecArticle" | "amendeCp"> = { nom: "Sédition", avecArticle: "la sédition", amendeCp: 2_000 };
const nomsDe = (d: Delit) => (d === "desertion" ? DESERTION : d === "sedition" ? SEDITION : deCoutume(d) ? COUTUMES[d] : DEFS[d]);
export const nomDuDelit = (d: Delit): string => nomsDe(d).nom;
export const delitAvecArticle = (d: Delit): string => nomsDe(d).avecArticle;
/** V4-270 — un délit de coutume (ou une désertion) que la ville tolère n'existe pas chez elle : sa page ne le montre pas. */
export const existeIci = (d: Delit, peines: Partial<Record<Delit, Peine>>): boolean => (!deCoutume(d) && d !== "desertion" && d !== "sedition") || (peines[d] !== undefined && peines[d] !== "tolerated");
/** Les délits qui existent dans cette ville, dans l'ordre de `DELITS`. */
export const delitsDeLaVille = (loi: Pick<LoiDeLaVille, "peines">): Delit[] => DELITS.filter((d) => existeIci(d, loi.peines));

/** Ce que l'emprise du pouvoir et quelques traces ajoutent à toutes les peines. */
const POIDS_DE_L_EMPRISE = 0.3;
const TRACES_DE_RIGUEUR: Partial<Record<CleDeTrace, number>> = { strong_rule: 0.2, charter: -0.2, council: -0.1, scapegoats: 0.05 };
/** L'écart propre à chaque ville, de part et d'autre. */
const ECART_LOCAL = 0.12;
/** Sous cette taille, on n'a pas de geôle : on chasse. */
const HABITANTS_POUR_UNE_GEOLE = 400;

/** Les hauts faits qui sont des délits ; le reste (une victoire en se défendant, une humiliation) ne regarde pas la garde. */
const DELIT_DU_HAUT_FAIT: Partial<Record<DeedKind, Delit>> = {
  meurtre: "murder",
  agression: "assault",
  vol: "theft",
  escroquerie: "fraud",
  profanation: "sacrilege",
  prodige: "public_magic",
  liberation: "jailbreak",
};
export const delitDuHautFait = (kind: DeedKind): Delit | null => DELIT_DU_HAUT_FAIT[kind] ?? null;

const SEUIL_TOLERE = -0.3;
const SEUIL_DE_MORT = 0.95;
function peineDe(score: number, bannir: boolean): Peine {
  if (score < SEUIL_TOLERE) return "tolerated";
  if (score < 0.4) return "fine";
  if (score < SEUIL_DE_MORT) return bannir ? "banishment" : "jail";
  return "death";
}

/** V4-342 : mœurs guerrières et emprise additionnées. */
const RIGUEUR_DES_ARMES = 0.75;
/** Une garnison étrangère fait plus de rondes ; une garde qu'on ne paie plus en fait moins, et tend la main. */
const ZELE_D_UNE_GARNISON = 0.1;
const GARDE_SANS_SOLDE = 0.1;

/** V5-80 — combien ces mœurs punissent un délit, de 0 (toléré) à 1 (la mort), sans rien d'autre de la ville : ni trace, ni emprise, ni usage local. */
export function graviteDuDelit(d: DelitDeLoi, axe: (a: MoresAxis) => number): number {
  const def = DEFS[d];
  let score = def.base;
  for (const a in def.moeurs) score += def.moeurs[a as MoresAxis]! * axe(a as MoresAxis);
  return Math.max(0, Math.min(1, (score - SEUIL_TOLERE) / (SEUIL_DE_MORT - SEUIL_TOLERE)));
}

const RICHESSE: Record<SettlementBlockData["wealth"], number> = { modeste: 0.5, correcte: 1, reputee: 2 };

/** La loi de cette ville. `regime` : ses agrégats du jour ; l'équilibre de la ville quand il manque. */
export function loiDeLaVille(ville: SettlementBlockData, regime?: RegimeValues | null): LoiDeLaVille {
  const equilibre = effectiveEquilibrium(initialRegime(ville));
  const jour = regime ?? equilibre;
  const mores = ville.history_present?.mores;
  const axe = (a: MoresAxis): number => (mores ? mores[MORES_AXES.indexOf(a)] / 10 : 0);
  const intimates = ville.history_present?.intimates;
  const usage = (a: IntimateAxis): number => (intimates ? intimates[INTIMATE_AXES.indexOf(a)]! / 10 : 0);
  const traces = new Set((ville.history_present?.traces ?? []).map((t) => t.key));
  const deTraces = (poids: Partial<Record<CleDeTrace, number>> | undefined): number =>
    Object.entries(poids ?? {}).reduce((s, [cle, p]) => s + (traces.has(cle as CleDeTrace) ? p : 0), 0);

  const rigueur = (POIDS_DE_L_EMPRISE * equilibre.grip) / 100 + deTraces(TRACES_DE_RIGUEUR);
  const ferme = traces.has("closed_gates") || axe("openness") <= -0.3;
  const sansGeole = ville.population < HABITANTS_POUR_UNE_GEOLE;

  const peines = {} as Record<Delit, Peine>;
  const amendesCp = {} as Record<Delit, number>;
  for (const d of DELITS_DE_LOI) {
    const def = DEFS[d];
    const rng = new SeededRng(deriveSeed(ville.seed, "loi", d));
    const ecart = ((rng.nextInt(2_001) - 1_000) / 1_000) * ECART_LOCAL;
    const score = def.base + Object.entries(def.moeurs).reduce((s, [a, p]) => s + p * axe(a as MoresAxis), 0) + Object.entries(def.intimes ?? {}).reduce((s, [a, p]) => s + p * usage(a as IntimateAxis), 0) + deTraces(def.traces) + rigueur + ecart;
    const brute = peineDe(score, sansGeole || ferme);
    const peine = def.plafond !== undefined && rangDePeine(brute) > rangDePeine(def.plafond) ? def.plafond : brute;
    peines[d] = rangDePeine(peine) < rangDePeine(def.plancher) ? (def.plancher === "jail" && sansGeole ? "banishment" : def.plancher) : peine;
    // En pièces d'or entières : une amende se dit et se paie d'un geste.
    amendesCp[d] = Math.max(100, Math.round((def.amendeCp * RICHESSE[ville.wealth] * (1 + clamp(score, -0.5, 1))) / 100) * 100);
  }

  // V4-270 : un délit de coutume n'a de peine que si sa pratique y est punie ; l'impensable prend la peine la plus lourde que la ville connaisse.
  const plusLourde = DELITS_DE_LOI.reduce((m, d) => Math.max(m, rangDePeine(peines[d])), rangDePeine("fine"));
  for (const d of DELITS_DE_COUTUME) {
    const j = jugementDuDelit(d, ville);
    const punie = j !== null && (j.cran === "punished" || j.cran === "unthinkable");
    const peine: Peine = !punie ? "tolerated" : j!.cran === "unthinkable" ? PEINES[Math.max(plusLourde, rangDePeine("jail"))]! : j!.reprobation < 0.9 ? "fine" : sansGeole || ferme ? "banishment" : "jail";
    peines[d] = peine === "jail" && sansGeole ? "banishment" : peine;
    amendesCp[d] = Math.max(100, Math.round((COUTUMES[d].amendeCp * RICHESSE[ville.wealth]) / 100) * 100);
  }

  // V4-342 : quitter les rangs se paie du cachot, et de sa vie chez un peuple guerrier que l'on tient de près.
  const finances = ville.history_present?.finances;
  peines.desertion = !finances || !LEVEES_QUI_OBLIGENT.has(finances.levy) ? "tolerated" : axe("warlike") + rigueur >= RIGUEUR_DES_ARMES ? "death" : sansGeole ? "banishment" : "jail";
  amendesCp.desertion = Math.max(100, Math.round((DESERTION.amendeCp * RICHESSE[ville.wealth]) / 100) * 100);
  const gardeSansSolde = finances?.cut?.includes("guard") === true;

  // V4-346 (§9.3) : dire ce que le pouvoir tait n'est un délit que là où il tait quelque chose ; un tribunal ou un pouvoir sans partage punit plus lourd (choix maison).
  const parle = etatQuiParleDeLaVille(ville, jour);
  const censure = parle ? regimeDeLaParole(parle).censorship : "none";
  const geole: Peine = sansGeole ? "banishment" : "jail";
  peines.sedition = censure === "none" ? "tolerated" : censure === "topics" ? (parle!.tribunal ? geole : "fine") : parle!.tribunal ? "banishment" : geole;
  amendesCp.sedition = Math.max(100, Math.round((SEDITION.amendeCp * RICHESSE[ville.wealth]) / 100) * 100);

  const corruption = clamp((jour.corruption + 100) / 200 + (traces.has("charter") ? -0.1 : 0) + (gardeSansSolde ? GARDE_SANS_SOLDE : 0), 0, 1);
  // V4-325 : un trône disputé fait doubler les rondes ; une régence, un peu.
  const trone = ville.history_present?.throne;
  const zele = clamp(0.5 + (0.35 * jour.grip) / 100 + (traces.has("strong_rule") ? 0.15 : 0) + (traces.has("inquisition") ? 0.05 : 0) + zeleDuTrone(trone) + (finances?.garrison ? ZELE_D_UNE_GARNISON : 0) - (gardeSansSolde ? GARDE_SANS_SOLDE : 0) - 0.2 * Math.max(0, corruption - 0.5), 0.1, 0.95);
  const raison = finances?.garrison ? "la ville est occupée, et la garnison du vainqueur double les rondes" : raisonDuZele(trone);
  // Une charte protège tout le monde du pouvoir, donc personne n'est au-dessus d'elle.
  const brut: Privilege = traces.has("charter") || traces.has("council") ? "none" : corruption >= 0.6 ? "rich" : axe("freedom") <= -0.3 ? "nobles" : "none";
  // V4-344 (§8.7) : la vérité contrainte fait tomber le privilège de l'argent ; celui de la naissance ne tient pas au témoignage (choix maison).
  const courante = magieCouranteDeLaVille(ville);
  const privilege: Privilege = courante && brut === "rich" ? "none" : brut;
  const rappel = courante && RAPPEL_PERMIS.has(jugementPropre("raise_dead", ville));
  return { peines, amendesCp, zele, corruption, privilege, ...(raison ? { raisonDuZele: raison } : {}), ...(courante ? { veriteContrainte: true as const } : {}), ...(rappel ? { meurtreDuRappele: peines.assault } : {}) };
}

// ——— Dire la loi, en mots ———————————————————————————————————————————————

const PEINE_EN_MOTS: Record<Peine, string> = { tolerated: "toléré", fine: "amende", jail: "geôle", banishment: "bannissement", death: "mort" };
export const peineEnMots = (p: Peine): string => PEINE_EN_MOTS[p];

/** Du plus lourd au plus léger, les délits de même peine ensemble : « mort : meurtre ; geôle : vol, évasion ». */
export function peinesGroupees(peines: Partial<Record<Delit, Peine>>): { peine: Peine; delits: Delit[] }[] {
  return [...PEINES].reverse().flatMap((peine) => {
    const delits = DELITS.filter((d) => peines[d] === peine && existeIci(d, peines));
    return delits.length === 0 ? [] : [{ peine, delits }];
  });
}

const VERBE: Record<Peine, string> = { tolerated: "On y ferme les yeux sur", fine: "On y punit d'une amende", jail: "On y met au cachot pour", banishment: "On y bannit pour", death: "On y punit de mort" };

/** « On y met au cachot pour le vol et l'évasion. » */
export function phraseDesPeines(peines: Partial<Record<Delit, Peine>>): string {
  return peinesGroupees(peines)
    .map(({ peine, delits }) => {
      const noms = delits.map(delitAvecArticle);
      return `${VERBE[peine]} ${noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}`}.`;
    })
    .join(" ");
}

/** À partir de là, la garde se laisse acheter. */
export const SEUIL_DU_POT_DE_VIN = 0.52;
export const gardeAchetable = (loi: LoiDeLaVille): boolean => loi.corruption >= SEUIL_DU_POT_DE_VIN;

/** « La garde est zélée et se laisse acheter ; la noblesse échappe à la justice. » */
export function phraseDeLaGarde(loi: LoiDeLaVille): string {
  const zele = loi.zele >= 0.65 ? "La garde est zélée" : loi.zele <= 0.4 ? "La garde regarde ailleurs plus souvent qu'à son tour" : "La garde fait son travail, sans plus";
  const argent = gardeAchetable(loi) ? "et se laisse acheter" : "et ne se laisse pas acheter";
  const qui = loi.privilege === "rich" ? " ; qui vit richement échappe à la justice" : loi.privilege === "nobles" ? " ; la noblesse échappe à la justice" : "";
  const verite = loi.veriteContrainte ? " ; les témoignages s'y éprouvent par la magie" : "";
  const rappel = loi.meurtreDuRappele ? ` ; tuer quelqu'un qu'on rappelle ensuite se juge comme des coups (${PEINE_EN_MOTS[loi.meurtreDuRappele]})` : "";
  return `${zele} ${argent}${qui}${verite}${rappel}${loi.raisonDuZele ? ` ; ${loi.raisonDuZele}` : ""}.`;
}

// ——— Ce que le personnage en sait ————————————————————————————————————————

const PREFIXE = "law:";
export const facetteDeLoi = (d: Delit): string => `${PREFIXE}${d}`;
/** Les délits dont ces facettes disent la peine, dans l'ordre de `DELITS` ; tout le reste est ignoré. */
export function loisConnues(facettes: Iterable<string>): Delit[] {
  const sues = new Set(facettes);
  return DELITS.filter((d) => sues.has(facetteDeLoi(d)));
}
