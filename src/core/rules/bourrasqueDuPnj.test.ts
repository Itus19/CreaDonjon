import { describe, expect, it } from "vitest";
import { viseeDeBourrasque } from "./bourrasqueDuPnj";

const base = { lanceur: { x: 0, y: 0 }, pj: { x: 9, y: 0 }, flammePj: false, armeAuContact: false, gaz: [] };

describe("viseeDeBourrasque (V4-187, PNJ en solo)", () => {
  it("souffle la flamme du personnage à 18 m au plus", () => {
    expect(viseeDeBourrasque({ ...base, flammePj: true })).toEqual({ vers: { x: 9, y: 0 }, raison: "flamme" });
    expect(viseeDeBourrasque({ ...base, flammePj: true, pj: { x: 19, y: 0 } })).toBeNull();
  });

  it("chasse un gaz adverse qui couvre le lanceur ou ses alliés, pas le sien", () => {
    const gaz = { centre: { x: 0, y: 6 }, couvreLesSiens: true, desSiens: false };
    expect(viseeDeBourrasque({ ...base, gaz: [gaz] })).toEqual({ vers: { x: 0, y: 6 }, raison: "gaz" });
    expect(viseeDeBourrasque({ ...base, gaz: [{ ...gaz, desSiens: true }] })).toBeNull();
    expect(viseeDeBourrasque({ ...base, gaz: [{ ...gaz, couvreLesSiens: false }] })).toBeNull();
    expect(viseeDeBourrasque({ ...base, gaz: [{ ...gaz, centre: { x: 0, y: 20 } }] })).toBeNull();
  });

  it("repousse le personnage au contact quand le lanceur ne frappe pas au corps à corps", () => {
    expect(viseeDeBourrasque({ ...base, pj: { x: 1.5, y: 0 } })).toEqual({ vers: { x: 1.5, y: 0 }, raison: "contact" });
    expect(viseeDeBourrasque({ ...base, pj: { x: 1.5, y: 1.5 } })?.raison).toBe("contact");
    expect(viseeDeBourrasque({ ...base, pj: { x: 1.5, y: 0 }, armeAuContact: true })).toBeNull();
    expect(viseeDeBourrasque({ ...base, pj: { x: 4.5, y: 0 } })).toBeNull();
  });

  it("la flamme passe avant le gaz, le gaz avant le contact", () => {
    const gaz = { centre: { x: 0, y: 6 }, couvreLesSiens: true, desSiens: false };
    expect(viseeDeBourrasque({ ...base, pj: { x: 1.5, y: 0 }, flammePj: true, gaz: [gaz] })?.raison).toBe("flamme");
    expect(viseeDeBourrasque({ ...base, pj: { x: 1.5, y: 0 }, gaz: [gaz] })?.raison).toBe("gaz");
  });
});
