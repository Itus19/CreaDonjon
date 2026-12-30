import { describe, expect, it } from "vitest";
import { COMMANDS, LEVIES } from "@/src/core/worldgen/armes";
import { ASSIETTES, COLLECTORS, PORTES_DU_SOIN, TAX_BASES, TAX_FORMS } from "@/src/core/worldgen/finances";
import { direLaLoi } from "@/src/core/worldgen/direLaContestation";
import { phraseDeLImpot, phraseDesArmes, phraseDuSoin } from "./financesFr";

describe("l'impôt, les armes et le soin en mots — V4-340", () => {
  it("chaque combinaison se dit en une phrase entière, sans clé technique ni chiffre de trésor", () => {
    const phrases = [
      ...TAX_BASES.flatMap((base) => TAX_FORMS.flatMap((form) => COLLECTORS.map((collector) => phraseDeLImpot({ base, form, collector })))),
      ...LEVIES.flatMap((levy) => COMMANDS.map((command) => phraseDesArmes({ levy, command }))),
      ...PORTES_DU_SOIN.map((porte) => phraseDuSoin({ porte, pour: "everyone", prix: { sorte: "offering" } })),
    ];
    expect(new Set(phrases).size).toBe(phrases.length);
    for (const p of phrases) expect(p).toMatch(/^[A-ZÀ-Ý«][^_\d]*\.$/);
    for (const a of ASSIETTES) expect(direLaLoi({ sorte: "fiscal", assiette: a })).not.toMatch(/undefined|_/);
  });

  it("Marenque, et le prix d'un soin annoncé", () => {
    expect(phraseDeLImpot({ base: "gates", form: "coin", collector: "communes" })).toBe("On paie aux portes et aux péages, en pièces ; chaque commune lève sa part elle-même.");
    expect(phraseDuSoin({ porte: "school", pour: "payers", prix: { sorte: "days", jours: 3 } })).toBe("L'école de médecine, contre 3 jours de ton train de vie.");
    expect(phraseDuSoin({ porte: "temple", pour: "faithful", prix: { sorte: "offering" } })).toBe("Le temple, pour ses fidèles, contre une offrande.");
  });
});
