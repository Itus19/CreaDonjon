import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { PART_NEUTRE } from "../worldgen/traits";
import type { UsagesDeLIntime } from "../worldgen/intime";
import { naissancesDe, type Parente } from "../worldgen/parente";
import { agesSelonLEspece, facteurDeRichesse, facteurDesRemedes, mortsJeunesDuFoyer, PART_DES_SEULS, PART_DES_STERILES, PART_QUI_EN_ELEVE, voieDuFoyer, type ManiereDeLaVoie, type NaissancesDeLaVille, type VoieChoisie, type VoieDUnEnfant } from "./naissances";
import type { Aisance } from "../worldgen/condition";
import { AGE_ADULTE, DUREE_DE_VIE_MAX, DUREE_DE_VIE_MIN, ECART_PARENT_ENFANT_MAX, ECART_PARENT_ENFANT_MIN } from "./ages";

/**
 * V4-238 — La famille de n'importe qui, au présent (`specs/intrigues.md`
 * §16.2, ADR 0184).
 *
 * Méthode des agrégats (ADR 0104) : la famille d'une personne se CALCULE à
 * graine fixe (graine du monde, ancre) et ne se stocke pas. Un membre ne
 * devient une page qu'en entrant en jeu ; sa relation est alors écrite au
 * wiki et le calcul la relit comme une donnée.
 *
 * - **L'ancre** est la personne dont on part ; ses proches calculés portent
 *   un identifiant qui en dérive, `kin:<ancre>:<lien>:<rang>`.
 * - **Se reconnaître** : la famille d'un proche calculé est celle de son
 *   ancre, vue depuis lui (la projection). Deux membres d'une fratrie
 *   calculés séparément partent ainsi du même foyer. Deux personnes écrites
 *   frères ou sœurs au wiki partent de celle de plus petit identifiant.
 * - **Le wiki l'emporte** : une relation de famille écrite remplace la part
 *   calculée qu'elle contredit (un conjoint écrit ôte le conjoint calculé ;
 *   des enfants écrits prennent la place des enfants calculés, sans doublon,
 *   jusqu'au nombre tiré, puis s'ajoutent).
 *
 * Module PUR.
 */

export const KIN_LINKS = ["spouse", "parent", "sibling", "child"] as const;
export type KinLink = (typeof KIN_LINKS)[number];

const KIN = "kin:";

/** L'identifiant d'un proche calculé. `hidden_*` : les membres d'un secret de famille. */
export const kinId = (ancre: string, lien: KinLink | "hidden_child" | "hidden_parent", rang: number) => `${KIN}${ancre}:${lien}:${rang}`;

export function isKinId(id: string): boolean {
  return parseKinId(id) !== null;
}

/** L'ancre, le lien et le rang d'un proche calculé ; `null` pour tout autre identifiant (et pour un membre de secret). */
export function parseKinId(id: string): { ancre: string; lien: KinLink; rang: number } | null {
  if (!id.startsWith(KIN)) return null;
  const parts = id.slice(KIN.length).split(":");
  if (parts.length < 3) return null;
  const rang = Number(parts[parts.length - 1]);
  const lien = parts[parts.length - 2]!;
  if (!Number.isInteger(rang) || rang < 0 || !(KIN_LINKS as readonly string[]).includes(lien)) return null;
  return { ancre: parts.slice(0, -2).join(":"), lien: lien as KinLink, rang };
}

export interface Proche {
  id: string;
  lien: KinLink;
  /** Son âge au début de la partie ; `null` pour un proche écrit au wiki dont l'âge n'est pas connu. */
  age: number | null;
  vivant: boolean;
  /** Calculé (pas encore de page) ; `false` : une page du wiki. */
  calcule: boolean;
  /** V4-329 — ces quatre champs n'existent que là où la parenté de la ville est connue. Femme ou homme. */
  genre?: Genre;
  /** Un enfant d'une maison à plusieurs épouses : la sienne. */
  mere?: string;
  /** Un enfant né hors de toute union. */
  horsUnion?: true;
  /** Un enfant adopté (relation `adopted_by` écrite au wiki). */
  adopte?: true;
  /** V4-387 — la voie par laquelle il est venu, quand ses parents n'en pouvaient pas avoir ensemble. */
  voie?: VoieDUnEnfant;
  /** Secret de MJ (règle 5) quand elle vaut `secret` : jamais dans une donnée envoyée au client. */
  maniere?: ManiereDeLaVoie;
}

/** V4-329 — ce que lit la maison (qui épouse qui, qui hérite). Réservé au moteur : une fiche ne le montre pas, les pronoms écrits l'emportent (`ContexteFamilial.genres`). */
export type Genre = "f" | "m";
const AUTRE: Readonly<Record<Genre, Genre>> = { f: "m", m: "f" };

/** V4-329 — ce que le foyer lit de la parenté de sa ville (`parenteDuFoyer`). */
export interface ParenteDuFoyer {
  parente: Parente;
  /** La part des foyers à plusieurs unions (un sur cinq au plus), et celles et ceux que ces foyers laissent sans conjoint. */
  plusieurs: number;
  seuls: { hommes: number; femmes: number };
  /** `kinship` haute : le sang passe avant l'adoption. */
  lignage: boolean;
  /** V4-330 : la loi n'y reconnaît qu'une union, l'usage en garde plusieurs ; les autres restent, sans droits. */
  uneSeuleReconnue?: true;
  /** Ce que la ville fait d'un enfant né hors union. */
  enfants: UsagesDeLIntime["children"];
  /** V4-387 — les valeurs de la ville, dans l'ordre de `VALEURS`. */
  valeurs?: readonly (number | null)[];
}

