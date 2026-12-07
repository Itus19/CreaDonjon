import { describe, expect, it } from "vitest";
import { zCharacterBlockData } from "../schemas/blocks/character";
import { zInventoryBlockData } from "../schemas/blocks/inventory";
import {
  blocPersonnage,
  bonusDHistorique,
  equiperDepart,
  caracteristiquesFinales,
  inventaireDeDepart,
  ordreDesCaracteristiques,
  repartirTableauStandard,
  tirerPersonnage,
  type CatalogueTirage,
} from "./personnageTire";

const CATALOGUE: CatalogueTirage = {
  classes: [
    {
      key: "fighter",
      label: "Guerrier",
      suggested: ["str", "con", "dex", "wis", "cha", "int"],
      equipement: {
        fixed: [],
        choices: [
          {
            options: [
              { label: "A", items: [{ ref: { kind: "rule", key: "chain-mail" }, label: "Cotte de mailles", quantity: 1 }], gold: { value: 4, unit: "gp" } },
              { label: "B", items: [], gold: { value: 155, unit: "gp" } },
            ],
          },
        ],
      },
    },
    {
      key: "wizard",
      label: "Magicien",
      suggested: ["int"],
      equipement: { fixed: [{ ref: { kind: "rule", key: "spellbook" }, label: "Grimoire", quantity: 1 }], choices: [] },
    },
  ],
  especes: [
    { key: "human", label: "Humain" },
    { key: "elf", label: "Elfe" },
  ],
  historiques: [
    {
      key: "soldier",
      label: "Soldat",
      abilities: ["str", "dex", "con"],
      equipement: [
        {
          label: "A",
          items: [
            { label: "Boîte de jeux", quantity: 1, category_options: [{ kind: "rule", key: "dice-set" }, { kind: "rule", key: "playing-cards" }] },
          ],
          gold: { value: 14, unit: "gp" },
        },
        { label: "B", items: [], gold: { value: 50, unit: "gp" } },
      ],
    },
    { key: "sage", label: "Sage", abilities: ["con", "int", "wis"], equipement: [{ label: "A", items: [], gold: { value: 8, unit: "gp" } }] },
  ],
};

describe("tableau standard", () => {
  it("complète un ordre suggéré partiel par le repli, sans doublon", () => {
    expect(ordreDesCaracteristiques(["int"])).toEqual(["int", "con", "dex", "wis", "str", "cha"]);
    expect(ordreDesCaracteristiques(["str", "con", "dex", "wis", "cha", "int"])).toEqual(["str", "con", "dex", "wis", "cha", "int"]);
  });

  it("pose 15 sur la première caractéristique et 8 sur la dernière", () => {
    expect(repartirTableauStandard(["str", "con", "dex", "wis", "cha", "int"])).toEqual({ str: 15, con: 14, dex: 13, wis: 12, cha: 10, int: 8 });
  });

  it("met le +2 d'historique sur la caractéristique que la classe préfère, le +1 sur la suivante", () => {
    expect(bonusDHistorique(["str", "dex", "con"], ["str", "con", "dex", "wis", "cha", "int"])).toEqual({ str: 2, con: 1 });
    expect(bonusDHistorique([], ["str"])).toEqual({});
  });
});

