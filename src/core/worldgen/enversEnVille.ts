import type { FamilleDeDenree } from "../economie/familles";
import { politiquesDeLaVille, type SettlementBlockData } from "../schemas/blocks/settlement";
import { cransPerdus, DEGRES, tortDe } from "./contestation";
import { cranDeLaReprobation, jugeDeLaVille, jugementPropre, ORDINAIRES, porteSesValeurs, PRATIQUES, reprobationLegere, type Pratique, type PratiqueDef } from "./coutumes";
import { cleDeLInterdit, degreDeLOmbre, enversDe, interditsDe, plusBas, pressionDe, rangDuDegre, type DegreDeLOmbre, type Envers, type GenreDInterdit, type LienDeLEnvers, type VilleDeLEnvers } from "./envers";
import { groupesDe, villeDuPresent, type Groupe } from "./groupes";
import { usagesDeLIntime } from "./intime";
import { loiDeLaVille } from "./loi";
import { effetsSur, estUneTraceLoi, type Loi } from "./lois";
import { effectiveEquilibrium, initialRegime, type RegimeValues } from "./regime";
import { regimeDepuisRangs } from "./regimeAxes";
import { estGarde } from "./savoirs";
import { savoirsDeLaPage } from "./savoirsEnVille";
import { ADMISE, FORMES_DE_SERVITUDE, statutDeForme } from "./servitude";
import { COMMERCES_DE_L_OMBRE, LIBRE, STATUTS_LEGAUX } from "./vice";

/**
 * V4-336 (`specs/societes.md` §6.2) — la page d'une ville, lue comme une ville
 * à interdits : chaque loi se lit là où le moteur la garde déjà. Module PUR.
 */

/** Ce que la page ne porte pas, et que seul l'appelant sait. */
export interface AutourDeLaPage {
  /** Les agrégats du jour ; l'équilibre de la ville quand ils manquent. */
  regime?: RegimeValues | null;
  /** L'an du monde : l'âge d'un interdit s'y compte. Absent : tous passent pour anciens. */
  an?: number;
  /** Ce qui manque de chaque famille sur l'étal, de 0 à 1. */
  manque?: Partial<Record<FamilleDeDenree, number>>;
  liens?: readonly LienDeLEnvers[];
}

/** Les lois en vigueur dans cette ville, telles que le catalogue du §2.7 les nomme. */
export function loisDeLaPage(s: SettlementBlockData): Loi[] {
  const h = s.history_present;
  const servitude = h?.bondage?.law;
  return [
    ...politiquesDeLaVille(s).filter((p) => p.family !== "drugs").map((p): Loi => ({ sorte: "edict", politique: p.policy, famille: p.family })),
    ...(h?.traces ?? []).flatMap((t): Loi[] => (estUneTraceLoi(t.key) ? [{ sorte: "trace", trace: t.key }] : [])),
    ...(servitude ? FORMES_DE_SERVITUDE.filter((f) => statutDeForme(servitude, f) === ADMISE).map((forme): Loi => ({ sorte: "bondage", forme })) : []),
    ...COMMERCES_DE_L_OMBRE.flatMap((commerce, k): Loi[] => {
      const statut = STATUTS_LEGAUX[h?.vice?.laws[k] ?? LIBRE]!;
      return statut === "free" ? [] : [{ sorte: "vice", commerce, statut }];
    }),
  ];
}

/** Une ville sans histoire connue tient à peu près. */
const STABILITE_ORDINAIRE = 0.6;

/** Le grief du groupe le plus lésé (§2.9) : ce que la loi lui ôte, là où le pouvoir n'est pas reconnu. */
function griefDeLaPage(s: SettlementBlockData, groupes: readonly Groupe[], valeurs: readonly (number | null)[]): number {
  const h = s.history_present;
  const illegitime = 1 - (h?.stability ?? STABILITE_ORDINAIRE);
  const tort = Math.max(0, ...loisDeLaPage(s).flatMap((l) => groupes.map((g) => (cransPerdus(effetsSur(l, g)) === 0 ? 0 : tortDe(l, g, { valeurs, declin: false })))));
  // Une contestation déjà en cours dit mieux que le calcul jusqu'où la colère est montée.
  const conteste = Math.max(0, ...(h?.politics?.contests ?? []).map((c) => (c.degree + 1) / DEGRES.length));
  return Math.max(tort * illegitime, conteste);
}

/** Les pratiques que cette ville punit d'elle-même, et ce qu'en disent ses valeurs sans les traces de ses crises. */
function puniesDeLaPage(s: SettlementBlockData): VilleDeLEnvers["punies"] {
  if (!porteSesValeurs(s)) return [];
  const juge = { ...jugeDeLaVille(s), traces: new Set<never>() };
  return (Object.keys(PRATIQUES) as Pratique[]).flatMap((pratique) => {
    const def: PratiqueDef = PRATIQUES[pratique];
    // Le meurtre, le vol ou la servitude se lisent ailleurs, et ne sont pas des coutumes.
    if (def.ailleurs || jugementPropre(pratique, s) !== "punished") return [];
    return [{ pratique, sansLaLoi: cranDeLaReprobation(reprobationLegere(pratique, juge, 0), def.crans ?? ORDINAIRES) }];
  });
}

/** Les savoirs qu'on garde ici : en sortir un est un délit (§8.3). */
function gardesDeLaPage(s: SettlementBlockData): Pick<VilleDeLEnvers, "gardes"> {
  const gardes = (savoirsDeLaPage(s)?.savoirs ?? []).flatMap((x) => (estGarde(x.keeper) ? [x.savoir] : []));
  return gardes.length > 0 ? { gardes } : {};
}

