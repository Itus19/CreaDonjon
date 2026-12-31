import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { aVoirDe, compteConfie, ECRANS, ecranDe, villeSansRisque } from "./charges";
import { compteDeSaison, somme } from "./comptes";
import { saisonsConfiees } from "./deleguer";
import { FONCTIONS, OBJETS, zDelegue, zFonction, type FonctionTenue, type GenreDeFonction } from "./fonction";
import { paroleDePouvoir, REGLAGES } from "./paroleDePouvoir";
import { villeDesFonctions } from "./ville";

/** V4-299 — ce que montre « Mes charges » : tout vient du moteur. */
const page = zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland" });
const ville = villeDesFonctions(page);
const tenue = (genre: GenreDeFonction, plus: Partial<FonctionTenue> = {}): FonctionTenue => ({
  fonction: zFonction.parse({ id: `${genre}:essai`, genre, objet: OBJETS[genre][0], nom: "Essai", cityId: "cite", quartier: "market", gens: 6, decisions: {} }),
  depuis: 0, aCompter: 0, duCp: 0, coffreCp: 0, ...plus,
});
const delegue = (plus: object = {}) => zDelegue.parse({ nom: "Maëre", seed: 5, talent: "fair", consigne: "hold", depuis: 0, loyaute: 55, tente: false, jamais: false, ambition: false, ...plus });

describe("la saison en cours, si rien n'arrive (V4-299)", () => {
  it("aucun incident, quelle que soit la graine : l'écran ne trahit pas ce qui vient", () => {
    const calme = villeSansRisque(ville);
    for (const genre of FONCTIONS) {
      const f = tenue(genre).fonction;
      const comptes = Array.from({ length: 200 }, (_, g) => compteDeSaison(f, { talent: "fair", absence: 0 }, calme, g));
      expect(new Set(comptes.map((c) => JSON.stringify(c))).size).toBe(1);
      expect(comptes[0]!.incidents).toEqual([]);
    }
    expect(ville.calme).toBeUndefined();
  });
  it("confiée : le même compte que celui du moteur quand la personne gère sans rien détourner", () => {
    const c = compteDeSaison(tenue("master").fonction, { talent: "fair", absence: 0 }, villeSansRisque(ville), 1);
    for (const consigne of ["hold", "grow", "save"] as const) {
      const d = delegue({ consigne });
      const vecu = saisonsConfiees(d, [c], { page, graine: 1, premiere: 0, amitie: 0, vie: undefined });
      expect(vecu.prisCp).toBe(0);
      const vu = compteConfie(c, d);
      expect(Math.abs(vu.soldeCp - (c.soldeCp + vecu.ajustementCp))).toBeLessThanOrEqual(2);
      expect(vu.couts.find((l) => l.quoi === "managed")!.cp).toBe(vecu.partCp);
      expect(vu.soldeCp).toBe(somme(vu.recettes) - somme(vu.couts));
    }
  });
});

describe("ce qui attend une décision", () => {
  it("rien quand tout va, et chaque raison une fois", () => {
    expect(aVoirDe(tenue("owner"), false)).toEqual([]);
    expect(aVoirDe(tenue("owner", { duCp: 3, occupee: true }), false)).toEqual(["due", "squatters"]);
    expect(aVoirDe(tenue("owner", { locataire: { nom: "Odile", seed: 1, duCp: 20 } }), false)).toEqual(["rent_due"]);
    expect(aVoirDe(tenue("ruler"), true)).toEqual(["anger"]);
    expect(aVoirDe(tenue("owner", { usurpee: { nom: "Maëre", depuis: 1 }, duCp: 3 }), false)).toEqual(["taken"]);
  });
  it("un vol qu'il ignore n'y paraît jamais", () => {
    const pris = { cp: 40, saisons: 1, cause: "greed" as const };
    expect(aVoirDe(tenue("owner", { delegue: delegue({ pris }) }), false)).toEqual([]);
    expect(aVoirDe(tenue("owner", { delegue: delegue({ pris, su: true }) }), false)).toEqual(["missing"]);
  });
});

describe("les écrans", () => {
  it("chaque fonction a le sien", () => {
    for (const g of FONCTIONS) expect(ECRANS).toContain(ecranDe(tenue(g)));
    expect(ecranDe(tenue("keeper"))).toBe("trade");
  });
  it("une compagnie et un corps se règlent par une phrase comprise", () => {
    for (const genre of ["company", "master"] as const)
      for (const [levier, { mot, crans }] of Object.entries(REGLAGES[genre]!))
        for (const [cran, dit] of Object.entries(crans)) expect(paroleDePouvoir(`Je fixe ${mot} : ${dit}.`)).toEqual({ geste: "regler", genre, levier, cran });
  });
});
