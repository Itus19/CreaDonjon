import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { infoboxValueText, type InfoboxBlockData, type InfoboxEntry } from "../schemas/blocks/infobox";
import { deriveSeed } from "./seed";

/**
 * V4-31 (ADR 0148) — Les traits physiques d'une personne : des FAITS, tirés
 * par le moteur à graine fixe dans des listes fermées, rangés sur sa page.
 *
 * Cinq traits se transmettent (`TRAITS_TRANSMIS`). Ils se tirent dans une
 * RÉPARTITION, celle du peuple de la personne : tant de cheveux noirs, tant
 * de roux. Une ville tire d'abord le peuple, d'après ceux dont ses gens
 * descendent (V4-32, `history/sim/lignees.ts`). V4-33 fera tirer un enfant
 * dans ses parents.
 *
 * Les trois autres (coiffure, signe, allure) sont propres à la personne.
 *
 * Module PUR.
 */

/** Chaque valeur : sa clé stable, et les mots de la page. L'ordre d'une liste est celui de ses poids : on ajoute à la fin. */
export const VALEURS_DES_TRAITS = {
  stature: { short: "petite taille", below_average: "taille plutôt petite", average: "taille moyenne", tall: "taille plutôt haute", very_tall: "très haute taille" },
  build: { thin: "silhouette maigre", lean: "silhouette sèche", average: "carrure ordinaire", sturdy: "carrure solide", broad: "larges épaules", round: "corpulence ronde" },
  skin: { pale: "teint pâle", fair: "teint clair", tan: "teint hâlé", olive: "teint mat", brown: "peau brune", dark: "peau noire", grey: "peau grise", green: "peau verdâtre", red: "peau rougeâtre", scaled: "écailles" },
  hair_color: { black: "noirs", brown: "bruns", chestnut: "châtains", blond: "blonds", red: "roux", grey: "gris", white: "blancs", salt_and_pepper: "poivre et sel" },
  eyes: { brown: "bruns", black: "noirs", hazel: "noisette", grey: "gris", green: "verts", blue: "bleus", amber: "ambrés" },
  hair_style: { short: "coupés court", tied: "attachés sur la nuque", braided: "tressés serré", long: "longs et lâches", messy: "en désordre", combed: "soigneusement peignés", shaved_sides: "rasés sur les tempes" },
  sign: {
    chin_scar: "une cicatrice pâle au menton",
    calloused_hands: "des mains calleuses",
    freckles: "des taches de rousseur",
    broken_nose: "le nez cassé, mal remis",
    ink_stains: "des doigts tachés d'encre",
    missing_tooth: "une dent en moins sur le devant",
    thick_eyebrows: "des sourcils épais",
    old_burn: "une vieille brûlure au poignet",
    beauty_mark: "un grain de beauté près de l'œil",
    laugh_lines: "des rides de rire au coin des yeux",
    dimple: "une fossette à la joue",
    long_fingers: "de longs doigts fins",
    split_brow: "un sourcil fendu",
    copper_ring: "un anneau de cuivre à l'oreille",
  },
  bearing: { upright: "se tient très droit", stooped: "se tient un peu voûté", stiff: "marche avec raideur", lively: "ne tient pas en place", slow: "a le geste lent et sûr", wary: "surveille la pièce du coin de l'œil", heavy: "a le pas lourd", light: "se déplace sans bruit" },
} as const satisfies Record<string, Record<string, string>>;

export type Trait = keyof typeof VALEURS_DES_TRAITS;
export type ValeurDe<T extends Trait> = keyof (typeof VALEURS_DES_TRAITS)[T] & string;
export const TRAITS = Object.keys(VALEURS_DES_TRAITS) as Trait[];
/** Les traits qu'un peuple porte et qu'un enfant hérite. */
export const TRAITS_TRANSMIS = ["stature", "build", "skin", "hair_color", "eyes"] as const satisfies readonly Trait[];
export type TraitTransmis = (typeof TRAITS_TRANSMIS)[number];

/** Les traits tirés ou lus ; un trait absent est tu (la page le dit déjà, ou l'espèce n'en a pas). */
export type TraitsPhysiques = { [T in Trait]?: ValeurDe<T> };

/** Les poids de chaque valeur, dans l'ordre de `VALEURS_DES_TRAITS`. Un poids nul : cette valeur n'existe pas chez eux. */
export type Repartition = Record<TraitTransmis, number[]>;

