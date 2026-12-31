import { describe, expect, it } from "vitest";
import { GREGORIAN_CALENDAR } from "../calendar/defaultCalendar";
import type { AbstractWorld } from "../worldgen/world";
import { capDuTroncon, etapesInverses } from "./etapes";
import type { TronconDeVoyage, Voyage } from "./etat";
import { avancerLaRoute } from "./route";
import { allureDuTemps, cheminOuvert, fermetureDevant, riviereGelee, tempsEnRoute, type SaisonDeLaRoute } from "./saisonDeLaRoute";

const S: SaisonDeLaRoute = { calendrier: { ...GREGORIAN_CALENDAR, currentDate: { year: 1200, month: 1, day: 1, precision: "day", end: null, label: null } }, graineDePartie: 0 };
const JANVIER = 15;
const JUILLET = 195;
const plaine = { mean_temp_c: 8, latitude: 45, elevation_m: 300 };
const col = { mean_temp_c: 0, latitude: 45, elevation_m: 1_900 };
const front = (x: number, y = 900) => ({ x, y, winds: [{ to: 90, share: 1 }], slope: 0, seed: 7 });
const troncon = (p: Partial<TronconDeVoyage> = {}): TronconDeVoyage => ({ from: "a", to: "b", toName: "Bourg", kind: "road", km: 40, terrain: "grassland", rythme: "normal", kmh: 4, ciel: { from: { biome: "grassland", climate: plaine, seed: 1 }, to: { biome: "grassland", climate: plaine, seed: 2 } }, ...p }) as TronconDeVoyage;
const etape = (km: number, climate: Record<string, unknown>) => ({ km, biome: "taiga" as const, climate });
const parLeCol = troncon({ etapes: [etape(0, plaine), etape(15, col), etape(25, plaine)] });
const voyage = (t: TronconDeVoyage, p: Partial<Voyage> = {}): Voyage => ({ originSiteId: t.from, destinationSiteId: t.to, destinationName: t.toName, moyen: "pied", troncons: [t], index: 0, kmFaits: 0, minutesCeJour: 0, derniereMarche: null, arret: null, ...p }) as Voyage;
const options = { forcer: false, ferme: (t: TronconDeVoyage, km: number, a: { day: number }) => fermetureDevant(t, km, a.day, S)?.km ?? null, allure: (t: TronconDeVoyage, km: number, a: { day: number; hour: number }) => allureDuTemps(t, km, a, S) };

describe("les cols (V5-15)", () => {
  it("la neige ferme le col l'hiver, l'été il est ouvert", () => {
    expect(fermetureDevant(parLeCol, 0, JANVIER, S)).toMatchObject({ genre: "neige" });
    expect(fermetureDevant(parLeCol, 0, JUILLET, S)).toBeNull();
  });

  it("là où la neige ne fond jamais, la saison ne ferme rien ; une ville d'altitude n'est pas un col", () => {
    expect(fermetureDevant(troncon({ etapes: [etape(0, plaine), etape(15, { ...col, mean_temp_c: -30 }), etape(25, plaine)] }), 0, JANVIER, S)).toBeNull();
    for (const etapes of [[etape(0, col), etape(15, plaine)], [etape(0, plaine), etape(15, col)]]) expect(fermetureDevant(troncon({ etapes }), 0, JANVIER, S)).toBeNull();
  });

  it("la marche s'arrête juste devant, y reste, et peut rebrousser chemin", () => {
    const pas = avancerLaRoute(voyage(parLeCol), { day: JANVIER, hour: 6, minute: 0 }, options);
    expect(pas.arret).toBe("ferme");
    expect(pas.voyage.kmFaits).toBeCloseTo(14.8);
    const encore = avancerLaRoute(pas.voyage, pas.fin, options);
    expect(encore).toMatchObject({ arret: "ferme", minutes: 0 });
    const retour = { ...parLeCol, from: "b", to: "a", ...etapesInverses(parLeCol) };
    expect(fermetureDevant(retour, 40 - 14.8, JANVIER, S)).toBeNull();
  });

  it("dans la neige du col, on avance trois fois moins vite", () => {
    expect(allureDuTemps(parLeCol, 18, { day: JANVIER, hour: 12 }, S)).toBeCloseTo(1 / 3);
    expect(allureDuTemps(parLeCol, 18, { day: JUILLET, hour: 12 }, S)).toBe(1);
    expect(allureDuTemps(parLeCol, 5, { day: JANVIER, hour: 12 }, S)).toBe(1);
  });

  it("un vieux voyage, sans ciel ni étapes, n'a rien de fermé", () => {
    expect(fermetureDevant(troncon({ ciel: undefined }), 0, JANVIER, S)).toBeNull();
  });
});

