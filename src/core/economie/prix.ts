import { prixMultiplie } from "../rules/priceList";
import type { SuitUneReserve } from "../nature/carteDuPays";
import type { ReserveFamily } from "../nature/familles";
import type { NiveauDeReserve } from "../nature/reserve";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import type { PriceListOffer } from "../schemas/blocks/priceList";
import { facteurDeFamine, presentDe } from "../worldgen/history/present";
import { FACTEUR_DU_STATUT, INTERDIT, LIBRE, TENU, facteurDuMarcheNoir } from "../worldgen/vice";
import type { AbstractWorld } from "../worldgen/world";
import { calculerAbondance, presentDuCommerce } from "./abondance";
import { denreeAlteree } from "./denreesAlterees";
import { DENREES_NOMMEES, FAMILLES_DE_DENREES, FAMILLES_NOURRICIERES, type FamilleDeDenree, type NiveauDAbondance } from "./familles";
import { familleDeLObjet } from "./objets";

/**
 * V4-85 (specs/economie-des-denrees.md §4 et §5) — les prix suivent la rareté.
 * Le prix d'une offre = son prix de base (règles 8 et 18 : jamais changé) × le
 * facteur de sa famille de denrées dans la ville. Pur, et rien n'est stocké
 * (règle 16) : la carte du lieu garde le prix de base, le facteur s'applique à
 * la lecture.
 */

export const FACTEUR_MIN = 0.5;
export const FACTEUR_MAX = 3;

/** Le facteur de prix de chaque niveau d'abondance (spec §4 : de 0,5 à 3). */
export const FACTEUR_DU_NIVEAU: Readonly<Record<NiveauDAbondance, number>> = {
  penurie: FACTEUR_MAX,
  rare: 1.5,
  ordinaire: 1,
  abondant: 0.75,
  surabondant: FACTEUR_MIN,
};

/** V4-80 : le même facteur pour ce qui vient de la réserve d'une contrée (`specs/faune-et-flore.md` §6) ; à « rien », l'offre disparaît. */
const FACTEUR_DE_LA_RESERVE: Readonly<Record<NiveauDeReserve, number>> = {
  rien: FACTEUR_DU_NIVEAU.penurie,
  rare: FACTEUR_DU_NIVEAU.rare,
  ordinaire: FACTEUR_DU_NIVEAU.ordinaire,
  abondant: FACTEUR_DU_NIVEAU.abondant,
  foisonnant: FACTEUR_DU_NIVEAU.surabondant,
};

/** Un écart « net », dont on dit la raison : à partir d'un quart en plus, ou à moitié prix. */
const NET_CHER = 1.25;
const NET_BON_MARCHE = 0.5;
/** Ce qui « vient de loin » : au-delà d'une journée de marche (~39 km), et de quelques villages. */
const LOIN_KM = 100;

/** Pourquoi un prix s'écarte nettement de l'ordinaire. Les phrases vivent dans `src/i18n/denreesFr.ts`. */
export const RAISONS_DE_PRIX = ["famine", "guerre", "loin", "manque", "abonde", "monnaie", "taxe", "regie", "interdit"] as const;
export type RaisonDePrix = (typeof RAISONS_DE_PRIX)[number];

export interface DenreeAuMarche {
  niveau: NiveauDAbondance;
  facteur: number;
  /** `null` : l'écart n'est pas net, il n'y a rien à dire. */
  raison: RaisonDePrix | null;
  /** V4-48 — la part du facteur qui vient d'une monnaie affaiblie (plus de 1) ; absente avec une bonne monnaie. */
  monnaie?: number;
  /** V4-217 — la part du facteur qui va à l'État (taxe, permis, régie), plus de 1 : qui vend ne la touche pas. */
  loi?: number;
  /**
   * V4-217 — la loi de l'État l'interdit : absente de tout marché ouvert. Son
   * `facteur` est alors celui du marché noir, à qui sait où demander.
   */
  interdite?: true;
}

/** V4-217 — la répression dans une ville dont on ne connaît pas l'État. */
const REPRESSION_ORDINAIRE = 0.5;

/** V4-48 — le facteur en bonne monnaie : ce que vaut vraiment une denrée, d'une ville à l'autre ou à la revente. */
export function facteurEnBonneMonnaie(d: Pick<DenreeAuMarche, "facteur" | "monnaie" | "loi">): number {
  return d.facteur / (d.monnaie ?? 1) / (d.loi ?? 1);
}