const valeursDe = <T extends Trait>(trait: T): ValeurDe<T>[] => Object.keys(VALEURS_DES_TRAITS[trait]) as ValeurDe<T>[];
/** Les mots français d'une valeur, tels que la page les montre. */
const motDe = (trait: Trait, valeur: string): string => (VALEURS_DES_TRAITS[trait] as Record<string, string>)[valeur]!;

/** Ce qu'on voit le plus souvent, tous peuples humains confondus. Les teintes d'autres espèces y sont à zéro, comme les cheveux de l'âge. */
const COMMUNE: Repartition = {
  stature: [8, 22, 40, 22, 8],
  build: [10, 20, 34, 18, 9, 9],
  skin: [12, 24, 20, 18, 16, 10, 0, 0, 0, 0],
  hair_color: [24, 28, 22, 14, 7, 0, 0, 0],
  eyes: [36, 14, 14, 12, 10, 14, 0],
};

/** Ce qu'une espèce change à la répartition de son peuple. Repères de portrait, pas des règles : rien ici n'a d'effet en jeu. */
const ESPECES: readonly { motif: RegExp; change: Partial<Repartition>; sansCheveux?: true }[] = [
  { motif: /\b(elfes?|elf|drow|elfique)\b/, change: { stature: [4, 16, 40, 32, 8], build: [22, 44, 28, 4, 2, 0], eyes: [10, 6, 12, 14, 24, 22, 12] } },
  { motif: /\b(nain|naine|nains|naines|dwarf)\b/, change: { stature: [100, 0, 0, 0, 0], build: [0, 4, 20, 36, 32, 8], hair_color: [22, 24, 18, 10, 26, 0, 0, 0] } },
  { motif: /\b(halfelin\w*|halfling|gnomes?)\b/, change: { stature: [100, 0, 0, 0, 0], build: [8, 22, 40, 8, 0, 22] } },
  { motif: /\bgoliaths?\b/, change: { stature: [0, 0, 0, 12, 88], build: [0, 6, 14, 40, 40, 0], skin: [10, 10, 10, 10, 10, 6, 44, 0, 0, 0] } },
  { motif: /\b(orcs?|orques?|demi-orcs?)\b/, change: { stature: [0, 4, 26, 44, 26], build: [0, 8, 18, 38, 36, 0], skin: [0, 0, 0, 6, 8, 4, 40, 42, 0, 0] } },
  { motif: /\b(tieffelin\w*|tiefelin\w*|tieflings?)\b/, change: { skin: [10, 12, 8, 10, 10, 6, 0, 0, 44, 0], eyes: [10, 26, 6, 10, 8, 8, 32] } },
  { motif: /\baasimars?\b/, change: { eyes: [10, 4, 10, 18, 10, 22, 26] } },
  { motif: /\b(drakeides?|sangdragon|dragonborn|kobolds?|hommes?-lezards?|tortues?|tortles?)\b/, change: { skin: [0, 0, 0, 0, 0, 0, 0, 0, 0, 100], eyes: [16, 14, 0, 4, 14, 6, 46] }, sansCheveux: true },
];

const sansAccent = (texte: string): string => normalizeForMatching(texte);
const especeDe = (texte: string) => ESPECES.find((e) => e.motif.test(sansAccent(texte)));

/** Combien un peuple s'écarte du commun : un poids se multiplie ou se divise par quatre et demi, au plus. */
const ECART = 1.5;

/**
 * V4-32 — Ce que le climat du pays d'un peuple fait à sa répartition : des
 * teints, des cheveux et des yeux plus foncés sous un pays chaud, plus clairs
 * sous un pays froid. Un poids se multiplie par `exp(chaleur × pente)`, la
 * chaleur allant de −1 (0 °C et moins) à 1 (24 °C et plus). Un penchant, que
 * le hasard du peuple peut contredire ; aucune portée en jeu.
 */
const PENTE_DU_CLIMAT: Partial<Record<TraitTransmis, readonly number[]>> = {
  skin: [-1.6, -1, 0, 0.6, 1.3, 1.6, 0, 0, 0, 0],
  hair_color: [0.7, 0.3, 0, -1, -0.8, 0, 0, 0],
  eyes: [0.6, 0.6, 0, -0.7, -0.5, -1, 0],
};
const chaleurDe = (climat: number | null): number => (climat === null ? 0 : Math.max(-1, Math.min(1, (climat - 12) / 12)));

