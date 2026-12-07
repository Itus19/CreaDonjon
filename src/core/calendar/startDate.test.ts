import { describe, expect, it } from "vitest";
import { GREGORIAN_CALENDAR, REPUBLICAN_CALENDAR } from "./defaultCalendar";
import { seasonOfDate, startCalendar, startDate } from "./startDate";

describe("V3.2-184 — la date de départ d'une partie", () => {
  it("date exacte : le jour et le mois choisis, à l'année donnée, ramenés dans le mois", () => {
    expect(startDate({ mode: "exact", month: 12, day: 7 }, GREGORIAN_CALENDAR, 355, 1)).toMatchObject({ year: 355, month: 12, day: 7, precision: "day" });
    expect(startDate({ mode: "exact", month: 2, day: 31 }, GREGORIAN_CALENDAR, 355, 1)).toMatchObject({ month: 2, day: 28 });
  });

  it("aléatoire : la même graine redonne la même date, une autre graine en donne d'autres", () => {
    const a = startDate({ mode: "random" }, GREGORIAN_CALENDAR, 355, 42);
    expect(startDate({ mode: "random" }, GREGORIAN_CALENDAR, 355, 42)).toEqual(a);
    const autres = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(startDate({ mode: "random" }, GREGORIAN_CALENDAR, 355, i))));
    expect(autres.size).toBeGreaterThan(10);
    expect(a.year).toBe(355);
  });

  it("par saison : le jour tiré est toujours dans la saison choisie", () => {
    for (const season of ["winter", "spring", "summer", "autumn"] as const) {
      for (let graine = 0; graine < 30; graine++) {
        const d = startDate({ mode: "season", season }, GREGORIAN_CALENDAR, 355, graine);
        expect(seasonOfDate(d, GREGORIAN_CALENDAR)).toBe(season);
      }
    }
  });

  it("la saison suit le mois le plus froid du calendrier : décembre est en hiver, juillet en été, Nivôse en hiver", () => {
    expect(seasonOfDate({ month: 12, day: 25 }, GREGORIAN_CALENDAR)).toBe("winter");
    expect(seasonOfDate({ month: 7, day: 15 }, GREGORIAN_CALENDAR)).toBe("summer");
    expect(seasonOfDate({ month: 4, day: 15 }, REPUBLICAN_CALENDAR)).toBe("winter");
  });

  it("le calendrier de départ : la forme du modèle, sans ère, et la date du jour tirée", () => {
    const c = startCalendar("republican", { mode: "exact", month: 3, day: 17 }, 1, 7);
    expect(c.months[2]?.name).toBe("Frimaire");
    expect(c.eras).toEqual([]);
    expect(c.currentDate).toMatchObject({ year: 1, month: 3, day: 17, precision: "day" });
  });
});
