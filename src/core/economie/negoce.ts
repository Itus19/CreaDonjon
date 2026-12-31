import { normalizeForMatching } from "../linker/normalize";
import { prixMultiplie } from "../rules/priceList";
import { kmDuJour } from "../voyage/vitesse";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { sitesWithinKm } from "../worldgen/reveal";
import type { AbstractWorld } from "../worldgen/world";
import type { OfferPrice } from "../schemas/blocks/priceList";
import { denreesAlterees } from "./alterees";
import { DENREES_ALTEREES, denreeAlteree } from "./denreesAlterees";
import type { FamilleDeDenree, NiveauDAbondance } from "./familles";
import { facteurEnBonneMonnaie, facteurPourQuiVend, horsDesEtals, type CommerceDuMonde, type DenreeAuMarche } from "./prix";
import { VENTES_SUIVIES_MAX, type Marchandage, type SensDuMarchandage, type VentesRecentes } from "./memoire";

/**
 * V4-86 (specs/economie-des-denrees.md §5) — acheter ici, vendre là-bas : les
 * denrées en gros, ce qu'un marchand en donne, le marchandage et les rumeurs
 * de prix. Pur : le moteur fixe tous les nombres (règle 8), et rien d'un prix
 * n'est stocké (règle 16). Seuls restent des faits de jeu : ce qu'on a vendu
 * ici, le marchandage du jour, ce que le personnage a appris.
 */

export interface DenreeEnGros {
  /** Stable : une ligne du sac (`trade_good`) et un savoir du personnage la désignent par cette clé. */
  cle: string;
  famille: FamilleDeDenree;
  /** La denrée nommée (`DENREES_NOMMEES`) dont elle suit l'abondance ; absente : celle de sa famille. */
  nommee?: string;
  /** En livres, comme tout poids du moteur. */
  poidsLb: number;
  prix: OfferPrice;
}

/**
 * Ce qui se vend en gros. Les prix marqués SRD sont ceux de la table
 * « Marchandises » du SRD 5.1 (CC-BY), au poids ou à la surface ; les autres
 * sont des prix maison, à la mesure de cette table. Pas de bête : une
 * monture s'achète déjà comme un objet de règle. V4-217 : les drogues suivent
 * en plus la loi de l'État (`avecLaLoiDesDrogues`).
 */
export const DENREES_EN_GROS: readonly DenreeEnGros[] = [
  { cle: "ble", famille: "grain", poidsLb: 50, prix: { amount: 5, coin: "sp" } }, // SRD : 1 pc la livre
  { cle: "fruits_secs", famille: "produce", poidsLb: 40, prix: { amount: 1, coin: "gp" } },
  { cle: "viande_sechee", famille: "meat", poidsLb: 40, prix: { amount: 2, coin: "gp" } },
  { cle: "poisson_sale", famille: "fish", poidsLb: 40, prix: { amount: 2, coin: "gp" } },
  { cle: "sel", famille: "salt", nommee: "sel", poidsLb: 50, prix: { amount: 25, coin: "sp" } }, // SRD : 5 pc la livre
  { cle: "biere", famille: "drink", poidsLb: 40, prix: { amount: 1, coin: "gp" } },
  { cle: "vin_repute", famille: "drink", nommee: "vin_repute", poidsLb: 20, prix: { amount: 60, coin: "gp" } },
  { cle: "planches", famille: "timber", poidsLb: 100, prix: { amount: 2, coin: "gp" } },
  { cle: "fer", famille: "iron", nommee: "fer", poidsLb: 50, prix: { amount: 5, coin: "gp" } }, // SRD : 1 pa la livre
  { cle: "laine", famille: "cloth", poidsLb: 50, prix: { amount: 5, coin: "gp" } },
  { cle: "fourrures", famille: "cloth", nommee: "fourrures", poidsLb: 30, prix: { amount: 30, coin: "gp" } },
  { cle: "verrerie", famille: "craft", poidsLb: 30, prix: { amount: 15, coin: "gp" } },
  { cle: "herbes", famille: "remedies", poidsLb: 10, prix: { amount: 10, coin: "gp" } },
  { cle: "poivre", famille: "spices", poidsLb: 10, prix: { amount: 20, coin: "gp" } }, // SRD : 2 po la livre
  { cle: "encens", famille: "spices", nommee: "encens", poidsLb: 5, prix: { amount: 25, coin: "gp" } },
  { cle: "epice_rare", famille: "spices", nommee: "epice_rare", poidsLb: 5, prix: { amount: 75, coin: "gp" } }, // SRD : le safran, 15 po la livre
  { cle: "soie", famille: "luxury", nommee: "soie", poidsLb: 10, prix: { amount: 100, coin: "gp" } }, // SRD : 10 po le mètre carré
  { cle: "teinture_rare", famille: "luxury", nommee: "teinture_rare", poidsLb: 5, prix: { amount: 50, coin: "gp" } },
  { cle: "argent", famille: "precious", poidsLb: 10, prix: { amount: 50, coin: "gp" } }, // SRD : 5 po la livre
  { cle: "ivoire", famille: "precious", nommee: "ivoire", poidsLb: 20, prix: { amount: 100, coin: "gp" } },
  { cle: "opium", famille: "drugs", nommee: "opium", poidsLb: 5, prix: { amount: 60, coin: "gp" } },
  { cle: "feuilles_a_macher", famille: "drugs", poidsLb: 10, prix: { amount: 20, coin: "gp" } },
];

