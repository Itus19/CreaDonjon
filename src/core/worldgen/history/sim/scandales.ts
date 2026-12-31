import { bruitDeLaCoutume, CLES_DE_PRATIQUES, CRANS, froidDeLaTemperature, ORDINAIRES, PRATIQUES, rangBrutDeLaReprobation, rudeDuLieu, type Cran, type Pratique, type PratiqueDef } from "../../coutumes";
import { graineDesMorts, maniereDueLegere } from "../../jugementDesCoutumes";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import { magieCourante, SURCROIT_DE_LA_TORTURE } from "../../savoirs";
import { deriveSeed } from "../../seed";
import { NB_NOUVELLES_VALEURS, rangDeValeur, VALEURS } from "../../valeurs";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { INTIMATE_AXES } from "../../intime";
import { NB_AXES } from "../../moeurs";

/**
 * V4-270 (`specs/societes.md` §1.5) — l'écart entre deux sociétés, dans la
 * simulation. Chez Dwarf Fortress, les guerres naissent des écarts d'éthique ;
 * on reprend l'idée sans couche nouvelle : le scandale de A devant B est le
 * nombre de pratiques que A punit ou tient pour impensables et que B admet ou
 * tient pour dues. Cinq couches qui existent le lisent (relations, guerres,
 * crainte d'une ville conquise, minorités, migrants).
 *
 * Le jugement est celui de la page (`reprobationLegere`, `jugementSansLaLoi`) ;
 * les pratiques que la loi ou la servitude jugent n'y entrent pas, faute de
 * loi dans la simulation. Rien n'est gardé dans l'état : les jugements d'une
 * ville se calculent à la première demande de l'année et servent jusqu'à la
 * fin de l'année (la même année, dans le même ordre de couches, donne toujours
 * le même résultat, d'un seul tenant ou par étapes).
 */

/** Les pratiques que la simulation sait juger : ni loi ni servitude. */
const JUGEES: readonly Pratique[] = CLES_DE_PRATIQUES.filter((p) => {
  const { ailleurs: a, duFoyer }: PratiqueDef = PRATIQUES[p];
  return !duFoyer && (!a || "mort" in a);
});
const RANG_PUNI = CRANS.indexOf("punished");
const RANG_ADMIS = CRANS.indexOf("accepted");

const NB_INTIMES = INTIMATE_AXES.length;
const RANG_ANCETRES = rangDeValeur("ancestors");

/** La graine d'une ville pour ses coutumes, celle que sa page aurait (`ville.seed`) : la simulation n'a pas la page. */
export const graineDeLaVille = (monde: MondeSim, i: number): number => deriveSeed(monde.graine, "coutumes", monde.siteIds[i]!);

/** L'écart propre à chaque ville et pratique, tiré une fois par monde. */
const BRUITS = new WeakMap<MondeSim, Float32Array>();
function bruitsDe(monde: MondeSim, i: number): Float32Array {
  let b = BRUITS.get(monde);
  if (!b) {
    b = new Float32Array(monde.siteIds.length * JUGEES.length).fill(Number.NaN);
    BRUITS.set(monde, b);
  }
  if (Number.isNaN(b[i * JUGEES.length])) {
    const graine = graineDeLaVille(monde, i);
    for (let k = 0; k < JUGEES.length; k++) b[i * JUGEES.length + k] = bruitDeLaCoutume(graine, JUGEES[k]!);
  }
  return b;
}

/** La graine des morts de chaque peuple (le dernier rang : aucun peuple, tirée alors par ville), une fois par monde. */
const GRAINES_DES_MORTS = new WeakMap<MondeSim, Float64Array>();
function graineDesMortsDe(monde: MondeSim, i: number, peuple: number): number {
  const K = monde.peupleIds.length;
  let g = GRAINES_DES_MORTS.get(monde);
  if (!g) {
    g = new Float64Array(K + monde.siteIds.length).fill(-1);
    GRAINES_DES_MORTS.set(monde, g);
  }
  const r = peuple < K ? peuple : K + i;
  if (g[r]! < 0) g[r] = peuple < K ? graineDesMorts(monde.graine, monde.peupleIds[peuple]!) : deriveSeed(graineDeLaVille(monde, i), "morts");
  return g[r]!;
}