export type SecretDeFamille =
  | { kind: "enfant_hors_union"; parentId: string; enfantId: string; age: number }
  | { kind: "parent_cache"; parentConnuId: string; vraiParentId: string }
  | { kind: "branche_desheritee"; membreId: string };

export interface Foyer {
  /** La personne dont c'est le foyer. */
  personneId: string;
  /** Son âge au début de la partie. */
  age: number;
  proches: Proche[];
  /** V4-329 — avec une parenté : son genre, les autres conjoints de son conjoint (coépouses, coépoux), et leurs enfants qui ne sont pas les siens. */
  genre?: Genre;
  coConjoints?: Proche[];
  autresEnfants?: Proche[];
  /** V4-387 — combien d'enfants ce foyer a perdus en bas âge ; absent : aucun, ou l'on n'en sait rien. */
  perdus?: number;
  /** Secrets de MJ (règle 5) : jamais dans une donnée envoyée au client. */
  secrets: SecretDeFamille[];
}

/** Une relation écrite, dans son sens stocké. */
export interface RelationEcrite {
  from: string;
  type: string;
  to: string;
}

export interface ContexteFamilial {
  /** La population de la ville : la démographie dit le nombre d'enfants. */
  population: number;
  /** Les relations écrites au wiki (et celles des notables calculés), dans leur sens stocké. */
  relations?: readonly RelationEcrite[];
  /** Les proches calculés devenus pages : identifiant `kin:` → page. */
  pages?: ReadonlyMap<string, string>;
  /** Les âges connus (au début de la partie). */
  ages?: ReadonlyMap<string, number>;
  /** Ceux qui sont morts au wiki (`character.death`). */
  morts?: ReadonlySet<string>;
  /** Les notables nobles : une maison sur six a un secret, et leur maison a toujours un adulte de plus. */
  nobles?: ReadonlySet<string>;
  /** Les mariages d'alliance entre maisons (§16.3), dans les deux sens : ils valent un conjoint écrit. */
  unions?: ReadonlyMap<string, string>;
  /**
   * V4-49 — ce que les usages de la ville font de cette personne (identifiant
   * stable, âge) : seule, en couple sans noces, mariée ou veuve. Absent ou
   * `null` : la ville n'a pas d'usages connus, une union simple se tire.
   */
  situation?: (cle: string, age: number, genre?: Genre) => "single" | "couple" | "married" | "widowed" | null;
  /** V4-329 — la parenté de la ville. Absente, le foyer est celui d'avant : un couple au plus, l'aîné·e pour héritier. */
  parente?: ParenteDuFoyer;
  /** V4-329 — le genre de qui l'a écrit sur sa fiche ; les autres se tirent. */
  genres?: ReadonlyMap<string, Genre>;
  /** V4-329 — cette personne vit avec quelqu'un de même genre. */
  memeGenre?: (cle: string, age: number, genre?: Genre) => boolean;
  /** V4-387 — ce que la ville fait des naissances, et l'aisance d'une personne. Lu avec la parenté seulement ; absent, les foyers d'avant. */
  naissances?: { ville: NaissancesDeLaVille; aisance: (cle: string) => Aisance };
}

/** V4-329 — Une maison de possédants n'a pas toujours plusieurs unions : la moitié, là où c'est l'usage. */
const PART_DES_NOBLES = 0.5;
/** Plusieurs, c'est presque toujours deux ; jamais plus de quatre. En centièmes : un conjoint de plus, deux, trois. */
const CONJOINTS_DE_PLUS = [92, 98] as const;

/** Le nombre moyen d'enfants d'un couple, selon la taille de la ville (point de départ, à régler). */
export function enfantsParCouple(population: number): number {
  if (population < 1000) return 3.2;
  if (population < 10_000) return 2.8;
  return 2.3;
}

/** La part des foyers qui cachent quelque chose : un sur vingt, une maison noble sur six (§16.2). */
const SECRET_SUR = 20;
const SECRET_NOBLE_SUR = 6;

const PROJETES = new Set(["married_to", "partner_of", "parent_of", "adopted_by", "sibling_of", "half_sibling_of"]);

/** Ce que l'autre est pour moi, d'après une relation écrite entre nous. */
function lienEcrit(type: string, moiSource: boolean): KinLink | null {
  switch (type) {
    case "married_to":
    case "partner_of":
      return "spouse";
    case "parent_of":
      return moiSource ? "child" : "parent";
    case "adopted_by":
      return moiSource ? "parent" : "child";
    case "sibling_of":
    case "half_sibling_of":
      return "sibling";
    default:
      return null;
  }
}

interface Tirage {
  age: number;
  parents: Proche[];
  siblings: Proche[];
  spouse: Proche | null;
  children: Proche[];
  /** Les conjoints au-delà du premier : écrits au wiki, ou tirés là où l'usage en admet plusieurs (V4-329). */
  extraConjoints?: Proche[];
  genre?: Genre;
  coConjoints?: Proche[];
  autresEnfants?: Proche[];
  perdus?: number;
}

export interface CalculFamilial {
  /** Le foyer d'une personne (page, notable, habitant, ou proche calculé). */
  familleDe(personne: string): Foyer;
  /** L'ancre dont la famille de cette personne est la projection ; elle-même si elle est sa propre ancre. */
  ancreDOrigine(personne: string): string;
}