/** V4-103 : les denrées altérées se vendent en gros comme les autres, là où le monde en produit. */
const ALTEREES_EN_GROS: readonly DenreeEnGros[] = DENREES_ALTEREES.map(({ cle, famille, poidsLb, prix }) => ({ cle, famille, nommee: cle, poidsLb, prix }));

const PAR_CLE: ReadonlyMap<string, DenreeEnGros> = new Map([...DENREES_EN_GROS, ...ALTEREES_EN_GROS].map((d) => [d.cle, d]));

export function denreeEnGros(cle: string): DenreeEnGros | null {
  return PAR_CLE.get(cle) ?? null;
}

/** Ce qu'une denrée en gros vaut dans une ville. */
export interface Cours extends DenreeAuMarche {
  denree: DenreeEnGros;
  /** Le prix du lot ici, à l'achat, avant marchandage. */
  prix: OfferPrice;
}

export function coursDe(commerce: CommerceDuMonde, siteId: string, denree: DenreeEnGros): Cours | null {
  const cote = denree.nommee ? commerce.nommee(siteId, denree.nommee) : commerce.marche(siteId)?.[denree.famille];
  return cote ? { ...cote, denree, prix: prixMultiplie(denree.prix, cote.facteur) } : null;
}

/** Tous les cours d'une ville, dans l'ordre du catalogue ; vide pour une ville inconnue. Ce qui est en pénurie y est aussi : on le vend cher, on ne l'achète pas. Sauf une denrée altérée : où elle n'arrive pas, personne ne sait qu'elle existe (`coursDe` la cote quand même). V4-217 : ce que la loi interdit n'est au cours d'aucun marché ouvert. */
export function coursDeLaVille(commerce: CommerceDuMonde, siteId: string): Cours[] {
  const alterees = ALTEREES_EN_GROS.flatMap((d) => coursDe(commerce, siteId, d) ?? []).filter((c) => c.niveau !== "penurie");
  return [...DENREES_EN_GROS.flatMap((d) => coursDe(commerce, siteId, d) ?? []), ...alterees].filter((c) => c.politique !== "ban");
}

// ——— Vendre ———

/**
 * Un marchand reprend une denrée en gros à 80 % du prix d'ici, un objet
 * ordinaire à la moitié (la règle des MdJ 2024). Avec le meilleur marchandage
 * (`FACTEURS_DE_MARCHANDAGE`), racheter et revendre au même comptoir ne
 * rapporte jamais rien : 0,8 × 1,1 à la vente, 0,9 à l'achat.
 */
export const REPRISE_EN_GROS = 0.8;
export const REPRISE_D_UN_OBJET = 0.5;

/** Un marché se lasse : chaque vente de la même denrée baisse son prix, jusqu'à la moitié ; une vente s'oublie par jour. */
export const LASSITUDE_MAX = 0.5;

/** Ce que retire chaque vente : un hameau se lasse vite, une grande ville à peine. */
export function lassitudeParVente(population: number): number {
  return population >= 20_000 ? 0.01 : population >= 2_000 ? 0.02 : 0.05;
}

