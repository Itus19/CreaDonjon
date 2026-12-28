import { describe, expect, it } from "vitest";
import { placeTypeOf } from "../worldgen/placePresence";
import type { Voyage } from "./etat";
import { relaisDEtape, relaisDuLien, relaisDuSoir } from "./relais";
import { avancerLaRoute } from "./route";

const lien = { graine: 7, from: "v-a", to: "v-b", km: 130 };

describe("les relais d'une route (V4-214)", () => {
  it("un par journée de marche sur une route fréquentée, un sur deux sur une ordinaire, aucun en dessous", () => {
    expect(relaisDuLien({ ...lien, cran: "frequente" }).map((r) => r.km)).toEqual([30, 60, 90, 120]);
    expect(relaisDuLien({ ...lien, cran: "ordinaire" })).toHaveLength(2);
    expect(relaisDuLien({ ...lien, cran: "peu_frequente" })).toEqual([]);
    expect(relaisDuLien({ ...lien, cran: "desert" })).toEqual([]);
    expect(relaisDuLien({ ...lien, km: 35, cran: "grand_axe" })).toEqual([]);
  });

  it("les mêmes dans les deux sens, et leur nom dit une auberge", () => {
    const aller = relaisDuLien({ ...lien, cran: "grand_axe" });
    expect(relaisDuLien({ ...lien, from: "v-b", to: "v-a", cran: "grand_axe" })).toEqual(aller);
    for (const r of aller) expect(placeTypeOf(r.nom, [])).toBe("inn");
    expect(new Set(aller.map((r) => r.nom)).size).toBe(aller.length);
  });

  it("fait étape après six heures de marche, et au soir à moins d'une demi-heure", () => {
    const t = { from: "v-b", to: "v-a", km: 130, kmh: 4.8 };
    const relais = relaisDuLien({ ...lien, cran: "frequente" });
    expect(relaisDEtape(relais, t, 38, 42, 400)?.km).toBe(40); // le quatrième, vu de l'autre bout : 130 − 90
    expect(relaisDEtape(relais, t, 38, 42, 200)).toBeNull();
    expect(relaisDEtape(relais, t, 40, 44, 400)).toBeNull(); // on en repart : il ne retient pas deux fois
    expect(relaisDuSoir(relais, t, 42)?.km).toBe(40);
    expect(relaisDuSoir(relais, t, 55)).toBeNull();
  });

  it("le pas de route s'arrête au relais, sauf en marche forcée", () => {
    const voyage: Voyage = {
      originSiteId: "v-a", destinationSiteId: "v-b", destinationName: "B", moyen: "pied", index: 0, kmFaits: 0, minutesCeJour: 0, derniereMarche: null, arret: "depart",
      troncons: [{ from: "v-a", to: "v-b", toName: "B", kind: "road", km: 130, terrain: "grassland", rythme: "normal", kmh: 4.8, trafic: { cran: "frequente", garde: 0.5 } }],
    };
    const relais = relaisDuLien({ ...lien, cran: "frequente" });
    const options = { forcer: false, etape: (t: Voyage["troncons"][number], de: number, a: number, m: number) => relaisDEtape(relais, t, de, a, m)?.km ?? null };
    const pas = avancerLaRoute(voyage, { day: 1, hour: 7, minute: 0 }, options);
    expect(pas.arret).toBe("relais");
    expect(pas.voyage.kmFaits).toBe(30);
    expect(avancerLaRoute(voyage, { day: 1, hour: 7, minute: 0 }, { ...options, forcer: true }).arret).not.toBe("relais");
  });
});