/** Le genre que le calcul donne à une personne dont rien ne le dit : par sa place (le père, la mère), sinon tiré. */
function genreCalcule(graine: number, key: string): Genre {
  const kin = parseKinId(key);
  if (kin?.lien === "parent" && kin.rang < 2) return kin.rang === 0 ? "m" : "f";
  return new SeededRng(deriveSeed(graine, "family-gender", key)).nextInt(2) === 0 ? "f" : "m";
}

/**
 * V5-82 — Le genre qui s'écrit sur la page d'une personne, à graine fixe : celui
 * de sa place dans une famille calculée (`deSaPlace`, ou le père, la mère) ;
 * sinon neutre pour une part des gens, ou celui que le calcul lui donnait déjà,
 * pour que sa famille ne change pas le jour où on la rencontre.
 */
export function genreAEcrire(graine: number, key: string, deSaPlace?: Genre): "feminine" | "masculine" | "neutral" {
  const neutre = deSaPlace === undefined && parseKinId(key) === null && new SeededRng(deriveSeed(graine, "gender-neutral", key)).nextInt(100) < PART_NEUTRE;
  return neutre ? "neutral" : (deSaPlace ?? genreCalcule(graine, key)) === "f" ? "feminine" : "masculine";
}

/**
 * Le calcul des familles d'un contexte, avec son index des relations et sa
 * mémoire : à créer une fois par passage (une ville), puis interroger.
 */
