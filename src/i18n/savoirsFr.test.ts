import { describe, expect, it } from "vitest";
import { KEEPERS, SAVOIRS } from "@/src/core/worldgen/savoirs";
import { phraseDuSavoir } from "./savoirsFr";

describe("les savoirs en français (V4-343)", () => {
  it("chaque savoir se dit pour chaque détenteur, et un secret ne dit que qui le garde", () => {
    for (const s of SAVOIRS) for (const k of KEEPERS) expect(phraseDuSavoir(s, k)).toMatch(/^[A-ZÉÈ].+\.$/);
    expect(phraseDuSavoir("fine_metal", "guild_secret")).toBe("Beau métal : la guilde en garde le secret, et on ne l'apprend qu'en y étant reçu·e.");
  });
});
