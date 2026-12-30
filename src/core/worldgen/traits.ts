import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { infoboxValueText, type InfoboxBlockData, type InfoboxEntry } from "../schemas/blocks/infobox";
import { especeDe, type EspecesDUnePersonne } from "./especes";
import { deriveSeed } from "./seed";

/**
 * V4-31 (ADR 0148) — Les traits physiques d'une personne : des FAITS, tirés
 * par le moteur à graine fixe dans des listes fermées, rangés sur sa page.
 *
 * Cinq traits se transmettent (`TRAITS_TRANSMIS`). Ils se tirent dans une
 * RÉPARTITION, celle du peuple de la personne : tant de cheveux noirs, tant
 * de roux. Une ville tire d'abord le peuple, d'après ceux dont ses gens
 * descendent (V4-32, `history/sim/lignees.ts`). Un enfant dont les parents
 * sont connus tire d'abord dans leurs traits (V4-33).
 *
 * Trois autres (coiffure, signe, allure) sont propres à la personne. Le
 * dernier, l'ascendance, ne se voit que chez une personne de deux espèces
 * (V4-34, `especes.ts`).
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
  /** V4-34 — la marque de l'autre espèce ; les clés sont celles d'`especes.ts`. */
  ancestry: {
    human: "des traits presque humains",
    elf: "des oreilles un peu pointues",
    dwarf: "une ossature épaisse, comme chez les nains",
    halfling: "un visage rond de halfelin",
    gnome: "de grands yeux de gnome",
    goliath: "des marbrures claires sur la peau",
    orc: "deux canines qui dépassent",
    tiefling: "deux amorces de cornes",
    aasimar: "un léger reflet de métal sur la peau",
    dragonborn: "quelques écailles aux tempes",
  },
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

/** V4-320 — La part des gens qui ont ce trait, de 0 à 1 : ce qui se remarque est ce qui est rare. */
export function partDuTrait(trait: Trait, valeur: string): number {
  // Une ascendance mêlée est rare partout.
  if (trait === "ancestry") return 0;
  const rang = (valeursDe(trait) as string[]).indexOf(valeur);
  const poids = (COMMUNE as Partial<Record<Trait, number[]>>)[trait];
  return poids ? (poids[rang] ?? 0) / poids.reduce((a, b) => a + b, 0) : 1 / valeursDe(trait).length;
}

const sansAccent = (texte: string): string => normalizeForMatching(texte);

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
  history_present?: {
    ancestry?: { seed: number; peoples: readonly { key: string; share: number; climate: number | null; species?: string }[] };
    /** V4-41 — l'espèce des peuples d'aujourd'hui, par son nom. */
    species?: readonly { people: string; name: string }[];
  };
}

function unPeuple(graine: number, cle: string, part: number, options: { espece: string; climat?: number | null }): PeupleATirer {
  const espece = especeDe(`${options.espece} ${cle}`)?.cle;
  return { repartition: repartitionDuPeuple(graine, cle, options), part, ...(espece ? { espece } : {}) };
}

/**
 * V4-32 — Les répartitions d'une ville et la part de chacune : celles des
 * peuples dont ses gens descendent. Sans lignées (un monde écrit à la main, ou
 * créé avant), celles de ses peuples déclarés ; sans peuple non plus, la ville
 * est le sien (`cle`) : on s'y ressemble quand même.
 */
export function repartitionsDeLaVille(ville: GensDeLaVille, repli: { graine: number; cle: string }): PersonneATirer["peuples"] {
  const { ancestry: lignees, species } = ville.history_present ?? {};
  // Une page née avant que ses lignées portent leur espèce la lit chez ses peuples d'aujourd'hui.
  const especeDuPeuple = (cle: string, dite?: string) => dite ?? species?.find((e) => e.people === cle)?.name ?? "";
  if (lignees) return lignees.peoples.map((p) => unPeuple(lignees.seed, p.key, p.share, { espece: especeDuPeuple(p.key, p.species), climat: p.climate }));
  const declares = ville.peoples.length > 0 ? ville.peoples : [{ key: repli.cle, share: 1 }];
  return declares.map((p) => unPeuple(repli.graine, p.key, p.share, { espece: especeDuPeuple(p.key) }));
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
  ancestry: /\b(oreilles|cornes|canines|crocs|ecailles)\b/,
  bearing: /\b(boite|boiteu\w*|voutee?|demarche|raide)\b/,
};

/** L'espèce humaine n'a pas d'entrée dans `especes.ts` : elle a le physique de son peuple. */
const HUMAINE = /\bhumaine?s?\b/;

/** Un peuple où tirer quelqu'un : sa répartition, sa part, et son espèce quand on la connaît (elle est déjà dans la répartition). */
export interface PeupleATirer {
  repartition: Repartition;
  part: number;
  espece?: string;
}

