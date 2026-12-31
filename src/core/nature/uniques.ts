import { SeededRng } from "../dice/rng";
import { fleauxQuOnLuiPrete, soucheDeLUnique, type Fleau, type SoucheUnique } from "../rules/creatureUnique";
import { nomPropreDeCreature } from "../rules/assemblerCreature";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { puissanceDuLieu } from "../worldgen/history/grandDonjon";
import { lieuDuResume } from "../worldgen/history/lieuxAventure";
import { languesDuMonde } from "../worldgen/langue";
import { deriveSeed } from "../worldgen/seed";
import type { AbstractWorld } from "../worldgen/world";

/**
 * V5-45 (`specs/creatures-uniques.md` §7) — les créatures que personne n'a
 * écrites, et les faits d'où elles sortent : un sortilège qui a mal tourné, une
 * terre maudite, la fin d'une puissance. Rien n'est gardé : tout se relit du
 * résumé de l'histoire, à graine fixe. Module PUR.
 */

export type CauseDUnique = "magic_disaster" | "cursed_place" | "power_end";

export interface UniqueDuMonde {
  /** Son fait et sa ville : stable. */
  id: string;
  cause: CauseDUnique;
  siteId: string;
  annee: number;
  /** Le lieu d'aventure qu'elle garde ; `null` : elle rôde la nuit dans sa contrée. */
  lieuId: string | null;
  souche: SoucheUnique;
}

/** Une cause fait naître plus ou moins souvent *(à régler)*. */
const POIDS: Readonly<Record<CauseDUnique, number>> = { magic_disaster: 3, cursed_place: 2, power_end: 1 };
/** Un fait passé la tient tant d'années ; une terre maudite, tant qu'elle l'est. */
const DUREE = 300;
const VILLES_PAR_UNIQUE = 200;
const UNIQUES_AU_PLUS = 5;
/** Ceux que leur corps retient : trop lourds, ou trop lents, pour courir le pays. */
const QUI_GARDENT = new Set(["amas", "colosse"]);
/** Les rangs du résumé (`GENRES_DE_PRODIGE`). */
const DESASTRE = 1;
const PUISSANCE = 2;

export const combienDUniques = (villes: number): number => Math.min(UNIQUES_AU_PLUS, Math.max(1, Math.round(villes / VILLES_PAR_UNIQUE)));

/** Les créatures uniques de ce monde, au présent de sa carte ; aucune sans un fait qui en fasse naître. */
export function uniquesDuMonde(world: AbstractWorld, history: Pick<HistorySummary, "present" | "places"> | undefined): UniqueDuMonde[] {
  const present = history?.present;
  if (!present) return [];
  const site = new Map(world.sites.map((s) => [s.id, s]));
  // Une ruine compte pour la ville de la carte dont elle dépend.
  const ancre = new Map((world.freeSites ?? []).map((f) => [f.id, f.link.siteId]));
  const recent = (annee: number) => world.presentYear - annee < DUREE;
  const causes: { cause: CauseDUnique; lieuDit: string; annee: number }[] = [
    ...(present.prodigies ?? []).flatMap(([lieuDit, genre, debut, fin]): { cause: CauseDUnique; lieuDit: string; annee: number }[] => {
      if (genre === DESASTRE && recent(debut)) return [{ cause: "magic_disaster", lieuDit, annee: debut }];
      return genre === PUISSANCE && fin !== null && recent(fin) ? [{ cause: "power_end", lieuDit, annee: fin }] : [];
    }),
    ...(present.hallows ?? []).filter(([, sacree]) => sacree === 0).map(([lieuDit, , annee]) => ({ cause: "cursed_place" as const, lieuDit, annee })),
  ];
  const faits = causes
    .flatMap((f) => {
      const siteId = site.has(f.lieuDit) ? f.lieuDit : ancre.get(f.lieuDit);
      return siteId ? [{ ...f, siteId, id: `unique:${f.cause}:${f.lieuDit}:${f.annee}` }] : [];
    })
    .sort((a, b) => (a.id < b.id ? -1 : 1));

  const rng = new SeededRng(deriveSeed(world.seed, "unique"));
  const lieux = (history?.places ?? []).map(lieuDuResume);
  const out: UniqueDuMonde[] = [];
  let restent = faits;
  while (out.length < combienDUniques(world.sites.length) && restent.length > 0) {
    let de = rng.nextInt(restent.reduce((s, f) => s + POIDS[f.cause], 0));
    const f = restent.find((x) => (de -= POIDS[x.cause]) < 0)!;
    const region = site.get(f.siteId)!.regionId ?? f.siteId;
    restent = restent.filter((x) => (site.get(x.siteId)!.regionId ?? x.siteId) !== region);
    const graine = deriveSeed(world.seed, f.id);
    const souche = soucheDeLUnique(graine);
    // Le lieu né du même fait ; pour une terre maudite, celui qu'elle porte. Un grand donjon a déjà sa puissance.
    const lieu = lieux.find((l) => (l.ruinSiteId ?? l.anchorSiteId) === f.lieuDit && puissanceDuLieu(l) === null && (f.cause === "cursed_place" || l.year === f.annee));
    const garde = lieu && (QUI_GARDENT.has(souche.plan) || new SeededRng(deriveSeed(graine, "conduite")).nextInt(2) === 0);
    out.push({ id: f.id, cause: f.cause, siteId: f.siteId, annee: f.annee, lieuId: garde ? lieu.id : null, souche });
  }
  return out;
}

