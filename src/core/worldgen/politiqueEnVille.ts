import { z } from "zod";
import { DEGRES, SUPPLIQUE, type Degre } from "./contestation";
import { direLaLoi, direLeGroupe, NOM_DU_DEGRE } from "./direLaContestation";
import type { SettlementHistoryPresent } from "../schemas/blocks/settlement";
import { GENRES_DE_GROUPE, type GenreDeGroupe } from "./groupes";
import { EFFETS_DES_TRACES_LOIS, loiDeLaCle, type CleDeTraceLoi } from "./lois";
import { MORES_AXES } from "./moeurs";
import type { PlaceDeLaMagie } from "./puissances";
import { AXES_DU_REGIME, CLES_D_AXES, empriseDe, formesVidees, MOT_DU_REGIME, nomDuRegime, phraseDuRegime, poigneDe, regimeDepuisRangs, VESTIGES_MAX, zRegimeGarde, type FaitsDuRegime, type Regime } from "./regimeAxes";
import type { CleDeTrace } from "./reponses";
import type { CleDInstitution } from "./societe";
import { CORPS_A_POSER, enFederation, zCorpsEcrit, zPacteEcrit } from "./diplomatieEnVille";

/**
 * V4-277 (`specs/societes.md` §2.8 et §2.10) — le régime d'un État et les lois
 * qu'on y conteste, vus d'une de ses villes. L'histoire les laisse sur la page
 * de la ville (`history_present.politics`) ; ce module dit ce qu'ils y font :
 *
 * - **Les événements** : une supplique, un refus de l'impôt, une grève, une
 *   émeute, selon le degré atteint, avec la loi et le groupe en cause ; un jour
 *   d'assemblée là où l'on vote ou s'assemble (`events.ts`).
 * - **Les nouvelles et la page** : le régime en mots, jamais ses axes.
 *
 * Absent d'un monde au réglage « simple » : rien ne change alors. Module PUR.
 */

export const zContestationPresente = z.object({
  /** « genre:clé », comme dans l'histoire. */
  group: z.string().min(1).max(200),
  /** Le nom d'une foi ou d'un peuple. */
  name: z.string().min(1).max(200).nullable(),
  law: z.string().min(1).max(200),
  /** Rang dans `DEGRES`. */
  degree: z.number().int().min(0).max(DEGRES.length - 1),
  since: z.number().int(),
});
export type ContestationPresente = z.infer<typeof zContestationPresente>;

export const zVestige = z.tuple([z.number().int().min(0).max(CLES_D_AXES.length - 1), z.number().int().min(0).max(6), z.number().int()]);

export const zPolitiquePresente = z.object({
  /** Les huit axes de son État (`CLES_D_AXES`) ; jamais montrés, dits en mots seulement. */
  axes: zRegimeGarde,
  vestiges: z.array(zVestige).max(VESTIGES_MAX).optional(),
  /** Ce qu'on conteste dans cette ville, le plus haut degré d'abord. */
  contests: z.array(zContestationPresente).max(4).optional(),
});
export type PolitiquePresente = z.infer<typeof zPolitiquePresente>;

/** Ce qui, dans la ville où siège le pouvoir, aide à nommer son régime. */
export interface AutourDuRegime {
  /** De −1 à 1. */
  emprise: number;
  magie?: PlaceDeLaMagie | null;
  traces: ReadonlySet<CleDeTrace>;
  institutions: ReadonlySet<CleDInstitution>;
  /** V4-279 : son État est d'une fédération. */
  federation?: boolean;
}

export const faitsDuRegime = (a: AutourDuRegime): FaitsDuRegime => ({
  // Aucun nom ne dépend encore d'une tutelle.
  echelle: a.federation ? "league" : "kingdom",
  emprise: empriseDe(a.emprise),
  magie: a.magie === "known" || a.magie === "everywhere" || a.traces.has("magic_school"),
  milice: a.institutions.has("military_order") || a.traces.has("standing_army"),
  ennemiInterieur: a.traces.has("persecution") || a.traces.has("inquisition"),
});

