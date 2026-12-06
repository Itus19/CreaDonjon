import { describe, expect, it } from "vitest";
import { batimentsDesLieux } from "./lieuxDuPlan";
import { planDeVille } from "./planDeVille";
import { cheminDesRues, grapheDesRues, porteDuLieu } from "./ruesDeVille";
import { gabaritDuTroncon, passerEnVille, retenirLesTroncons, rueDuRecit, rueDuPlanCourant, sortiesDuTroncon, zRueDeLaScene, type RueDeLaScene } from "./marcheEnVille";
import { emptyScene } from "../../rules/scene";

/** V3.2-163 — ce que devient la rue de la scène quand le personnage change de lieu dans la ville. */

const plan = planDeVille({ seed: 11, population: 8_000, townFeatures: { walls: true, plaza: true } });
const graphe = grapheDesRues(plan);
const lieux = [
  { id: "chaudron", type: "inn" as const },
  { id: "forge", type: "workshop" as const },
  { id: "temple", type: "temple" as const },
];
const batiments = batimentsDesLieux(plan, lieux, 11);
const ville = { plan, graphe, batiments, townId: "ville" };
const porte = (id: string) => porteDuLieu(plan, graphe, batiments.get(id)!).id;

describe("passerEnVille", () => {
  it("sortir d'un lieu pose le personnage sur le tronçon devant sa porte, venu de ce lieu, sans marcher", () => {
    const r = passerEnVille({ ...ville, avant: undefined, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: null })!;
    expect(r.rue.piece).toBe(porte("chaudron"));
    expect(r.rue.from).toBe("chaudron");
    expect(r.rue.townId).toBe("ville");
    expect(r.metres).toBe(0);
    expect(r.parcourus).toEqual([porte("chaudron")]);
  });

  it("arriver de l'extérieur entre par la porte de la ville", () => {
    const r = passerEnVille({ ...ville, avant: undefined, lieuDAvant: null, avantEtaitLaVille: false, lieuDApres: null })!;
    expect(graphe.espaces.map((e) => e.id)).toContain(r.rue.piece);
    expect(r.rue.from).toBeNull();
    expect(r.metres).toBe(0);
  });

  it("aller d'un lieu à un autre suit les rues, et la longueur du chemin est rendue", () => {
    const dehors = passerEnVille({ ...ville, avant: undefined, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: null })!;
    const r = passerEnVille({ ...ville, avant: dehors.rue, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: "temple" })!;
    const attendu = cheminDesRues(graphe, porte("chaudron"), porte("temple"))!;
    expect(r.parcourus).toEqual(attendu.troncons);
    expect(r.metres).toBeCloseTo(attendu.metres, 5);
    expect(r.rue.piece).toBe(porte("temple"));
  });

  it("depuis la rue, entrer dans un lieu marche jusqu'à sa porte", () => {
    const dehors = passerEnVille({ ...ville, avant: undefined, lieuDAvant: null, avantEtaitLaVille: false, lieuDApres: null })!;
    const r = passerEnVille({ ...ville, avant: dehors.rue, lieuDAvant: null, avantEtaitLaVille: true, lieuDApres: "forge" })!;
    expect(r.parcourus[0]).toBe(dehors.rue.piece);
    expect(r.parcourus.at(-1)).toBe(porte("forge"));
  });

  it("une rue d'une autre ville ne sert pas de départ", () => {
    const ailleurs: RueDeLaScene = { townId: "autre", piece: "place", template: "place", length: 80, neighbours: [], doors: [], from: null };
    const r = passerEnVille({ ...ville, avant: ailleurs, lieuDAvant: null, avantEtaitLaVille: false, lieuDApres: "forge" })!;
    expect(r.parcourus).toEqual([porte("forge")]);
    expect(r.metres).toBe(0);
  });

  it("changer de pièce dans le même lieu ne marche pas", () => {
    const dehors = passerEnVille({ ...ville, avant: undefined, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: null })!;
    const dedans = passerEnVille({ ...ville, avant: dehors.rue, lieuDAvant: null, avantEtaitLaVille: true, lieuDApres: "chaudron" })!;
    const r = passerEnVille({ ...ville, avant: dedans.rue, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: "chaudron" })!;
    expect(r.metres).toBe(0);
    expect(r.parcourus).toEqual([]);
  });

  it("un lieu sans bâtiment au plan ne change rien", () => {
    expect(passerEnVille({ ...ville, avant: undefined, lieuDAvant: null, avantEtaitLaVille: false, lieuDApres: "inconnu" })).toBeNull();
  });

  it("ce qu'elle garde passe le schéma de la scène", () => {
    const r = passerEnVille({ ...ville, avant: undefined, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: null })!;
    expect(zRueDeLaScene.parse(r.rue)).toEqual(r.rue);
  });
});

