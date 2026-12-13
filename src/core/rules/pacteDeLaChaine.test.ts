import { describe, expect, it } from "vitest";
import type { NpcAttack } from "@/src/core/rules/npcRolls";
import {
  attaqueDuFamilierDemandee,
  attaqueInvestie,
  CHOIX_PAGE_DES_NOMS,
  inscrireSurLaPage,
  pageDesNoms,
  paiementDuFamilier,
  perceptionDemandee,
  placesDeLaPage,
  typeInvestiDemande,
} from "@/src/core/rules/pacteDeLaChaine";

const libre = { pacte: true, engagement: false, attaqueLibre: true, bonusLibre: true, reactionDuFamilier: true };

describe("V4-138 — le paiement de l'attaque du familier", () => {
  it("sans le Pacte de la chaîne, un familier n'attaque pas", () => {
    expect(paiementDuFamilier({ ...libre, pacte: false })).toEqual({ ok: false, raison: "sans_pacte" });
  });
  it("avec le pacte : une attaque cédée, avec la Réaction du familier", () => {
    expect(paiementDuFamilier(libre)).toEqual({ ok: true, paiement: "attaque" });
    expect(paiementDuFamilier({ ...libre, reactionDuFamilier: false })).toEqual({ ok: false, raison: "sans_reaction" });
    expect(paiementDuFamilier({ ...libre, attaqueLibre: false })).toEqual({ ok: false, raison: "sans_attaque" });
  });
  it("l'action Bonus demande l'Engagement du maître des chaînes", () => {
    expect(paiementDuFamilier({ ...libre, demande: "bonus" })).toEqual({ ok: false, raison: "sans_engagement" });
    expect(paiementDuFamilier({ ...libre, engagement: true, demande: "bonus" })).toEqual({ ok: true, paiement: "bonus" });
    expect(paiementDuFamilier({ ...libre, engagement: true, demande: "bonus", bonusLibre: false })).toEqual({ ok: false, raison: "sans_bonus" });
  });
  it("sans demande, l'action Bonus quand plus aucune attaque ne reste (Engagement)", () => {
    expect(paiementDuFamilier({ ...libre, engagement: true, attaqueLibre: false })).toEqual({ ok: true, paiement: "bonus" });
    expect(paiementDuFamilier({ ...libre, engagement: true, attaqueLibre: false, bonusLibre: false })).toEqual({ ok: false, raison: "sans_attaque" });
  });
});

describe("V4-138 — l'attaque investie", () => {
  const morsure: NpcAttack = {
    name: "Morsure",
    melee: true,
    ranged: false,
    attackBonus: 4,
    damage: [{ count: 1, faces: 4, bonus: 2, type: "piercing" }, { count: 1, faces: 6, bonus: 0, type: "poison" }],
    onHit: [{ action: "saving_throw", who: "target", ability: "con", dc: { op: "num", value: 11 }, on_fail: [{ action: "apply_condition", who: "target", key: "poisoned" }] }],
  };
  it("les dégâts physiques deviennent radiants, les autres restent ; la sauvegarde prend le DD de l'occultiste", () => {
    const a = attaqueInvestie(morsure, { type: "radiant", dd: 15 });
    expect(a.damage.map((d) => d.type)).toEqual(["radiant", "poison"]);
    expect(a.onHit?.[0]).toMatchObject({ action: "saving_throw", dc: { op: "num", value: 15 } });
  });
  it("sans choix, rien ne change", () => {
    expect(attaqueInvestie(morsure, { type: null, dd: null })).toEqual(morsure);
  });
});

describe("V4-138 — la phrase du solo", () => {
  it("lit l'attaque du familier, son paiement et son type", () => {
    expect(attaqueDuFamilierDemandee("Mon familier attaque le garde", ["Grisaille"])).toEqual({ paiement: null, type: null });
    expect(attaqueDuFamilierDemandee("Grisaille mord le bandit en action bonus, dégâts nécrotiques", ["Grisaille"])).toEqual({ paiement: "bonus", type: "necrotic" });
    expect(attaqueDuFamilierDemandee("je cède une attaque : mon familier frappe le garde", [])).toEqual({ paiement: "attaque", type: null });
    expect(attaqueDuFamilierDemandee("j'attaque le garde", ["Grisaille"])).toBeNull();
    expect(attaqueDuFamilierDemandee("mon familier va voir la cave", [])).toBeNull();
  });
  it("lit le type investi et la perception transférée", () => {
    expect(typeInvestiDemande("en radiant")).toBe("radiant");
    expect(typeInvestiDemande("rien")).toBeNull();
    expect(perceptionDemandee("je regarde par les yeux de mon corbeau")).toBe(true);
    expect(perceptionDemandee("je regarde la porte")).toBe(false);
  });
});

describe("V4-138 — la page des noms", () => {
  it("autant de places que le Charisme, une au moins", () => {
    expect(placesDeLaPage(4)).toBe(4);
    expect(placesDeLaPage(-1)).toBe(1);
  });
  it("inscrit sans doublon, jusqu'à la page pleine", () => {
    expect(inscrireSurLaPage(["a"], "b", 2)).toEqual({ ok: true, page: ["a", "b"] });
    expect(inscrireSurLaPage(["a"], "a", 2)).toEqual({ ok: false, raison: "deja_inscrit" });
    expect(inscrireSurLaPage(["a", "b"], "c", 2)).toEqual({ ok: false, raison: "page_pleine" });
  });
  it("lit la page dans les choix de la fiche", () => {
    expect(pageDesNoms({ [CHOIX_PAGE_DES_NOMS]: ["a", 3, "b"] })).toEqual(["a", "b"]);
    expect(pageDesNoms({})).toEqual([]);
  });
});
