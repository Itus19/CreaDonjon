import { describe, expect, it } from "vitest";
import { rangerLesFamiliers, eclaireurDemande, faitDEclaireur, formeDemandee, pieceVisee, suiveursAvecFamilier, typeDemande } from "./familier";

describe("Appel de familier (V3.2-220)", () => {
  it("lit la forme dans la phrase, chouette par défaut", () => {
    expect(formeDemandee("je lance Appel de familier, un corbeau").key).toBe("raven");
    expect(formeDemandee("j'appelle un familier en forme d'araignée").key).toBe("spider");
    expect(formeDemandee("je lance Appel de familier en rituel").key).toBe("owl");
    expect(formeDemandee("un chat noir").key).toBe("cat");
  });

  it("lit le type, fée par défaut", () => {
    expect(typeDemande("un corbeau céleste")).toBe("celestial");
    expect(typeDemande("un rat fiélon")).toBe("fiend");
    expect(typeDemande("un chat")).toBe("fey");
  });

  it("reconnaît l'envoi en éclaireur et la pièce visée", () => {
    expect(eclaireurDemande("J'envoie mon familier dans la cuisine.", ["corbeau"])).toBe("cuisine");
    expect(eclaireurDemande("mon corbeau va voir la cave", ["corbeau"])).toBe("cave");
    expect(eclaireurDemande("je regarde dans le grenier par les yeux de mon corbeau", ["corbeau"])).toBe("grenier");
    expect(eclaireurDemande("je regarde par les yeux de ma chouette", ["chouette"])).toBe("");
    expect(eclaireurDemande("je caresse mon corbeau", ["corbeau"])).toBeNull();
    expect(eclaireurDemande("j'entre dans la cuisine", ["corbeau"])).toBeNull();
  });

  it("rapproche la demande des pièces voisines", () => {
    expect(pieceVisee("cuisine", ["Salle commune", "Cuisine", "Cave"])).toBe("Cuisine");
    expect(pieceVisee("salle", ["Salle commune", "Cuisine"])).toBe("Salle commune");
    expect(pieceVisee("tour", ["Cuisine"])).toBeNull();
    expect(pieceVisee("", ["Cuisine"])).toBeNull();
  });

  it("dit ce que le familier perçoit", () => {
    expect(faitDEclaireur({ familier: "Corbeau", piece: "la Cuisine", vus: [] })).toContain("personne");
    expect(faitDEclaireur({ familier: "Corbeau", piece: "la Cuisine", vus: ["Mabelle"] })).toContain("Mabelle");
  });

  it("le familier suit, sauf disparu", () => {
    expect(suiveursAvecFamilier(["a"], { entityId: "f" })).toEqual(["a", "f"]);
    expect(suiveursAvecFamilier(["a", "f"], { entityId: "f" })).toEqual(["a", "f"]);
    expect(suiveursAvecFamilier(["a"], { entityId: "f", absent: true })).toEqual(["a"]);
    expect(suiveursAvecFamilier(["a"], undefined)).toEqual(["a"]);
  });

  it("range le familier dans le camp de son maître à l'ouverture du combat", () => {
    const camps = { agresseurs: ["pj"], defenseurs: ["bandit"], horsCombat: [{ id: "f", reaction: "fuit" as const }], plusTard: [] };
    const r = rangerLesFamiliers(camps, [{ familierId: "f", maitreId: "pj" }]);
    expect(r.agresseurs).toEqual(["pj", "f"]);
    expect(r.horsCombat).toEqual([]);
    const cible = rangerLesFamiliers({ agresseurs: ["bandit"], defenseurs: ["pj"], horsCombat: [], plusTard: ["f"] }, [{ familierId: "f", maitreId: "pj" }]);
    expect(cible.defenseurs).toEqual(["pj", "f"]);
    expect(cible.plusTard).toEqual([]);
    const absent = rangerLesFamiliers({ agresseurs: ["a"], defenseurs: ["b"], horsCombat: [], plusTard: ["f"] }, [{ familierId: "f", maitreId: "pj" }]);
    expect(absent.plusTard).toEqual(["f"]);
  });
});