const VALEURS_LUES = new Float64Array(VALEURS.length);
const TOUS_LES_RANGS = Array.from({ length: NB_AXES + NB_INTIMES + NB_NOUVELLES_VALEURS }, (_, r) => r);
const TRACES_LUES = new Uint8Array(CLES_DE_TRACES.length);
const RANG_DUE = CRANS.indexOf("due");
const P = JUGEES.length;
const PERMIS_DES_MORTS: readonly Cran[] = ["accepted", "private", "frowned", "shunned"];

/**
 * Chaque pratique jugée, compilée en nombres : la même réprobation que
 * `reprobationLegere` et le même cran que `jugementSansLaLoi` (un test les
 * compare), sans rien allouer, car la simulation juge des centaines de villes
 * chaque année.
 */
const COMPILEES = JUGEES.map((p) => {
  const def = PRATIQUES[p];
  const cles = Object.keys(def.poids) as (keyof typeof def.poids)[];
  const ailleurs = def.ailleurs;
  const mort = ailleurs && "mort" in ailleurs ? ailleurs.mort : null;
  const permis = (mort ? PERMIS_DES_MORTS : (def.crans ?? ORDINAIRES)).map((c) => CRANS.indexOf(c));
  return {
    base: def.base,
    rangs: cles.map((c) => rangDeValeur(c)),
    poids: cles.map((c) => def.poids[c]!),
    seuils: cles.map((c) => def.seuils?.[c] ?? Number.NaN),
    traces: (Object.entries(def.traces ?? {}) as [CleDeTrace, number][]).map(([c, w]) => [CLES_DE_TRACES.indexOf(c), w] as const),
    froid: def.froid ?? 0,
    rude: def.rude ?? 0,
    permis,
    mort,
  };
});

/** Le cran permis le plus proche du cran brut (le premier des permis à égalité, comme `cranDeLaReprobation`). */
function rangPermis(brut: number, permis: readonly number[]): number {
  let meilleur = permis[0]!;
  for (let k = 1; k < permis.length; k++) if (Math.abs(permis[k]! - brut) < Math.abs(meilleur - brut)) meilleur = permis[k]!;
  return meilleur;
}

/**
 * Juge la ville `i` dans `out`, à partir de `debut` : ses vingt-huit valeurs
 * (zéro pour celles qu'un instantané plus ancien ne porte pas), mais les
 * valeurs nouvelles d'un peuple quand `valeursDuPeuple` est donné (une
 * minorité, §1.5), et la manière due de ce peuple.
 */
/**
 * Lit dans `VALEURS_LUES` et `TRACES_LUES` ce que la ville `i` porte, ses
 * valeurs arrondies au dixième comme sur la page (`moresAuRang`) ; toutes, ou
 * les seules `rangs` qu'une pratique regarde.
 */
function lire(state: WorldSimState, i: number, valeursDuPeuple?: ArrayLike<number>, rangs: readonly number[] = TOUS_LES_RANGS): void {
  const m = state.moeurs!;
  for (const r of rangs) {
    const [a, b] = [r - NB_AXES, r - NB_AXES - NB_INTIMES];
    const x = a < 0 ? m.villes[i * NB_AXES + r] : b < 0 ? m.intimes?.[i * NB_INTIMES + a] : valeursDuPeuple ? valeursDuPeuple[b] : m.valeurs?.[i * NB_NOUVELLES_VALEURS + b];
    VALEURS_LUES[r] = Math.round(10 * (x ?? 0)) / 10;
  }
  TRACES_LUES.fill(0);
  for (const t of state.reponses?.traces[i] ?? []) TRACES_LUES[t[0]] = 1;
}

