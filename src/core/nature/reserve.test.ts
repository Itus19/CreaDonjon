import { describe, expect, it } from "vitest";
import { DEFAULT_CALENDAR } from "../calendar/defaultCalendar";
import type { CalendarConfig } from "../calendar/types";
import type { SettlementClimate } from "../weather/climate";
import { weatherAt } from "../weather/weather";
import { BIOMES, type Biome } from "../worldgen/biomes";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { zAbstractWorld, type AbstractWorld, type WorldSite } from "../worldgen/world";
import { RESERVE_FAMILIES, type ReserveFamily } from "./catalogue";
import { PRELEVEMENTS_SUIVIS_MAX, type PrelevementGarde } from "./memoire";
import {
  NIVEAUX_DE_RESERVE,
  contreeDuSite,
  dateDeNature,
  meteoRecente,
  niveauDeReserve,
  niveauxDeLaContree,
  noterUnPrelevement,
  periodeDe,
  prelever,
  pressionALaDate,
  pressionDeLaContree,
  type Contree,
  type DateDeNature,
} from "./reserve";

const AN = 365;
/** Un jour de l'année, à partir du cœur de l'hiver du lieu ; `an` avance d'années entières. */
const date = (jourDeLAnnee: number, an = 1): DateDeNature => ({ jour: an * AN + jourDeLAnnee, phase: jourDeLAnnee / AN, joursParAn: AN });
const ANNEE = Array.from({ length: AN }, (_, j) => date(j));
const AUTOMNE = 274;
const PRINTEMPS = 91;
const ETE = 182;

const rang = (c: Contree, d: DateDeNature, f: ReserveFamily, p = {}) => NIVEAUX_DE_RESERVE.indexOf(niveauDeReserve(c, d, f, p));
const moyenne = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

function site(id: string, biome: Biome, extra: { pop?: number; climate?: SettlementClimate; river?: boolean; seed?: number } = {}): WorldSite {
  return {
    id,
    name: id,
    stateId: null,
    cultureId: null,
    notable: false,
    ...(extra.river ? { river: true } : {}),
    settlement: {
      __v: 1,
      seed: extra.seed ?? 7,
      population: extra.pop ?? 120,
      zone: "bourg",
      wealth: "correcte",
      biome,
      ...(extra.climate ? { climate: extra.climate } : {}),
      peoples: [],
      trades: [],
    },
  };
}

/** Un monde tropical écrit à la main : rien n'y ressemble à la carte tempérée de `MONDE_ESSAI`. */
const MONDE_TROPICAL: AbstractWorld = zAbstractWorld.parse({
  __v: 1,
  seed: 11,
  presentYear: 80,
  cultures: [],
  states: [],
  sites: [
    site("t-mousson", "tropical_seasonal_forest", { climate: { latitude: 12, mean_temp_c: 26, precipitation: 60 }, seed: 21 }),
    site("t-selve", "tropical_rainforest", { climate: { latitude: -4, mean_temp_c: 27, precipitation: 90 }, seed: 22 }),
    site("t-savane", "savanna", { climate: { latitude: -15, mean_temp_c: 25, precipitation: 40 }, seed: 23 }),
  ],
  links: [{ a: "t-mousson", b: "t-selve", distanceKm: 90, kind: "road" }],
});

const contree = (monde: AbstractWorld, id: string): Contree => {
  const s = monde.sites.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return contreeDuSite(s);
};
const hameau = contreeDuSite(site("hameau", "temperate_deciduous_forest"));

