import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * V4-249 (ADR 0192) — le cliquet des zones qui défilent. Un `overflow-y-auto`
 * nu coupe le contour du survol et colle l'ascenseur au contenu : une zone
 * porte `.zone-defilante` (`app/globals.css`). Le compte ne peut que baisser ;
 * chaque ticket V4-250 à 257 abaisse le plafond dans le même commit.
 */
const PLAFOND = 23;

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return nom.endsWith(".tsx") && !nom.endsWith(".test.tsx") ? [chemin] : [];
  });
}

/** Un menu flottant (`shadow-2xl`) a des lignes qui vont d'un bord à l'autre, sans contour au survol : il ne compte pas. Nue : ni la classe commune, ni 8 px de marge à elle (`p-2` et plus), qui suffisent au contour comme à l'ascenseur. */
const estNue = (ligne: string) =>
  /(?<![\w-])overflow-(y-)?(auto|scroll)(?![\w-])/.test(ligne) &&
  !/^\s*(\*|\/\/|\{\/\*)/.test(ligne) &&
  !/zone-defilante|no-scrollbar|shadow-2xl|(?<![\w-])px?-([2-9]|\d\d)(?![\w-])/.test(ligne);

it("ne compte pas plus de zones qui défilent sans marge", () => {
  const nues = [...fichiers("components"), ...fichiers("app")].flatMap((f) =>
    readFileSync(f, "utf8").split("\n").filter(estNue).map(() => f)
  );
  expect(nues.length, "Une zone qui défile porte `.zone-defilante` (ADR 0192)").toBeLessThanOrEqual(PLAFOND);
});
