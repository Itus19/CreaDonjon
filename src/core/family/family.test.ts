import { describe, expect, it } from "vitest";
import { AGE_ADULTE, ECART_PARENT_ENFANT_MIN } from "./ages";
import { ancreDOrigine, creerCalculFamilial, familleDe, kinId, nomDuProche, parseKinId, type Foyer } from "./family";

const GRAINE = 424242;
const CTX = { population: 3000 };

const ids = (f: Foyer, lien?: string) => f.proches.filter((p) => !lien || p.lien === lien).map((p) => p.id);

describe("V4-238 — l'identifiant d'un membre calculé", () => {
  it("se lit et se relit, même quand l'ancre contient des deux-points", () => {
    const id = kinId("notable:ville-1:3", "sibling", 2);
    expect(id).toBe("kin:notable:ville-1:3:sibling:2");
    expect(parseKinId(id)).toEqual({ ancre: "notable:ville-1:3", lien: "sibling", rang: 2 });
    expect(parseKinId("notable:ville-1:3")).toBeNull();
    expect(parseKinId("kin:x:hidden_child:0")).toBeNull();
  });
});

describe("V4-238 — familleDe", () => {
  it("rend la même famille à chaque calcul (graine du monde, ancre)", () => {
    const a = familleDe(GRAINE, "personne-a", CTX);
    const b = familleDe(GRAINE, "personne-a", CTX);
    expect(a).toEqual(b);
    // Une autre ancre, une autre famille.
    expect(familleDe(GRAINE, "personne-b", CTX)).not.toEqual(a);
  });

  it("n'a aucun parent plus jeune que son enfant, ni plus jeune que l'âge adulte de plus", () => {
    for (let i = 0; i < 400; i++) {
      const f = familleDe(GRAINE, `p-${i}`, CTX);
      for (const p of f.proches) {
        if (p.age === null) continue;
        if (p.lien === "parent") expect(p.age - f.age).toBeGreaterThanOrEqual(ECART_PARENT_ENFANT_MIN);
        if (p.lien === "child") expect(f.age - p.age).toBeGreaterThanOrEqual(ECART_PARENT_ENFANT_MIN);
        if (p.lien === "sibling") {
          for (const par of f.proches.filter((q) => q.lien === "parent" && q.age !== null)) expect(par.age! - p.age).toBeGreaterThanOrEqual(ECART_PARENT_ENFANT_MIN);
        }
        // Aucune union avant l'âge adulte (bornes de V4-49).
        if (p.lien === "spouse") {
          expect(p.age).toBeGreaterThanOrEqual(AGE_ADULTE);
          expect(f.age).toBeGreaterThanOrEqual(AGE_ADULTE);
        }
      }
      expect(ids(f, "parent").length).toBeLessThanOrEqual(2);
      expect(ids(f, "sibling").length).toBeLessThanOrEqual(5);
      expect(ids(f, "child").length).toBeLessThanOrEqual(6);
      expect(ids(f, "spouse").length).toBeLessThanOrEqual(1);
    }
  });

  it("tire le nombre d'enfants de la démographie : un hameau a de plus grandes fratries qu'une grande ville", () => {
    const moyenne = (population: number) => {
      let n = 0;
      for (let i = 0; i < 600; i++) n += ids(familleDe(GRAINE, `d-${i}`, { population }), "sibling").length;
      return n / 600;
    };
    expect(moyenne(300)).toBeGreaterThan(moyenne(50_000));
  });

  it("donne l'âge connu de l'ancre", () => {
    const f = familleDe(GRAINE, "vieux", { ...CTX, ages: new Map([["vieux", 70]]) });
    expect(f.age).toBe(70);
    expect(f.proches.filter((p) => p.lien === "parent").every((p) => p.age! >= 70 + ECART_PARENT_ENFANT_MIN)).toBe(true);
  });

  it("deux membres d'une même fratrie calculés séparément se reconnaissent l'un l'autre", () => {
    let vu = 0;
    for (let i = 0; i < 50 && vu < 5; i++) {
      const ancre = `fr-${i}`;
      const f = familleDe(GRAINE, ancre, CTX);
      const freres = ids(f, "sibling");
      if (freres.length < 2) continue;
      vu++;
      const [x, y] = freres as [string, string];
      const fx = familleDe(GRAINE, x, CTX);
      const fy = familleDe(GRAINE, y, CTX);
      expect(ids(fx, "sibling")).toContain(ancre);
      expect(ids(fx, "sibling")).toContain(y);
      expect(ids(fy, "sibling")).toContain(x);
      // Mêmes parents, vus de chacun.
      expect(ids(fx, "parent").sort()).toEqual(ids(f, "parent").sort());
      expect(ids(fy, "parent").sort()).toEqual(ids(f, "parent").sort());
    }
    expect(vu).toBe(5);
  });

  it("un enfant voit ses parents et sa fratrie ; un parent voit ses enfants et l'autre parent", () => {
    let vu = 0;
    for (let i = 0; i < 200 && vu < 3; i++) {
      const ancre = `en-${i}`;
      const f = familleDe(GRAINE, ancre, CTX);
      const enfants = ids(f, "child");
      const conjoint = ids(f, "spouse")[0];
      const parents = ids(f, "parent");
      if (enfants.length < 2 || !conjoint || parents.length < 2) continue;
      vu++;
      const e = familleDe(GRAINE, enfants[0]!, CTX);
      expect(ids(e, "parent").sort()).toEqual([ancre, conjoint].sort());
      expect(ids(e, "sibling")).toEqual(expect.arrayContaining(enfants.slice(1)));
      const c = familleDe(GRAINE, conjoint, CTX);
      expect(ids(c, "spouse")).toEqual([ancre]);
      expect(ids(c, "child").sort()).toEqual([...enfants].sort());
      const p = familleDe(GRAINE, parents[0]!, CTX);
      expect(ids(p, "spouse")).toEqual([parents[1]]);
      expect(ids(p, "child")).toContain(ancre);
    }
    expect(vu).toBe(3);
  });

  it("reste sous 0,1 ms par foyer", () => {
    const calc = creerCalculFamilial(GRAINE, CTX);
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) calc.familleDe(`perf-${i}`);
    expect((performance.now() - t0) / 2000).toBeLessThan(0.1);
  });
});

