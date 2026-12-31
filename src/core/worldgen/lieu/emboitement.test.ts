import { describe, expect, it } from "vitest";
import { emptyScene } from "../../rules/scene";
import { drawSpacePlan } from "../spacePlan";
import { MAIN_SPACE_KEY } from "../spacePlanEdits";
import { besoinDuLieu, emboiter, gabaritDuLieu, type PieceDuLieu, type PlaceDUnePiece } from "./emboitement";
import { enveloppeDuBatiment, type Enveloppe } from "./enveloppe";
import { emboitementDeLaScene } from "./lieuDeLaScene";

const piece = (id: string, name: string, plus: Partial<PieceDuLieu> = {}): PieceDuLieu => ({ id, name, ...plus });
const AUBERGE = [piece("cuisine", "Cuisine"), piece("chambre-1", "Chambre du fond"), piece("chambre-2", "Petite chambre"), piece("cave", "Cave"), piece("cour", "Cour", { exposure: "outdoor" })];
const RUES = ["north", "east", "south", "west"] as const;
const boite = (w: number, d: number, rue: Enveloppe["rue"] = "south"): Enveloppe => ({ w, d, rue });
const auberge = (e: Enveloppe, rooms: readonly PieceDuLieu[] = AUBERGE, seed = 1) => emboiter({ enveloppe: e, type: "inn", rooms, seed });
const seCouvrent = (a: PlaceDUnePiece, b: PlaceDUnePiece) => a.etage === b.etage && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;

describe("enveloppeDuBatiment", () => {
  it("tient dans un bâtiment de biais, et regarde la rue", () => {
    const [c, s] = [Math.cos(0.3), Math.sin(0.3)];
    const forme = [[-6, -4], [6, -4], [6, 4], [-6, 4]].map(([x, y]) => ({ x: x! * c - y! * s, y: x! * s + y! * c }));
    expect(enveloppeDuBatiment(forme, { x: 0, y: 30 })).toEqual({ w: 12, d: 8, rue: "south" });
    expect(enveloppeDuBatiment(forme, { x: -30, y: 0 }).rue).toBe("west");
  });

  it("d'un bâtiment en équerre, garde l'aile la plus grande", () => {
    const forme = [{ x: 0, y: 0 }, { x: 14, y: 0 }, { x: 14, y: 6 }, { x: 5, y: 6 }, { x: 5, y: 12 }, { x: 0, y: 12 }];
    expect(enveloppeDuBatiment(forme, { x: 7, y: -5 })).toEqual({ w: 14, d: 6, rue: "north" });
  });
});

