import { describe, expect, it } from "vitest";
import { zRoomsBlockData, type RoomsBlockData } from "../../schemas/blocks/rooms";
import { ajouterLesSalles, lireUnDonjon, OCTETS_D_UN_DONJON } from "./donjonImporte";

/** V5-63 — un donjon de One Page Dungeon : la forme d'un vrai fichier (version 1.2.7), des textes à nous. */
const rect = (x: number, y: number, w = 1, h = 1) => ({ x, y, w, h });
const porte = (x: number, y: number, dx: number, dy: number, type = 1) => ({ x, y, dir: { x: dx, y: dy }, type });
/**
 *  A (0,0 4×3) ─ porte (4,1) ─ couloir (5,1 3×1) ─ porte (8,1) ─ B (9,0 3×3)
 *  le couloir descend par (6,2) vers C (5,3 3×4) ; D (0,4 3×3) est derrière une porte secrète sous A ; entrée au nord de A.
 */
const fichier = {
  version: "1.2.7",
  title: "La crypte d'essai",
  story: "Personne n'y va plus.",
  rects: [rect(0, 0, 4, 3), rect(5, 1, 3, 1), rect(9, 0, 3, 3), rect(5, 3, 3, 4), rect(0, 4, 3, 3), rect(1, -1), rect(4, 1), rect(8, 1), rect(6, 2), rect(1, 3)],
  doors: [porte(1, -1, 0, 1, 3), porte(4, 1, 1, 0), porte(8, 1, 1, 0, 2), porte(6, 2, 0, 1, 0), porte(1, 3, 0, 1, 6)],
  notes: [
    { text: "Un coffre de fer.", ref: "1", pos: { x: 10.5, y: 1.5 } },
    { text: "Une dalle fendue.", ref: "2", pos: { x: 10.5, y: 1.5 } },
  ],
  columns: [{ x: 1, y: 1 }],
  water: [],
};
const VIDE: RoomsBlockData = { __v: 1, rooms: [] };
const lire = (f: unknown = fichier) => {
  const r = lireUnDonjon(JSON.stringify(f));
  if (!r.ok) throw new Error(r.raison);
  return r.donjon;
};
const importer = (f: unknown = fichier, data = VIDE) => {
  const r = ajouterLesSalles(data, lire(f));
  if (!r.ok) throw new Error(r.raison);
  return zRoomsBlockData.parse(r.data);
};

describe("lireUnDonjon", () => {
  it("fait une salle par rectangle, un couloir n'en est pas une, l'entrée est la première", () => {
    const { rooms } = importer();
    expect(rooms.map((r) => [r.id, r.name, r.size])).toEqual([
      ["salle-1", "Salle 1", { w: 6, d: 4.5 }],
      ["salle-2", "Salle 2", { w: 4.5, d: 4.5 }],
      ["salle-3", "Salle 3", { w: 4.5, d: 6 }],
      ["salle-4", "Salle 4", { w: 4.5, d: 4.5 }],
    ]);
    expect(rooms[1]!.description).toBe("Un coffre de fer. Une dalle fendue.");
  });

  it("met chaque porte sur son mur, à sa place, et l'entrée mène devant le donjon", () => {
    const [a, b, c] = importer().rooms;
    expect(a!.doors).toEqual([
      { to: "@lieu", side: "north", at: 1.5 },
      { to: "salle-2", side: "east", at: 1.5 },
    ]);
    expect(c!.doors).toEqual([{ to: "salle-1", side: "north", at: 1.5 }]);
    expect(b!.doors).toEqual([{ to: "salle-1", side: "west", at: 1.5 }]);
    // Un couloir relie ses trois salles.
    expect(a!.next_to).toEqual(["salle-2", "salle-3"]);
  });

  it("ne dit jamais un passage secret dans une salle : il le rend à part", () => {
    const d = importer().rooms[3]!;
    expect([d.doors, d.next_to]).toEqual([undefined, undefined]);
    expect(lire().secrets).toEqual([[0, 3]]);
  });

  it("une petite salle à note reste une salle, même large d'une case", () => {
    const etroite = { ...fichier, notes: [{ text: "Un autel.", ref: "1", pos: { x: 6.5, y: 1.5 } }] };
    expect(lire(etroite).salles.length).toBe(5);
  });

  it("refuse avec sa raison : trop gros, pas du JSON, pas un donjon, trop de salles", () => {
    const raison = (t: string) => {
      const r = lireUnDonjon(t);
      return r.ok ? null : r.raison;
    };
    expect(raison(" ".repeat(OCTETS_D_UN_DONJON + 1))).toBe("trop_gros");
    expect(raison("{")).toBe("illisible");
    expect(raison(JSON.stringify({ type: "FeatureCollection", features: [] }))).toBe("pas_un_donjon");
    expect(raison(JSON.stringify({ ...fichier, rects: [{ x: 0, y: 0, w: 1e9, h: 3 }] }))).toBe("pas_un_donjon");
    expect(raison(JSON.stringify({ ...fichier, doors: [], notes: [], rects: [rect(0, 0, 1, 5)] }))).toBe("sans_salle");
    expect(raison(JSON.stringify({ ...fichier, doors: [], notes: [], rects: Array.from({ length: 41 }, (_, k) => rect(k * 4, 0, 3, 3)) }))).toBe("trop_de_salles");
  });
});

describe("ajouterLesSalles", () => {
  const deja: RoomsBlockData = { __v: 1, main_exposure: "indoor", rooms: [{ id: "salle-1", name: "Salle 1", description: "À la main." }, { id: "cave", name: "Cave", description: "" }] };

  it("ajoute après les pièces écrites, sans y toucher, sous des noms libres", () => {
    const { rooms, main_exposure } = importer(fichier, deja);
    expect(rooms.slice(0, 2)).toEqual(deja.rooms);
    expect(rooms.slice(2).map((r) => r.name)).toEqual(["Salle 2", "Salle 3", "Salle 4", "Salle 5"]);
    expect(rooms[2]!.doors![1]!.to).toBe("salle-3");
    expect(main_exposure).toBe("indoor");
    expect(importer().main_exposure).toBe("outdoor");
  });

  it("refuse plutôt que d'en laisser de côté", () => {
    const plein: RoomsBlockData = { __v: 1, rooms: Array.from({ length: 38 }, (_, k) => ({ id: `p-${k}`, name: `Pièce ${k}`, description: "" })) };
    expect(ajouterLesSalles(plein, lire())).toEqual({ ok: false, raison: "plus_de_place" });
  });
});
