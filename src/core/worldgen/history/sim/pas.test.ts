import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { runSimulation } from "./pas";
import { COUCHES } from "./couches";
import { summarizeByCentury } from "./journal";

const sans = (couche: (typeof COUCHES)[number]) => COUCHES.filter((c) => c !== couche);
const ofKind = <K extends string>(events: readonly { kind: string }[], kind: K) => events.filter((e) => e.kind === kind);

describe("runSimulation — le pas annuel (V3.2-186)", () => {
  it("rend le même journal pour le même monde, la même graine et la même durée", () => {
    expect(runSimulation(MONDE_ESSAI, { years: 600 })).toEqual(runSimulation(MONDE_ESSAI, { years: 600 }));
  });

  it("fait passer chaque année de la période, une à une", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 300 });
    expect(sim.state.year).toBe(MONDE_ESSAI.presentYear);
    expect(sim.stepped).toBe(300);
  });

  it("une couche retirée ne change pas les tirages des autres", () => {
    const tout = runSimulation(MONDE_ESSAI, { years: 800 }).journal;
    const sansGuerres = runSimulation(MONDE_ESSAI, { years: 800, couches: sans("guerres") }).journal;
    const sansRegnes = runSimulation(MONDE_ESSAI, { years: 800, couches: sans("regnes") }).journal;
    expect(ofKind(sansGuerres, "war")).toEqual(ofKind(tout, "war").filter((w) => "imposed" in w && w.imposed));
    // V3.2-191 : les guerres ont des effets (morts, villes prises, États tombés) ; le climat, lui, n'en dépend pas.
    expect(ofKind(sansGuerres, "climate_era")).toEqual(ofKind(tout, "climate_era"));
    expect(ofKind(sansGuerres, "eruption")).toEqual(ofKind(tout, "eruption"));
    // V4-44 : les successions font des alliances et des crises, donc des guerres ; le climat, lui, n'en dépend pas.
    expect(ofKind(sansRegnes, "climate_era")).toEqual(ofKind(tout, "climate_era"));
    expect(ofKind(sansRegnes, "eruption")).toEqual(ofKind(tout, "eruption"));
    expect(ofKind(sansRegnes, "ruler_death")).toEqual([]);
  });

  it("donne à chaque événement une importance et, pour une guerre inventée, sa cause", () => {
    const { journal } = runSimulation(MONDE_ESSAI, { years: 600 });
    for (const e of journal) expect(e.importance).toBeGreaterThan(0);
    // V4-44 : sur six siècles, ces deux royaumes ne se déclarent plus de guerre ; sur vingt, si.
    const inventees = runSimulation(MONDE_ESSAI, { years: 2_000 }).journal.filter((e) => e.kind === "war" && !e.imposed);
    expect(inventees.length).toBeGreaterThan(0);
    for (const w of inventees) expect(["rapport_de_force", "rancune", "disette", "hostilite", "expansion", "convoitise", "ressource", "foi", "commerce"]).toContain(w.cause?.kind);
  });

  it("la durée compte : 2 000 ans donnent plus de guerres que 300, à graine égale", () => {
    const court = ofKind(runSimulation(MONDE_ESSAI, { years: 300 }).journal, "war").length;
    const long = ofKind(runSimulation(MONDE_ESSAI, { years: 2000 }).journal, "war").length;
    expect(long).toBeGreaterThan(court);
  });

  it("résume le journal siècle par siècle, sans trou", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 300 });
    const siecles = summarizeByCentury(sim.journal, sim.startYear, sim.state.year);
    expect(siecles.map((s) => s.from)).toEqual([54, 154, 254]);
    expect(siecles.reduce((n, s) => n + s.total, 0)).toBe(sim.journal.length);
    expect(siecles[0].byKind.founding).toBeGreaterThan(0);
  });
});
