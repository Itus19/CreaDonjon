import { describe, expect, it } from "vitest";
import { avecHauteur, chuteALaTable, MARQUE_SUSPENDU, descenteDouceALaTable, hauteurEnVol } from "./enVol";
import { chuteDuVol, etatDeVolApres, finDeLaLevitation } from "./deplacement";

const lexique = { vol: ["m'élève", "m'envole", "monte"] };

describe("V4-195 (Lévitation) — à la table, la créature suspendue", () => {
  it("suspendue en l'air, Neutralisée ou À terre, elle ne tombe pas", () => {
    expect(chuteALaTable(["en_vol:6", "unconscious"])).not.toBeNull();
    expect(chuteALaTable(["en_vol:6", MARQUE_SUSPENDU, "unconscious"])).toBeNull();
  });
  it("posée (0 m), la marque de suspension tombe avec la hauteur", () => {
    expect(avecHauteur(["en_vol:6", MARQUE_SUSPENDU, "prone"], null)).toEqual(["prone"]);
    expect(avecHauteur(["prone"], 3, true)).toEqual(["prone", "en_vol:3", MARQUE_SUSPENDU]);
  });
  it("la Lévitation finie, elle redescend doucement : la hauteur et la suspension partent, sans chute", () => {
    expect(descenteDouceALaTable(["en_vol:6", MARQUE_SUSPENDU, "prone"], false)).toEqual(["prone"]);
    expect(descenteDouceALaTable(["en_vol:6", MARQUE_SUSPENDU], true)).toBeNull();
    expect(descenteDouceALaTable(["en_vol:6"], false)).toBeNull();
    expect(hauteurEnVol(descenteDouceALaTable(["en_vol:6", MARQUE_SUSPENDU], false))).toBeNull();
  });
});

describe("V4-195 (Lévitation) — en solo", () => {
  it("sans vitesse de vol, la Lévitation laisse s'élever, jusqu'à sa hauteur au plus", () => {
    expect(etatDeVolApres({ texte: "je m'élève de 4 m", avant: null, vitesseVol: 0, lexique, atterrir: ["je me pose"], levitation: 6 })).toEqual({ metres: 4, levitation: true });
    expect(etatDeVolApres({ texte: "je m'élève à 12 m", avant: null, vitesseVol: 0, lexique, atterrir: ["je me pose"], levitation: 6 })).toEqual({ metres: 6, levitation: true });
    expect(etatDeVolApres({ texte: "je m'élève à 12 m", avant: null, vitesseVol: 0, lexique, atterrir: ["je me pose"] })).toBeNull();
  });
  it("tant qu'elle dure, pas de chute ; finie, elle redescend doucement", () => {
    expect(chuteDuVol({ enVol: { metres: 6, levitation: true }, etats: ["unconscious"], vitesseVol: 0, stationnaire: false })).toBeNull();
    expect(finDeLaLevitation({ metres: 6, levitation: true }, false)).toBe(true);
    expect(finDeLaLevitation({ metres: 6, levitation: true }, true)).toBe(false);
    expect(finDeLaLevitation({ metres: 6 }, false)).toBe(false);
  });
});
