import { describe, expect, it } from "vitest";
import { isPsycheFacet, psycheRevealedByInsight, vuePsyche, type PsycheSource } from "./psycheDecouverte";

const personnalite = {
  poles: [
    { key: "empathy_hardness" as const, value: -60 },
    { key: "impulse_prudence" as const, value: 30 },
    { key: "curiosity_caution" as const, value: 0 },
  ],
  aspirations: [
    { id: "asp-1", text: "Venger son frère", intensity: 3, visibility: { level: "gm" as const } },
    { id: "asp-2", text: "Ouvrir une auberge", intensity: 1, visibility: { level: "public" as const } },
  ],
  lines: ["Ne trahit jamais un client"],
  limits: ["Ne lève pas la main sur un enfant"],
  speech: { register: "sec", tics: [] },
};
const convictions = { poles: [{ key: "mercy_justice" as const, value: 70 }] };

describe("isPsycheFacet — V3.2-63", () => {
  it("les facettes de psyché (ADR 0120 §7)", () => {
    for (const ok of ["pole:empathy_hardness", "worldview:mercy_justice", "aspiration:asp-1", "line:0", "limit:2", "speech"]) expect(isPsycheFacet(ok), ok).toBe(true);
    for (const ko of ["pole:inconnu", "ability:str", "line:x"]) expect(isPsycheFacet(ko), ko).toBe(false);
  });
});

describe("psycheRevealedByInsight — V3.2-63", () => {
  it("à peine réussi : le pôle le plus marqué ; à 5, l'aspiration cachée la plus forte ; à 10, une conviction et une ligne", () => {
    expect(psycheRevealedByInsight({ margin: 0, personality: personnalite, worldview: convictions, known: new Set() })).toEqual(["pole:empathy_hardness"]);
    expect(psycheRevealedByInsight({ margin: 5, personality: personnalite, worldview: convictions, known: new Set() })).toEqual(["pole:empathy_hardness", "aspiration:asp-1"]);
    expect(psycheRevealedByInsight({ margin: 12, personality: personnalite, worldview: convictions, known: new Set() })).toEqual([
      "pole:empathy_hardness",
      "aspiration:asp-1",
      "worldview:mercy_justice",
      "line:0",
    ]);
  });

  it("raté : rien ; déjà connu : le suivant ; un pôle neutre ne se perçoit pas", () => {
    expect(psycheRevealedByInsight({ margin: -1, personality: personnalite, worldview: convictions, known: new Set() })).toEqual([]);
    expect(psycheRevealedByInsight({ margin: 0, personality: personnalite, worldview: null, known: new Set(["pole:empathy_hardness"]) })).toEqual(["pole:impulse_prudence"]);
    expect(psycheRevealedByInsight({ margin: 0, personality: personnalite, worldview: null, known: new Set(["pole:empathy_hardness", "pole:impulse_prudence"]) })).toEqual([]);
  });
});

describe("vuePsyche — V3.2-63", () => {
  const sources = new Map<string, PsycheSource>([["aspiration:asp-1", "Jet de Perspicacité réussi"]]);

  it("une aspiration cachée n'apparaît qu'une fois découverte", () => {
    const avant = vuePsyche({ personality: personnalite, worldview: convictions, known: new Set(), blocsVisibles: false, sources });
    expect(avant).toBeNull();
    const apres = vuePsyche({ personality: personnalite, worldview: convictions, known: new Set(["aspiration:asp-1"]), blocsVisibles: false, sources });
    expect(apres?.aspirations).toEqual([{ id: "asp-1", texte: "Venger son frère", source: "Jet de Perspicacité réussi" }]);
    expect(JSON.stringify(apres)).not.toMatch(/auberge|Dureté|client|enfant|sec/);
  });

  it("un bloc lisible de la personne qui joue : tout sauf les aspirations réservées au MJ", () => {
    const vue = vuePsyche({ personality: personnalite, worldview: convictions, known: new Set(), blocsVisibles: true, sources });
    expect(vue?.temperament.map((t) => t.texte)).toEqual(["Dureté forte", "Impulsivité légère"]);
    expect(vue?.convictions[0]?.texte).toBe("Justice extrême");
    expect(vue?.aspirations.map((a) => a.id)).toEqual(["asp-2"]);
    expect(vue?.lignes).toEqual([{ texte: "Ne trahit jamais un client", source: "Sa page le dit" }]);
    expect(vue?.parle?.texte).toBe("sec");
  });
});

describe("vuePsyche — V3.2-154, ce qui a changé son attitude", () => {
  it("les souvenirs vus suffisent à rendre une vue, même sans autre facette", () => {
    const souvenirs = [{ texte: "Tu lui as rendu sa bourse", source: "Tu étais là, sous ses yeux" }];
    const vue = vuePsyche({ personality: personnalite, worldview: convictions, known: new Set(), blocsVisibles: false, sources: new Map(), souvenirs });
    expect(vue?.attitude).toEqual(souvenirs);
    expect(vue?.aspirations).toEqual([]);
  });
});