export function creerCalculFamilial(graine: number, ctx: ContexteFamilial): CalculFamilial {
  const pages = ctx.pages ?? new Map<string, string>();
  const versCle = new Map<string, string>();
  for (const [k, page] of pages) versCle.set(page, k);
  /** L'identifiant stable (l'identifiant `kin:` d'une page matérialisée). */
  const cle = (id: string) => versCle.get(id) ?? id;
  /** Le nom à rendre : la page d'un proche matérialisé. */
  const nom = (id: string) => pages.get(id) ?? id;
  const morts = ctx.morts ?? new Set<string>();
  const estMort = (k: string) => morts.has(nom(k)) || morts.has(k);

  // L'index des relations de famille écrites, dans l'espace des clés.
  const ecrits = new Map<string, { autre: string; lien: KinLink; adopte?: true }[]>();
  const ajoute = (k: string, autre: string, lien: KinLink, adopte = false) => {
    const l = ecrits.get(k);
    if (l) {
      if (!l.some((e) => e.autre === autre && e.lien === lien)) l.push({ autre, lien, ...(adopte ? { adopte } : {}) });
    } else ecrits.set(k, [{ autre, lien, ...(adopte ? { adopte } : {}) }]);
  };
  for (const r of ctx.relations ?? []) {
    if (!PROJETES.has(r.type)) continue;
    const a = cle(r.from);
    const b = cle(r.to);
    if (a === b) continue;
    ajoute(a, b, lienEcrit(r.type, true)!);
    ajoute(b, a, lienEcrit(r.type, false)!, r.type === "adopted_by");
  }
  for (const [a, b] of ctx.unions ?? []) {
    ajoute(cle(a), cle(b), "spouse");
    ajoute(cle(b), cle(a), "spouse");
  }

  const memo = new Map<string, Foyer>();
  const enCours = new Set<string>();
  const usage = ctx.parente ?? null;
  const m = enfantsParCouple(ctx.population) * (usage ? naissancesDe(usage.parente) : 1);

  const nes = usage ? (ctx.naissances ?? null) : null;

  /** Le genre d'une personne : écrit, dit par sa place (le père, la mère), ou tiré. */
  const genreDe = (key: string): Genre => ctx.genres?.get(nom(key)) ?? ctx.genres?.get(key) ?? genreCalcule(graine, key);

  /**
   * V4-329 — Le foyer tel que la parenté de la ville le fait, à partir du
   * couple tiré. Les tirages sont à part : ceux d'avant ne bougent pas.
   * `many_wives` : un homme et ses épouses, les enfants comptés par mère.
   * `many_husbands` : des frères et leur épouse, les enfants à tous.
   * `group` : deux à quatre adultes, tous unis entre eux.
   */
  function selonLaParente(key: string, t: Tirage, u: ParenteDuFoyer, genre: Genre): Tirage {
    const rng = new SeededRng(deriveSeed(graine, "family-kinship", key));
    const centieme = () => rng.nextInt(100);
    const [uDroit, uPlus] = [rng.nextInt(10_000) / 10_000, centieme()];
    const signe = (p: Proche): Proche => ({ ...p, genre: genreDe(p.id) });
    const horsUnion = t.spouse === null && ctx.situation?.(key, t.age, genre) !== "couple";
    const base: Tirage = {
      ...t,
      genre,
      parents: t.parents.map(signe),
      siblings: t.siblings.map(signe),
      spouse: t.spouse && { ...t.spouse, genre: ctx.memeGenre?.(key, t.age, genre) ? genre : AUTRE[genre] },
      children: t.children.map((c) => ({ ...signe(c), ...(horsUnion && !c.voie ? { horsUnion: true as const } : {}) })),
    };
    const { spouse } = base;
    const mode = u.parente.unions;
    if (!spouse || (mode !== "group" && spouse.genre === genre) || (mode !== "many_wives" && mode !== "many_husbands" && mode !== "group")) return base;
    /** Celui ou celle que plusieurs ont pour conjoint : en compter un pour chacun des autres. */
    const centre = mode === "many_wives" ? genre === "m" : mode === "many_husbands" ? genre === "f" : true;
    const s = ctx.nobles?.has(nom(key)) ? PART_DES_NOBLES : u.plusieurs;
    if (uDroit >= (centre ? s : (2 * s) / (1 + s))) return base;
    const enPlus = uPlus < CONJOINTS_DE_PLUS[0] ? 1 : uPlus < CONJOINTS_DE_PLUS[1] ? 2 : 3;
    // Plus jeunes que le premier : les frères d'un même foyer ont ainsi tous l'âge d'être enfants des mêmes parents.
    const conjoints = (n: number, g: (rang: number) => Genre): Proche[] =>
      Array.from({ length: n }, (_, k) => {
        const age = Math.max(AGE_ADULTE, spouse.age! - 1 - rng.nextInt(12));
        return { id: kinId(key, "spouse", k + 1), lien: "spouse" as const, age, vivant: centieme() >= 3, calcule: true, genre: g(k + 1) };
      }).sort((a, b) => b.age! - a.age! || a.id.localeCompare(b.id));

    if (mode === "group") return { ...base, extraConjoints: conjoints(Math.min(2, enPlus), (rang) => genreDe(kinId(key, "spouse", rang))) };
    if (mode === "many_husbands") {
      if (centre) return { ...base, extraConjoints: conjoints(Math.min(2, enPlus), () => "m") };
      // Un frère partage son épouse avec les frères qu'il a : sans frère en âge, le couple reste un couple.
      const freres = base.siblings.filter((p) => p.genre === "m" && p.vivant && p.age! >= AGE_ADULTE && p.calcule).slice(0, 2);
      return freres.length > 0 ? { ...base, coConjoints: freres.map((p) => ({ ...p, lien: "spouse" as const })) } : base;
    }
    const epouses = conjoints(enPlus, () => "f");
    const homme = centre ? t.age : spouse.age!;
    const venu = ({ horsUnion: hors, adopte, voie, maniere }: Partial<Proche>): Partial<Proche> => ({ ...(hors ? { horsUnion: hors } : {}), ...(adopte ? { adopte } : {}), ...(voie ? { voie } : {}), ...(maniere ? { maniere } : {}) });
    const naissances: { age: number; vivant: boolean; mere: string; venu?: Partial<Proche> }[] = base.children.map((c) => ({ age: c.age!, vivant: c.vivant, mere: centre ? spouse.id : key, venu: venu(c) }));
    for (const e of epouses) {
      const fertile = Math.min(6, Math.floor((Math.min(e.age!, 50) - AGE_ADULTE) / 2) + 1);
      const plafond = Math.min(homme, e.age!) - ECART_PARENT_ENFANT_MIN;
      let n = 0;
      for (let i = 0; i < 6; i++) if (rng.nextInt(1000) < (m / 6) * 1000) n++;
      for (let i = 0; i < Math.min(n, fertile) && plafond >= 0; i++) naissances.push({ age: rng.nextInt(plafond + 1), vivant: centieme() >= 3, mere: e.id });
    }
    const enfants = naissances
      .sort((a, b) => b.age - a.age || a.mere.localeCompare(b.mere))
      .map((n, rang): Proche => ({ id: kinId(key, "child", rang), lien: "child", age: n.age, vivant: n.vivant, calcule: true, genre: genreDe(kinId(key, "child", rang)), mere: n.mere, ...n.venu,
        // V4-330 : aux yeux de la loi, seule la première union compte ; les enfants des autres sont nés hors d'elle.
        ...(u.uneSeuleReconnue && n.mere !== (centre ? spouse.id : key) ? { horsUnion: true as const } : {}) }));
    if (centre) return { ...base, extraConjoints: epouses, children: enfants };
    return { ...base, coConjoints: epouses, children: enfants.filter((c) => c.mere === key), autresEnfants: enfants.filter((c) => c.mere !== key) };
  }

  function tirer(key: string, ageDonne: number | null, genreDonne?: Genre): Tirage {
    const rng = new SeededRng(deriveSeed(graine, "family", key));
    const u = (n: number) => rng.nextInt(n);
    const vie = () => DUREE_DE_VIE_MIN + u(DUREE_DE_VIE_MAX - DUREE_DE_VIE_MIN + 1);
    const binom = (n: number, p: number) => {
      let k = 0;
      for (let i = 0; i < n; i++) if (u(1000) < p * 1000) k++;
      return k;
    };
    const tire = AGE_ADULTE + u(53);
    const age = ageDonne ?? tire;
    const proche = (lien: KinLink, rang: number, a: number, vivant: boolean): Proche => ({ id: kinId(key, lien, rang), lien, age: a, vivant, calcule: true });

    const parents: Proche[] = [];
    for (let i = 0; i < 2; i++) {
      const a = age + ECART_PARENT_ENFANT_MIN + u(ECART_PARENT_ENFANT_MAX - ECART_PARENT_ENFANT_MIN + 1);
      parents.push(proche("parent", i, a, a < vie()));
    }
    const cadet = Math.min(...parents.map((p) => p.age!));
    const plafondFratrie = cadet - ECART_PARENT_ENFANT_MIN;

    const nFratrie = binom(5, Math.max(0, Math.min(1, (m - 1) / 5)));
    const ages: [number, boolean][] = [];
    for (let i = 0; i < nFratrie; i++) {
      const a = Math.max(0, Math.min(plafondFratrie, age + u(31) - 15));
      ages.push([a, a < vie() && u(100) >= 3]);
    }

    const pMarie = age < AGE_ADULTE ? 0 : age < 25 ? 35 : age < 40 ? 75 : 85;
    const jet = u(100);
    const ageConjoint = Math.max(AGE_ADULTE, age + u(17) - 8);
    const vieConjoint = vie();
    const genre = usage ? (genreDonne ?? genreDe(key)) : null;
    const situation = ctx.situation?.(key, age, genre ?? undefined) ?? null;
    // V4-329 : là où quelques foyers ont plusieurs unions, d'autres n'en ont aucune.
    const seul = usage !== null && situation === null && new SeededRng(deriveSeed(graine, "family-alone", key)).nextInt(1000) < 1000 * (genre === "m" ? usage.seuls.hommes : usage.seuls.femmes);
    const marie = situation === null ? jet < pMarie && !seul : situation === "married" || situation === "widowed";
    const spouse = marie ? proche("spouse", 0, ageConjoint, situation === null ? ageConjoint < vieConjoint : situation === "married") : null;

    const aisance = nes?.aisance(nom(key)) ?? null;
    let nEnfants = binom(6, Math.min(1, (m * (nes && aisance ? facteurDeRichesse(nes.ville.instruite, aisance) * facteurDesRemedes(nes.ville.remedes) : 1)) / 6));
    // Un couple sans noces a autant d'enfants qu'un autre ; son partenaire n'est pas un conjoint.
    if (!spouse && situation !== "couple") nEnfants = Math.floor(nEnfants / 2);
    const fertile = age >= AGE_ADULTE + 1 ? Math.min(6, Math.floor((Math.min(age, 50) - AGE_ADULTE) / 2) + 1) : 0;
    nEnfants = Math.min(nEnfants, fertile);
    const plafondEnfants = Math.min(age, spouse?.age ?? age) - ECART_PARENT_ENFANT_MIN;
    let agesEnfants: [number, boolean][] = [];
    for (let i = 0; i < nEnfants && plafondEnfants >= 0; i++) agesEnfants.push([u(plafondEnfants + 1), u(100) >= 3]);

    // V4-387 : les tirages des naissances sont à part ; la voie d'abord, puis la façon de l'espèce, puis les enfants perdus.
    let voie: VoieChoisie | null = null;
    let perdus = 0;
    if (nes && aisance && genre) {
      const sort = new SeededRng(deriveSeed(graine, "family-births", key));
      // Un conjoint que le wiki nomme l'emporte sur le tirage : deux femmes mariées sur leur page ont leurs enfants autrement.
      const nomme = (ecrits.get(key) ?? []).find((e) => e.lien === "spouse")?.autre;
      const genreNomme = nomme === undefined ? undefined : (ctx.genres?.get(nom(nomme)) ?? ctx.genres?.get(nomme));
      const enCouple = spouse !== null || situation === "couple" || nomme !== undefined;
      const memeGenre = genreNomme !== undefined ? genreNomme === genre : enCouple && ctx.memeGenre?.(key, age, genre) === true;
      const [uSterile, uVoulu] = [sort.nextInt(10_000) / 10_000, sort.nextInt(10_000) / 10_000];
      const autrement = memeGenre || (enCouple && uSterile < PART_DES_STERILES);
      if (autrement && uVoulu >= (memeGenre ? PART_QUI_EN_ELEVE[nes.ville.accueil] : PART_QUI_EN_ELEVE.ordinary)) agesEnfants = [];
      // Un enfant voulu autrement en appelle rarement plus de deux autres.
      else if (autrement) agesEnfants = agesEnfants.slice(0, 3);
      if (agesEnfants.length > 0 && (autrement || (!enCouple && uVoulu < PART_DES_SEULS)))
        voie = voieDuFoyer(sort, { qui: memeGenre ? (genre === "m" ? "men" : "women") : enCouple ? "couple" : "alone", femme: genre === "f", aisance }, nes.ville);
      agesEnfants = agesSelonLEspece(agesEnfants.map(([a, v]) => ({ age: a, v })), nes.ville.facon, sort).map((e) => [e.age, e.v]);
      if (!autrement && fertile > 0) perdus = mortsJeunesDuFoyer(sort, agesEnfants.length, nes.ville.part, aisance, Math.max(0, fertile - agesEnfants.length));
    }
    const venu: Partial<Proche> = voie ? { voie: voie.voie, ...(voie.maniere ? { maniere: voie.maniere } : {}), ...(voie.voie === "adoption" ? { adopte: true as const } : {}), ...(voie.reconnue ? {} : { horsUnion: true as const }) } : {};

    // Une maison noble a toujours un adulte qui pourra hériter ou s'allier (§16.3).
    if (ctx.nobles?.has(nom(key)) && ![...ages, ...agesEnfants].some(([a, v]) => v && a >= AGE_ADULTE)) {
      ages.push([Math.max(AGE_ADULTE, Math.min(plafondFratrie, age + u(11) - 5)), true]);
    }
    const parAge = (l: [number, boolean][]) => [...l].sort((a, b) => b[0] - a[0]);
    const tirage: Tirage = {
      age,
      parents,
      siblings: parAge(ages).map(([a, v], i) => proche("sibling", i, a, v)),
      spouse,
      children: parAge(agesEnfants).map(([a, v], i) => ({ ...proche("child", i, a, v), ...venu })),
      ...(perdus > 0 ? { perdus } : {}),
    };
    return usage && genre ? selonLaParente(key, tirage, usage, genre) : tirage;
  }

  /** Le wiki l'emporte (§16.2) : les relations écrites de `key` remplacent ou complètent son foyer. */
  function appliquerLeWiki(key: string, t: Tirage): Tirage {
    const miens = ecrits.get(key) ?? [];
    if (miens.length === 0) return t;
    const presents = new Set([key, ...t.parents.map((p) => p.id), ...t.siblings.map((p) => p.id), ...t.children.map((p) => p.id), ...(t.spouse ? [t.spouse.id] : []), ...(t.extraConjoints ?? []).map((p) => p.id)]);
    const ecrit = (lien: KinLink) => miens.filter((e) => e.lien === lien && !presents.has(e.autre)).map((e) => e.autre).sort();
    const adoptes = new Set(miens.filter((e) => e.adopte && e.lien === "child").map((e) => e.autre));
    const page = (id: string, lien: KinLink): Proche => ({ id, lien, age: ctx.ages?.get(nom(id)) ?? null, vivant: true, calcule: false, ...(usage ? { genre: genreDe(id), ...(adoptes.has(id) && lien === "child" ? { adopte: true as const } : {}) } : {}) });
    /** Les écrits prennent la place des calculés pas encore devenus pages, du dernier au premier, puis s'ajoutent. */
    const remplir = (calcules: Proche[], nouveaux: string[], lien: KinLink) => {
      const out = [...calcules];
      for (const id of nouveaux) {
        let i = -1;
        for (let k = out.length - 1; k >= 0; k--) if (out[k]!.calcule && !pages.has(out[k]!.id)) { i = k; break; }
        if (i >= 0) out.splice(i, 1, page(id, lien));
        else out.push(page(id, lien));
      }
      return out;
    };
    const conjoints = miens.filter((e) => e.lien === "spouse").map((e) => e.autre).sort();
    let spouse = t.spouse;
    const extraConjoints: Proche[] = [];
    // V4-329 : un conjoint calculé devenu page garde la maison telle qu'elle est ; un autre, écrit au wiki, la remplace.
    const tires = t.extraConjoints ?? [];
    const memeMaison = usage !== null && spouse !== null && conjoints.some((id) => id === spouse!.id || tires.some((p) => p.id === id));
    if (memeMaison) {
      const connus = new Set([spouse!.id, ...tires.map((p) => p.id)]);
      extraConjoints.push(...tires, ...conjoints.filter((id) => !connus.has(id)).map((id) => page(id, "spouse")));
    } else if (conjoints.length === 0) extraConjoints.push(...tires);
    else {
      const garde = spouse && conjoints.includes(spouse.id) ? spouse : null;
      const autres = conjoints.filter((id) => id !== garde?.id);
      spouse = garde ?? page(autres.shift()!, "spouse");
      extraConjoints.push(...autres.map((id) => page(id, "spouse")));
    }
    const siblings = remplir(t.siblings, ecrit("sibling"), "sibling");
    // Un frère que le wiki remplace ne partage plus rien.
    const co = t.coConjoints?.filter((p) => usage?.parente.unions !== "many_husbands" || p.id === t.spouse?.id || !t.siblings.some((s) => s.id === p.id) || siblings.some((s) => s.id === p.id));
    return {
      age: t.age,
      parents: remplir(t.parents, ecrit("parent"), "parent"),
      siblings,
      spouse,
      children: remplir(t.children, ecrit("child"), "child"),
      ...(t.genre ? { genre: t.genre } : {}),
      ...(t.perdus ? { perdus: t.perdus } : {}),
      ...((memeMaison || conjoints.length === 0) && co?.length ? { coConjoints: co } : {}),
      ...((memeMaison || conjoints.length === 0) && t.autresEnfants ? { autresEnfants: t.autresEnfants } : {}),
      ...(extraConjoints.length > 0 ? { extraConjoints } : {}),
    };
  }

  function secretsDe(key: string, t: Tirage): SecretDeFamille[] {
    const rng = new SeededRng(deriveSeed(graine, "family-secret", key));
    const noble = ctx.nobles?.has(nom(key)) ?? false;
    if (rng.nextInt(noble ? SECRET_NOBLE_SUR : SECRET_SUR) !== 0) return [];
    const possibles: SecretDeFamille[] = [];
    if (t.age >= AGE_ADULTE + 2) possibles.push({ kind: "enfant_hors_union", parentId: key, enfantId: kinId(key, "hidden_child", 0), age: rng.nextInt(t.age - AGE_ADULTE - 1) });
    const parent = t.parents.find((p) => p.calcule);
    if (parent) possibles.push({ kind: "parent_cache", parentConnuId: parent.id, vraiParentId: kinId(key, "hidden_parent", 0) });
    const frere = t.siblings.find((p) => p.vivant);
    if (noble && frere) possibles.push({ kind: "branche_desheritee", membreId: frere.id });
    return possibles.length === 0 ? [] : [possibles[rng.nextInt(possibles.length)]!];
  }

  const vivantOuNon = (p: Proche): Proche => ({ ...p, vivant: p.vivant && !estMort(p.id) });
  const enFoyer = (key: string, t: Tirage, secrets: SecretDeFamille[]): Foyer => ({
    personneId: key,
    age: t.age,
    proches: [...(t.spouse ? [t.spouse] : []), ...(t.extraConjoints ?? []), ...t.parents, ...t.siblings, ...t.children].map(vivantOuNon),
    ...(t.genre ? { genre: t.genre } : {}),
    ...(t.coConjoints?.length ? { coConjoints: t.coConjoints.map(vivantOuNon) } : {}),
    ...(t.autresEnfants?.length ? { autresEnfants: t.autresEnfants.map(vivantOuNon) } : {}),
    ...(t.perdus ? { perdus: t.perdus } : {}),
    secrets,
  });

  /** L'ancre d'origine, dans l'espace des clés. */
  function origine(key: string): string {
    const kin = parseKinId(key);
    if (kin) return kin.ancre;
    // La fratrie écrite : la personne de plus petit identifiant.
    const vus = new Set([key]);
    const file = [key];
    while (file.length > 0 && vus.size < 64) {
      const k = file.pop()!;
      for (const e of ecrits.get(k) ?? []) {
        if (e.lien !== "sibling" || vus.has(e.autre)) continue;
        vus.add(e.autre);
        file.push(e.autre);
      }
    }
    // Un frère déjà matérialisé dit l'ancre de toute la fratrie.
    for (const k of [...vus].sort()) {
      const p = parseKinId(k);
      if (p && p.lien === "sibling") return p.ancre;
    }
    return [...vus].sort()[0]!;
  }

  /** La famille de `moi`, vue depuis le foyer `h` où il tient la place `lui`. */
  function projeter(h: Foyer, lui: Proche): Tirage {
    const ego: Proche = { id: h.personneId, lien: "sibling", age: h.age, vivant: !estMort(h.personneId), calcule: false, ...(h.genre ? { genre: h.genre } : {}) };
    const propre = tirer(lui.id, lui.age ?? ctx.ages?.get(nom(lui.id)) ?? null, lui.genre);
    const de = (lien: KinLink) => h.proches.filter((p) => p.lien === lien && p.id !== lui.id);
    const comme = (p: Proche, lien: KinLink): Proche => ({ ...p, lien });
    if (usage) return projeterSelonLaParente(h, lui, propre, ego);
    switch (lui.lien) {
      case "sibling":
        return { ...propre, parents: de("parent"), siblings: [comme(ego, "sibling"), ...de("sibling")] };
      case "child":
        return { ...propre, parents: [comme(ego, "parent"), ...de("spouse").slice(0, 1).map((p) => comme(p, "parent"))], siblings: de("child").map((p) => comme(p, "sibling")) };
      case "parent":
        return { ...propre, spouse: de("parent").slice(0, 1).map((p) => comme(p, "spouse"))[0] ?? null, children: [comme(ego, "child"), ...de("sibling").map((p) => comme(p, "child"))] };
      case "spouse":
        return { ...propre, spouse: comme(ego, "spouse"), children: de("child") };
    }
  }

  /**
   * V4-329 — La même projection, là où une maison peut compter plusieurs
   * unions : chaque adulte y retrouve ses conjoints, ses coconjoints, les
   * enfants qui sont les siens et ceux qui ne le sont pas.
   */
  function projeterSelonLaParente(h: Foyer, lui: Proche, propre: Tirage, ego: Proche): Tirage {
    const comme = (p: Proche, lien: KinLink): Proche => ({ ...p, lien });
    const sauf = (l: readonly Proche[]) => l.filter((p) => p.id !== lui.id);
    const conjoints = h.proches.filter((p) => p.lien === "spouse");
    const co = h.coConjoints ?? [];
    const enfants = h.proches.filter((p) => p.lien === "child");
    const autres = h.autresEnfants ?? [];
    const parEpouses = enfants.concat(autres).some((c) => c.mere !== undefined) || usage!.parente.unions === "many_wives";
    // Les frères d'un foyer partagé se décident une fois, dans la fratrie de l'ancre : ceux du tirage à part ne valent rien ici.
    const couple: Tirage = { ...propre };
    delete couple.extraConjoints;
    delete couple.coConjoints;
    delete couple.autresEnfants;
    // Ceux que ce foyer a perdus ne sont pas ceux du tirage à part.
    delete couple.perdus;
    const sien = (p: Partial<Tirage>): Tirage => ({ ...couple, ...p });
    const dansLaFratrie = usage!.parente.unions === "many_husbands" && lui.genre === "m" ? couple : propre;
    const uneMaison = (epoux: Proche[], coEpoux: Proche[]): Partial<Tirage> => ({
      spouse: epoux[0] ? comme(epoux[0], "spouse") : null,
      extraConjoints: epoux.slice(1).map((p) => comme(p, "spouse")),
      coConjoints: coEpoux.map((p) => comme(p, "spouse")),
    });
    const partagee = co.some((p) => p.id === lui.id);

    if (lui.lien === "sibling") {
      const fratrie = { parents: h.proches.filter((p) => p.lien === "parent"), siblings: [comme(ego, "sibling"), ...sauf(h.proches.filter((p) => p.lien === "sibling"))] };
      if (partagee) return sien({ ...fratrie, ...uneMaison(conjoints, [ego, ...sauf(co)]), children: enfants });
      return { ...dansLaFratrie, ...fratrie };
    }
    if (lui.lien === "parent") {
      const autre = sauf(h.proches.filter((p) => p.lien === "parent"))[0];
      return sien({ spouse: autre ? comme(autre, "spouse") : null, children: [comme(ego, "child"), ...h.proches.filter((p) => p.lien === "sibling").map((p) => comme(p, "child"))] });
    }
    if (lui.lien === "child") {
      const mere = lui.mere !== undefined && lui.mere !== h.personneId ? [...conjoints, ...co].find((p) => p.id === lui.mere) : undefined;
      const sienne = enfants.some((p) => p.id === lui.id);
      const parents = sienne ? [ego, ...(mere ? [mere] : conjoints.slice(0, 1))] : [...conjoints.slice(0, 1), ...(mere ? [mere] : [])];
      return { ...dansLaFratrie, parents: parents.map((p) => comme(p, "parent")), siblings: sauf([...enfants, ...autres]).map((p) => comme(p, "sibling")) };
    }
    if (partagee) {
      // Une coépouse : même époux, les autres épouses, ses enfants à elle.
      const tous = [...enfants, ...autres];
      return sien({ ...uneMaison(conjoints, [ego, ...sauf(co)]), children: tous.filter((c) => c.mere === lui.id), autresEnfants: tous.filter((c) => c.mere !== lui.id) });
    }
    if (usage!.parente.unions === "group") return sien({ ...uneMaison([ego, ...sauf(conjoints)], []), children: enfants });
    if (co.length > 0) {
      // Vue depuis une des épouses (ou un des frères), la personne que tous ont pour conjoint.
      return sien({ ...uneMaison([ego, ...co], []), children: parEpouses ? [...enfants, ...autres].sort((a, b) => (b.age ?? 0) - (a.age ?? 0)) : enfants });
    }
    const freres = sauf(conjoints);
    if (freres.length > 0 && usage!.parente.unions === "many_husbands") {
      // Les époux d'une même femme sont frères : mêmes parents, mêmes frères et sœurs, ceux de l'aîné.
      const aine = conjoints[0]!;
      const souche = lui.id === aine.id ? propre : tirer(aine.id, aine.age, aine.genre);
      return sien({ parents: souche.parents, siblings: [...freres.map((p) => comme(p, "sibling")), ...souche.siblings], ...uneMaison([ego], freres), children: enfants });
    }
    const siens = freres.length > 0 && parEpouses ? enfants.filter((c) => c.mere === undefined || c.mere === lui.id) : enfants;
    return sien({ ...uneMaison([ego], freres), children: siens, autresEnfants: enfants.filter((c) => !siens.includes(c)), ...(freres.length === 0 && h.perdus ? { perdus: h.perdus } : {}) });
  }

  function foyerCle(key: string): Foyer {
    const deja = memo.get(key);
    if (deja) return deja;
    let t: Tirage | null = null;
    if (!enCours.has(key)) {
      enCours.add(key);
      const o = origine(key);
      if (o !== key) {
        const h = foyerCle(o);
        const lui = h.proches.find((p) => p.id === key) ?? h.coConjoints?.find((p) => p.id === key) ?? h.autresEnfants?.find((p) => p.id === key);
        if (lui) t = projeter(h, lui);
      }
      enCours.delete(key);
    }
    const base = tirer(key, ctx.ages?.get(nom(key)) ?? null);
    t ??= base;
    // Le secret se tire du foyer tel qu'il est né, avant que le wiki n'y touche.
    const out = enFoyer(key, appliquerLeWiki(key, t), secretsDe(key, t));
    memo.set(key, out);
    return out;
  }

  const renomme = (p: Proche): Proche => ({ ...p, id: nom(p.id), calcule: p.calcule && !pages.has(p.id), ...(p.mere !== undefined ? { mere: nom(p.mere) } : {}) });
  const renommer = (f: Foyer): Foyer => ({
    personneId: nom(f.personneId),
    age: f.age,
    proches: f.proches.map(renomme),
    ...(f.genre ? { genre: f.genre } : {}),
    ...(f.coConjoints ? { coConjoints: f.coConjoints.map(renomme) } : {}),
    ...(f.autresEnfants ? { autresEnfants: f.autresEnfants.map(renomme) } : {}),
    ...(f.perdus ? { perdus: f.perdus } : {}),
    secrets: f.secrets.map((s) => {
      switch (s.kind) {
        case "enfant_hors_union":
          return { ...s, parentId: nom(s.parentId) };
        case "parent_cache":
          return { ...s, parentConnuId: nom(s.parentConnuId) };
        case "branche_desheritee":
          return { ...s, membreId: nom(s.membreId) };
      }
    }),
  });

  return {
    familleDe: (personne) => renommer(foyerCle(cle(personne))),
    ancreDOrigine: (personne) => nom(origine(cle(personne))),
  };
}