/** La page d'une ville, prête pour `interditsDe`, `enversDe` et `refugesDe`. */
export function villeDeLEnversDeLaPage(s: SettlementBlockData, autour: AutourDeLaPage = {}): VilleDeLEnvers {
  const h = s.history_present;
  const emprise = (autour.regime ?? effectiveEquilibrium(initialRegime(s))).grip;
  const present = villeDuPresent(s, emprise);
  const groupes = groupesDe(present);
  const loi = loiDeLaVille(s, autour.regime);
  const ans = (depuis: number | undefined): number | null => (depuis === undefined || autour.an === undefined ? null : Math.max(0, autour.an - depuis));
  return {
    population: s.population,
    valeurs: present.valeurs,
    groupes,
    regime: h?.politics ? regimeDepuisRangs(h.politics.axes) : null,
    emprise: emprise / 100,
    zele: loi.zele,
    denrees: politiquesDeLaVille(s).flatMap((p) => (p.policy === "ban" || p.policy === "licensed" ? [{ famille: p.family, politique: p.policy, ans: ans(p.since) }] : [])),
    ...(autour.manque ? { manque: autour.manque } : {}),
    commerces: h?.vice?.laws ?? null,
    usages: usagesDeLIntime(h),
    fois: (h?.faiths ?? []).map((f) => ({ cle: f.id, part: f.share / 10, cachee: f.status === "hidden", courant: f.family !== null })),
    punies: puniesDeLaPage(s),
    magiePunie: loi.peines.public_magic !== "tolerated",
    unionsPunies: loi.peines.forbidden_union !== "tolerated",
    traces: new Map((h?.traces ?? []).map((t) => [t.key, ans(t.since)])),
    servitude: h?.bondage?.law ?? null,
    asservis: present.asservis,
    grief: griefDeLaPage(s, groupes, present.valeurs),
    contrebandiers: (h?.bands ?? []).some((b) => b.genre === "contrebandiers"),
    fugitifs: (h?.bands ?? []).some((b) => b.genre === "fugitifs"),
    ...gardesDeLaPage(s),
    ...(h?.kinship ? { foyers: true } : {}),
    port: s.townFeatures?.port === true,
    liens: autour.liens ?? [],
  };
}

// ——— Ce que les morceaux existants y lisent (V4-337, §6.10) ————————————————————

/**
 * Tous les envers d'une ville, par clé d'interdit ; `null` au réglage « simple » : chaque morceau garde alors sa règle.
 * Lus à l'équilibre de la ville : un lieu ne ferme pas d'une semaine à l'autre. Le voisinage d'une scène
 * les demande souvent, et la page ne change pas : on ne les calcule qu'une fois par page lue.
 */
const DEJA_LUS = new WeakMap<SettlementBlockData, ReadonlyMap<string, Envers>>();
export function enversDeLaPage(s: SettlementBlockData): ReadonlyMap<string, Envers> | null {
  if (!s.history_present?.shadow) return null;
  const lus = DEJA_LUS.get(s);
  if (lus) return lus;
  const v = villeDeLEnversDeLaPage(s);
  const raflees = new Set(s.history_present.shadow.raided ?? []);
  const tous = new Map(interditsDe(v).map((i) => {
    const [cle, e] = [cleDeLInterdit(i), enversDe(v, i)];
    // V4-338 : une rafle fait descendre d'un degré pour dix ans.
    return [cle, raflees.has(cle) ? { ...e, degre: plusBas(e.degre, v.population) } : e] as const;
  }));
  DEJA_LUS.set(s, tous);
  return tous;
}

/** L'envers d'un interdit précis ; `null` : ce monde n'en a pas, ou la ville ne l'interdit pas. */
export const enversDUn = (s: SettlementBlockData, genre: GenreDInterdit, cle: string): Envers | null => enversDeLaPage(s)?.get(cleDeLInterdit({ genre, cle })) ?? null;

/** Jusqu'au troisième degré, cela a un lieu ; au-delà, des personnes seulement. */
export const aUnLieu = (d: DegreDeLOmbre): boolean => rangDuDegre(d) <= rangDuDegre("front");
/** Tant que la garde ferme les yeux, personne n'a rien à cacher : ni enseigne, ni voix basse, ni façade. */
export const seCacheIci = (d: DegreDeLOmbre): boolean => d !== "open_secret";

/**
 * Le marché noir de la ville, vu comme un interdit : parmi les denrées interdites, la moins serrée, celle par où l'on
 * entre. `zele` : celui de la garde ce jour. `null` : réglage « simple », ou rien d'interdit à la vente.
 */
export function ombreDuMarche(s: SettlementBlockData, zele: number): { pression: number; degre: DegreDeLOmbre } | null {
  const denrees = [...(enversDeLaPage(s)?.values() ?? [])].filter((e) => e.interdit.genre === "goods" || e.interdit.genre === "substance");
  if (denrees.length === 0) return null;
  const pression = pressionDe(zele, Math.min(...denrees.map((e) => e.soutien)));
  return { pression, degre: degreDeLOmbre(pression, s.population) };
}

/** Ce que la garde met à poursuivre un échange au marché noir : son zèle, ou la pression de l'interdit là où la règle de l'envers vaut. */
export const repressionDuMarche = (s: SettlementBlockData, zele: number): number => ombreDuMarche(s, zele)?.pression ?? zele;
