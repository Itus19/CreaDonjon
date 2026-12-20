import { readFileSync } from "node:fs";
import { effectsV1ToV2 } from "@/src/core/rules/spellForm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IncantationPnj } from "@/src/core/rules/npcSpells";

/** V3.2-161 — Un PNJ lance un sort : le dé du serveur est simulé ; on vérifie le DD de la fiche, les dégâts, et que le nom ne sort que reconnu (V3.2-147). */

let des: number[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max, des.shift() ?? 1) - 1 } }));

const { lancerUnSoinTotal, resoudreSortDePnj, sortsJouables } = await import("./npcSpellCasting");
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

describe("V4-195 — Couteau de glace lancé par un PNJ : la cible et ses voisines sauvegardent", () => {
  const donnees = JSON.parse(readFileSync("data/srd/spell-effects-2024.json", "utf8")) as Record<string, { payload?: Mecanique["effets"] }>;
  const couteau: Mecanique = { ...bouleDeFeu, key: "ice-knife", nom: "Couteau de glace", niveau: 1, genre: "attack", sauvegarde: null, typeDegats: "piercing", effets: donnees["ice-knife"]!.payload, scaling: undefined, zone: null };
  const dragon: IncantationPnj = { caracteristique: "cha", dd: 14, bonusAttaque: 6, sorts: [{ key: "ice-knife", nom: "Ice Knife", usages: null, niveauLance: null }] };

  it("raté ou touché, l'éclat explose : un jet de dégâts de froid pour toutes celles qui ratent, la réussite n'en subit aucun", () => {
    // Le d20 de l'attaque, les 2d6 de froid (un seul jet pour toutes), puis les trois sauvegardes.
    des = [2, 3, 3, 4, 4, 19];
    const lance = resoudreSortDePnj({
      lanceur: "Le dragon",
      cibles: [
        { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 0 },
        { id: "brann", label: "Brann", ac: 14, bonusSauvegarde: () => 0 },
        { id: "mira", label: "Mira", ac: 12, bonusSauvegarde: () => 0 },
      ],
      incantation: dragon,
      mecanique: couteau,
      niveauLance: null,
      nomVu: "Couteau de glace",
      modIncantation: 4,
    });
    // L'attaque (2 + 6 contre CA 15) rate : aucun dégât perforant.
    expect(lance.degats.size).toBe(0);
    expect(lance.eclats?.type).toBe("cold");
    const surPj = lance.eclats?.degats.get("pj") ?? 0;
    expect(surPj).toBe(6);
    expect(lance.eclats?.degats.get("brann")).toBe(surPj);
    expect(lance.eclats?.degats.has("mira")).toBe(false);
    expect(lance.faits[1]).toMatch(/^Couteau de glace explose : sauvegarde de Dextérité — Ysolde rate, \d+ dégâts de froid ; Brann rate, \d+ dégâts de froid ; Mira réussit, aucun dégât\.$/);
  });

  it("à la table, le PJ joué par une personne fait sa sauvegarde lui-même : ses dégâts en cas d'échec sont figés", () => {
    des = [2, 3, 3, 4];
    const lance = resoudreSortDePnj({
      lanceur: "Le dragon",
      cibles: [
        { id: "gob", label: "Gobelin", ac: 13, bonusSauvegarde: () => 0 },
        { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 0, demandee: true },
      ],
      incantation: dragon,
      mecanique: couteau,
      niveauLance: null,
      nomVu: "Couteau de glace",
      modIncantation: 4,
    });
    expect(lance.eclats?.degats).toEqual(new Map([["gob", 6]]));
    expect(lance.eclats?.figes).toEqual({ pj: 6 });
    expect(lance.eclats?.caracteristique).toBe("dex");
    expect(lance.faits[1]).toContain("Ysolde fait sa sauvegarde");
  });
});

