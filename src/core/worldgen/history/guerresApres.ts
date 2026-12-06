import { SeededRng } from "../../dice/rng";
import type { GameDate } from "../../calendar/types";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { deriveSeed } from "../seed";
import { stateNeighbors, type AbstractWorld } from "../world";

/**
 * V3.2-158 (ADR 0135, option B choisie par l'auteur le 6 décembre) — les
 * guerres, les conquêtes et la vie des villes pendant une absence. La
 * chronique d'avant reste figée (ADR 0109) ; ici, le présent n'est plus fixé :
 * une guerre perdue peut coûter une ville frontalière, et les populations
 * changent.
 *
 * - Une guerre éclate entre deux États voisins en paix, une année sur
 *   quatre-vingts par paire (le rythme de la chronique), et dure de un à huit
 *   ans. Une guerre imposée encore en cours au présent finit pendant
 *   l'absence. Aucune guerre ne dépasse l'absence : la paix est signée au plus
 *   tard au retour.
 * - À la fin d'une guerre, un camp gagne (une chance sur deux) ; une fois
 *   sur deux, le vainqueur prend une ville du perdant, jamais une capitale,
 *   reliée par une route à l'une des siennes.
 * - Une ville gagne 0,6 % d'habitants par an en paix (0,9 % pour une
 *   capitale), en perd 1 % par an quand son État est en guerre, et un
 *   dixième quand elle est prise.
 *
 * Pur et déterministe : même monde, même graine, même histoire. Un seul
 * générateur, dans l'ordre du code.
 */

export interface Conquete {
  year: number;
  siteId: string;
  de: string;
  vers: string;
}

export interface GuerreApres {
  /** L'identifiant de la guerre imposée, ou `<année>:<camps>` pour une guerre née pendant l'absence. */
  id: string;
  startYear: number;
  endYear: number;
  attackers: string[];
  defenders: string[];
  /** Le nom imposé ; `null` pour une guerre née pendant l'absence. */
  name: string | null;
  imposee: boolean;
  vainqueurs: string[];
  conquetes: Conquete[];
}

/** Une paire d'États voisins en paix entre en guerre une année sur tant. */
const GUERRE = 80;
const DUREE_MAX = 8;
const CROISSANCE = 0.006;
const CROISSANCE_CAPITALE = 0.009;
const DECLIN_EN_GUERRE = 0.01;
const PERTE_A_LA_PRISE = 0.1;

export function guerresApres(p: {
  world: AbstractWorld;
  depuisAnnee: number;
  mois: number;
  graine: number;
  depuisJour: number;
  /** Les guerres imposées qu'une absence précédente a déjà finies (`imposeesFinies`). */
  finies: ReadonlySet<string>;
}): { world: AbstractWorld; guerres: GuerreApres[]; populations: { siteId: string; avant: number; apres: number }[] } {
  const rng = new SeededRng(deriveSeed(p.graine >>> 0, "absence-guerres", p.depuisJour));
  const annees = Math.ceil(p.mois / 12);
  const derniere = p.depuisAnnee + annees - 1;
  const fraction = (y: number) => (y === annees - 1 && p.mois % 12 !== 0 ? (p.mois % 12) / 12 : 1);

  const sites = p.world.sites.map((s) => ({ ...s, settlement: { ...s.settlement } }));
  const siteById = new Map(sites.map((s) => [s.id, s]));
  const capitales = new Set(p.world.states.map((s) => s.capitalSiteId));
  const population = new Map(sites.map((s) => [s.id, s.settlement.population]));
  const guerres: GuerreApres[] = [];
  const actives: GuerreApres[] = [];

  for (const a of p.world.anchors) {
    if (a.endYear !== null || p.finies.has(a.id)) continue;
    const g: GuerreApres = { id: a.id, startYear: a.startYear, endYear: Math.min(derniere, p.depuisAnnee + rng.nextInt(DUREE_MAX)), attackers: [...a.attackers], defenders: [...a.defenders], name: a.name, imposee: true, vainqueurs: [], conquetes: [] };
    guerres.push(g);
    actives.push(g);
  }

  for (let y = 0; y < annees; y++) {
    const year = p.depuisAnnee + y;
    const f = fraction(y);
    const monde = { ...p.world, sites };

    // 1. Des guerres éclatent entre voisins en paix.
    const voisins = stateNeighbors(monde);
    const enGuerre = (a: string, b: string) => actives.some((g) => (g.attackers.includes(a) && g.defenders.includes(b)) || (g.attackers.includes(b) && g.defenders.includes(a)));
    for (const a of [...voisins.keys()].sort()) {
      for (const b of [...(voisins.get(a) ?? [])].sort()) {
        if (b <= a || enGuerre(a, b)) continue;
        if (rng.nextInt(1_000_000) >= (f / GUERRE) * 1_000_000) continue;
        const [att, def] = rng.nextInt(2) === 0 ? [a, b] : [b, a];
        const g: GuerreApres = { id: `${year}:${att}+${def}`, startYear: year, endYear: Math.min(derniere, year + rng.nextInt(DUREE_MAX)), attackers: [att], defenders: [def], name: null, imposee: false, vainqueurs: [], conquetes: [] };
        guerres.push(g);
        actives.push(g);
      }
    }

    // 2. Les villes vivent l'année : elles déclinent si leur État est en guerre.
    const etatsEnGuerre = new Set(actives.flatMap((g) => [...g.attackers, ...g.defenders]));
    for (const s of sites) {
      const taux = s.stateId !== null && etatsEnGuerre.has(s.stateId) ? -DECLIN_EN_GUERRE : capitales.has(s.id) ? CROISSANCE_CAPITALE : CROISSANCE;
      population.set(s.id, Math.max(0, Math.round(population.get(s.id)! * (1 + taux * f))));
    }

    // 3. Les guerres qui finissent cette année : un vainqueur, parfois une ville prise.
    for (const g of actives.filter((x) => x.endYear === year)) {
      const [vainqueurs, perdants] = rng.nextInt(2) === 0 ? [g.attackers, g.defenders] : [g.defenders, g.attackers];
      g.vainqueurs = vainqueurs;
      if (rng.nextInt(2) !== 0) continue;
      const candidates: { siteId: string; vers: string }[] = [];
      for (const link of p.world.links) {
        for (const [ici, la] of [[link.a, link.b], [link.b, link.a]] as const) {
          const perdue = siteById.get(ici);
          const gagnante = siteById.get(la);
          if (!perdue || !gagnante || perdue.stateId === null || gagnante.stateId === null) continue;
          if (perdants.includes(perdue.stateId) && vainqueurs.includes(gagnante.stateId) && !capitales.has(perdue.id)) candidates.push({ siteId: perdue.id, vers: gagnante.stateId });
        }
      }
      const uniques = [...new Map(candidates.sort((x, z) => x.siteId.localeCompare(z.siteId) || x.vers.localeCompare(z.vers)).map((c) => [c.siteId, c])).values()];
      if (uniques.length === 0) continue;
      const prise = uniques[rng.nextInt(uniques.length)]!;
      const site = siteById.get(prise.siteId)!;
      g.conquetes.push({ year, siteId: site.id, de: site.stateId!, vers: prise.vers });
      site.stateId = prise.vers;
      population.set(site.id, Math.round(population.get(site.id)! * (1 - PERTE_A_LA_PRISE)));
    }
    for (let i = actives.length - 1; i >= 0; i--) if (actives[i]!.endYear === year) actives.splice(i, 1);
  }

  const populations = sites.map((s) => ({ siteId: s.id, avant: s.settlement.population, apres: Math.min(10_000_000, population.get(s.id)!) }));
  for (const s of sites) s.settlement.population = Math.min(10_000_000, population.get(s.id)!);
  return { world: { ...p.world, sites }, guerres, populations };
}

