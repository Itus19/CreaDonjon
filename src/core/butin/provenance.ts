import { type Rng } from "../dice/rng";
import { NIVEAUX_D_ABONDANCE, productionDuBiome, type FamilleDeDenree } from "../economie/familles";
import { BESOIN } from "../economie/production";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { DOMAINES, type Domaine } from "../worldgen/doctrineFaits";
import type { Langue } from "../worldgen/langue";
import type { PlaceDeLaMagie } from "../worldgen/puissances";
import type { CleDeTrace } from "../worldgen/reponses";
import type { CleDInstitution } from "../worldgen/societe";
import { ELEMENTS, type Element } from "./elements";
import { factureDuJet } from "./objetAssemble";
import { elementDe, type Propriete, type Reglages } from "./proprietes";
import type { Facture } from "./recette";
import { matiereConvient, matiereCourante, TABLES_DU_BUTIN, type Matiere, type TablesDuButin } from "./tables";

/**
 * V4-403 (specs/butin-procedural.md §7, ADR 0218) — d'où vient un objet : ce que les gens d'une ville, à une époque,
 * savent faire. Le niveau d'un objet est celui de qui l'a fait, jamais celui du personnage. Fonctions PURES, rien n'est
 * gardé (règle 16) : tout se lit sur la page de la ville, déjà chargée par la scène.
 */

/** Ce qu'il faut savoir d'une ville pour dire ce qui en sort. */
export interface FaitsDOrigine {
  population: number;
  /** −1 modeste, 0 correcte, 1 réputée. */
  richesse: -1 | 0 | 1;
  /** Le solde de chaque denrée au marché, en crans (0 : ordinaire), de −2 à 2. */
  denrees: (f: FamilleDeDenree) => number;
  savoirs: readonly { cle: CleDeTrace; depuis: number }[];
  institutions: readonly { cle: CleDInstitution; depuis: number }[];
  /** Absent : une ville dont on n'a pas l'histoire ; la magie y est rare. */
  magie: PlaceDeLaMagie | null;
  /** Les domaines des dieux qu'on y prie au grand jour, chacun avec la part de ses fidèles (0 à 1). */
  domaines: readonly { domaine: Domaine; part: number }[];
  /** Sa terre, sacrée ou maudite. */
  terre: { sacree: boolean; depuis: number } | null;
  langue: Langue | null;
}

const RICHESSES = { modeste: -1, correcte: 0, reputee: 1 } as const;
/** Le premier dieu d'une foi pèse plein, les suivants de moins en moins. */
const POIDS_DU_RANG = [1, 0.5, 0.33, 0.25, 0.2, 0.17];

/**
 * Les faits d'une ville, lus sur sa page. `solde` : l'abondance du monde (V4-84), quand la scène l'a calculée ; sinon ce
 * que donne le biome.
 */
export function faitsDeLaVille(s: SettlementBlockData, solde?: (f: FamilleDeDenree) => number): FaitsDOrigine {
  const h = s.history_present;
  const duBiome = productionDuBiome(s.biome);
  const total = (h?.faiths ?? []).reduce((n, f) => n + f.share, 0);
  return {
    population: s.population,
    richesse: RICHESSES[s.wealth],
    denrees: solde ?? ((f) => duBiome[f] - BESOIN),
    savoirs: (h?.traces ?? []).map((t) => ({ cle: t.key, depuis: t.since })),
    institutions: (h?.society?.institutions ?? []).map((i) => ({ cle: i.key, depuis: i.since })),
    magie: h?.magic ?? null,
    // Une foi cachée ne pose pas sa marque sur ce qui se vend.
    domaines: (h?.faiths ?? []).flatMap((f) =>
      f.status === "hidden" || total === 0 ? [] : (f.doctrine?.gods ?? []).map(([, rang], i) => ({ domaine: DOMAINES[rang]!, part: (f.share / total) * (POIDS_DU_RANG[i] ?? 0) })),
    ),
    terre: h?.hallow ? { sacree: h.hallow.sacred, depuis: h.hallow.since } : null,
    langue: h?.tongue ?? null,
  };
}

