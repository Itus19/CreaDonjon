import { describe, expect, it } from "vitest";
import { REPUBLICAN_CALENDAR } from "../calendar/defaultCalendar";
import { anneeDesNouvelles } from "../rules/scene";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { eventsOfWeek, EVENT_TYPES, villeDEvenements, facteurDuPresent } from "./events";
import { loiDeLaVille, phraseDeLaGarde } from "./loi";
import type { RegimeValues } from "./regime";
import type { Trone } from "./succession";
import { anneeDuJour, nouvelleDuTrone, troneSu, troneSuIci, zeleDuTrone } from "./troneEnVille";

const neutre: RegimeValues = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };

const CALME: Trone = { law: "primogeniture", heirs: "all" };
const DISPUTE: Trone = { law: "election", heirs: "all", trouble: { kind: "crisis", since: 1203, reason: "disputed_vote", source: "succession:1203:etat-1:crisis" } };
const REGENCE: Trone = { law: "primogeniture", heirs: "men", trouble: { kind: "regency", since: 1201, reason: null, source: "succession:1201:etat-1:regency" } };

/** La capitale d'un État : dix mille âmes. `throne` absent : un monde d'avant les trônes. */
function capitale(throne?: Trone, seed = 11): SettlementBlockData {
  return zSettlementBlockData.parse({
    __v: 1,
    seed,
    population: 10_000,
    zone: "ville",
    wealth: "correcte",
    biome: "temperate_deciduous_forest",
    history_present: { stability: 0.5, famine: null, epidemic: null, war: null, refugees: 0, ...(throne ? { throne } : {}) },
  });
}

const compte = (ville: SettlementBlockData, key: string, semaines = 104): number => {
  let n = 0;
  for (let w = 0; w < semaines; w++) n += eventsOfWeek(villeDEvenements(ville), neutre, w).filter((e) => e.key === key).length;
  return n;
};

describe("V4-325 — un trône en trouble se sent dans la ville", () => {
  it("dans la capitale d'un État au trône disputé, la garde est plus zélée qu'en temps calme, et le dit", () => {
    for (let seed = 0; seed < 50; seed++) {
      const calme = loiDeLaVille(capitale(CALME, seed));
      const dispute = loiDeLaVille(capitale(DISPUTE, seed));
      const regence = loiDeLaVille(capitale(REGENCE, seed));
      expect(dispute.zele).toBeGreaterThan(calme.zele);
      expect(regence.zele).toBeGreaterThan(calme.zele);
      expect(dispute.zele).toBeGreaterThan(regence.zele - 1e-9);
    }
    expect(phraseDeLaGarde(loiDeLaVille(capitale(DISPUTE)))).toMatch(/trône est disputé/);
    expect(phraseDeLaGarde(loiDeLaVille(capitale(CALME)))).not.toMatch(/trône/);
  });

  it("on y ferme les portes à la nuit et l'on y recrute, avec la raison ; jamais en temps calme", () => {
    const portes = EVENT_TYPES.find((t) => t.key === "portes_closes")!;
    const recrue = EVENT_TYPES.find((t) => t.key === "recrutement")!;
    expect(portes.phrase).toMatch(/portes/);
    expect(portes.phrase).toMatch(/trône/);
    expect(recrue.phrase).toMatch(/recrut/);
    expect(compte(capitale(DISPUTE), "portes_closes")).toBeGreaterThan(20);
    expect(compte(capitale(DISPUTE), "recrutement")).toBeGreaterThan(5);
    expect(compte(capitale(REGENCE), "recrutement")).toBe(0);
    expect(compte(capitale(CALME), "portes_closes")).toBe(0);
    expect(compte(capitale(CALME), "recrutement")).toBe(0);
  });

  it("un monde sans trône se comporte comme avant", () => {
    const sans = capitale(undefined);
    expect(zeleDuTrone(sans.history_present?.throne)).toBe(0);
    expect(compte(sans, "portes_closes")).toBe(0);
    expect(compte(sans, "recrutement")).toBe(0);
    expect(facteurDuPresent("portes_closes", undefined)).toBe(0);
    expect(phraseDeLaGarde(loiDeLaVille(sans))).not.toMatch(/trône/);
    // Les autres événements gardent leurs tirages.
    const autres = (v: SettlementBlockData) => Array.from({ length: 52 }, (_, w) => eventsOfWeek(villeDEvenements(v), neutre, w).filter((e) => e.key !== "portes_closes" && e.key !== "recrutement").map((e) => e.id)).flat();
    expect(autres(capitale(DISPUTE))).toEqual(autres(sans));
  });
});

