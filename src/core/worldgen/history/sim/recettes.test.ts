import { describe, expect, it } from "vitest";
import { zHistorySummary } from "../../../schemas/blocks/historySummary";
import type { SortDuMonde } from "../../sortsDeLaVille";
import type { AbstractWorld } from "../../world";
import { grandMonde } from "../grandMondeEssai";
import { ceQuePorte } from "../livresAnciens";
import { lieuxDAventureOf } from "../lieuxAventure";
import { presentDe } from "../present";
import { simulateHistory } from "../simulate";
import { runSimulation, avancerDesAnnees } from "./pas";
import { memoireDesPraticiens, porteeDesPraticiens, sortsPerdus, SORTS_D_UNE_RUINE } from "./recettes";

/** V5-38 — un catalogue de la taille de celui du jeu de règles : combien de sorts de chaque coût. */
const PAR_COUT: readonly [number, number][] = [[1, 40], [2, 60], [3, 64], [5, 60], [6, 45], [7, 45], [9, 40], [10, 25], [11, 20], [13, 15]];
const SORTS: SortDuMonde[] = PAR_COUT.flatMap(([cout, n]) => Array.from({ length: n }, (_, k): SortDuMonde => [`sort-${cout}-${k}`, `Sort ${cout}-${k}`, cout]));
const monde: AbstractWorld = { ...grandMonde(), seed: 1, sorts: SORTS };

const releve = (w: AbstractWorld, years: number, anneesApres = 0) => {
  const { state } = runSimulation(w, { years, anneesApres });
  const r = state.recettes!;
  const perdus = sortsPerdus(r).length;
  return { trouves: r.trouvees.length, connus: r.trouvees.length - perdus, perdus, plusCher: Math.max(0, ...r.trouvees.map(([k]) => SORTS[k]![2])), state };
};

describe("les recettes naissent de l'histoire (V5-38)", () => {
  const court = releve(monde, 500);
  const long = releve(monde, 2_000, 500);

  it("2 500 ans donnent plus de sorts connus, et plus de sorts perdus, que 500 ans", () => {
    const chiffres = ({ connus, perdus }: typeof court) => ({ connus, perdus });
    expect([chiffres(court), chiffres(long)]).toMatchInlineSnapshot(`
      [
        {
          "connus": 21,
          "perdus": 0,
        },
        {
          "connus": 262,
          "perdus": 152,
        },
      ]
    `);
    expect(long.connus).toBeGreaterThan(court.connus);
    expect(long.perdus).toBeGreaterThan(court.perdus);
    // Les simples d'abord.
    expect(court.plusCher).toBeLessThan(long.plusCher);
    expect(court.plusCher).toBeLessThanOrEqual(7);
  });

  it("au cran `none`, aucune recette ne naît ; au cran `reserved`, il en naît moins", () => {
    expect(runSimulation({ ...monde, canalisation: "none" }, { years: 500 }).state.recettes).toBeUndefined();
    expect(releve({ ...monde, canalisation: "reserved" }, 1_000).trouves).toBeLessThan(releve(monde, 1_000).trouves);
  });

  it("le reste de l'histoire est le même, à l'octet près", () => {
    const sans = { ...monde };
    delete sans.sorts;
    const a = runSimulation(sans, { years: 300 });
    const b = runSimulation(monde, { years: 300 });
    const { recettes, ...etat } = b.state;
    expect(recettes!.trouvees.length).toBeGreaterThan(0);
    expect(a.state.recettes).toBeUndefined();
    expect(JSON.stringify(etat)).toBe(JSON.stringify(a.state));
    expect(JSON.stringify(b.journal)).toBe(JSON.stringify(a.journal));
  });

  it("dix fois un an valent dix ans, après le présent aussi", () => {
    let un = runSimulation(monde, { years: 400 }).state;
    const dix = avancerDesAnnees(un, monde, 20).state;
    for (let k = 0; k < 20; k++) un = avancerDesAnnees(un, monde, 1).state;
    expect(un.recettes).toEqual(dix.recettes);
  });

  it("une ville sans praticien n'en a pas ; il faut du monde pour les sorts chers, et pour en retenir beaucoup", () => {
    expect([0, 0.4, 1, 10, 100].map(porteeDesPraticiens)).toEqual([0, 0, 3, 8, 13]);
    expect([0, 1, 10, 100, 10_000].map(memoireDesPraticiens)).toEqual([0, 3, 9, 30, 60]);
    const r = long.state.recettes!;
    for (const [i, v] of r.villes.entries()) if (v.length > 0) expect(long.state.sites[i]!.founded).toBe(true);
    for (const v of Object.values(r.ruines)) expect(v.length).toBeLessThanOrEqual(SORTS_D_UNE_RUINE);
  });
});