const LIBERTE = MORES_AXES.indexOf("freedom");
/** Ce que la page d'une ville dit de tout cela. */
export function autourDeLaVille(h: Pick<SettlementHistoryPresent, "mores" | "stability" | "magic" | "traces" | "society" | "diplomacy">): AutourDuRegime {
  return {
    emprise: 2 * poigneDe((h.mores?.[LIBERTE] ?? 0) / 10, h.stability ?? 0.6) - 1,
    magie: h.magic,
    traces: new Set((h.traces ?? []).map((t) => t.key)),
    institutions: new Set((h.society?.institutions ?? []).map((i) => i.key)),
    federation: enFederation(h.diplomacy),
  };
}

/** Le régime dont dépend la ville, en mots ; `null` dans un monde au réglage « simple ». */
export function direLeRegimeDIci(h: SettlementHistoryPresent | undefined): string | null {
  return h?.politics ? direLeRegime(regimeDepuisRangs(h.politics.axes), autourDeLaVille(h)) : null;
}

/** « Monarchie à états. Des représentants y votent la loi, et il faut posséder pour avoir voix. » */
export function direLeRegime(r: Regime, a: AutourDuRegime): string {
  const f = faitsDuRegime(a);
  const nom = nomDuRegime(r, f);
  const mot = nom === null ? "" : `${MOT_DU_REGIME[nom][0]!.toUpperCase()}${MOT_DU_REGIME[nom].slice(1)}. `;
  return `${mot}${phraseDuRegime(r)}${formesVidees(r, f.emprise) ? " On y vote encore, mais le résultat est connu d'avance." : ""}`;
}

/** Le groupe d'une clé « genre:clé », en mots. */
export function direLaCleDuGroupe(groupe: string, nom: string | null): string {
  const k = groupe.indexOf(":");
  const genre = groupe.slice(0, k);
  return (GENRES_DE_GROUPE as readonly string[]).includes(genre) ? direLeGroupe(genre as GenreDeGroupe, groupe.slice(k + 1), nom) : "des gens d'ici";
}

const majuscule = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;

/** « Les gens qui possèdent contestent l'édit « … ». » ; `null` : la loi n'est plus lisible. */
export function direLaCause(c: ContestationPresente): string | null {
  const loi = loiDeLaCle(c.law);
  return loi === null ? null : `${majuscule(direLaCleDuGroupe(c.group, c.name))} contestent ${direLaLoi(loi)}.`;
}

/** Une ligne pour le MJ : le degré, qui, contre quoi, depuis quand. */
export function direLaContestationEnCours(c: ContestationPresente): string | null {
  const cause = direLaCause(c);
  return cause === null ? null : `${NOM_DU_DEGRE[DEGRES[c.degree]!]} depuis l'an ${c.since} : ${cause}`;
}

// ——— Les événements de la semaine ——————————————————————————————————————————

/** Ce que chaque degré visible ajoute aux événements : une affaire se montre à peu près une fois par mois ou par saison. */
const EVENEMENTS_DU_DEGRE: Partial<Record<Degre, Readonly<Record<string, number>>>> = {
  petition: { supplique: 1 },
  tax_refusal: { refus_de_l_impot: 1, supplique: 0.5 },
  strike: { greve: 12, supplique: 0.3 },
  riot: { emeute: 20, greve: 6 },
  revolt: { emeute: 30, greve: 6 },
};
/** Ceux-là ne naissent que d'une contestation. */
const DE_LA_CONTESTATION: ReadonlySet<string> = new Set(["supplique", "refus_de_l_impot"]);
/** Ceux-là existent sans elle, et elle les multiplie. */
const AUSSI_DE_LA_CONTESTATION: ReadonlySet<string> = new Set(["greve", "emeute"]);

/** Ce que la contestation fait à la fréquence d'un événement ; `null` : il n'est pas des siens. */
export function facteurDeLaContestation(key: string, p: PolitiquePresente | undefined): number | null {
  const seul = DE_LA_CONTESTATION.has(key);
  if (!seul && !AUSSI_DE_LA_CONTESTATION.has(key)) return null;
  const porte = (p?.contests ?? []).reduce((m, c) => Math.max(m, EVENEMENTS_DU_DEGRE[DEGRES[c.degree]!]?.[key] ?? 0), 0);
  return seul ? porte : Math.max(1, porte);
}