describe("emboiter", () => {
  it("pose les pièces dans le bâtiment, sans qu'elles se couvrent, quel que soit le côté de la rue", () => {
    for (const rue of RUES)
      for (let seed = 1; seed <= 20; seed++) {
        const [w, d] = rue === "north" || rue === "south" ? [16, 13] : [13, 16];
        const { places } = auberge(boite(w, d, rue), AUBERGE, seed);
        expect([...places.keys()].sort()).toEqual([MAIN_SPACE_KEY, "cave", "chambre-1", "chambre-2", "cuisine"].sort());
        const l = [...places.values()];
        for (const p of l) {
          expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
          expect([p.x + p.w <= w, p.y + p.d <= d]).toEqual([true, true]);
        }
        l.forEach((a, k) => l.slice(k + 1).forEach((b) => expect(seCouvrent(a, b)).toBe(false)));
      }
  });

  it("met la cave dessous et les chambres dessus ; la page l'emporte", () => {
    const { places } = auberge(boite(16, 13));
    expect([places.get("cave")!.etage, places.get("chambre-1")!.etage]).toEqual([-1, 1]);
    expect(auberge(boite(16, 13), [piece("chambre-1", "Chambre", { floor: 2 })]).places.get("chambre-1")!.etage).toBe(2);
  });

  it("une pièce ajoutée ne déplace jamais les autres", () => {
    const avant = auberge(boite(16, 13)).places;
    const apres = auberge(boite(16, 13), [...AUBERGE, piece("bureau", "Bureau"), piece("dortoir", "Dortoir")]).places;
    for (const [cle, p] of avant) expect(apres.get(cle)).toEqual(p);
  });

  it("la porte d'entrée est du côté de la rue, l'escalier au même endroit pour tout l'étage", () => {
    for (const rue of RUES) {
      const sorties = auberge(boite(16, 16, rue)).sortiesDe(MAIN_SPACE_KEY);
      expect(sorties[0]).toMatchObject({ to: "dehors", side: rue });
      const enHaut = sorties.filter((x) => x.stairs === "up");
      expect(enHaut.map((x) => x.to)).toEqual(expect.arrayContaining(["chambre-1", "chambre-2"]));
      expect(new Set(enHaut.map((x) => `${x.side}:${x.at}`)).size).toBe(1);
      expect(sorties.find((x) => x.to === "cave")!.stairs).toBe("down");
    }
  });

  it("deux pièces que la page dit voisines ont une porte entre elles, des deux côtés du même mur", () => {
    const rooms = [piece("cuisine", "Cuisine", { floor: 0 }), piece("reserve", "Réserve", { floor: 0, kind: "piece", next_to: ["cuisine"] })];
    const e = [1, 2, 3, 4, 5].map((seed) => emboiter({ enveloppe: boite(22, 16), type: "inn", rooms, seed })).find((x) => x.sortiesDe("cuisine").length > 1)!;
    const [a, b] = [e.sortiesDe("cuisine").find((x) => x.to === "reserve"), e.sortiesDe("reserve").find((x) => x.to === "cuisine")];
    const oppose = { north: "south", south: "north", east: "west", west: "east" } as const;
    expect(a?.side).toBeDefined();
    expect(b?.side).toBe(oppose[a!.side!]);
  });

  it("un bâtiment trop petit, une cour, un lieu sans genre : jamais d'échec, au pire un schéma", () => {
    const petit = auberge(boite(3, 3));
    expect(petit.places.size).toBe(0);
    expect(petit.sortiesDe(MAIN_SPACE_KEY).map((x) => x.to)).toEqual(["dehors", ...AUBERGE.map((r) => r.id)]);
    expect(petit.sortiesDe("inconnue")).toEqual([{ to: MAIN_SPACE_KEY }]);
    expect(emboiter({ enveloppe: boite(9, 7), type: null, rooms: [], seed: 1 }).places.get(MAIN_SPACE_KEY)).toBeDefined();
    expect(auberge(boite(16, 13)).sortiesDe("cour")).toEqual([{ to: MAIN_SPACE_KEY }]);
  });

  it("le plan de la pièce a ses dimensions et ses portes, à chaque graine", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const e = auberge(boite(16, 13), AUBERGE, seed);
      const ici = e.places.get(MAIN_SPACE_KEY)!;
      const plan = drawSpacePlan({ template: gabaritDuLieu("inn"), roomId: MAIN_SPACE_KEY, exits: e.sortiesDe(MAIN_SPACE_KEY), size: { w: ici.w, d: ici.d }, wealth: "correcte", seed });
      expect([plan.width, plan.depth]).toEqual([ici.w, ici.d]);
      expect(plan.exits.find((x) => x.to === "dehors")?.side).toBe("south");
      expect(plan.exits.length).toBe(AUBERGE.length + 1);
    }
  });
});

describe("besoinDuLieu", () => {
  it("compte la salle et les pièces, sans la cave ni la cour", () => {
    const sans = besoinDuLieu("inn", []);
    expect(besoinDuLieu("inn", [piece("cave", "Cave"), piece("cour", "Cour", { exposure: "outdoor" })])).toEqual(sans);
    const avec = besoinDuLieu("inn", AUBERGE);
    expect(avec.sol).toBe(sans.sol);
    expect(avec.total).toBeGreaterThan(sans.total);
    expect(besoinDuLieu("market", []).sol).toBe(0);
  });
});

describe("emboitementDeLaScene", () => {
  it("rien sans bâtiment, dans un autre lieu, ou sous le ciel", () => {
    const scene = { ...emptyScene("lieu", { day: 1, hour: 8, minute: 0 }), batiment: { locationId: "lieu", w: 12, d: 10, street: "south" as const } };
    expect(emboitementDeLaScene(scene, [])).not.toBeNull();
    expect(emboitementDeLaScene({ ...scene, batiment: undefined }, [])).toBeNull();
    expect(emboitementDeLaScene({ ...scene, locationId: "ailleurs" }, [])).toBeNull();
    expect(emboitementDeLaScene(scene, [], "outdoor")).toBeNull();
  });
});
