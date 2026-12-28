import { describe, expect, it } from "vitest";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { CLES_D_INSTITUTIONS, INSTITUTIONS_MAX, type CleDInstitution } from "../../societe";
import { grandMonde } from "../grandMondeEssai";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation, type Simulation } from "./pas";
import { poser } from "./reponses";
import { classesDeLaVille, effetDesInstitutions, facteurDeSociete, forceDe, stepSociete, travailSociete, type InstitutionSim } from "./societe";

const rang = (cle: CleDInstitution) => CLES_D_INSTITUTIONS.indexOf(cle);
const institution = (cle: CleDInstitution, force = 0.8, depuis = 1): InstitutionSim => [rang(cle), force, depuis, 0];

/** Joue la seule couche de la société, sur une année lente, dans une copie de l'état. */
function vivre(sim: Simulation, evenements: SimEvent[], avant: (s: WorldSimState) => void, graine = 7): { state: WorldSimState; ecrits: SimEvent[] } {
  const state = structuredClone(sim.state);
  avant(state);
  const annee = state.startYear + 5 * Math.floor((state.year - state.startYear) / 5);
  const ecrits: SimEvent[] = [];
  stepSociete(state, annee, graine, sim.monde, travailSociete(sim.monde), evenements, (e, cause) => ecrits.push({ ...e, importance: 1, ...(cause ? { cause } : {}) } as SimEvent));
  return { state, ecrits };
}

