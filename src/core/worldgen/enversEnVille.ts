import type { FamilleDeDenree } from "../economie/familles";
import { politiquesDeLaVille, type SettlementBlockData } from "../schemas/blocks/settlement";
import { cransPerdus, DEGRES, tortDe } from "./contestation";
import { cranDeLaReprobation, jugeDeLaVille, jugementPropre, ORDINAIRES, porteSesValeurs, PRATIQUES, reprobationLegere, type Pratique, type PratiqueDef } from "./coutumes";
import type { LienDeLEnvers, VilleDeLEnvers } from "./envers";
import { groupesDe, villeDuPresent, type Groupe } from "./groupes";
import { usagesDeLIntime } from "./intime";
import { loiDeLaVille } from "./loi";
import { effetsSur, estUneTraceLoi, type Loi } from "./lois";
import { effectiveEquilibrium, initialRegime, type RegimeValues } from "./regime";
import { regimeDepuisRangs } from "./regimeAxes";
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
    port: s.townFeatures?.port === true,
    liens: autour.liens ?? [],
  };
}
