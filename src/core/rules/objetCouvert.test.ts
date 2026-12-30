import { describe, expect, it } from "vitest";
import { basculerLaCouverture, couverturesPossibles, estCouvert, gesteDeCouverture, MARQUE_COUVERT } from "./objetCouvert";

describe("V4-195 — l'objet d'un sort de lumière ou de ténèbres, recouvert", () => {
  const tenebres = { instanceId: "e1", label: "Ténèbres", ruleKey: "darkness", zone: { anchor: "spell_object" as const } };
  const toile = { instanceId: "e2", label: "Toile d'araignée", ruleKey: "web", zone: { anchor: "spell_object" as const } };
  const objet = { id: "o1", pos: { x: 0, y: 0 }, conditions: [] as string[] };

  it("la marque se pose et s'ôte, sans doublon", () => {
    expect(basculerLaCouverture(["x"], true)).toEqual(["x", MARQUE_COUVERT]);
    expect(basculerLaCouverture(["x", MARQUE_COUVERT], true)).toEqual(["x", MARQUE_COUVERT]);
    expect(basculerLaCouverture(["x", MARQUE_COUVERT], false)).toEqual(["x"]);
    expect(estCouvert([MARQUE_COUVERT])).toBe(true);
  });

  it("au contact de l'objet, on peut le couvrir ; recouvert, le découvrir ; pas une toile, pas de loin", () => {
    const pres = { id: "pj", pos: { x: 1.5, y: 0 } };
    expect(couverturesPossibles([tenebres, toile], () => objet, pres)).toEqual([{ zoneId: "e1", objetId: "o1", objet: "Ténèbres", couvert: false }]);
    expect(couverturesPossibles([tenebres], () => ({ ...objet, conditions: [MARQUE_COUVERT] }), pres)[0]?.couvert).toBe(true);
    expect(couverturesPossibles([tenebres], () => objet, { id: "pj", pos: { x: 4.5, y: 0 } })).toEqual([]);
    expect(couverturesPossibles([tenebres], () => ({ ...objet, pos: null }), pres)).toEqual([]);
  });

  it("la phrase du solo : couvrir, recouvrir, cacher sous ; découvrir", () => {
    expect(gesteDeCouverture("Je couvre la pierre des ténèbres de ma cape")).toBe("couvrir");
    expect(gesteDeCouverture("je recouvre l'objet")).toBe("couvrir");
    expect(gesteDeCouverture("Je découvre la pierre")).toBe("decouvrir");
    expect(gesteDeCouverture("j'attaque le gobelin")).toBeNull();
  });
});
