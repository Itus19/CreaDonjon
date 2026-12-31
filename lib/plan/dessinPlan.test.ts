import { describe, expect, it } from "vitest";
import { SPACE_TEMPLATES } from "@/src/core/worldgen/spaceTemplates";
import { aSonDessin, genreDe, retenir, type VueDuPlanRecue } from "./dessinPlan";

const glyph = { char: "o", ink: "#a0703c", ground: "#2b1d12" };
const vue = (cle: string, cells: number[], meubles: string[], gens: string[] = []): VueDuPlanRecue => ({
  cle,
  piece: null,
  width: 9,
  depth: 6,
  cols: 6,
  rows: 4,
  cell: 1.5,
  cells,
  light: cells.map(() => 2),
  exits: [{ side: "south", at: 1.5, width: 1.5, outside: true }],
  furniture: meubles.map((id) => ({ id, landmark: id, x: 0, y: 0, w: 1, d: 1, glyph })),
  people: gens.map((id) => ({ id, name: id, kind: "present" as const, x: 1, y: 1 })),
  exposure: "indoor",
});

describe("le souvenir du plan (V3.2-140)", () => {
  it("garde les cases et les meubles déjà vus dans la même pièce", () => {
    const a = retenir(null, vue("auberge/@lieu", [0, 1], ["un tonneau-1"], ["bertrand"]));
    const b = retenir(a, vue("auberge/@lieu", [5], ["une table-1"]));
    expect([...b.cells].sort((x, y) => x - y)).toEqual([0, 1, 5]);
    expect([...b.furniture.keys()].sort()).toEqual(["un tonneau-1", "une table-1"]);
    expect(b.exits).toHaveLength(1);
  });

  it("ne garde personne : le souvenir n'a pas d'occupants", () => {
    const a = retenir(null, vue("auberge/@lieu", [0], [], ["bertrand"]));
    expect(JSON.stringify([...a.cells, ...a.furniture.values(), ...a.exits])).not.toContain("bertrand");
  });

  it("repart de zéro dans une autre pièce", () => {
    const a = retenir(null, vue("auberge/@lieu", [0, 1], ["un tonneau-1"]));
    const b = retenir(a, vue("auberge/cuisine", [3], []));
    expect([...b.cells]).toEqual([3]);
    expect(b.furniture.size).toBe(0);
  });
});

describe("le dessin d'un meuble ou son caractère", () => {
  it("lit le genre sous l'article", () => {
    expect(genreDe("une table de travail")).toBe("table de travail");
    expect(genreDe("l'âtre")).toBe("âtre");
    expect(genreDe("Le comptoir")).toBe("comptoir");
  });

  it("chaque meuble des gabarits a un dessin ou un caractère non vide", () => {
    for (const t of SPACE_TEMPLATES) {
      for (const f of t.furniture) {
        expect(aSonDessin(f.landmark) || (f.glyph?.char ?? "").length > 0, `${t.key} : ${f.landmark}`).toBe(true);
      }
    }
  });

  it("un genre inconnu n'a pas de dessin : il passe par son caractère", () => {
    expect(aSonDessin("un autel des morts")).toBe(false);
  });
});
