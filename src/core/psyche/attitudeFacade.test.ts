import { describe, expect, it } from "vitest";
import {
  appliquerSouvenir,
  consigneFacade,
  lireShownDeltas,
  rejouerAttitude,
  souvenirDeFacade,
  validerFacadeProposee,
  type SouvenirAttitude,
} from "./attitudeFacade";
import { applyDelta } from "./apply";

describe("lireShownDeltas", () => {
  it("lit les axes connus et la remise à zéro", () => {
    expect(lireShownDeltas({ reset: true, friendship_hostility: 40, inconnu: 3 })).toEqual({ reset: true, deltas: { friendship_hostility: 40 } });
  });
  it("un journal ancien (objet vide, nul) ne touche pas à la façade", () => {
    expect(lireShownDeltas({})).toEqual({ reset: false, deltas: {} });
    expect(lireShownDeltas(null)).toEqual({ reset: false, deltas: {} });
  });
});

describe("appliquerSouvenir", () => {
  it("sans façade, seul le ressenti bouge", () => {
    expect(appliquerSouvenir({ axes: {}, shown: null }, { deltas: { friendship_hostility: 20 } })).toEqual({ axes: { friendship_hostility: 20 }, shown: null });
  });
  it("la façade s'amortit comme le ressenti", () => {
    const etat = appliquerSouvenir({ axes: {}, shown: { friendship_hostility: 50 } }, { deltas: {}, shownDeltas: { friendship_hostility: 20 } });
    expect(etat.shown).toEqual({ friendship_hostility: applyDelta(50, 20) });
  });
  it("une remise à « ce qu'il ressent » repasse la façade à nul", () => {
    expect(appliquerSouvenir({ axes: { friendship_hostility: -80 }, shown: { friendship_hostility: 40 } }, { deltas: {}, shownDeltas: { reset: true } }).shown).toBeNull();
  });
});

describe("souvenirDeFacade", () => {
  it("pose une façade exacte, quelle que soit la façade d'avant", () => {
    const souvenir = souvenirDeFacade({ friendship_hostility: 37 });
    const etat = appliquerSouvenir({ axes: {}, shown: { friendship_hostility: -90, trust_distrust: 12 } }, { deltas: {}, shownDeltas: souvenir });
    expect(etat.shown).toEqual({ friendship_hostility: 37 });
  });
  it("nulle : la façade tombe", () => {
    expect(souvenirDeFacade(null)).toEqual({ reset: true });
  });
});

describe("rejouerAttitude", () => {
  it("rejouer le journal reconstruit exactement les deux séries", () => {
    const journal: SouvenirAttitude[] = [
      { deltas: { friendship_hostility: -30 } },
      { deltas: { friendship_hostility: -40 }, shownDeltas: souvenirDeFacade({ friendship_hostility: 30 }) },
      { deltas: { trust_distrust: 10 }, shownDeltas: { friendship_hostility: 15 } },
      { deltas: { friendship_hostility: -10 } },
    ];
    // Le même chemin, pas à pas, que l'écriture incrémentale de `addAttitudeEvent`.
    let etat = { axes: {}, shown: null } as ReturnType<typeof rejouerAttitude>;
    for (const s of journal) etat = appliquerSouvenir(etat, s);
    expect(rejouerAttitude(journal)).toEqual(etat);
    expect(etat.axes).toEqual({ friendship_hostility: applyDelta(applyDelta(applyDelta(0, -30), -40), -10), trust_distrust: 10 });
    expect(etat.shown).toEqual({ friendship_hostility: applyDelta(30, 15) });
  });
  it("une façade levée puis reposée repart de la nouvelle valeur", () => {
    const etat = rejouerAttitude([
      { deltas: {}, shownDeltas: souvenirDeFacade({ friendship_hostility: 60 }) },
      { deltas: {}, shownDeltas: souvenirDeFacade(null) },
      { deltas: {}, shownDeltas: souvenirDeFacade({ attraction_repulsion: 25 }) },
    ]);
    expect(etat.shown).toEqual({ attraction_repulsion: 25 });
  });
});

describe("consigneFacade", () => {
  it("il te hait, il te sourit : les deux mots sous la consigne", () => {
    const texte = consigneFacade({ friendship_hostility: -80 }, { friendship_hostility: 40 });
    expect(texte).toContain("haineux");
    expect(texte).toContain("amical");
    expect(texte).toContain("narre seulement ce qu'il laisse voir");
  });
  it("sans façade, ou une façade de même bande : rien", () => {
    expect(consigneFacade({ friendship_hostility: -80 }, null)).toBeNull();
    expect(consigneFacade({ friendship_hostility: 40 }, { friendship_hostility: 45 })).toBeNull();
  });
});

describe("validerFacadeProposee", () => {
  it("l'IA propose une bande, le moteur pose le chiffre", () => {
    const v = validerFacadeProposee({ axis: "friendship_hostility", shows: "strong_pos" }, { axes: { friendship_hostility: -80 }, shown: null });
    expect(v).toEqual({ ok: true, facade: { friendship_hostility: 50 }, signale: true });
  });
  it("un changement d'un cran n'est pas signalé", () => {
    const v = validerFacadeProposee({ axis: "friendship_hostility", shows: "slight_pos" }, { axes: { friendship_hostility: 5 }, shown: null });
    expect(v).toEqual({ ok: true, facade: { friendship_hostility: 22 }, signale: false });
  });
  it("cesser de feindre retire l'axe, et la façade vide tombe", () => {
    const v = validerFacadeProposee({ axis: "friendship_hostility", shows: "felt" }, { axes: { friendship_hostility: -80 }, shown: { friendship_hostility: 40 } });
    expect(v).toEqual({ ok: true, facade: null, signale: true });
  });
  it("cesser de feindre garde les autres axes feints", () => {
    const v = validerFacadeProposee({ axis: "friendship_hostility", shows: "felt" }, { axes: {}, shown: { friendship_hostility: 40, trust_distrust: 30 } });
    expect(v).toEqual({ ok: true, facade: { trust_distrust: 30 }, signale: true });
  });
  it("montrer ce qu'on montre déjà : refusé, rien à écrire", () => {
    expect(validerFacadeProposee({ axis: "friendship_hostility", shows: "strong_pos" }, { axes: {}, shown: { friendship_hostility: 45 } })).toEqual({ ok: false, raison: "inchange" });
    expect(validerFacadeProposee({ axis: "friendship_hostility", shows: "felt" }, { axes: { friendship_hostility: 3 }, shown: null })).toEqual({ ok: false, raison: "inchange" });
  });
  it("feindre ce qu'on ressent déjà : refusé", () => {
    expect(validerFacadeProposee({ axis: "friendship_hostility", shows: "neutral" }, { axes: { friendship_hostility: 4 }, shown: null })).toEqual({ ok: false, raison: "inchange" });
  });
});
