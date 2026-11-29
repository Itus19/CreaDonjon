import { describe, expect, it } from "vitest";
import { drawRedThread, openChapters, redThreadSourcesFromTimeline, redThreadStatus, toStoredRedThread, zStoredRedThread, RED_THREAD_CHAPTER_LEVELS, type RedThreadSource } from "./redThread";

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
    expect(out[1]!.source).toEqual({ kind: "ruler_death", year: 1150, stateId: "etat-a", rulerOrdinal: 4 });
  });

  it("le fil tiré s'enregistre tel quel", () => {
    const t = drawRedThread({ destiny: "chosen", seed: 3, sources: SOURCES, presentYear: 1200 })!;
    expect(zStoredRedThread.safeParse(toStoredRedThread(t, "history:war:980:etat-a+etat-b")).success).toBe(true);
  });
});