describe("la période d'une date, lue dans le climat du lieu", () => {
  it("donne quatre saisons à un pays tempéré, deux à un pays tropical", () => {
    expect([0, PRINTEMPS, ETE, AUTOMNE].map((j) => periodeDe(hameau.climat, j / AN))).toEqual(["winter", "spring", "summer", "autumn"]);
    const mousson = contree(MONDE_TROPICAL, "t-mousson");
    expect([0, ETE].map((j) => periodeDe(mousson.climat, j / AN))).toEqual(["dry", "wet"]);
  });

  it("reconnaît un pays tropical sans latitude sur la carte, et ne donne pas de mousson à un désert", () => {
    expect(periodeDe(contreeDuSite(site("a", "tropical_rainforest")).climat, 0.5)).toBe("wet");
    expect(periodeDe(contreeDuSite(site("b", "hot_desert")).climat, 0.5)).toBe("summer");
  });

  it("marche pareil sur une carte à l'envers : le même jour du calendrier, l'autre saison", () => {
    const climate = { mean_temp_c: 10, precipitation: 60 };
    const nord = contreeDuSite(site("n", "temperate_deciduous_forest", { climate: { ...climate, latitude: 45 } }));
    const sud = contreeDuSite(site("s", "temperate_deciduous_forest", { climate: { ...climate, latitude: -45 } }));
    const calendrier: CalendarConfig = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 1, day: 1, precision: "day", end: null, label: null } };
    const dn = dateDeNature(1, calendrier, nord.climat.latitude);
    const ds = dateDeNature(1, calendrier, sud.climat.latitude);
    expect(dn.phase).not.toBeNull();
    expect(periodeDe(nord.climat, dn.phase)).toBe("winter");
    expect(periodeDe(sud.climat, ds.phase)).toBe("summer");
    expect(rang(sud, ds, "fruits")).toBeGreaterThan(rang(nord, dn, "fruits"));
  });
});

