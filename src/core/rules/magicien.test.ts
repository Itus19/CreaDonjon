import { describe, expect, it } from "vitest";
import {
  contrecoupSurcharge,
  degatsSortMineurAppuye,
  sortAppuye,
  epargnesDansLaPhrase,
  freeCastKey,
  freeCastTrackers,
  lancerSansEmplacement,
  protegesFaconneur,
  surchargeDemandee,
  surchargePermise,
  emplacementDemande,
  ressourcesDesLancersGratuits,
} from "./magicien";
import { checkMemorisation } from "./spellbook";
import { resolveDamageRoll } from "./action";
import type { Rng } from "../dice/rng";

/**
 * V4-129 — le magicien complet (Évocateur) : ce que le moteur tranche, en fonctions pures.
 */

describe("Sort mineur appuyé (Évocateur 3)", () => {
  it("un sort mineur raté ou sauvegardé inflige la moitié de ses dégâts", () => {
    expect(degatsSortMineurAppuye({ actif: true, niveauDuSort: 0, degats: 11 })).toBe(5);
  });
  it("rien pour un sort de niveau 1 ou plus, ni sans l'aptitude", () => {
    // V4-118 (H5) : la fiche dit à quels sorts la règle s'applique.
    expect(sortAppuye("cantrip", 1)).toBe(false);
    expect(sortAppuye("cantrip", 0)).toBe(true);
    expect(sortAppuye("all", 3)).toBe(true);
    expect(sortAppuye("none", 0)).toBe(false);
    expect(degatsSortMineurAppuye({ actif: false, niveauDuSort: 0, degats: 11 })).toBeNull();
  });
  it("un sort mineur sans dégâts ne fait rien", () => {
    expect(degatsSortMineurAppuye({ actif: true, niveauDuSort: 0, degats: 0 })).toBeNull();
  });
});

describe("Façonneur de sorts (Évocateur 6)", () => {
  const cibles = ["a", "b", "c", "d", "e", "f"];
  it("protège au plus 1 + le niveau du sort, parmi les créatures choisies", () => {
    expect(protegesFaconneur({ actif: true, ecole: "evocation", niveauDuSort: 3, choisies: cibles })).toEqual(["a", "b", "c", "d"]);
  });
  it("seulement un sort d'évocation", () => {
    expect(protegesFaconneur({ actif: true, ecole: "conjuration", niveauDuSort: 3, choisies: cibles })).toEqual([]);
    expect(protegesFaconneur({ actif: true, ecole: "Evocation", niveauDuSort: 1, choisies: cibles })).toEqual(["a", "b"]);
  });
  it("rien sans l'aptitude", () => {
    expect(protegesFaconneur({ actif: false, ecole: "evocation", niveauDuSort: 3, choisies: cibles })).toEqual([]);
  });
  it("la phrase nomme les épargnés : « en épargnant Mira », « sauf le chevalier »", () => {
    const presents = ["Mira", "le chevalier", "Gobelin chef"];
    expect(epargnesDansLaPhrase("je lance une boule de feu sur les gobelins en épargnant Mira", presents)).toEqual(["Mira"]);
    expect(epargnesDansLaPhrase("boule de feu, sauf le chevalier et Mira", presents)).toEqual(["Mira", "le chevalier"]);
    expect(epargnesDansLaPhrase("boule de feu sur Mira et le chevalier", presents)).toEqual([]);
    expect(epargnesDansLaPhrase("j'épargne Mira de ma boule de feu", presents)).toEqual(["Mira"]);
  });
  it("un nom entier, jamais le début d'un autre présent (V4-134)", () => {
    const groupe = ["Gobelin", "Gobelin 2", "Gobelin chef", "Mira"];
    expect(epargnesDansLaPhrase("boule de feu en épargnant Gobelin 2", groupe)).toEqual(["Gobelin 2"]);
    expect(epargnesDansLaPhrase("boule de feu en épargnant le gobelin chef et Gobelin", groupe)).toEqual(["Gobelin", "Gobelin chef"]);
    expect(epargnesDansLaPhrase("boule de feu en épargnant Miranda", groupe)).toEqual([]);
  });
});

