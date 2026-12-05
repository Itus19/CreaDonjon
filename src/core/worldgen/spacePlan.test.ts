import { describe, expect, it } from "vitest";
import { drawSpacePlan, MAX_SPACE_METRES, type SpacePlan, type SpaceTemplate } from "./spacePlan";

/** Deux gabarits d'essai ; la vraie banque vient avec V3.2-123. */
const salleCommune: SpaceTemplate = {
  key: "salle-commune",
  width: [8, 14],
  depth: [6, 10],
  furniture: [
    { landmark: "le comptoir", size: { w: 4, d: 1 }, blocksSight: false, cover: "half", count: [1, 1], against: "wall" },
    { landmark: "la cheminée", size: { w: 2, d: 1 }, blocksSight: true, cover: "total", count: [0, 1], against: "wall" },
    { landmark: "une table", size: { w: 1.5, d: 1 }, blocksSight: false, cover: "half", count: [3, 6] },
    { landmark: "un tonneau", size: { w: 1, d: 1 }, blocksSight: false, cover: "three_quarters", count: [0, 3], against: "wall" },
    { landmark: "une tapisserie", size: { w: 2, d: 0.5 }, blocksSight: false, cover: "none", count: [1, 1], against: "wall", minWealth: "reputee" },
  ],
};

const placeImmense: SpaceTemplate = { key: "place", width: [60, 90], depth: [50, 70], furniture: [] };

const base = { template: salleCommune, roomId: "salle", exits: [{ to: "dehors" }, { to: "cuisine" }], wealth: "correcte" as const, seed: 42 };

function overlaps(a: { x: number; y: number; w: number; d: number }, b: { x: number; y: number; w: number; d: number }): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
}

/** Parcours en largeur sur des cases de 0,5 m libres : chaque sortie rejoint-elle les autres ? */
function exitsConnected(plan: SpacePlan): boolean {
  const cell = 0.5;
  const cols = Math.round(plan.width / cell);
  const rows = Math.round(plan.depth / cell);
  const free = (c: number, r: number) =>
    c >= 0 && r >= 0 && c < cols && r < rows &&
    !plan.furniture.some((f) => overlaps(f, { x: c * cell, y: r * cell, w: cell, d: cell }));
  const start = plan.exits.map((e) => {
    const [x, y] = [e.side === "east" ? plan.width - cell : e.side === "west" ? 0 : e.at, e.side === "south" ? plan.depth - cell : e.side === "north" ? 0 : e.at];
    return [Math.floor(x / cell), Math.floor(y / cell)] as const;
  });
  if (start.length < 2) return true;
  const seen = new Set<string>([start[0]!.join(",")]);
  const queue = [start[0]!];
  while (queue.length > 0) {
    const [c, r] = queue.shift()!;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const k = `${c + dc},${r + dr}`;
      if (!seen.has(k) && free(c + dc, r + dr)) {
        seen.add(k);
        queue.push([c + dc, r + dr]);
      }
    }
  }
  return start.every((s) => seen.has(s.join(",")));
}

