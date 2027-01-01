import { describe, expect, it } from "vitest";
import type { CompetenceVue, PratiqueVue } from "@/src/core/rules/fichePratique";
import { heuresPour } from "@/src/core/rules/pratique";
import { competencesCommunes, lireHeures, octroisDe, saisieLisible, TOUTE_LA_TABLE } from "./heuresALaTable";

const comp = (key: string, family: string, hours: number, fiche = true): CompetenceVue => ({ key, name: key, family, hours, level: 0, faites: 0, aFaire: 0, jet: null, fiche, techniques: [], prochaine: null, dernieres: [] });
const vue = (competences: CompetenceVue[], dormantes: string[]): PratiqueVue => ({
  familles: [{ key: "f", competences }],
  dormantes: dormantes.map((key) => ({ key, name: key, family: "f", roll: 0, voisine: null, jet: null })),
  journee: { hours: 0, max: 8 },
  dons: [],
});
const ael = vue([comp("epee", "melee", heuresPour(3)), comp("nain", "langues", 5, false)], ["nage"]);
const mira = vue([comp("nage", "corps", heuresPour(1))], ["epee"]);

describe("V5-42 — répartir des heures en fin de séance", () => {
  it("ajoute les heures de la table aux siennes, et dit le niveau qui en sort", () => {
    const saisie = { [TOUTE_LA_TABLE]: [{ key: "epee", texte: "2" }], ael: [{ key: "epee", texte: String(heuresPour(4) - heuresPour(3) - 2) }, { key: "language:nain", texte: "1,5" }] };
    const r = octroisDe(ael, saisie, "ael");
    expect(r.map((o) => [o.key, o.avant, o.apres])).toEqual([["epee", 3, 4], ["language:nain", expect.any(Number), expect.any(Number)]]);
    expect(r[1]!.hours).toBe(1.5);
    expect(octroisDe(mira, saisie, "mira")).toMatchObject([{ key: "epee", hours: 2, avant: 0 }]);
  });

  it("ne descend jamais sous zéro heure, et deux lignes qui s'annulent ne disent rien", () => {
    expect(octroisDe(mira, { mira: [{ key: "nage", texte: "-9999" }] }, "mira")).toMatchObject([{ apres: 0 }]);
    expect(octroisDe(mira, { [TOUTE_LA_TABLE]: [{ key: "nage", texte: "2" }], mira: [{ key: "nage", texte: "-2" }] }, "mira")).toEqual([]);
  });

  it("à toute la table, une langue n'est proposée que si chacune l'a entamée", () => {
    expect(competencesCommunes([ael, mira]).map((c) => c.key)).toEqual(["epee", "nage"]);
    expect(competencesCommunes([ael]).map((c) => c.key)).toContain("language:nain");
  });

  it("une ligne illisible retient l'envoi, sauf celle d'une personne qu'on a décochée", () => {
    expect(["2", "-1", "0,5", "0", "deux", ""].map(lireHeures)).toEqual([2, -1, 0.5, null, null, null]);
    const saisie = { mira: [{ key: "nage", texte: "" }] };
    expect(saisieLisible(saisie, ["mira"])).toBe(false);
    expect(saisieLisible(saisie, ["ael"])).toBe(true);
  });
});
