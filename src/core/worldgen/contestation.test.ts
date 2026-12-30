import { describe, expect, it } from "vitest";
import { CHUTE_SOUDAINE, degreApres, degreMax, DEGRES, degreSuivant, EMEUTE, GREVE, issueDe, ISSUES, mainsDe, REVOLTE, seCache, SUPPLIQUE, type MomentDeLIssue } from "./contestation";
import { direLaLoi, direLeGroupe, NOM_DU_DEGRE, PHRASE_DE_L_ISSUE } from "./direLaContestation";
import { GENRES_DE_GROUPE } from "./groupes";
import { cleDeLoi, loiDeLaCle } from "./lois";
import { regimeDeDepart, type Regime } from "./regimeAxes";
import { VALEURS } from "./valeurs";

const valeurs = (freedom: number) => VALEURS.map((v) => (v === "freedom" ? freedom : 0));
const SEUL = regimeDeDepart("orders", valeurs(-0.5), 0);
const LIBRE: Regime = { ...regimeDeDepart("orders", valeurs(0.6), 0), voice: "adults" };
const M: MomentDeLIssue = { degre: GREVE, regime: SEUL, emprise: "lets_be", voix: false, part: 0.1, organisation: 0.1, tresor: 0, zele: 0.3, legitimite: 0.7, adoucissable: true, peutPartir: false };

describe("l'échelle de la contestation (§2.9)", () => {
  it("monte d'un degré par an, de deux quand la légitimité tombe d'un coup, et redescend sans grief", () => {
    expect(degreSuivant(1, { agit: true, chute: 0, max: REVOLTE })).toBe(2);
    expect(degreSuivant(1, { agit: true, chute: CHUTE_SOUDAINE + 0.01, max: REVOLTE })).toBe(3);
    expect(degreSuivant(2, { agit: false, chute: 0, max: REVOLTE })).toBe(1);
    expect(degreSuivant(0, { agit: false, chute: 0, max: REVOLTE })).toBeNull();
    expect(degreSuivant(REVOLTE, { agit: true, chute: 1, max: REVOLTE })).toBe(REVOLTE);
  });

  it("sans rangs, on raille puis on part ; un tort léger ne dépasse pas la supplique", () => {
    expect(degreMax("orders", 0.6)).toBe(REVOLTE);
    expect(degreMax("orders", 0.25)).toBe(SUPPLIQUE);
    expect(degreMax("bands", 1)).toBe(SUPPLIQUE);
    expect(degreMax("lineages", 1)).toBe(GREVE);
  });

  it("des meneurs achetés ou pris se taisent des années, puis le murmure reprend", () => {
    let d = degreApres("bought")!;
    let annees = 0;
    for (; d < 0; annees++) d = degreSuivant(d, { agit: false, chute: 0, max: REVOLTE })!;
    expect(annees).toBe(10);
    expect(d).toBe(0);
    for (const i of ISSUES) if (i !== "bought" && i !== "repressed") expect(degreApres(i), i).toBeNull();
  });

  it("sous une garde zélée, les degrés bas se cachent ; une grève, non", () => {
    expect([seCache(SUPPLIQUE, 0.8), seCache(SUPPLIQUE, 0.3), seCache(GREVE, 0.8)]).toEqual([true, false, false]);
  });
});

describe("les issues (§2.9)", () => {
  it("un murmure n'appelle aucune réponse, et une assemblée répond moins vite qu'une main seule", () => {
    expect(issueDe({ ...M, degre: 1 }, 0, 0)).toBeNull();
    expect(mainsDe(LIBRE)).toBeGreaterThan(mainsDe(SEUL));
    expect(issueDe({ ...M, zele: 0.8 }, 0.4, 0)).toBe("repressed");
    expect(issueDe({ ...M, zele: 0.8, regime: LIBRE, voix: true }, 0.4, 0)).toBeNull();
  });

  it("qui a voix obtient dès la supplique que la loi tombe ou s'adoucisse ; sous une main qui mobilise, le vote est vide", () => {
    const m = { ...M, degre: SUPPLIQUE, regime: LIBRE, voix: true };
    expect(issueDe(m, 0, 0.9)).toBe("withdrawn");
    expect(issueDe(m, 0, 0.1)).toBe("conceded");
    expect(issueDe({ ...m, adoucissable: false }, 0, 0.1)).toBe("withdrawn");
    expect(issueDe({ ...m, emprise: "mobilizes" }, 0, 0.1)).toBeNull();
  });

  it("chaque pouvoir a sa réponse : acheter, frapper, céder une charte, plier devant qui peut tout arrêter", () => {
    expect(issueDe({ ...M, tresor: 5 }, 0, 0)).toBe("bought");
    expect(issueDe({ ...M, zele: 0.8 }, 0, 0.9)).toBe("repressed");
    expect(issueDe({ ...M, degre: EMEUTE, legitimite: 0.3 }, 0, 0)).toBe("charter");
    expect(issueDe({ ...M, part: 0.7 }, 0, 0.9)).toBe("withdrawn");
    expect(issueDe({ ...M, peutPartir: true }, 0, 0.9)).toBe("departure");
    expect(issueDe(M, 0, 0.9)).toBeNull();
  });
});

describe("en mots", () => {
  it("chaque degré, chaque issue et chaque genre de groupe se dit", () => {
    for (const d of DEGRES) expect(NOM_DU_DEGRE[d].length).toBeGreaterThan(3);
    for (const i of ISSUES) expect(PHRASE_DE_L_ISSUE[i]).toMatch(/\.$/);
    for (const g of GENRES_DE_GROUPE) expect(direLeGroupe(g, g === "class" ? "workers" : g === "institution" ? "school" : "x", null), g).toMatch(/^les /);
  });

  it("une loi gardée par sa clé se relit et se nomme ; une clé inconnue, non", () => {
    for (const cle of ["edict:tax:salt", "trace:charter", "bondage:serfdom", "vice:pits:banned"]) {
      const l = loiDeLaCle(cle)!;
      expect(cleDeLoi(l)).toBe(cle);
      expect(direLaLoi(l)).toMatch(/^(la|le|l')/);
    }
    for (const cle of ["", "edict:tax:lune", "trace:medicine", "vice:pits:free"]) expect(loiDeLaCle(cle), cle).toBeNull();
  });
});
