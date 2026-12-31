import { SeededRng } from "../dice/rng";
import { CLES_D_ECARTS, ECARTS, MOTIFS_DE_COURANT, type Ecart } from "./courants";
import { CLES_DE_PRATIQUES, PRATIQUES, rangBrutDeLaReprobation, rangDeCran, reprobationLegere, type Pratique, type PratiqueDef } from "./coutumes";
import { cultureDuPeuple, motifsDuPeuple, type CultureDuPeuple, type Motif } from "./culture/peuple";
import { tirerPlusieurs, tirerPondere, unAlea } from "./culture/tirage";
import { INTIMATE_AXES } from "./intime";
import { langueTiree, nomLibre, type Langue } from "./langue";
import { MORES_AXES } from "./moeurs";
import { DOMAINES, FORMES_DE_FOI, type Domaine, type FaitsDeFoi, type FormeDeFoi } from "./doctrineFaits";
import { deriveSeed } from "./seed";
import { NB_VALEURS, NOUVELLES_VALEURS, rangDeValeur, VALEURS, type Valeur } from "./valeurs";
import type { WorldReligion } from "./world";

/**
 * V4-384 (`specs/histoire-du-monde.md` §25.7) — ce qu'une foi implique : ses
 * dieux, ses dogmes, ses valeurs, ses rites, ce qu'elle condamne. Rien n'est
 * écrit d'avance : le présent garde des **faits** (`FaitsDeFoi` : la forme et
 * le dieu que dit la carte, le peuple où elle est née, ce qui l'a fait naître,
 * ce que tiennent ses fidèles), et la doctrine s'en déduit à chaque lecture.
 *
 * Les dieux tiennent au peuple, à son pays et à la forme de la foi : ils ne
 * changent jamais, et un courant garde ceux de sa mère. Les dogmes et les
 * interdits tiennent aux valeurs de ses fidèles : ils suivent l'histoire.
 *
 * Module PUR : aucune phrase ici, les mots vivent dans `src/i18n/doctrineFr.ts`.
 */

const FORME_D_AZGAAR: Record<string, FormeDeFoi> = {
  polytheism: "polytheism", animism: "animism", totemism: "animism", "nature worship": "nature", shamanism: "shamanism", "ancestor worship": "ancestors",
  monotheism: "monotheism", dualism: "dualism", pantheism: "pantheism", deism: "deism", syncretism: "syncretism", "non-theism": "philosophy", "dark cult": "dark_cult", cult: "dark_cult",
};
/** Quand la carte ne dit pas la forme : ce que son genre laisse attendre. */
const FORMES_DU_GENRE: Record<WorldReligion["kind"], Partial<Record<FormeDeFoi, number>>> = {
  folk: { polytheism: 4, nature: 3, shamanism: 3, animism: 2, ancestors: 2 },
  organized: { monotheism: 3, polytheism: 2, dualism: 2, pantheism: 1, deism: 1, syncretism: 1, philosophy: 1 },
  cult: { dark_cult: 1 },
  heresy: { monotheism: 2, dualism: 1, pantheism: 1 },
};

/** Les signes du peuple qui appellent un domaine : le dieu porte alors ce signe. */
const DOMAINES_DES_MOTIFS: Partial<Record<Motif, Domaine>> = {
  salt: "sea", stars: "stars", iron: "war", stag: "wild", spring: "healing", ash: "dead", honey: "love", rope: "fate", wind: "storm", bone: "dead", bread: "hearth", mask: "secrets", bell: "law",
  river: "river", yew: "dead", raven: "word", lamp: "hearth", wool: "hearth", amber: "sun", standing_stone: "law", wave: "sea", fire: "forge", snow: "winter", vine: "feast", horse: "roads", bee: "harvest",
  wolf: "beasts", key: "secrets", mirror: "magic", needle: "fate", moon: "moon", sun: "sun", grain: "harvest", hammer: "forge", shell: "sea", mist: "secrets", serpent: "magic", tower: "law", hand: "trade", glass: "magic",
};
const DU_FROID: readonly Domaine[] = ["winter", "hearth", "beasts"];
const DU_CHAUD: readonly Domaine[] = ["sun", "river", "feast"];
/** Ce que chaque forme fait plus souvent prier. */
const DE_LA_FORME: Partial<Record<FormeDeFoi, readonly Domaine[]>> = {
  nature: ["wild", "river", "storm", "harvest", "beasts"],
  animism: ["wild", "river", "beasts", "stars"],
  shamanism: ["dead", "beasts", "healing", "secrets"],
  ancestors: ["hearth", "dead", "law"],
  dark_cult: ["dead", "secrets", "fate", "moon"],
};
/** Les deux puissances d'une foi à deux principes. */
const CONTRAIRES: readonly (readonly [Domaine, Domaine])[] = [["sun", "moon"], ["harvest", "winter"], ["healing", "dead"], ["law", "secrets"], ["hearth", "storm"], ["love", "war"]];

