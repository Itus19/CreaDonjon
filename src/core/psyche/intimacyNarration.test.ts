import { describe, expect, it } from "vitest";
import { intimacyNarration } from "./intimacyNarration";
import { zPersonalityBlockData } from "../schemas/blocks/personality";

function facette(valeurs: Partial<Record<"modesty" | "commitment" | "nudity_self" | "nudity_seen", number>>) {
  return zPersonalityBlockData.parse({ __v: 1, poles: [], intimacy: valeurs }).intimacy;
}

describe("V3.2-137 — la consigne d'intimité du récit", () => {
  it("sans facette, ou toute au milieu, rien n'est dit", () => {
    expect(intimacyNarration(null)).toBeNull();
    expect(intimacyNarration(undefined)).toBeNull();
    expect(intimacyNarration(facette({}))).toBeNull();
    expect(intimacyNarration(facette({ nudity_seen: 10, modesty: -11 }))).toBeNull();
  });

  it("une personne habituée à la nudité la décrit sans s'arrêter, une personne surprise se trouble", () => {
    const habituee = intimacyNarration(facette({ nudity_seen: 70 }));
    expect(habituee).toContain("Nudité des autres : habitude très forte");
    expect(habituee).toContain("sans s'y arrêter");
    const surprise = intimacyNarration(facette({ nudity_seen: -40 }));
    expect(surprise).toContain("Nudité des autres : surprise nette");
    expect(surprise).toContain("trouble");
  });

  it("nomme une bande, jamais le nombre", () => {
    const texte = intimacyNarration(facette({ modesty: -25, commitment: 45, nudity_self: 90, nudity_seen: -80 })) ?? "";
    expect(texte).not.toMatch(/\d/);
    expect(texte).toContain("Pudeur légère");
    expect(texte).toContain("Légèreté nette");
    expect(texte).toContain("Sa propre nudité : aisance très forte");
  });

  it("les penchants marqués seulement, dans un ordre fixe", () => {
    const texte = intimacyNarration(facette({ commitment: -50, nudity_seen: 50 })) ?? "";
    expect(texte.indexOf("Nudité des autres")).toBeLessThan(texte.indexOf("Engagement"));
    expect(texte).not.toContain("Pudeur");
  });
});