describe("V4-238 — le wiki l'emporte", () => {
  it("un conjoint écrit remplace le conjoint calculé", () => {
    let i = 0;
    let f = familleDe(GRAINE, `w-${i}`, CTX);
    while (ids(f, "spouse").length === 0) f = familleDe(GRAINE, `w-${++i}`, CTX);
    const ancre = `w-${i}`;
    const g = familleDe(GRAINE, ancre, { ...CTX, relations: [{ from: "epouse-ecrite", type: "married_to", to: ancre }] });
    expect(ids(g, "spouse")).toEqual(["epouse-ecrite"]);
    // Le reste du foyer ne bouge pas.
    expect(ids(g, "parent")).toEqual(ids(f, "parent"));
    expect(ids(g, "child")).toEqual(ids(f, "child"));
  });

  it("des enfants écrits s'ajoutent sans doublon jusqu'au nombre tiré", () => {
    let i = 0;
    let f = familleDe(GRAINE, `c-${i}`, CTX);
    while (ids(f, "child").length < 3) f = familleDe(GRAINE, `c-${++i}`, CTX);
    const ancre = `c-${i}`;
    const n = ids(f, "child").length;
    const g = familleDe(GRAINE, ancre, { ...CTX, relations: [{ from: ancre, type: "parent_of", to: "enfant-ecrit" }] });
    expect(ids(g, "child")).toHaveLength(n);
    expect(ids(g, "child")).toContain("enfant-ecrit");
    // Plus d'enfants écrits que de tirés : tous restent.
    const beaucoup = Array.from({ length: n + 2 }, (_, k) => ({ from: ancre, type: "parent_of", to: `e${k}` }));
    expect(ids(familleDe(GRAINE, ancre, { ...CTX, relations: beaucoup }), "child").sort()).toEqual(beaucoup.map((r) => r.to).sort());
  });

  it("deux parents écrits remplacent les deux parents calculés", () => {
    const g = familleDe(GRAINE, "orph", { ...CTX, relations: [{ from: "pere", type: "parent_of", to: "orph" }, { from: "orph", type: "adopted_by", to: "mere" }] });
    expect(ids(g, "parent").sort()).toEqual(["mere", "pere"]);
  });

  it("une personne morte au wiki garde sa famille, et un proche mort au wiki est mort", () => {
    const f = familleDe(GRAINE, "defunt", CTX);
    const g = familleDe(GRAINE, "defunt", { ...CTX, morts: new Set(["defunt"]) });
    expect(ids(g)).toEqual(ids(f));
    const h = familleDe(GRAINE, "x", { ...CTX, relations: [{ from: "x", type: "sibling_of", to: "frere-mort" }], morts: new Set(["frere-mort"]) });
    expect(h.proches.find((p) => p.id === "frere-mort")?.vivant).toBe(false);
  });

  it("matérialiser un frère ne change pas le reste du foyer", () => {
    let i = 0;
    let f = familleDe(GRAINE, `m-${i}`, CTX);
    while (ids(f, "sibling").length < 2) f = familleDe(GRAINE, `m-${++i}`, CTX);
    const ancre = `m-${i}`;
    const frere = ids(f, "sibling")[0]!;
    const pages = new Map([[frere, "page-du-frere"]]);
    const g = familleDe(GRAINE, ancre, { ...CTX, pages, relations: [{ from: ancre, type: "sibling_of", to: "page-du-frere" }] });
    expect(ids(g)).toEqual(ids(f).map((x) => (x === frere ? "page-du-frere" : x)));
    // Et le frère devenu page a toujours la même famille.
    const vu = familleDe(GRAINE, "page-du-frere", { ...CTX, pages, relations: [{ from: ancre, type: "sibling_of", to: "page-du-frere" }] });
    expect(ids(vu, "sibling")).toContain(ancre);
    expect(ids(vu, "parent").sort()).toEqual(ids(f, "parent").sort());
  });
});

