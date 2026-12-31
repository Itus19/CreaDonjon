import { describe, expect, it } from "vitest";
import type { RetoucheDeContree } from "../../schemas/blocks/mapEdits";
import { assembler, type Contree } from "../contree/assemblage";
import { rangDe } from "../contree/cadre";
import { EAU, OUVRAGE, SOL, VOIE } from "../contree/codes";
import { tirerLaCellule } from "../contree/cellule";
import { mondeDEssai } from "../contree/essai";
import { cellulesDeLaFenetre, fenetreAutour } from "../contree/fenetre";
import { lireLesCases, vueDeContreeConnue } from "../contree/vueDeContree";
import { retoucherLaContree } from "./contree";

const { monde } = mondeDEssai();
const cadre = fenetreAutour(monde.villes.get("b-1")!);
const tiree: Contree = assembler(cadre, cellulesDeLaFenetre(monde, cadre).map((n) => tirerLaCellule(monde, n)));
const commun = { palier: "contree" as const, jour: 1, annee: 300 };
const caseOu = (bon: (k: number) => boolean) => {
  const k = tiree.sol.findIndex((_, x) => bon(x));
  return { i: cadre.i0 + (k % cadre.l), j: cadre.j0 + Math.floor(k / cadre.l) };
};
const libre = caseOu((k) => tiree.eau[k] === EAU.aucune && tiree.sol[k] !== SOL.hors && tiree.voie[k] === VOIE.aucune && !tiree.habitats.some((h) => rangDe(cadre, h.i, h.j) === k));
/** Une rivière, à l'est de la ville. */
const auFleuve = fenetreAutour({ x: 100, y: 60 });
const fleuve: Contree = assembler(auFleuve, cellulesDeLaFenetre(monde, auFleuve).map((n) => tirerLaCellule(monde, n)));
const rangDeRiviere = fleuve.eau.findIndex((e, x) => e === EAU.riviere && fleuve.ouvrage[x] === OUVRAGE.aucun);
const riviere = { i: auFleuve.i0 + (rangDeRiviere % auFleuve.l), j: auFleuve.j0 + Math.floor(rangDeRiviere / auFleuve.l) };
const poser = (...r: RetoucheDeContree[]) => retoucherLaContree(tiree, r);
const k = (c: { i: number; j: number }) => rangDe(cadre, c.i, c.j);

describe("la contrée retouchée", () => {
  it("ne modifie jamais la contrée tirée : tout retirer la rend", () => {
    const avant = JSON.stringify(tiree);
    poser({ ...commun, id: "abcd", op: "sol-peindre", cible: { cases: [libre] }, valeur: { sol: "bois" } }, { ...commun, id: "efgh", op: "habitat-retirer", cible: tiree.habitats[0]! });
    expect(JSON.stringify(tiree)).toBe(avant);
    expect(poser().contree).toBe(tiree);
  });

  it("ajoute un hameau qui a l'identifiant de sa case, et retire celui qu'on montre", () => {
    const h = tiree.habitats[0]!;
    const r = poser({ ...commun, id: "abcd", op: "habitat-ajouter", cible: libre, valeur: { genre: "hameau", population: 40, metier: "bois" } }, { ...commun, id: "efgh", op: "habitat-retirer", cible: { i: h.i, j: h.j } });
    expect(r.orphelines).toEqual([]);
    expect(r.contree.habitats.map((x) => x.id)).toContain(`hameau:${libre.i}:${libre.j}`);
    expect(r.contree.habitats.map((x) => x.id)).not.toContain(h.id);
  });

  it("peint le sol, trace un chemin, l'efface, et jette un pont sur la rivière", () => {
    const { contree, orphelines } = poser(
      { ...commun, id: "abcd", op: "sol-peindre", cible: { cases: [libre] }, valeur: { sol: "marais" } },
      { ...commun, id: "efgh", op: "chemin-ajouter", cible: { cases: [libre] } }
    );
    expect([orphelines, contree.sol[k(libre)], contree.voie[k(libre)]]).toEqual([[], SOL.marais, VOIE.chemin]);
    const pont = retoucherLaContree(fleuve, [{ ...commun, id: "ijkl", op: "passage-ajouter", cible: riviere, valeur: { genre: "pont" } }]);
    expect([pont.orphelines, pont.contree.ouvrage[rangDeRiviere], pont.contree.voie[rangDeRiviere]]).toEqual([[], OUVRAGE.pont, VOIE.chemin]);
    expect(retoucherLaContree(contree, [{ ...commun, id: "mnop", op: "chemin-retirer", cible: { cases: [libre] } }]).contree.voie[k(libre)]).toBe(VOIE.aucune);
  });

  it("rend orphelins un pont sans rivière et un village sur l'eau ; hors de la fenêtre, elle ne juge pas", () => {
    const r = poser(
      { ...commun, id: "abcd", op: "passage-ajouter", cible: libre, valeur: { genre: "pont" } },
      { ...commun, id: "ijkl", op: "passage-retirer", cible: { i: cadre.i0 + 400, j: 0 } }
    );
    expect(r.orphelines).toEqual(["abcd"]);
    expect(retoucherLaContree(fleuve, [{ ...commun, id: "efgh", op: "habitat-ajouter", cible: riviere, valeur: { genre: "village", population: 200, metier: "peche" } }]).orphelines).toEqual(["efgh"]);
  });

  it("une retouche en terre inconnue part vide vers la personne qui joue", () => {
    const { contree } = poser({ ...commun, id: "abcd", op: "sol-peindre", cible: { cases: [libre] }, valeur: { sol: "marais" } });
    const vue = vueDeContreeConnue({ contree, villes: [], nommer: () => "X", connu: { traces: [], decouverts: new Set() } });
    expect(lireLesCases(vue.cases).every((c) => c === null)).toBe(true);
  });
});