describe("drawSpacePlan (V3.2-122)", () => {
  it("rend toujours le même plan pour la même graine", () => {
    expect(drawSpacePlan(base)).toEqual(drawSpacePlan(base));
  });

  it("rend deux plans différents pour deux pièces différentes", () => {
    expect(drawSpacePlan(base)).not.toEqual(drawSpacePlan({ ...base, roomId: "salle-2" }));
  });

  it("reste dans les dimensions du gabarit", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const plan = drawSpacePlan({ ...base, seed });
      expect(plan.width).toBeGreaterThanOrEqual(8);
      expect(plan.width).toBeLessThanOrEqual(14);
      expect(plan.depth).toBeGreaterThanOrEqual(6);
      expect(plan.depth).toBeLessThanOrEqual(10);
    }
  });

  it("ne dépasse jamais 40 m, même si le gabarit le demande", () => {
    const plan = drawSpacePlan({ ...base, template: placeImmense });
    expect(plan.width).toBeLessThanOrEqual(MAX_SPACE_METRES);
    expect(plan.depth).toBeLessThanOrEqual(MAX_SPACE_METRES);
  });

  it("pose une sortie par espace voisin, sur un bord, sans qu'elles se chevauchent", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const plan = drawSpacePlan({ ...base, seed, exits: [{ to: "dehors" }, { to: "cuisine" }, { to: "cave" }] });
      expect(plan.exits.map((e) => e.to).sort()).toEqual(["cave", "cuisine", "dehors"]);
      for (const e of plan.exits) {
        const longueur = e.side === "north" || e.side === "south" ? plan.width : plan.depth;
        expect(e.at).toBeGreaterThanOrEqual(0);
        expect(e.at + e.width).toBeLessThanOrEqual(longueur);
      }
      for (const a of plan.exits) for (const b of plan.exits) {
        if (a !== b && a.side === b.side) expect(a.at + a.width <= b.at || b.at + b.width <= a.at).toBe(true);
      }
    }
  });

  it("pose le mobilier dans la pièce, sans chevauchement, et laisse chaque sortie accessible", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const plan = drawSpacePlan({ ...base, seed, exits: [{ to: "dehors" }, { to: "cuisine" }, { to: "cave" }] });
      for (const f of plan.furniture) {
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.x + f.w).toBeLessThanOrEqual(plan.width);
        expect(f.y + f.d).toBeLessThanOrEqual(plan.depth);
      }
      for (const a of plan.furniture) for (const b of plan.furniture) if (a !== b) expect(overlaps(a, b)).toBe(false);
      expect(exitsConnected(plan)).toBe(true);
    }
  });

  it("respecte le nombre de meubles du gabarit", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const plan = drawSpacePlan({ ...base, seed });
      expect(plan.furniture.filter((f) => f.landmark === "le comptoir")).toHaveLength(1);
      const tables = plan.furniture.filter((f) => f.landmark === "une table").length;
      expect(tables).toBeLessThanOrEqual(6);
    }
  });

  it("réserve un meuble à une ville assez riche", () => {
    const modeste = drawSpacePlan({ ...base, wealth: "modeste" });
    const reputee = drawSpacePlan({ ...base, wealth: "reputee" });
    expect(modeste.furniture.some((f) => f.landmark === "une tapisserie")).toBe(false);
    expect(reputee.furniture.some((f) => f.landmark === "une tapisserie")).toBe(true);
  });

  it("garde les drapeaux du gabarit sur chaque meuble", () => {
    const comptoir = drawSpacePlan(base).furniture.find((f) => f.landmark === "le comptoir");
    expect(comptoir).toMatchObject({ blocksSight: false, cover: "half" });
  });

  it("pose d'abord les repères que la page demande", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const plan = drawSpacePlan({ ...base, seed, features: ["la cheminée", "un vieux coffre"] });
      expect(plan.furniture.some((f) => f.landmark === "la cheminée")).toBe(true);
      expect(plan.furniture.some((f) => f.landmark === "un vieux coffre")).toBe(true);
      expect(plan.unplaced).toEqual([]);
    }
  });

  it("reconnaît un repère demandé sans tenir compte de la casse ni des accents", () => {
    const plan = drawSpacePlan({ ...base, features: ["La Cheminee"] });
    expect(plan.furniture.filter((f) => f.landmark === "la cheminée")).toHaveLength(1);
  });

  it("signale un repère qui ne trouve pas de place, au lieu de l'ignorer", () => {
    const minuscule: SpaceTemplate = { key: "placard", width: [1.5, 1.5], depth: [1.5, 1.5], furniture: [] };
    const plan = drawSpacePlan({ ...base, template: minuscule, exits: [{ to: "couloir" }], features: ["un grand lit", "une armoire", "un coffre"] });
    expect(plan.unplaced.length).toBeGreaterThan(0);
    expect(plan.furniture.length + plan.unplaced.length).toBe(3);
  });

  it("pose les meubles obligatoires avant les facultatifs", () => {
    const etroit: SpaceTemplate = {
      key: "etroit",
      width: [4, 4],
      depth: [4, 4],
      furniture: [
        { landmark: "un tabouret", size: { w: 0.5, d: 0.5 }, blocksSight: false, cover: "none", count: [0, 30] },
        { landmark: "le lit", size: { w: 2, d: 1.5 }, blocksSight: false, cover: "half", against: "wall" },
      ],
    };
    for (let seed = 1; seed <= 30; seed++) {
      const plan = drawSpacePlan({ ...base, seed, template: etroit, exits: [{ to: "couloir" }] });
      expect(plan.furniture.some((f) => f.landmark === "le lit")).toBe(true);
      expect(plan.unplaced).toEqual([]);
    }
  });

  it("donne à un meuble sans repli de dessin la première lettre de son nom", () => {
    const coffre = drawSpacePlan({ ...base, features: ["un vieux coffre"] }).furniture.find((f) => f.landmark === "un vieux coffre");
    expect(coffre?.glyph.char).toBe("v");
  });

  it("donne à chaque meuble un identifiant stable et unique", () => {
    const plan = drawSpacePlan(base);
    const ids = plan.furniture.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(drawSpacePlan(base).furniture.map((f) => f.id)).toEqual(ids);
  });

  it("refuse une graine invalide", () => {
    expect(() => drawSpacePlan({ ...base, seed: -1 })).toThrow(RangeError);
  });
});