describe("le niveau d'une réserve", () => {
  it("met les champignons au plus haut après les pluies d'automne, et à rien sous la neige", () => {
    const niveaux = ANNEE.map((d) => ({ d, n: rang(hameau, d, "mushrooms"), m: meteoRecente(hameau, d) }));
    const pic = Math.max(...niveaux.map((x) => x.n));
    expect(NIVEAUX_DE_RESERVE[pic]).toBe("foisonnant");
    // Les jours du plus haut niveau sont tous en automne, et plus arrosés que l'automne ordinaire.
    const auPic = niveaux.filter((x) => x.n === pic);
    expect(new Set(auPic.map((x) => periodeDe(hameau.climat, x.d.phase)))).toEqual(new Set(["autumn"]));
    const automne = niveaux.filter((x) => periodeDe(hameau.climat, x.d.phase) === "autumn");
    expect(moyenne(auPic.map((x) => x.m.pluie))).toBeGreaterThan(moyenne(automne.map((x) => x.m.pluie)));

    const taiga = contreeDuSite(site("taiga", "taiga"));
    const neige = [...ANNEE.map((d) => [hameau, d] as const), ...ANNEE.map((d) => [taiga, d] as const)].filter(([c, d]) => meteoRecente(c, d).neige);
    expect(neige.length).toBeGreaterThan(30);
    for (const [c, d] of neige) expect(niveauDeReserve(c, d, "mushrooms")).toBe("rien");
  });

  it("fait suivre aux fruits tropicaux la saison des pluies, pas l'hiver", () => {
    for (const id of ["t-mousson", "t-selve"]) {
      const c = contree(MONDE_TROPICAL, id);
      const par = (p: string) => moyenne(ANNEE.filter((d) => periodeDe(c.climat, d.phase) === p).map((d) => rang(c, d, "fruits")));
      expect(par("wet")).toBeGreaterThan(par("dry"));
      // En plein « hiver » du calendrier, il y a encore des fruits : sous les tropiques, rien ne gèle.
      expect(rang(c, date(0), "fruits")).toBeGreaterThan(0);
    }
    expect(rang(hameau, date(5), "fruits")).toBeLessThan(rang(hameau, date(AUTOMNE), "fruits"));
  });

  it("rend le gros gibier plus rare autour d'une ville de 20 000 personnes qu'autour d'un hameau", () => {
    const ville = contreeDuSite(site("ville", "temperate_deciduous_forest", { pop: 20_000 }));
    for (const j of [0, PRINTEMPS, ETE, AUTOMNE]) expect(rang(ville, date(j), "big_game")).toBeLessThan(rang(hameau, date(j), "big_game"));
    // Rare, pas éteint.
    expect(rang(ville, date(ETE), "big_game")).toBeGreaterThan(0);
  });

  it("lit la population, le biome et le fleuve d'un monde", () => {
    const capitale = contree(MONDE_ESSAI, "v-hornver");
    const bourg = contree(MONDE_ESSAI, "v-pellemont");
    expect(rang(capitale, date(ETE), "big_game")).toBeLessThan(rang(bourg, date(ETE), "big_game"));
    const sec = contreeDuSite(site("x", "grassland"));
    const fleuve = contreeDuSite(site("x", "grassland", { river: true }));
    expect(rang(fleuve, date(ETE), "fish")).toBeGreaterThan(rang(sec, date(ETE), "fish"));
    const cote = contreeDuSite(site("x", "grassland", { climate: { coastal: true } }));
    expect(rang(cote, date(ETE), "fish")).toBe(3);
    const mont = contreeDuSite(site("x", "grassland", { climate: { elevation_m: 2_600, mean_temp_c: 10 } }));
    expect(rang(mont, date(ETE), "small_game")).toBeLessThan(rang(sec, date(ETE), "small_game"));
    // Un tronçon de route garde son propre relief, dans la contrée du site le plus proche.
    const col = contreeDuSite(site("x", "grassland"), { relief: ["mountain"] });
    expect(rang(col, date(ETE), "small_game")).toBe(rang(mont, date(ETE), "small_game"));
  });

  it("maigrit dans une région en sécheresse et dans une année froide, sans toucher au bois", () => {
    const de = (extra: SettlementClimate) => contreeDuSite(site("r", "grassland", { climate: { mean_temp_c: 10, precipitation: 40, ...extra } }));
    const somme = (c: Contree, f: ReserveFamily) => ANNEE.reduce((s, d) => s + rang(c, d, f), 0);
    const ordinaire = de({});
    const seche = de({ drought: true });
    const froide = de({ anomaly_c: -3 });
    for (const f of ["fruits", "herbs", "mushrooms", "small_game"] as const) expect(somme(seche, f), f).toBeLessThan(somme(ordinaire, f));
    expect(somme(froide, "fruits")).toBeLessThan(somme(ordinaire, "fruits"));
    expect(somme(seche, "wood")).toBe(somme(ordinaire, "wood"));
  });

  it("rend toujours le même niveau pour la même graine, la même date et la même pression", () => {
    const pression = { small_game: 0.7, herbs: 1.3 };
    for (const b of BIOMES) {
      const un = niveauxDeLaContree(contreeDuSite(site("m", b)), date(200), pression);
      const deux = niveauxDeLaContree(contreeDuSite(site("m", b)), date(200), { ...pression });
      expect(deux).toEqual(un);
      for (const f of RESERVE_FAMILIES) expect(un[f]).toBe(niveauDeReserve(contreeDuSite(site("m", b)), date(200), f, pression));
    }
  });

  it("vit sous le ciel de sa partie : la graine de la partie change la météo, pas le pays", () => {
    const a = contreeDuSite(site("m", "temperate_deciduous_forest"), { graineDePartie: 1 });
    const b = contreeDuSite(site("m", "temperate_deciduous_forest"), { graineDePartie: 2 });
    expect(a.graineMeteo).not.toBe(b.graineMeteo);
    expect({ ...a, graineMeteo: 0 }).toEqual({ ...b, graineMeteo: 0 });
  });

  it("lit la même neige que le ciel de la scène", () => {
    const taiga = contreeDuSite(site("taiga", "taiga"));
    const d = date(5);
    expect(meteoRecente(taiga, d).gel).toBe(true);
    expect(weatherAt({ climate: taiga.climat, phase: d.phase, absoluteDay: d.jour, hour: 12, seed: taiga.graineMeteo }).temperatureC).toBeLessThan(0);
  });

  it("se passe de saison quand le calendrier n'a pas de date", () => {
    const d = dateDeNature(12, DEFAULT_CALENDAR, 45);
    expect(d.phase).toBeNull();
    expect(periodeDe(hameau.climat, d.phase)).toBeNull();
    expect(rang(hameau, d, "small_game")).toBeGreaterThan(0);
  });
});

