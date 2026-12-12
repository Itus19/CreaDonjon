import { describe, expect, it } from "vitest";
import { CLE_SECOND_TOUR, ouvrirLeSecondTour, partagerAutourDuSecondTour, rangDuSecondTour, rangDuSecondTourOuvert, secondTourOuvert } from "./roublard";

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
