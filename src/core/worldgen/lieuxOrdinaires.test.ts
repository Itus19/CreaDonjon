import { describe, expect, it } from "vitest";
import { zInfoboxBlockData } from "../schemas/blocks/infobox";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { DEPLACEMENT_FR } from "@/src/i18n/fr";
import { lireDeplacement } from "../rules/deplacementLu";
import { infoboxDuLieuOrdinaire, lieuxOrdinaires, lieuxQuiManquent } from "./lieuxOrdinaires";
import type { OccupantPlaceType } from "./occupants";
import { placeTypeOf } from "./placePresence";

const ville = (p: Partial<SettlementBlockData>): SettlementBlockData => ({
  __v: 1, seed: 7, population: 6_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [], siteId: "burg-1", ...p,
});
const compte = (v: SettlementBlockData): Partial<Record<OccupantPlaceType, number>> => {
  const n: Partial<Record<OccupantPlaceType, number>> = {};
  for (const l of lieuxOrdinaires(v)) n[l.type] = (n[l.type] ?? 0) + 1;
  return n;
};
const GRAINES = Array.from({ length: 300 }, (_, i) => i * 7919);

describe("lieuxOrdinaires", () => {
  it("une ville a de quoi dormir, boire, acheter, prier et se faire garder", () => {
    expect(compte(ville({}))).toEqual({ inn: 2, tavern: 2, market: 1, temple: 1, workshop: 2, barracks: 1 });
  });

  it("dès cent habitants, une auberge et un atelier ; en dessous, un atelier seul ; une ville déserte n'a rien", () => {
    expect(compte(ville({ zone: "bourg", population: 100 }))).toEqual({ inn: 1, workshop: 1 });
    expect(compte(ville({ zone: "bourg", population: 40 }))).toEqual({ workshop: 1 });
    expect(lieuxOrdinaires(ville({ population: 0 }))).toEqual([]);
  });

  it("un bourg n'a de caserne que derrière des remparts, un marché que s'il a une place ou assez de monde, un temple dès que la carte le dit", () => {
    const bourg = (townFeatures: SettlementBlockData["townFeatures"], population = 300) => compte(ville({ zone: "bourg", population, townFeatures }));
    expect(bourg({})).toEqual({ inn: 1, workshop: 1 });
    expect(bourg({ walls: true, plaza: true, temple: true })).toEqual({ inn: 1, workshop: 1, market: 1, temple: 1, barracks: 1 });
    expect(bourg({}, 900)).toEqual({ inn: 1, tavern: 1, market: 1, temple: 1, workshop: 1 });
  });

  it("une capitale en a plusieurs, tous de noms différents", () => {
    for (const seed of GRAINES) {
      const lieux = lieuxOrdinaires(ville({ seed, zone: "capitale", population: 60_000 }));
      expect(lieux).toHaveLength(14);
      expect(new Set(lieux.map((l) => l.name)).size).toBe(14);
    }
  });

  it("même graine, mêmes lieux ; deux villes ne se ressemblent pas", () => {
    expect(lieuxOrdinaires(ville({}))).toEqual(lieuxOrdinaires(ville({})));
    expect(new Set(GRAINES.map((seed) => lieuxOrdinaires(ville({ seed }))[0]!.name)).size).toBeGreaterThan(40);
  });

  it("le nom et l'infobox disent le genre que le moteur relit", () => {
    for (const seed of GRAINES) {
      for (const l of lieuxOrdinaires(ville({ seed }))) {
        expect(placeTypeOf(l.name, [])).toBe(l.type);
        const infobox = infoboxDuLieuOrdinaire(l, "Hornver");
        expect(() => zInfoboxBlockData.parse(infobox)).not.toThrow();
        expect(placeTypeOf("", infobox.entries)).toBe(l.type);
      }
    }
  });

  it("le nom se dit bien : « de l'Ours blanc », « de la Licorne blanche », jamais « de le »", () => {
    const noms = GRAINES.flatMap((seed) => lieuxOrdinaires(ville({ seed, zone: "capitale" })).map((l) => l.name));
    for (const nom of noms) expect(nom).toMatch(/^(Auberge|Taverne|Marché|Temple|Atelier|Caserne) (du [^AEIOUÉÈŒ]|de la [^AEIOUÉÈŒ]|de l'[AEIOUÉÈŒ])/);
  });

  it("« je vais à l'auberge » vise l'auberge ; ressortir ou aller à la porte de la ville n'y entre pas", () => {
    for (const seed of GRAINES.slice(0, 60)) {
      const lieux = lieuxOrdinaires(ville({ seed, zone: "bourg", population: 900 })).map((l) => ({ id: l.type, name: l.name }));
      const aller = (texte: string) =>
        lireDeplacement(texte, { ici: { id: "hornver", name: "Hornver" }, lieux, parentId: null, pieces: [], piecesDuPlan: [], pieceCourante: null }, DEPLACEMENT_FR);
      expect(aller("je vais à l'auberge")).toMatchObject({ kind: "lieu", id: "inn" });
      expect(aller("je vais au marché")).toMatchObject({ kind: "lieu", id: "market" });
      expect(aller("je marche vers la porte de la ville")).toBeNull();
      expect(aller("je vais sur la place")).toBeNull();
      expect(aller("je marche jusqu'au pont")).toBeNull();
    }
  });
});

describe("lieuxQuiManquent", () => {
  it("un genre que la ville porte déjà n'est pas doublé", () => {
    const v = ville({});
    expect(lieuxQuiManquent(v, []).length).toBe(lieuxOrdinaires(v).length);
    expect(lieuxQuiManquent(v, ["inn", null]).some((l) => l.type === "inn")).toBe(false);
    expect(lieuxQuiManquent(v, lieuxOrdinaires(v).map((l) => l.type))).toEqual([]);
  });

  it("une ville écrite à la main, sans ville de la carte derrière elle, reste telle quelle", () => {
    expect(lieuxQuiManquent(ville({ siteId: undefined }), [])).toEqual([]);
  });
});

describe("infoboxDuLieuOrdinaire", () => {
  it("le temple dit la foi qu'on y suit, jamais une foi cachée", () => {
    const foi = (name: string, status: "first" | "hidden") => ({ id: name, name, family: null, share: 5, status, ways: [] });
    const avec = (faiths: ReturnType<typeof foi>[]) => {
      const v = ville({ history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, faiths } });
      return infoboxDuLieuOrdinaire(lieuxOrdinaires(v).find((l) => l.type === "temple")!, "Hornver").entries.find((e) => e.label === "Foi")?.value;
    };
    expect(avec([foi("Culte caché", "hidden"), foi("Ordre du Soleil", "first")])).toBe("Ordre du Soleil");
    expect(avec([foi("Culte caché", "hidden")])).toBeUndefined();
  });
});