/** Son nom, dans la langue du pays de son fait. */
export function nomPropreDeLUnique(world: AbstractWorld, u: Pick<UniqueDuMonde, "siteId" | "souche">): string {
  const s = world.sites.find((x) => x.id === u.siteId);
  const langues = languesDuMonde(world);
  const langue = (s?.cultureId ? langues.get(s.cultureId) : undefined) ?? [...langues.values()][0];
  return langue ? nomPropreDeCreature(langue, new SeededRng(deriveSeed(u.souche.graine, "nom"))) : "Sans-Nom";
}

/** Une rencontre de nuit sur tant la mène, dans sa contrée *(à régler)*. */
const NUITS = 5;
/** Celle qui rôde cette nuit dans cette contrée ; `null` : aucune. */
export function celleQuiRode(uniques: readonly UniqueDuMonde[], siteId: string, graine: number): UniqueDuMonde | null {
  const u = uniques.find((x) => x.lieuId === null && x.siteId === siteId);
  return u && new SeededRng(deriveSeed(graine, "unique")).nextInt(NUITS) === 0 ? u : null;
}

/**
 * La faiblesse que cette ville lui prête : `null`, la vraie, une fois sur trois ;
 * sinon une autre. Tout le monde y dit la même chose.
 */
export function faiblesseQuOnRaconte(u: Pick<UniqueDuMonde, "id" | "souche">, graineDuMonde: number, siteId: string): Fleau | null {
  const rng = new SeededRng(deriveSeed(graineDuMonde, "unique:rumeur", u.id, siteId));
  if (rng.nextInt(3) === 0) return null;
  const autres = fleauxQuOnLuiPrete(u.souche);
  return autres[rng.nextInt(autres.length)] ?? null;
}

const PARLER_DES_CREATURES = /\b(?:monstres?|creatures?|betes?)\b[^.!?]{0,40}\b(?:par ici|environs?|alentours?|(?:la )?region|coin|pays|rode(?:nt)?|raconte|parle)\b|\b(?:qu'est[- ]ce qui|qu'est[- ]ce que|ce qui|quelque chose) rode\b|\b(?:connais|connaissez|sais|savez|parle|parlez|raconte|racontez|dit)\b[^.!?]{0,40}\b(?:monstres?|creatures?|la bete)\b/;
/** « Une bête rôde-t-elle par ici ? », « qu'est-ce qui rôde la nuit ? » : on demande ce qu'on raconte des créatures du pays. */
export const demandeLesCreatures = (phrase: string): boolean => PARLER_DES_CREATURES.test(phrase.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase());
