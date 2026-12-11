import { effectsV1ToV2 } from "@/src/core/rules/spellForm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IncantationPnj } from "@/src/core/rules/npcSpells";

/** V3.2-161 — Un PNJ lance un sort : le dé du serveur est simulé ; on vérifie le DD de la fiche, les dégâts, et que le nom ne sort que reconnu (V3.2-147). */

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
  effets: effectsV1ToV2({ effects: [{ id: "e1", damage_type: "fire", formula: { op: "dice", count: 8, faces: 6 }, save: { ability: "dex", effect_on_success: "half" } }] }),
  scaling: { axis: "slot_level", base: 3, rule: null, table: { "3": "8d6", "4": "9d6" } },
  zone: { shape: "sphere", size: 6, origin: "point" },
};
const immobiliser: Mecanique = { ...bouleDeFeu, key: "hold-person", nom: "Immobilisation de personne", niveau: 2, typeDegats: undefined, impose: true, effets: effectsV1ToV2({ effects: [{ id: "e1", save: { ability: "wis" } }] }), scaling: undefined, zone: null };
const lumiere: Mecanique = { ...bouleDeFeu, key: "light", nom: "Lumière", niveau: 0, genre: "narrative", sauvegarde: null, typeDegats: undefined, effets: undefined, scaling: undefined, zone: null };
const mecaniques = new Map([
  ["fireball", bouleDeFeu],
  ["hold-person", immobiliser],
  ["light", lumiere],
]);

beforeEach(() => {
  des = [];
});

describe("sortsJouables — V3.2-161", () => {
  it("chaque sort avec la moyenne de ses dégâts au niveau où il le lance, et ses usages déjà dépensés", () => {
    expect(sortsJouables(mage, mecaniques, { "spell:fireball": 1 }, () => ({ ennemis: 3, allies: 0 }))).toEqual([
      { key: "light", usages: null, utilises: 0, moyenne: 0, impose: false },
      { key: "fireball", usages: 2, utilises: 1, moyenne: 31.5, impose: false, touches: 3 },
      { key: "hold-person", usages: 1, utilises: 0, moyenne: 0, impose: true, etats: [] },
    ]);
  });
});

describe("resoudreSortDePnj — V3.2-161 et V3.2-147", () => {
  const cible = { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2 };

  it("sauvegarde ratée contre le DD de sa fiche : tous les dégâts ; le nom du sort reste caché s'il n'est pas reconnu", () => {
    des = [6, 6, 6, 6, 6, 6, 6, 6, 6, 5];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [cible], incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: null, modIncantation: 3 });
    expect(lance.degats).toEqual(new Map([["pj", 54]]));
    expect(lance.niveau).toBe(4);
    expect(lance.faits).toEqual(["Le mage lance un sort sur Ysolde : sauvegarde de Dextérité DD 14 — ratée (7, dé : 5), 54 dégâts de feu."]);
    expect(lance.faits.join(" ")).not.toMatch(/feu sur|Boule|Fireball|niveau/);
  });

  it("sauvegarde réussie : la moitié ; reconnu, le sort est nommé", () => {
    des = [2, 2, 2, 2, 2, 2, 2, 2, 2, 15];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [cible], incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: "Boule de feu", modIncantation: 3 });
    expect(lance.degats).toEqual(new Map([["pj", 9]]));
    expect(lance.faits[0]).toMatch(/^Le mage lance Boule de feu sur Ysolde : .* réussie .* 9 dégâts de feu\.$/);
  });
});

describe("resoudreSortDePnj — V4-105, les états de la cible", () => {
  it("Paralysée : la sauvegarde de Dextérité est ratée d'office, sans dé", () => {
    des = [6, 6, 6, 6, 6, 6, 6, 6, 6, 20];
    const paralysee = { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2, selonEtats: () => "fail" as const };
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [paralysee], incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: null, modIncantation: 3 });
    expect(lance.degats).toEqual(new Map([["pj", 54]]));
    expect(lance.faits[0]).toMatch(/ratée d'office \(ses états\), 54 dégâts/);
    expect(des).toEqual([20]);
  });

  it("Entravée : deux d20, le pire compte", () => {
    des = [2, 2, 2, 2, 2, 2, 2, 2, 2, 15, 3];
    const entravee = { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2, selonEtats: () => "disadvantage" as const };
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [entravee], incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: null, modIncantation: 3 });
    expect(lance.faits[0]).toMatch(/ratée \(5, dé : 3\)/);
  });
});

