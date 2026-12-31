import { describe, expect, it } from "vitest";
import { denreeEnGros } from "./negoce";
import { priceCp } from "../rules/priceList";
import { MATIERES, seTransmute, transmuter } from "./transmuter";

describe("changer une matière en une autre (V5-41)", () => {
  it("dix lots de planches donnent trois lots de fer, treize de fer un d'argent", () => {
    expect(transmuter({ de: "planches", vers: "fer", livres: 1000, enSac: 10 })).toEqual({ pris: 10, faits: 3 });
    expect(transmuter({ de: "fer", vers: "argent", livres: 650, enSac: 13 })).toEqual({ pris: 13, faits: 1 });
  });

  it("la valeur de base ne monte jamais, et l'on ne prend que ce qu'il faut", () => {
    for (const de of MATIERES) {
      for (const vers of MATIERES) {
        const r = transmuter({ de, vers, livres: 10_000, enSac: 40 });
        if (!r) continue;
        const v = (cle: string) => priceCp(denreeEnGros(cle)!.prix);
        expect(r.faits * v(vers)).toBeLessThanOrEqual(r.pris * v(de));
        expect(r.pris).toBeLessThanOrEqual(40);
      }
    }
  });

  it("refuse la drogue, la même matière, l'inconnue, et le sac trop léger", () => {
    const drogue = "opium";
    expect(MATIERES).not.toContain(drogue);
    expect(seTransmute({ de: "fer", vers: "fer" })).toBe(false);
    expect(seTransmute({ de: "fer", vers: "nimporte" })).toBe(false);
    expect(transmuter({ de: "ble", vers: "argent", livres: 50, enSac: 1 })).toBeNull();
    expect(transmuter({ de: "planches", vers: "fer", livres: 1000, enSac: 0 })).toBeNull();
  });
});