describe("V4-325 — une nouvelle de succession n'est sue qu'après son délai de route", () => {
  // L'an 1203 commence au jour de scène 100 ; une année de 360 jours.
  const annee = { an: 1203, premierJour: 100, longueur: 360 };

  it("l'année d'un jour de scène", () => {
    expect(anneeDuJour(annee, 100)).toEqual({ an: 1203, debutHeure: 2400 });
    expect(anneeDuJour(annee, 99)).toEqual({ an: 1202, debutHeure: -6240 });
    expect(anneeDuJour(annee, 470)).toEqual({ an: 1204, debutHeure: 460 * 24 });
  });

  it("l'année des nouvelles se lit au calendrier", () => {
    const cal = { ...REPUBLICAN_CALENDAR, currentDate: { year: 1200, month: 1, day: 16, precision: "day" as const, end: null, label: null } };
    const a = anneeDesNouvelles(1, cal)!;
    expect(a).toMatchObject({ an: 1200, premierJour: -14 });
    expect(anneeDuJour(a, a.premierJour + a.longueur).an).toBe(1201);
    expect(anneeDesNouvelles(1, { ...cal, currentDate: { ...cal.currentDate, month: null, day: null, precision: "year" as const } })).toBeUndefined();
  });

  it("une ville à cent heures de la capitale ne sait le trouble de l'année qu'au bout de cent heures", () => {
    const debut = 100 * 24;
    expect(troneSu({ trone: DISPUTE, delai: 100, heure: debut + 99, annee }).trouble).toBeUndefined();
    expect(troneSu({ trone: DISPUTE, delai: 100, heure: debut + 100, annee }).trouble?.kind).toBe("crisis");
    // La loi, elle, se sait toujours.
    expect(troneSu({ trone: DISPUTE, delai: 100, heure: debut + 1, annee }).law).toBe("election");
    // La capitale le sait aussitôt ; une ville que rien ne relie, jamais dans l'année.
    expect(troneSu({ trone: DISPUTE, delai: 0, heure: debut, annee }).trouble).toBeDefined();
    expect(troneSu({ trone: DISPUTE, delai: null, heure: debut + 5_000, annee }).trouble).toBeUndefined();
    // Un trouble d'une année passée est su partout ; sans carte ni calendrier, tout se sait comme avant.
    expect(troneSu({ trone: REGENCE, delai: null, heure: debut, annee }).trouble?.kind).toBe("regency");
    expect(troneSu({ trone: DISPUTE, delai: undefined, heure: debut, annee }).trouble).toBeDefined();
    expect(troneSu({ trone: DISPUTE, delai: 100, heure: debut, annee: undefined }).trouble).toBeDefined();
  });

  it("les délais gardés par la scène ne valent que pour leur ville", () => {
    const delais = { cityId: "ville-1", week: 0, heures: {}, trone: 100, annee };
    expect(troneSuIci(DISPUTE, delais, "ville-1", 2400 + 10).trouble).toBeUndefined();
    expect(troneSuIci(DISPUTE, delais, "ville-2", 2400 + 10).trouble).toBeDefined();
    expect(troneSuIci(DISPUTE, undefined, "ville-1", 2400 + 10).trouble).toBeDefined();
  });

  it("« Demander les nouvelles » dit qui gouverne, depuis quand, et la loi", () => {
    expect(nouvelleDuTrone(DISPUTE, "Valmont")).toMatch(/^Personne ne tient vraiment le trône de Valmont : il est disputé depuis l'an 1203 : le vote est contesté\. ./);
    expect(nouvelleDuTrone(REGENCE, null)).toMatch(/^Au trône, une régence gouverne depuis l'an 1201/);
    expect(nouvelleDuTrone(CALME, "Valmont")).toMatch(/^Le trône de Valmont est tenu/);
  });
});
