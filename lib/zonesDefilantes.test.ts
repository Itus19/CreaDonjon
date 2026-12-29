import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * V4-248 (ADR 0192) — le cliquet des zones qui défilent. Un `overflow-y-auto`
 * nu coupe le contour du survol et colle l'ascenseur au contenu : une zone
 * porte `.zone-defilante` (`app/globals.css`). Le compte ne peut que baisser ;
 * chaque ticket V4-249 à 256 abaisse le plafond dans le même commit.
 */
const PLAFOND = 94;

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return nom.endsWith(".tsx") && !nom.endsWith(".test.tsx") ? [chemin] : [];
  });
}

it("ne compte pas plus de zones qui défilent sans `.zone-defilante`", () => {
  const nues = [...fichiers("components"), ...fichiers("app")].flatMap((f) =>
    Array.from(readFileSync(f, "utf8").matchAll(/(?<![\w-])overflow-(y-)?(auto|scroll)(?![\w-])/g), () => f)
  );
  expect(nues.length, "Une zone qui défile porte `.zone-defilante` (ADR 0192)").toBeLessThanOrEqual(PLAFOND);
});