/** Juge dans `out`, à partir de `debut`, ce que `lire` vient de lire de la ville `i`, avec la manière due du peuple `peuple`. */
/** V4-344 (§8.7) : la ville que `lire` vient de lire contraint la vérité par sa magie ; la torture pour savoir y est jugée plus durement. */
let veriteIci = false;
const RANG_TORTURE = JUGEES.indexOf("torture_truth");
const BANNIE = CLES_DE_TRACES.indexOf("magic_ban");
function lireLaVerite(state: WorldSimState, monde: MondeSim, i: number): void {
  veriteIci = monde.savoirs === "alive" && magieCourante(state.puissances?.magie[i] ?? 0, TRACES_LUES[BANNIE] === 1);
}

/** La réprobation d'une pratique compilée, d'après ce que `lire` vient de lire de la ville. */
function reprobationLue(c: (typeof COMPILEES)[number], froid: number, rude: number, bruit: number): number {
  let r = c.base;
  for (let q = 0; q < c.rangs.length; q++) {
    const v = VALEURS_LUES[c.rangs[q]!]!;
    const seuil = c.seuils[q]!;
    r += c.poids[q]! * (Number.isNaN(seuil) ? v : Math.max(0, v - seuil));
  }
  for (let q = 0; q < c.traces.length; q++) if (TRACES_LUES[c.traces[q]![0]] === 1) r += c.traces[q]![1];
  return r + c.froid * froid + c.rude * rude + bruit;
}

function juger(monde: MondeSim, i: number, peuple: number, out: Uint8Array, debut: number): void {
  const valeurs = VALEURS_LUES;
  const froid = froidDeLaTemperature(monde.T[i]);
  const rude = rudeDuLieu(monde.biome?.[i] ?? "grassland", froid);
  const bruits = bruitsDe(monde, i);
  const due = maniereDueLegere(graineDesMortsDe(monde, i, peuple), monde.biome?.[i] ?? "grassland", monde.port[i] === 1, valeurs[RANG_ANCETRES] ?? 0);
  for (let k = 0; k < COMPILEES.length; k++) {
    const c = COMPILEES[k]!;
    if (c.mort !== null && c.mort === due) {
      out[debut + k] = RANG_DUE;
      continue;
    }
    const r = reprobationLue(c, froid, rude, bruits[i * JUGEES.length + k]!) + (veriteIci && k === RANG_TORTURE ? SURCROIT_DE_LA_TORTURE : 0);
    out[debut + k] = rangPermis(rangBrutDeLaReprobation(r), c.permis);
  }
}

/**
 * V4-233 — ce que chaque ville punit et ce qu'elle admet, un bit par pratique
 * (`MOTS` nombres de 32 bits par ville) : compter un scandale entre deux villes
 * est un « et » par mot, au lieu d'une comparaison par pratique.
 */
const MOTS = Math.ceil(P / 32);
interface JugementsLus {
  juges: Uint8Array;
  annee: Float64Array;
  punis: Int32Array;
  admis: Int32Array;
}

