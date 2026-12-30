import { DD_DU_DEGRE, type DegreDeLOmbre } from "../worldgen/envers";
import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { prixMultiplie } from "../rules/priceList";
import { givenName } from "../worldgen/history/lineages";
import { deriveSeed } from "../worldgen/seed";
import type { FamilleDeDenree } from "./familles";
import { METIERS_DU_MILIEU, type MetierDuMilieu } from "./memoire";
import { DENREES_EN_GROS, coursDe, type Cours } from "./negoce";
import type { Politique, PolitiqueDuLieu } from "./politiques";
import { FACTEUR_DU_NIVEAU, type CommerceDuMonde, type DenreeAuMarche, type Marche } from "./prix";

/**
 * V4-88 (specs/economie-des-denrees.md §6.3) — le marché noir : ce qu'une
 * politique retire ou renchérit (V4-87) se vend caché. Ce module dit s'il
 * existe, à quel prix, combien il est dur à trouver, ce qu'on y risque, et ce
 * que coûte de passer une porte sans déclarer ce qu'on porte.
 *
 * `repression` : de 0 à 1, le zèle de la garde de la ville (`loiDeLaVille`),
 * qui suit l'emprise du pouvoir et sa corruption. Le serveur lance les dés
 * (règle 8) ; aucun prix n'est gardé (règle 16).
 *
 * Module PUR.
 */

// ——— Ce qui s'y vend, et à quel prix ————————————————————————————————————

/** La force du marché noir que chaque politique fait naître, de 0 à 1 (spec §6.2). */
const FORCE: Readonly<Record<Politique, number>> = { ban: 1, price_cap: 0.7, requisition: 0.7, monopoly: 0.5, tax: 0.3, state_run: 0.25, licensed: 0.2 };

/** Vendre ce qui manque malgré un prix fixé ou une réquisition se paie un quart de plus que la rareté. */
const PRIME_DU_RATIONNEMENT = 1.25;
/** Ce que la fraude garde de la surcote de l'État : moins cher que l'officiel, plus cher qu'un commerce libre. */
const PART_DE_LA_SURCOTE = 0.6;

/** La force du marché noir de cette denrée ici ; 0 : on la trouve au marché, au prix de tout le monde, ou nulle part. */
export function forceAuNoir(d: Pick<DenreeAuMarche, "niveau" | "politique" | "surcote">): number {
  if (!d.politique) return 0;
  // Sous un prix fixé ou une réquisition, seul ce qui a quitté les étals se vend en cachette.
  if ((d.politique === "price_cap" || d.politique === "requisition") && d.niveau !== "penurie") return 0;
  return FORCE[d.politique];
}

/** Le facteur de prix au marché noir ; `null` : la denrée n'y est pas. */
export function facteurAuNoir(d: DenreeAuMarche): number | null {
  if (forceAuNoir(d) === 0) return null;
  // Sous un interdit, le cours est déjà celui du marché noir (`sousLaPolitique`).
  if (d.politique === "ban") return d.facteur;
  if (d.surcote !== undefined) return (d.facteur / d.surcote) * (1 + PART_DE_LA_SURCOTE * (d.surcote - 1));
  return Math.max(d.facteur, FACTEUR_DU_NIVEAU[d.niveau] * (d.monnaie ?? 1)) * PRIME_DU_RATIONNEMENT;
}

/** Les familles de denrées que le marché noir vend ici, et la force de chacune. */
export function famillesAuNoir(marche: Marche | null): Map<FamilleDeDenree, number> {
  const forces = Object.entries(marche ?? {}).map(([f, d]) => [f as FamilleDeDenree, forceAuNoir(d)] as const);
  return new Map(forces.filter(([, force]) => force > 0));
}

/** La force du marché noir de la ville : celle de son commerce caché le plus fort ; 0 : il n'y en a pas. */
export const forceDeLaVille = (marche: Marche | null): number => Math.max(0, ...famillesAuNoir(marche).values());

/** Les denrées en gros du marché noir de la ville, à son prix. */
export function coursAuNoir(commerce: CommerceDuMonde, siteId: string): Cours[] {
  return DENREES_EN_GROS.flatMap((denree) => {
    const c = coursDe(commerce, siteId, denree);
    const facteur = c ? facteurAuNoir(c) : null;
    return c && facteur !== null ? [{ ...c, facteur, prix: prixMultiplie(denree.prix, facteur) }] : [];
  });
}

/** Ce qu'en touche qui la vend au marché noir, en bonne monnaie : aucune part pour l'État. `null` : personne n'en veut. */
export function facteurDeVenteAuNoir(d: DenreeAuMarche): number | null {
  const facteur = facteurAuNoir(d);
  return facteur === null ? null : facteur / (d.monnaie ?? 1);
}

