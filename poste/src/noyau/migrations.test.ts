import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { comparer, sqlDesMigrations } from "./migrations";

const A = "20260101000000_a.sql";
const B = "20260102000000_b.sql";
const C = "20260103000000_c.sql";

describe("les migrations de la base du poste", () => {
  it("passe ce qui manque, dans l'ordre, même arrivé en retard", () => {
    expect(comparer([C, A, B], [A, B, C])).toEqual({ etat: "a-jour" });
    expect(comparer([C, A, B], [])).toEqual({ etat: "en-retard", manquantes: [A, B, C] });
    expect(comparer([A, B, C], [A, C])).toEqual({ etat: "en-retard", manquantes: [B] });
  });

  it("n'ouvre pas une base plus récente que l'app, même s'il lui manque aussi quelque chose", () => {
    expect(comparer([A, B], [A, C])).toEqual({ etat: "base-plus-recente", inconnues: [C] });
  });

  it("refuse un nom de fichier qui pourrait porter du SQL", () => {
    expect(() => sqlDesMigrations([{ nom: "x'); drop table y; --.sql", sql: "" }])).toThrow();
  });

  it("accepte le nom de toutes les migrations du dépôt", () => {
    const noms = readdirSync(join(__dirname, "../../../supabase/migrations")).filter((f) => f.endsWith(".sql"));
    expect(noms.length).toBeGreaterThan(200);
    expect(() => sqlDesMigrations(noms.map((nom) => ({ nom, sql: "" })))).not.toThrow();
  });
});