export function ventesEncoreSenties(ventes: readonly VentesRecentes[], lieu: string, cle: string, jour: number): number {
  const v = ventes.find((x) => x.lieu === lieu && x.cle === cle);
  return v ? Math.max(0, v.unites - Math.max(0, jour - v.jour)) : 0;
}

/** Ajoute des ventes ; celles qui ne se sentent plus s'effacent, puis les plus anciennes au-delà du plafond. */
export function noterDesVentes(ventes: readonly VentesRecentes[], p: { lieu: string; cle: string; jour: number; qty: number }): VentesRecentes[] {
  const unites = ventesEncoreSenties(ventes, p.lieu, p.cle, p.jour) + p.qty;
  const autres = ventes.filter((v) => !(v.lieu === p.lieu && v.cle === p.cle) && ventesEncoreSenties(ventes, v.lieu, v.cle, p.jour) > 0);
  return [...autres, { lieu: p.lieu, cle: p.cle, unites, jour: p.jour }].slice(-VENTES_SUIVIES_MAX);
}

/**
 * Ce qu'un marchand donne pour `qty` unités, en cuivre : chacune un peu moins
 * que la précédente. `valeurCp` : le prix d'ici d'une unité ; `reprise` : la
 * part qu'il en rend, marchandage du jour compris ; `pas` : `lassitudeParVente`.
 */
export interface Reprise {
  valeurCp: number;
  reprise: number;
  dejaVendues: number;
  pas: number;
}

export function prixDeVente(p: Reprise, qty: number): number {
  let total = 0;
  for (let i = 0; i < qty; i++) {
    const lassitude = Math.max(LASSITUDE_MAX, 1 - p.pas * (p.dejaVendues + i));
    total += Math.floor(p.valeurCp * p.reprise * lassitude + 1e-9);
  }
  return total;
}

// ——— Marchander ———

/** Le DD d'un marchand : celui d'une demande ordinaire (SRD 5.2.1, action Influence). */
export const DD_DU_MARCHANDAGE = 15;

/** Réussite, puis réussite de 5 ou plus ; un échec de 5 ou plus vexe, et les prix du jour se durcissent. */
export const FACTEURS_DE_MARCHANDAGE = {
  achat: { reussite: 0.95, belle: 0.9, vexe: 1.1 },
  vente: { reussite: 1.05, belle: 1.1, vexe: 0.9 },
} as const;