/** Combien d'objets interdits un contact a sous la main ce mois-ci. */
const OBJETS_DU_CONTACT = 4;

/** Les objets de règle des familles interdites que ce contact propose ce mois-ci, à graine fixe : le même mois, les mêmes. */
export function objetsDuContact(candidats: readonly string[], cle: string, mois: number): string[] {
  const reste = [...candidats].sort();
  const rng = new SeededRng(deriveSeed(mois, "objets-du-milieu", cle));
  return Array.from({ length: Math.min(OBJETS_DU_CONTACT, reste.length) }, () => reste.splice(rng.nextInt(reste.length), 1)[0]!);
}

// ——— Le trouver ———————————————————————————————————————————————————————————

const DD_DE_BASE = 10;
const DD_MIN = 8;
const DD_MAX = 25;

export interface RechercheAuNoir {
  repression: number;
  /** `forceDeLaVille` ; 0 se cherche aussi : rien ne dit au personnage que c'est en vain. */
  force: number;
  population: number;
  /** Quelqu'un du milieu est là : un malfrat, une personne qui revend. */
  milieuIci: boolean;
  /** Ce que la ville dit du personnage ; `null` : rien. */
  humeur: "craint" | "admire" | "meprise" | "partage" | null;
  /** V4-337 : le degré de l'ombre où vit ce commerce (`envers.ts`) ; il remplace la répression et la rareté. Absent : le calcul d'avant. */
  degre?: DegreDeLOmbre;
}

/** Le DD pour trouver le marché noir d'une ville. */
export function ddDuMarcheNoir(p: RechercheAuNoir): number {
  // Ce que chacun tait ne se trouve pas en cherchant : le DD le plus haut, à moins que quelqu'un du milieu soit là.
  const base = p.degre ? (DD_DU_DEGRE[p.degre] ?? DD_MAX) : DD_DE_BASE + Math.round(8 * p.repression) + Math.round(4 * (1 - (p.force || 0.5)));
  // Dans un bourg où tout le monde se connaît, on se tait devant les gens de passage.
  const petit = p.population < 1_000 ? 2 : 0;
  const milieu = p.milieuIci ? -4 : 0;
  // Un mauvais nom ouvre les portes du milieu, une bonne réputation les ferme.
  const nom = p.humeur === "craint" || p.humeur === "meprise" ? -2 : p.humeur === "admire" ? 2 : 0;
  return Math.min(DD_MAX, Math.max(DD_MIN, base + petit + milieu + nom));
}

export interface PersonneDuMilieu {
  cle: string;
  siteId: string;
  nom: string;
  metier: MetierDuMilieu;
  graine: number;
}

/** La personne qui tient le marché noir de cette ville, à graine fixe : elle ne naît au wiki qu'à la découverte. */
export function personneDuMilieu(siteId: string, graineDuMonde: number): PersonneDuMilieu {
  const graine = deriveSeed(graineDuMonde, "milieu", siteId);
  const rng = new SeededRng(graine);
  const metier = METIERS_DU_MILIEU[rng.nextInt(METIERS_DU_MILIEU.length)]!;
  const prenom = givenName(rng);
  return { cle: `noir:${siteId}`, siteId, nom: prenom.charAt(0).toUpperCase() + prenom.slice(1), metier, graine };
}

// ——— Ce qu'on risque ——————————————————————————————————————————————————————

/** La chance d'être vu ou dénoncé à chaque échange : plus la garde a de zèle, et plus il y a de lots, plus elle monte. */
export function chanceDEtrePris(p: { repression: number; lots: number }): number {
  return Math.min(0.6, 0.02 + 0.25 * p.repression + 0.02 * (Math.max(1, p.lots) - 1));
}

/** Combien de lots ce tour a échangés au marché noir, d'après son détail ; 0 : aucun, ou l'échange n'a pas eu lieu. */
export function lotsDuTrafic(detail: Record<string, unknown>): number {
  const t = detail.trade as { noir?: unknown; status?: unknown; qty?: unknown } | undefined;
  return t?.noir === true && t.status === "settled" ? (typeof t.qty === "number" ? t.qty : 1) : 0;
}

/** La chance qu'on fouille à la porte qui porte des denrées interdites. */
export const chanceDeFouille = (repression: number): number => Math.min(0.95, 0.2 + 0.75 * repression);

