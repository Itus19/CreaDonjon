import { describe, expect, it } from "vitest";
import { nomDuMonde, nomsDeLEspece, type LangueDeNommage } from "./nomDuMonde";
import { PLANTS } from "./catalogue";

const LANGUE: LangueDeNommage = { key: "essai", debuts: ["bri", "dor", "mel", "sar", "ouv", "tan"], milieux: ["a", "é", "ou"], fins: ["belle", "gne", "lune", "rée", "vine", "sson"] };
const CLES = PLANTS.slice(0, 40).map((p) => p.key);

describe("V4-76 — le nom qu'un monde donne à une espèce", () => {
  it("est toujours le même dans un monde, et change d'un monde à l'autre", () => {
    const noms = (graine: number) => CLES.map((k) => nomDuMonde(graine, k, LANGUE));
    expect(noms(1)).toEqual(noms(1));
    const differents = noms(1).filter((n, i) => n !== noms(2)[i]).length;
    expect(differents).toBeGreaterThan(CLES.length * 0.8);
    expect(nomDuMonde(1, "urtica_dioica", LANGUE)).not.toBe(nomDuMonde(2, "urtica_dioica", LANGUE));
  });

  it("garde toujours le rappel de l'espèce réelle", () => {
    const p = { graine: 1, espece: "urtica_dioica", nomReel: "Ortie" };
    const monde = nomsDeLEspece({ ...p, langue: LANGUE, reglage: "world" });
    expect(monde.nom).not.toBe("Ortie");
    expect(monde.dansNotreMonde).toBe("Ortie");
    expect(nomsDeLEspece({ ...p, langue: LANGUE, reglage: "real" })).toEqual({ nom: "Ortie", dansNotreMonde: "Ortie" });
  });

  it("sans langue de nommage (V4-37), donne le vrai nom", () => {
    expect(nomDuMonde(1, "urtica_dioica", null)).toBeNull();
    expect(nomsDeLEspece({ graine: 1, espece: "urtica_dioica", nomReel: "Ortie", langue: null, reglage: "world" }).nom).toBe("Ortie");
  });
});
