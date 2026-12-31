import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { coutumesParCran, echoppesFermees, manquementsDeLaTenue, servie } from "./coutumesEnVille";
import { beteInterdite, cultureDuPeuple } from "./culture/peuple";
import { lieuxDesCoutumes } from "./lieuxDesCoutumes";
import { infoboxDuLieuOrdinaire, lieuxOrdinaires } from "./lieuxOrdinaires";
import { placeTypeOf } from "./placePresence";
import { NOUVELLES_VALEURS } from "./valeurs";

const ville = (customs: SettlementBlockData["customs"], p: Partial<SettlementBlockData> = {}, vivantes = true): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", climate: { mean_temp_c: 18 }, customs, ...p,
    history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [0, 0, 0, 0, 0, 0], intimates: [0, 0, 0, 0], values: NOUVELLES_VALEURS.map(() => 0), ...(vivantes ? { customs: 1 } : {}) },
  });
const TOUT = { crans: { nude_bathing: "due", refuse_shelter: "punished", duel: "accepted", expose: "due" } } as const;
const types = (v: SettlementBlockData) => lieuxDesCoutumes(v).map((l) => l.type);

describe("les lieux nés des coutumes (V4-271)", () => {
  it("l'étuve, l'endroit des morts, la maison des hôtes, le champ clos ; aucun quand les coutumes sont discrètes", () => {
    expect(types(ville(TOUT))).toEqual(["bathhouse", "burial_ground", "inn", "barracks"]);
    expect(lieuxDesCoutumes(ville(TOUT, {}, false))).toEqual([]);
    expect(lieuxDesCoutumes(ville(TOUT, { population: 0 }))).toEqual([]);
    expect(types(ville({ crans: { nude_bathing: "punished", refuse_shelter: "frowned", duel: "punished", keep_home: "due" } }))).toEqual([]);
  });

  it("les morts vont là où l'usage le veut, et à la grève dans un port", () => {
    const morts = (p: "bury" | "burn" | "expose", port = false) => lieuxDesCoutumes(ville({ crans: { [p]: "due", nude_bathing: "punished", duel: "punished" } }, port ? { townFeatures: { port: true } } : {}))[0]!.name;
    expect([morts("bury"), morts("burn"), morts("expose"), morts("expose", true)]).toEqual(["Champ des morts", "Columbarium", "Tour des morts", "Grève des morts"]);
  });

  it("le jeu relit chacun de ces lieux d'après son nom et sa page", () => {
    for (let seed = 1; seed < 80; seed++) {
      const v = ville(TOUT, { seed });
      for (const l of lieuxOrdinaires(v)) {
        expect(placeTypeOf(l.name, [])).toBe(l.type);
        expect(placeTypeOf("", infoboxDuLieuOrdinaire(l, "Hornver").entries)).toBe(l.type);
      }
      expect(new Set(lieuxOrdinaires(v).map((l) => l.name)).size).toBe(lieuxOrdinaires(v).length);
    }
  });

  it("à l'étuve, c'est l'usage du bain qui juge, pas celui de la rue", () => {
    const pudique = ville({ crans: { public_nudity: "punished", nude_bathing: "due" } });
    const nu = { corps: "nude", tete: "bare", armee: false } as const;
    expect(manquementsDeLaTenue(nu, pudique, undefined, true)).toEqual([]);
    expect(manquementsDeLaTenue(nu, pudique).some((m) => m.pratique === "public_nudity")).toBe(true);
    expect(manquementsDeLaTenue({ ...nu, corps: "covered" }, pudique, undefined, true)).toMatchObject([{ pratique: "nude_bathing", sens: "omis" }]);
  });
});

describe("la table et les échoppes (V4-271)", () => {
  it("un jour chômé, l'échoppe ferme là où vendre se paie, et là seulement", () => {
    const chome = [{ gestes: ["rest"] as const }].map((f) => ({ gestes: [...f.gestes] }));
    expect(echoppesFermees(ville({ crans: { work_on_rest_day: "punished" } }), chome)).toBe(true);
    expect(echoppesFermees(ville({ crans: { work_on_rest_day: "frowned" } }), chome)).toBe(false);
    expect(echoppesFermees(ville({ crans: { work_on_rest_day: "punished" } }), [{ gestes: ["dance"] }])).toBe(false);
    expect(echoppesFermees(ville({ crans: { work_on_rest_day: "punished" } }, {}, false), chome)).toBe(false);
  });

  it("personne ne sert la bête interdite là où la manger se punit", () => {
    const seed = Array.from({ length: 400 }, (_, i) => i).find((s) => beteInterdite(cultureDuPeuple(ville(undefined, { seed: s }))) === "stag")!;
    expect(servie("Ragoût de cerf", ville({ crans: { forbidden_meat: "punished" } }, { seed }))).toBe(false);
    expect(servie("Ragoût de cerf", ville({ crans: { forbidden_meat: "frowned" } }, { seed }))).toBe(true);
    expect(servie("Soupe à l'oignon", ville({ crans: { forbidden_meat: "punished" } }, { seed }))).toBe(true);
  });

  it("le bloc du MJ range chaque pratique une seule fois, sans affaire privée", () => {
    const groupes = coutumesParCran(ville(TOUT));
    const toutes = groupes.flatMap((g) => g.pratiques);
    expect(new Set(toutes).size).toBe(toutes.length);
    expect(groupes.map((g) => g.cran)).not.toContain("private");
    expect(groupes.find((g) => g.cran === "due")!.pratiques).toEqual(expect.arrayContaining(["nude_bathing", "expose"]));
  });
});
