import { describe, expect, it } from "vitest";
import { basculerLaCouverture, couverturesPossibles, couvrirLaLumiereDuSort, estCouvert, gesteDeCouverture, lumiereDeSortCouverte, MARQUE_COUVERT, poseLObjetDuSort } from "./objetCouvert";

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

describe("V4-195 — la Lumière portée, recouverte", () => {
  const lumiere = { ruleKey: "light", modifiers: [{ target: "light.bright", op: "max" as const, value: 6 }, { target: "light.dim", op: "max" as const, value: 6 }] };
  it("recouverte, elle n'éclaire plus ; découverte, ses 6 m et 6 m reviennent", () => {
    const couverte = couvrirLaLumiereDuSort(lumiere, true);
    expect(couverte.modifiers).toEqual([]);
    expect(lumiereDeSortCouverte(couverte)).toBe(true);
    expect(couvrirLaLumiereDuSort(couverte, false).modifiers).toEqual(lumiere.modifiers);
    expect(lumiereDeSortCouverte(lumiere)).toBe(false);
  });
  it("une torche ou un autre effet ne se couvre pas ainsi", () => {
    const torche = { ruleKey: "torch", modifiers: lumiere.modifiers };
    expect(couvrirLaLumiereDuSort(torche, true)).toBe(torche);
    expect(lumiereDeSortCouverte(torche)).toBe(false);
  });
});

describe("V4-195 — la Lumière posée sur un objet que personne ne tient", () => {
  it("« sur une pierre que je pose au sol », « sur la table » : posée ; « sur mon bâton » : tenue ; un autre sort : non", () => {
    expect(poseLObjetDuSort("light", "Je lance Lumière sur une pierre que je pose au sol")).toBe(true);
    expect(poseLObjetDuSort("continual-flame", "Flamme éternelle sur la table")).toBe(true);
    expect(poseLObjetDuSort("light", "Lumière sur mon bâton")).toBe(false);
    expect(poseLObjetDuSort("darkness", "je pose les ténèbres au sol")).toBe(false);
  });
});
