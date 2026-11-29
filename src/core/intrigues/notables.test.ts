import { describe, expect, it } from "vitest";
import { castIntrigue } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { isNotableId, notablesOfCity, replacePeople, withNotables } from "./notables";
import type { SettlementBlockData } from "../schemas/blocks/settlement";

const VILLE: SettlementBlockData = {
  __v: 1,
  seed: 1234,
  population: 5_000,
  zone: "ville",
  wealth: "correcte",
  biome: "temperate_deciduous_forest",
  peoples: [],
  trades: [],
};

describe("notablesOfCity", () => {
  it("à graine fixe : la même ville a toujours les mêmes notables", () => {
    expect(notablesOfCity(VILLE, "ville")).toEqual(notablesOfCity(VILLE, "ville"));
    expect(notablesOfCity({ ...VILLE, seed: 99 }, "ville")).not.toEqual(notablesOfCity(VILLE, "ville"));
  });

  it("une grande ville a plus de notables qu'un bourg, dans des bornes", () => {
    const bourg = notablesOfCity({ ...VILLE, population: 300 }, "b").people.length;
    const capitale = notablesOfCity({ ...VILLE, population: 200_000 }, "c").people.length;
    expect(bourg).toBeGreaterThanOrEqual(8);
    expect(capitale).toBeLessThanOrEqual(24);
    expect(capitale).toBeGreaterThan(bourg);
  });

  it("chaque notable a un archétype, un motif, des pôles bornés et un libellé", () => {
    const { people } = notablesOfCity(VILLE, "ville");
    for (const p of people) {
      expect(isNotableId(p.id)).toBe(true);
      expect(p.archetype).not.toBeNull();
      expect(p.motive).not.toBeNull();
      expect(p.isPlayer).toBe(false);
      expect(p.label.length).toBeGreaterThan(0);
      for (const v of Object.values(p.poles)) expect(Math.abs(v ?? 0)).toBeLessThanOrEqual(60);
    }
    // Les figures dont les gabarits ont besoin sont toujours là.
    for (const a of ["noble", "marchand_etabli", "pretre", "garde", "malfrat"]) expect(people.some((p) => p.archetype === a)).toBe(true);
  });

  it("tisse un réseau de liens entre eux, sans doublon ni lien vers soi", () => {
    const { people, relations } = notablesOfCity(VILLE, "ville");
    const ids = new Set(people.map((p) => p.id));
    const cles = relations.map((r) => `${r.from}|${r.type}|${r.to}`);
    expect(new Set(cles).size).toBe(cles.length);
    for (const r of relations) {
      expect(ids.has(r.from) && ids.has(r.to)).toBe(true);
      expect(r.from).not.toBe(r.to);
    }
    expect(relations.length).toBeGreaterThanOrEqual(people.length);
  });

  it("assez riche pour que la plupart des gabarits trouvent une distribution", () => {
    const { people, relations } = notablesOfCity(VILLE, "ville");
    const pool = { siteId: "ville", regime: {}, people, relations };
    const castes = INTRIGUE_TEMPLATES.filter((t) => castIntrigue(t, pool, 7, { playerMayTakeRoles: false }) !== null);
    expect(castes.length).toBeGreaterThanOrEqual(10);
  });
});

describe("withNotables et replacePeople", () => {
  const notables = notablesOfCity(VILLE, "ville");
  const premier = notables.people[0]!.id;

  it("ajoute les notables sans page, et fait passer les liens d'un notable devenu page par son entité", () => {
    const sans = withNotables({ siteId: "ville", regime: {}, people: [], relations: [] }, notables, new Map());
    expect(sans.people).toHaveLength(notables.people.length);
    const page = { id: "entite-1", siteId: "ville", motive: null, archetype: "noble", poles: {}, isPlayer: false };
    const avec = withNotables({ siteId: "ville", regime: {}, people: [page], relations: [] }, notables, new Map([[premier, "entite-1"]]));
    expect(avec.people.some((p) => p.id === premier)).toBe(false);
    expect(avec.people).toHaveLength(notables.people.length);
    const liens = notables.relations.filter((r) => r.from === premier || r.to === premier).length;
    expect(avec.relations.filter((r) => r.from === "entite-1" || r.to === "entite-1")).toHaveLength(liens);
  });

  it("remplace un notable par sa page dans les rôles et les effets", () => {
    const change = {
      state: { __v: 1 as const, templateKey: "t", siteId: "ville", roles: { a: premier, b: null }, seed: 1, status: "active" as const, stage: 0, stageEndsWeek: 2, startedWeek: 1, endedWeek: null },
      events: [{ week: 1, kind: "stage_started" as const, stageKey: "s", effects: [{ kind: "state" as const, person: premier, state: "dead" as const }], clues: [{ key: "c", label: "l", difficulty: "easy" as const, person: premier }] }],
    };
    const out = replacePeople(change, new Map([[premier, "entite-1"]]));
    expect(out.state.roles).toEqual({ a: "entite-1", b: null });
    expect(out.events[0]!.effects[0]).toMatchObject({ person: "entite-1" });
    expect(out.events[0]!.clues[0]!.person).toBe("entite-1");
  });
});
