import { describe, expect, it } from "vitest";
import { CONTROLE_MINUTES, aReprendre, creatureAnimee, echusAuTemps, enMinutesDuMonde, nombreAAnimer, mortsQuiSuivent, nombreAReprendre, reaffirmeDansLaPhrase, sousControle } from "./mortsAnimes";

/**
 * V4-195 (Animation des morts, choix de l'auteur du 21 décembre) — chaque mort-vivant animé a sa page du wiki et suit
 * le personnage ; il lui obéit 24 heures. Relancer le sort sur lui avant la fin réaffirme l'emprise (quatre, deux de
 * plus par niveau au-delà du 3e) ; sinon il cesse d'obéir et devient hostile.
 */
const t = (day: number, hour: number, minute = 0) => ({ day, hour, minute });

describe("Animation des morts : les comptes", () => {
  it("un au niveau 3, deux de plus par niveau au-delà", () => {
    expect(nombreAAnimer(3)).toBe(1);
    expect(nombreAAnimer(5)).toBe(5);
  });
  it("relancé, il reprend quatre créatures, deux de plus par niveau au-delà du 3e", () => {
    expect(nombreAReprendre(3)).toBe(4);
    expect(nombreAReprendre(4)).toBe(6);
  });
});

describe("Animation des morts : les 24 heures", () => {
  const anime = { entityId: "squelette-1", cle: "skeleton", jusqua: enMinutesDuMonde(t(1, 8)) + CONTROLE_MINUTES };

  it("sous contrôle jusqu'à la 24e heure, échu ensuite", () => {
    expect(sousControle(anime, t(2, 7, 59))).toBe(true);
    expect(sousControle(anime, t(2, 8))).toBe(false);
    expect(echusAuTemps([anime], t(2, 8)).map((m) => m.entityId)).toEqual(["squelette-1"]);
    expect(echusAuTemps([anime], t(1, 20))).toEqual([]);
  });

  it("relancer reprend les plus proches de l'échéance, encore sous contrôle, jusqu'au maximum", () => {
    const liste = [
      { entityId: "a", cle: "skeleton", jusqua: 3000 },
      { entityId: "b", cle: "skeleton", jusqua: 2000 },
      { entityId: "c", cle: "zombie", jusqua: 100 },
    ];
    const repris = aReprendre(liste, { day: 0, hour: 0, minute: 1000 }, 1, 4000);
    expect(repris.map((m) => m.entityId)).toEqual(["b"]);
    expect(repris[0]!.jusqua).toBe(4000);
  });
});

describe("Animation des morts : la phrase", () => {
  it("réaffirmer, reprendre ou garder le contrôle", () => {
    expect(reaffirmeDansLaPhrase("je relance Animation des morts pour garder le contrôle de mes squelettes")).toBe(true);
    expect(reaffirmeDansLaPhrase("je réaffirme mon emprise sur les zombis")).toBe(true);
    expect(reaffirmeDansLaPhrase("j'anime le cadavre du garde")).toBe(false);
  });
  it("un cadavre donne un zombi, des os un squelette", () => {
    expect(creatureAnimee("j'anime le cadavre du garde")).toBe("zombie");
    expect(creatureAnimee("j'anime ces os")).toBe("skeleton");
  });
});

describe("mortsQuiSuivent", () => {
  it("garde ceux qui obéissent encore et sont présents", () => {
    const scene = {
      time: { day: 1, hour: 0, minute: 0 },
      present: [{ entityId: "a" }, { entityId: "b" }],
      mortsAnimes: { pj: [{ entityId: "a", jusqua: 1440 + 60, cle: "skeleton" }, { entityId: "b", jusqua: 1440, cle: "zombie" }, { entityId: "c", jusqua: 9999, cle: "zombie" }] },
    } as unknown as Parameters<typeof mortsQuiSuivent>[0];
    expect(mortsQuiSuivent(scene, "pj")).toEqual(["a"]);
    expect(mortsQuiSuivent(scene, "autre")).toEqual([]);
  });
});
