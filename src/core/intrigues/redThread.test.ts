import { describe, expect, it } from "vitest";
import { castChapter, chapterBand, hasChaptersLeft, prophecyFacts, PROPHECY_FACET, chapterStakes, drawRedThread, nextChapter, openChapters, redThreadSourcesFromTimeline, redThreadStatus, templateSeverity, toStoredRedThread, zStoredRedThread, RED_THREAD_CHAPTER_LEVELS, type RedThreadSource } from "./redThread";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { VIVIER_ESSAI } from "./vivierEssai";
import type { CastPool } from "./casting";

const SOURCES: RedThreadSource[] = [
  { kind: "war", year: 980, endYear: 985, sides: [["etat-a"], ["etat-b"]], name: null },
  { kind: "war", year: 1190, endYear: null, sides: [["etat-b"], ["etat-c"]], name: "La guerre des Gués" },
  { kind: "ruler_death", year: 1150, stateId: "etat-a", rulerOrdinal: 4 },
];

describe("drawRedThread", () => {
  it("même graine, même fil rouge", () => {
    const a = drawRedThread({ destiny: "heroic", seed: 42, sources: SOURCES, presentYear: 1200 });
    const b = drawRedThread({ destiny: "heroic", seed: 42, sources: SOURCES, presentYear: 1200 });
    expect(a).not.toBeNull();
    expect(a).toEqual(b);
  });

  it("en destinée remarquable ou anonyme, aucun fil rouge", () => {
    expect(drawRedThread({ destiny: "notable", seed: 42, sources: SOURCES, presentYear: 1200 })).toBeNull();
    expect(drawRedThread({ destiny: "anonymous", seed: 42, sources: SOURCES, presentYear: 1200 })).toBeNull();
  });

  it("une chronique vide ne donne aucun fil rouge : rien n'est inventé", () => {
    expect(drawRedThread({ destiny: "chosen", seed: 42, sources: [], presentYear: 1200 })).toBeNull();
  });

  it("l'origine vient de la chronique et colle à sa source", () => {
    for (let seed = 0; seed < 50; seed++) {
      const t = drawRedThread({ destiny: "heroic", seed, sources: SOURCES, presentYear: 1200 })!;
      const source = SOURCES[t.sourceIndex]!;
      if (t.origin === "lineage") expect(source.kind).toBe("ruler_death");
      else expect(source.kind).toBe("war");
      if (t.origin === "unfinished_war") expect(source.kind === "war" && (source.endYear === null || 1200 - source.endYear <= 60)).toBe(true);
      if (t.origin === "ancient_enemy") expect(1200 - source.year).toBeGreaterThanOrEqual(100);
    }
  });

  it("élu·e porte une prophétie, héroïque non ; des chapitres aux niveaux fixés", () => {
    const h = drawRedThread({ destiny: "heroic", seed: 7, sources: SOURCES, presentYear: 1200 })!;
    const c = drawRedThread({ destiny: "chosen", seed: 7, sources: SOURCES, presentYear: 1200 })!;
    expect(h.prophecy).toBe(false);
    expect(c.prophecy).toBe(true);
    expect(h.chapters.map((ch) => ch.level)).toEqual([...RED_THREAD_CHAPTER_LEVELS]);
  });
});

describe("openChapters", () => {
  it("les chapitres s'ouvrent avec les niveaux du personnage", () => {
    const t = drawRedThread({ destiny: "heroic", seed: 7, sources: SOURCES, presentYear: 1200 })!;
    expect(openChapters(t, 1)).toBe(1);
    expect(openChapters(t, 3)).toBe(1);
    expect(openChapters(t, 4)).toBe(2);
    expect(openChapters(t, 20)).toBe(RED_THREAD_CHAPTER_LEVELS.length);
  });
});

describe("redThreadStatus", () => {
  // Le fil rouge stocké n'est jamais modifié : seul son statut se lit depuis la destinée du moment.
  it("passer en anonyme en cours de partie met le fil rouge en sommeil sans l'effacer", () => {
    expect(redThreadStatus("anonymous")).toBe("dormant");
    expect(redThreadStatus("notable")).toBe("dormant");
    expect(redThreadStatus("heroic")).toBe("active");
    expect(redThreadStatus("chosen")).toBe("active");
  });
});

describe("redThreadSourcesFromTimeline", () => {
  it("lit les guerres et les fins de règne écrites par la chronique, et rien d'autre", () => {
    const out = redThreadSourcesFromTimeline([
      { id: "history:war:980:etat-a+etat-b", date: { year: 980, end: { year: 985 } } },
      { id: "history:ruler_death:etat-a:4", date: { year: 1150, end: null } },
      { id: "history:founding:ville", date: { year: 900, end: null } },
      { id: "custom-1", date: { year: 1199, end: null } },
    ]);
    expect(out.map((o) => o.id)).toEqual(["history:war:980:etat-a+etat-b", "history:ruler_death:etat-a:4"]);
    expect(out[0]!.source).toEqual({ kind: "war", year: 980, endYear: 985, sides: [["etat-a", "etat-b"]], name: null });
    expect(out[0]!.title).toBeNull();
    expect(out[1]!.source).toEqual({ kind: "ruler_death", year: 1150, stateId: "etat-a", rulerOrdinal: 4 });
  });

  it("le fil tiré s'enregistre tel quel", () => {
    const t = drawRedThread({ destiny: "chosen", seed: 3, sources: SOURCES, presentYear: 1200 })!;
    expect(zStoredRedThread.safeParse(toStoredRedThread(t, "history:war:980:etat-a+etat-b")).success).toBe(true);
  });
});

