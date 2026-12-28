import { describe, expect, it, vi } from "vitest";
import { jouerOuRendre, valeursDAvant } from "./paiementDActivation";

describe("jouerOuRendre (V4-166)", () => {
  it("rend ce qui a été payé quand la suite échoue avant tout effet, et relaie l'erreur", async () => {
    const rendre = vi.fn(async () => {});
    await expect(jouerOuRendre(async (p) => { p.paye(rendre); throw new Error("zone refusée"); })).rejects.toThrow("zone refusée");
    expect(rendre).toHaveBeenCalledOnce();
  });

  it("ne rend rien si un effet est déjà écrit, si rien n'est payé ou si tout va bien", async () => {
    const rendre = vi.fn(async () => {});
    await expect(jouerOuRendre(async (p) => { p.paye(rendre); p.joue(); throw new Error("tard"); })).rejects.toThrow("tard");
    await expect(jouerOuRendre(async () => { throw new Error("tôt"); })).rejects.toThrow("tôt");
    await expect(jouerOuRendre(async (p) => { p.paye(rendre); return 3; })).resolves.toBe(3);
    expect(rendre).not.toHaveBeenCalled();
  });

  it("garde l'erreur d'origine quand le remboursement échoue aussi", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(jouerOuRendre(async (p) => { p.paye(async () => { throw new Error("base coupée"); }); throw new Error("d'origine"); })).rejects.toThrow("d'origine");
    expect(journal).toHaveBeenCalledOnce();
    journal.mockRestore();
  });
});

describe("valeursDAvant", () => {
  it("ne reprend que les champs que le paiement a changés", () => {
    expect(valeursDAvant({ spell_slots_used: { "1": 1 }, resources: { focus: 2 }, xp: 3 }, { spell_slots_used: { "1": 2 } })).toEqual({ spell_slots_used: { "1": 1 } });
  });
});