describe("la pression", () => {
  it("fait tomber le petit gibier d'un cran au moins en dix prélèvements ; une saison plus tard il est revenu", () => {
    const d = date(ETE);
    let p = {};
    for (let k = 0; k < 10; k++) p = prelever(p, "small_game", 1);
    expect(rang(hameau, d, "small_game", p)).toBeLessThanOrEqual(rang(hameau, d, "small_game") - 1);
    const plusTard = date(AUTOMNE);
    const apres = pressionALaDate(p, d.jour, plusTard);
    expect(apres).toEqual({});
    expect(rang(hameau, plusTard, "small_game", apres)).toBe(rang(hameau, plusTard, "small_game"));
  });

  it("s'efface au rythme de la famille : des semaines, une saison, des années, des décennies", () => {
    const joursPourOublier = (f: ReserveFamily) => {
      const p = prelever({}, f, 1_000);
      let j = 0;
      while (Object.keys(pressionALaDate(p, 0, { jour: j, phase: null, joursParAn: AN })).length > 0) j += 5;
      return j / (p[f] ?? 1);
    };
    expect(joursPourOublier("herbs")).toBeLessThan(35);
    expect(joursPourOublier("mushrooms")).toBeLessThan(35);
    expect(joursPourOublier("small_game")).toBeLessThan(AN / 4);
    expect(joursPourOublier("big_game")).toBeGreaterThan(AN);
    expect(joursPourOublier("wood")).toBeGreaterThan(10 * AN - 5);
  });

  it("suit la longueur de l'année du monde", () => {
    const p = { small_game: 1 };
    const reste = (joursParAn: number) => pressionALaDate(p, 0, { jour: 30, phase: null, joursParAn }).small_game ?? 0;
    expect(reste(120)).toBeLessThan(reste(365));
  });

  it("ne descend pas sous « rien », n'accumule pas sans fin, et ne change pas ce qu'on lui donne", () => {
    const depart = Object.freeze({ fish: 0.5 });
    const p = prelever(depart, "fish", 10_000);
    expect(depart.fish).toBe(0.5);
    expect(p.fish).toBe(4);
    expect(niveauDeReserve(contree(MONDE_ESSAI, "v-gue-sale"), date(ETE), "fish", p)).toBe("rien");
    expect(prelever({}, "fish", 0)).toEqual({});
    // Une date d'avant le prélèvement ne le fait pas grandir.
    expect(pressionALaDate({ fish: 1 }, 50, { jour: 10, phase: null, joursParAn: AN })).toEqual({ fish: 1 });
  });
});

describe("ce que la partie garde", () => {
  it("ne garde que les contrées et les familles entamées, et relit la pression du jour", () => {
    let g: PrelevementGarde[] = [];
    g = noterUnPrelevement(g, { contree: "a", famille: "small_game", quantite: 5, date: date(100) });
    g = noterUnPrelevement(g, { contree: "a", famille: "small_game", quantite: 5, date: date(100) });
    g = noterUnPrelevement(g, { contree: "b", famille: "wood", quantite: 20, date: date(100) });
    expect(g).toHaveLength(2);
    expect(pressionDeLaContree(g, "a", date(100))).toEqual({ small_game: expect.closeTo(1.2) });
    expect(pressionDeLaContree(g, "a", date(130)).small_game).toBeLessThan(1.2);
    expect(pressionDeLaContree(g, "c", date(100))).toEqual({});
    // Un an plus tard, le gibier est revenu : sa ligne s'efface au prélèvement suivant, le bois reste.
    g = noterUnPrelevement(g, { contree: "c", famille: "herbs", quantite: 1, date: date(100, 2) });
    expect(g.map((x) => `${x.contree}:${x.famille}`)).toEqual(["b:wood", "c:herbs"]);
  });

  it("au-delà du plafond, oublie d'abord les traces les plus légères, jamais le prélèvement du jour", () => {
    let g: PrelevementGarde[] = [];
    for (let k = 0; k < PRELEVEMENTS_SUIVIS_MAX; k++) g = noterUnPrelevement(g, { contree: `c${k}`, famille: "big_game", quantite: k === 3 ? 1 : 2, date: date(1) });
    g = noterUnPrelevement(g, { contree: "neuve", famille: "herbs", quantite: 1, date: date(1) });
    expect(g).toHaveLength(PRELEVEMENTS_SUIVIS_MAX);
    expect(g.some((x) => x.contree === "c3")).toBe(false);
    expect(g.some((x) => x.contree === "neuve")).toBe(true);
  });
});

