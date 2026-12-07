import { describe, expect, it } from "vitest";
import type { Itineraire } from "./itineraire";
import { kmEnMer, prixDuPassage, prixEnCuivre, sommeEnMots } from "./mer";

const chemin = (troncons: { kind: "road" | "sea"; km: number }[]): Extract<Itineraire, { ok: true }> => ({
  ok: true,
  troncons: troncons.map((t, k) => ({ from: `s${k}`, to: `s${k + 1}`, kind: t.kind, km: t.km, terrain: t.kind === "sea" ? null : "grassland", rythme: t.kind === "sea" ? null : "normal", heures: 1 })),
  km: troncons.reduce((s, t) => s + t.km, 0),
  heuresDeMarche: 0,
  heuresDeMer: 0,
  heuresEcoulees: 0,
});

describe("le prix du passage (SRD 5.2.1 : 1 pa par mille)", () => {
  it("ne compte que la mer, au mille entamé", () => {
    const it = chemin([{ kind: "road", km: 30 }, { kind: "sea", km: 100 }]);
    expect(kmEnMer(it)).toBe(100);
    expect(prixDuPassage(it)).toBe(63); // 100 km = 62,15 milles
    expect(prixEnCuivre(63)).toBe(630);
  });

  it("rien à payer sans mer", () => {
    expect(prixDuPassage(chemin([{ kind: "road", km: 40 }]))).toBe(0);
  });

  it("dit la somme en or et en argent", () => {
    expect(sommeEnMots(63)).toBe("6 po 3 pa");
    expect(sommeEnMots(40)).toBe("4 po");
    expect(sommeEnMots(7)).toBe("7 pa");
  });
});