/** Combien de noms chaque forme fait prier : au moins, au plus. */
const NOMBRE: Record<FormeDeFoi, readonly [number, number]> = {
  polytheism: [4, 6], animism: [3, 4], nature: [3, 4], shamanism: [2, 4], ancestors: [2, 3], monotheism: [1, 1], dualism: [2, 2], pantheism: [1, 1], deism: [1, 1], syncretism: [3, 5], philosophy: [0, 0], dark_cult: [1, 1],
};

/** Les mots de la carte qui disent un domaine (« The Ancestor of Lightning »). */
const MOTS_DE_LA_CARTE: readonly (readonly [RegExp, Domaine])[] = [
  [/sun|day|dawn|light\b/, "sun"], [/moon|night|dark|shadow/, "moon"], [/star|sky|heaven|space/, "stars"], [/lightning|thunder|storm|wind|rain|cloud/, "storm"], [/sea|ocean|wave|shark|whale/, "sea"],
  [/river|water/, "river"], [/harvest|plenty|spring|earth/, "harvest"], [/nature|forest|tree|hunt/, "wild"], [/fire|flame|forge|iron|steel|metal/, "forge"], [/war|victory|battle|blood|sword/, "war"],
  [/death|dead|doom|end|grave/, "dead"], [/mother|father|forebear|ancestor|home|family/, "hearth"], [/love|beauty|desire/, "love"], [/word|wisdom|knowledge|truth|speech|seer/, "word"], [/magic|spirit|soul/, "magic"],
  [/gold|wealth|trade/, "trade"], [/road|travel|path/, "roads"], [/justice|law|ruler|king|queen|council|judge|lord/, "law"], [/fate|time|luck|destiny|fortune/, "fate"], [/winter|ice|snow|frost|cold/, "winter"],
  [/life|heal|health/, "healing"], [/secret|unknown|mystery/, "secrets"], [/wine|joy|feast/, "feast"],
  [/swan|python|moose|fox|pegasus|tiger|sheep|wolf|bear|eagle|raven|serpent|snake|horse|bull|lion|stag|deer|owl|boar|crow|hawk|dog|cat|goat|ram|spider|beast|animal|dragon/, "beasts"],
];

/** « Napsahaikaa, The Mother of the Word » : le nom, et ce sur quoi il règne quand l'épithète le dit. */
export function dieuDeLaCarte(deity: string | null | undefined): { nom: string; domaine: Domaine | null } | null {
  const [nom = "", ...reste] = (deity ?? "").split(",");
  if (nom.trim() === "") return null;
  // « The Mother of the Word » : ce qui suit « of » dit plus que ce qui le précède.
  const epithete = reste.join(",").toLowerCase();
  const apres = /\bof\b(.*)$/.exec(epithete)?.[1] ?? "";
  const lire = (t: string) => MOTS_DE_LA_CARTE.find(([re]) => new RegExp(`\\b(?:${re.source})`).test(t))?.[1] ?? null;
  return { nom: nom.trim().slice(0, 80), domaine: lire(apres) ?? lire(epithete) };
}

/** La forme que dit la carte, sinon celle que son genre laisse attendre. */
export function formeDeLaFoi(graine: number, r: Pick<WorldReligion, "kind"> & { form?: string }): FormeDeFoi {
  const dite = FORME_D_AZGAAR[(r.form ?? "").trim().toLowerCase()];
  return dite ?? (tirerPondere(graine, "forme", FORMES_DU_GENRE[r.kind] as Record<FormeDeFoi, number>));
}

