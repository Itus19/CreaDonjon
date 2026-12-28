import { describe, expect, it } from "vitest";
import { clueSegment } from "./clues";
import { faitDeLIntrigue, estDejouee, helpSeeker, intrigueSecrets, intrigueSeedOfSegment, intrigueServie, meneursDe, peutServir, questFromClue, questFromHelp } from "./contact";
import type { Wrong } from "./wrongs";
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
    const q = questFromClue("Une lettre cachetée sous une latte.", "Hornver", 7);
    expect(q.title).toBe("Une piste à Hornver : Une lettre cachetée sous une latte");
    expect(q.stakes).toBe("serieux");
    expect(q.objectives.length).toBeGreaterThanOrEqual(2);
  });

  it("un titre trop long est coupé", () => {
    expect(questFromClue("a".repeat(200), "Hornver", 7).title.length).toBeLessThanOrEqual(80);
    // V3.2-114 : un chapitre du fil rouge donne son propre enjeu.
    expect(questFromClue("Une lettre.", "Hornver", 7, "grand").stakes).toBe("grand");
    expect(questFromHelp("victime", "Odile", 7, "grand").stakes).toBe("grand");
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
    expect(out[0]!.text).toContain("une quête en est née");
  });

  it("au plus trois intrigues touchées", () => {
    expect(intrigueSecrets([1, 2, 3, 4].map((seed) => state({ seed, questBlockId: `q${seed}` })), [])).toHaveLength(3);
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

  it("vue du tamis du présent (V4-222) : un secret sans phrase, que seule la victime peut amener, relié à ce qui l'a causé", () => {
    const ici = { villeId: "ville", jour: 50, destiny: "notable" as const, playerId: "pj" };
    const chaine = [
      { id: "t2", authorId: "mechant", cause: { kind: "intrigue", id: "i1", wrongId: "t1" } },
      { id: "t1", authorId: "autre", cause: { kind: "city_event", id: "ev-7" } },
    ] as unknown as Wrong[];
    const fait = faitDeLIntrigue(state({ wrongId: "t2" }), chaine, ici)!;
    expect(fait).toMatchObject({ id: "intrigue:9", cache: true, aide: ["victime"], affaire: 9, causes: ["tort:t2", "i1", "tort:t1", "ev-7"] });
    expect(fait.phrase).toBeUndefined();
    expect(fait.deLui).toBeUndefined();
    expect(JSON.stringify(fait)).not.toContain("mechant");
    // Une suite de ce qu'il a fait lui revient ; une affaire dont il tient un rôle a son propre chemin.
    expect(faitDeLIntrigue(state(), [{ ...chaine[0]!, authorId: "pj" }], ici)).toMatchObject({ deLui: true });
    expect(faitDeLIntrigue(state({ roles: { [helpRole.key]: "victime", [instigator.key]: "pj" } }), [], ici)).toBeNull();
    expect(faitDeLIntrigue(state({ questBlockId: "q" }), [], ici)).toBeNull();
    expect(faitDeLIntrigue(state(), [], { ...ici, destiny: "anonymous" })).toBeNull();
  });

  it("l'offre est confiée par le PNJ, enjeu sérieux, et ne nomme que lui", () => {
    const q = questFromHelp("victime", "Odile", 7);
    expect(q.giverId).toBe("victime");
    expect(q.stakes).toBe("serieux");
    expect(q.title).toBe("Odile demande de l'aide");
  });
});

describe("V4-24 — servir ou déjouer une intrigue, d'après l'action et sa cible", () => {
  const template = INTRIGUE_TEMPLATES.find((t) => t.roles.some((r) => r.kind === "target"))!;
  const meneur = template.roles.find((r) => r.kind === "instigator")!;
  const cible = template.roles.find((r) => r.kind === "target")!;
  const state = (over: Partial<IntrigueState> = {}): IntrigueState => ({
    __v: 1,
    templateKey: template.key,
    siteId: "ville",
    roles: { [meneur.key]: "garin", [cible.key]: "odile" },
    seed: 9,
    status: "active",
    stage: 1,
    stageEndsWeek: 3,
    startedWeek: 1,
    endedWeek: null,
    questBlockId: "q",
    ...over,
  });

  it("aider qui la mène ou nuire à qui elle vise la sert ; l'inverse, non", () => {
    expect(intrigueServie([state()], [{ cle: "proteger", cibles: ["garin"] }])).toBe(9);
    expect(intrigueServie([state()], [{ cle: "voler", cibles: ["odile"] }])).toBe(9);
    expect(intrigueServie([state()], [{ cle: "aider", cibles: ["odile"] }, { cle: "menacer", cibles: ["garin"] }, { cle: "complimenter", cibles: ["garin"] }])).toBeNull();
  });
  it("jamais une intrigue que le personnage n'a pas touchée, ni une intrigue finie", () => {
    const geste = [{ cle: "aider", cibles: ["garin"] }];
    expect(intrigueServie([state({ questBlockId: undefined })], geste)).toBeNull();
    expect(intrigueServie([state({ status: "succeeded" })], geste)).toBeNull();
    expect(peutServir(geste)).toBe(true);
    expect(peutServir([{ cle: "complimenter" }])).toBe(false);
  });
  it("déjouée, ou qui la menait est mort", () => {
    expect(meneursDe(state())).toEqual(["garin"]);
    expect(estDejouee(state(), new Set())).toBe(false);
    expect(estDejouee(state(), new Set(["garin"]))).toBe(true);
    expect(estDejouee(state({ status: "thwarted" }), new Set())).toBe(true);
    expect(estDejouee(state({ status: "succeeded" }), new Set(["garin"]))).toBe(false);
  });
  it("la quête ne dit jamais qui mène l'affaire, pas même dans ses vérifications", () => {
    expect(JSON.stringify([questFromClue("Une lettre.", "Hornver", 9), questFromHelp("odile", "Odile", 9)])).not.toContain("garin");
  });
});