describe("tirerPersonnage", () => {
  it("rend le même personnage pour la même graine, la même classe et le même compteur", () => {
    expect(tirerPersonnage(CATALOGUE, 42, "fighter", 0)).toEqual(tirerPersonnage(CATALOGUE, 42, "fighter", 0));
  });

  it("change de personnage avec le compteur ou la graine", () => {
    const a = tirerPersonnage(CATALOGUE, 42, "fighter", 0)!;
    const tirages = [1, 2, 3, 4].map((n) => tirerPersonnage(CATALOGUE, 42, "fighter", n)!);
    expect(tirages.some((t) => t.givenName !== a.givenName || t.familyName !== a.familyName)).toBe(true);
    expect(tirerPersonnage(CATALOGUE, 43, "fighter", 0)).not.toEqual(a);
  });

  it("préfère un historique qui sert la caractéristique principale de la classe", () => {
    for (let n = 0; n < 10; n++) {
      expect(tirerPersonnage(CATALOGUE, 7, "fighter", n)!.backgroundKey).toBe("soldier");
      expect(tirerPersonnage(CATALOGUE, 7, "wizard", n)!.backgroundKey).toBe("sage");
    }
  });

  it("rend null pour une classe absente du ruleset", () => {
    expect(tirerPersonnage(CATALOGUE, 1, "bard", 0)).toBeNull();
  });

  it("tient sans espèce ni historique", () => {
    const p = tirerPersonnage({ ...CATALOGUE, especes: [], historiques: [] }, 1, "fighter", 0)!;
    expect(p.speciesKey).toBeNull();
    expect(p.backgroundKey).toBeNull();
    expect(p.bonus).toEqual({});
    expect(p.description.length).toBeGreaterThan(10);
  });

  it("ajoute le bonus d'historique aux caractéristiques affichées", () => {
    const p = tirerPersonnage(CATALOGUE, 3, "fighter", 0)!;
    expect(caracteristiquesFinales(p)).toEqual({ str: 17, con: 15, dex: 13, wis: 12, cha: 10, int: 8 });
  });

  it("nomme la personne dans sa description", () => {
    const p = tirerPersonnage(CATALOGUE, 5, "wizard", 0)!;
    expect(p.description).toContain(p.givenName);
  });
});

describe("blocs écrits", () => {
  it("forme un bloc character valide, avec le bonus d'historique dans les choix", () => {
    const p = tirerPersonnage(CATALOGUE, 9, "fighter", 0)!;
    const bloc = zCharacterBlockData.parse(blocPersonnage(p));
    expect(bloc.classes[0]!.class).toEqual({ kind: "rule", key: "fighter" });
    expect(bloc.choices["background.ability_bonus"]).toEqual({ kind: "background_ability_bonus", increases: { str: 2, con: 1 } });
    expect(bloc.abilities.base.str).toBe(15);
  });

  it("prend la première option de chaque choix d'équipement, et un membre de catégorie", () => {
    const p = tirerPersonnage(CATALOGUE, 9, "fighter", 0)!;
    const inv = zInventoryBlockData.parse(inventaireDeDepart(p, CATALOGUE, 9));
    expect(inv.currency.gp).toBe(18);
    expect(inv.items.map((i) => ("ref" in i && i.ref?.kind === "rule" ? i.ref.key : null))).toEqual([
      "chain-mail",
      expect.stringMatching(/^(dice-set|playing-cards)$/),
    ]);
    expect(inventaireDeDepart(p, CATALOGUE, 9)).toEqual(inv);
  });

  it("accorde les objets fixes de la classe", () => {
    const p = tirerPersonnage(CATALOGUE, 9, "wizard", 0)!;
    const inv = inventaireDeDepart(p, CATALOGUE, 9);
    expect(inv.items[0]).toMatchObject({ ref: { kind: "rule", key: "spellbook" }, notes: "class-equipment:fixed:wizard" });
  });
});

describe("equiperDepart", () => {
  it("porte la première armure, la première arme et le premier bouclier, rien d'autre", () => {
    const inv = {
      __v: 1 as const,
      containers: [],
      currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
      items: [
        { id: "1", qty: 1, ref: { kind: "rule" as const, key: "chain-mail" } },
        { id: "2", qty: 1, ref: { kind: "rule" as const, key: "greatsword" } },
        { id: "3", qty: 8, ref: { kind: "rule" as const, key: "javelin" } },
        { id: "4", qty: 1, ref: { kind: "rule" as const, key: "shield" } },
        { id: "5", qty: 1, label: "Corde" },
      ],
    };
    const places: Record<string, "armor" | "main" | "shield"> = { "chain-mail": "armor", greatsword: "main", javelin: "main", shield: "shield" };
    const porte = equiperDepart(inv, (k) => places[k] ?? null);
    expect(porte.items.map((i) => i.equipped === true)).toEqual([true, true, false, true, false]);
  });
});
