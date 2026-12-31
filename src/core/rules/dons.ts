import { SeededRng } from "../dice/rng";
import type { GiftBlockData } from "../schemas/rule-blocks/birthBlocks";
import { deriveSeed } from "../worldgen/seed";
import type { CatalogueDeCompetences, LectureSousDons } from "./competences";
import type { PratiqueSousDons } from "./pratique";

/**
 * V5-25 (`specs/regles-sans-classes.md` §5.1) — les dons et les tares : ce
 * qu'on peut prendre à la naissance, ce qui vient du sang, et ce que chacun
 * change à l'apprentissage et à la lecture d'une compétence. Aucune liste n'est
 * dans le code. Module PUR.
 */

export interface DonDuJeu extends GiftBlockData {
  key: string;
  name: string;
}
export type CatalogueDeDons = readonly DonDuJeu[];

/** Un don porté ; `of` : la famille ou la compétence qu'il a fallu nommer. */
export interface DonPorte {
  key: string;
  of?: string | undefined;
}

export const BUDGET_DE_DONS = 3;
export const DONS_MAX = 5;
export const TARES_MAX = 4;
/** Les tares ne rendent jamais plus. */
export const POINTS_RENDUS_MAX = 6;

const point = (n: number): string => `${n} point${n > 1 ? "s" : ""}`;

/** Ce qui reste du budget : les dons coûtent, les tares rendent jusqu'à leur plafond. Négatif : dépassé. */
export function budgetRestant(catalogue: CatalogueDeDons, choisis: readonly DonPorte[], budget: number = BUDGET_DE_DONS): number {
  const somme = (kind: DonDuJeu["kind"]) => choisis.reduce((n, c) => n + (catalogue.find((d) => d.key === c.key && d.kind === kind)?.cost ?? 0), 0);
  return budget + Math.min(POINTS_RENDUS_MAX, somme("flaw")) - somme("gift");
}

export interface ChoixDeDons {
  choisis: readonly DonPorte[];
  budget?: number | undefined;
  /** Hors budget : ceux de l'espèce, de la lignée, et celui que le sort a donné. */
  recus?: readonly DonPorte[];
  /** Les dons de chaque parent de sang dont on connaît la fiche ; à deux, une lignée ne s'invente plus. */
  parents?: readonly (readonly DonPorte[])[];
}

/** Pourquoi ce choix ne se peut pas, en mots ; vide : il se peut. */
export function refusDesDons(catalogue: CatalogueDeDons, competences: CatalogueDeCompetences, c: ChoixDeDons): string[] {
  const connus = c.choisis.flatMap((x) => {
    const don = catalogue.find((d) => d.key === x.key);
    return don ? [{ ...x, don }] : [];
  });
  const refus: string[] = [];
  if (connus.length < c.choisis.length) refus.push("Un des dons choisis n'existe pas dans ces règles.");
  const recus = new Set((c.recus ?? []).map((r) => r.key));
  const pris = new Set<string>();
  for (const { don, of } of connus) {
    if (pris.has(don.key)) refus.push(`« ${don.name} » ne se prend qu'une fois.`);
    pris.add(don.key);
    if (recus.has(don.key)) refus.push(`« ${don.name} » vient déjà de naissance : inutile de le payer.`);
    if (don.drawn) refus.push(`« ${don.name} » ne s'achète pas : c'est le sort qui le donne.`);
    if (don.lineage && c.parents?.length === 2 && !c.parents.some((p) => p.some((x) => x.key === don.key))) refus.push(`« ${don.name} » vient du sang, et aucun des deux parents ne le porte.`);
    const manque = refusDuNomme(don, of, competences);
    if (manque) refus.push(manque);
  }
  const ensemble = catalogue.filter((d) => pris.has(d.key) || recus.has(d.key));
  ensemble.forEach((a, i) => {
    for (const b of ensemble.slice(i + 1)) {
      if ((pris.has(a.key) || pris.has(b.key)) && (a.excludes?.includes(b.key) || b.excludes?.includes(a.key))) refus.push(`« ${a.name} » et « ${b.name} » ne vont pas ensemble.`);
    }
  });
  const combien = (kind: DonDuJeu["kind"]) => connus.filter((x) => x.don.kind === kind).length;
  if (combien("gift") > DONS_MAX) refus.push(`${DONS_MAX} dons au plus : il y en a ${combien("gift")}.`);
  if (combien("flaw") > TARES_MAX) refus.push(`${TARES_MAX} tares au plus : il y en a ${combien("flaw")}.`);
  const budget = c.budget ?? BUDGET_DE_DONS;
  const reste = budgetRestant(catalogue, c.choisis, budget);
  if (reste < 0) {
    const cout = connus.reduce((n, x) => n + (x.don.kind === "gift" ? x.don.cost : 0), 0);
    refus.push(`Ces dons coûtent ${point(cout)}, et le budget en permet ${cout + reste} (${budget} de départ, ${cout + reste - budget} rendus par les tares, qui n'en rendent jamais plus de ${POINTS_RENDUS_MAX}).`);
  }
  return refus;
}

function refusDuNomme(don: DonDuJeu, of: string | undefined, competences: CatalogueDeCompetences): string | null {
  if (!don.choose) return null;
  const quoi = don.choose.kind === "family" ? "une famille de compétences" : "une compétence";
  if (of === undefined) return `« ${don.name} » demande de nommer ${quoi}.`;
  const familles = don.choose.kind === "family" ? competences.filter((c) => c.family === of) : competences.filter((c) => c.key === of);
  if (familles.length === 0 || (don.choose.among && !familles.some((c) => don.choose!.among!.includes(c.family)))) return `« ${don.name} » ne porte pas sur ce choix.`;
  return null;
}

// --- Le sang et le sort ------------------------------------------------------

