import { describe, expect, it } from "vitest";
import { applyDelta } from "./apply";
import { compensationDuRessenti, DELTA_D_AMPLEUR, jugerRessentis, SOUVENIR_ANNULE_PREFIXE, type RessentiPropose } from "./ressentiDuGeste";

const bram = "11111111-1111-1111-1111-111111111111";
const ilse = "22222222-2222-2222-2222-222222222222";

const propose = (p: Partial<RessentiPropose> = {}): RessentiPropose => ({
  npcId: bram,
  axis: "trust_distrust",
  toward: "more",
  weight: "notable",
  cause: "Tu lui as rendu sa bourse.",
  ...p,
});

describe("jugerRessentis — V3.2-157", () => {
  it("le moteur pose le chiffre de l'ampleur, jamais l'IA (règle 8)", () => {
    const [v] = jugerRessentis([propose()], { presentIds: [bram], etats: new Map() });
    expect(v).toMatchObject({ ok: true, npcId: bram, axis: "trust_distrust", delta: DELTA_D_AMPLEUR.notable, avant: 0, apres: 8 });
  });

  it("« moins » donne un delta négatif, amorti vers l'extrême comme tout souvenir", () => {
    const etats = new Map([[bram, { axes: { friendship_hostility: -50 }, shown: null }]]);
    const [v] = jugerRessentis([propose({ axis: "friendship_hostility", toward: "less", weight: "marquant" })], { presentIds: [bram], etats });
    expect(v).toMatchObject({ ok: true, delta: -DELTA_D_AMPLEUR.marquant, avant: -50, apres: applyDelta(-50, -DELTA_D_AMPLEUR.marquant) });
  });

  it("refuse un PNJ absent de la pièce : il n'a rien vu", () => {
    expect(jugerRessentis([propose({ npcId: ilse })], { presentIds: [bram], etats: new Map() })).toEqual([{ ok: false, npcId: ilse, raison: "absent" }]);
  });

  it("un seul souvenir par PNJ et par axe dans un tour, trois au plus", () => {
    const verdicts = jugerRessentis(
      [propose(), propose({ weight: "marquant" }), propose({ axis: "respect_contempt" }), propose({ axis: "fear_assurance" }), propose({ npcId: ilse })],
      { presentIds: [bram, ilse], etats: new Map() }
    );
    expect(verdicts.map((v) => (v.ok ? "ok" : v.raison))).toEqual(["ok", "doublon", "ok", "ok", "trop"]);
  });

  it("refuse une cause vide", () => {
    expect(jugerRessentis([propose({ cause: "   " })], { presentIds: [bram], etats: new Map() })[0]).toMatchObject({ ok: false, raison: "sans_cause" });
  });

  it("signale un changement perçu de deux crans ou plus (specs/psyche-pnj.md §5)", () => {
    // Réservé (−12) vers ouvert (+13) : deux crans, en passant par neutre.
    const etats = new Map([[bram, { axes: { trust_distrust: -12 }, shown: null }]]);
    const [fort] = jugerRessentis([propose({ weight: "marquant" })], { presentIds: [bram], etats });
    expect(fort).toMatchObject({ ok: true, apres: 13, signale: true, bandeVue: "slight_pos" });
    const [faible] = jugerRessentis([propose({ weight: "broutille" })], { presentIds: [bram], etats: new Map() });
    expect(faible).toMatchObject({ ok: true, signale: false });
  });

  it("ne signale rien quand une façade couvre l'axe : le perçu ne bouge pas, le dire trahirait qu'il feint (ADR 0111)", () => {
    const etats = new Map([[bram, { axes: { trust_distrust: -12 }, shown: { trust_distrust: 50 } }]]);
    const [v] = jugerRessentis([propose({ weight: "marquant" })], { presentIds: [bram], etats });
    expect(v).toMatchObject({ ok: true, apres: 13, signale: false });
  });
});

describe("compensationDuRessenti — « Annuler ce tour »", () => {
  it("ramène exactement la valeur d'avant, même quand le geste allait vers le centre", () => {
    for (const [avant, delta] of [
      [0, 8],
      [-20, 8],
      [60, -25],
      [-12, 25],
      [90, 3],
    ] as const) {
      const apres = applyDelta(avant, delta);
      const comp = compensationDuRessenti({ courant: apres, avant, apres });
      expect(applyDelta(apres, comp)).toBe(avant);
    }
  });

  it("défait seulement l'écart du tour quand d'autres souvenirs ont suivi", () => {
    const comp = compensationDuRessenti({ courant: 30, avant: 0, apres: 8 });
    expect(applyDelta(30, comp)).toBe(22);
  });

  it("le préfixe du souvenir compensatoire est stable : la vue s'en sert pour cacher le geste annulé", () => {
    expect(SOUVENIR_ANNULE_PREFIXE).toBe("Tour annulé : ");
  });
});
