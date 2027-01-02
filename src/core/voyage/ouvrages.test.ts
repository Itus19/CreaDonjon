import { describe, expect, it } from "vitest";
import { GREGORIAN_CALENDAR } from "../calendar/defaultCalendar";
import { carteDeRelief, caseDe } from "../worldgen/carteDeReliefEssai";
import { avecSesEtapes, etapesInverses } from "./etapes";
import type { TronconDeVoyage, Voyage } from "./etat";
import { celluleDeLOuvrage, nomDeLOuvrage, ouvragesDuLien, ouvragesPasses } from "./ouvrages";
import { phraseDeLOuvrage, phraseDuPeageDuPassage } from "./phrases";
import { fermetureDevant } from "./saisonDeLaRoute";

/** V5-18 (specs/histoire-du-monde.md §35.7) — un chemin d'ouest en est : une rivière à la colonne 3, un col à la colonne 6. */
const relief = carteDeRelief((x) => (x === 6 ? 60 : 24), [[caseDe(3, 1), caseDe(3, 2), caseDe(3, 3)]], 200);
const points = (...cellules: number[]) => cellules.flatMap((c) => relief.cells.center.slice(2 * c, 2 * c + 2));
const rangee = (de: number, a: number, y = 2) => Array.from({ length: Math.abs(a - de) + 1 }, (_, k) => caseDe(de + Math.sign(a - de) * k, y));
const site = (id: string, c: number) => ({ id, x: points(c)[0]!, y: points(c)[1]! });
const geo = (kind: "road" | "trail") => ({ ...relief, sites: [site("a", caseDe(1, 2)), site("b", caseDe(10, 2)), site("c", caseDe(9, 1))], routes: [{ kind, points: points(...rangee(1, 10)) }, { kind, points: points(...rangee(1, 8), caseDe(8, 1), caseDe(9, 1)) }] });
const versB = (kind: "road" | "trail") => ({ from: "a", to: "b", kind, km: 180 });

describe("les passages d'un chemin", () => {
  it("sont le gué puis le col, un pont quand c'est une route ; aucun en mer ni sans relief", () => {
    const sentier = ouvragesDuLien(geo("trail"), versB("trail"));
    expect(sentier.map((o) => [o.genre, o.id, o.siteId])).toEqual([["gue", `passage:eau:${caseDe(3, 2)}`, "a"], ["col", `passage:col:${caseDe(6, 2)}`, expect.any(String)]]);
    expect(sentier[1]!.km).toBeCloseTo(95);
    // Un gué qui devient un pont reste le même lieu.
    expect(ouvragesDuLien(geo("road"), versB("road")).map((o) => [o.genre, o.id])).toEqual([["pont", sentier[0]!.id], ["col", sentier[1]!.id]]);
    expect(ouvragesDuLien(geo("trail"), { ...versB("trail"), kind: "sea" })).toEqual([]);
    expect(ouvragesDuLien({ ...geo("trail"), climate: undefined }, versB("trail"))).toEqual([]);
  });

  it("gardent leur identité d'un chemin à l'autre, et dans l'autre sens", () => {
    const ids = (l: Parameters<typeof ouvragesDuLien>[1]) => ouvragesDuLien(geo("trail"), l).map((o) => o.id);
    expect(ids({ from: "a", to: "c", kind: "trail", km: 180 })).toEqual(ids(versB("trail")));
    expect(ids({ from: "b", to: "a", kind: "trail", km: 180 })).toEqual([...ids(versB("trail"))].reverse());
  });

  it("se figent au départ, et se retournent au demi-tour", () => {
    const t = { from: "a", to: "b", toName: "Bourg", kind: "trail", km: 180, terrain: "grassland", rythme: "normal", kmh: 4 } as TronconDeVoyage;
    const [parti] = avecSesEtapes({ troncons: [t] } as unknown as Voyage, geo("trail")).troncons;
    expect(parti!.ouvrages!.map((o) => o.genre)).toEqual(["gue", "col"]);
    const retour = etapesInverses(parti!).ouvrages!;
    expect(retour.map((o) => o.genre)).toEqual(["col", "gue"]);
    expect(retour[1]!.km).toBeCloseTo(180 - parti!.ouvrages![0]!.km, 1);
    // De l'un à l'autre, chacun se passe une fois.
    expect(ouvragesPasses(parti!, 0, 50).map((o) => o.genre)).toEqual(["gue"]);
    expect(ouvragesPasses(parti!, 50, 180).map((o) => o.genre)).toEqual(["col"]);
  });

  it("un pont ne se ferme pas à la crue, un gué si", () => {
    const climate = { mean_temp_c: 12, latitude: 45, elevation_m: 200 };
    const troncon = (kind: "road" | "trail") => avecSesEtapes({ troncons: [{ ...versB(kind), toName: "Bourg", terrain: "grassland", rythme: "normal", kmh: 4, ciel: { from: { biome: "temperate_rainforest", climate, seed: 1 }, to: { biome: "temperate_rainforest", climate, seed: 2 } } } as unknown as TronconDeVoyage] } as unknown as Voyage, geo(kind)).troncons[0]!;
    const S = { calendrier: { ...GREGORIAN_CALENDAR, currentDate: { year: 1200, month: 1, day: 1, precision: "day" as const, end: null, label: null } }, graineDePartie: 0 };
    expect(troncon("trail").gues).toHaveLength(1);
    expect(troncon("road").gues).toBeUndefined();
    const au = (kind: "road" | "trail") => { const t = troncon(kind); return Array.from({ length: 365 }, (_, jour) => fermetureDevant(t, 0, jour, S)?.genre); };
    expect(au("trail")).toContain("crue");
    expect(au("road")).not.toContain("crue");
  });
});

describe("leur nom et ce qu'on en dit", () => {
  const gue = { id: "passage:eau:27", genre: "gue" as const };

  it("le nom vient de la place : un pont garde celui du gué", () => {
    const sansGenre = (n: string) => n.replace(/^(Gué|Pont|Col) /, "");
    expect(nomDeLOuvrage(7, gue, undefined)).toMatch(/^Gué d/);
    expect(sansGenre(nomDeLOuvrage(7, { ...gue, genre: "pont" }, undefined))).toBe(sansGenre(nomDeLOuvrage(7, gue, undefined)));
    expect(celluleDeLOuvrage(gue.id)).toBe(27);
    expect(celluleDeLOuvrage("relais:27")).toBeNull();
  });

  it("le fort ne se dit que quand un État y tient la garde", () => {
    expect(phraseDeLOuvrage({ genre: "col" }, "Col d'Arvel", "Valmarche")).toBe("Le chemin passe le col d'Arvel, au plus haut de la montagne.");
    expect(phraseDeLOuvrage({ genre: "pont", fort: true }, "Pont d'Arvel", "Valmarche")).toBe("La route franchit la rivière par le pont d'Arvel. Un fort y monte la garde : Valmarche.");
    expect(phraseDuPeageDuPassage("2 pa", true)).toContain("paie 2 pa");
    expect(phraseDuPeageDuPassage("2 pa", false)).toContain("on laisse passer");
  });
});