/** Le DD pour tromper la garde à la porte. `lots` : ce qu'il y a à cacher. */
export function ddDeLaPorte(p: { repression: number; lots: number; avecDesBetes: boolean }): number {
  return DD_DE_BASE + Math.round(8 * p.repression) + (p.lots >= 10 ? 4 : p.lots >= 4 ? 2 : 0) + (p.avecDesBetes ? 1 : 0);
}

/** Ce qui arrive à la porte d'une ville : à ce que le personnage porte d'interdit, et au péage. */
export interface IssueDeLaPorte {
  /** `libre` : on ne l'a pas fouillé ; `cachee` : fouillé, rien trouvé. */
  interdit: "aucun" | "libre" | "cachee" | "pris";
  peage: "aucun" | "du" | "evite" | "trahi";
}

/**
 * La porte d'une ville, d'après des dés déjà lancés par le serveur. `tirage`
 * (de 0 à 1) : la fouille ; `total` : le meilleur d'Escamotage ou de
 * Tromperie, un seul jet pour tout. Qui ne cache rien déclare ses denrées et
 * paie le péage ; ce qui est interdit se fouille dans les deux cas.
 */
export function issueDeLaPorte(p: { repression: number; lotsInterdits: number; peage: boolean; enDouce: boolean; avecDesBetes: boolean; tirage: number; total: number }): IssueDeLaPorte {
  const reussi = p.total >= ddDeLaPorte({ repression: p.repression, lots: p.lotsInterdits, avecDesBetes: p.avecDesBetes });
  const interdit = p.lotsInterdits === 0 ? "aucun" : p.tirage >= chanceDeFouille(p.repression) ? "libre" : reussi ? "cachee" : "pris";
  const peage = !p.peage ? "aucun" : !p.enDouce ? "du" : interdit === "pris" || !reussi ? "trahi" : "evite";
  return { interdit, peage };
}

/** Ce que la garde cherche dans un sac : les lots de denrées dont la ville interdit le commerce. */
export function interdits<L extends { famille: FamilleDeDenree }>(lots: readonly L[], politiques: readonly PolitiqueDuLieu[]): L[] {
  const familles = new Set(politiques.filter((p) => p.policy === "ban").map((p) => p.family));
  return lots.filter((l) => familles.has(l.famille));
}

// ——— La phrase ————————————————————————————————————————————————————————————

const texteDe = (phrase: string) => normalizeForMatching(phrase).replace(/[’`]/g, "'");
const LE_NOIR = /\b(marche (?:noir|clandestin|parallele)|contreband\w*|rece(?:leur|leuse|leurs|leuses)|sous le manteau|trafiqu\w+|(?:vend|achete)\w* en (?:cachette|douce|secret))\b/;
const CHERCHER = /\b(cherch\w*|trouv\w*|ou (?:est|sont|puis|peut|trouver|acheter|vendre)|y a[- ]t[- ]il|connai\w*|sais|savez|sait|demand\w*|interrog\w*|renseign\w*|indiqu\w*|questionn\w*|j'aimerais|je veux|je voudrais|qui (?:vend|achete)\w*)\b/;
const PARLER = /\b(demand\w*|interrog\w*|renseign\w*|questionn\w*|parl\w*|connai\w*|savez|sais-tu|indiqu\w*|y a[- ]t[- ]il|glisse a|offre un verre|paie un verre)\b/;

/** « Je cherche le marché noir » : par quelle compétence ; `null` : la phrase ne le cherche pas. */
export function chercheLeMarcheNoir(phrase: string): "investigation" | "persuasion" | null {
  const t = texteDe(phrase);
  if (!LE_NOIR.test(t) || !CHERCHER.test(t)) return null;
  return PARLER.test(t) ? "persuasion" : "investigation";
}

const MARCHANDISE = "(?:ce que (?:je|on|nous) (?:porte|portons|transporte|transportons)|marchandises?|lots?|sacs?|cargaison|chargement|denrees?|contrebande|sel|fer|grain|ble|soie|epices?|poivre|encens|alcool|vin|biere|laine|fourrures?|teintures?|ivoire|argent|herbes|drogues?|armes)";
const EN_DOUCE = new RegExp(
  `\\b(?:en douce|en fraude|en contrebande|sans (?:rien )?(?:payer|declarer|me faire (?:voir|fouiller|remarquer))|(?:passe|entre|franchi)\\w*\\b[^.?!]*\\b(?:discretement|en cachette)|(?:cach|dissimul|planqu)\\w* [^.?!]{0,30}?\\b${MARCHANDISE}\\b)`
);
/** Le personnage cache ce qu'il porte avant une porte de ville : « je pars pour Ostral en cachant le sel ». */
export function passeEnDouce(phrase: string): boolean {
  return EN_DOUCE.test(texteDe(phrase));
}
