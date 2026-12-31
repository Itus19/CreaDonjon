import { describe, expect, it } from "vitest";
import { zRetoucheDemandee } from "@/src/core/schemas/retoucheDemandee";
import { CASES_PAR_PINCEAU } from "@/src/core/schemas/blocks/mapEdits";
import { brouillonNeuf, demandeDe, PINCEAUX, pourReposer, REGLAGES, toucher, type Brouillon, type Pinceau, type Reglages, type Toucher } from "./outilCarte";

const PAGE = "11111111-1111-4111-8111-111111111111";
const A = { id: "b-1", nom: "Hornver" };
const B = { id: "b-2", nom: "Ostral" };
const auMonde = (ville: typeof A | null, n = 4): Toucher => ({ palier: "monde", point: { x: 10 * n, y: 20 }, case: { i: n, j: 8 }, cellule: n, ville });
const auPays = (i: number, lieu: typeof A | null = null): Toucher => ({ palier: "contree", case: { i, j: 5 }, lieu });
const enVille = (x: number): Toucher => ({ palier: "ville", point: { x, y: 3 } });
const faire = (b: Brouillon, r: Partial<Reglages>, ...ts: Toucher[]) => {
  const reglages = { ...REGLAGES, ...r };
  return demandeDe(ts.reduce((x, t) => toucher(x, reglages, t), b), reglages);
};
const monde = (p: Pinceau) => brouillonNeuf("monde", null, p);
const pays = (p: Pinceau) => brouillonNeuf("contree", null, p);
const ville = (p: Pinceau) => brouillonNeuf("ville", "b-1", p);

describe("l'outil Carte", () => {
  it("ne propose rien tant qu'il manque un nom, une seconde ville ou une page", () => {
    expect(faire(monde("ville"), {}, auMonde(null))).toBeNull();
    expect(faire(monde("lien"), {}, auMonde(A))).toBeNull();
    expect(faire(monde("lien"), {}, auMonde(A), auMonde(A))).toBeNull();
    expect(faire(monde("deplacer"), {}, auMonde(A))).toBeNull();
    expect(faire(monde("renommer"), { nom: "Hornver" }, auMonde(A))).toBeNull();
    expect(faire(pays("epingler"), {}, auPays(3))).toBeNull();
    expect(faire(ville("mur"), {}, enVille(1))).toBeNull();
    for (const [palier, pinceaux] of Object.entries(PINCEAUX)) for (const p of pinceaux) expect(demandeDe(brouillonNeuf(palier as "monde", "b-1", p), { ...REGLAGES, nom: "X", page: PAGE })).toBeNull();
  });

  it("rend une demande que le serveur accepte, pour chaque pinceau", () => {
    const demandes = [
      faire(monde("ville"), { nom: "Valneuve" }, auMonde(null)),
      faire(monde("lien"), {}, auMonde(A), auMonde(B)),
      faire(monde("lien"), { retirer: true }, auMonde(A), auMonde(B)),
      faire(monde("lieu"), { nom: "La Fosse" }, auMonde(null)),
      faire(monde("biome"), {}, auMonde(null, 1), auMonde(null, 2), auMonde(null, 2)),
      faire(monde("hauteur"), {}, auMonde(null)),
      faire(monde("renommer"), { nom: "Valgris" }, auMonde(A)),
      faire(monde("deplacer"), {}, auMonde(A), auMonde(null, 9)),
      faire(monde("retirer"), {}, auMonde(A)),
      faire(pays("habitat"), {}, auPays(3)),
      faire(pays("sol"), {}, auPays(3), auPays(4)),
      faire(pays("chemin"), { retirer: true }, auPays(3)),
      faire(pays("pont"), {}, auPays(3)),
      faire(pays("epingler"), { page: PAGE }, auPays(3)),
      faire(pays("renommer"), { nom: "La Fosse" }, auPays(3, A)),
      faire(pays("deplacer"), {}, auPays(3, A), auPays(6)),
      faire(ville("epingler"), { page: PAGE }, enVille(1)),
      faire(ville("batiment"), {}, enVille(1)),
      faire(ville("mur"), {}, enVille(1), enVille(30)),
      faire(ville("mur"), { retirer: true }, enVille(1)),
      faire(ville("porte"), {}, enVille(1)),
      faire(ville("raser"), {}, enVille(1)),
    ];
    expect(demandes.map((d) => zRetoucheDemandee.safeParse(d).success)).toEqual(demandes.map(() => true));
    expect(demandes[4]).toMatchObject({ cellules: [1, 2] });
    expect(demandes[15]).toMatchObject({ op: "lieu-deplacer", lieuId: "b-1", case: { i: 6, j: 5 } });
  });

  it("un pinceau s'arrête à deux cents cases", () => {
    const b = Array.from({ length: CASES_PAR_PINCEAU + 5 }, (_, i) => auPays(i)).reduce((x, t) => toucher(x, REGLAGES, t), pays("sol"));
    expect(b.cases).toHaveLength(CASES_PAR_PINCEAU);
  });

  it("retirer, dans la contrée, prend ce que la case montre", () => {
    const b = toucher(pays("retirer"), REGLAGES, auPays(3));
    expect(demandeDe(b, REGLAGES, { genre: "habitat", id: "hameau:3:5" })).toEqual({ palier: "contree", op: "habitat-retirer", case: { i: 3, j: 5 } });
    expect(demandeDe(b, REGLAGES, { genre: "lieu", id: "lieu:1:b-1" })).toEqual({ palier: "monde", op: "lieu-retirer", lieuId: "lieu:1:b-1" });
    expect(demandeDe(b, REGLAGES, null)).toBeNull();
  });

  it("repose une orpheline avec les réglages qu'elle avait", () => {
    expect(pourReposer({ id: "abcd", palier: "contree", op: "passage-ajouter", jour: 1, annee: 300, cible: { i: 1, j: 1 }, valeur: { genre: "gue" } })).toEqual({ pinceau: "pont", reglages: { retirer: false, passage: "gue" } });
  });
});