describe("resoudreSortDePnj — V3.2-162, une zone", () => {
  it("les dégâts se lancent une fois ; chaque cible fait sa sauvegarde", () => {
    // 9d6 tous à 4 (36), puis la sauvegarde de Ysolde (dé 5 : ratée) et celle de l'ami (dé 18 : réussie, moitié).
    des = [4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 18];
    const ysolde = { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2 };
    const ami = { id: "ami", label: "Bram", ac: 12, bonusSauvegarde: () => 0 };
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [ysolde, ami], incantation: mage, mecanique: bouleDeFeu, niveauLance: 4, nomVu: null, modIncantation: 3 });
    expect(lance.degats).toEqual(new Map([["pj", 36], ["ami", 18]]));
    expect(lance.faits).toEqual([
      "Le mage lance un sort sur Ysolde et Bram : sauvegarde de Dextérité DD 14.",
      "Ysolde : sauvegarde ratée (7, dé : 5), 36 dégâts de feu.",
      "Bram : sauvegarde réussie (18, dé : 18), 18 dégâts de feu.",
    ]);
  });
});


describe("resoudreSortDePnj — V3.2-221, un sort qui touche d'office", () => {
  const projectile: Mecanique = {
    ...bouleDeFeu,
    key: "magic-missile",
    nom: "Projectile magique",
    niveau: 1,
    genre: "damage",
    sauvegarde: null,
    typeDegats: "force",
    effets: effectsV1ToV2({ effects: [{ id: "e1", damage_type: "force", formula: { op: "add", args: [{ op: "dice", count: 3, faces: 4 }, { op: "num", value: 3 }] } }] }),
    scaling: undefined,
    zone: null,
  };

  it("se joue (il n'attend ni DD ni bonus d'attaque) et inflige ses dégâts sans jet", () => {
    const sansDd: IncantationPnj = { ...mage, dd: null, sorts: [{ key: "magic-missile", nom: "Magic Missile", usages: 3, niveauLance: null }] };
    expect(sortsJouables(sansDd, new Map([["magic-missile", projectile]]), {})).toEqual([{ key: "magic-missile", usages: 3, utilises: 0, moyenne: 10.5, impose: false }]);
    des = [4, 4, 4];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [{ id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 0 }], incantation: sansDd, mecanique: projectile, niveauLance: null, nomVu: "Projectile magique", modIncantation: 3 });
    expect(lance.degats).toEqual(new Map([["pj", 15]]));
    expect(lance.faits[0]).toBe("Le mage lance Projectile magique sur Ysolde : le sort touche d'office. Dégâts : 15 de force.");
  });
});

describe("resoudreSortDePnj — V4-120, l'attaque de sort par l'exécuteur", () => {
  const traitDeFeu: Mecanique = {
    ...bouleDeFeu,
    key: "fire-bolt",
    nom: "Trait de feu",
    niveau: 0,
    genre: "attack",
    sauvegarde: null,
    typeDegats: "fire",
    effets: effectsV1ToV2({ effects: [{ id: "e1", damage_type: "fire", formula: { op: "dice", count: 2, faces: 10 }, attack: { range: "ranged" } }] }),
    scaling: undefined,
    zone: null,
  };
  const lanceurDeTraits: IncantationPnj = { ...mage, bonusAttaque: 6, sorts: [{ key: "fire-bolt", nom: "Fire Bolt", usages: null, niveauLance: null }] };

  it("un 20 naturel touche en critique : les dés de dégâts se doublent", () => {
    des = [20, 5, 5, 5, 5];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [{ id: "pj", label: "Ysolde", ac: 30, bonusSauvegarde: () => 0 }], incantation: lanceurDeTraits, mecanique: traitDeFeu, niveauLance: null, nomVu: null, modIncantation: 3 });
    expect(lance.degats).toEqual(new Map([["pj", 20]]));
    expect(lance.ratees).toEqual(["pj"]);
    expect(lance.faits[0]).toBe("Le mage lance un sort sur Ysolde : 26 (dé : 20) contre CA 30 — touché — critique. Dégâts : 20 de feu.");
  });

  it("raté : ni dégâts ni état", () => {
    des = [3];
    const lance = resoudreSortDePnj({ lanceur: "Le mage", cibles: [{ id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 0 }], incantation: lanceurDeTraits, mecanique: traitDeFeu, niveauLance: null, nomVu: null, modIncantation: 3 });
    expect(lance.degats.size).toBe(0);
    expect(lance.ratees).toEqual([]);
  });
});
