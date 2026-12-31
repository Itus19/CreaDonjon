import { describe, expect, it } from "vitest";
import { CLES_DE_TRACES, REPONSES, TRACES } from "./reponses";
import { CHANCE_DU_RAPPEL, exigencesDe, keeperDe, magieCourante, placeCourante, langueDeLEcrit, lettres, NOUVEAUX_SAVOIRS, peutTenir, SAVOIRS, type VilleDuDetenteur, type VilleDuSavoir } from "./savoirs";

/** Une ville qui réunit tout : rien ne lui manque. */
const pleine: VilleDuSavoir = {
  population: 5_000,
  ressources: new Set(["metal", "timber", "stone"]),
  champs: true,
  eau: true,
  port: true,
  temple: true,
  magie: 0.5,
  magieInterdite: false,
  commerce: true,
  villesDeLEtat: 3,
  savoirs: new Set(["writing"]),
};
const nue: VilleDuSavoir = { population: 300, ressources: new Set(), champs: false, eau: false, port: false, temple: false, magie: 0, magieInterdite: false, commerce: false, villesDeLEtat: 1, savoirs: new Set() };

describe("seize savoirs (V4-343, §8.2)", () => {
  it("les cinq nouveaux sont à la fin des traces, de la famille « inventer », et naissent d'une crise", () => {
    expect(CLES_DE_TRACES.slice(-NOUVEAUX_SAVOIRS.length)).toEqual([...NOUVEAUX_SAVOIRS]);
    const nes = new Set(Object.values(REPONSES).flatMap((l) => l.map((r) => r.trace)));
    for (const s of SAVOIRS) {
      expect(TRACES[s].famille, s).toBe("inventer");
      expect(nes.has(s), s).toBe(true);
    }
    expect(SAVOIRS).toHaveLength(16);
    expect(CLES_DE_TRACES.filter((k) => TRACES[k].famille === "inventer")).toEqual([...SAVOIRS].sort((a, b) => CLES_DE_TRACES.indexOf(a) - CLES_DE_TRACES.indexOf(b)));
  });

  it("chaque savoir a une exigence, et aucun n'est le palier d'un autre, sauf les comptes qui demandent l'écrit", () => {
    for (const s of SAVOIRS) {
      expect(exigencesDe(s), s).toBeDefined();
      expect(peutTenir(pleine, s), s).toBe(true);
      if (s !== "accounts") expect(exigencesDe(s).savoirs ?? [], s).toEqual([]);
    }
    expect(exigencesDe("accounts").savoirs).toEqual(["writing"]);
  });

  it("une ville à qui tout manque ne tient aucun savoir", () => {
    for (const s of SAVOIRS) expect(peutTenir(nue, s), s).toBe(false);
  });

  it("chaque exigence se lit : le port et le bois des charpentiers, le fer et la taille du beau métal, l'écrit des comptes", () => {
    expect(peutTenir({ ...pleine, port: false }, "shipwrights")).toBe(false);
    expect(peutTenir({ ...pleine, ressources: new Set(["metal", "stone"]) }, "shipwrights")).toBe(false);
    expect(peutTenir({ ...pleine, ressources: new Set(["timber"]) }, "fine_metal")).toBe(false);
    expect(peutTenir({ ...pleine, population: 900 }, "fine_metal")).toBe(false);
    expect(peutTenir({ ...pleine, savoirs: new Set() }, "accounts")).toBe(false);
    expect(peutTenir({ ...pleine, commerce: false }, "accounts")).toBe(false);
    expect(peutTenir({ ...pleine, villesDeLEtat: 1 }, "road_building")).toBe(false);
    // L'écrit : mille âmes, ou un temple.
    expect(peutTenir({ ...pleine, population: 400, temple: true }, "writing")).toBe(true);
    expect(peutTenir({ ...pleine, population: 400, temple: false }, "writing")).toBe(false);
    // Les savoirs de la magie : de la magie, et une loi qui l'admet.
    expect(peutTenir({ ...pleine, magieInterdite: true }, "healing_circle")).toBe(false);
    expect(peutTenir({ ...pleine, magie: 0 }, "magic_school")).toBe(false);
    expect(peutTenir({ ...pleine, eau: false }, "irrigation")).toBe(false);
    expect(peutTenir({ ...pleine, eau: false }, "crop_rotation")).toBe(true);
    expect(peutTenir({ ...pleine, ressources: new Set(["stone"]) }, "fortification")).toBe(true);
    expect(peutTenir({ ...pleine, population: 2_500 }, "new_trades")).toBe(false);
  });
});