describe("la couche de la société (V4-39)", () => {
  const route = grandMonde();
  const base = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
  const mondes = Array.from({ length: 8 }, (_, k) => ({ ...base, seed: deriveSeed(base.seed, "societe", k) }));
  const longues = mondes.map((m) => runSimulation(m, { years: 700 }));
  const vivante = (sim: Simulation) => sim.state.sites.findIndex((s) => s.founded);

  it("une institution née d'une crise vit encore des siècles plus tard, ou a fini pour une raison lisible", () => {
    let nees = 0;
    let seculaires = 0;
    for (const { state, monde, journal } of longues) {
      const ids = new Set(journal.map((e) => idOf(e)));
      for (const e of journal) {
        if (e.kind !== "institution_founded" || e.origin !== "crisis") continue;
        nees += 1;
        expect(e.cause).toMatchObject({ kind: "crise" });
        for (const id of (e.cause as { because: string[] }).because) expect(ids.has(id)).toBe(true);
        const i = monde.siteIds.indexOf(e.siteId);
        const vit = state.societe!.villes[i]!.some((x) => x[0] === rang(e.institution) && x[2] === e.year);
        const fin = journal.find((f) => f.kind === "institution_ended" && f.siteId === e.siteId && f.institution === e.institution && f.since === e.year);
        expect(vit !== (fin !== undefined), `${e.siteId} ${e.institution} ${e.year}`).toBe(true);
        if (vit && state.year - e.year >= 100) seculaires += 1;
        if (fin?.kind === "institution_ended" && fin.reason === "power") expect(fin.law).not.toBeNull();
      }
    }
    expect(nees).toBeGreaterThan(20);
    expect(seculaires).toBeGreaterThan(5);
  });

  it("aucune ville n'en tient plus que le plafond, ni deux fois la même ; une ville morte n'en a plus", () => {
    for (const { state } of longues) {
      state.societe!.villes.forEach((liste, i) => {
        expect(liste.length).toBeLessThanOrEqual(INSTITUTIONS_MAX);
        expect(new Set(liste.map((x) => x[0])).size).toBe(liste.length);
        if (!state.sites[i]!.founded) expect(liste).toEqual([]);
      });
    }
  });

  it("deux villes de même taille, l'une marchande et riche, l'autre en garnison, n'ont ni les mêmes classes ni les mêmes tensions", () => {
    const sim = longues[0]!;
    const i = vivante(sim);
    const riche = structuredClone(sim.state);
    riche.economie.richesse[i] = 1.8;
    riche.recoltes.famineDebut[i] = null;
    riche.societe!.villes[i] = [institution("merchant_guild")];
    riche.reponses!.traces[i] = [];
    const garnison = structuredClone(riche);
    garnison.economie.richesse[i] = 0.5;
    garnison.societe!.villes[i] = [institution("military_order")];
    const a = classesDeLaVille(riche, sim.monde, i, false);
    const b = classesDeLaVille(garnison, sim.monde, i, true);
    for (const c of [a, b]) expect(c.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 9);
    expect(a[0]).toBeGreaterThan(b[0]! * 1.5);
    expect(b[3]).toBeGreaterThan(a[3]! * 3);
    expect(b[4]).toBeGreaterThan(a[4]!);
    expect(facteurDeSociete(garnison, sim.monde, i, true)).not.toBeCloseTo(facteurDeSociete(riche, sim.monde, i, false), 2);
  });

  it("une guilde enrichit, une école garde les savoirs, un conseil calme les révoltes ; sans institution, rien ne change", () => {
    const sim = longues[0]!;
    const i = vivante(sim);
    const s = structuredClone(sim.state);
    s.societe!.villes[i] = [];
    for (const e of ["richesse", "savoirs", "credit", "revolte"] as const) expect(effetDesInstitutions(s, i, e)).toBe(1);
    s.societe!.villes[i] = [institution("merchant_guild", 1), institution("school", 1), institution("town_council", 1)];
    expect(effetDesInstitutions(s, i, "richesse")).toBeGreaterThan(1);
    expect(effetDesInstitutions(s, i, "savoirs")).toBeLessThan(0.5);
    expect(effetDesInstitutions(s, i, "revolte")).toBeLessThan(1);
    expect(forceDe(s, i, "school")).toBe(1);
  });

  it("une ville prise ébranle ses institutions : la forte survit, la faible finit, et la prise est nommée", () => {
    const sim = longues[1]!;
    const i = vivante(sim);
    const prise = { kind: "town_taken", year: sim.state.year, siteId: sim.monde.siteIds[i]!, warId: "guerre", takenByStateId: sim.state.states[0]!.id, fromStateId: sim.state.states[1]!.id, importance: 4 } as unknown as SimEvent;
    const { state, ecrits } = vivre(sim, [prise], (s) => {
      s.reponses!.traces[i] = [];
      s.societe!.villes[i] = [institution("school", 0.95), institution("smugglers", 0.3)];
    });
    expect(state.societe!.villes[i]!.map((x) => x[0])).toContain(rang("school"));
    expect(ecrits.find((e) => e.kind === "institution_ended" && e.siteId === sim.monde.siteIds[i])).toMatchObject({ institution: "smugglers", reason: "conquest", cause: { because: [idOf(prise)] } });
  });

  it("la loi contraire du royaume finit par la dissoudre, et le journal dit laquelle", () => {
    const sim = longues[1]!;
    const i = vivante(sim);
    const fins = Array.from({ length: 80 }, (_, g) =>
      vivre(sim, [], (s) => {
        s.reponses!.traces[i] = [];
        poser(s, i, CLES_DE_TRACES.indexOf("strong_rule"), 1, 1, 0, 0);
        s.societe!.villes[i] = [institution("town_council")];
      }, g).ecrits.filter((e) => e.kind === "institution_ended" && e.siteId === sim.monde.siteIds[i])
    ).flat();
    expect(fins.length).toBeGreaterThan(0);
    expect(fins.length).toBeLessThan(40);
    for (const f of fins) expect(f).toMatchObject({ institution: "town_council", reason: "power", law: "strong_rule" });
  });

  it("après le présent, un instantané d'avant ce ticket reprend, et le même instantané redonne la même année", () => {
    const vieux = structuredClone(longues[2]!.state);
    delete vieux.societe;
    expect(avancerDesAnnees(vieux, mondes[2]!, 3).state.societe!.villes).toHaveLength(vieux.sites.length);
    const relu = depuisInstantane(versInstantane(longues[2]!.state));
    // L'instantané arrondit les forces au millième.
    longues[2]!.state.societe!.villes.forEach((v, i) =>
      v.forEach((x, q) => {
        const y = relu.societe!.villes[i]![q]!;
        expect([y[0], y[2], y[3]]).toEqual([x[0], x[2], x[3]]);
        expect(Math.abs(y[1] - x[1])).toBeLessThanOrEqual(0.0005 + 1e-9);
      })
    );
    expect(avancerDesAnnees(relu, mondes[2]!, 6).state.societe).toEqual(avancerDesAnnees(relu, mondes[2]!, 6).state.societe);
  });
});
