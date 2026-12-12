import { describe, expect, it } from "vitest";
import { CLE_DECALAGE_SECOND_TOUR, secondTourLu, CLE_SECOND_TOUR, ordreDuPremierRound, ouvrirLeSecondTour, prochainTourAvecReflexes, partagerAutourDuSecondTour, rangDuSecondTour, rangDuSecondTourOuvert, secondTourOuvert } from "./roublard";

describe("V4-126 — Réflexes de voleur", () => {
  it("le second tour vient au rang d'Initiative moins le décalage de la fiche", () => {
    expect(rangDuSecondTour(18, 10)).toBe(8);
    expect(rangDuSecondTour(18, 0)).toBeNull();
    expect(rangDuSecondTour(null, 10)).toBeNull();
  });

  it("ceux qui suivent le personnage se partagent autour de son second tour (l'égalité joue après lui)", () => {
    const apres = [
      { id: "ogre", initiative: 12 },
      { id: "gobelin", initiative: 9 },
      { id: "garde", initiative: 8 },
      { id: "loup", initiative: 5 },
      { id: "sansJet", initiative: null },
    ];
    const { avant, ensuite } = partagerAutourDuSecondTour(apres, 8);
    expect(avant.map((p) => p.id)).toEqual(["ogre", "gobelin"]);
    expect(ensuite.map((p) => p.id)).toEqual(["garde", "loup", "sansJet"]);
  });

  it("le second tour s'ouvre : budget neuf, réaction revenue, limites « par tour » rendues, « par round » gardées", () => {
    const usage: { reaction_at: string | null; once: Record<string, string>; budget?: unknown } = {
      reaction_at: "1:2",
      once: { "rogue-sneak-attack:sneak": "1:0", "moine:deluge": "1:0|1", "autre:par-round": "1:0", "vieux": "0:0" },
      budget: { at: "1:0", action: 0, bonus: 0, attacks: 0, extraNotMagic: 0, gestures: 2 },
    };
    const ouvert = ouvrirLeSecondTour(usage, { stamp: "1:0", round: 1, rang: 8 });
    expect(ouvert.budget).toBeUndefined();
    expect(ouvert.reaction_at).toBeNull();
    // Par tour : la date n'est plus celle du tour (`limitAllows` « turn » l'autorise) ; par round : le round reste 1.
    expect(ouvert.once["rogue-sneak-attack:sneak"]).toBe("1:-1");
    expect(ouvert.once["moine:deluge"]).toBe("1:-1|1");
    expect(ouvert.once["vieux"]).toBe("0:0");
    expect(ouvert.once[CLE_SECOND_TOUR]).toBe("1|8");
    expect(rangDuSecondTourOuvert(ouvert)).toBe(8);
    expect(rangDuSecondTourOuvert(usage)).toBeNull();
    expect(secondTourOuvert(ouvert, 1)).toBe(true);
    expect(secondTourOuvert(ouvert, 2)).toBe(false);
    expect(secondTourOuvert(usage, 1)).toBe(false);
    // `ownTurnStamp` date le tour du round 1 au round 0 quand l'index du combat est avant le sien : la marque garde le round du combat.
    const tot = ouvrirLeSecondTour(usage, { stamp: "0:3", round: 1, rang: 8 });
    expect(secondTourOuvert(tot, 1)).toBe(true);
  });
});

describe("V4-126 — le second tour dans l'ordre de la table (esquisse A)", () => {
  // Nyx 18 (index 0), ogre 12, gobelin 9, loup 5 ; le second tour de Nyx à 8.
  const initiatives = [18, 12, 9, 5];
  const out = [false, false, false, false];
  const nyx = (ouvert: boolean) => [{ index: 0, rang: 8, ouvert }];

  it("au round 1, une seconde ligne au rang moins 10, entre le gobelin et le loup", () => {
    expect(ordreDuPremierRound(initiatives, nyx(false))).toEqual([
      { index: 0, second: false },
      { index: 1, second: false },
      { index: 2, second: false },
      { index: 0, second: true },
      { index: 3, second: false },
    ]);
  });

  it("à égalité avec le rang, le second tour passe d'abord ; sans Initiative, après", () => {
    expect(ordreDuPremierRound([18, 8, null], nyx(false)).map((e) => `${e.index}${e.second ? "b" : ""}`)).toEqual(["0", "0b", "1", "2"]);
  });

  it("« Tour suivant » : du gobelin au second tour de Nyx (à ouvrir), puis au loup, puis au round 2", () => {
    expect(prochainTourAvecReflexes({ round: 1, turnIndex: 2, initiatives, out, secondsTours: nyx(false) })).toEqual({ round: 1, turnIndex: 0, ouvrir: 0 });
    expect(prochainTourAvecReflexes({ round: 1, turnIndex: 0, initiatives, out, secondsTours: nyx(true) })).toEqual({ round: 1, turnIndex: 3, ouvrir: null });
    expect(prochainTourAvecReflexes({ round: 1, turnIndex: 3, initiatives, out, secondsTours: nyx(true) })).toEqual({ round: 2, turnIndex: 0, ouvrir: null });
    // Son premier tour fini, on passe à l'ogre.
    expect(prochainTourAvecReflexes({ round: 1, turnIndex: 0, initiatives, out, secondsTours: nyx(false) })).toEqual({ round: 1, turnIndex: 1, ouvrir: null });
  });

  it("les lignes hors de combat sont sautées ; au round 2 ou sans Voleur, rien ne change (null)", () => {
    expect(prochainTourAvecReflexes({ round: 1, turnIndex: 1, initiatives, out: [false, false, true, false], secondsTours: nyx(false) })).toEqual({ round: 1, turnIndex: 0, ouvrir: 0 });
    expect(prochainTourAvecReflexes({ round: 2, turnIndex: 2, initiatives, out, secondsTours: nyx(true) })).toBeNull();
    expect(prochainTourAvecReflexes({ round: 1, turnIndex: 2, initiatives, out, secondsTours: [] })).toBeNull();
  });
});

describe("V4-126 — le second tour lu sur le compte de tour", () => {
  it("ouvert, prévu (décalage noté), sans règle, ou à lire", () => {
    expect(secondTourLu({ reaction_at: null, once: { [CLE_SECOND_TOUR]: "1|8" } }, 1, 18)).toEqual({ rang: 8, ouvert: true });
    expect(secondTourLu({ reaction_at: null, once: { [CLE_DECALAGE_SECOND_TOUR]: "10" } }, 1, 17)).toEqual({ rang: 7, ouvert: false });
    expect(secondTourLu({ reaction_at: null, once: { [CLE_DECALAGE_SECOND_TOUR]: "0" } }, 1, 17)).toBeNull();
    expect(secondTourLu({ reaction_at: null, once: {} }, 1, 17)).toBe("a_lire");
    expect(secondTourLu({ reaction_at: null, once: { [CLE_DECALAGE_SECOND_TOUR]: "10" } }, 2, 17)).toBeNull();
  });
});