const ville: VilleDuDetenteur = { forme: "merchant", proprietaires: {}, poids: { land: 2, workshops: 1 }, temple_order: false, venuDAilleurs: false, peupleAQuartier: false };

describe("qui sait, et qui lit (V4-343, §8.3)", () => {
  it("la première ligne vraie de la table donne qui tient le savoir", () => {
    expect(keeperDe({ ...ville, proprietaires: { workshops: "crown" } }, "fine_metal")).toBe("state");
    expect(keeperDe({ ...ville, forme: "scribal" }, "writing")).toBe("state");
    expect(keeperDe({ ...ville, forme: "scribal" }, "medicine")).toBe("everyone");
    expect(keeperDe({ ...ville, proprietaires: { workshops: "guild" } }, "fine_metal")).toBe("guild_secret");
    // La guilde ne garde que quatre secrets.
    expect(keeperDe({ ...ville, proprietaires: { land: "guild" } }, "crop_rotation")).toBe("trade");
    expect(keeperDe({ ...ville, forme: "temple" }, "medicine")).toBe("clergy");
    expect(keeperDe({ ...ville, temple_order: true }, "called_rain")).toBe("clergy");
    expect(keeperDe({ ...ville, temple_order: true }, "fortification")).toBe("everyone");
    expect(keeperDe({ ...ville, venuDAilleurs: true, peupleAQuartier: true }, "medicine")).toBe("people");
    expect(keeperDe(ville, "crop_rotation")).toBe("trade");
    expect(keeperDe({ ...ville, poids: { workshops: 1 } }, "crop_rotation")).toBe("everyone");
    expect(keeperDe(ville, "medicine")).toBe("everyone");
  });

  it("qui lit : personne sans l'écrit ; le clergé ou les scribes ; qui commerce ; beaucoup, avec une école", () => {
    expect(lettres({ ecrit: null, forme: "merchant", comptes: true, ecole: true, savoirHaut: true })).toBe("none");
    expect(lettres({ ecrit: "clergy", forme: "temple", comptes: false, ecole: false, savoirHaut: false })).toBe("few");
    expect(lettres({ ecrit: "state", forme: "scribal", comptes: false, ecole: true, savoirHaut: true })).toBe("few");
    expect(lettres({ ecrit: "everyone", forme: "merchant", comptes: false, ecole: false, savoirHaut: false })).toBe("trades");
    expect(lettres({ ecrit: "clergy", forme: "temple", comptes: true, ecole: false, savoirHaut: false })).toBe("trades");
    expect(lettres({ ecrit: "everyone", forme: "lineages", comptes: false, ecole: true, savoirHaut: true })).toBe("many");
    expect(lettres({ ecrit: "everyone", forme: "lineages", comptes: false, ecole: false, savoirHaut: true })).toBe("trades");
  });

  it("la langue savante : celle de la foi quand un clergé tient l'écrit, celle de l'État quand l'écrit vient d'ailleurs, sinon celle du peuple ; une seule quand le monde n'a qu'une langue", () => {
    expect(langueDeLEcrit({ ecrit: "clergy", venuDAilleurs: false, distinctes: true })).toBe("faith");
    expect(langueDeLEcrit({ ecrit: "everyone", venuDAilleurs: true, distinctes: true })).toBe("state");
    expect(langueDeLEcrit({ ecrit: "trade", venuDAilleurs: false, distinctes: true })).toBe("people");
    expect(langueDeLEcrit({ ecrit: "clergy", venuDAilleurs: true, distinctes: false })).toBe("people");
    expect(langueDeLEcrit({ ecrit: null, venuDAilleurs: false, distinctes: true })).toBeNull();
  });
});

describe("la magie courante (V4-344, §8.7)", () => {
  it("de vrais mages, et pas d'interdit", () => {
    expect(magieCourante(0.39, false)).toBe(false);
    expect(magieCourante(0.4, false)).toBe(true);
    expect(magieCourante(0.9, true)).toBe(false);
    expect(placeCourante("rare", false)).toBe(false);
    expect(placeCourante("known", false)).toBe(true);
    expect(placeCourante(undefined, false)).toBe(false);
    expect(CHANCE_DU_RAPPEL.everywhere).toBeGreaterThan(CHANCE_DU_RAPPEL.known);
  });
});