describe("Surcharge (Évocateur 14)", () => {
  it("la phrase la demande", () => {
    expect(surchargeDemandee("je surcharge ma boule de feu")).toBe(true);
    expect(surchargeDemandee("boule de feu à pleine puissance")).toBe(true);
    expect(surchargeDemandee("boule de feu en surcharge")).toBe(true);
    expect(surchargeDemandee("boule de feu sur les gobelins")).toBe(false);
  });
  it("un sort de magicien à dégâts, emplacement de niveau 1 à 5", () => {
    const base = { actif: true, sortDeMagicien: true, aDesDegats: true };
    expect(surchargePermise({ ...base, niveauEmplacement: 3 })).toBe(true);
    expect(surchargePermise({ ...base, niveauEmplacement: 6 })).toBe(false);
    expect(surchargePermise({ ...base, niveauEmplacement: 0 })).toBe(false);
    expect(surchargePermise({ ...base, aDesDegats: false, niveauEmplacement: 3 })).toBe(false);
    expect(surchargePermise({ ...base, sortDeMagicien: false, niveauEmplacement: 3 })).toBe(false);
  });
  it("le contrecoup : rien la première fois, puis 2d12, 3d12… par niveau d'emplacement", () => {
    expect(contrecoupSurcharge(0, 3)).toBeNull();
    expect(contrecoupSurcharge(1, 3)).toEqual({ count: 6, faces: 12 });
    expect(contrecoupSurcharge(2, 3)).toEqual({ count: 9, faces: 12 });
    expect(contrecoupSurcharge(1, 1)).toEqual({ count: 2, faces: 12 });
  });
  it("les dés au maximum", () => {
    const rng: Rng = { nextInt: () => 0 };
    const r = resolveDamageRoll({ formula: "8d6", critical: false, maximize: true }, rng);
    expect(r.total).toBe(48);
  });
});

describe("Lancer sans emplacement (Maîtrise des sorts 18, Sorts de prédilection 20)", () => {
  const maitrise = { key: "magic-missile", freeCast: { uses: "at_will" as const, refresh: "long_rest" as const } };
  const predilection = { key: "counterspell", freeCast: { uses: 1, refresh: "short_rest" as const } };
  it("à volonté au niveau du sort, jamais au-dessus", () => {
    expect(lancerSansEmplacement({ accorde: maitrise, utilises: 0, niveauDuSort: 1, niveauEmplacement: 1, emplacementDemande: false, maitrise: 6 })).toEqual({ gratuit: true, ressource: null });
    expect(lancerSansEmplacement({ accorde: maitrise, utilises: 0, niveauDuSort: 1, niveauEmplacement: 2, emplacementDemande: false, maitrise: 6 })).toEqual({ gratuit: false, ressource: null });
  });
  it("une fois par repos, puis l'emplacement", () => {
    expect(lancerSansEmplacement({ accorde: predilection, utilises: 0, niveauDuSort: 3, niveauEmplacement: 3, emplacementDemande: false, maitrise: 6 })).toEqual({ gratuit: true, ressource: freeCastKey("counterspell") });
    expect(lancerSansEmplacement({ accorde: predilection, utilises: 1, niveauDuSort: 3, niveauEmplacement: 3, emplacementDemande: false, maitrise: 6 })).toEqual({ gratuit: false, ressource: null });
  });
  it("le joueur qui demande un emplacement le garde pour plus tard", () => {
    expect(lancerSansEmplacement({ accorde: predilection, utilises: 0, niveauDuSort: 3, niveauEmplacement: 3, emplacementDemande: true, maitrise: 6 })).toEqual({ gratuit: false, ressource: null });
    expect(emplacementDemande("je lance contresort avec un emplacement")).toBe(true);
    expect(emplacementDemande("je lance contresort")).toBe(false);
  });
  it("des usages égaux au bonus de maîtrise (Initié à la magie et consorts)", () => {
    const pb = { key: "misty-step", freeCast: { uses: "proficiency" as const, refresh: "long_rest" as const } };
    expect(lancerSansEmplacement({ accorde: pb, utilises: 2, niveauDuSort: 2, niveauEmplacement: 2, emplacementDemande: false, maitrise: 3 }).gratuit).toBe(true);
    expect(lancerSansEmplacement({ accorde: pb, utilises: 3, niveauDuSort: 2, niveauEmplacement: 2, emplacementDemande: false, maitrise: 3 }).gratuit).toBe(false);
  });
  it("le repos recharge les usages comptés, pas l'à-volonté", () => {
    expect(freeCastTrackers([maitrise, predilection, { key: "shield" }])).toEqual([{ key: "free-cast:counterspell", recharge: "short_rest" }]);
  });
});

