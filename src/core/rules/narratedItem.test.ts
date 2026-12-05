import { describe, expect, it } from "vitest";
import { itemFromNarration, jugerObjetVu } from "./narratedItem";

const inventaire = (items: unknown[]) => ({ __v: 1 as const, items: items as never, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

describe("itemFromNarration — V3.2-54, un objet nommé par le récit entre dans l'inventaire", () => {
  it("une arme ou une armure absente de la fiche est refusée : la fiche tirée à la création l'emporte", () => {
    expect(itemFromNarration({ name: "une dague" }, inventaire([]))).toBeNull();
    expect(itemFromNarration({ name: "Cotte de mailles" }, inventaire([]))).toBeNull();
  });

  it("un objet sans règle reste un objet en ligne, avec son nom", () => {
    expect(itemFromNarration({ name: "Chope d'étain" }, inventaire([]))).toEqual({ id: "recit-0", qty: 1, equipped: true, label: "Chope d'étain" });
  });

  it("un objet déjà là n'entre pas une seconde fois, même écrit autrement", () => {
    expect(itemFromNarration({ name: "Tablier" }, inventaire([{ id: "pnj-0", qty: 1, label: "tablier" }]))).toBeNull();
  });

  it("l'identifiant ne reprend jamais celui d'un objet existant", () => {
    const inv = inventaire([{ id: "recit-0", qty: 1, label: "Chope" }]);
    expect(itemFromNarration({ name: "Torchon" }, inv)?.id).toBe("recit-1");
  });

  it("un nom vide ou trop long est refusé", () => {
    expect(itemFromNarration({ name: "  " }, inventaire([]))).toBeNull();
    expect(itemFromNarration({ name: "x".repeat(81) }, inventaire([]))).toBeNull();
  });
});

describe("jugerObjetVu — V3.2-64, l'objet que le récit montre, confronté à la fiche", () => {
  const sac = {
    __v: 1 as const,
    items: [
      { id: "a", qty: 1, equipped: true, label: "Chope d'étain" },
      { id: "b", qty: 1, equipped: true, ref: { kind: "rule" as const, key: "dagger" } },
      { id: "c", qty: 1, equipped: true, concealed: true, conceal_dc: 14, label: "Lettre cachetée" },
    ],
    containers: [],
    currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
  };
  const noms = { b: "Dague" };

  it("un objet de la fiche, visible : il est découvert, rien ne s'ajoute", () => {
    expect(jugerObjetVu("la chope d'etain", sac, noms)).toEqual({ verdict: "revele", itemId: "a" });
    expect(jugerObjetVu("sa dague", sac, noms)).toEqual({ verdict: "revele", itemId: "b" });
    expect(jugerObjetVu("couteau", sac, {})).toEqual({ verdict: "revele", itemId: "b" });
  });

  it("un objet caché ne se voit pas sans jet : refusé", () => {
    expect(jugerObjetVu("une lettre cachetée", sac, noms)).toEqual({ verdict: "refuse", raison: "cache" });
  });

  it("une arme absente de la fiche : refusée, la fiche l'emporte", () => {
    expect(jugerObjetVu("épée longue", sac, noms)).toEqual({ verdict: "refuse", raison: "absent_de_la_fiche" });
  });

  it("un objet ordinaire absent : il entre dans l'inventaire", () => {
    const vu = jugerObjetVu("un torchon", sac, noms);
    expect(vu.verdict).toBe("nouveau");
    expect(vu.verdict === "nouveau" && vu.item).toMatchObject({ label: "Torchon", equipped: true });
  });
});