/** Les noms que cette religion prie, et sur quoi chacun règne : le dieu de la carte d'abord, les autres dans la langue du peuple. */
export function dieuxDeLaFoi(p: { graine: number; forme: FormeDeFoi; deity: string | null; motifs: readonly Motif[]; climat: number | null; langue: Langue | null }): [string, number][] {
  const { graine, forme } = p;
  const [min, max] = NOMBRE[forme];
  const nombre = min + Math.floor(unAlea(graine, "nb-dieux") * (max - min + 1));
  if (nombre === 0) return [];
  const poids = Object.fromEntries(DOMAINES.map((d) => [d, 1])) as Record<Domaine, number>;
  for (const m of p.motifs) if (DOMAINES_DES_MOTIFS[m]) poids[DOMAINES_DES_MOTIFS[m]] += 6;
  if (p.climat !== null && p.climat <= 4) for (const d of DU_FROID) poids[d] += 3;
  if (p.climat !== null && p.climat >= 18) for (const d of DU_CHAUD) poids[d] += 3;
  for (const d of DE_LA_FORME[forme] ?? []) poids[d] += 3;

  const premier = dieuDeLaCarte(p.deity);
  const tete = premier?.domaine ?? tirerPondere(graine, "domaine", poids);
  poids[tete] = 0;
  let domaines: Domaine[];
  if (forme === "dualism") {
    const paire = CONTRAIRES.find((c) => c.includes(tete));
    domaines = [tete, paire ? (paire[0] === tete ? paire[1] : paire[0]) : tirerPondere(graine, "contraire", poids)];
  } else domaines = [tete, ...tirerPlusieurs(graine, "domaines", poids, nombre - 1)];

  const rng = new SeededRng(deriveSeed(graine, "noms-des-dieux"));
  const langue = p.langue ?? langueTiree(new SeededRng(deriveSeed(graine, "langue-des-dieux")));
  const pris = new Set(premier ? [premier.nom.toLowerCase()] : []);
  return domaines.map((d, k) => [k === 0 && premier ? premier.nom : nomLibre(langue, "people", rng, pris), DOMAINES.indexOf(d)]);
}

/** Une foi suivie au présent, telle que le résumé la garde. */
export interface FoiSuivie {
  id: string;
  /** L'identifiant de sa religion mère (le sien, si c'en est une). */
  racine: string;
  born: FaitsDeFoi["born"];
  inherited: number[];
  /** Le poids et les vingt-huit valeurs (−1 à 1) de chaque ville où on la suit. */
  villes: readonly { poids: number; valeurs: ArrayLike<number> }[];
}

const enDixieme = (v: number): number => Math.max(-10, Math.min(10, Math.round(v * 10))) || 0;

function moyenne(villes: FoiSuivie["villes"]): number[] {
  const total = villes.reduce((s, v) => s + v.poids, 0);
  return VALEURS.map((_, a) => (total > 0 ? villes.reduce((s, v) => s + v.poids * (v.valeurs[a] ?? 0), 0) / total : 0));
}

/** Les faits de chaque foi suivie, dans l'ordre reçu. `monde` : toutes les villes, pour savoir ce qui distingue une foi. */
export function faitsDesFois(p: {
  graine: number;
  religions: readonly WorldReligion[];
  peuples: ReadonlyMap<string, number | null>;
  langues: ReadonlyMap<string, Langue>;
  fois: readonly FoiSuivie[];
  monde: FoiSuivie["villes"];
}): FaitsDeFoi[] {
  const deLaCarte = new Map(p.religions.map((r) => [r.id, r]));
  const world = moyenne(p.monde).map(enDixieme);
  return p.fois.map((f) => {
    const r = deLaCarte.get(f.racine);
    const graine = deriveSeed(p.graine, "doctrine", f.racine);
    const forme = formeDeLaFoi(graine, r ?? { kind: "folk" });
    const peuple = r?.cultureId ?? null;
    const climat = peuple === null ? null : (p.peuples.get(peuple) ?? null);
    const motifs = peuple === null ? [] : motifsDuPeuple(p.graine, peuple, climat);
    return {
      seed: p.graine,
      root: f.racine,
      form: FORMES_DE_FOI.indexOf(forme),
      gods: dieuxDeLaFoi({ graine, forme, deity: r?.deity ?? null, motifs, climat, langue: peuple === null ? null : (p.langues.get(peuple) ?? null) }),
      people: peuple === null ? null : [peuple, climat],
      born: f.born,
      inherited: f.inherited,
      values: moyenne(f.villes).map(enDixieme),
      world,
    };
  });
}