/**
 * La répartition d'un peuple, à la graine de son nom : deux peuples ne se
 * ressemblent pas, et le même peuple se ressemble dans toutes les villes d'un
 * monde. `espece` : un texte où elle se lit (son nom, sa clé) ; `climat` :
 * celui de son pays, en °C.
 */
export function repartitionDuPeuple(graineDuMonde: number, peuple: string, { espece = "", climat = null }: { espece?: string; climat?: number | null } = {}): Repartition {
  const change = especeDe(`${espece} ${peuple}`)?.change;
  const chaleur = chaleurDe(climat);
  return Object.fromEntries(
    TRAITS_TRANSMIS.map((trait) => {
      const rng = new SeededRng(deriveSeed(graineDuMonde, "traits-du-peuple", peuple, trait));
      const hasard = () => (rng.nextInt(2001) - 1000) / 1000;
      const poids = change?.[trait] ?? COMMUNE[trait];
      // Le teint suit un penchant d'ensemble (clair ou foncé), pas un tirage par nuance : un peuple n'est pas pâle et noir à la fois.
      const penchant = trait === "skin" ? hasard() : 0;
      const ecart = (i: number) => (trait === "skin" && i < 6 ? (penchant * 1.6 * (i - 2.5)) / 2.5 : hasard());
      return [trait, poids.map((p, i) => p * Math.exp(ECART * ecart(i) + chaleur * (PENTE_DU_CLIMAT[trait]?.[i] ?? 0)))];
    })
  ) as Repartition;
}

/** Ce qu'on sait des gens d'une ville : ses peuples déclarés, et leurs lignées quand l'histoire du monde les a suivies. */
export interface GensDeLaVille {
  peoples: readonly { key: string; share: number }[];
  history_present?: { ancestry?: { seed: number; peoples: readonly { key: string; share: number; climate: number | null }[] } };
}

/**
 * V4-32 — Les répartitions d'une ville et la part de chacune : celles des
 * peuples dont ses gens descendent. Sans lignées (un monde écrit à la main, ou
 * créé avant), celles de ses peuples déclarés ; sans peuple non plus, la ville
 * est le sien (`cle`) : on s'y ressemble quand même.
 */
export function repartitionsDeLaVille(ville: GensDeLaVille, repli: { graine: number; cle: string }): PersonneATirer["peuples"] {
  const lignees = ville.history_present?.ancestry;
  if (lignees) return lignees.peoples.map((p) => ({ repartition: repartitionDuPeuple(lignees.seed, p.key, { climat: p.climate }), part: p.share }));
  const declares = ville.peoples.length > 0 ? ville.peoples : [{ key: repli.cle, share: 1 }];
  return declares.map((p) => ({ repartition: repartitionDuPeuple(repli.graine, p.key), part: p.share }));
}

/** La répartition d'ensemble d'une ville, en parts de 1 par trait : pour comparer deux lieux. */
export function repartitionMelee(peuples: PersonneATirer["peuples"]): Repartition {
  const total = peuples.reduce((s, p) => s + p.part, 0);
  return Object.fromEntries(
    TRAITS_TRANSMIS.map((trait) => [
      trait,
      COMMUNE[trait].map((_, i) => peuples.reduce((s, p) => s + ((p.part / total) * (p.repartition[trait][i] ?? 0)) / p.repartition[trait].reduce((a, b) => a + b, 0), 0)),
    ])
  ) as Repartition;
}

/** L'écart entre deux répartitions mêlées, de 0 (les mêmes gens) à 1 (aucun trait commun). */
export function ecartDesRepartitions(a: Repartition, b: Repartition): number {
  return TRAITS_TRANSMIS.reduce((s, trait) => s + a[trait].reduce((t, v, i) => t + Math.abs(v - (b[trait][i] ?? 0)), 0) / 2, 0) / TRAITS_TRANSMIS.length;
}

const GRAND_AGE = /âgé|\bvieux|\bvieil|septuagénaire|octogénaire/i;
const CHEVEUX_DE_L_AGE: Repartition["hair_color"] = [0, 0, 0, 0, 0, 45, 30, 25];

