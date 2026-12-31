import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** V6-18 (ADR 0224) : un lien passe par `components/shared/Lien`, qui ne précharge qu'au survol. */
describe("liens de l'application", () => {
  it("aucun écran n'importe le lien de Next directement", () => {
    const fautifs = ["app", "components"].flatMap((dossier) =>
      readdirSync(dossier, { recursive: true, encoding: "utf8" })
        .filter((f) => f.endsWith(".tsx"))
        .map((f) => join(dossier, f))
        .filter((f) => !f.endsWith(join("shared", "Lien.tsx")) && /^import Link\b[^;]*from "next\/link";/m.test(readFileSync(f, "utf8")))
    );
    expect(fautifs).toEqual([]);
  });
});
