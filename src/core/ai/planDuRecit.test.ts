import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { jugerDetailDeLaPiece, planPourLeRecit } from "./planDuRecit";

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
const meuble = (id: string, landmark: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark, x, y, w, d, blocksSight: false, cover: "half", glyph, ...more,
});
/** Une salle commune de 12 × 8 m : un comptoir au nord, une cheminée à l'est, la porte au sud, la cuisine à l'ouest. */
const salle: SpacePlan = {
  width: 12,
  depth: 8,
  exits: [
    { to: "dehors", side: "south", at: 5, width: 1.5 },
    { to: "cuisine", side: "west", at: 2, width: 1 },
  ],
  furniture: [meuble("comptoir-1", "le comptoir", 2, 0.5, 4, 1), meuble("cheminee-1", "la cheminée", 11, 3, 1, 2), meuble("table-1", "une table", 6, 5, 2, 1, { broken: true })],
  unplaced: [],
};
const nomDeSortie = (to: string) => (to === "dehors" ? "l'extérieur" : to === "cuisine" ? "la cuisine" : null);
const at = { pj: { x: 4, y: 2.5 }, garin: { x: 10.25, y: 4 } };

describe("le plan donné au récit (V3.2-128)", () => {
  it("les repères, les sorties et la place des présents", () => {
    const p = planPourLeRecit({ plan: salle, at, pcId: "pj", people: [{ id: "garin", name: "Garin" }], nomDeSortie });
    expect(p.reperes).toEqual(["le comptoir", "la cheminée", "une table (en morceaux)"]);
    expect(p.sorties).toEqual(["au sud, vers l'extérieur", "à l'ouest, vers la cuisine"]);
    expect(p.places).toEqual(["Le personnage : près du comptoir", "Garin : près de la cheminée, à 6,4 m du personnage"]);
  });

  it("une sortie vers une pièce que le personnage ne connaît pas ne dit pas où elle mène", () => {
    const p = planPourLeRecit({ plan: salle, at: {}, pcId: "pj", people: [], nomDeSortie: (to) => (to === "dehors" ? "l'extérieur" : null) });
    expect(p.sorties).toEqual(["au sud, vers l'extérieur", "à l'ouest"]);
    expect(p.places).toEqual([]);
  });
});

describe("un détail que le récit montre dans la pièce", () => {
  const base = { plan: salle, at, pcId: "pj", sorties: [{ side: "south" as const, dest: "l'extérieur" }, { side: "west" as const, dest: "la cuisine" }], autresPieces: ["la cuisine", "la cave"] };

  it("une sortie du plan est acceptée, nommée par sa destination ou son côté", () => {
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "la porte de la cuisine" } })).toEqual({ verdict: "present" });
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "la porte au sud" } })).toEqual({ verdict: "present" });
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "la porte d'entrée" } })).toEqual({ verdict: "present" });
  });

  it("une sortie absente du plan est refusée", () => {
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "une porte vers la cave" } })).toEqual({ verdict: "refuse", raison: "sortie_absente" });
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "une porte au nord" } })).toEqual({ verdict: "refuse", raison: "sortie_absente" });
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "un escalier vers l'étage" } })).toEqual({ verdict: "refuse", raison: "sortie_absente" });
  });

  it("un passage dérobé ne s'invente jamais : il vient du wiki", () => {
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "une trappe sous le tapis" } })).toEqual({ verdict: "refuse", raison: "passage_cache" });
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "exit", name: "une porte dérobée" } })).toEqual({ verdict: "refuse", raison: "passage_cache" });
  });

  it("un meuble déjà là est reconnu", () => {
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "object", name: "Le comptoir" } })).toEqual({ verdict: "present" });
  });

  it("un petit objet absent est posé près du personnage, hors de sa place et des meubles", () => {
    const r = jugerDetailDeLaPiece({ ...base, detail: { kind: "object", name: "une bougie" } });
    expect(r.verdict).toBe("pose");
    if (r.verdict !== "pose") return;
    expect(r.edit).toMatchObject({ kind: "add", id: "recit-bougie", landmark: "une bougie", w: 0.5, d: 0.5, cover: "none", blocksSight: false });
    const cx = r.edit.x + 0.25;
    const cy = r.edit.y + 0.25;
    expect(Math.hypot(cx - at.pj.x, cy - at.pj.y)).toBeGreaterThanOrEqual(0.75);
    expect(Math.hypot(cx - at.pj.x, cy - at.pj.y)).toBeLessThan(2);
  });

  it("une arme ou une armure ne se pose pas : elle vient d'une fiche", () => {
    expect(jugerDetailDeLaPiece({ ...base, detail: { kind: "object", name: "une épée longue" } })).toEqual({ verdict: "refuse", raison: "arme" });
  });

  it("sans place connue du personnage, un objet ne se pose pas", () => {
    expect(jugerDetailDeLaPiece({ ...base, at: {}, detail: { kind: "object", name: "une bougie" } })).toEqual({ verdict: "refuse", raison: "sans_place" });
  });
});