export interface PersonneATirer {
  /** Son identifiant : la graine en découle. La même personne a toujours la même tête. */
  id: string;
  /** Tout ce que sa page dit déjà (nom, textes, encadrés). Tait un trait, donne l'âge, le métier et l'espèce ; rien n'en est recopié. */
  texte: string;
  /** Les peuples possibles : ceux de la ville. */
  peuples: readonly PeupleATirer[];
  /** V4-33 — ce que ses parents connus lui transmettent (`traitsATransmettre`) ; un seul : l'autre compte comme la répartition du lieu. */
  parents?: readonly TraitsPhysiques[];
  /** V4-34 — ses espèces connues, par leur clé de règles ; celle que son texte nomme l'emporte. */
  especes?: EspecesDUnePersonne;
  /** Tire ce que la personne était avant que l'âge blanchisse ses cheveux : ce qu'elle a transmis. */
  avantLAge?: true;
}

/**
 * V4-33 — L'hérédité, en trois poids, les mêmes pour tous les traits : le plus
 * souvent celui d'un parent, parfois une valeur voisine, rarement un tirage
 * dans la répartition du lieu (un aïeul qui ressort). Ni dominance ni gène
 * caché : c'est un air de famille, pas de la génétique.
 */
const HEREDITE = { parent: 80, voisine: 12, lieu: 8 } as const;

/** Les couleurs proches ; pour les autres traits, la voisine est celle d'avant ou d'après dans la liste. */
const VOISINES: { hair_color: Partial<Record<ValeurDe<"hair_color">, ValeurDe<"hair_color">[]>>; eyes: Record<ValeurDe<"eyes">, ValeurDe<"eyes">[]> } = {
  hair_color: { black: ["brown"], brown: ["black", "chestnut"], chestnut: ["brown", "blond"], blond: ["chestnut"], red: ["chestnut", "blond"] },
  eyes: { brown: ["black", "hazel"], black: ["brown"], hazel: ["brown", "green"], grey: ["blue"], green: ["hazel", "blue"], blue: ["grey", "green"], amber: ["hazel"] },
};
/** Les teints humains se suivent ; ceux d'autres espèces n'ont pas de voisin. */
const TEINTS_HUMAINS = 6;

function voisinesDe(trait: TraitTransmis, valeur: string): string[] {
  if (trait === "hair_color" || trait === "eyes") return (VOISINES[trait] as Record<string, string[]>)[valeur] ?? [];
  const liste: string[] = valeursDe(trait);
  const i = liste.indexOf(valeur);
  const fin = trait === "skin" ? TEINTS_HUMAINS : liste.length;
  return i < 0 || i >= fin ? [] : [i - 1, i + 1].filter((j) => j >= 0 && j < fin).map((j) => liste[j]!);
}

