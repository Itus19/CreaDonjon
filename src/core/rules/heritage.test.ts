import { describe, expect, it } from "vitest";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { axesHerites, fusionnerHeritage, heritiersPossibles, relationDHeritage } from "./heritage";

const vide = (): InventoryBlockData => ({ __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

describe("axesHerites (ADR 0130, 2c)", () => {
  it("V3.2-158 : après dix ans d'absence, la moitié héritée s'estompe encore de moitié", () => {
    expect(axesHerites({ friendship_hostility: 80, trust_distrust: -3 }, 120)).toEqual({ friendship_hostility: 20 });
  });

  it("la moitié de chaque sentiment, arrondie vers zéro, sans les axes inconnus ni les zéros", () => {
    expect(axesHerites({ friendship_hostility: 61, trust_distrust: -35, fear_assurance: 1, inconnu: 80 })).toEqual({ friendship_hostility: 30, trust_distrust: -17 });
  });
  it("rien d'exploitable, rien d'hérité", () => {
    expect(axesHerites({})).toEqual({});
    expect(axesHerites({ friendship_hostility: "beaucoup" })).toEqual({});
  });
});

describe("fusionnerHeritage", () => {
  it("l'héritier reçoit les objets (déséquipés) et la bourse ; le défunt n'a plus rien", () => {
    const defunt: InventoryBlockData = {
      __v: 1,
      items: [
        { id: "epee", qty: 1, equipped: true, label: "Épée longue" },
        { id: "sac", qty: 1, label: "Sac" },
        { id: "corde", qty: 1, label: "Corde" },
      ],
      containers: [{ id: "c1", label: "Sac à dos", contains: ["corde"] }],
      currency: { pp: 1, gp: 12, ep: 0, sp: 3, cp: 7, extra: { perle: 2 } },
    };
    const heritier: InventoryBlockData = { ...vide(), items: [{ id: "sac", qty: 1, label: "Besace" }], currency: { pp: 0, gp: 2, ep: 0, sp: 0, cp: 0, extra: { perle: 1 } } };
    const { heritier: h, defunt: d, objets } = fusionnerHeritage(heritier, defunt);
    expect(objets).toBe(3);
    expect(h.items.map((i) => i.id)).toEqual(["sac", "epee", "sac-herite", "corde"]);
    expect(h.items.find((i) => i.id === "epee")?.equipped).toBe(false);
    expect(h.containers).toEqual([{ id: "c1", label: "Sac à dos", contains: ["corde"] }]);
    expect(h.currency).toEqual({ pp: 1, gp: 14, ep: 0, sp: 3, cp: 7, extra: { perle: 3 } });
    expect(d).toEqual(vide());
  });

  it("un conteneur dont l'identifiant existe déjà est renommé, ses objets suivent", () => {
    const defunt: InventoryBlockData = { ...vide(), items: [{ id: "x", qty: 1, label: "Pomme" }], containers: [{ id: "c1", label: "Bourse", contains: ["x"] }] };
    const heritier: InventoryBlockData = { ...vide(), items: [{ id: "x", qty: 1, label: "Pain" }], containers: [{ id: "c1", label: "Sac", contains: ["x"] }] };
    const { heritier: h } = fusionnerHeritage(heritier, defunt);
    expect(h.containers).toEqual([
      { id: "c1", label: "Sac", contains: ["x"] },
      { id: "c1-herite", label: "Bourse", contains: ["x-herite"] },
    ]);
  });
});

describe("heritiersPossibles", () => {
  const relations = [
    { type: "parent_of", direction: "out" as const, autre: "enfant" },
    { type: "parent_of", direction: "in" as const, autre: "mere" },
    { type: "sibling_of", direction: "in" as const, autre: "soeur" },
    { type: "half_sibling_of", direction: "out" as const, autre: "demi" },
    { type: "mentor_of", direction: "out" as const, autre: "apprenti" },
    { type: "mentor_of", direction: "in" as const, autre: "maitre" },
    { type: "friend_of", direction: "out" as const, autre: "ami" },
    { type: "parent_of", direction: "out" as const, autre: "enfant-mort" },
  ];
  it("enfants, frères et sœurs (demi compris), apprentis ; vivants, sans doublon", () => {
    expect(heritiersPossibles({ relations: [...relations, relations[0]], morts: new Set(["enfant-mort"]) })).toEqual([
      { id: "enfant", lien: "enfant" },
      { id: "soeur", lien: "fratrie" },
      { id: "demi", lien: "fratrie" },
      { id: "apprenti", lien: "apprenti" },
    ]);
  });
});

describe("relationDHeritage", () => {
  it("le lien écrit dans le wiki pour un héritier créé, du défunt vers lui", () => {
    expect(relationDHeritage("enfant")).toBe("parent_of");
    expect(relationDHeritage("fratrie")).toBe("sibling_of");
    expect(relationDHeritage("apprenti")).toBe("mentor_of");
  });
});