/** Ce qu'un métier laisse sur le corps : des poids en plus, jamais une certitude. Lu dans le nom ou la page (« Forgeron, d'âge mûr »). */
const METIERS: readonly { motif: RegExp; sign?: ValeurDe<"sign">; bearing?: ValeurDe<"bearing">; build?: number[] }[] = [
  { motif: /\b(forgeron\w*|ferronn\w*|charpenti\w*|macon\w*|docker\w*|portefaix|bucheron\w*|mineu\w*)\b/, sign: "calloused_hands", bearing: "heavy", build: [0.4, 0.8, 1, 2, 2, 1] },
  { motif: /\b(cuisini\w*|boulang\w*|verri\w*)\b/, sign: "old_burn" },
  { motif: /\b(scribe\w*|cler\w*|notaire\w*|copiste\w*|bibliothec\w*|erudit\w*|mage)\b/, sign: "ink_stains", bearing: "stooped", build: [1.4, 1.4, 1, 0.5, 0.5, 1] },
  { motif: /\b(soldat\w*|garde|gardes|mercenaire\w*|capitaine|sergent\w*|chevali\w*|veteran\w*)\b/, sign: "split_brow", bearing: "upright", build: [0.4, 1, 1, 2, 1.6, 0.6] },
  { motif: /\b(voleu\w*|malfrat\w*|contreband\w*|espion\w*)\b/, bearing: "wary" },
  { motif: /\b(paysan\w*|fermi\w*|pecheu\w*|marin|marins|matelot\w*|journali\w*)\b/, sign: "calloused_hands" },
  { motif: /\b(auberg\w*|taverni\w*|marchand\w*)\b/, sign: "laugh_lines", bearing: "lively" },
  { motif: /\b(barde\w*|musicien\w*|luthi\w*|coutur\w*|tailleu\w*)\b/, sign: "long_fingers" },
];

/** Ce qui, dans un texte (sans accents ni majuscules), dit déjà le trait : le moteur ne contredit pas la page. */
const DEJA_DIT: Record<Trait, RegExp> = {
  stature: /\b(taille|petite?s?|grande?s?|geante?|trapue?|haute? (de )?stature)\b/,
  build: /\b(maigre|mince|sec|seche|gros|grosse|ronde?|corpulen\w*|carrure|epaules|silhouette|trapue?|massi[fv]e?|robuste|muscle\w*)\b/,
  skin: /\b(teint|peau|ecailles)\b/,
  hair_color: /\b(cheveux|chevelure|chauve|crane|rouss?e|roux|blonde?|brune?|tignasse)\b/,
  hair_style: /\b(cheveux|chevelure|chauve|crane|tresses?|tresse|tignasse|natte)\b/,
  eyes: /\b(yeux|regard|borgne|aveugle)\b/,
  sign: /\b(cicatrice|balafre|brulure|tatoua\w*|tatoue\w*|bosse|nez|rousseur|calleuses|encre|bagues|foulard)\b/,
  bearing: /\b(boite|boiteu\w*|voutee?|demarche|raide)\b/,
};

export interface PersonneATirer {
  /** Son identifiant : la graine en découle. La même personne a toujours la même tête. */
  id: string;
  /** Tout ce que sa page dit déjà (nom, textes, encadrés). Tait un trait, donne l'âge, le métier et l'espèce ; rien n'en est recopié. */
  texte: string;
  /** Les répartitions possibles et leur part : une par peuple de la ville. */
  peuples: readonly { repartition: Repartition; part: number }[];
}

function tirer(rng: SeededRng, poids: readonly number[]): number {
  const total = poids.reduce((a, b) => a + b, 0);
  let reste = (rng.nextInt(1_000_000) / 1_000_000) * total;
  for (const [i, p] of poids.entries()) {
    if (reste < p) return i;
    reste -= p;
  }
  return poids.findLastIndex((p) => p > 0);
}

/**
 * Les traits d'une personne. Une graine par trait : taire l'un ne change pas
 * les autres. Le peuple se tire une fois, pour les cinq traits transmis.
 */
export function tirerLesTraits(personne: PersonneATirer): TraitsPhysiques {
  const dit = sansAccent(personne.texte);
  const rng = (nom: string) => new SeededRng(deriveSeed(0, personne.id, "traits", nom));
  const espece = especeDe(dit);
  const metier = METIERS.find((m) => m.motif.test(dit));
  const duPeuple = personne.peuples.length > 0 ? personne.peuples[tirer(rng("peuple"), personne.peuples.map((p) => p.part))]!.repartition : COMMUNE;

  const poidsDe = (trait: Trait): number[] => {
    const valeurs = valeursDe(trait);
    if (trait === "sign" || trait === "bearing") return valeurs.map((v) => (metier?.[trait] === v ? 6 : 1));
    if (trait === "hair_style") return valeurs.map(() => 1);
    if (trait === "hair_color" && GRAND_AGE.test(personne.texte)) return [...CHEVEUX_DE_L_AGE];
    const poids = espece?.change[trait] ?? duPeuple[trait];
    return trait === "build" && metier?.build ? poids.map((p, i) => p * metier.build![i]!) : poids;
  };
  const tus = (trait: Trait) => DEJA_DIT[trait].test(dit) || (espece?.sansCheveux && (trait === "hair_color" || trait === "hair_style"));
  return Object.fromEntries(TRAITS.filter((t) => !tus(t)).map((t) => [t, valeursDe(t)[tirer(rng(t), poidsDe(t))]!])) as TraitsPhysiques;
}