describe("ce que le présent en dit", () => {
  const world: AbstractWorld = { ...monde, cultures: [{ id: "c-1", name: "Skips" }], sites: monde.sites.map((s) => ({ ...s, cultureId: "c-1" })) };
  const resume = zHistorySummary.parse(JSON.parse(JSON.stringify(simulateHistory(world, { years: 800 }).summary)));
  const s = resume.present!.spells!;

  it("chaque sort trouvé a son année, sa ville et qui l'a trouvé ; la page de la ville dit les siens, du plus simple au plus coûteux", () => {
    expect(s.found.length).toBeGreaterThan(0);
    for (const [cle, nom, , annee, siteId, qui] of s.found) {
      expect([cle.startsWith("sort-"), nom.startsWith("Sort"), qui.length > 1, world.sites.some((x) => x.id === siteId) || (world.freeSites ?? []).some((x) => x.id === siteId)]).toEqual([true, true, true, true]);
      expect(annee).toBeLessThan(resume.presentYear);
    }
    const [ville, rangs] = s.towns[0]!;
    const page = presentDe(ville, resume)!.sorts!;
    expect(page.known.map((k) => k[0])).toEqual(rangs.map((n) => s.found[n]![0]));
    expect(page.known.map((k) => k[2])).toEqual(page.known.map((k) => k[2]).sort((a, b) => a - b));
  });

  it("la ruine garde un sort que plus personne ne sait : son livre le porte ; un sort encore connu n'y est pas", () => {
    const morte = lieuxDAventureOf(world, { events: [{ kind: "ruin", year: 700, siteId: "h-1", stateId: null, reason: "famine", foundedYear: 500 }], ruins: [["h-1", "Kisber", ["b-3", 21]]], pastStates: [] })[0]!;
    const avec = (towns: typeof s.towns) => ({ ...resume, present: { ...resume.present!, spells: { ...s, towns, ruins: [["h-1", [0]]] as typeof s.ruins } } });
    expect(ceQuePorte(morte, world, avec([]))).toEqual({ kind: "spell", spell: s.found[0]![0] });
    expect(ceQuePorte(morte, world, avec([["b-3", [0]]]))).toBeNull();
  });

  it("un sort oublié de toutes les villes se retrouve aussi ailleurs que dans leurs ruines, s'il a été trouvé avant le lieu", () => {
    const tombeau = (i: number, year: number) => ({ id: `lieu:t:${i}`, genre: "tombeau" as const, name: "Tombeau", anchorSiteId: "b-3", km: 5, factId: `f:${year}`, year, ruinSiteId: null, stateId: null });
    const sans = { ...resume, present: { ...resume.present!, spells: { ...s, towns: [], ruins: [] } } };
    const livres = (year: number) => Array.from({ length: 200 }, (_, i) => ceQuePorte(tombeau(i, year), world, sans)).flatMap((l) => (l?.kind === "spell" ? [l.spell] : []));
    const [premiere] = s.found.map((f) => f[3]).sort((a, b) => a - b);
    expect(livres(premiere! - 1)).toEqual([]);
    const tard = livres(resume.presentYear);
    // Un lieu sur quatre environ, et pas toujours le même sort.
    expect(tard.length).toBeGreaterThan(30);
    expect(tard.length).toBeLessThan(70);
    expect(new Set(tard).size).toBeGreaterThan(1);
    const connus = { ...sans, present: { ...sans.present, spells: { ...sans.present.spells, towns: [["b-3", s.found.map((_, n) => n)]] as typeof s.towns } } };
    expect(ceQuePorte(tombeau(tard.length, resume.presentYear), world, connus)?.kind).not.toBe("spell");
  });
});
