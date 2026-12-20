import { describe, expect, it } from "vitest";
import { apresUnTour, depenserUneTeteReactive, etatDesTetes, finDeSonTour, marqueDesTetes, morsuresParTete, reactionDOpportunite, tetesMultiplesDe, tetesReactivesDe } from "./tetesMultiples";

const traits = [
  {
    name: "Multiple Heads",
    text:
      "The hydra has five heads. Whenever the hydra takes 25 damage or more on a single turn, one of its heads dies. The hydra dies if all its heads are dead. At the end of each of its turns when it has at least one living head, the hydra grows two heads for each of its heads that died since its last turn, unless it has taken Fire damage since its last turn. The hydra regains 20 Hit Points when it grows new heads.",
  },
];
const profil = tetesMultiplesDe(traits)!;

describe("V4-184 — les têtes de l'hydre", () => {
  it("lit le trait : cinq têtes, 25 dégâts, deux par tête morte, arrêtée par le feu, 20 PV", () => {
    expect(profil).toEqual({ nom: "Multiple Heads", initiales: 5, seuil: 25, repousse: 2, arretePar: ["fire"], soin: 20 });
    expect(tetesMultiplesDe([{ name: "Amphibious", text: "It can breathe air and water." }])).toBeNull();
  });

  it("lit la multiattaque « autant de Morsures que de têtes »", () => {
    expect(morsuresParTete("The hydra makes as many Bite attacks as it has heads.")).toBe("Bite");
    expect(morsuresParTete("The hydra makes two Bite attacks.")).toBeNull();
  });

  it("sans marque, l'hydre a toutes ses têtes et son repère est son maximum ; la marque se relit", () => {
    expect(etatDesTetes([], profil, 172)).toEqual({ vivantes: 5, mortes: 0, repere: 172 });
    const m = marqueDesTetes({ vivantes: 4, mortes: 1, repere: 140 });
    expect(m).toBe("tetes:4:1:140");
    expect(etatDesTetes(["prone", m], profil, 172)).toEqual({ vivantes: 4, mortes: 1, repere: 140 });
  });

  it("25 dégâts ou plus dans un tour tuent une tête, une seule ; moins, rien", () => {
    const e = { vivantes: 5, mortes: 0, repere: 172 };
    expect(apresUnTour(e, 150, profil)).toEqual({ etat: { vivantes: 5, mortes: 0, repere: 150 }, teteMorte: false, morte: false });
    expect(apresUnTour(e, 120, profil)).toEqual({ etat: { vivantes: 4, mortes: 1, repere: 120 }, teteMorte: true, morte: false });
    expect(apresUnTour({ vivantes: 1, mortes: 3, repere: 60 }, 30, profil)).toEqual({ etat: { vivantes: 0, mortes: 4, repere: 30 }, teteMorte: true, morte: true });
    // Un soin remonte le repère sans rien tuer.
    expect(apresUnTour(e, 180, profil).etat.repere).toBe(180);
  });

  it("à la fin de son tour, deux têtes par tête morte et 20 PV, sauf après du feu", () => {
    expect(finDeSonTour({ vivantes: 4, mortes: 1, repere: 120 }, profil, { feu: false, pv: 120, pvMax: 172 })).toEqual({ etat: { vivantes: 6, mortes: 0, repere: 140 }, poussees: 2, soin: 20 });
    expect(finDeSonTour({ vivantes: 4, mortes: 1, repere: 120 }, profil, { feu: true, pv: 120, pvMax: 172 })).toEqual({ etat: { vivantes: 4, mortes: 0, repere: 120 }, poussees: 0, soin: 0 });
    expect(finDeSonTour({ vivantes: 5, mortes: 0, repere: 160 }, profil, { feu: false, pv: 160, pvMax: 172 })).toEqual({ etat: { vivantes: 5, mortes: 0, repere: 160 }, poussees: 0, soin: 0 });
    // Le soin ne dépasse pas le maximum.
    expect(finDeSonTour({ vivantes: 3, mortes: 2, repere: 165 }, profil, { feu: false, pv: 165, pvMax: 172 })).toEqual({ etat: { vivantes: 7, mortes: 0, repere: 172 }, poussees: 4, soin: 7 });
  });
});

describe("Têtes réactives (V4-184)", () => {
  it("le trait se lit", () => {
    expect(tetesReactivesDe([{ name: "Reactive Heads", text: "For each head the hydra has beyond one, it gets an extra Reaction that can be used only for Opportunity Attacks." }])).toBe(true);
    expect(tetesReactivesDe([])).toBe(false);
  });
  it("une réaction de plus par tête au-delà de la première, chaque round", () => {
    expect(reactionDOpportunite({ reactionLibre: true, once: {}, round: 2, vivantes: 5 })).toBe("ordinaire");
    let once: Record<string, string> = {};
    for (let i = 0; i < 4; i++) {
      expect(reactionDOpportunite({ reactionLibre: false, once, round: 2, vivantes: 5 })).toBe("parTete");
      once = depenserUneTeteReactive(once, 2);
    }
    expect(reactionDOpportunite({ reactionLibre: false, once, round: 2, vivantes: 5 })).toBeNull();
    expect(reactionDOpportunite({ reactionLibre: false, once, round: 3, vivantes: 5 })).toBe("parTete");
    expect(reactionDOpportunite({ reactionLibre: false, once: {}, round: 2, vivantes: 1 })).toBeNull();
  });
});
