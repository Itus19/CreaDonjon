import { describe, expect, it } from "vitest";
import { drawRedThread, openChapters, redThreadStatus, RED_THREAD_CHAPTER_LEVELS, type RedThreadSource } from "./redThread";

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