/** Le nombre de bits à 1. */
function bits(x: number): number {
  let v = x - ((x >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/**
 * Les jugements de l'année, par ville : un tableau plat (rangs de `CRANS`,
 * dans l'ordre de `JUGEES`) et l'année où chaque ville a été jugée. Hors de
 * l'état : l'instantané n'en garde rien.
 */
const DE_L_ANNEE = new WeakMap<WorldSimState, JugementsLus>();

/** Les jugements d'une ville servent tant d'années : les valeurs nouvelles ne bougent que tous les dix ans (§1.15). */
export const PAS_DES_JUGEMENTS = 10;

/**
 * Le tableau de la décennie, la ville `i` jugée si elle ne l'est pas encore
 * dans cette décennie. Un souvenir de calcul : une histoire reprise d'un
 * instantané au milieu d'une décennie juge ses villes à la reprise, d'après
 * des mœurs qui ont à peine bougé (les mœurs dérivent de quelques centièmes
 * par an), d'où un écart au plus d'un cran sur une pratique. C'est le prix de
 * la tenue au budget : juger chaque année coûtait 1,8 s de plus sur Anteau.
 */
function lusDeLAnnee(state: WorldSimState, monde: MondeSim, i: number, year: number): JugementsLus {
  const n = monde.siteIds.length;
  const decennie = Math.floor(year / PAS_DES_JUGEMENTS);
  let cache = DE_L_ANNEE.get(state);
  if (!cache || cache.annee.length !== n) {
    cache = { juges: new Uint8Array(n * P), annee: new Float64Array(n).fill(Number.NaN), punis: new Int32Array(n * MOTS), admis: new Int32Array(n * MOTS) };
    DE_L_ANNEE.set(state, cache);
  }
  if (cache.annee[i] === decennie) return cache;
  cache.annee[i] = decennie;
  lire(state, i);
  lireLaVerite(state, monde, i);
  juger(monde, i, monde.peuple[i]!, cache.juges, i * P);
  for (let m = 0; m < MOTS; m++) {
    let punis = 0;
    let admis = 0;
    for (let k = m * 32; k < Math.min(P, m * 32 + 32); k++) {
      const rang = cache.juges[i * P + k]!;
      if (rang >= RANG_PUNI) punis |= 1 << (k & 31);
      if (rang <= RANG_ADMIS) admis |= 1 << (k & 31);
    }
    cache.punis[i * MOTS + m] = punis;
    cache.admis[i * MOTS + m] = admis;
  }
  return cache;
}

/** Les jugements de la ville `i` cette année (une vue sur le tableau de l'année, à lire aussitôt). */
export function jugementsDeLAnnee(state: WorldSimState, monde: MondeSim, i: number, year: number): Uint8Array {
  return lusDeLAnnee(state, monde, i, year).juges.subarray(i * JUGEES.length, (i + 1) * JUGEES.length);
}

/**
 * V4-380 — combien la ville `i` rejette une pratique, de 0 (elle s'en
 * accommode) à 1 (impensable). Lu sans passer par le souvenir de la décennie :
 * le remplir plus tôt changerait ce que les autres couches y lisent.
 */
export function rejetDeLaPratique(state: WorldSimState, monde: MondeSim, i: number, pratique: Pratique): number {
  const k = JUGEES.indexOf(pratique);
  lire(state, i, undefined, COMPILEES[k]!.rangs);
  const froid = froidDeLaTemperature(monde.T[i]);
  const r = reprobationLue(COMPILEES[k]!, froid, rudeDuLieu(monde.biome?.[i] ?? "grassland", froid), bruitsDe(monde, i)[i * JUGEES.length + k]!);
  const rang = rangPermis(rangBrutDeLaReprobation(r), COMPILEES[k]!.permis);
  return Math.max(0, rang - RANG_DISCRET) / (CRANS.length - 1 - RANG_DISCRET);
}
const RANG_DISCRET = CRANS.indexOf("private");

/** Les jugements que porterait le peuple `k` dans la ville `i` : les mœurs de la ville, les valeurs nouvelles et la manière due du peuple. */
export function jugementsDuPeuple(state: WorldSimState, monde: MondeSim, i: number, k: number): Uint8Array | null {
  const vp = state.moeurs?.valeursDesPeuples;
  if (!vp || k >= monde.peupleIds.length) return null;
  const out = new Uint8Array(P);
  lire(state, i, vp.slice(k * NB_NOUVELLES_VALEURS, (k + 1) * NB_NOUVELLES_VALEURS));
  lireLaVerite(state, monde, i);
  juger(monde, i, k, out, 0);
  return out;
}

/** Le nombre de pratiques que A punit et que B admet. */
export function compterLeScandale(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let k = 0; k < a.length; k++) if (a[k]! >= RANG_PUNI && b[k]! <= RANG_ADMIS) n += 1;
  return n;
}

/** Les pratiques que A punit et que B admet, les plus graves d'abord (impensable avant puni, puis dans l'ordre du catalogue). */
export function pratiquesDuScandale(a: Uint8Array, b: Uint8Array): Pratique[] {
  const out: [Pratique, number][] = [];
  for (let k = 0; k < a.length; k++) if (a[k]! >= RANG_PUNI && b[k]! <= RANG_ADMIS) out.push([JUGEES[k]!, a[k]!]);
  return out.sort((x, y) => y[1] - x[1]).map(([p]) => p);
}

/** Le scandale de la ville `i` devant la ville `j` cette année (0 sans valeurs nouvelles : un monde plus ancien, ou la couche coupée). */
export function scandaleEntreVilles(state: WorldSimState, monde: MondeSim, i: number, j: number, year: number): number {
  if (!state.moeurs?.valeurs || i < 0 || j < 0) return 0;
  lusDeLAnnee(state, monde, i, year);
  const { punis, admis } = lusDeLAnnee(state, monde, j, year);
  let n = 0;
  for (let m = 0; m < MOTS; m++) n += bits(punis[i * MOTS + m]! & admis[j * MOTS + m]!);
  return n;
}

/** Le jugement d'une pratique, en cran, tel que la simulation le lit (pour les tests). */
export const cranDuRang = (r: number): Cran => CRANS[r]!;
export const PRATIQUES_JUGEES_PAR_LA_SIMULATION = JUGEES;

/**
 * Ce que l'attaquant dit de l'autre, pour la note du journal d'une guerre née
 * d'un scandale (« ils brûlent leurs morts »). Le journal de l'histoire écrit
 * ses notes en français dans le noyau (`tamis.ts`), comme « au nom de la foi ».
 */
export const CE_QU_ON_DIT_D_EUX: Partial<Record<Pratique, string>> = {
  kill_stranger: "ils tuent l'étranger", kill_yielding: "ils achèvent qui se rend", blood_feud: "ils vivent de vendettas", duel: "ils se battent en duel",
  torture_truth: "ils torturent pour savoir", torture_show: "ils torturent en public", strike: "ils frappent les leurs", bear_arms: "ils vont armés partout",
  trophies: "ils gardent des trophées de leurs morts", kill_beast: "ils tuent les bêtes pour rien", fell_tree: "ils abattent les arbres vivants", trespass: "ils entrent partout sans y être priés",
  vandalise: "ils brisent ce qu'ils ne prennent pas", break_oath: "ils trahissent leurs serments", betray: "ils trahissent les leurs", lie_kin: "ils mentent à leur sang",
  lie_stranger: "ils mentent à l'étranger", haggle: "ils marchandent tout", usury: "ils prêtent à usure", beg: "ils mendient",
  foreign_tongue: "ils parlent une langue d'ailleurs", nude_bathing: "ils se baignent nus", public_nudity: "ils vont nus", bare_head: "ils vont tête nue",
  veiled_face: "ils cachent leur visage", body_marks: "ils se marquent le corps", forbidden_meat: "ils mangent ce qu'on ne mange pas", drunkenness: "ils vivent ivres",
  break_fast: "ils rompent le jeûne", eat_sapient: "ils mangent les vaincus", refuse_shared_meal: "ils refusent le pain partagé", bury: "ils enterrent leurs morts",
  burn: "ils brûlent leurs morts", expose: "ils laissent leurs morts aux bêtes", keep_home: "ils gardent leurs morts chez eux", touch_dead: "ils touchent les morts",
  disturb_dead: "ils troublent les morts", raise_dead: "ils rappellent leurs morts", speak_with_dead: "ils parlent aux morts", animate_dead: "ils font marcher les morts",
  refuse_shelter: "ils refusent l'abri", harm_guest: "ils font du mal à leurs hôtes", blood_price: "ils paient le sang en argent", work_on_rest_day: "ils travaillent les jours chômés",
  skip_feast: "ils ne fêtent rien", wed_outsider: "ils marient les leurs aux étrangers",
};
