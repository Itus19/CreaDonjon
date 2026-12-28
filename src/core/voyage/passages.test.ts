import { describe, expect, it } from "vitest";
import { zPassageDuTroncon, type PassageDuTroncon, type TronconDeVoyage } from "./etat";
import { imprevuALHeure, tauxHoraire, typeImprevu, type LieuDeRoute } from "./imprevus";
import { groupeCroise, IMPREVU_DU_PASSAGE, passagesDuTroncon, phrasesDesPassages, traficDuJour } from "./passages";
import { ligneDeRoute } from "./recit";
import type { Voyage } from "./route";
import { passageEnCours } from "../worldgen/passages";

const ostral = { nom: "Ostral", foi: "Le Culte du Seuil", peuples: [{ nom: "Vestriens", part: 0.8 }, { nom: "Karn", part: 0.2 }] };
const foire: PassageDuTroncon = { genre: "foire", semaines: [20], villeId: "b", ville: "Brume", vers: "Brume", cran: "frequente", origines: [ostral] };
const fuite: PassageDuTroncon = { genre: "refugies", semaines: null, villeId: "a", ville: "Ostral", vers: "Brume", cran: "frequente", fleau: "famine", origines: [ostral] };
const troncon = (passages: PassageDuTroncon[]): TronconDeVoyage => ({ from: "a", to: "b", toName: "Brume", kind: "road", km: 40, terrain: "grassland", rythme: "normal", kmh: 5, trafic: { cran: "ordinaire", garde: 0.5 }, passages });
const jourDeFoire = Array.from({ length: 53 }, (_, w) => w * 7).find((j) => passageEnCours([20], j))!;
const lieu: LieuDeRoute = { cle: "a|b|road", kind: "road", terrain: "grassland", kmDeLaVille: 20, regime: null, trafic: { cran: "ordinaire", garde: 0.5 } };

describe("ceux qui passent sur la route (V4-215)", () => {
  it("la route est plus passante la semaine de la foire, et cette semaine seulement", () => {
    const t = troncon([foire]);
    expect(zPassageDuTroncon.parse(foire)).toEqual(foire);
    expect(traficDuJour(t, jourDeFoire)!.cran).toBe("frequente");
    expect(traficDuJour(t, jourDeFoire + 21)!.cran).toBe("ordinaire");
    expect(passagesDuTroncon(t, jourDeFoire + 21)).toEqual([]);
    expect(phrasesDesPassages(t, jourDeFoire)[0]).toContain("foire de Brume");
  });

  it("on croise plus souvent ceux du passage ; troupeaux et saisonniers seulement à leur saison", () => {
    const taux = (cle: string, passages: LieuDeRoute["passages"]) => tauxHoraire(typeImprevu(cle)!, { ...lieu, passages }, "normal");
    expect(taux("refugies", ["refugies"])).toBeCloseTo(10 * taux("refugies", []));
    expect(taux("pelerins", ["pelerinage"])).toBeGreaterThan(taux("pelerins", ["foire"]));
    expect(taux("troupeau", [])).toBe(0);
    expect(taux("troupeau", ["transhumance"])).toBeGreaterThan(0);
    expect(taux("saisonniers", ["saisonniers"])).toBeGreaterThan(0);
    for (const cle of Object.values(IMPREVU_DU_PASSAGE)) expect(typeImprevu(cle)?.genre).toBe("rencontre");
  });

  it("le groupe a une origine, un peuple, une foi et une raison ; recroisé la même année, c'est le même", () => {
    const tire = Array.from({ length: 4000 }, (_, k) => imprevuALHeure({ worldSeed: 5, lieu: { ...lieu, passages: ["refugies"] }, danger: "normal", day: Math.floor(k / 8), hour: 9 + (k % 8) })).find((x) => x?.key === "refugies")!;
    const croiser = (seed: number, jour: number) => groupeCroise({ graine: 7, imprevu: "refugies", seed, troncon: troncon([foire, fuite]), jour })!;
    const g = croiser(tire.seed, 10);
    expect(g.phrase).toContain("Ostral");
    expect(g.phrase).toContain("famine");
    expect(g.gens).toHaveLength(3);
    expect(new Set(g.gens.map((x) => x.titre)).size).toBe(3);
    for (const x of g.gens) {
      expect(x.archetype).toBe("refugie");
      expect(x.trait).toMatch(/vient d'Ostral, peuple : (Vestriens|Karn), foi : Le Culte du Seuil/);
      expect(x.trait).not.toContain(x.nom);
    }
    expect(croiser(tire.seed + 1, 40)).toEqual(g);
    expect(croiser(tire.seed, 10 + 365).gens).not.toEqual(g.gens);
  });

  it("sans passage qui l'explique, l'imprévu reste anonyme", () => {
    expect(groupeCroise({ graine: 7, imprevu: "marchands", seed: 1, troncon: troncon([foire]), jour: jourDeFoire + 21 })).toBeNull();
    expect(groupeCroise({ graine: 7, imprevu: "marchands", seed: 1, troncon: troncon([foire]), jour: jourDeFoire })).not.toBeNull();
  });

  it("la narration sait qui est sur la route, au jour de la dernière marche", () => {
    const voyage = { destinationName: "Brume", moyen: "pied", troncons: [troncon([foire])], index: 0, kmFaits: 5, arret: null, derniereMarche: { day: jourDeFoire, hour: 12, minute: 0 } } as unknown as Voyage;
    expect(ligneDeRoute(voyage)).toContain("C'est la foire de Brume");
    expect(ligneDeRoute({ ...voyage, derniereMarche: { day: jourDeFoire + 21, hour: 12, minute: 0 } })).not.toContain("foire");
  });
});
