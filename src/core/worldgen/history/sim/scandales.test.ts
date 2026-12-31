import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../../../schemas/blocks/settlement";
import { CRANS, type Cran } from "../../coutumes";
import { jugementDeLaPratique, scandaleEntre } from "../../jugementDesCoutumes";
import { deriveSeed } from "../../seed";
import { MONDE_ESSAI } from "../mondeEssai";
import { moresAuRang, intimatesAuRang, valuesAuRang } from "./moeurs";
import { runSimulation } from "./pas";
import { tracesDeLaVille } from "./reponses";
import { CE_QU_ON_DIT_D_EUX, compterLeScandale, jugementsDeLAnnee, PRATIQUES_JUGEES_PAR_LA_SIMULATION, scandaleEntreVilles } from "./scandales";
import { minoriteVisee } from "./reponses";
import { USURE_MAX, usureDuScandale } from "./politique";

describe("l'écart entre deux sociétés — V4-270 (§1.5)", () => {
  it("compte ce que A punit ou tient pour impensable et que B admet ou tient pour dû", () => {
    const a: Partial<Record<string, Cran>> = { public_nudity: "punished", burn: "unthinkable", duel: "frowned", usury: "punished" };
    const b: Partial<Record<string, Cran>> = { public_nudity: "accepted", burn: "due", duel: "accepted", usury: "private" };
    expect(scandaleEntre(a, b).sort()).toEqual(["burn", "public_nudity"]);
    expect(scandaleEntre(b, a)).toEqual([]);
  });

  const sim = runSimulation(MONDE_ESSAI, { years: 300 });
  const { state, monde } = sim;
  const vivantes = monde.siteIds.map((_, i) => i).filter((i) => state.sites[i].founded);

  it("la simulation juge comme la page, pratique par pratique", () => {
    for (const i of vivantes.slice(0, 6)) {
      const m = state.moeurs!;
      const peuple = monde.peupleIds[monde.peuple[i]!];
      const page = zSettlementBlockData.parse({
        __v: 1,
        seed: deriveSeed(monde.graine, "coutumes", monde.siteIds[i]!),
        population: 1_000,
        zone: "bourg",
        wealth: "correcte",
        biome: monde.biome![i]!,
        climate: { mean_temp_c: monde.T[i] },
        townFeatures: { port: monde.port[i] === 1 },
        history_present: {
          stability: 0.5, famine: null, epidemic: null, war: null, refugees: 0,
          mores: moresAuRang(m.villes, i), intimates: intimatesAuRang(m.intimes!, i), values: valuesAuRang(m.valeurs!, i),
          traces: tracesDeLaVille(state, i),
          ...(peuple ? { ancestry: { seed: monde.graine, peoples: [{ key: peuple, share: 100, climate: null }] } } : {}),
        },
      });
      const juges = jugementsDeLAnnee(state, monde, i, state.year + 1_000);
      PRATIQUES_JUGEES_PAR_LA_SIMULATION.forEach((p, k) => expect(CRANS[juges[k]!], `${monde.siteIds[i]} ${p}`).toBe(jugementDeLaPratique(p, page)));
    }
  });

  it("le scandale reste un compte borné ; l'usure du voisinage ne dépasse jamais la moitié", () => {
    for (const i of vivantes.slice(0, 10)) for (const j of vivantes.slice(0, 10)) {
      const n = scandaleEntreVilles(state, monde, i, j, state.year);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(PRATIQUES_JUGEES_PAR_LA_SIMULATION.length);
      // V4-233 : le compte par masques de bits est celui de la comparaison pratique par pratique.
      expect(n).toBe(compterLeScandale(jugementsDeLAnnee(state, monde, i, state.year), jugementsDeLAnnee(state, monde, j, state.year)));
      expect(usureDuScandale(state, monde, i, j, state.year)).toBeLessThanOrEqual(USURE_MAX);
    }
    expect(scandaleEntreVilles(state, monde, vivantes[0]!, vivantes[0]!, state.year)).toBe(0);
  });

  it("chaque pratique jugée a sa phrase pour le journal d'une guerre née d'un scandale", () => {
    for (const p of PRATIQUES_JUGEES_PAR_LA_SIMULATION) expect(CE_QU_ON_DIT_D_EUX[p], p).toBeTruthy();
  });

  it("sans valeurs des peuples, les lois contre une minorité visent toutes les minorités, comme avant", () => {
    const copie = structuredClone(state);
    delete copie.moeurs!.valeursDesPeuples;
    expect(minoriteVisee(copie, monde, vivantes[0]!)).toBeUndefined();
  });

  it("une même histoire, rejouée, donne les mêmes scandales et les mêmes guerres", () => {
    const encore = runSimulation(MONDE_ESSAI, { years: 300 });
    expect(encore.state.guerres).toEqual(state.guerres);
    expect(encore.state.population.pop).toEqual(state.population.pop);
  });
});