/** Les écarts d'un courant avec ceux qu'il tient de sa lignée (la mère d'abord) : un écart renié par un plus jeune tombe. */
export function ecartsHerites(lignee: readonly (readonly number[])[], siens: readonly number[]): number[] {
  let herites: number[] = [];
  const contredit = (x: number, y: number) => (ECARTS[CLES_D_ECARTS[x]!] as { oppose?: string }).oppose === CLES_D_ECARTS[y];
  for (const generation of [...lignee, siens]) herites = [...herites.filter((x) => !generation.includes(x) && !generation.some((y) => contredit(x, y))), ...(generation === siens ? [] : generation)];
  return herites;
}

// ——— La doctrine ———————————————————————————————————————————————————————————

export const AU_DELA = ["rebirth", "far_shore", "judged", "with_kin", "return_to_earth", "nothing_known"] as const;
export type AuDela = (typeof AU_DELA)[number];
export const HEURES_DE_PRIERE = ["dawn", "noon", "dusk", "night", "before_meals", "before_work", "seventh_day", "new_moon"] as const;
export type HeureDePriere = (typeof HEURES_DE_PRIERE)[number];
export const OFFRANDES = ["bread", "salt", "first_fruits", "incense", "candle", "song", "silence", "iron", "coin", "blood", "water", "hair"] as const;
export type Offrande = (typeof OFFRANDES)[number];

export interface Doctrine {
  forme: FormeDeFoi;
  naissance: { motif: (typeof MOTIFS_DE_COURANT)[number]; annee: number } | null;
  dieux: { nom: string; domaine: Domaine }[];
  /** Le signe du peuple où elle est née, qu'on lui voit porter. */
  signe: Motif | null;
  auDela: AuDela;
  /** Ce qu'elle prêche, le plus fort d'abord : une valeur et son bout (`true` : le côté +). */
  valeurs: { valeur: ValeurPrechee; haut: boolean }[];
  /** Les usages qu'elle tient de sa lignée, en plus des siens. */
  herites: Ecart[];
  priere: HeureDePriere;
  offrande: Offrande;
  culture: Pick<CultureDuPeuple, "naissance" | "majorite" | "arts" | "deuil"> | null;
  /** Ce qu'elle rejette plus durement qu'on ne le fait d'ordinaire, et ce qu'elle passe quand d'autres le reprochent. */
  condamne: Pratique[];
  admet: Pratique[];
}

/** Les valeurs dont une foi fait un dogme : celles de l'intime restent aux villes. */
const PRECHEES = [...MORES_AXES, ...NOUVELLES_VALEURS] as const;
export type ValeurPrechee = (typeof PRECHEES)[number];
const SEUIL_DU_PRECHE = 0.2;
const VALEURS_MAX = 4;
const INTERDITS_MAX = 4;
const ADMIS_MAX = 2;
/** Ce qui la distingue du monde compte plein, ce que tout le monde tient compte pour moitié. */
const PART_COMMUNE = 0.5;
/** Ce qu'un écart ajoute à l'axe qu'il pousse. */
const POIDS_D_UN_ECART = 0.5;

/** Ce que la foi prêche, de −1 à 1 : ses fidèles, ce qui les distingue, et ses écarts. */
export function ceQuElleTient(faits: Pick<FaitsDeFoi, "values" | "world" | "inherited">, ways: readonly string[]): number[] {
  const v = faits.values.map((x, a) => (PART_COMMUNE * x + (x - faits.world[a]!)) / 10);
  for (const w of [...faits.inherited.map((k) => CLES_D_ECARTS[k]!), ...ways]) {
    if (w in ECARTS) for (const [axe, force] of Object.entries(ECARTS[w as Ecart].moeurs)) v[rangDeValeur(axe as Valeur)]! += POIDS_D_UN_ECART * force;
  }
  return v.map((x) => Math.max(-1, Math.min(1, x)));
}

const poids = <K extends string>(cles: readonly K[], plus: Partial<Record<K, number>>): Record<K, number> => Object.fromEntries(cles.map((k) => [k, 1 + (plus[k] ?? 0)])) as Record<K, number>;

/** Les pratiques qu'une foi juge d'elle-même : ni la loi, ni la servitude, ni les manières de traiter ses morts. */
const JUGEES = CLES_DE_PRATIQUES.filter((p) => { const { ailleurs, duFoyer }: PratiqueDef = PRATIQUES[p]; return ailleurs === undefined && !duFoyer; });
/** Rejetée au moins tant, et au moins tant de plus que partout ailleurs. */
const REJET = rangDeCran("frowned");
const PLUS_QU_AILLEURS = 0.12;

