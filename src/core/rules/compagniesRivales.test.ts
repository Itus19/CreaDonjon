import { describe, expect, it } from "vitest";
import { candidatsPour, cellesQuiRentrent, compagniesDe, encoreAffichees, entente, estIci, issueDeLaQuetePrise, noterPerdue, prendreDesAffiches, retrouver } from "./compagniesRivales";
import { SANS_RIVALES, zRivales, type Rivales } from "./rivales";
import type { Affiche } from "./tableauDeQuetes";
import type { Rang } from "./rangs";

const affiche = (source: string, rang: Rang, p: Partial<Affiche> = {}): Affiche => ({ genre: "threat", rang, fait: "", source, quete: { title: source, stakes: "modeste", objectives: [] }, primeCp: 100, echeance: 40, ...p });
const salle = { cityId: "v", forme: "hall" as const, graine: 7, jour: 10, langue: null };
const compagnies = compagniesDe(salle);
const base = { cityId: "v", graine: 7, compagnies };

describe("les compagnies d'une maison", () => {
  it("toujours les mêmes, en nombre selon la maison, sans deux noms pareils", () => {
    expect(compagniesDe({ ...salle, jour: 300 })).toEqual(compagnies);
    for (let g = 0; g < 60; g++) {
      const n = (forme: "board" | "counter" | "hall") => compagniesDe({ ...salle, graine: g, forme });
      expect(n("board").length).toBeLessThanOrEqual(1);
      expect([1, 2]).toContain(n("counter").length);
      expect(n("hall").length).toBeGreaterThanOrEqual(3);
      expect(n("hall").length).toBeLessThanOrEqual(6);
      expect(new Set(n("hall").map((c) => c.nom)).size).toBe(n("hall").length);
    }
  });
  it("à un panneau, celle de passage change avec les semaines", () => {
    const ids = new Set(Array.from({ length: 40 }, (_, i) => compagniesDe({ ...salle, forme: "board", jour: i * 14 })).flatMap((cs) => cs.map((c) => c.id)));
    expect(ids.size).toBeGreaterThan(5);
  });
  it("l'entente suit les valeurs", () => {
    expect(entente("venal", { wealth_honor: -80 })).toBeGreaterThan(0.5);
    expect(entente("venal", { wealth_honor: 80 })).toBeLessThan(-0.5);
    expect(entente("loyal", {})).toBe(0);
  });
});

describe("prendre une affiche, et en revenir", () => {
  const affiches = Array.from({ length: 12 }, (_, i) => affiche(`q${i}`, (i % 3) as Rang));
  const partir = (jour: number, r: Rivales) => prendreDesAffiches(r, { ...base, jour, affiches });
  it("le premier jour, personne n'est encore parti ; ensuite, à graine fixe, une chacune", () => {
    const premier = partir(10, SANS_RIVALES);
    expect(premier.parties).toEqual([]);
    const apres = partir(24, premier);
    expect(apres.parties.length).toBeGreaterThan(0);
    expect(new Set(apres.parties.map((x) => x.compagnie)).size).toBe(apres.parties.length);
    expect(new Set(apres.parties.map((x) => x.source)).size).toBe(apres.parties.length);
    expect(partir(24, premier)).toEqual(apres);
    // Un tour par jour ou quatorze jours d'un coup : le même monde.
    let jourApresJour = premier;
    for (let j = 11; j <= 24; j++) jourApresJour = partir(j, jourApresJour);
    expect(jourApresJour).toEqual(apres);
    expect(zRivales.parse(apres)).toEqual(apres);
    expect(encoreAffichees(affiches, apres, 24).length).toBe(affiches.length - apres.parties.length);
    expect(estIci({ id: apres.parties[0]!.compagnie }, apres)).toBe(false);
  });
  it("personne ne prend une quête trop haute, un appel à tous, ni une compagnie perdue", () => {
    const hors = [affiche("haut", 6), affiche("appel", 0, { pourTous: true }), affiche("perdue", 0, { genre: "rescue" })];
    expect(prendreDesAffiches({ ...SANS_RIVALES, jours: { v: 1 } }, { ...base, jour: 15, affiches: hors }).parties).toEqual([]);
  });
  it("l'écart de rang fait la chance (§11.8)", () => {
    const sur = (compagnie: Rang, quete: Rang) => {
      const n: Record<string, number> = {};
      for (let g = 0; g < 6_000; g++) {
        const i = issueDeLaQuetePrise({ graine: g, compagnie, quete });
        n[i] = (n[i] ?? 0) + 1 / 6_000;
      }
      return n;
    };
    expect(sur(3, 2).succeeded).toBeCloseTo(0.9, 1);
    expect(sur(2, 2).succeeded).toBeCloseTo(0.7, 1);
    expect(sur(2, 2).one_dead).toBeCloseTo(0.1, 1);
    expect(sur(1, 2).succeeded).toBeCloseTo(0.4, 1);
    expect(sur(1, 2).lost).toBeCloseTo(0.3, 1);
    expect(sur(3, 2).lost).toBeUndefined();
  });
  it("à l'échéance l'issue tombe ; réussie, l'affiche ne revient pas de la saison ; perdue, on la cherche puis on l'oublie", () => {
    const partie = { compagnie: "v:0", nom: "Le Seuil", rang: 1 as Rang, meneur: "Ada", source: "menace:3", titre: "T", rangDeLaQuete: 1 as Rang, genre: "threat" as const, cityId: "v", depuis: 5, fin: 20 };
    const r: Rivales = { ...SANS_RIVALES, parties: [partie] };
    expect(cellesQuiRentrent(r, { graine: 1, jour: 19 }).issues).toEqual([]);
    const gagnante = Array.from({ length: 50 }, (_, graine) => cellesQuiRentrent(r, { graine, jour: 20 })).find((x) => x.issues[0]!.issue === "succeeded")!;
    expect(gagnante.rivales.parties).toEqual([]);
    expect(encoreAffichees([affiche("menace:3", 1)], gagnante.rivales, 21)).toEqual([]);
    expect(encoreAffichees([affiche("menace:3", 1)], gagnante.rivales, 80)).toHaveLength(1);
    const perdue = noterPerdue({ ...r, parties: [] }, partie, { id: "p", nom: "Ada" }, "lieu");
    expect(estIci({ id: "v:0" }, perdue)).toBe(false);
    expect(retrouver(perdue, "p")).toMatchObject({ perdues: [], finies: ["v:0"] });
    expect(cellesQuiRentrent(perdue, { graine: 1, jour: 110 }).rivales).toMatchObject({ perdues: [], finies: ["v:0"] });
  });
});

describe("une annonce", () => {
  it("un à trois candidats, meilleurs quand le rang et le renom sont hauts", () => {
    const moyenne = (rangDuPj: Rang, renom: number) => {
      const tous = Array.from({ length: 200 }, (_, g) => candidatsPour({ cityId: "v", graine: g, jour: 3, forme: "hall", rangDuPj, renom, langue: null }));
      for (const c of tous) expect(c.length >= 1 && c.length <= 3 && c.every((x) => x.rang <= rangDuPj + 1)).toBe(true);
      return tous.flat().reduce((s, x) => s + x.rang, 0) / tous.flat().length;
    };
    expect(moyenne(4, 0.8)).toBeGreaterThan(moyenne(0, 0));
  });
});
