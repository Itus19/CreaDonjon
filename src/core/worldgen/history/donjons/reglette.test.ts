import { describe, expect, it } from "vitest";
import { lieux, profond, resume } from "./essai";
import { niveauDe } from "./niveau";
import { profondeurDe } from "./profondeur";
import { regletteDe } from "./reglette";

const lieu = lieux.find((l) => profondeurDe(l, profond, resume) > 1)!;
const niveauAu = (rang: number) => niveauDe(lieu, rang, { world: profond, resume });
const un = niveauAu(1)!;
const toutes = un.salles.map((s) => s.id);

describe("la réglette des niveaux", () => {
  it("ne promet rien tant qu'aucune descente n'est connue", () => {
    const sans = toutes.filter((_, k) => !un.descentes.some((d) => d.salle === k));
    expect(regletteDe({ visites: { 1: { seen: 3, changes: [], rooms: sans } }, ici: 1, niveauAu })).toEqual([{ rang: 1, etat: "here", salles: sans.length, descentes: [] }]);
  });
  it("une descente vue promet un niveau, et un seul", () => {
    const r = regletteDe({ visites: { 1: { seen: 3, changes: [], rooms: toutes } }, ici: 1, niveauAu });
    expect(r.map((x) => [x.rang, x.etat])).toEqual([[1, "here"], [2, "unknown"]]);
    expect(r[0]!.descentes).toEqual(un.descentes.filter((d) => d.acces !== "hidden").map((d) => d.salle));
  });
  it("au dernier niveau, rien ne dit qu'il est le dernier", () => {
    const dernier = profondeurDe(lieu, profond, resume);
    const visites = Object.fromEntries(Array.from({ length: dernier }, (_, k) => [k + 1, { seen: 1, changes: [], rooms: niveauAu(k + 1)!.salles.map((s) => s.id) }]));
    const r = regletteDe({ visites, ici: dernier, niveauAu });
    expect(r).toHaveLength(dernier);
    expect(r.at(-1)).toMatchObject({ rang: dernier, etat: "here", descentes: [] });
  });
});
