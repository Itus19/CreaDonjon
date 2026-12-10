import { describe, expect, it } from "vitest";
import { convertirLignage } from "./lignages";

describe("convertirLignage (V4-58)", () => {
  it("Gnome + choix « gnome des roches » : l'espèce devient la fiche de lignage, la caractéristique la suit", () => {
    const r = convertirLignage({
      name: "Pip",
      species: { kind: "rule", key: "gnome" },
      choices: { "gnomish-lineage.lineage": ["rock-gnome"], "gnomish-lineage.ability": ["cha"], "skillful.skills": ["stealth"] },
    });
    expect(r).toEqual({
      kind: "converti",
      avant: "gnome",
      apres: "gnomish-lineage-rock-gnome",
      data: {
        name: "Pip",
        species: { kind: "rule", key: "gnomish-lineage-rock-gnome" },
        choices: { "gnomish-lineage-rock-gnome.ability": ["cha"], "skillful.skills": ["stealth"] },
      },
    });
  });

  it("Haut-elfe déjà choisi comme espèce : seule la clé de la caractéristique change", () => {
    const r = convertirLignage({ species: { kind: "rule", key: "elven-lineage-high-elf" }, choices: { "elven-lineage.ability": ["int"] } });
    expect(r).toMatchObject({ kind: "converti", data: { species: { key: "elven-lineage-high-elf" }, choices: { "elven-lineage-high-elf.ability": ["int"] } } });
  });

  it("Goliath + ascendance des nuées : l'espèce devient Saut des nuées", () => {
    const r = convertirLignage({ species: { kind: "rule", key: "goliath" }, choices: { "giant-ancestry.ancestry": ["cloud"] } });
    expect(r).toMatchObject({ kind: "converti", data: { species: { key: "giant-ancestry-clouds-jaunt" }, choices: {} } });
  });

  it("rien à faire : un humain, un personnage déjà converti, une donnée illisible", () => {
    expect(convertirLignage({ species: { kind: "rule", key: "human" }, choices: { "skillful.skills": ["stealth"] } })).toEqual({ kind: "inchange" });
    expect(convertirLignage({ species: { kind: "rule", key: "elven-lineage-drow" }, choices: { "elven-lineage-drow.ability": ["int"] } })).toEqual({ kind: "inchange" });
    expect(convertirLignage(null)).toEqual({ kind: "inchange" });
  });

  it("refuse une option inconnue ou une espèce qui contredit le choix", () => {
    expect(convertirLignage({ species: { kind: "rule", key: "elf" }, choices: { "elven-lineage.lineage": ["sea-elf"] } }).kind).toBe("refus");
    expect(convertirLignage({ species: { kind: "rule", key: "elven-lineage-drow" }, choices: { "elven-lineage.lineage": ["high-elf"] } }).kind).toBe("refus");
  });
});
