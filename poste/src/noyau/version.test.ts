import { describe, expect, it } from "vitest";
import { changeLApp, dernierePubliee, versionSuivante } from "./version";

describe("choisir la version à publier (ADR 0196)", () => {
  it("trouve la plus haute étiquette par ses nombres, et ignore les autres", () => {
    expect(dernierePubliee(["v0.2.9", "v0.2.10", "v0.1.30", "0.9.0", "v1.0.0-essai", "autre"])).toBe("v0.2.10");
    expect(dernierePubliee([])).toBeNull();
  });

  it("part du numéro du paquet, puis monte de un à chaque publication", () => {
    expect(versionSuivante(null, "0.2.0")).toBe("0.2.0");
    expect(versionSuivante("v0.2.0", "0.2.0")).toBe("0.2.1");
    expect(versionSuivante("v0.2.9", "0.2.0")).toBe("0.2.10");
  });

  it("suit le paquet quand son numéro a été monté à la main", () => {
    expect(versionSuivante("v0.2.9", "0.3.0")).toBe("0.3.0");
    expect(() => versionSuivante(null, "bientôt")).toThrow();
  });

  it("ne publie rien pour de la documentation ou des tests", () => {
    expect(changeLApp(["docs/adr/0196-x.md", "README.md", ".github/workflows/installateur.yml", "src/core/a.test.ts"])).toBe(false);
    expect(changeLApp(["docs/a.md", "src/core/a.ts"])).toBe(true);
    expect(changeLApp(["supabase/migrations/1_a.sql"])).toBe(true);
    expect(changeLApp([])).toBe(false);
  });
});
