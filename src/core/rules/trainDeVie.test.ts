import { describe, expect, it } from "vitest";
import { SERVICES_SRD } from "./servicesSrd";
import { finirLesJoursDeVie, logementPaye, phraseTrainDeVie, trainDeVieDuJour, JOURS_PAR_REGLEMENT } from "./trainDeVie";

const MODESTE = SERVICES_SRD.trainDeVieCp.modeste;

describe("train de vie (V4-97)", () => {
  it("lit la table du SRD : modeste 1 po, misérable 1 pa, mendiant gratuit", () => {
    expect(MODESTE).toBe(100);
    expect(SERVICES_SRD.trainDeVieCp.miserable).toBe(10);
    expect(SERVICES_SRD.trainDeVieCp.mendiant).toBe(0);
    expect(SERVICES_SRD.trainDeVieCp.aristocratique).toBe(1000);
  });

  it("dix jours en ville avec un train de vie modeste coûtent dix fois le prix par jour de la table", () => {
    const bilan = finirLesJoursDeVie({ etat: trainDeVieDuJour(1, "modeste"), jour: 11, palier: "modeste", bourseCp: 100_000 });
    // Une semaine réglée, trois jours dus : dix jours en tout.
    expect(bilan.payeCp + bilan.etat.dusCp).toBe(10 * MODESTE);
    expect(bilan.payeCp).toBe(JOURS_PAR_REGLEMENT * MODESTE);
    expect(bilan.etat).toMatchObject({ jour: 11, jours: 3, dusCp: 3 * MODESTE, vecu: "modeste" });
    expect(bilan.faits.map((f) => f.texte)).toEqual(["Sept nuits passent : le train de vie modeste est réglé, 7 po."]);
  });

  it("rien ne se compte tant que le jour ne change pas", () => {
    const bilan = finirLesJoursDeVie({ etat: trainDeVieDuJour(4, "riche"), jour: 4, palier: "riche", bourseCp: 0 });
    expect(bilan).toMatchObject({ payeCp: 0, faits: [], etat: { jour: 4, jours: 0, dusCp: 0 } });
  });

  it("la nuit déjà payée à l'auberge est retirée de la journée, jamais en dessous de zéro", () => {
    const etat = logementPaye(trainDeVieDuJour(1, "modeste"), 50);
    const bilan = finirLesJoursDeVie({ etat, jour: 3, palier: "modeste", bourseCp: 0 });
    expect(bilan.etat).toMatchObject({ jours: 2, dusCp: MODESTE - 50 + MODESTE, logementCp: 0 });
    const cher = finirLesJoursDeVie({ etat: logementPaye(trainDeVieDuJour(1, "modeste"), 400), jour: 2, palier: "modeste", bourseCp: 0 });
    expect(cher.etat.dusCp).toBe(0);
  });

  it("une bourse trop courte fait vivre la semaine au palier qu'elle peut payer", () => {
    const bilan = finirLesJoursDeVie({ etat: trainDeVieDuJour(1, "modeste"), jour: 8, palier: "modeste", bourseCp: 150 });
    // Pauvre : 7 × 2 pa = 1 po 4 pa, payable ; misérable aussi, mais pauvre est plus haut.
    expect(bilan.payeCp).toBe(140);
    expect(bilan.etat.vecu).toBe("pauvre");
    expect(bilan.faits[0]?.texte).toBe("Sept nuits passent : pas de quoi vivre en modeste ; la semaine se vit pauvre, 1 po 4 pa.");
  });

  it("sans un sou, la semaine se vit en mendiant", () => {
    const bilan = finirLesJoursDeVie({ etat: trainDeVieDuJour(1, "modeste"), jour: 8, palier: "confortable", bourseCp: 0 });
    expect(bilan.payeCp).toBe(0);
    expect(bilan.etat.vecu).toBe("mendiant");
  });

  it("chaque semaine compte la bourse qui reste après la précédente", () => {
    const bilan = finirLesJoursDeVie({ etat: trainDeVieDuJour(1, "modeste"), jour: 15, palier: "modeste", bourseCp: 1000 });
    expect(bilan.payeCp).toBe(700 + 140);
    expect(bilan.etat.vecu).toBe("pauvre");
  });

  it("la narration reçoit le palier vécu, sinon le palier choisi", () => {
    expect(phraseTrainDeVie(trainDeVieDuJour(1, "riche"))).toBe("train de vie riche, qui se voit à sa mise et à l'accueil qu'on lui fait");
    expect(phraseTrainDeVie({ ...trainDeVieDuJour(1, "riche"), vecu: "pauvre" })).toMatch(/^train de vie pauvre/);
  });
});
