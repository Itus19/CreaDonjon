import { describe, expect, it } from "vitest";
import {
  SEUIL_APPUI_LONG_MS,
  TOLERANCE_APPUI_PX,
  appuiLongAtteint,
  deplacementAnnuleAppui,
  lignesMonteeEnNiveau,
  paragraphesFiche,
  pastillesFiche,
} from "./ficheCourte";

const sort = {
  level: 1,
  school: "Divination",
  classes: ["ranger"],
  casting_time: { unit: "bonus_action", amount: 1 },
  range: { kind: "distance", value: 27, unit: "m" },
  duration: { unit: "hour", amount: 1 },
  concentration: true,
  components: ["V"],
  ritual: false,
};

describe("appui long", () => {
  it("se déclenche au seuil de 500 ms, pas avant", () => {
    expect(SEUIL_APPUI_LONG_MS).toBe(500);
    expect(appuiLongAtteint(499)).toBe(false);
    expect(appuiLongAtteint(500)).toBe(true);
  });

  it("est annulé quand le doigt glisse au-delà de la tolérance (c'est un défilement)", () => {
    expect(deplacementAnnuleAppui(0, 0)).toBe(false);
    expect(deplacementAnnuleAppui(TOLERANCE_APPUI_PX, 0)).toBe(false);
    expect(deplacementAnnuleAppui(3, TOLERANCE_APPUI_PX + 1)).toBe(true);
    expect(deplacementAnnuleAppui(-(TOLERANCE_APPUI_PX + 1), 0)).toBe(true);
  });
});

describe("pastillesFiche", () => {
  it("compose coût, portée, durée, composantes et concentration d'un sort", () => {
    const p = pastillesFiche([{ blockType: "spell_casting", data: sort }]);
    expect(p).toEqual([
      { cle: "cout", valeur: "Action bonus" },
      { cle: "portee", valeur: "27 m" },
      { cle: "duree", valeur: "1 heure" },
      { cle: "composantes", valeur: "V" },
      { cle: "concentration", valeur: null },
    ]);
  });

  it("n'ajoute pas de concentration ni de rituel quand le sort n'en est pas", () => {
    const p = pastillesFiche([{ blockType: "spell_casting", data: { ...sort, concentration: false, duration: { unit: "instantaneous" } } }]);
    expect(p.map((x) => x.cle)).toEqual(["cout", "portee", "duree", "composantes"]);
    const r = pastillesFiche([{ blockType: "spell_casting", data: { ...sort, ritual: true } }]);
    expect(r.map((x) => x.cle)).toContain("rituel");
  });

  it("rend une liste vide sans bloc d'incantation ou avec un bloc illisible", () => {
    expect(pastillesFiche([])).toEqual([]);
    expect(pastillesFiche([{ blockType: "spell_casting", data: { nimporte: "quoi" } }])).toEqual([]);
  });
});

describe("paragraphesFiche", () => {
  it("rend un paragraphe par segment, sans le gras du SRD", () => {
    const blocs = [{ blockType: "description", data: { segments: [{ text: "Tu **marques** une créature." }, { text: "  " }, { text: "Seconde." }] } }];
    expect(paragraphesFiche(blocs)).toEqual(["Tu marques une créature.", "Seconde."]);
  });

  it("rend rien sans description", () => {
    expect(paragraphesFiche([])).toEqual([]);
    expect(paragraphesFiche([{ blockType: "description", data: null }])).toEqual([]);
  });
});

describe("lignesMonteeEnNiveau", () => {
  it("trie la table par niveau d'emplacement et garde la valeur", () => {
    const blocs = [{ blockType: "scaling", data: { axis: "slot_level", base: 3, rule: null, table: { "5": "24 h", "3": "8 h" } } }];
    expect(lignesMonteeEnNiveau(blocs)).toEqual({ axe: "slot_level", lignes: [{ niveau: 3, valeur: "8 h" }, { niveau: 5, valeur: "24 h" }] });
  });

  it("rend null sans table", () => {
    expect(lignesMonteeEnNiveau([])).toBeNull();
    expect(lignesMonteeEnNiveau([{ blockType: "scaling", data: { axis: "slot_level", base: 1, rule: null, table: null } }])).toBeNull();
  });
});
