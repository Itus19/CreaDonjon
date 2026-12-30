import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { ref } from "@/src/core/plume/fait";
import { dire, faitsRecueillis, recevoir, recueillir } from "./recueilDesFaits";

const evident = (nom: string) => dire({ sorte: "reussite_evidente", acteur: ref(nom, nom) });
const plusTard = () => new Promise((r) => setTimeout(r, 1));

describe("le recueil des faits d'un tour (V4-303)", () => {
  it("deux tours joués en même temps ne se mêlent pas, même à travers des attentes", async () => {
    const tour = (nom: string) =>
      recueillir(async () => {
        await plusTard();
        const phrases = await Promise.all([evident(nom), plusTard().then(() => evident(`${nom} bis`))]);
        return { phrases, noms: faitsRecueillis().map((f) => f.acteur?.nom) };
      });
    const [a, b] = await Promise.all([tour("Edran"), tour("Mabelle")]);
    expect(a).toEqual({ phrases: ["Réussite sans jet : action évidente pour Edran.", "Réussite sans jet : action évidente pour Edran bis."], noms: ["Edran", "Edran bis"] });
    expect(b.noms).toEqual(["Mabelle", "Mabelle bis"]);
  });

  it("les suites d'un tour ont leur propre recueil", async () => {
    await recueillir(async () => {
      evident("Edran");
      await recueillir(async () => expect(faitsRecueillis()).toEqual([]));
      expect(faitsRecueillis()).toHaveLength(1);
    });
  });

  it("hors d'un recueil, la phrase se dit et rien ne se garde", () => {
    expect(evident("Edran")).toContain("Edran");
    recevoir([{ id: "0", sorte: "sans_jet" }]);
    expect(faitsRecueillis()).toEqual([]);
  });
});
