import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { planLight, planSight } from "./planSight";
import {
  ambientIn,
  clueSpace,
  clueSpot,
  noticesPassively,
  readSearchScope,
  SEARCH_HERE_METRES,
  searchMinutes,
  withinSearch,
} from "./searchReach";

const glyph = { char: "#", ink: "#8a7f6e", ground: "#1c1a17" };
const meuble = (id: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: false, cover: "half", glyph, ...more,
});

/** Une salle de 15 × 6 m, porte au sud. */
const salle: SpacePlan = {
  width: 15,
  depth: 6,
  exits: [{ to: "dehors", side: "south", at: 1, width: 1.5 }],
  furniture: [meuble("le comptoir", 1, 0, 3, 1), meuble("une table", 12, 3, 1.5, 1)],
  unplaced: [],
};

const ROOM_WORDS = ["la piece", "la salle", "partout", "les lieux"];

describe("la portée d'une fouille (V3.2-126)", () => {
  it("« ici » par défaut, ou quand la phrase le dit", () => {
    expect(readSearchScope("Je fouille", ROOM_WORDS)).toBe("here");
    expect(readSearchScope("je fouille la zone autour de moi", ROOM_WORDS)).toBe("here");
  });

  it("toute la pièce quand la phrase la nomme, accents et casse ignorés", () => {
    expect(readSearchScope("Je fouille la Pièce de fond en comble", ROOM_WORDS)).toBe("room");
    expect(readSearchScope("je cherche partout", ROOM_WORDS)).toBe("room");
    expect(readSearchScope("je fouille la Rue des Tanneurs", [...ROOM_WORDS, "rue des tanneurs"])).toBe("room");
  });

  it("un mot n'est reconnu qu'entier", () => {
    expect(readSearchScope("je fouille la sallette", ROOM_WORDS)).toBe("here");
  });

  it("un indice à 10 m n'est jamais trouvé par une fouille « ici »", () => {
    const pj = { x: 1, y: 3 };
    expect(withinSearch("here", pj, { x: 11, y: 3 })).toBe(false);
    expect(withinSearch("here", pj, { x: 1 + SEARCH_HERE_METRES, y: 3 })).toBe(true);
    expect(withinSearch("room", pj, { x: 11, y: 3 })).toBe(true);
  });

  it("le temps : une minute ici, et selon la surface pour toute la pièce", () => {
    expect(searchMinutes("here", salle)).toBe(1);
    expect(searchMinutes("room", salle)).toBe(9); // 90 m², 10 m² par minute
    expect(searchMinutes("room", { ...salle, width: 2, depth: 2 })).toBe(1);
  });
});

describe("la place d'un indice", () => {
  it("se tire de la graine et de l'indice, toujours la même", () => {
    const a = clueSpot(salle, 42, "intrigue-7-lettre");
    expect(clueSpot(salle, 42, "intrigue-7-lettre")).toEqual(a);
    expect(["le comptoir", "une table"]).toContain(a.landmark);
  });

  it("se pose sur un repère du plan, jamais sur un meuble brisé", () => {
    const brise = { ...salle, furniture: [meuble("le comptoir", 1, 0, 3, 1, { broken: true }), meuble("une table", 12, 3, 1.5, 1)] };
    for (let s = 0; s < 20; s++) expect(clueSpot(brise, s, "x").landmark).toBe("une table");
  });

  it("sans meuble, un point du plan, sans repère", () => {
    const vide = { ...salle, furniture: [] };
    const spot = clueSpot(vide, 3, "x");
    expect(spot.landmark).toBeNull();
    expect(spot.point.x).toBeGreaterThanOrEqual(0);
    expect(spot.point.x).toBeLessThanOrEqual(15);
    expect(spot.point.y).toBeLessThanOrEqual(6);
  });

  it("se range dans un des espaces du lieu, toujours le même", () => {
    const espaces = ["@lieu", "cave", "chambre"];
    const k = clueSpace(5, "intrigue-7-lettre", espaces);
    expect(espaces).toContain(k);
    expect(clueSpace(5, "intrigue-7-lettre", espaces)).toBe(k);
    expect(clueSpace(5, "x", ["@lieu"])).toBe("@lieu");
  });
});

describe("la Perception passive", () => {
  const jour = (plan: SpacePlan) => planLight(plan, { ambient: "bright" });
  const base = { passive: 14, dc: 12, darkvision: 0 };

  it("voit un indice en vue, assez près et éclairé", () => {
    const from = { x: 2, y: 3 };
    expect(noticesPassively({ ...base, plan: salle, light: jour(salle), sight: planSight(salle, from), from, spot: { x: 5, y: 3 } })).toBe(true);
  });

  it("pas au-delà de la portée des sens, ni sous la difficulté", () => {
    const from = { x: 1, y: 3 };
    const sight = planSight(salle, from);
    expect(noticesPassively({ ...base, plan: salle, light: jour(salle), sight, from, spot: { x: 13, y: 3 } })).toBe(false);
    expect(noticesPassively({ ...base, dc: 15, plan: salle, light: jour(salle), sight, from, spot: { x: 3, y: 3 } })).toBe(false);
  });

  it("un indice derrière un meuble qui bloque la vue n'est pas vu passivement", () => {
    const plan = { ...salle, furniture: [...salle.furniture, meuble("une armoire", 4.5, 0, 1.5, 6, { blocksSight: true, cover: "total" })] };
    const from = { x: 2, y: 3 };
    expect(noticesPassively({ ...base, plan, light: jour(plan), sight: planSight(plan, from), from, spot: { x: 7, y: 3 } })).toBe(false);
  });

  it("la pénombre retire 5, sauf vision dans le noir ; le noir cache tout sans elle", () => {
    const from = { x: 2, y: 3 };
    const sight = planSight(salle, from);
    const spot = { x: 5, y: 3 };
    const dim = planLight(salle, { ambient: "dim" });
    const dark = planLight(salle, { ambient: "dark" });
    expect(noticesPassively({ ...base, plan: salle, light: dim, sight, from, spot })).toBe(false); // 14 - 5 < 12
    expect(noticesPassively({ ...base, darkvision: 18, plan: salle, light: dim, sight, from, spot })).toBe(true);
    expect(noticesPassively({ ...base, plan: salle, light: dark, sight, from, spot })).toBe(false);
    expect(noticesPassively({ ...base, passive: 18, darkvision: 18, plan: salle, light: dark, sight, from, spot })).toBe(true);
  });
});

describe("la lumière ambiante d'un espace", () => {
  it("dehors ou à l'abri, celle du dehors ; dedans, un cran plus sombre", () => {
    expect(ambientIn("bright", "outdoor")).toBe("bright");
    expect(ambientIn("dim", "sheltered")).toBe("dim");
    expect(ambientIn("bright", "indoor")).toBe("dim");
    expect(ambientIn("dim", "indoor")).toBe("dark");
    expect(ambientIn("dark", "indoor")).toBe("dark");
  });
});
