import { describe, expect, it } from "vitest";
import { clueSegment } from "./clues";
import { helpSeeker, intrigueSecrets, touchedIntrigues, intrigueSeedOfSegment, questFromClue, questFromHelp } from "./contact";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import type { IntrigueState } from "./progress";

describe("intrigueSeedOfSegment", () => {
  it("retrouve l'intrigue d'un paragraphe d'indice, et seulement d'un indice", () => {
    expect(intrigueSeedOfSegment(clueSegment(4242, { key: "lettre", label: "x", difficulty: "easy" }).id)).toBe(4242);
    expect(intrigueSeedOfSegment("s2")).toBeNull();
    expect(intrigueSeedOfSegment("intrigue-abc-lettre")).toBeNull();
  });
});

describe("questFromClue", () => {
  it("une annonce sérieuse qui ne cite que l'indice découvert et la ville", () => {
    const q = questFromClue("Une lettre cachetée sous une latte.", "Hornver");
    expect(q.title).toBe("Une piste à Hornver : Une lettre cachetée sous une latte");
    expect(q.stakes).toBe("serieux");
    expect(q.objectives.length).toBeGreaterThanOrEqual(2);
  });

  it("un titre trop long est coupé", () => {
    expect(questFromClue("a".repeat(200), "Hornver").title.length).toBeLessThanOrEqual(80);
    // V3.2-114 : un chapitre du fil rouge donne son propre enjeu.
    expect(questFromClue("Une lettre.", "Hornver", "grand").stakes).toBe("grand");
    expect(questFromHelp("victime", "Odile", "grand").stakes).toBe("grand");
  });
});

describe("intrigueSecrets", () => {
  const template = INTRIGUE_TEMPLATES.find((t) => t.key === "vengeance_ancienne")!;
  const [r0, r1] = template.roles;
  const state = (over: Partial<IntrigueState> = {}): IntrigueState => ({
    __v: 1,
    templateKey: template.key,
    siteId: "ville",
    roles: { [r0!.key]: "mabelle", [r1!.key]: "garin" },
    seed: 7,
    status: "active",
    stage: 0,
    stageEndsWeek: 3,
    startedWeek: 1,
    endedWeek: null,
    ...over,
  });

  it("un PNJ présent du casting : son rôle et l'étape en cours, pour le MJ seulement", () => {
    const out = intrigueSecrets([state()], [{ id: "mabelle", name: "Mabelle" }]);
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toBe("Mabelle");
    expect(out[0]!.text).toContain(r0!.label);
    expect(out[0]!.text).toContain(template.stages[0]!.label);
  });

  it("une intrigue que le personnage a touchée (une quête en est née) est dite, même sans présent", () => {
    const out = intrigueSecrets([state({ questBlockId: "q1" })], []);
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toBe(template.label);
    expect(out[0]!.text.startsWith("[I1] ")).toBe(true);
  });

  it("au plus trois intrigues touchées, avec leur repère : ce qui borne l'aide du récit", () => {
    const quatre = [1, 2, 3, 4].map((seed) => state({ seed, questBlockId: `q${seed}` }));
    expect(touchedIntrigues(quatre)).toEqual([{ token: "I1", seed: 1 }, { token: "I2", seed: 2 }, { token: "I3", seed: 3 }]);
    expect(touchedIntrigues([state(), state({ status: "succeeded", questBlockId: "q" })])).toEqual([]);
  });

  it("rien pour une intrigue finie, ni pour un PNJ hors casting", () => {
    expect(intrigueSecrets([state({ status: "thwarted", questBlockId: "q1" })], [{ id: "mabelle", name: "Mabelle" }])).toEqual([]);
    expect(intrigueSecrets([state()], [{ id: "autre", name: "Autre" }])).toEqual([]);
  });

  it("l'habillage remplace le nom du gabarit", () => {
    const dressing = { name: "La rancune de Mabelle", summary: "Mabelle guette Garin.", clues: {} };
    expect(intrigueSecrets([state({ questBlockId: "q1", dressing })], [])[0]!.name).toBe("La rancune de Mabelle");
  });
});

describe("helpSeeker", () => {
  const template = INTRIGUE_TEMPLATES.find((t) => t.roles.some((r) => r.kind === "target" || r.kind === "victim"))!;
  const helpRole = template.roles.find((r) => r.kind === "target" || r.kind === "victim")!;
  const instigator = template.roles.find((r) => r.kind === "instigator")!;
  const state = (over: Partial<IntrigueState> = {}): IntrigueState => ({
    __v: 1,
    templateKey: template.key,
    siteId: "ville",
    roles: { [instigator.key]: "mechant", [helpRole.key]: "victime" },
    seed: 9,
    status: "active",
    stage: 1,
    stageEndsWeek: 3,
    startedWeek: 1,
    endedWeek: null,
    ...over,
  });
  const presents = [{ id: "victime", name: "Odile" }, { id: "mechant", name: "Garin" }];

  it("la victime présente demande de l'aide ; l'instigateur, jamais", () => {
    expect(helpSeeker([state()], presents, "notable", "pj")).toEqual({ seed: 9, npcId: "victime", npcName: "Odile" });
    expect(helpSeeker([state()], [{ id: "mechant", name: "Garin" }], "heroic", "pj")).toBeNull();
  });

  it("selon la destinée : jamais en anonyme, pas avant la deuxième étape en remarquable, dès la première en héroïque", () => {
    expect(helpSeeker([state()], presents, "anonymous", "pj")).toBeNull();
    expect(helpSeeker([state({ stage: 0 })], presents, "notable", "pj")).toBeNull();
    expect(helpSeeker([state({ stage: 0 })], presents, "heroic", "pj")).not.toBeNull();
    expect(helpSeeker([state({ stage: 0 })], presents, "chosen", "pj")).not.toBeNull();
  });

  it("une intrigue qui a déjà sa quête, ou finie, ne redemande rien ; le personnage ne se demande pas d'aide", () => {
    expect(helpSeeker([state({ questBlockId: "q" })], presents, "heroic", "pj")).toBeNull();
    expect(helpSeeker([state({ status: "succeeded" })], presents, "heroic", "pj")).toBeNull();
    expect(helpSeeker([state()], presents, "heroic", "victime")).toBeNull();
  });

  it("l'offre est confiée par le PNJ, enjeu sérieux, et ne nomme que lui", () => {
    const q = questFromHelp("victime", "Odile");
    expect(q.giverId).toBe("victime");
    expect(q.stakes).toBe("serieux");
    expect(q.title).toBe("Odile demande de l'aide");
  });
});