/* ---------- Ce qui ne se voit pas ---------- */

export interface SigneCache {
  texte: string;
  dc: number;
  under: string;
}
const SIGNES_CACHES: readonly SigneCache[] = [
  { texte: "Un serpent tatoué autour de l'avant-bras.", dc: 13, under: "sous la manche" },
  { texte: "Une marque au fer, ancienne, sur l'épaule.", dc: 15, under: "sous le col" },
  { texte: "De longues cicatrices de fouet en travers du dos.", dc: 15, under: "sous les vêtements" },
  { texte: "Trois points d'encre à l'intérieur du poignet.", dc: 13, under: "sous la manche" },
  { texte: "Une étoile tatouée dans la nuque.", dc: 12, under: "sous les cheveux" },
  { texte: "Un médaillon gravé d'un prénom, porté à même la peau.", dc: 13, under: "sous les vêtements" },
  { texte: "Une vieille morsure de bête au mollet.", dc: 12, under: "sous la botte" },
];

/** Un signe que les vêtements cachent, pour une personne sur quatre : réservé au MJ, à découvrir. Rien si sa page en parle déjà. */
export function signeCache(id: string, texte: string): SigneCache | null {
  if (DEJA_DIT.sign.test(sansAccent(texte))) return null;
  const rng = new SeededRng(deriveSeed(0, id, "signe-cache"));
  return rng.nextInt(4) === 0 ? SIGNES_CACHES[rng.nextInt(SIGNES_CACHES.length)]! : null;
}

/* ---------- Ranger et relire ---------- */

/** Le titre de l'encadré qui garde les traits sur la page. */
export const TRAITS_LABEL = "Traits physiques";
const LIGNES: Record<Trait, string> = { stature: "Stature", build: "Carrure", skin: "Teint", hair_color: "Cheveux", hair_style: "Coiffure", eyes: "Yeux", sign: "Signe particulier", bearing: "Allure" };

/** Les traits, en lignes d'encadré : des données que la page montre et que chacun peut corriger à la main. */
export function encadreDesTraits(traits: TraitsPhysiques): InfoboxBlockData {
  return { __v: 1, entries: TRAITS.flatMap((t) => {
      const valeur = traits[t];
      return valeur ? [{ label: LIGNES[t], value: motDe(t, valeur) }] : [];
    }) };
}

export interface TraitsLus {
  /** Les valeurs reconnues dans les listes. */
  traits: TraitsPhysiques;
  /** Les mêmes, plus ce qui a été réécrit à la main, tel quel : le wiki l'emporte. */
  mots: { [T in Trait]?: string };
}

export function lireLesTraits(entries: readonly InfoboxEntry[]): TraitsLus {
  const traits: Record<string, string> = {};
  const mots: { [T in Trait]?: string } = {};
  for (const trait of TRAITS) {
    const ligne = entries.find((e) => e.label === LIGNES[trait]);
    const mot = ligne ? infoboxValueText(ligne.value).trim() : "";
    if (!mot) continue;
    mots[trait] = mot;
    const cle = valeursDe(trait).find((v) => sansAccent(motDe(trait, v)) === sansAccent(mot));
    if (cle) traits[trait] = cle;
  }
  return { traits: traits as TraitsPhysiques, mots };
}

/** Les traits en quelques mots, pour le récit d'un tour : « taille moyenne, cheveux bruns, tressés serré, yeux gris… ». */
export function traitsEnMots(mots: TraitsLus["mots"]): string | null {
  const cheveux = mots.hair_color ? `cheveux ${mots.hair_color}${mots.hair_style ? `, ${mots.hair_style}` : ""}` : mots.hair_style ? `cheveux ${mots.hair_style}` : undefined;
  const liste = [mots.stature, mots.build, mots.skin, cheveux, mots.eyes && `yeux ${mots.eyes}`, mots.sign, mots.bearing].filter((m): m is string => Boolean(m));
  return liste.length > 0 ? liste.join(", ") : null;
}