/** Le foyer d'une personne, à graine fixe (§16.2). Pour plusieurs personnes d'un même passage, `creerCalculFamilial`. */
export function familleDe(graineDuMonde: number, ancre: string, contexte: ContexteFamilial): Foyer {
  return creerCalculFamilial(graineDuMonde, contexte).familleDe(ancre);
}

/** Suit les liens de famille du wiki jusqu'à l'ancre d'origine (§16.2). */
export function ancreDOrigine(personne: string, relationsEcrites: readonly RelationEcrite[], pages?: ReadonlyMap<string, string>): string {
  return creerCalculFamilial(0, { population: 0, relations: relationsEcrites, ...(pages ? { pages } : {}) }).ancreDOrigine(personne);
}

/**
 * Le nom d'un proche qui devient page : le prénom tiré par le générateur de
 * la ville, le nom de famille de l'ancre. Une ancre sans nom de famille (un
 * seul mot, ou le libellé d'un notable) laisse le nom tiré.
 */
export function nomDuProche(nomTire: string, nomDeLAncre: string | null): string {
  const tire = nomTire.trim().split(/\s+/);
  const ancre = (nomDeLAncre ?? "").trim();
  if (!ancre || /[,«»]/.test(ancre)) return nomTire.trim();
  const mots = ancre.split(/\s+/);
  if (mots.length < 2 || tire.length === 0 || !tire[0]) return nomTire.trim();
  return `${tire[0]} ${mots[mots.length - 1]}`;
}