/** Une bourgade dont on ne sait rien : ce qui se fait partout. */
const AILLEURS: FaitsDOrigine = { population: 1_500, richesse: 0, denrees: () => 0, savoirs: [], institutions: [], magie: null, domaines: [], terre: null, langue: null };
export const provenanceDeLaVille = (s: SettlementBlockData | null | undefined, annee?: number): Provenance => provenanceDe(s ? faitsDeLaVille(s) : AILLEURS, annee);

export interface Provenance {
  /** Le poids de tirage de chaque matière. */
  matieres: ReadonlyMap<string, number>;
  /** Le niveau ordinaire de ses artisans, et la chance (sur cent) de tomber sur un maître. */
  niveau: number;
  maitres: number;
  /** La part d'objets enchantés (sur mille), et le niveau ordinaire de qui enchante. */
  enchantes: number;
  niveauEnchanteur: number;
  /** Le poids de chaque élément dans ses enchantements ; 1 : ni aimé ni évité. */
  elements: Readonly<Record<Element, number>>;
  langue: Langue | null;
}

/** Les éléments qu'aime chaque domaine divin. */
const ELEMENTS_DU_DOMAINE: Readonly<Record<Domaine, readonly Element[]>> = {
  sun: ["light", "fire"], moon: ["shadow", "mind"], stars: ["space", "time"], storm: ["air"], sea: ["water"], river: ["water"],
  harvest: ["earth", "life"], wild: ["life"], forge: ["fire", "earth"], war: ["fire"], dead: ["shadow"], hearth: ["fire"],
  love: ["mind", "life"], word: ["mind"], magic: ["space"], trade: ["mind"], roads: ["air", "space"], law: ["light", "mind"],
  fate: ["time"], winter: ["water"], healing: ["life"], beasts: ["life"], secrets: ["shadow"], feast: ["life"],
};
/** Ce qu'une foi que toute la ville suit ajoute au poids de ses éléments, et ce qu'ajoute la terre. */
const FERVEUR = 4;
const MARQUE_DE_LA_TERRE = 2;

/** Le niveau ordinaire des artisans selon la taille : hameau, bourg, ville, grande ville. */
const NIVEAUX: readonly (readonly [number, number])[] = [[20_000, 9], [4_000, 7], [800, 5], [0, 3]];
const MAGIES: Readonly<Record<PlaceDeLaMagie, { pourMille: number; niveau: number }>> = {
  absent: { pourMille: 0, niveau: 0 },
  rare: { pourMille: 10, niveau: 4 },
  known: { pourMille: 40, niveau: 7 },
  everywhere: { pourMille: 100, niveau: 10 },
};

/** Une ville sans fer en rapporte encore un peu, à prix d'or : le poids d'une matière par cran d'abondance. */
const parLeMarche = (solde: number): number => (solde <= -2 ? 0.05 : 2 ** Math.min(2, solde));
const CRAN_MAX = (NIVEAUX_D_ABONDANCE.length - 1) / 2;

