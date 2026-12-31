import { describe, expect, it } from "vitest";
import { accorder, crediter, heuresPour, HEURES_PAR_JOUR, niveauDe, sourceDuJet, type PratiqueGardee } from "./pratique";

const RIEN: PratiqueGardee = { hours: {} };
const EPEE = { key: "epee", trains: "vigueur" };
const heures = (p: PratiqueGardee, cle: string) => p.hours[cle] ?? 0;

describe("les heures et le niveau (specs/regles-sans-classes.md §2.2)", () => {
  it("480 heures donnent le niveau 7, 100 000 le niveau 20", () => {
    expect(niveauDe(480)).toBe(7);
    expect(niveauDe(479)).toBe(6);
    expect(niveauDe(100_000)).toBe(20);
  });

  it("suit le tableau de la spec", () => {
    const tableau: [number, number][] = [[1, 15], [3, 71], [5, 200], [7, 480], [10, 1_700], [12, 3_900], [15, 13_000], [18, 44_000], [20, 100_000], [25, 760_000], [27, 1_700_000]];
    for (const [niveau, h] of tableau) expect([niveau, heuresPour(niveau)]).toEqual([niveau, h]);
  });

  it("aller et retour : le seuil d'un niveau donne ce niveau, une heure de moins celui d'avant", () => {
    for (let n = 1; n <= 60; n++) {
      expect(niveauDe(heuresPour(n))).toBe(n);
      expect(niveauDe(heuresPour(n) * 0.999)).toBe(n - 1);
    }
  });

  it("sans heure, ou avec une valeur folle, le niveau reste un entier", () => {
    expect(niveauDe(0)).toBe(0);
    expect(niveauDe(-5)).toBe(0);
    expect(niveauDe(Number.NaN)).toBe(0);
    expect(heuresPour(0)).toBe(0);
  });
});

describe("les sources (§3.1)", () => {
  it("un maître et un livre ensemble comptent double, pas triple", () => {
    const p = crediter(RIEN, { competence: EPEE, heures: 4, jour: "1", sources: [{ kind: "teacher", level: 10 }, { kind: "book", level: 10 }] });
    expect(heures(p.pratique, "epee")).toBe(8);
  });

  it("un maître n'apprend rien au-delà de son niveau ; le livre prend la suite, puis plus rien", () => {
    const depart: PratiqueGardee = { hours: { epee: heuresPour(3) - 2 } };
    const p = crediter(depart, { competence: EPEE, heures: 8, jour: "1", sources: [{ kind: "teacher", level: 3 }] });
    expect(heures(p.pratique, "epee")).toBe(heuresPour(3));
    const relais = crediter(depart, { competence: EPEE, heures: 3, jour: "1", sources: [{ kind: "teacher", level: 3 }, { kind: "book", level: 9 }] });
    // Une heure de leçon (2) atteint le seuil, les deux autres se lisent (1,5).
    expect(heures(relais.pratique, "epee")).toBe(heuresPour(3) + 3);
  });

  it("un livre s'arrête au plafond que dit la fiche de la compétence", () => {
    const p = crediter({ hours: { epee: heuresPour(3) } }, { competence: { ...EPEE, bookMax: 3 }, heures: 5, jour: "1", sources: [{ kind: "book", level: 9 }] });
    expect(p.credite).toBe(0);
  });

  it("l'entraînement en solitaire vaut moitié, jusqu'au niveau 5", () => {
    expect(crediter(RIEN, { competence: EPEE, heures: 4, jour: "1", sources: [{ kind: "alone" }] }).credite).toBe(2);
    expect(crediter({ hours: { epee: heuresPour(5) } }, { competence: EPEE, heures: 4, jour: "1", sources: [{ kind: "alone" }] }).credite).toBe(0);
  });

  it("un jet joué à deux points près compte double", () => {
    expect(sourceDuJet(15, 15)).toEqual({ kind: "stake", near: true });
    expect(sourceDuJet(13, 15)).toEqual({ kind: "stake", near: true });
    expect(sourceDuJet(18, 15)).toEqual({ kind: "stake" });
    expect(sourceDuJet(12, null)).toEqual({ kind: "stake" });
    expect(crediter(RIEN, { competence: EPEE, heures: 1, jour: "1", sources: [sourceDuJet(14, 15)] }).credite).toBe(2);
  });

  it("le multiplicateur d'un don s'applique une fois, après la source", () => {
    expect(crediter(RIEN, { competence: EPEE, heures: 2, jour: "1", sources: [{ kind: "teacher", level: 10 }], dons: { facteur: 1.5 } }).credite).toBe(6);
  });
});

describe("huit heures par jour", () => {
  it("la neuvième heure ne crédite rien, un autre jour repart de zéro", () => {
    const enjeu = [{ kind: "stake" as const }];
    const plein = crediter(RIEN, { competence: EPEE, heures: HEURES_PAR_JOUR, jour: "1", sources: enjeu });
    expect(plein.credite).toBe(8);
    const neuvieme = crediter(plein.pratique, { competence: { key: "nage" }, heures: 1, jour: "1", sources: enjeu });
    expect(neuvieme.credite).toBe(0);
    expect(neuvieme.pratique).toEqual(plein.pratique);
    expect(crediter(plein.pratique, { competence: EPEE, heures: 1, jour: "2", sources: enjeu }).credite).toBe(1);
  });

  it("dix heures d'un coup n'en comptent que huit", () => {
    expect(crediter(RIEN, { competence: EPEE, heures: 10, jour: "1", sources: [{ kind: "stake" }] }).credite).toBe(8);
  });

  it("une heure qui n'apprend rien ne prend pas sur la journée", () => {
    const p = crediter({ hours: { epee: heuresPour(5) } }, { competence: EPEE, heures: 8, jour: "1", sources: [{ kind: "alone" }] });
    expect(p.pratique.day).toBeUndefined();
  });
});

describe("la compétence de fond (§2.4)", () => {
  it("reçoit le quart de ce qui a été crédité", () => {
    const p = crediter(RIEN, { competence: EPEE, heures: 4, jour: "1", sources: [{ kind: "teacher", level: 10 }] });
    expect(p.pratique.hours).toEqual({ epee: 8, vigueur: 2 });
  });

  it("une compétence qui n'en désigne pas ne crédite qu'elle", () => {
    expect(crediter(RIEN, { competence: { key: "vigueur", trains: "vigueur" }, heures: 4, jour: "1", sources: [{ kind: "stake" }] }).pratique.hours).toEqual({ vigueur: 4 });
  });
});

describe("ce que le MJ accorde", () => {
  it("des heures, sans plafond de journée ni fond", () => {
    expect(accorder({ hours: { epee: 10 } }, { key: "epee", hours: 40 })).toEqual({ hours: { epee: 50 } });
  });
  it("un niveau pose ses heures ; des heures retirées ne passent pas sous zéro et ne laissent pas de ligne vide", () => {
    expect(accorder(RIEN, { key: "epee", level: 7 }).hours.epee).toBe(480);
    expect(accorder({ hours: { epee: 10 } }, { key: "epee", hours: -40 })).toEqual({ hours: {} });
  });
});