describe("V4-79 — ce que l'histoire a laissé", () => {
  const lieu = site("bois", "taiga");
  const avec = (gibier: number, predateurs: number) => contreeDuSite(lieu, { histoire: { gibier, predateurs } });

  it("un gibier décimé par l'histoire vide les bois, le petit gibier moins que le gros ; les plantes n'en savent rien", () => {
    const d = date(AUTOMNE);
    const ordinaire = contreeDuSite(lieu);
    expect(ordinaire.histoire).toBeUndefined();
    const vide = avec(0.3, 0.4);
    expect(rang(vide, d, "big_game")).toBeLessThan(rang(ordinaire, d, "big_game"));
    expect(rang(vide, d, "predators")).toBeLessThan(rang(ordinaire, d, "predators"));
    expect(rang(vide, d, "small_game")).toBeGreaterThanOrEqual(rang(vide, d, "big_game"));
    for (const f of ["fruits", "herbs", "wood", "fish"] as const) expect(rang(vide, d, f)).toBe(rang(ordinaire, d, f));
    expect(contreeDuSite(lieu, { histoire: null })).toEqual(ordinaire);
  });
});

describe("V4-327 — la terre à bout se voit dans la réserve", () => {
  const ici = site("ici", "grassland", { climate: { mean_temp_c: 12, precipitation: 50 } });
  it("la cueillette d'un pays à la terre lessivée est plus basse qu'à côté, sur l'année", () => {
    const saine = contreeDuSite(ici);
    const lessivee = contreeDuSite(ici, { terre: "exhaustion" });
    for (const f of ["roots", "fruits", "herbs"] as const) expect(moyenne(ANNEE.map((d) => rang(lessivee, d, f)))).toBeLessThan(moyenne(ANNEE.map((d) => rang(saine, d, f))));
    // Le poisson ne doit rien aux champs.
    expect(ANNEE.map((d) => rang(lessivee, d, "fish"))).toEqual(ANNEE.map((d) => rang(saine, d, "fish")));
  });

  it("une forêt rasée n'a plus son bois ni son gros gibier", () => {
    const bois = site("bois", "temperate_deciduous_forest", { climate: { mean_temp_c: 10, precipitation: 60 } });
    const rasee = contreeDuSite(bois, { terre: "deforestation" });
    expect(rang(rasee, date(ETE), "wood")).toBeLessThan(rang(contreeDuSite(bois), date(ETE), "wood"));
    expect(moyenne(ANNEE.map((d) => rang(rasee, d, "big_game")))).toBeLessThan(moyenne(ANNEE.map((d) => rang(contreeDuSite(bois), d, "big_game"))));
  });

  it("la page de la ville suffit : sa terre à bout vient de son présent ; sans elle, comme avant", () => {
    const page = { ...ici, settlement: { ...ici.settlement, history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, land: { nature: "exhaustion" as const, since: 200 } } } } as WorldSite;
    expect(contreeDuSite(page).terre).toBe("exhaustion");
    expect(contreeDuSite(ici).terre).toBeUndefined();
    expect(contreeDuSite(ici, { terre: null })).toEqual(contreeDuSite(ici));
  });
});