/** Ce qui sort d'une ville, à une année donnée : un savoir ou une institution plus jeune que l'objet n'y est pour rien. */
export function provenanceDe(f: FaitsDOrigine, annee?: number, tables: TablesDuButin = TABLES_DU_BUTIN): Provenance {
  const deja = (depuis: number) => annee === undefined || depuis <= annee;
  const savoirs = new Set(f.savoirs.filter((s) => deja(s.depuis)).map((s) => s.cle));
  const institutions = new Set(f.institutions.filter((i) => deja(i.depuis)).map((i) => i.cle));
  const magie = f.magie ?? "rare";
  const finMetal = savoirs.has("fine_metal");

  const matieres = new Map<string, number>();
  for (const m of tables.matieres.values()) {
    const marche = m.goods === null ? 1 : parLeMarche(Math.max(-CRAN_MAX, Math.min(CRAN_MAX, f.denrees(m.goods))));
    // L'acier demande un secret de forge, les métaux rares plus encore ; la matière altérée, des gens qui la travaillent.
    const secret = m.key === "steel" ? (finMetal ? 2 : 0.5) : m.craft_min >= 12 ? (finMetal ? 2 : 0.5) : 1;
    const altere = m.key === "altered" ? MAGIES[magie].pourMille / 20 : 1;
    const poids = m.frequency * marche * secret * altere;
    if (poids > 0) matieres.set(m.key, poids);
  }

  const elements = Object.fromEntries(ELEMENTS.map((e) => [e, 1])) as Record<Element, number>;
  for (const { domaine, part } of f.domaines) for (const e of ELEMENTS_DU_DOMAINE[domaine]) elements[e] += FERVEUR * part;
  if (f.terre && deja(f.terre.depuis)) for (const e of f.terre.sacree ? (["light", "life"] as const) : (["shadow"] as const)) elements[e] += MARQUE_DE_LA_TERRE;

  const metiers = institutions.has("craft_guilds");
  const ecole = institutions.has("school") || savoirs.has("magic_school");
  return {
    matieres,
    niveau: Math.max(1, NIVEAUX.find(([seuil]) => f.population >= seuil)![1] + f.richesse + (metiers ? 2 : 0) + (savoirs.has("new_trades") ? 1 : 0) + (institutions.has("school") ? 1 : 0)),
    maitres: 3 + (metiers ? 4 : 0) + (f.population >= 20_000 ? 5 : 0) + (institutions.has("school") ? 2 : 0),
    enchantes: Math.round(MAGIES[magie].pourMille * (ecole ? 1.5 : 1)),
    niveauEnchanteur: MAGIES[magie].niveau + (savoirs.has("magic_school") ? 2 : 0),
    elements,
    langue: f.langue,
  };
}

/** Une clé au hasard, selon les poids ; les poids sont des réels, le tirage reste entier. */
export function auPoids<T>(liste: readonly (readonly [T, number])[], rng: Rng): T | null {
  const total = liste.reduce((n, [, p]) => n + p, 0);
  if (total <= 0) return null;
  let reste = (rng.nextInt(1_000_000) / 1_000_000) * total;
  for (const [cle, p] of liste) if ((reste -= p) < 0) return cle;
  return liste[liste.length - 1]![0];
}

const NIVEAU_MAX = 20;
const autour = (centre: number, rng: Rng): number => Math.max(1, Math.min(NIVEAU_MAX, centre + rng.nextInt(4) + rng.nextInt(4) - 3));

/** Le niveau de l'artisan qui a fait cette pièce : autour de l'ordinaire de la ville, et parfois un maître. */
export function tirerUnArtisan(p: Pick<Provenance, "niveau" | "maitres">, rng: Rng): number {
  const maitre = rng.nextInt(100) < p.maitres;
  return Math.min(NIVEAU_MAX, autour(p.niveau, rng) + (maitre ? 6 : 0));
}

/** Le niveau de qui a enchanté cette pièce ; `null` : elle est sans magie. */
export function tirerUnEnchanteur(p: Pick<Provenance, "enchantes" | "niveauEnchanteur">, rng: Rng): number | null {
  return rng.nextInt(1000) < p.enchantes ? autour(p.niveauEnchanteur, rng) : null;
}

/** La matière de cette pièce : ce qui va à la base et que l'artisan sait travailler ; à défaut, la matière courante. */
export function tirerUneMatiere(p: Pick<Provenance, "matieres">, base: string, niveau: number, rng: Rng, tables: TablesDuButin = TABLES_DU_BUTIN): Matiere {
  const possibles = [...p.matieres].flatMap(([cle, poids]) => {
    const m = tables.matieres.get(cle);
    return m && m.craft_min <= niveau && matiereConvient(m, base) ? [[m, poids] as const] : [];
  });
  return auPoids(possibles, rng) ?? tables.matieres.get(matiereCourante(base))!;
}

/** La facture : un vrai jet de métier. Un ouvrage raté qui se vend quand même est de facture grossière. */
export const tirerUneFacture = (niveau: number, rng: Rng): Facture => factureDuJet(1 + rng.nextInt(20) + niveau) ?? "crude";

/** Ce que la ville aime d'une propriété : le poids de son élément ; une propriété sans élément reste à l'ordinaire. */
export function penchantPour(p: Pick<Provenance, "elements">, propriete: Propriete, set?: Reglages): number {
  const e = elementDe(propriete, set);
  return e ? p.elements[e] : 1;
}