/** Ce que le sang transmet : chaque don de lignée d'un parent passe une fois sur deux, à graine fixe. */
export function donsDeLignee(catalogue: CatalogueDeDons, id: string, parents: readonly (readonly DonPorte[])[]): DonPorte[] {
  const herites = new Map<string, DonPorte>();
  parents.forEach((p, rang) => {
    for (const don of p) {
      if (!catalogue.some((d) => d.key === don.key && d.lineage) || herites.has(don.key)) continue;
      if (new SeededRng(deriveSeed(0, id, "don-de-lignee", rang, don.key)).nextInt(2) === 0) herites.set(don.key, don);
    }
  });
  return [...herites.values()];
}

/** Les dons qui ne s'achètent pas, tirés à la naissance de n'importe qui. `penchant` : la compétence que cette personne pratique le plus. */
export function donsDuSort(catalogue: CatalogueDeDons, competences: CatalogueDeCompetences, id: string, penchant?: string): DonPorte[] {
  return catalogue.flatMap((d): DonPorte[] => {
    if (!d.drawn) return [];
    const rng = new SeededRng(deriveSeed(0, id, "don-du-sort", d.key));
    if (rng.nextInt(d.drawn.one_in) !== 0) return [];
    if (!d.choose) return [{ key: d.key }];
    const permises = competences.filter((c) => !c.core && (d.choose!.among?.includes(c.family) ?? true));
    if (permises.length === 0) return [];
    const elue = permises.find((c) => c.key === penchant) ?? permises[rng.nextInt(permises.length)]!;
    return [{ key: d.key, of: d.choose.kind === "family" ? elue.family : elue.key }];
  });
}

// --- Ce qu'ils changent ------------------------------------------------------

/** Les dons d'une personne, avec leur fiche. */
export type DonsPortes = readonly { don: DonDuJeu; of?: string | undefined }[];
/** Ceux qu'elle porte vraiment : une clé que le ruleset ne connaît plus ne fait rien. */
export function donsPortes(catalogue: CatalogueDeDons, portes: readonly DonPorte[]): DonsPortes {
  const vus = new Set<string>();
  return portes.flatMap((p) => {
    const don = catalogue.find((d) => d.key === p.key);
    return don && !vus.has(p.key) && vus.add(p.key) ? [{ don, of: p.of }] : [];
  });
}

const lePlusBas = (l: readonly number[]): number | undefined => (l.length > 0 ? Math.min(...l) : undefined);
/** Le meilleur des bonus et le pire des malus, une fois chacun : ils ne se cumulent pas (§3.1). */
const unSeulDeChaque = (facteurs: readonly number[]): number => Math.max(1, ...facteurs) * Math.min(1, ...facteurs);

/** Ce que ces dons changent quand on pratique cette compétence. */
export function pratiqueSousDons(d: DonsPortes, c: { key: string; family: string }): PratiqueSousDons {
  const vaut = (l: NonNullable<GiftBlockData["learning"]>[number], of: string | undefined) =>
    l.chosen ? of === c.key || of === c.family : l.families || l.skills ? (l.families?.includes(c.family) ?? false) || (l.skills?.includes(c.key) ?? false) : true;
  const facteurs = d.flatMap(({ don, of }) => (don.learning ?? []).filter((l) => vaut(l, of)).map((l) => l.factor));
  const sources: PratiqueSousDons["sources"] = {};
  for (const { don } of d) {
    for (const [cle, s] of Object.entries(don.sources ?? {}) as ["teacher" | "book" | "alone", { rate: number; up_to?: number }][]) {
      sources[cle] = { rate: s.rate, ...(s.up_to !== undefined ? { upTo: s.up_to } : {}) };
    }
  }
  const plafond = plafonds(d)[c.key];
  // Dormir mal l'emporte sur dormir peu : la journée la plus courte.
  const heuresParJour = lePlusBas(d.flatMap(({ don }) => don.day_hours ?? []));
  const facteur = unSeulDeChaque(facteurs);
  return {
    ...(facteur !== 1 ? { facteur } : {}),
    ...(Object.keys(sources).length > 0 ? { sources } : {}),
    ...(plafond !== undefined ? { plafond } : {}),
    ...(heuresParJour !== undefined ? { heuresParJour } : {}),
  };
}

function plafonds(d: DonsPortes): Record<string, number> {
  const p: Record<string, number> = {};
  for (const { don } of d) for (const c of don.caps ?? []) p[c.skill] = Math.min(p[c.skill] ?? Infinity, c.level);
  return p;
}

/** Ce qu'ils changent à la lecture d'un niveau. */
export function lectureSousDons(d: DonsPortes): LectureSousDons {
  const parts = d.flatMap(({ don }) => don.missing_share ?? []);
  const p = plafonds(d);
  return { ...(Object.keys(p).length > 0 ? { plafonds: p } : {}), ...(parts.length > 0 ? { partDUneVoisine: Math.max(...parts) } : {}) };
}

/** Les points de vie de plus ou de moins par niveau de Vigueur, avec leur nom pour la fiche. */
export const pvParVigueur = (d: DonsPortes): { label: string; value: number }[] => d.flatMap(({ don }) => (don.vigor_hp ? [{ label: don.name, value: don.vigor_hp }] : []));

/** V5-30 : les points de plus ou de moins par niveau, dans la réserve de qui canalise. */
export const pointsParNiveauDeCanalisation = (d: DonsPortes): number => d.reduce((n, { don }) => n + (don.channeling_points ?? 0), 0);

/** La longévité de cette personne, d'après celle de son espèce. */
export const longeviteSousDons = (vie: number, d: DonsPortes): number => Math.round(d.reduce((v, { don }) => v * (don.lifespan ?? 1), vie));
