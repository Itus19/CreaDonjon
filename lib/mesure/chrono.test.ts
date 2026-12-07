import { afterEach, describe, expect, it, vi } from "vitest";
import { chronometre, mesureActive } from "./chrono";

describe("chronometre (V3.2-246)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sans CREADONJON_MESURE, n'écrit aucune ligne de mesure", () => {
    vi.stubEnv("CREADONJON_MESURE", "");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const marque = chronometre("tour");
    marque("avant le tour");
    marque("narration");
    expect(mesureActive()).toBe(false);
    expect(info).not.toHaveBeenCalled();
  });

  it("en production, n'écrit rien même avec CREADONJON_MESURE=1", () => {
    vi.stubEnv("CREADONJON_MESURE", "1");
    vi.stubEnv("NODE_ENV", "production");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    chronometre("tour")("avant le tour");
    expect(info).not.toHaveBeenCalled();
  });

  it("sous CREADONJON_MESURE=1, une ligne par étape : cadre, étape, départ, durée, rien d'autre", () => {
    vi.stubEnv("CREADONJON_MESURE", "1");
    vi.stubEnv("NODE_ENV", "development");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const marque = chronometre("tour");
    marque("classement");
    marque("narration");
    expect(info).toHaveBeenCalledTimes(2);
    const ligne = String(info.mock.calls[1][0]);
    expect(ligne.startsWith("[mesure] ")).toBe(true);
    const json = JSON.parse(ligne.slice(9)) as Record<string, unknown>;
    expect(Object.keys(json).sort()).toEqual(["cadre", "debut", "etape", "ms", "tour"]);
    expect(json.cadre).toBe("tour");
    expect(json.etape).toBe("narration");
    expect(typeof json.ms).toBe("number");
  });

  it("deux tours mesurés ne partagent pas leur numéro", () => {
    vi.stubEnv("CREADONJON_MESURE", "1");
    vi.stubEnv("NODE_ENV", "development");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    chronometre("tour")("a");
    chronometre("tour")("a");
    const n = info.mock.calls.map((c) => (JSON.parse(String(c[0]).slice(9)) as { tour: number }).tour);
    expect(n[0]).not.toBe(n[1]);
  });
});

describe("la route du tour ne mesure que par le chronomètre (V3.2-246)", () => {
  it("aucune ligne `[mesure]` écrite en dur hors de lib/mesure et measuredFetch", async () => {
    const { readFileSync } = await import("node:fs");
    const fichiers = [
      "app/api/solo/tour/route.ts",
      "app/api/solo/tour/encaisser/route.ts",
      "app/m/[worldSlug]/joueur/solo/page.tsx",
      "src/server/services/turnLoop.ts",
      "src/server/ai/soloNarration.ts",
      "src/server/ai/callAi.ts",
    ];
    for (const f of fichiers) {
      const source = readFileSync(f, "utf8");
      expect(source, f).not.toContain("[mesure]");
      expect(source, f).toContain('from "@/lib/mesure/chrono"');
    }
  });
});