/** Tout ce que cette foi implique, déduit de ses faits et de ses écarts (`ways`). La même doctrine à chaque lecture. */
export function doctrineDe(faits: FaitsDeFoi, ways: readonly string[]): Doctrine {
  const forme = FORMES_DE_FOI[faits.form]!;
  const graine = deriveSeed(faits.seed, "doctrine", faits.root);
  const v = ceQuElleTient(faits, ways);
  const de = (cle: Valeur) => v[rangDeValeur(cle)]!;
  const dieux = faits.gods.map(([nom, d]) => ({ nom, domaine: DOMAINES[d]! }));
  const tete = dieux[0]?.domaine;

  // La ville imaginaire où tout le monde est de ce peuple et de cette foi : les formes du peuple s'y lisent comme dans les vraies.
  const n = MORES_AXES.length;
  const entre = (de0: number, a: number) => faits.values.slice(de0, a);
  const culture = faits.people
    ? cultureDuPeuple({
        seed: graine,
        history_present: {
          ancestry: { seed: faits.seed, peoples: [{ key: faits.people[0], share: 100, climate: faits.people[1] }] },
          mores: entre(0, n),
          intimates: entre(n, n + INTIMATE_AXES.length),
          values: entre(n + INTIMATE_AXES.length, NB_VALEURS),
        } as unknown as Parameters<typeof cultureDuPeuple>[0]["history_present"],
      })
    : null;

  const valeurs = PRECHEES.map((valeur, i) => ({ valeur, v: de(valeur), i }))
    .filter((x) => Math.abs(x.v) >= SEUIL_DU_PRECHE)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.i - b.i)
    .slice(0, VALEURS_MAX)
    .map((x) => ({ valeur: x.valeur, haut: x.v > 0 }));

  const juge = { valeurs: v, traces: new Set<never>(), froid: 0, rude: 0 };
  const jugees = JUGEES.map((p) => {
    const r = reprobationLegere(p, juge, 0);
    return { p, rang: rangBrutDeLaReprobation(r), ecart: r - (PRATIQUES[p] as PratiqueDef).base };
  });

  return {
    forme,
    naissance: faits.born && { motif: MOTIFS_DE_COURANT[faits.born[0]]!, annee: faits.born[1] },
    dieux,
    signe: culture?.motifs[0] ?? null,
    auDela: tirerPondere(graine, "au-dela", poids(AU_DELA, { with_kin: forme === "ancestors" ? 8 : 0, return_to_earth: forme === "nature" || forme === "pantheism" ? 5 : 0, judged: forme === "monotheism" || forme === "dualism" ? 4 : 0, nothing_known: forme === "philosophy" || forme === "deism" ? 4 : 0, rebirth: forme === "animism" || forme === "shamanism" ? 2 : 0 })),
    valeurs,
    herites: faits.inherited.map((k) => CLES_D_ECARTS[k]!),
    priere: tirerPondere(graine, "priere", poids(HEURES_DE_PRIERE, { dawn: tete === "sun" ? 6 : 0, night: tete === "moon" || tete === "stars" ? 6 : 0, new_moon: tete === "moon" ? 4 : 0, before_meals: tete === "harvest" || tete === "hearth" ? 5 : 0, before_work: tete === "forge" || tete === "trade" ? 5 : 0, dusk: tete === "dead" ? 5 : 0 })),
    offrande: tirerPondere(graine, "offrande", poids(OFFRANDES, { first_fruits: tete === "harvest" || forme === "nature" ? 5 : 0, iron: tete === "war" || tete === "forge" ? 5 : 0, coin: tete === "trade" ? 5 : 0, water: tete === "river" || tete === "sea" ? 5 : 0, bread: tete === "hearth" ? 5 : 0, blood: forme === "dark_cult" ? 5 : 0, silence: forme === "philosophy" || forme === "deism" ? 5 : 0, song: 0 })),
    culture: culture && { naissance: culture.naissance, majorite: culture.majorite, arts: culture.arts, deuil: culture.deuil },
    condamne: jugees.filter((x) => x.rang >= REJET && x.ecart >= PLUS_QU_AILLEURS).sort((a, b) => b.ecart - a.ecart).slice(0, INTERDITS_MAX).map((x) => x.p),
    admet: jugees.filter((x) => x.rang < REJET && rangBrutDeLaReprobation((PRATIQUES[x.p] as PratiqueDef).base) >= rangDeCran("private") && x.ecart <= -2 * PLUS_QU_AILLEURS).sort((a, b) => a.ecart - b.ecart).slice(0, ADMIS_MAX).map((x) => x.p),
  };
}