function periode(start: number, end: number): GameDate {
  return { year: start, month: null, day: null, precision: "year", end: end === start ? null : { year: end, month: null, day: null }, label: null };
}

function liste(noms: readonly string[]): string {
  return noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

/** Le nom d'une guerre à afficher : le nom imposé, ou ses camps. */
export function nomDeGuerre(g: Pick<GuerreApres, "name" | "attackers" | "defenders">, nomDEtat: (id: string) => string): string {
  return g.name ?? `Guerre entre ${liste(g.attackers.map(nomDEtat))} et ${liste(g.defenders.map(nomDEtat))}`;
}

/**
 * Les entrées de frise des guerres : publiques, car une guerre et une ville
 * prise sont des nouvelles que tout le monde apprend. La fin d'une guerre
 * imposée a son entrée à part (`apres:fin:<id>`) : l'absence suivante la
 * relit pour ne pas la refinir (`imposeesFinies`).
 */
export function entreesDesGuerres(guerres: readonly GuerreApres[], world: AbstractWorld): TimelineEntry[] {
  const etat = new Map(world.states.map((s) => [s.id, s.name]));
  const ville = new Map(world.sites.map((s) => [s.id, s.name]));
  const nomDEtat = (id: string) => etat.get(id) ?? id;
  const visibility: TimelineEntry["visibility"] = { level: "public", scopeId: null };
  const entrees: TimelineEntry[] = [];
  for (const g of guerres) {
    const vainqueurs = liste(g.vainqueurs.map(nomDEtat));
    if (g.imposee) {
      entrees.push({ id: `apres:fin:${g.id}`, date: periode(g.endYear, g.endYear), kind: "war", title: `Fin de la ${nomDeGuerre(g, nomDEtat).replace(/^Guerre /, "guerre ")}`, summary: vainqueurs ? `Victoire de ${vainqueurs}.` : "", visibility, scope: "major" });
    } else {
      entrees.push({ id: `apres:war:${g.id}`, date: periode(g.startYear, g.endYear), kind: "war", title: nomDeGuerre(g, nomDEtat), summary: vainqueurs ? `Victoire de ${vainqueurs}.` : "", visibility, scope: "major" });
    }
    for (const c of g.conquetes) {
      entrees.push({ id: `apres:conquest:${c.year}:${c.siteId}`, date: periode(c.year, c.year), kind: "custom", title: `${nomDEtat(c.vers)} prend ${ville.get(c.siteId) ?? c.siteId} à ${nomDEtat(c.de)}`, summary: "", visibility, scope: "notable" });
    }
  }
  return entrees;
}

/** Les guerres imposées déjà finies par une absence précédente. */
export function imposeesFinies(entries: readonly TimelineEntry[]): Set<string> {
  return new Set(entries.flatMap((e) => (e.id.startsWith("apres:fin:") ? [e.id.slice("apres:fin:".length)] : [])));
}
