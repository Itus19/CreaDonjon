import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../../../schemas/blocks/settlement";
import { AXES_DE_PARENTE, CLES_DE_PARENTE, CONDITIONS_DE_PARENTE, deduireLaParente } from "../../parente";
import { parenteDeLaPage, villeDeParenteDeLaPage } from "../../parenteEnVille";
import { deriveSeed } from "../../seed";
import { villeAuPresent } from "../../toWorldExport";
import { grandMonde } from "../grandMondeEssai";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { versInstantane } from "./instantane";
import type { SimEvent } from "./journal";
import { villeDeParenteDeLHistoire, travailParente } from "./parente";
import { runSimulation } from "./pas";

const base = grandMonde();
const vivant = { ...base, parente: "alive" as const };
type Bascule = Extract<SimEvent, { kind: "kinship_shift" }>;
const bascules = (j: readonly SimEvent[]) => j.filter((e): e is Bascule => e.kind === "kinship_shift");
const sims = Array.from({ length: 3 }, (_, k) => runSimulation({ ...vivant, seed: deriveSeed(base.seed, "parente", k) }, { years: 800 }));

describe("la parenté dans l'histoire (V4-328)", () => {
  it("au réglage simple, l'histoire et son résumé sont ceux d'avant, à l'octet", () => {
    const absente = simulateHistory(base, { years: 150 });
    const simple = simulateHistory({ ...base, parente: "simple" }, { years: 150 });
    expect(JSON.stringify(simple)).toBe(JSON.stringify(absente));
    expect(absente.summary!.present?.kinship).toBeUndefined();
  });

  it("au réglage vivant, elle n'ajoute que ses bascules : le reste du journal et l'instantané ne bougent pas", () => {
    const sans = runSimulation(base, { years: 400 });
    const avec = runSimulation(vivant, { years: 400 });
    expect(JSON.stringify(versInstantane(avec.state))).toBe(JSON.stringify(versInstantane(sans.state)));
    expect(avec.journal.filter((e) => e.kind !== "kinship_shift")).toEqual(sans.journal);
  });

  it("chaque bascule porte sa cause, et mène d'un usage à un autre du même axe", () => {
    const toutes = sims.flatMap((s) => bascules(s.journal));
    expect(toutes.length).toBeGreaterThan(20);
    for (const b of toutes) {
      expect(Object.keys(CONDITIONS_DE_PARENTE)).toContain(b.reason);
      expect(AXES_DE_PARENTE[b.axis]).toContain(b.from);
      expect(AXES_DE_PARENTE[b.axis]).toContain(b.to);
      expect(b.from).not.toBe(b.to);
    }
  });

  it("deux axes ne changent jamais au même pas dans une ville, et chaque axe repart d'où il était", () => {
    for (const s of sims) {
      const vus = new Set<string>();
      const dernier = new Map<string, string>();
      for (const b of bascules(s.journal)) {
        const pas = `${b.siteId}|${b.year}`;
        expect(vus.has(pas)).toBe(false);
        vus.add(pas);
        const axe = `${b.siteId}|${b.axis}`;
        if (dernier.has(axe)) expect(b.from).toBe(dernier.get(axe));
        dernier.set(axe, b.to);
      }
    }
  });

  it("une bascule entre dans la frise avec sa phrase", () => {
    const chronique = simulateHistory({ ...vivant, seed: deriveSeed(base.seed, "parente", 0) }, { years: 800 });
    const b = chronique.events.find((e) => e.kind === "kinship_shift");
    expect(b).toBeDefined();
    const [entree] = chronicleToTimelineEntries({ ...chronique, events: [b!] }, vivant);
    expect(entree!.title).toMatch(/^Les maisons changent d'usage à /);
  });
});

describe("la parenté sur la page d'une ville (V4-328)", () => {
  const { summary } = simulateHistory(vivant, { years: 400 });
  const pages = vivant.sites.map((s) => ({ site: s, page: zSettlementBlockData.parse(villeAuPresent(s, summary, vivant.cultures)) }));

  it("la page et l'histoire lisent les mêmes faits", () => {
    const sim = runSimulation(vivant, { years: 400 });
    const t = travailParente(vivant, sim.monde);
    let pareils = 0;
    let total = 0;
    for (const { site, page } of pages) {
      const i = sim.monde.siteIds.indexOf(site.id);
      if (!sim.state.sites[i]!.founded) continue;
      const lue = villeDeParenteDeLaPage(page)!;
      const vecue = villeDeParenteDeLHistoire(sim.state, sim.monde, t, i, sim.state.presentYear, false);
      expect([lue.couple, lue.terre, lue.hommesAuLoin, lue.affamee]).toEqual([vecue.couple, vecue.terre, vecue.hommesAuLoin, vecue.affamee]);
      const [a, b] = [parenteDeLaPage(page)!, deduireLaParente(vecue).parente];
      total += CLES_DE_PARENTE.length;
      pareils += CLES_DE_PARENTE.filter((x) => a[x] === b[x]).length;
    }
    // La page arrondit au dixième, et ses gens et sa richesse sont ceux de la carte : quelques axes peuvent différer.
    expect(pareils / total).toBeGreaterThan(0.85);
  });

  it("un monde simple n'a pas de parenté sur ses pages", () => {
    const simple = simulateHistory(base, { years: 100 });
    const page = zSettlementBlockData.parse(villeAuPresent(base.sites[0]!, simple.summary, base.cultures));
    expect(page.history_present?.kinship).toBeUndefined();
    expect(parenteDeLaPage(page)).toBeNull();
  });

  it("l'axe écrit par le MJ l'emporte, les autres restent déduits", () => {
    const { page } = pages[0]!;
    const avant = parenteDeLaPage(page)!;
    const cran = avant.descent === "mother" ? "both" : "mother";
    expect(parenteDeLaPage({ ...page, kinship: { descent: cran } })).toEqual({ ...avant, descent: cran });
  });
});
