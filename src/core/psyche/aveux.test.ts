import { describe, expect, it } from "vitest";
import { confidencesPossibles, jugerAveu, souvenirsVusParLui, texteDesConfidences } from "./aveux";

const personnalite = {
  aspirations: [
    { id: "asp-1", text: "Venger son frère", intensity: 3, visibility: { level: "gm" } },
    { id: "asp-2", text: "Ouvrir une auberge", intensity: 1, visibility: { level: "public" } },
  ],
  lines: ["Ne trahit jamais un client"],
  limits: ["Ne lève pas la main sur un enfant"],
};

describe("confidencesPossibles — V3.2-154", () => {
  it("chaque aspiration, ligne et limite inconnue, avec son repère (la facette elle-même)", () => {
    expect(confidencesPossibles({ personality: personnalite, known: new Set(), lisibles: { bloc: false } })).toEqual([
      { repere: "aspiration:asp-1", texte: "Venger son frère" },
      { repere: "aspiration:asp-2", texte: "Ouvrir une auberge" },
      { repere: "line:0", texte: "Ne trahit jamais un client" },
      { repere: "limit:0", texte: "Ne lève pas la main sur un enfant" },
    ]);
  });

  it("ce qui est déjà découvert, ou lisible sur sa page, ne se confie plus", () => {
    expect(confidencesPossibles({ personality: personnalite, known: new Set(["aspiration:asp-1", "limit:0"]), lisibles: { bloc: false } }).map((c) => c.repere)).toEqual([
      "aspiration:asp-2",
      "line:0",
    ]);
    // Bloc lisible : lignes, limites et aspirations publiques sont connues ; reste l'aspiration réservée au MJ.
    expect(confidencesPossibles({ personality: personnalite, known: new Set(), lisibles: { bloc: true } }).map((c) => c.repere)).toEqual(["aspiration:asp-1"]);
  });

  it("le texte des secrets cite chaque élément par son repère, et rien sans élément", () => {
    const texte = texteDesConfidences(confidencesPossibles({ personality: personnalite, known: new Set(["aspiration:asp-2", "line:0", "limit:0"]), lisibles: { bloc: false } }));
    expect(texte).toContain("[aspiration:asp-1] Venger son frère");
    expect(texte).toMatch(/npc_confide/);
    expect(texteDesConfidences([])).toBeNull();
  });
});

describe("jugerAveu — V3.2-154", () => {
  it("un repère de sa fiche, encore inconnu : la facette est découverte", () => {
    expect(jugerAveu({ repere: "aspiration:asp-1", personality: personnalite, known: new Set() })).toEqual({ ok: true, facette: "aspiration:asp-1" });
    expect(jugerAveu({ repere: " limit:0 ", personality: personnalite, known: new Set() })).toEqual({ ok: true, facette: "limit:0" });
  });

  it("un repère inventé, hors de sa fiche ou d'une autre forme : refusé", () => {
    for (const repere of ["aspiration:asp-9", "line:3", "limit:1", "pole:empathy_hardness", "Venger son frère", ""]) {
      expect(jugerAveu({ repere, personality: personnalite, known: new Set() }), repere).toEqual({ ok: false, raison: "repere_inconnu" });
    }
    expect(jugerAveu({ repere: "aspiration:asp-1", personality: null, known: new Set() })).toEqual({ ok: false, raison: "repere_inconnu" });
  });

  it("déjà connu : rien de nouveau", () => {
    expect(jugerAveu({ repere: "line:0", personality: personnalite, known: new Set(["line:0"]) })).toEqual({ ok: false, raison: "deja_connu" });
  });
});

describe("souvenirsVusParLui — V3.2-154", () => {
  const tour = "11111111-1111-1111-1111-111111111111";
  const souvenir = (s: Partial<{ summary: string; origin: string; session_event_id: string | null; deltas: unknown }>) => ({
    summary: "Tu lui as rendu sa bourse",
    origin: "ai",
    session_event_id: tour,
    deltas: { friendship_hostility: 5 },
    ...s,
  });

  it("seulement les souvenirs nés d'un geste du personnage pendant un tour où ce PNJ était là", () => {
    const lus = souvenirsVusParLui([
      souvenir({}),
      souvenir({ summary: "Tu l'as insulté", origin: "player" }),
      souvenir({ summary: "Écrit par le MJ", origin: "gm", session_event_id: null }),
      souvenir({ summary: "Héritage", origin: "system", session_event_id: null }),
      souvenir({ summary: "Intrigue", origin: "system", session_event_id: tour }),
      souvenir({ summary: "Hors tour", origin: "ai", session_event_id: null }),
    ]);
    expect(lus.map((s) => s.texte)).toEqual(["Tu lui as rendu sa bourse", "Tu l'as insulté"]);
  });

  it("une façade seule (aucun ressenti changé) ne se montre jamais : elle trahirait qu'il feint (ADR 0111)", () => {
    expect(souvenirsVusParLui([souvenir({ summary: "Se met à feindre", deltas: {} }), souvenir({ deltas: { friendship_hostility: 0 } })])).toEqual([]);
  });

  it("ni chiffre ni axe dans la vue : la cause seule", () => {
    const vue = souvenirsVusParLui([souvenir({})]);
    expect(JSON.stringify(vue)).not.toMatch(/friendship|5/);
    expect(vue[0]?.source).toBeTruthy();
  });
});

describe("souvenirsVusParLui — V3.2-157, tour annulé", () => {
  const tour = "11111111-1111-1111-1111-111111111111";
  const autre = "33333333-3333-3333-3333-333333333333";
  it("un geste dont le tour a été annulé ne se montre plus ; les autres tours restent", () => {
    const lus = souvenirsVusParLui([
      { summary: "Tour annulé : Tu lui as rendu sa bourse.", origin: "system", session_event_id: tour, deltas: { trust_distrust: -8 } },
      { summary: "Tu lui as rendu sa bourse.", origin: "ai", session_event_id: tour, deltas: { trust_distrust: 8 } },
      { summary: "Tu l'as remercié.", origin: "ai", session_event_id: autre, deltas: { friendship_hostility: 3 } },
    ]);
    expect(lus.map((s) => s.texte)).toEqual(["Tu l'as remercié."]);
  });
});
