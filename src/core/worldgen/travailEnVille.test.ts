import { describe, expect, it } from "vitest";
import { zHistorySummary } from "../schemas/blocks/historySummary";
import { zSettlementBlockData, zSettlementHistoryPresent } from "../schemas/blocks/settlement";
import { conditionDe, phraseDeLaCondition, pression } from "./condition";
import { grandMonde } from "./history/grandMondeEssai";
import { presentDe, presentPourLaVille } from "./history/present";
import { simulateHistory } from "./history/simulate";
import type { SecteurPresent } from "./travail";
import { secoursDe } from "./travail";
import { travailDeLaPage } from "./travailEnVille";

const present = { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null };
const page = (labour: SecteurPresent[] | null, plus: object = {}, present2: object = {}) => zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", history_present: { ...present, ...(labour ? { labour } : {}), ...present2 }, ...plus });
const TERRE = (bond: SecteurPresent["bond"], owner: SecteurPresent["owner"] = "house"): SecteurPresent => ({ sector: "land", owner, bond, wage_setter: "custom", entry: "open" });
const graines = Array.from({ length: 1_000 }, (_, i) => i + 1);
const part = (v: ReturnType<typeof page>, archetype: string, f: (c: ReturnType<typeof conditionDe>) => boolean) => graines.filter((seed) => f(conditionDe({ seed, archetype }, v))).length / graines.length;

describe("le travail lu sur la page d'une ville (V4-334)", () => {
  it("de l'histoire à la page : chaque ville dit ses secteurs, et la page se relit ; au réglage simple, rien", () => {
    const base = { ...grandMonde(), politique: "alive" as const };
    expect(simulateHistory(base, { years: 100 }).summary!.present!.labour).toBeUndefined();
    const s = zHistorySummary.parse(JSON.parse(JSON.stringify(simulateHistory({ ...base, travail: "alive" }, { years: 600 }).summary)));
    let dites = 0;
    for (const [id] of s.towns) {
      const p = presentDe(id, s);
      if (!p) continue;
      const h = zSettlementHistoryPresent.parse(presentPourLaVille(p));
      if (!h.labour?.length) continue;
      dites++;
      const t = travailDeLaPage(page(null, {}, h))!;
      expect(t.regimes.map(({ secteur, regime }) => ({ sector: secteur, ...regime }))).toEqual(h.labour);
    }
    expect(dites).toBeGreaterThan(10);
  }, 30_000);

  it("ce que le MJ écrit l'emporte, et ajoute un secteur ; sans rien d'écrit par l'histoire, la page est muette", () => {
    expect(travailDeLaPage(page(null))).toBeNull();
    const t = travailDeLaPage(page([TERRE("wage")], { labour: { land: { owner: "commons" }, mines: { owner: "crown", bond: "wage" } } }))!;
    expect(t.regimes.map((r) => [r.secteur, r.regime.owner])).toEqual([["land", "commons"], ["mines", "crown"]]);
    expect(t.regimes[0]!.regime.bond).not.toBe("wage");
  });
});

describe("la condition des gens là où l'on sait comment on travaille (V4-334)", () => {
  const LIBRE = page([TERRE("wage")]);
  const ASSERVIE = page([TERRE("bonded")]);
  it("dans un monde simple, rien ne change ; la terre à son compte tient chacun, la main asservie prend l'ouvrage des autres", () => {
    expect(part(page(null), "journalier", (c) => c.secours !== undefined)).toBe(0);
    expect(part(page([TERRE("tenancy")]), "journalier", (c) => c.travail !== "steady")).toBe(0);
    expect(part(ASSERVIE, "journalier", (c) => c.travail === "none")).toBeGreaterThan(1.5 * part(LIBRE, "journalier", (c) => c.travail === "none"));
  });

  it("qui perd son travail passe par la même fonction de secours que le personnage, et tient mieux", () => {
    const COMMUNE = page([TERRE("wage")], { labour: { wilds: { owner: "commons", bond: "service_due", wage_setter: "custom", entry: "open" } } });
    const t = travailDeLaPage(COMMUNE)!;
    const sans = graines.map((seed) => conditionDe({ seed, archetype: "journalier" }, COMMUNE)).filter((c) => c.travail === "none");
    expect(sans.length).toBeGreaterThan(20);
    const attendues = new Set([true, false].map((parente) => secoursDe({ desNotres: true, citoyen: true, membreDeGuilde: false, parente }, t.ville)));
    for (const c of sans) {
      expect(attendues).toContain(c.secours ?? null);
      if (!c.secours) continue;
      const seule = { ...c, secours: undefined };
      expect(pression(c)).toBeLessThanOrEqual(pression(seule));
      expect(phraseDeLaCondition(c, [], c.aisance)).toMatch(/Vit /);
    }
    expect(sans.some((c) => c.secours)).toBe(true);
  });
});