describe("prophecyFacts", () => {
  it("un fait vrai par PNJ, sur la facette de la prophétie, qui cite la source", () => {
    const facts = prophecyFacts(["a", "b"], "La guerre des Gués");
    expect(facts).toHaveLength(2);
    expect(facts[0]).toMatchObject({ knowerId: "a", facet: PROPHECY_FACET, isTrue: true, source: "told", toldById: null });
    expect(facts[0]!.claim).toContain("La guerre des Gués");
    expect(PROPHECY_FACET).toMatch(/^[a-z_]{1,24}$/);
  });
});

describe("les chapitres du fil rouge", () => {
  const POOL: CastPool = { ...VIVIER_ESSAI, people: [...VIVIER_ESSAI.people, { id: "pj", siteId: VIVIER_ESSAI.siteId, motive: null, archetype: null, poles: {}, isPlayer: true }] };
  const THREAD = { seed: 99, chapters: RED_THREAD_CHAPTER_LEVELS.map((level) => ({ level })) };

  it("V3.2-144 — tant qu'il reste un chapitre, une arrivée le cherche", () => {
    expect(hasChaptersLeft({ ...THREAD })).toBe(true);
    expect(hasChaptersLeft({ ...THREAD, chaptersOpened: 5 })).toBe(false);
    expect(hasChaptersLeft(undefined)).toBe(false);
  });

  it("le prochain chapitre s'ouvre avec le niveau, un à la fois", () => {
    expect(nextChapter({ ...THREAD }, 1)).toBe(0);
    expect(nextChapter({ ...THREAD, chaptersOpened: 1 }, 3)).toBeNull();
    expect(nextChapter({ ...THREAD, chaptersOpened: 1 }, 4)).toBe(1);
    expect(nextChapter({ ...THREAD, chaptersOpened: 5 }, 20)).toBeNull();
  });

  it("les enjeux montent : bande légère au début, lourde à la fin ; quête sérieuse puis grande", () => {
    expect([0, 1, 2, 3, 4].map((c) => chapterBand(c, 5))).toEqual([0, 0, 1, 2, 2]);
    expect(chapterStakes(0, 5)).toBe("serieux");
    expect(chapterStakes(4, 5)).toBe("grand");
    const dette = INTRIGUE_TEMPLATES.find((t) => t.key === "dette_impayee")!;
    const disparition = INTRIGUE_TEMPLATES.find((t) => t.key === "disparition")!;
    expect(templateSeverity(disparition)).toBeGreaterThan(templateSeverity(dette));
  });

  it("même graine, même chapitre ; le personnage y tient un rôle", () => {
    const a = castChapter({ thread: THREAD, chapter: 0, templates: INTRIGUE_TEMPLATES, pool: POOL, playerId: "pj" });
    const b = castChapter({ thread: THREAD, chapter: 0, templates: INTRIGUE_TEMPLATES, pool: POOL, playerId: "pj" });
    expect(a).not.toBeNull();
    expect(a).toEqual(b);
    expect(Object.values(a!.roles)).toContain("pj");
  });

  it("l'ennemi du fil mène le chapitre quand il vit dans la ville", () => {
    const first = castChapter({ thread: THREAD, chapter: 0, templates: INTRIGUE_TEMPLATES, pool: POOL, playerId: "pj" })!;
    const template = INTRIGUE_TEMPLATES.find((t) => t.key === first.templateKey)!;
    const enemyId = first.roles[template.roles[0]!.key]!;
    for (const chapter of [1, 2, 3, 4]) {
      const next = castChapter({ thread: { ...THREAD, enemyId }, chapter, templates: INTRIGUE_TEMPLATES, pool: POOL, playerId: "pj" });
      if (!next) continue;
      const t = INTRIGUE_TEMPLATES.find((x) => x.key === next.templateKey)!;
      expect(next.roles[t.roles[0]!.key]).toBe(enemyId);
    }
  });

  it("sans le personnage dans le vivier, aucun chapitre", () => {
    expect(castChapter({ thread: THREAD, chapter: 0, templates: INTRIGUE_TEMPLATES, pool: VIVIER_ESSAI, playerId: "pj" })).toBeNull();
  });

  it("le fil enregistré garde le titre de sa source, l'ennemi et les chapitres ouverts", () => {
    const t = drawRedThread({ destiny: "heroic", seed: 3, sources: SOURCES, presentYear: 1200 })!;
    const stored = { ...toStoredRedThread(t, "history:war:980:etat-a+etat-b", "La guerre des Gués"), enemyId: "baron_aldric", chaptersOpened: 2 };
    expect(zStoredRedThread.parse(stored)).toEqual(stored);
  });
});