describe("Mémorisation de sort (Magicien 5)", () => {
  const sc = {
    known: ["shield", "mage-armor", "feather-fall", "sleep"].map((key) => ({ ref: { kind: "rule" as const, key }, origin: "spellbook" })),
    prepared: ["shield", "mage-armor"],
  };
  it("un échange au plus", () => {
    expect(checkMemorisation({ spellcasting: sc, prepared: ["shield", "feather-fall"] })).toBe(true);
    expect(checkMemorisation({ spellcasting: sc, prepared: ["shield", "mage-armor"] })).toBe(true);
    expect(checkMemorisation({ spellcasting: sc, prepared: ["feather-fall", "sleep"] })).toBe(false);
    expect(checkMemorisation({ spellcasting: sc, prepared: ["shield", "mage-armor", "sleep"] })).toBe(false);
  });
});

describe("Évocation améliorée (Évocateur 10)", () => {
  it("le modificateur d'Intelligence s'ajoute aux dégâts d'un sort d'évocation, pas aux autres", async () => {
    const { rollBonus } = await import("./sheet");
    const sheet = { rollModifiers: [{ target: "damage.spell.school.evocation", op: "add" as const, value: 5, source: "evoker-empowered-evocation", label: "Évocation améliorée", layer: 4 as const }] };
    expect(rollBonus(sheet as never, { roll: "damage", kind: "spell", school: "Evocation" }).value).toBe(5);
    expect(rollBonus(sheet as never, { roll: "damage", kind: "spell", school: "Conjuration" }).value).toBe(0);
    expect(rollBonus(sheet as never, { roll: "damage", kind: "spell" }).value).toBe(0);
  });
});

describe("V4-110 — Maître des ombres : invisibilité gratuite dans la lumière faible ou les ténèbres", () => {
  const ombres = { key: "invisibility", freeCast: { uses: "at_will" as const, refresh: "long_rest" as const, in_lighting: ["dim" as const, "dark" as const] } };
  const base = { accorde: ombres, utilises: 0, niveauDuSort: 2, niveauEmplacement: 2, emplacementDemande: false, maitrise: 3 };
  it("dans la pénombre ou le noir : gratuit ; en pleine lumière : il faut un emplacement ; lumière inconnue : gratuit", () => {
    expect(lancerSansEmplacement({ ...base, lumiere: "dim" }).gratuit).toBe(true);
    expect(lancerSansEmplacement({ ...base, lumiere: "dark" }).gratuit).toBe(true);
    expect(lancerSansEmplacement({ ...base, lumiere: "bright" }).gratuit).toBe(false);
    expect(lancerSansEmplacement(base).gratuit).toBe(true);
  });
});

describe("V4-197 (Échappatoire brumeuse) — les usages gratuits comme ressources d'activation", () => {
  it("un compteur par sort (ou par réserve partagée), à son nombre d'usages ; l'à-volonté n'en donne aucun", () => {
    expect(
      ressourcesDesLancersGratuits([
        { key: "sort-de-saut", freeCast: { uses: 3, refresh: "long_rest" } },
        { key: "sort-libre", freeCast: { uses: "at_will", refresh: "long_rest" } },
        { key: "sans-gratuit" },
      ]),
    ).toEqual([{ key: "free-cast:sort-de-saut", max: 3 }]);
  });
});