describe("les gués (V5-15)", () => {
  const humide = { mean_temp_c: 12, latitude: 45, elevation_m: 100, precipitation: 200 };
  const auGue = (climate: Record<string, unknown>) => troncon({ kind: "trail", gues: [20], ciel: { from: { biome: "temperate_rainforest", climate, seed: 1 }, to: { biome: "temperate_rainforest", climate, seed: 2 } } });

  it("la crue ferme le gué après de grosses pluies, quelques jours dans l'année, et l'eau rebaisse", () => {
    const t = auGue(humide);
    const fermes = Array.from({ length: 365 }, (_, j) => fermetureDevant(t, 0, j + 3, S) !== null);
    const n = fermes.filter(Boolean).length;
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThan(180);
  });

  it("par grand froid la rivière gèle et le gué ne ferme pas ; l'été elle coule", () => {
    const t = auGue({ mean_temp_c: -4, latitude: 62, elevation_m: 100 });
    expect(riviereGelee(t, 20, JANVIER, S)).toBe(true);
    expect(fermetureDevant(t, 0, JANVIER, S)).toBeNull();
    expect(riviereGelee(t, 20, JUILLET, S)).toBe(false);
  });

  it("au demi-tour, le gué qui arrêtait le personnage est derrière lui", () => {
    const t = auGue(humide);
    const jour = Array.from({ length: 365 }, (_, j) => j + 3).find((j) => fermetureDevant(t, 0, j, S))!;
    const ou = fermetureDevant(t, 0, jour, S)!.km;
    expect(fermetureDevant({ ...t, ...etapesInverses(t) }, t.km - ou, jour, S)).toBeNull();
  });
});

describe("le vent en mer (V5-15)", () => {
  const mer = (vers: number, avec = true) => {
    const c = (x: number) => ({ ...plaine, ...(avec ? { front: front(x) } : {}) });
    return troncon({ kind: "sea", terrain: null, rythme: null, km: 200, kmh: 3, ciel: { from: { biome: "grassland", climate: c(700), seed: 1 }, to: { biome: "grassland", climate: c(700 + vers), seed: 2 } } });
  };
  const moyenne = (t: TronconDeVoyage) => {
    let n = 0;
    for (let j = 0; j < 365; j++) n += allureDuTemps(t, 100, { day: j, hour: 12 }, S);
    return n / 365;
  };

  it("on va plus vite vent arrière que vent debout, et une carte sans vents ne change rien", () => {
    expect(capDuTroncon(mer(200))).toBe(90);
    expect(moyenne(mer(200))).toBeGreaterThan(moyenne(mer(-200)) + 0.2);
    expect((moyenne(mer(200)) + moyenne(mer(-200))) / 2).toBeGreaterThan(0.85);
    expect((moyenne(mer(200)) + moyenne(mer(-200))) / 2).toBeLessThan(1.15);
    expect(moyenne(mer(200, false))).toBe(1);
  });

  it("le ciel de la route glisse d'une ville à l'autre", () => {
    const temps = (km: number) => Array.from({ length: 60 }, (_, day) => tempsEnRoute(mer(600), km, { day, hour: 12 }, S)!);
    expect(temps(100).some((w) => w.windFrom)).toBe(true);
    // Six cents kilomètres plus loin, ce n'est plus le même front.
    expect(temps(0).map((w) => w.precipitation)).not.toEqual(temps(200).map((w) => w.precipitation));
  });
});

describe("le chemin que la saison laisse ouvert (V5-15)", () => {
  const lien = (a: string, b: string) => ({ a, b, kind: "road" as const, distanceKm: 40 });
  const detour = (km: number) => troncon({ from: "a", to: "b", km, kind: "trail" });
  const monde = { links: [lien("a", "b"), { ...lien("a", "b"), kind: "trail" as const }] } as unknown as AbstractWorld;
  const calcul = (km: number) => (w: AbstractWorld) => (w.links.some((l) => l.kind === "road") ? { voyage: voyage(parLeCol) } : w.links.length > 0 ? { voyage: voyage(detour(km)) } : null);

  it("contourne le col l'hiver, le prend l'été", () => {
    const hiver = cheminOuvert(monde, JANVIER, S, calcul(60))!;
    expect(hiver.choix.voyage.troncons[0]!.km).toBe(60);
    expect(hiver.evites).toEqual([{ de: "a", vers: "b", genre: "neige" }]);
    expect(cheminOuvert(monde, JUILLET, S, calcul(60))!).toMatchObject({ evites: [], reste: null });
  });

  it("garde le premier chemin, et le dit, quand le détour est démesuré ou qu'il n'y en a pas", () => {
    for (const r of [cheminOuvert(monde, JANVIER, S, calcul(500))!, cheminOuvert({ links: [lien("a", "b")] } as unknown as AbstractWorld, JANVIER, S, calcul(60))!]) {
      expect(r.choix.voyage.troncons[0]!.km).toBe(40);
      expect(r).toMatchObject({ evites: [], reste: { genre: "neige" } });
    }
  });
});