/** Le marché d'une ville : chaque famille, son niveau, son facteur et sa raison. */
export type Marche = Readonly<Record<FamilleDeDenree, DenreeAuMarche>>;

/** Tout ce que le jeu lit du commerce d'un monde, à son présent. */
export interface CommerceDuMonde {
  /** Le marché d'une ville, famille par famille ; `null` pour une ville inconnue. */
  marche(siteId: string): Marche | null;
  /** V4-86 : une denrée nommée (`DENREES_NOMMEES`, ou altérée, V4-103) dans une ville ; `null` pour une ville inconnue. */
  nommee(siteId: string, cle: string): DenreeAuMarche | null;
  /** V4-86 : la population d'une ville, qui dit combien son marché absorbe ; 0 pour une ville inconnue. */
  population(siteId: string): number;
}

/**
 * Le commerce d'un monde, à son présent.
 *
 * La famine et la guerre sont déjà dans l'abondance (V4-84) : les multiplier
 * encore les compterait deux fois. La famine garde seulement un **plancher** :
 * là où l'on mangeait pour presque rien, une famine ne fait pas baisser les
 * prix, la nourriture et la boisson y coûtent au moins le facteur de la
 * famine (1,15 à 2). La guerre est dite comme raison quand la denrée serait
 * moins rare en paix : on compare au même calcul sans guerre.
 *
 * V4-48 : une monnaie affaiblie multiplie tous les prix de l'État par-dessus
 * la rareté, hors de la fourchette 0,5 à 3 (spec d'histoire §18).
 *
 * V4-217 : la loi de l'État multiplie de même le prix des drogues (spec §6.2).
 */
export function commerceDuMonde(world: AbstractWorld, history: HistorySummary | undefined): CommerceDuMonde {
  const present = presentDuCommerce(history);
  const abondance = calculerAbondance(world, { present });
  const enGuerre = (present.guerres?.length ?? 0) > 0 || (present.enGuerre?.size ?? 0) > 0;
  const enPaix = enGuerre ? calculerAbondance(world, { present: { famines: present.famines, maitres: present.maitres } }) : abondance;
  const sites = new Map(world.sites.map((s) => [s.id, s]));

  const coter = (siteId: string, famille: FamilleDeDenree, niveau: NiveauDAbondance, niveauEnPaix: NiveauDAbondance, km: number | null): DenreeAuMarche => {
    const nourrit = FAMILLES_NOURRICIERES.has(famille) || famille === "drink";
    const presentIci = presentDe(siteId, history, sites.get(siteId)?.regionId);
    const famine = nourrit ? facteurDeFamine(presentIci) : 1;
    const monnaie = presentIci?.monnaie?.prix ?? 1;
    const affamee = famine > 1;
    const rarete = Math.min(FACTEUR_MAX, Math.max(FACTEUR_MIN, FACTEUR_DU_NIVEAU[niveau], affamee ? famine : 0));
    // Sous un interdit, rien ne se vend au grand jour : le prix est celui du marché noir, selon la répression.
    const statut = famille === "drugs" ? (presentIci?.vice?.statuts[0] ?? LIBRE) : LIBRE;
    const loi = statut === INTERDIT ? facteurDuMarcheNoir(presentIci?.stabilite ?? REPRESSION_ORDINAIRE) : FACTEUR_DU_STATUT[statut];
    const facteur = rarete * monnaie * loi;
    let raison: RaisonDePrix | null = null;
    if (statut === INTERDIT) raison = "interdit";
    else if (facteur >= NET_CHER) {
      if (affamee) raison = "famine";
      // Sans la monnaie, le prix ne s'écarterait pas : c'est elle la raison.
      else if (rarete < NET_CHER) raison = loi >= monnaie ? (statut === TENU ? "regie" : "taxe") : "monnaie";
      else if (FACTEUR_DU_NIVEAU[niveauEnPaix] < rarete) raison = "guerre";
      else raison = km !== null && km >= LOIN_KM ? "loin" : "manque";
    } else if (facteur <= NET_BON_MARCHE) raison = "abonde";
    return { niveau, facteur, raison, ...(monnaie > 1 ? { monnaie } : {}), ...(statut === INTERDIT ? { interdite: true as const } : loi > 1 ? { loi } : {}) };
  };

  return {
    marche: (siteId) => {
      if (!sites.has(siteId)) return null;
      const marche = {} as Record<FamilleDeDenree, DenreeAuMarche>;
      for (const f of FAMILLES_DE_DENREES) {
        marche[f] = coter(siteId, f, abondance.niveau(siteId, f), enPaix.niveau(siteId, f), abondance.origine(siteId, f)?.km ?? null);
      }
      return marche;
    },
    nommee: (siteId, cle) => {
      // V4-103 : une denrée altérée que ce monde ne produit pas n'y a pas de prix.
      const alteree = abondance.lieuxTires(cle).length > 0 ? denreeAlteree(cle) : null;
      const famille = alteree?.famille ?? DENREES_NOMMEES.find((d) => d.cle === cle)?.famille;
      if (!sites.has(siteId) || !famille) return null;
      return coter(siteId, famille, abondance.niveauNommee(siteId, cle), enPaix.niveauNommee(siteId, cle), abondance.origineNommee(siteId, cle)?.km ?? null);
    },
    population: (siteId) => sites.get(siteId)?.settlement.population ?? 0,
  };
}

