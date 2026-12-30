import { describe, expect, it } from "vitest";
import { CLES_D_ECARTS, direLaFoi, direLesEcarts, ECARTS, foiDeLaPersonne, MOTIFS_DE_COURANT, nommerLeCourant, tirerLesEcarts, type EcartDef, type FoiDeVille } from "./courants";

const neutre = () => 0;

describe("les écarts d'un courant (V4-52)", () => {
  it("deux ou trois, jamais deux qui se contredisent, et jamais un que sa mère a déjà", () => {
    for (let s = 0; s < 400; s++) {
      const motif = MOTIFS_DE_COURANT[s % MOTIFS_DE_COURANT.length];
      const mere = tirerLesEcarts(s + 10_000, motif, neutre);
      const siens = tirerLesEcarts(s, motif, neutre, mere);
      expect([2, 3]).toContain(siens.length);
      expect(new Set([...siens, ...mere]).size).toBe(siens.length + mere.length);
      const cles = siens.map((k) => CLES_D_ECARTS[k]);
      for (const c of cles) expect(cles as string[]).not.toContain((ECARTS[c] as EcartDef).oppose);
    }
  });

  it("chaque contraire l'est dans les deux sens", () => {
    for (const c of CLES_D_ECARTS) {
      const oppose = (ECARTS[c] as EcartDef).oppose;
      if (oppose !== undefined) expect((ECARTS[oppose as keyof typeof ECARTS] as EcartDef).oppose).toBe(c);
    }
  });

  it("le motif et les mœurs du lieu pèsent : la guerre bénit les armes, une ville paisible les refuse", () => {
    const compte = (cle: string, motif: "guerre" | "crise", force: number) =>
      Array.from({ length: 500 }, (_, s) => tirerLesEcarts(s, motif, (a) => (a === "warlike" ? force : 0))).filter((e) => e.some((k) => CLES_D_ECARTS[k] === cle)).length;
    expect(compte("holy_war", "guerre", 0.8)).toBeGreaterThan(3 * compte("holy_war", "crise", -0.8));
    expect(compte("no_weapons", "crise", -0.8)).toBeGreaterThan(3 * compte("no_weapons", "guerre", 0.8));
  });
});

describe("le nom d'un courant", () => {
  it("dit son motif, élide, et n'est jamais pris deux fois", () => {
    expect(nommerLeCourant("guerre", "Hornver", true, new Set())).toBe("Rite d'Hornver");
    expect(nommerLeCourant("crise", "Pellemont", true, new Set())).toBe("Culte pénitent de Pellemont");
    expect(nommerLeCourant("moeurs", "Pellemont", false, new Set())).toBe("Vieux rite de Pellemont");
    const pris = new Set<string>();
    for (let k = 0; k < 8; k++) pris.add(nommerLeCourant("guerre", "Oslo", true, pris));
    expect(pris.size).toBe(8);
  });
});

describe("la foi au présent", () => {
  const foi = (id: string, share: number, status: FoiDeVille["status"], ways: string[] = []): FoiDeVille => ({ id, name: `Rite de ${id}`, family: "Ordre du Soleil", share, status, ways });

  it("se dit avec sa famille, et ses écarts en une phrase", () => {
    expect(direLaFoi(foi("Oran", 5, "first"))).toBe("Rite de Oran (Ordre du Soleil)");
    expect(direLaFoi({ name: "Ordre du Soleil", family: null })).toBe("Ordre du Soleil");
    expect(direLesEcarts(["bare_rite", "no_weapons"])).toBe("on y prie sans images ni ornements et on y refuse de porter les armes");
    expect(direLesEcarts([])).toBe("");
  });

  it("chaque personne a la sienne, la même à chaque visite, selon les parts de la ville", () => {
    const fois = [foi("a", 7, "first"), foi("b", 2, "hidden")];
    const tirees = Array.from({ length: 2_000 }, (_, s) => foiDeLaPersonne(s, fois)?.id ?? "aucune");
    expect(tirees).toEqual(Array.from({ length: 2_000 }, (_, s) => foiDeLaPersonne(s, fois)?.id ?? "aucune"));
    const part = (id: string) => tirees.filter((x) => x === id).length / tirees.length;
    expect(part("a")).toBeCloseTo(0.7, 1);
    expect(part("b")).toBeCloseTo(0.2, 1);
    expect(part("aucune")).toBeCloseTo(0.1, 1);
  });
});

it("direLesEcarts place le pronom devant le verbe", () => {
  for (const cle of CLES_D_ECARTS) expect(direLesEcarts([cle])).not.toMatch(/ y (?:ne |n'|se |s')/);
  expect(direLesEcarts(["old_words", "purity"])).toBe("on n'y change pas un mot des prières anciennes et on ne s'y mêle pas aux gens d'une autre foi");
});
