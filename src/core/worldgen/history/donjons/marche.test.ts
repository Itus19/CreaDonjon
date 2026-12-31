import { describe, expect, it } from "vitest";
import { MARCHE_FR } from "@/src/i18n/fr";
import { caches, descentesConnues, entreeAPortee, estUnPas, lireLePas, portesFermees, sallesAPortee } from "./marche";
import type { Niveau, Salle } from "./niveau";

const salle = (id: string): Salle => ({ id, batisseur: "corridor", numero: 1, plan: "couloir", role: null, chute: null, signe: null, grave: null, motif: null, morts: null, piege: null, etat: {} });
/** L'entrée — le poste — la salle aux piliers — [porte] — la chambre forte ; un couloir part du poste ; un passage caché joint le couloir à la chambre forte. */
const niveau: Niveau = {
  lieuId: "lieu:1", rang: 2, fond: false, portes: null,
  salles: ["s0", "s1", "s2", "s3", "s4"].map(salle),
  liens: [
    { salles: [0, 1], acces: "open" }, { salles: [1, 2], acces: "open" }, { salles: [2, 3], acces: "closed" }, { salles: [1, 4], acces: "open" }, { salles: [3, 4], acces: "hidden" },
  ],
  descentes: [{ salle: 3, acces: "open" }, { salle: 4, acces: "hidden" }],
};
const noms = ["Le bas des marches", "Le poste de garde", "La salle aux piliers", "La chambre forte", "Le couloir"];
const lire = (texte: string, ici: number, visitees: string[], n = niveau) => lireLePas({ texte, niveau: n, ici, visitees: new Set(visitees), noms, lex: MARCHE_FR });

describe("marcher dans un niveau (V4-359)", () => {
  it("ne montre que les salles qu'on a vues ou qu'on voit d'une salle connue", () => {
    expect(sallesAPortee(niveau, 0, new Set(["s0"]))).toEqual([1]);
    expect(sallesAPortee(niveau, 0, new Set(["s0", "s1"])).sort()).toEqual([1, 2, 4]);
    // Ni la salle derrière la porte fermée, ni celle derrière le passage caché.
    expect(sallesAPortee(niveau, 2, new Set(["s0", "s1", "s2", "s4"])).sort()).toEqual([0, 1, 4]);
  });
  it("mène à la salle nommée, si elle est à portée", () => {
    expect(lire("Je vais au poste de garde", 0, ["s0"])).toEqual({ kind: "salle", salle: 1 });
    expect(lire("Je retourne au bas des marches", 4, ["s0", "s1", "s4"])).toEqual({ kind: "salle", salle: 0 });
  });
  it("ne reconnaît pas le nom d'une salle qu'on n'a pas vue : la nommer ne la révèle pas", () => {
    expect(lire("Je vais à la chambre forte", 2, ["s0", "s1", "s2"])).toBeNull();
    expect(lire("Je vais à la salle aux piliers", 0, ["s0"])).toBeNull();
  });
  it("« j'avance » prend la seule salle neuve, demande laquelle s'il y en a deux, et le dit s'il n'y en a plus", () => {
    expect(lire("J'avance", 0, ["s0"])).toEqual({ kind: "salle", salle: 1 });
    expect(lire("Je continue plus loin", 1, ["s0", "s1"])).toEqual({ kind: "ambigu", salles: [2, 4] });
    expect(lire("J'avance prudemment", 2, ["s0", "s1", "s2"])).toEqual({ kind: "rien_de_neuf" });
  });
  it("lit l'escalier dans les deux sens, et la sortie", () => {
    expect(lire("Je descends", 3, ["s0", "s3"])).toEqual({ kind: "descendre" });
    expect(lire("Je descends les marches", 0, ["s0"])).toEqual({ kind: "descendre" });
    expect(lire("Je remonte l'escalier", 0, ["s0"])).toEqual({ kind: "remonter" });
    expect(lire("Je sors d'ici", 0, ["s0"])).toEqual({ kind: "dehors" });
    expect(lire("Je regarde autour de moi", 0, ["s0"])).toBeNull();
  });
  it("trie la phrase sans rien lire", () => {
    expect(estUnPas("J'avance", MARCHE_FR)).toBe(true);
    expect(estUnPas("Je fouille le coffre", MARCHE_FR)).toBe(false);
  });
  it("ne connaît une descente que vue, et rejoignable", () => {
    expect(descentesConnues(niveau, 0, new Set(["s0", "s1", "s2"]))).toEqual([]);
    const ouverte: Niveau = { ...niveau, liens: niveau.liens.map((l) => (l.acces === "closed" ? { ...l, acces: "open" } : l)), descentes: [{ salle: 3, acces: "open" }, { salle: 4, acces: "guarded" }] };
    expect(descentesConnues(ouverte, 2, new Set(["s0", "s1", "s2"]))).toEqual([]);
    expect(descentesConnues(ouverte, 4, new Set(["s0", "s1", "s2", "s3", "s4"])).map((d) => d.salle)).toEqual([4, 3]);
  });
  it("dit les portes d'ici, ce qu'une fouille y trouve, et si l'on peut encore remonter", () => {
    expect(portesFermees(niveau, 2)).toHaveLength(1);
    expect(portesFermees(niveau, 0)).toEqual([]);
    expect(caches(niveau, 4)).toEqual({ passages: [niveau.liens[4]], descente: true });
    expect(caches(niveau, 0)).toEqual({ passages: [], descente: false });
    expect(entreeAPortee(niveau, 3, new Set(["s0", "s1", "s3"]))).toBe(false);
    expect(entreeAPortee(niveau, 2, new Set(["s0", "s1", "s2"]))).toBe(true);
  });
});