describe("le tronçon comme pièce", () => {
  const dehors = passerEnVille({ ...ville, avant: undefined, lieuDAvant: "chaudron", avantEtaitLaVille: false, lieuDApres: null })!.rue;

  it("compte comme la pièce courante seulement quand la scène est sur la ville elle-même, hors de toute pièce", () => {
    const scene = { ...emptyScene("ville"), street: dehors };
    expect(rueDuPlanCourant(scene)).toEqual(dehors);
    expect(rueDuPlanCourant({ ...scene, locationId: "chaudron" })).toBeNull();
    expect(rueDuPlanCourant({ ...scene, room: { locationId: "ville", name: "Cave", description: "", anchored: false } })).toBeNull();
  });

  it("une rue prend la longueur de son tronçon, une place garde le gabarit de la place", () => {
    const g = gabaritDuTroncon(dehors);
    if (dehors.template === "rue") expect(g.width).toEqual([Math.min(40, Math.max(6, dehors.length)), Math.min(40, Math.max(6, dehors.length))]);
    expect(g.key).toBe(dehors.template);
  });

  it("ses sorties : les tronçons voisins, puis les portes qui y donnent, huit au plus", () => {
    const portes = Array.from({ length: 12 }, (_, i) => `lieu-${i}`);
    const s = sortiesDuTroncon({ ...dehors, doors: portes });
    expect(s.map((x) => x.to)).toEqual([...dehors.neighbours.map((n) => n.id), ...portes.slice(0, 8)]);
  });
});

describe("retenirLesTroncons", () => {
  it("ajoute les tronçons neufs à ceux de la ville, sans doublon, sans toucher aux autres villes", () => {
    const avant = { ville: ["a", "b"], autre: ["x"] };
    expect(retenirLesTroncons(avant, "ville", ["b", "c", "c"])).toEqual({ ville: ["a", "b", "c"], autre: ["x"] });
    expect(retenirLesTroncons(avant, "ville", ["a"])).toBe(avant);
    expect(retenirLesTroncons(undefined, "ville", [])).toBeUndefined();
  });
});

describe("rueDuRecit", () => {
  const rue: RueDeLaScene = {
    townId: "ville",
    piece: "rue-2-1",
    template: "rue",
    length: 31.6,
    neighbours: [
      { id: "rue-2-0", template: "rue", direction: "nord" },
      { id: "place", template: "place", direction: "sud-est" },
    ],
    doors: ["chaudron", "repaire"],
    from: "chaudron",
  };
  const noms = new Map([["chaudron", "Auberge du Chaudron"]]);

  it("dit le tronçon, les lieux connus qui y donnent et les rues voisines, jamais un lieu inconnu", () => {
    const r = rueDuRecit(rue, { townName: "Hornver", nomsConnus: noms });
    expect(r.piece.name).toBe("Une rue de Hornver");
    expect(r.piece.description).toContain("32 m");
    expect(r.piece.description).toContain("Auberge du Chaudron");
    expect(r.piece.description).toContain("la rue continue vers le nord");
    expect(r.piece.description).toContain("la place, vers le sud-est");
    expect(JSON.stringify(r)).not.toContain("repaire");
  });

  it("nomme les sorties : la suite de la rue, la place, la porte d'un lieu connu ; rien pour une porte inconnue", () => {
    const r = rueDuRecit(rue, { townName: "Hornver", nomsConnus: noms });
    expect(r.nomDeSortie("rue-2-0")).toBe("la suite de la rue");
    expect(r.nomDeSortie("place")).toBe("la place");
    expect(r.nomDeSortie("chaudron")).toBe("Auberge du Chaudron");
    expect(r.nomDeSortie("repaire")).toBeNull();
  });

  it("sur la place, c'est la place de la ville", () => {
    expect(rueDuRecit({ ...rue, piece: "place", template: "place", neighbours: [] }, { townName: "Hornver", nomsConnus: new Map() }).piece.name).toBe("La place de Hornver");
  });
});