/** Ce qu'un événement de la semaine doit à une contestation : « Les gens qui travaillent contestent l'édit « … ». » */
export function causeDeLEvenement(key: string, p: PolitiquePresente | undefined): string | null {
  const c = (p?.contests ?? []).find((x) => EVENEMENTS_DU_DEGRE[DEGRES[x.degree]!]?.[key] !== undefined);
  return c ? direLaCause(c) : null;
}

/** Une contestation dont on parle ailleurs : du refus de l'impôt à la révolte. */
export const affaireNotoire = (p: PolitiquePresente | undefined): ContestationPresente | null => (p?.contests ?? []).find((c) => c.degree > SUPPLIQUE) ?? null;

/** Ce que chacun raconte ici quand on demande les nouvelles : ce qui se conteste au grand jour. */
export function contestationsDites(p: PolitiquePresente | undefined): { id: string; phrase: string }[] {
  return (p?.contests ?? []).flatMap((c) => {
    const cause = c.degree < SUPPLIQUE ? null : direLaCause(c);
    return cause === null ? [] : [{ id: `contest:${c.since}:${c.group}`, phrase: cause }];
  });
}

// ——— Le jour d'assemblée ———————————————————————————————————————————————————

/** Vote-t-on, ou s'assemble-t-on, sous ce régime ? */
export const seRassemble = (r: Regime): boolean => r.lawmaker === "assembly" || r.lawmaker === "representatives" || r.popular_vote === "by_people" || r.popular_vote === "assembly";

/** La semaine de l'année où la ville s'assemble ; `null` là où l'on ne vote ni ne s'assemble. Au printemps ou à l'automne : ni aux semailles d'hiver, ni en pleine moisson. */
export function semaineDeLAssemblee(seed: number, p: PolitiquePresente | undefined): number | null {
  if (!p || !seRassemble(regimeDepuisRangs(p.axes))) return null;
  return (seed % 2 === 0 ? 12 : 38) + ((seed >>> 1) % 6);
}

// ——— La main du MJ —————————————————————————————————————————————————————————

/** Les lois qu'on pose ou retire à la main : les édits, eux, s'écrivent déjà sur la page de la ville (V4-87). */
export const LOIS_A_POSER = Object.keys(EFFETS_DES_TRACES_LOIS) as CleDeTraceLoi[];

const zAxesEcrits = z.object(Object.fromEntries(CLES_D_AXES.map((a) => [a, z.enum(AXES_DU_REGIME[a] as unknown as [string, ...string[]]).optional()]))) as unknown as z.ZodType<Partial<Regime>>;
/**
 * Ce que le MJ écrit du pouvoir dans le bloc « Régime » d'une capitale. Ce qui
 * est écrit l'emporte sur le calcul : le pas annuel de l'histoire part de là.
 */
export const zPouvoirEcrit = z.object({
  axes: zAxesEcrits.default({}),
  laws: z
    .array(z.object({ law: z.enum(LOIS_A_POSER as [CleDeTraceLoi, ...CleDeTraceLoi[]]), posed: z.boolean() }))
    .max(LOIS_A_POSER.length)
    .refine((l) => new Set(l.map((x) => x.law)).size === l.length, "Une loi apparaît deux fois")
    .default([]),
  /** V4-279 : les pactes de cet État, et les corps qui y siègent. */
  pacts: z.array(zPacteEcrit).max(12).optional(),
  bodies: z.array(zCorpsEcrit).max(CORPS_A_POSER.length).refine((l) => new Set(l.map((x) => x.body)).size === l.length, "Un corps apparaît deux fois").optional(),
});
export type PouvoirEcrit = z.infer<typeof zPouvoirEcrit>;

export const avecLeRegimeEcrit = (r: Regime, ecrit: Partial<Regime> | undefined): Regime => (ecrit ? { ...r, ...Object.fromEntries(Object.entries(ecrit).filter(([, v]) => v !== undefined)) } : r);