describe("V4-238 — ancreDOrigine", () => {
  it("un membre calculé part de son ancre ; deux frères écrits partent du plus petit identifiant", () => {
    expect(ancreDOrigine("kin:a:sibling:0", [])).toBe("a");
    expect(ancreDOrigine("b", [{ from: "b", type: "sibling_of", to: "a" }, { from: "c", type: "sibling_of", to: "b" }])).toBe("a");
    expect(ancreDOrigine("solo", [])).toBe("solo");
    // Une page matérialisée garde son ancre.
    expect(ancreDOrigine("page", [], new Map([["kin:z:child:1", "page"]]))).toBe("z");
  });

  it("deux frères écrits à la main ont les mêmes parents calculés", () => {
    const relations = [{ from: "b", type: "sibling_of", to: "a" }];
    const fa = familleDe(GRAINE, "a", { ...CTX, relations });
    const fb = familleDe(GRAINE, "b", { ...CTX, relations });
    expect(ids(fb, "parent").sort()).toEqual(ids(fa, "parent").sort());
    expect(ids(fb, "sibling")).toContain("a");
  });
});

describe("V4-238 — les secrets de famille", () => {
  it("sont rares : environ un foyer sur vingt", () => {
    let n = 0;
    for (let i = 0; i < 2000; i++) if (familleDe(GRAINE, `s-${i}`, CTX).secrets.length > 0) n++;
    expect(n / 2000).toBeGreaterThan(0.025);
    expect(n / 2000).toBeLessThan(0.08);
  });

  it("un enfant caché n'est pas dans le foyer qu'on voit", () => {
    for (let i = 0; i < 3000; i++) {
      const f = familleDe(GRAINE, `h-${i}`, CTX);
      for (const s of f.secrets) if (s.kind === "enfant_hors_union") expect(ids(f)).not.toContain(s.enfantId);
    }
  });
});

describe("V4-238 — le nom d'un proche", () => {
  it("prend le prénom tiré et le nom de famille de l'ancre", () => {
    expect(nomDuProche("Aldric Fenwe", "Mira Valois")).toBe("Aldric Valois");
    // Une ancre sans nom de famille (un libellé de notable) : le nom tiré reste.
    expect(nomDuProche("Aldric Fenwe", "noble, d'âge mûr")).toBe("Aldric Fenwe");
    expect(nomDuProche("Aldric", "Mira")).toBe("Aldric");
  });
});