describe("V4-151 — un PNJ prononce un mot de pouvoir", () => {

  const donnees = JSON.parse(readFileSync("data/srd/spell-effects-2024.json", "utf8")) as Record<string, { payload?: Mecanique["effets"] }>;
  const mot = (key: string, nom: string, niveau: number): Mecanique => ({
    key,
    nom,
    niveau,
    genre: "threshold",
    sauvegarde: null,
    typeDegats: undefined,
    impose: key === "power-word-stun",
    effets: donnees[key]!.payload,
    scaling: undefined,
    zone: null,
  });
  const mortel = mot("power-word-kill", "Mot de pouvoir mortel", 9);
  const etourdissant = mot("power-word-stun", "Mot de pouvoir étourdissant", 8);
  const liche: IncantationPnj = { caracteristique: "int", dd: 20, bonusAttaque: null, sorts: [{ key: "power-word-kill", nom: "Power Word Kill", usages: 1, niveauLance: null }, { key: "power-word-stun", nom: "Power Word Stun", usages: 1, niveauLance: null }] };
  const ysolde = (current: number) => ({ id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2, pv: { current, max: 120, temp: 0 } });

  it("jouables : Mortel vaut ses 12d12 au-dessus du seuil (le PNJ ignore les PV) ; Étourdissant impose Étourdi", () => {
    const m = new Map([["power-word-kill", mortel], ["power-word-stun", etourdissant]]);
    expect(sortsJouables(liche, m, {})).toEqual([
      { key: "power-word-kill", usages: 1, utilises: 0, moyenne: 78, impose: false },
      { key: "power-word-stun", usages: 1, utilises: 0, moyenne: 0, impose: true, etats: ["stunned"] },
    ]);
  });

  it("V4-195 — Stabilisation ne vaut rien comme attaque ; lancée par le MJ, la cible à 0 PV devient stable", () => {
    const stab = { ...mot("spare-the-dying", "Stabilisation", 0), impose: false };
    const pretre: IncantationPnj = { caracteristique: "wis", dd: 13, bonusAttaque: null, sorts: [{ key: "spare-the-dying", nom: "Spare the Dying", usages: null, niveauLance: null }] };
    // Sans dégâts ni état imposé, il ne vaut rien comme attaque : `sortDuTour` ne le choisit jamais contre un ennemi.
    expect(sortsJouables(pretre, new Map([["spare-the-dying", stab]]), {})).toEqual([{ key: "spare-the-dying", usages: null, utilises: 0, moyenne: 0, impose: false }]);
    const lance = resoudreSortDePnj({ lanceur: "Le prêtre", cibles: [ysolde(0)], incantation: pretre, mecanique: stab, niveauLance: null, nomVu: "Stabilisation", modIncantation: 3 });
    expect(lance.faits[0]).toContain("Ysolde devient stable");
    expect(lance.motDePouvoir?.stables).toEqual([{ action: "stabilize", who: "pj" }]);
  });

  it("Mortel sur une cible à 100 PV ou moins : morte sur le coup, des dégâts qui passent son maximum", () => {
    const lance = resoudreSortDePnj({ lanceur: "La liche", cibles: [ysolde(40)], incantation: liche, mecanique: mortel, niveauLance: null, nomVu: "Mot de pouvoir mortel", modIncantation: 5 });
    expect(lance.faits[0]).toContain("Ysolde meurt");
    expect(lance.degats.get("pj")).toBe(160);
    expect(lance.motDePouvoir?.degats[0]).toMatchObject({ who: "pj", lethal: true });
  });

  it("Mortel au-dessus de 100 PV : 12d12 psychiques", () => {
    des = Array(12).fill(6);
    const lance = resoudreSortDePnj({ lanceur: "La liche", cibles: [{ ...ysolde(110), pv: { current: 110, max: 120, temp: 0 } }], incantation: liche, mecanique: mortel, niveauLance: null, nomVu: null, modIncantation: 5 });
    expect(lance.degats.get("pj")).toBe(72);
    expect(lance.faits[0]).toContain("un sort");
  });

  it("Étourdissant à 150 PV ou moins : Étourdi tenu, sauvegarde de Constitution au DD de la fiche", () => {
    const lance = resoudreSortDePnj({ lanceur: "Le glabrezu", cibles: [ysolde(90)], incantation: { ...liche, dd: 16 }, mecanique: etourdissant, niveauLance: null, nomVu: null, modIncantation: 4 });
    expect(lance.ratees).toEqual(["pj"]);
    expect(lance.motDePouvoir?.tenus[0]).toMatchObject({ bearer: "pj", conditions: ["stunned"], repeatSave: { ability: "con", dc: 16 } });
    expect(lance.degats.size).toBe(0);
  });

  it("PV inconnus : rien n'est tranché", () => {
    const lance = resoudreSortDePnj({ lanceur: "La liche", cibles: [{ id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2 }], incantation: liche, mecanique: mortel, niveauLance: null, nomVu: null, modIncantation: 5 });
    expect(lance.faits[0]).toContain("points de vie inconnus");
    expect(lance.degats.size).toBe(0);
  });

  it("Mot de pouvoir guérisseur : tous les PV rendus, les cinq états levés et À terre marqué « par sa Réaction »", () => {
    const guerisseur: Mecanique = { ...mortel, key: "power-word-heal", nom: "Mot de pouvoir guérisseur", genre: "heal", impose: false, effets: donnees["power-word-heal"]!.payload };
    const r = lancerUnSoinTotal(guerisseur, 9, { id: "participant:g1", pv: { current: 0, max: 85, temp: 0 } });
    expect(r?.soin).toBe(85);
    expect(r?.leves).toHaveLength(6);
    expect(r?.leves.find((e) => e.key === "prone")).toMatchObject({ reaction: true });
    expect(lancerUnSoinTotal(mortel, 9, { id: "x", pv: { current: 1, max: 2, temp: 0 } })).toBeNull();
  });
});

describe("resoudreSortDePnj — V4-118 (H13), une table sans remise", () => {
  const table = {
    action: "roll_table" as const,
    label: "Cartes du mage",
    die: 2,
    without_replacement: true as const,
    entries: [
      { from: 1, to: 1, label: "Soleil", effects: [] },
      { from: 2, to: 2, label: "Lune", effects: [] },
    ],
  };
  const cartes: Mecanique = { ...bouleDeFeu, key: "cartes", nom: "Cartes", genre: "damage", sauvegarde: null, typeDegats: undefined, scaling: undefined, zone: null, effets: { ...bouleDeFeu.effets!, effects: [table] } };
  const cible = { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 2 };

  it("rend ce qu'il a tiré, et lit ses usages : la carte tirée ne revient pas", () => {
    des = [1];
    const premier = resoudreSortDePnj({ lanceur: "Le mage", cibles: [cible], incantation: mage, mecanique: cartes, niveauLance: 3, nomVu: null, modIncantation: 3, usages: {} });
    expect(premier.tirages).toEqual({ "table:Cartes du mage": 0b01 });
    des = [1];
    const second = resoudreSortDePnj({ lanceur: "Le mage", cibles: [cible], incantation: mage, mecanique: cartes, niveauLance: 3, nomVu: null, modIncantation: 3, usages: { "spell:fireball": 1, ...premier.tirages } });
    expect(second.tirages).toEqual({ "table:Cartes du mage": 0b11 });
  });
});
