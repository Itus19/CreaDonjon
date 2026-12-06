import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IncantationPnj } from "@/src/core/rules/npcSpells";

/** V3.2-159 — Un PNJ lance un sort : le dé du serveur est simulé ; on vérifie le DD de la fiche, les dégâts, et que le nom ne sort que reconnu (V3.2-147). */

let des: number[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max, des.shift() ?? 1) - 1 } }));

const { resoudreSortDePnj, sortsJouables } = await import("./npcSpellCasting");
type Mecanique = Parameters<typeof resoudreSortDePnj>[0]["mecanique"];

const mage: IncantationPnj = {
  caracteristique: "int",
  dd: 14,
  bonusAttaque: null,
  sorts: [
    { key: "light", nom: "Light", usages: null, niveauLance: null },
    { key: "fireball", nom: "Fireball", usages: 2, niveauLance: 4 },
    { key: "hold-person", nom: "Hold Person", usages: 1, niveauLance: null },
  ],
};
const bouleDeFeu: Mecanique = {
  key: "fireball",
  nom: "Boule de feu",
  niveau: 3,
  genre: "save",
  sauvegarde: { caracteristique: "dex", surReussite: "half damage" },
  typeDegats: "fire",
  impose: false,
  effets: { effects: [{ id: "e1", damage_type: "fire", formula: { op: "dice", count: 8, faces: 6 }, save: { ability: "dex", effect_on_success: "half damage" } }] },
  scaling: { axis: "slot_level", base: 3, rule: null, table: { "3": "8d6", "4": "9d6" } },
};
const immobiliser: Mecanique = { ...bouleDeFeu, key: "hold-person", nom: "Immobilisation de personne", niveau: 2, typeDegats: undefined, impose: true, effets: { effects: [{ id: "e1", save: { ability: "wis" } }] }, scaling: undefined };
const lumiere: Mecanique = { ...bouleDeFeu, key: "light", nom: "Lumière", niveau: 0, genre: "narrative", sauvegarde: null, typeDegats: undefined, effets: undefined, scaling: undefined };
const mecaniques = new Map([
  ["fireball", bouleDeFeu],
  ["hold-person", immobiliser],
  ["light", lumiere],
]);

beforeEach(() => {
  des = [];
});

describe("sortsJouables — V3.2-159", () => {
  it("chaque sort avec la moyenne de ses dégâts au niveau où il le lance, et ses usages déjà dépensés", () => {
    expect(sortsJouables(mage, mecaniques, { "spell:fireball": 1 })).toEqual([
      { key: "light", usages: null, utilises: 0, moyenne: 0, impose: false },
      { key: "fireball", usages: 2, utilises: 1, moyenne: 31.5, impose: false },
      { key: "hold-person", usages: 1, utilises: 0, moyenne: 0, impose: true },
    ]);
  });
});

describe("resoudreSortDePnj — V3.2-159 et V3.2-147", () => {
  const cible = { label: "Ysolde", ac: 15, bonusSauvegarde: () => 2 };

  it("sauvegarde ratée contre le DD de sa fiche : tous les dégâts ; le nom du sort reste caché s'il n'est pas reconnu", () => {
    des = [5, 6, 6, 6, 6, 6, 6, 6, 6, 6];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cible, incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: null, modIncantation: 3 });
    expect(lance.degats).toBe(54);
    expect(lance.niveau).toBe(4);
    expect(lance.fait).toBe("Le mage lance un sort sur Ysolde : sauvegarde de Dextérité DD 14 — ratée (7, dé : 5), 54 dégâts de feu.");
    expect(lance.fait).not.toMatch(/feu sur|Boule|Fireball|niveau/);
  });

  it("sauvegarde réussie : la moitié ; reconnu, le sort est nommé", () => {
    des = [15, 2, 2, 2, 2, 2, 2, 2, 2, 2];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cible, incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: "Boule de feu", modIncantation: 3 });
    expect(lance.degats).toBe(9);
    expect(lance.fait).toMatch(/^Le mage lance Boule de feu sur Ysolde : .* réussie .* 9 dégâts de feu\.$/);
  });
});