const MARCHANDER = /\b((?:je|on|tu) (?:le |la |les |lui |leur )?marchandes?|marchandons|marchander|negocie(?:r|s)? (?:le|les|un|son|ses|leurs?|mes?) (?:prix|tarifs?|meilleurs? prix)|negocions (?:le|les) prix|(?<!\bje )(?:baisse[rz]?|baissez) (?:le|les|ton|tes|votre|vos|son|ses) prix|un rabais|une ristourne|un meilleur prix|un prix d'ami|c'est trop cher)\b/;
const VENDRE = /\b(vend(?:s|re|ons)?|revend(?:s|re|ons)?|rachet\w*|reprise|(?:de|pour) (?:mon|ma|mes)|ce que j'apporte)\b/;
const MENACE = /\b(sinon|ou je te|ou je vous|tu le regretteras|vous le regretterez|je te previens|je vous previens)\b/;

/** « Je marchande », « baisse ton prix » : la compétence du jet et son sens ; `null` : rien à marchander. */
export function marchandageDansLaPhrase(phrase: string): { competence: "persuasion" | "intimidation"; sens: SensDuMarchandage } | null {
  const texte = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (!MARCHANDER.test(texte)) return null;
  return { competence: MENACE.test(texte) ? "intimidation" : "persuasion", sens: VENDRE.test(texte) ? "vente" : "achat" };
}

/** L'issue d'un marchandage d'après la marge du jet (total moins DD). */
export function issueDuMarchandage(sens: SensDuMarchandage, marge: number): { issue: "belle" | "reussite" | "tenu" | "vexe"; facteur: number } {
  const f = FACTEURS_DE_MARCHANDAGE[sens];
  if (marge >= 5) return { issue: "belle", facteur: f.belle };
  if (marge >= 0) return { issue: "reussite", facteur: f.reussite };
  if (marge <= -5) return { issue: "vexe", facteur: f.vexe };
  return { issue: "tenu", facteur: 1 };
}

/** Le facteur du jour dans ce lieu, 1 sans marchandage. */
export function facteurDuJour(m: Marchandage | undefined, p: { lieu: string; jour: number; sens: SensDuMarchandage }): number {
  return m && m.lieu === p.lieu && m.jour === p.jour && m.sens === p.sens ? m.facteur : 1;
}

// ——— Les rumeurs de prix ———

/** Au-delà, une nouvelle de marchand n'arrive plus jusqu'ici. */
export const PORTEE_DES_NOUVELLES_KM = 600;
/** Une rumeur tourne quelques jours avant qu'une autre la remplace. */
const JOURS_D_UNE_RUMEUR = 3;

export interface RumeurDePrix {
  /** La ville dont on parle. */
  siteId: string;
  denree: string;
  niveau: NiveauDAbondance;
  /** Le jour où la nouvelle est partie de là-bas : elle était vraie ce jour-là. */
  jour: number;
  km: number;
  /** V4-103 : la nouvelle dit d'où vient une denrée altérée. */
  origine?: true;
}

/** V4-103 : tant de rumeurs de prix sur cent parlent plutôt d'une denrée altérée, là où l'on en a entendu parler. */
const RUMEURS_D_ORIGINE = 30;

/**
 * Ce que disent un marchand, une auberge ou la rue : une ville à portée où une
 * denrée manque, et qui s'achète ici moins cher que là-bas quand c'est
 * possible. À graine fixe : la même rumeur tourne trois jours.
 *
 * **Vraie à sa date** : la nouvelle a voyagé au pas d'un marcheur, elle porte
 * le jour de son départ. Le monde ne change d'état qu'au passage d'une année
 * (V3.2-196) : une nouvelle partie avant ce passage parlerait d'un monde que
 * le moteur ne sait plus relire. `depuisLeJour` la fait taire plutôt que
 * mentir.
 */
export function rumeurDePrix(p: {
  world: AbstractWorld;
  commerce: CommerceDuMonde;
  siteId: string;
  jour: number;
  graine: number;
  /** Le premier jour où l'état actuel du monde était déjà vrai ; `null` : depuis toujours. */
  depuisLeJour?: number | null;
}): RumeurDePrix | null {
  if (!p.world.sites.some((s) => s.id === p.siteId)) return null;
  const kmParJour = kmDuJour("normal", "pied");
  const rng = new SeededRng(deriveSeed(p.graine, `rumeur-de-prix:${p.siteId}:${Math.floor(p.jour / JOURS_D_UNE_RUMEUR)}`));
  const tropRecente = (jour: number) => p.depuisLeJour != null && jour < p.depuisLeJour;
  const proches = sitesWithinKm(p.world, p.siteId, PORTEE_DES_NOUVELLES_KM).filter((x) => x.siteId !== p.siteId).map((x) => ({ ...x, jour: p.jour - Math.max(1, Math.ceil(x.km / kmParJour)) }));
  const origines = denreesAlterees(p.world).flatMap(({ siteId, cle }): RumeurDePrix[] => {
    const la = proches.find((x) => x.siteId === siteId);
    const cote = la && !tropRecente(la.jour) ? p.commerce.nommee(siteId, cle) : null;
    return la && cote ? [{ siteId, denree: cle, niveau: cote.niveau, jour: la.jour, km: la.km, origine: true }] : [];
  });
  if (origines.length > 0 && new SeededRng(deriveSeed(p.graine, "rumeur-d-origine", p.siteId, Math.floor(p.jour / JOURS_D_UNE_RUMEUR))).nextInt(100) < RUMEURS_D_ORIGINE) return origines[rng.nextInt(origines.length)]!;
  const ici = new Map(coursDeLaVille(p.commerce, p.siteId).map((c) => [c.denree.cle, c]));
  const toutes: RumeurDePrix[] = [];
  const bonnes: RumeurDePrix[] = [];
  for (const { siteId, km, jour } of proches) {
    if (tropRecente(jour)) continue;
    for (const la of coursDeLaVille(p.commerce, siteId)) {
      // V4-87 : on ne conseille à personne d'aller vendre ce que l'État interdit là-bas.
      // Une denrée altérée est rare partout : la dire de chaque ville noierait les autres nouvelles.
      if ((la.niveau !== "penurie" && la.niveau !== "rare") || la.politique === "ban" || denreeAlteree(la.denree.cle)) continue;
      const r: RumeurDePrix = { siteId, denree: la.denree.cle, niveau: la.niveau, jour, km };
      toutes.push(r);
      const chezNous = ici.get(la.denree.cle);
      if (chezNous && !horsDesEtals(chezNous) && facteurEnBonneMonnaie(chezNous) < facteurPourQuiVend(la) * REPRISE_EN_GROS) bonnes.push(r);
    }
  }
  const choix = bonnes.length > 0 ? bonnes : toutes;
  if (choix.length === 0) return null;
  return choix[rng.nextInt(choix.length)];
}

const PARLER_DES_PRIX = /\b((?:ou|qui) (?:manque|manquent)|manque[- ]t[- ]il|les cours|le cours d|(?:que|combien) (?:vaut|valent|se vend|se vendent)|les prix (?:ailleurs|la-bas|dans|du|des|pratiques)|(?:des )?nouvelles? (?:du commerce|des marches?|des prix|des routes)|parler (?:du )?commerce|parle (?:du )?commerce|quoi vendre|que vendre|ou vendre|ou revendre|bonnes? affaires?)\b/;

/** « Où manque le sel ? », « je parle commerce avec elle » : la personne qui joue demande ce qu'on dit des prix. */
export function demandeLesPrix(phrase: string): boolean {
  return PARLER_DES_PRIX.test(normalizeForMatching(phrase).replace(/[’`]/g, "'"));
}

// ——— Porter ———

/**
 * Ce que portent les bêtes du sac, en livres (SRD 5.2.1, « Montures et autres
 * animaux », capacité de transport) ; une bête attelée tire cinq fois son poids
 * porté, poids du véhicule compris (« Véhicules »).
 */
export const BETES_DE_SOMME: Readonly<Record<string, number>> = {
  camel: 450, elephant: 1_320, "horse-draft": 540, "horse-riding": 480, mastiff: 195, mule: 420, pony: 225, warhorse: 540,
};
const TRAIT = 5;
export const VEHICULES_LB: Readonly<Record<string, number>> = { carriage: 600, cart: 200, chariot: 100, sled: 300, wagon: 400 };

/**
 * Ce que bêtes et véhicules du sac ajoutent à la charge du personnage. Chaque
 * véhicule prend la bête la plus forte encore libre ; un véhicule sans bête ne
 * porte rien. Le poids du véhicule attelé est retiré de sa charge, et ne pèse
 * donc pas sur le personnage (`vehiculesLb`, à retirer du poids porté).
 */
export function chargeDesBetes(objets: readonly { key: string; qty: number }[]): { capaciteLb: number; vehiculesLb: number } {
  const betes = objets.flatMap((o) => Array<number>(Math.floor(o.qty)).fill(BETES_DE_SOMME[o.key] ?? 0)).filter((n) => n > 0).sort((a, b) => b - a);
  const vehicules = objets.flatMap((o) => Array<number>(Math.floor(o.qty)).fill(VEHICULES_LB[o.key] ?? 0)).filter((n) => n > 0).sort((a, b) => b - a);
  let capaciteLb = 0;
  let vehiculesLb = 0;
  for (const v of vehicules) {
    const bete = betes.shift();
    if (bete === undefined) break;
    capaciteLb += bete * TRAIT - v;
    vehiculesLb += v;
  }
  return { capaciteLb: capaciteLb + betes.reduce((s, n) => s + n, 0), vehiculesLb };
}


/** Ce que le personnage porte et peut porter en route, en livres. */
export interface ChargeEnRoute {
  porteeLb: number;
  capaciteLb: number;
  /** Une bête ou un véhicule du sac porte déjà sa part. */
  aDesBetes: boolean;
}

/** Une monture ou une charrette demandée pour la route sans être dans le sac : un cheval de selle, ou une charrette et son cheval de trait. */
export function chargeDuMoyenLoue(moyen: "pied" | "monture" | "charrette", aDesBetes: boolean): number {
  if (aDesBetes || moyen === "pied") return 0;
  return moyen === "monture" ? BETES_DE_SOMME["horse-riding"] : chargeDesBetes([{ key: "horse-draft", qty: 1 }, { key: "cart", qty: 1 }]).capaciteLb;
}
