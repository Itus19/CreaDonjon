import { describe, expect, it } from "vitest";
import { aEffacer, partiesAEchanger, type EntreeDeSynchro, type VersionCourte } from "./synchro";

const MAINTENANT = Date.parse("2027-01-02T12:00:00Z");
const v = (tete: string | null, tour: number, dernier = "2027-01-02T10:00:00Z"): VersionCourte => ({ id: "p", nom: "P", tete, tour, dernier });
const vue = (table: string, machine: string, etat: EntreeDeSynchro["etat"] = "a_jour", sens: EntreeDeSynchro["sens"] = "descendre") => ({ p: { table, machine, etat, sens } });
const plan = (machine: VersionCourte, table: VersionCourte | null, registre = {}) => partiesAEchanger({ machine: [machine], table: table ? [table] : [], registre, maintenant: MAINTENANT, calmeMs: 120_000 }).map((t) => t.sens);

describe("quelle partie passe, et dans quel sens (V5-5)", () => {
  it("jouée hors ligne, elle monte ; avancée en ligne, elle descend", () => {
    expect(plan(v("b", 5), v("a", 4), vue("a", "a"))).toEqual(["monter"]);
    expect(plan(v("a", 4), v("b", 5), vue("a", "a"))).toEqual(["descendre"]);
  });
  it("le registre l'emporte sur le nombre de tours : annuler un tour est aussi une avancée", () => {
    expect(plan(v("annule", 4), v("a", 4), vue("a", "a"))).toEqual(["monter"]);
    expect(plan(v("a", 4), v("annule", 4), vue("a", "a"))).toEqual(["descendre"]);
  });
  it("née sur la machine, elle monte ; sans un tour, elle attend", () => {
    expect(plan(v("a", 1), null)).toEqual(["monter"]);
    expect(plan(v(null, 0), null)).toEqual([]);
  });
  it("née ici et refusée en ligne, elle attend d'avoir changé", () => {
    const refusee = { p: { table: null, machine: "a", etat: "refusee", sens: "monter" } };
    expect([plan(v("a", 1), null, refusee), plan(v("b", 2), null, refusee)]).toEqual([[], ["monter"]]);
  });
  it("supprimée en ligne, elle n'y revient pas", () => expect(plan(v("b", 5), null, vue("a", "a"))).toEqual([]));
  it("à jour, rien ne passe ; ses images manquantes repartent dans le même sens", () => {
    expect(plan(v("a", 4), v("a", 4))).toEqual([]);
    expect(plan(v("a", 4), v("a", 4), vue("a", "a", "images", "monter"))).toEqual(["monter"]);
  });
  it("divergente ou refusée, elle ne repart que si un côté a bougé", () => {
    expect(plan(v("x", 5), v("y", 6), vue("y", "x", "divergente"))).toEqual([]);
    expect(plan(v("x", 5), v("y", 6), vue("y", "x", "refusee"))).toEqual([]);
    expect(plan(v("x", 5), v("z", 7), vue("y", "x", "divergente"))).toEqual(["descendre"]);
  });
  it("un tour joué à l'instant, d'un côté ou de l'autre, attend le passage suivant", () => {
    expect(plan(v("b", 5, "2027-01-02T11:59:30Z"), v("a", 4))).toEqual([]);
    expect(plan(v("a", 4), v("b", 5, "2027-01-02T11:59:30Z"))).toEqual([]);
  });
  it("sans registre, le plus de tours passe d'abord", () => expect([plan(v("b", 5), v("a", 4)), plan(v("a", 4), v("b", 5))]).toEqual([["monter"], ["descendre"]]));
  it("on garde les trois dernières versions remplacées", () => expect(aEffacer(["2027-01-01", "2027-01-04", "2027-01-02", "2027-01-03", "2026-12-31"])).toEqual(["2027-01-01", "2026-12-31"]));
});
