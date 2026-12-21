import { describe, expect, it } from "vitest";
import { armeNommeeDansLaPhrase, armesLieesA, convoquerLArme, lierUneArme, ouEstLArmeLiee } from "./armesLiees";

// V4-197 — les armes liées (brique `bond_weapon`, `summon_bonded`). Données inventées.

const epee = { id: "epee", qty: 1, label: "Épée" };
const hache = { id: "hache", qty: 1, label: "Hache" };
const lance = { id: "lance", qty: 1, label: "Lance" };

describe("V4-197 — lier une arme du sac", () => {
  it("lie une arme libre ; refuse celle liée à un·e autre, ou qu'on porte harmonisée", () => {
    const r = lierUneArme([epee], { itemId: "epee", moi: "ek", max: 2 });
    expect(r.ok && r.items[0]).toMatchObject({ id: "epee", bonded_to: "ek" });
    expect(lierUneArme([{ ...epee, bonded_to: "autre" }], { itemId: "epee", moi: "ek", max: 2 })).toEqual({ ok: false, reason: "bonded_to_other" });
    expect(lierUneArme([{ ...epee, attuned: true }], { itemId: "epee", moi: "ek", max: 2 })).toEqual({ ok: false, reason: "attuned" });
    expect(lierUneArme([], { itemId: "epee", moi: "ek", max: 2 })).toEqual({ ok: false, reason: "item_not_found" });
  });

  it("deux au plus : une troisième exige d'en délier une des deux", () => {
    const deux = [{ ...epee, bonded_to: "ek" }, { ...hache, bonded_to: "ek" }, lance];
    expect(lierUneArme(deux, { itemId: "lance", moi: "ek", max: 2 })).toEqual({ ok: false, reason: "too_many_bonds" });
    const r = lierUneArme(deux, { itemId: "lance", moi: "ek", max: 2, renonce: "epee" });
    expect(r.ok && armesLieesA(r.items, "ek").map((i) => i.id)).toEqual(["hache", "lance"]);
    expect(lierUneArme(deux, { itemId: "lance", moi: "ek", max: 2, renonce: "lance" })).toEqual({ ok: false, reason: "too_many_bonds" });
  });

  it("relier une arme déjà liée à soi ne change rien", () => {
    const r = lierUneArme([{ ...epee, bonded_to: "ek" }], { itemId: "epee", moi: "ek", max: 1 });
    expect(r.ok && armesLieesA(r.items, "ek")).toHaveLength(1);
  });
});

describe("V4-197 — convoquer l'arme liée dans sa main", () => {
  it("dans son sac : elle passe en main ; une arme non liée ne se convoque pas", () => {
    const r = convoquerLArme([{ ...epee, bonded_to: "ek", equipped: false }], { itemId: "epee", moi: "ek" });
    expect(r.ok && r.items[0]?.equipped).toBe(true);
    expect(convoquerLArme([epee], { itemId: "epee", moi: "ek" })).toEqual({ ok: false, reason: "not_bonded" });
  });

  it("où est-elle : dans son sac, dans celui d'un·e autre, ou nulle part", () => {
    expect(ouEstLArmeLiee({ moi: [{ ...epee, bonded_to: "ek" }], autres: [] }, "epee", "ek")).toEqual({ ou: "moi" });
    expect(ouEstLArmeLiee({ moi: [], autres: [{ entityId: "pnj", items: [{ ...epee, bonded_to: "ek" }] }] }, "epee", "ek")).toEqual({ ou: "autre", entityId: "pnj" });
    expect(ouEstLArmeLiee({ moi: [], autres: [] }, "epee", "ek")).toEqual({ ou: "nulle_part" });
  });
});

describe("armeNommeeDansLaPhrase", () => {
  const candidates = [
    { id: "a", nom: "Épée longue" },
    { id: "b", nom: "Épée" },
    { id: "c", nom: "Hache" },
  ];
  it("prend le nom le plus long que la phrase dit, sans accents ni ponctuation", () => {
    expect(armeNommeeDansLaPhrase(candidates, "Je rappelle mon epee longue, vite !")).toBe("a");
    expect(armeNommeeDansLaPhrase(candidates, "Ma hache, reviens.")).toBe("c");
  });
  it("sans nom reconnu : la seule candidate, sinon rien", () => {
    expect(armeNommeeDansLaPhrase([candidates[2]!], "je la rappelle")).toBe("c");
    expect(armeNommeeDansLaPhrase(candidates, "je la rappelle")).toBeNull();
  });
});
