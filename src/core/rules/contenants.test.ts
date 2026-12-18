import { describe, expect, it } from "vitest";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { objetNommeDansLeSac, rangementDemande, rangerDansLeContenant, sortirDuContenant } from "./contenants";

/** V4-116 (G1, contenir) — ranger un objet dans le Sac sans fond par la phrase (SRD 5.2.1). */

const inv = (items: { id: string; label: string; w: number }[], containers: InventoryBlockData["containers"] = []): InventoryBlockData => ({
  __v: 1,
  items: items.map((i) => ({ id: i.id, qty: 1, label: i.label, weight: { value: i.w, unit: "lb" } })),
  containers,
  currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
});
const poidsDe = (i: InventoryItem) => ((i as { weight?: { value: number } }).weight?.value ?? 0) * i.qty;
const base = { nomDuContenant: "Sac sans fond", poidsDe, contenances: { sac: 500 } };

describe("rangementDemande", () => {
  it("lit « je range la corde dans le sac sans fond »", () => {
    expect(rangementDemande("Je range la corde de chanvre dans le sac sans fond.")).toEqual({ sens: "ranger", objet: "corde de chanvre", contenant: "sac sans fond" });
  });
  it("lit « je sors les flèches du sac »", () => {
    expect(rangementDemande("je sors les flèches du sac")).toEqual({ sens: "sortir", objet: "fleches", contenant: "sac" });
  });
  it("ne lit rien d'autre", () => {
    expect(rangementDemande("j'ouvre la porte")).toBeNull();
  });
});

describe("objetNommeDansLeSac", () => {
  it("trouve l'objet qui partage le plus de mots, pluriel compris", () => {
    const items = [{ n: "Corde de chanvre" }, { n: "Flèche" }];
    expect(objetNommeDansLeSac(items, (i) => i.n, "fleches")?.n).toBe("Flèche");
    expect(objetNommeDansLeSac(items, (i) => i.n, "torche")).toBeNull();
  });
});

describe("rangerDansLeContenant", () => {
  it("range l'objet : une ligne de contenant au même identifiant que le sac", () => {
    const r = rangerDansLeContenant({ ...base, inventaire: inv([{ id: "sac", label: "Sac sans fond", w: 15 }, { id: "corde", label: "Corde", w: 5 }]), objetId: "corde", contenantId: "sac" });
    expect(r.issue).toBe("range");
    if (r.issue === "range") expect(r.inventaire.containers).toEqual([{ id: "sac", label: "Sac sans fond", contains: ["corde"] }]);
  });
  it("au-delà de 500 lb, le sac et son contenu sont perdus", () => {
    const r = rangerDansLeContenant({ ...base, inventaire: inv([{ id: "sac", label: "Sac", w: 15 }, { id: "enclume", label: "Enclume", w: 450 }, { id: "lingots", label: "Lingots", w: 60 }, { id: "pain", label: "Pain", w: 1 }], [{ id: "sac", label: "Sac", contains: ["enclume"] }]), objetId: "lingots", contenantId: "sac" });
    expect(r.issue).toBe("surcharge");
    if (r.issue === "surcharge") expect(r.inventaire.items.map((i) => i.id)).toEqual(["pain"]);
  });
  it("un sac sans fond dans un autre : les deux sont détruits", () => {
    const r = rangerDansLeContenant({ ...base, contenances: { sac: 500, sac2: 500 }, inventaire: inv([{ id: "sac", label: "Sac", w: 15 }, { id: "sac2", label: "Sac", w: 15 }, { id: "pain", label: "Pain", w: 1 }]), objetId: "sac2", contenantId: "sac" });
    expect(r.issue).toBe("portail");
    if (r.issue === "portail") expect(r.inventaire.items.map((i) => i.id)).toEqual(["pain"]);
  });
  it("refuse le sac dans lui-même, et ne range pas deux fois", () => {
    const i = inv([{ id: "sac", label: "Sac", w: 15 }, { id: "corde", label: "Corde", w: 5 }], [{ id: "sac", label: "Sac", contains: ["corde"] }]);
    expect(rangerDansLeContenant({ ...base, inventaire: i, objetId: "sac", contenantId: "sac" }).issue).toBe("lui_meme");
    expect(rangerDansLeContenant({ ...base, inventaire: i, objetId: "corde", contenantId: "sac" }).issue).toBe("deja_dedans");
  });
  it("sortir l'objet le retire du contenant", () => {
    const i = inv([{ id: "sac", label: "Sac", w: 15 }, { id: "corde", label: "Corde", w: 5 }], [{ id: "sac", label: "Sac", contains: ["corde"] }]);
    const r = sortirDuContenant(i, "corde");
    expect(r.issue).toBe("sorti");
    if (r.issue === "sorti") expect(r.inventaire.containers[0]!.contains).toEqual([]);
    expect(sortirDuContenant(inv([]), "corde").issue).toBe("pas_dedans");
  });
});
