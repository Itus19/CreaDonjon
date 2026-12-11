import { describe, expect, it } from "vitest";
import { minutesPourReprendre, premierReveil, valeurReposCourt } from "./sleepInterrupt";
import { decideLongRest } from "./sleepRest";

const minuit = { day: 3, hour: 22, minute: 0 };

describe("le sommeil interrompu (V3.2-229, règles 2024)", () => {
  it("le premier événement qui réveille coupe la nuit à son heure", () => {
    const nuit = premierReveil({ debut: minuit, minutes: 480, perceptionPassive: 12, tirer: (fin) => (fin.hour === 1 ? { phrase: "Un loup hurle.", reveil: null } : null) });
    expect(nuit?.minutesDormies).toBe(180);
    expect(nuit?.reveil).toEqual({ day: 4, hour: 1, minute: 0 });
  });

  it("un bruit plus faible que la Perception passive ne réveille pas", () => {
    const tirer = (fin: { hour: number }) => (fin.hour === 0 ? { phrase: "Un craquement.", reveil: 15 } : null);
    expect(premierReveil({ debut: minuit, minutes: 480, perceptionPassive: 10, tirer })).toBeNull();
    expect(premierReveil({ debut: minuit, minutes: 480, perceptionPassive: 15, tirer })?.minutesDormies).toBe(120);
  });

  it("une nuit coupée à la 3e heure vaut un repos court ; avant la 1re, rien", () => {
    expect(valeurReposCourt(180)).toBe(true);
    expect(valeurReposCourt(30)).toBe(false);
  });

  it("repris aussitôt, le repos finit avec une heure de plus et vaut un repos long", () => {
    const requis = minutesPourReprendre({ dormies: 180, interruptions: 1, requis: 480 });
    expect(requis).toBe(360);
    expect(decideLongRest({ sommeil: true, minutesEcrites: null, enCombat: false, maintenant: { day: 4, hour: 1, minute: 0 }, dernierRepos: null, requis })).toEqual({ minutes: 360, repos: "applique" });
    expect(decideLongRest({ sommeil: true, minutesEcrites: 120, enCombat: false, maintenant: { day: 4, hour: 1, minute: 0 }, dernierRepos: null, requis })?.repos).toBe("trop_court");
  });

  it("à graine égale, la même nuit est coupée à la même heure", () => {
    const tirer = (fin: { day: number; hour: number }) => ((fin.day * 24 + fin.hour) % 5 === 0 ? { phrase: "Bruit.", reveil: null } : null);
    expect(premierReveil({ debut: minuit, minutes: 480, perceptionPassive: 10, tirer })).toEqual(premierReveil({ debut: minuit, minutes: 480, perceptionPassive: 10, tirer }));
  });
});

describe("V4-110 — un sourd ne se réveille pas au bruit", () => {
  it("Assourdi : le bruit de la nuit (réveil 12) ne le réveille pas, l'attaque (réveil nul) si", () => {
    const debut = { day: 1, hour: 22, minute: 0 };
    const bruit = () => ({ phrase: "Des pas dans le couloir.", reveil: 12 });
    expect(premierReveil({ debut, minutes: 480, perceptionPassive: 15, tirer: bruit })).not.toBeNull();
    expect(premierReveil({ debut, minutes: 480, perceptionPassive: 15, tirer: bruit, sourd: true })).toBeNull();
    expect(premierReveil({ debut, minutes: 480, perceptionPassive: 15, tirer: () => ({ phrase: "Une lame.", reveil: null }), sourd: true })?.minutesDormies).toBe(60);
  });
});