/** Le trait que les parents transmettent ; `null` : il se tire dans la répartition du lieu. */
function herite(rng: SeededRng, trait: TraitTransmis, parents: readonly TraitsPhysiques[]): string | null {
  // Deux parents au plus ; celui qu'on ne connaît pas compte comme le lieu.
  const parent = parents[rng.nextInt(2)];
  const valeur = parent?.[trait];
  const sort = rng.nextInt(HEREDITE.parent + HEREDITE.voisine + HEREDITE.lieu);
  if (!valeur || sort >= HEREDITE.parent + HEREDITE.voisine) return null;
  const voisines = sort < HEREDITE.parent ? [] : voisinesDe(trait, valeur);
  return voisines.length > 0 ? voisines[rng.nextInt(voisines.length)]! : valeur;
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
 *
 * De deux espèces (V4-34), chaque trait se tire chez l'une ou chez l'autre, et
 * celle qui n'est pas la sienne pour les règles laisse une marque visible.
 */
export function tirerLesTraits(personne: PersonneATirer): TraitsPhysiques {
  const dit = sansAccent(personne.texte);
  const rng = (nom: string) => new SeededRng(deriveSeed(0, personne.id, "traits", nom));
  const nommee = especeDe(dit)?.cle ?? personne.especes?.species ?? (HUMAINE.test(dit) ? "human" : null);
  const ascendances = (personne.especes?.ancestries ?? []).filter((cle) => nommee !== null && (especeDe(cle)?.cle ?? cle) !== (especeDe(nommee)?.cle ?? nommee));
  const especes = nommee === null ? [] : [nommee, ...ascendances].map((cle) => especeDe(cle));
  const melee = especes.length > 1;
  const metier = METIERS.find((m) => m.motif.test(dit));
  // Une humaine d'une ville elfe n'a pas la stature d'une elfe : on ne naît que d'un peuple de son espèce, ou dont on ne sait pas l'espèce.
  const sienne = nommee === null ? null : (especeDe(nommee)?.cle ?? nommee);
  const possibles = personne.peuples.filter((p) => sienne === null || !p.espece || p.espece === sienne);
  const duPeuple = possibles.length > 0 ? possibles[tirer(rng("peuple"), possibles.map((p) => p.part))]!.repartition : COMMUNE;

  const grandAge = !personne.avantLAge && GRAND_AGE.test(personne.texte);
  const estTransmis = (trait: Trait): trait is TraitTransmis => (TRAITS_TRANSMIS as readonly Trait[]).includes(trait);
  const poidsDe = (trait: Exclude<Trait, "ancestry">): number[] => {
    const valeurs = valeursDe(trait);
    if (trait === "sign" || trait === "bearing") return valeurs.map((v) => (metier?.[trait] === v ? 6 : 1));
    if (trait === "hair_style") return valeurs.map(() => 1);
    if (trait === "hair_color" && grandAge) return [...CHEVEUX_DE_L_AGE];
    const espece = melee ? especes[rng(`espece-${trait}`).nextInt(especes.length)] : especes[0];
    const poids = espece?.change[trait] ?? duPeuple[trait];
    return trait === "build" && metier?.build ? poids.map((p, i) => p * metier.build![i]!) : poids;
  };
  const valeurDe = (t: Trait): string | null => {
    if (t === "ancestry") {
      const marques = ascendances.map((cle) => especeDe(cle)?.cle ?? cle).filter((cle) => cle in VALEURS_DES_TRAITS.ancestry);
      return marques.length > 0 ? marques[rng(t).nextInt(marques.length)]! : null;
    }
    const recu = personne.parents?.length && estTransmis(t) && !(t === "hair_color" && grandAge) ? herite(rng(`parents-${t}`), t, personne.parents) : null;
    const poids = poidsDe(t);
    const valeurs: readonly string[] = valeursDe(t);
    // Une valeur voisine de celle d'un parent n'est retenue que si les siens la portent : deux naines n'ont pas d'enfant de taille humaine.
    const duParent = personne.parents?.some((p) => p[t] === recu);
    return recu !== null && (duParent || poids[valeurs.indexOf(recu)]! > 0) ? recu : valeurs[tirer(rng(t), poids)]!;
  };
  // Une espèce sans cheveux n'en a pas ; un enfant de deux espèces, ou d'un peuple à écailles, en a sauf s'il a tiré cette peau.
  const chauve = especes.length === 1 ? especes[0]?.sansCheveux : valeurDe("skin") === "scaled";
  const tus = (trait: Trait) => DEJA_DIT[trait].test(dit) || (chauve && (trait === "hair_color" || trait === "hair_style"));
  return Object.fromEntries(TRAITS.filter((t) => !tus(t)).flatMap((t) => { const v = valeurDe(t); return v === null ? [] : [[t, v]]; })) as TraitsPhysiques;
}

/** Les mots qui nomment une couleur, dans un texte sans accents ni majuscules. */
const COULEURS: { hair_color: Record<ValeurDe<"hair_color">, RegExp>; eyes: Record<ValeurDe<"eyes">, RegExp> } = {
  hair_color: {
    black: /\b(noire?s?|jais|ebene|corbeau)\b/,
    brown: /\b(brune?s?|chocolat)\b/,
    chestnut: /\b(chatains?)\b/,
    blond: /\b(blonde?s?|dores?|dorees?|paille)\b/,
    red: /\b(roux|rousse?s?|cuivree?s?|auburn|flamboyante?s?)\b/,
    grey: /\b(grise?s?|cendree?s?)\b/,
    white: /\b(blancs?|blanches?|neige)\b/,
    salt_and_pepper: /\b(poivre)\b/,
  },
  eyes: {
    brown: /\b(brune?s?|marrons?)\b/,
    black: /\b(noire?s?|jais)\b/,
    hazel: /\bnoisettes?\b/,
    grey: /\b(grise?s?|acier)\b/,
    green: /\b(verte?s?|emeraude)\b/,
    blue: /\b(bleue?s?|azur)\b/,
    amber: /\b(ambre\w*|dores?)\b/,
  },
};
const SUJETS = { hair_color: /\b(?:cheveux|chevelure|tresses|tignasse|meches|criniere)\b([^.;:!?]{0,50})/g, eyes: /\b(?:yeux|iris|prunelles)\b([^.;:!?]{0,40})/g } as const;
const AUTRE_SUJET = /\b(cheveux|chevelure|yeux|regard|iris|prunelles|barbe|sourcils|peau|teint|robe|tunique|manteau|chemise|cape|tablier|foulard|ruban|cuir|laine|encadre\w*)\b/;

/**
 * Les couleurs de cheveux et d'yeux qu'un texte nomme. On ne lit que les mots
 * qui suivent « cheveux » ou « yeux », jusqu'au sujet suivant : un manteau
 * noir n'est pas une chevelure.
 */
export function couleursDites<T extends "hair_color" | "eyes">(trait: T, texte: string): ValeurDe<T>[] {
  const motifs = Object.entries(COULEURS[trait]) as [ValeurDe<T>, RegExp][];
  return [...sansAccent(texte).matchAll(SUJETS[trait])].flatMap((m) => {
    const suite = m[1]!.split(AUTRE_SUJET)[0]!;
    return motifs.filter(([, motif]) => motif.test(suite)).map(([cle]) => cle);
  });
}

const DE_L_AGE: readonly string[] = ["grey", "white", "salt_and_pepper"];

/**
 * V4-33 — Ce qu'une personne transmet : ce qu'elle était avant que l'âge ne
 * blanchisse ses cheveux. Sa page l'emporte (l'encadré, puis une couleur que
 * ses textes nomment : le personnage joué n'a souvent qu'une description) ; le
 * reste est son propre tirage, le même que si on la rencontrait.
 */
export function traitsATransmettre(personne: PersonneATirer, encadre: TraitsPhysiques): TraitsPhysiques {
  const tires = tirerLesTraits({ ...personne, avantLAge: true });
  const [cheveux, yeux] = [couleursDites("hair_color", personne.texte)[0], couleursDites("eyes", personne.texte)[0]];
  const tout: TraitsPhysiques = { ...tires, ...(cheveux ? { hair_color: cheveux } : {}), ...(yeux ? { eyes: yeux } : {}), ...encadre };
  if (tout.hair_color && DE_L_AGE.includes(tout.hair_color)) {
    if (tires.hair_color && !DE_L_AGE.includes(tires.hair_color)) tout.hair_color = tires.hair_color;
    else delete tout.hair_color;
  }
  return Object.fromEntries(TRAITS_TRANSMIS.filter((t) => tout[t]).map((t) => [t, tout[t]])) as TraitsPhysiques;
}

/** Une génération, en années : ce qui sépare deux membres d'une lignée. */
const GENERATION = 28;

/**
 * V4-33 — Une maison de l'histoire, de sa souche à sa `generation`-ième :
 * chaque membre tire ses traits du précédent. On s'y marie entre cousins et
 * cousines, l'autre parent a donc le même air : c'est ce qui rend une dynastie
 * reconnaissable, avec les mêmes poids que pour tout le monde.
 */
export function traitsDeLaMaison(graine: number, maison: string, generation: number, peuples: PersonneATirer["peuples"], especes?: EspecesDUnePersonne): TraitsPhysiques {
  let membre: TraitsPhysiques | null = null;
  for (let g = 0; g <= generation; g++) membre = tirerLesTraits({ id: `${graine}:maison:${maison}:${g}`, texte: "", peuples, ...(especes ? { especes } : {}), ...(membre ? { parents: [membre, membre] } : {}) });
  return membre!;
}

/** Combien de générations séparent deux naissances d'une même maison. */
export const generationsEntre = (aine: number, cadet: number): number => Math.max(0, Math.round((cadet - aine) / GENERATION));

const COMME: Record<TraitTransmis, string> = { eyes: "les yeux", hair_color: "les cheveux", skin: "le teint", stature: "la taille", build: "la carrure" };
/** Ce qui frappe d'abord dans un air de famille ; un trait ordinaire ne se remarque pas. */
const REMARQUABLES: readonly TraitTransmis[] = ["eyes", "hair_color", "stature", "build", "skin"];
const ORDINAIRES: readonly string[] = ["average"];

/** V4-33 — L'air de famille, comme un fait : « les yeux et les cheveux de Mabelle ». `null` : rien de commun qui se remarque. */
export function airDeFamille(enfant: TraitsPhysiques, parent: TraitsPhysiques, nom: string): string | null {
  const communs = REMARQUABLES.filter((t) => enfant[t] !== undefined && enfant[t] === parent[t] && !ORDINAIRES.includes(enfant[t]!)).slice(0, 2);
  return communs.length > 0 ? `${communs.map((t) => COMME[t]).join(" et ")} ${/^[aeiouyàâéèêëîïôûœæ]/i.test(nom) ? "d'" : "de "}${nom}` : null;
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
const LIGNES: Record<Trait, string> = { stature: "Stature", build: "Carrure", skin: "Teint", hair_color: "Cheveux", hair_style: "Coiffure", eyes: "Yeux", sign: "Signe particulier", bearing: "Allure", ancestry: "Ascendance" };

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
  const liste = [mots.stature, mots.build, mots.skin, cheveux, mots.eyes && `yeux ${mots.eyes}`, mots.ancestry, mots.sign, mots.bearing].filter((m): m is string => Boolean(m));
  return liste.length > 0 ? liste.join(", ") : null;
}
