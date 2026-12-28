import { describe, expect, it } from "vitest";
import { cumuler } from "../worldgen/history/sim/faits";
import type { BandeDeVille } from "../worldgen/bandes";
import { bandeEnRoute, compagnieCroisee, phraseDeLEmbuscade, rumeurDeLaSemaine, suiteDuCombat, tenueDeLaRoute } from "./bandes";
import { zTronconDeVoyage, type BandeDuTroncon } from "./etat";
import { tauxHoraire, typeImprevu, type LieuDeRoute } from "./imprevus";

const bande: BandeDuTroncon = { id: "bande:780:v-a", genre: "brigands", graine: 42, effectif: 40, chefs: ["Aude", "Bran", "Cyr"], repaire: "un moulin abandonné", ville: "Ostral" };
const quand = { annee: 800, saison: 1 };
const gens = ["g0", "g1", "g2", "g3", "chef"];
const combat = (morts: string[], b = bande, gagne = true) => suiteDuCombat({ rencontre: { ...b, chef: b.chefs[0]!, creatures: gens, chefId: "chef" }, morts: new Set(morts), gagne, quand });

describe("la bande qui tient la route (V4-216)", () => {
  it("un voyage gardé d'avant ce ticket reste lisible, et la bande y tient", () => {
    const t = { from: "a", to: "b", toName: "B", kind: "road", km: 40, terrain: "grassland", rythme: "normal", kmh: 5 };
    expect(zTronconDeVoyage.parse(t).bande).toBeUndefined();
    expect(zTronconDeVoyage.parse({ ...t, bande: null }).bande).toBeNull();
    expect(zTronconDeVoyage.parse({ ...t, bande }).bande).toEqual(bande);
  });

  it("sans rien de neuf, c'est la même bande à chaque rencontre : même chef, même effectif, même repaire", () => {
    expect(bandeEnRoute({ bande }, [])).toEqual({ ...bande, chef: "Aude", chefsTues: 0 });
    expect(bandeEnRoute({ bande }, [])).toEqual(bandeEnRoute({ bande }, []));
    expect(phraseDeLEmbuscade(bandeEnRoute({ bande }, []))).toContain("Aude");
  });

  it("ses pertes comptent tout de suite : elle fond, un autre chef la mène, puis il n'y en a plus", () => {
    const un = combat(["g0", "chef"])!;
    expect(un.fait).toMatchObject({ genre: "bande_touchee", bande: bande.id, force: 2, chefs: 1, annee: 800 });
    expect(un.phrases[0]).toContain("Aude");
    expect(un.phrases[1]).toContain("un moulin abandonné");
    expect(bandeEnRoute({ bande }, [un.fait])).toMatchObject({ effectif: 19, chef: "Bran", chefsTues: 1 });
    expect(bandeEnRoute({ bande }, cumuler([un.fait], un.fait))).toBeNull();
    // Une autre bande n'en sait rien.
    expect(bandeEnRoute({ bande: { ...bande, id: "autre" } }, [un.fait])).toMatchObject({ effectif: 40 });
  });

  it("un combat sans mort ne pèse pas ; perdu, il n'apprend pas le repaire", () => {
    expect(combat([])).toBeNull();
    expect(combat(["g0"], bande, false)!.phrases).toHaveLength(1);
    expect(combat(["g0", "chef"], { ...bande, effectif: 16 })!.phrases).toHaveLength(1);
  });

  it("les rôdeurs sont plus rares là où l'histoire dit qu'il n'y a pas de bande ; une histoire plus ancienne ne change rien", () => {
    const lieu: LieuDeRoute = { cle: "a|b|road", kind: "road", terrain: "grassland", kmDeLaVille: 20, regime: null };
    const taux = (cle: string, tenue?: LieuDeRoute["tenue"]) => tauxHoraire(typeImprevu(cle)!, { ...lieu, tenue }, "normal");
    expect(taux("brigands", "bande")).toBeCloseTo(taux("brigands"));
    expect(taux("brigands", "personne")).toBeCloseTo(0.3 * taux("brigands"));
    expect(taux("brigands", "compagnie")).toBeCloseTo(0.3 * taux("brigands"));
    expect(taux("bete", "personne")).toBeCloseTo(taux("bete"));
    expect(taux("mercenaires")).toBe(0);
    expect(taux("mercenaires", "bande")).toBe(0);
    expect(taux("mercenaires", "compagnie")).toBeGreaterThan(0);
    expect(tenueDeLaRoute(undefined)).toBeUndefined();
    expect(tenueDeLaRoute(null)).toBe("personne");
  });

  it("une compagnie sans contrat se croise, se loue, et reste la même", () => {
    const compagnie = bandeEnRoute({ bande: { ...bande, genre: "mercenaires" } }, [])!;
    expect(tenueDeLaRoute(compagnie)).toBe("compagnie");
    expect(phraseDeLEmbuscade(compagnie)).toBeNull();
    const g = compagnieCroisee(compagnie);
    expect(g.phrase).toContain("Aude");
    expect(g.gens).toHaveLength(3);
    expect(g.gens.every((x) => x.archetype === "mercenaire")).toBe(true);
    expect(compagnieCroisee(compagnie)).toEqual(g);
  });

  it("on en parle en ville : une bande par semaine, sauf celles qui ne sont plus", () => {
    const enVille = (id: string, chef: string): BandeDeVille => ({ id, genre: "brigands", cause: "famine", effectif: 30, chefs: [chef, "Bran", "Cyr"], ville: "Ostral", vers: ["Brume"] });
    const bandes = [enVille("x", "Aude"), enVille("y", "Dagne")];
    const dire = (semaine: number, faits: Parameters<typeof rumeurDeLaSemaine>[1]["faits"] = []) => rumeurDeLaSemaine(bandes, { villeId: "v", semaine, faits });
    expect(dire(0)!.phrase).toContain("Aude");
    expect(dire(1)!.phrase).toContain("Dagne");
    expect(dire(2)!.id).toBe(dire(0)!.id);
    expect(dire(0, [{ genre: "bande_touchee", bande: "x", force: 25 }])!.phrase).toContain("Dagne");
    expect(rumeurDeLaSemaine([], { villeId: "v", semaine: 0, faits: [] })).toBeNull();
  });
});
