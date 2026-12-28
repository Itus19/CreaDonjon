import { describe, expect, it } from "vitest";
import type { Intimates } from "./intime";
import type { RegimeValues } from "./regime";
import { EVENT_TYPES, eventsAt, eventsOfWeek, perceivedBy, sentenceEnds, type CityEvent, type EventCity } from "./events";

const neutre: RegimeValues = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };
const paisible: RegimeValues = { ...neutre, stability: 50, cohesion: 50, crime: -50, prosperity: 30, legitimacy: 40 };
const agite: RegimeValues = { ...neutre, stability: -40, cohesion: -50, crime: 50, prosperity: -30, legitimacy: -40 };

const hameau: EventCity = { seed: 7, population: 120, zone: "bourg" };
const port: EventCity = { seed: 8, population: 20_000, zone: "ville" };

function uneAnnee(city: EventCity, regime: RegimeValues): CityEvent[] {
  const out: CityEvent[] = [];
  for (let day = 0; day < 365; day++) for (let hour = 0; hour < 24; hour++) out.push(...eventsAt(city, regime, day, hour));
  return out;
}

const incidents = (events: CityEvent[]) => events.filter((e) => EVENT_TYPES.find((t) => t.key === e.key)?.incident);

describe("le catalogue (V3.2-34)", () => {
  it("compte une trentaine de types, aux clés uniques", () => {
    expect(EVENT_TYPES.length).toBeGreaterThanOrEqual(28);
    expect(new Set(EVENT_TYPES.map((t) => t.key)).size).toBe(EVENT_TYPES.length);
  });
});

describe("la fréquence", () => {
  it("même ville, même heure : mêmes événements, toujours", () => {
    expect(eventsAt(port, agite, 12, 21)).toEqual(eventsAt(port, agite, 12, 21));
  });

  it("sur un an, un hameau paisible a peu d'incidents, un port agité plusieurs par jour", () => {
    const h = incidents(uneAnnee(hameau, paisible)).length;
    const p = incidents(uneAnnee(port, agite)).length;
    expect(h).toBeLessThan(80);
    expect(p / 365).toBeGreaterThan(3);
  });
});

describe("la visibilité selon l'emprise", () => {
  it("une ville répressive a moins d'événements visibles et plus de cachés qu'une ville laxiste de même taille", () => {
    const repressive = uneAnnee(port, { ...neutre, grip: 70 });
    const laxiste = uneAnnee(port, { ...neutre, grip: -70 });
    const part = (evs: CityEvent[], v: CityEvent["visibility"]) => evs.filter((e) => e.visibility === v && !EVENT_TYPES.find((t) => t.key === e.key)?.repression).length;
    expect(part(repressive, "visible")).toBeLessThan(part(laxiste, "visible"));
    expect(part(repressive, "hidden")).toBeGreaterThan(part(laxiste, "hidden"));
  });
});

describe("l'arrestation", () => {
  const annee = uneAnnee(port, { ...agite, grip: 40 });
  const arrestations = annee.filter((e) => e.key === "arrestation");

  it("suppose un crime connu, à la même heure", () => {
    expect(arrestations.length).toBeGreaterThan(0);
    const parId = new Map(annee.map((e) => [e.id, e]));
    for (const a of arrestations) {
      const crime = parId.get(a.causeId ?? "");
      expect(crime).toBeDefined();
      expect(crime!.visibility).not.toBe("hidden");
      expect(EVENT_TYPES.find((t) => t.key === crime!.key)?.crime).toBeGreaterThan(0);
      expect(a.culpritSeed).toBe(crime!.culpritSeed);
    }
  });

  it("la peine finit", () => {
    for (const a of arrestations) {
      const fin = sentenceEnds(a);
      expect(fin).not.toBeNull();
      expect(fin!).toBeGreaterThan(a.day * 24 + a.hour);
    }
  });
});

describe("ce que le personnage perçoit", () => {
  it("un événement caché ne se voit jamais ; un événement d'une autre sorte de lieu non plus", () => {
    const evs = uneAnnee(port, agite);
    const ici = { placeType: "tavern" as const, placeKey: "taverne-du-port" };
    for (const e of evs.filter((x) => perceivedBy(x, ici, port))) {
      expect(e.visibility).not.toBe("hidden");
      expect(e.placeType).toBe("tavern");
    }
    expect(evs.some((x) => perceivedBy(x, ici, port))).toBe(true);
  });
});

describe("les événements de la semaine", () => {
  it("une foire est plus probable dans une ville prospère, une émeute dans une ville agitée", () => {
    const count = (regime: RegimeValues, key: string) => {
      let n = 0;
      for (let w = 0; w < 520; w++) n += eventsOfWeek(port, regime, w).filter((e) => e.key === key).length;
      return n;
    };
    expect(count({ ...neutre, prosperity: 80 }, "foire")).toBeGreaterThan(count({ ...neutre, prosperity: -80 }, "foire"));
    expect(count(agite, "emeute")).toBeGreaterThan(count(paisible, "emeute"));
  });
});

describe("l'intime dans les événements (V4-49)", () => {
  const present = (intimates: Intimates | null): EventCity => ({ ...port, present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, mores: [0, 0, 0, 0, 0, 0], ...(intimates ? { intimates } : {}) } });
  const compte = (city: EventCity, key: string) => uneAnnee(city, neutre).filter((e) => e.key === key).length;

  it("un couple s'affiche là où l'on accueille, une liaison se découvre là où l'on réprouve", () => {
    const [libre, stricte] = [present([8, 8, 8, 8]), present([-8, -8, -8, -8])];
    expect(compte(libre, "couple_au_grand_jour")).toBeGreaterThan(compte(stricte, "couple_au_grand_jour"));
    expect(compte(stricte, "liaison_decouverte")).toBeGreaterThan(compte(libre, "liaison_decouverte"));
    expect(compte(libre, "union_punie")).toBe(0);
  });

  it("un monde sans usages connus n'en voit aucun", () => {
    for (const key of ["couple_au_grand_jour", "liaison_decouverte", "union_punie"]) expect(compte(present(null), key)).toBe(0);
  });
});