/** Les marchés d'un monde, à son présent ; `null` pour une ville inconnue. */
export function marchesDuMonde(world: AbstractWorld, history: HistorySummary | undefined): (siteId: string) => Marche | null {
  return commerceDuMonde(world, history).marche;
}

/**
 * La famille que suit une offre : celle posée au tirage, sinon celle de sa
 * fiche de règle. Sans l'une ni l'autre, son prix est fixe : c'est un prix
 * écrit à la main (le wiki l'emporte), un service, ou une carte tirée avant
 * V4-85.
 */
export function familleDeLOffre(offre: Pick<PriceListOffer, "family" | "rule_key">): FamilleDeDenree | null {
  return offre.family ?? (offre.rule_key ? familleDeLObjet(offre.rule_key) : null);
}

export interface CarteAuMarche {
  /** Les offres qu'on trouve, au prix d'ici. */
  offers: PriceListOffer[];
  /** Les familles de la carte dont le prix s'écarte nettement, ou qui manquent : de quoi dire pourquoi. */
  ecarts: { famille: FamilleDeDenree; raison: RaisonDePrix; absente: boolean }[];
  /** V4-80 : ce que la saison et la réserve du pays y changent ; absent pour une carte qui ne les suit pas. */
  nature?: {
    /** Les offres chères parce que leur réserve est maigre. */
    raretes: ReadonlyMap<string, ReserveFamily>;
    /** Ce qui manque à la carte de la maison cette semaine. */
    horsSaison: readonly ReserveFamily[];
  };
}

/**
 * La carte d'un lieu au marché de sa ville : le prix d'ici, sans ce qui est en
 * pénurie. Sans marché connu, le prix de base.
 *
 * V4-80 : une offre qui vient de la nature du pays (`reserves`) suit le plus
 * rare des deux, sa réserve ou sa denrée, jamais leur produit : la rareté ne
 * se compte pas deux fois. Elle disparaît quand sa réserve est vide, et
 * seulement là : une ville sans boucherie a encore ses chasseurs.
 */
export function appliquerLeMarche(offres: readonly PriceListOffer[], marche: Marche | null, reserves: ReadonlyMap<string, SuitUneReserve> = new Map()): Omit<CarteAuMarche, "nature"> & { raretes: Map<string, ReserveFamily> } {
  const offers: PriceListOffer[] = [];
  const ecarts = new Map<FamilleDeDenree, CarteAuMarche["ecarts"][number]>();
  const raretes = new Map<string, ReserveFamily>();
  for (const o of offres) {
    const famille = familleDeLOffre(o);
    const cote = famille ? marche?.[famille] : undefined;
    const reserve = reserves.get(o.id);
    if (reserve) {
      if (reserve.niveau === "rien") continue;
      const nature = FACTEUR_DE_LA_RESERVE[reserve.niveau];
      const facteur = Math.max(nature, cote?.facteur ?? 0);
      if (cote?.raison && cote.facteur > nature && famille) ecarts.set(famille, { famille, raison: cote.raison, absente: ecarts.get(famille)?.absente ?? false });
      else if (nature >= NET_CHER) raretes.set(o.id, reserve.famille);
      offers.push(facteur === 1 ? o : { ...o, price: prixMultiplie(o.price, facteur) });
      continue;
    }
    if (!famille || !cote) {
      offers.push(o);
      continue;
    }
    const absente = cote.niveau === "penurie" || cote.interdite === true;
    if (cote.raison) ecarts.set(famille, { famille, raison: cote.raison, absente });
    if (!absente) offers.push(cote.facteur === 1 ? o : { ...o, price: prixMultiplie(o.price, cote.facteur) });
  }
  return { offers, ecarts: [...ecarts.values()], raretes };
}
