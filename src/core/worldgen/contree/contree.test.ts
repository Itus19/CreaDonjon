import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../history/mondeEssai";
import { itineraire } from "../../voyage/itineraire";
import { ouvrirVoyage } from "../../voyage/route";
import { assembler, avecLesHabitatsNotes } from "./assemblage";
import { rangDe } from "./cadre";
import { campagneDuDepart, carteAvecLaCampagne, contreeDuDepart, lireLHabitat, pasDuVoyage } from "./campagne";
import { tirerLaCellule } from "./cellule";
import { mondeDEssai } from "./essai";
import { cellulesDeLaFenetre, dessiner, fenetreAutour } from "./fenetre";
import { marcheVers } from "./horsRoute";
import { placerLesLieux, type LieuConnu } from "./lieux";
import { campDeLaBande, lieuxDuMondeSansHistoire, relaisDuTrace } from "./lieuxDuMonde";
import { indexerLaContree } from "./monde";
import { nomDeLHabitat } from "./noms";
import { pointsDesPas, POINTS_PAR_PAYS, retenirLesPas } from "./pas";
import { SOL } from "./sol";
import { VOIE } from "./voies";
import { lireLesCases, lireLesHabitats, vueDeContreeConnue } from "./vueDeContree";

/** V5-11 — la contrée assemblée : ses lieux connus, ce qu'en voit la personne qui joue, et la marche hors des routes. */
const { monde, aIndexer } = mondeDEssai();
const cadre = fenetreAutour({ x: 60, y: 60 });
const contree = assembler(cadre, cellulesDeLaFenetre(monde, cadre).map((c) => tirerLaCellule(monde, c)));

describe("les lieux connus", () => {
  it("met un relais à son kilomètre sur le tracé du lien, dans un sens comme dans l'autre", () => {
    const relais = relaisDuTrace({ a: "b-2", b: "b-1", km: 80, relais: [{ rang: 1, km: 30, nom: "Relais du Chêne" }] });
    const [pose] = placerLesLieux(monde, relais);
    expect(relais[0]!.id).toBe("relais:b-1|b-2|1");
    expect(Math.abs(pose!.i + 0.5 - 90)).toBeLessThan(3);
    expect(Math.abs(pose!.j + 0.5 - 60)).toBeLessThan(6);
    const t = tirerLaCellule(monde, 6, [pose!]);
    expect(t.lieux).toHaveLength(1);
    expect(t.voie[rangDe(t.socle.terrain.cadre, pose!.i, pose!.j)]).toBe(VOIE.route);
  });

  it("tire les autres de leur identité, à la distance dite, au sec et hors de la route", () => {
    const camps = Array.from({ length: 12 }, (_, k) => campDeLaBande(monde.graine, { id: `bande-${k}`, villeId: "b-1", repaire: "une grotte" }));
    const poses = placerLesLieux(monde, camps);
    expect(poses).toHaveLength(12);
    expect(poses).toEqual(placerLesLieux(mondeDEssai().monde, camps));
    expect(new Set(poses.map((p) => `${p.i},${p.j}`)).size).toBeGreaterThan(9);
    poses.forEach((p, k) => {
      const ancre = camps[k]!.ancre as { km: number };
      expect(Math.abs(Math.hypot(p.i + 0.5 - 60, p.j + 0.5 - 60) - ancre.km)).toBeLessThan(1.5);
      expect(contree.eau[rangDe(cadre, p.i, p.j)]).toBe(0);
    });
  });

  it("respecte la place notée sur la page, et se tait quand la carte ne place pas la ville", () => {
    const lieu: LieuConnu = { id: "l", genre: "aventure", nom: "Le Vieux Donjon", ancre: { siteId: "b-1", km: 9 }, place: { i: 71, j: 52 } };
    expect(placerLesLieux(monde, [lieu])).toEqual([{ id: "l", genre: "aventure", nom: "Le Vieux Donjon", i: 71, j: 52 }]);
    expect(placerLesLieux(monde, [{ ...lieu, place: undefined, ancre: { siteId: "ailleurs", km: 9 } }])).toEqual([]);
  });

  it("lit de la carte ses sources de magie", () => {
    expect(lieuxDuMondeSansHistoire({ seed: aIndexer.seed, sites: aIndexer.sites, links: [] }).some((l) => l.genre === "source")).toBe(true);
  });
});

describe("vueDeContreeConnue", () => {
  const villes = [...monde.villes.values()];
  const secret = { id: "camp:1", genre: "camp" as const, nom: "Une grotte", i: 62, j: 60 };
  const avecSecret = { ...contree, lieux: [secret, { id: "relais:x", genre: "relais" as const, nom: "Relais", i: 63, j: 60 }] };
  const vue = (traces: { x: number; y: number }[][], decouverts: string[] = []) => vueDeContreeConnue({ contree: avecSecret, villes, nommer: (h) => h.id, connu: { traces, decouverts: new Set(decouverts) } });

  it("n'envoie que ce qui borde un trajet fait, à 3 km", () => {
    const v = vue([[{ x: 60.5, y: 60.5 }, { x: 70.5, y: 60.5 }]]);
    const cases = lireLesCases(v.cases);
    expect(cases).toHaveLength(48 * 48);
    const ici = (i: number, j: number) => cases[rangDe(cadre, i, j)];
    expect(ici(65, 62)).not.toBeNull();
    expect(ici(65, 65)).toBeNull();
    expect(ici(75, 60)).toBeNull();
    for (const h of lireLesHabitats(v)) {
      expect(ici(h.i, h.j)).not.toBeNull();
      expect(contree.habitats).toContainEqual(expect.objectContaining({ id: h.id, metier: h.metier, i: h.i, j: h.j }));
    }
    expect(v.habitats.length).toBeLessThan(contree.habitats.length / 3);
    expect(v.villes.map((x) => x.id)).toEqual(["b-1"]);
  });

  it("tait un lieu secret, même s'il est tout près ; découvert, il se montre comme un point sans le pays autour", () => {
    const trajet = [[{ x: 60.5, y: 60.5 }, { x: 70.5, y: 60.5 }]];
    expect(vue(trajet).lieux.map((l) => l.id)).toEqual(["relais:x"]);
    expect(JSON.stringify(vue(trajet))).not.toContain("camp");
    const ailleurs = vue([], ["camp:1"]);
    expect(ailleurs.lieux.map((l) => l.id)).toEqual(["camp:1"]);
    expect(lireLesCases(ailleurs.cases).every((c) => c === null)).toBe(true);
  });

  it("montre tout à qui mène la partie, fidèlement, en moins de 20 ko", () => {
    const tout = vueDeContreeConnue({ contree: avecSecret, villes, nommer: (h) => nomDeLHabitat(monde.graine, h, undefined), connu: null });
    expect(JSON.stringify(tout).length).toBeLessThan(20_000);
    expect(tout.lieux).toHaveLength(2);
    lireLesCases(tout.cases).forEach((c, k) => {
      expect(c).toMatchObject({ sol: contree.sol[k], eau: contree.eau[k], voie: contree.voie[k], ouvrage: contree.ouvrage[k], gue: contree.gue[k] === 1 });
    });
  });
});

describe("quitter la route", () => {
  const hameau = contree.habitats.find((h) => Math.hypot(h.i - 60, h.j - 60) > 8)!;

  it("mène au moindre coût d'une case à l'autre, sans jamais marcher dans la mer", () => {
    const m = marcheVers(contree, { i: 60, j: 60 }, hameau)!;
    expect(m.cases[0]).toMatchObject({ i: 60, j: 60 });
    expect(m.cases.at(-1)).toMatchObject({ i: hameau.i, j: hameau.j });
    expect(m.km).toBeGreaterThanOrEqual(Math.floor(Math.hypot(hameau.i - 60, hameau.j - 60)));
    for (const p of m.cases) expect(contree.eau[rangDe(cadre, p.i, p.j)]).toBeLessThan(2);
    expect(marcheVers(contree, { i: 60, j: 60 }, { i: 500, j: 60 })).toBeNull();
  });

  it("dure plus longtemps en montagne qu'en plaine, à distance égale", () => {
    const campagne = campagneDuDepart(monde, contreeDuDepart(monde, "b-1")!, { origine: "b-1", vers: hameau.id, nommer: () => "Lormel" })!;
    const heures = (terrain: "grassland" | "mountain") => {
      const carte = carteAvecLaCampagne({ ...MONDE_ESSAI, sites: aIndexer.sites, links: [] }, { ...campagne, liens: campagne.liens.map((l) => ({ ...l, terrain })) });
      const it = itineraire(carte, "b-1", hameau.id, { rythme: "normal", moyen: "pied", mer: false });
      return it.ok ? it.heuresDeMarche : 0;
    };
    expect(heures("grassland")).toBeGreaterThan(1);
    expect(heures("mountain")).toBeGreaterThan(heures("grassland") * 1.4);
  });

  it("fait d'un hameau une étape du voyage, au bout de son chemin", () => {
    const autour = contreeDuDepart(monde, "b-1")!;
    const campagne = campagneDuDepart(monde, autour, { origine: "b-1", vers: hameau.id, nommer: () => "Lormel" })!;
    expect(campagne.lieux).toEqual([{ id: hameau.id, name: "Lormel", siteId: "b-1", population: hameau.population }]);
    expect(campagne.liens).toHaveLength(1);
    const world = { ...MONDE_ESSAI, sites: aIndexer.sites, links: [...aIndexer.links] };
    const carte = carteAvecLaCampagne(world, campagne);
    expect(world.sites).toHaveLength(3);
    const it = itineraire(carte, "b-1", hameau.id, { rythme: "normal", moyen: "pied", mer: false });
    if (!it.ok) throw new Error(it.raison);
    expect(it.km).toBe(campagne.liens[0]!.km);

    const voyage = { ...ouvrirVoyage({ itineraire: it, originSiteId: "b-1", destinationName: "Lormel", names: new Map(), moyen: "pied" }), campagne };
    const aMoitie = pasDuVoyage({ ...voyage, kmFaits: it.km / 2 }, false)!;
    const tout = pasDuVoyage(voyage, true)!;
    expect(tout.pays).toBe("b-1");
    expect(tout.cases[0]).toEqual({ i: 60, j: 60 });
    expect(tout.cases.at(-1)).toEqual({ i: hameau.i, j: hameau.j });
    expect(aMoitie.cases.length).toBeLessThan(tout.cases.length);
  });

  it("repart d'un hameau vers sa ville, et n'invente rien pour un départ entre deux villes", () => {
    const autour = contreeDuDepart(monde, hameau.id)!;
    const retour = campagneDuDepart(monde, autour, { origine: hameau.id, vers: null, nommer: () => "Lormel" })!;
    expect(retour.liens.map((l) => [l.a, l.b])).toEqual([[hameau.id, "b-1"]]);
    expect(campagneDuDepart(monde, autour, { origine: "b-1", vers: null, nommer: () => "" })).toBeNull();
    expect(lireLHabitat("lieu:3:b-1")).toBeNull();
  });
});

describe("ce qui se garde", () => {
  it("un habitat qui a sa page reste à sa place, même si le tirage ne le pose plus là", () => {
    const note = { id: "hameau:61:70", genre: "hameau" as const, i: 61, j: 70, population: 40, metier: "labour" as const };
    const avec = avecLesHabitatsNotes(contree, [note, contree.habitats[0]!, { ...note, id: "hameau:900:1", i: 900 }]);
    expect(avec.habitats).toHaveLength(contree.habitats.length + 1);
    expect(avec.habitats).toContainEqual(note);
  });

  it("la scène retient les pas d'un pays sans se répéter, et oublie les plus anciens au plafond", () => {
    const ligne = (n: number, j = 0) => Array.from({ length: n }, (_, i) => ({ i, j }));
    const un = retenirLesPas(undefined, "b-1", ligne(6))!;
    expect(pointsDesPas(un)).toEqual([0, 2, 4, 5].map((i) => ({ i, j: 0 })));
    expect(retenirLesPas(un, "b-1", ligne(6))).toBe(un);
    const plein = retenirLesPas(un, "b-1", ligne(2_000, 3))!;
    expect(plein["b-1"]).toHaveLength(2 * POINTS_PAR_PAYS);
    expect(pointsDesPas(plein).at(-1)).toEqual({ i: 1999, j: 3 });
  });

  it("une guerre qui vide la ville ne déplace pas les villages (`mapPopulation`)", () => {
    const { geo } = mondeDEssai();
    const sites = aIndexer.sites.map((s) => ({ ...s, mapPopulation: s.settlement.population, settlement: { ...s.settlement, population: 12 } }));
    expect(tirerLaCellule(indexerLaContree(geo, { ...aIndexer, sites }), 5).habitats).toEqual(tirerLaCellule(monde, 5).habitats);
  });
});

it("se dessine en caractères", () => {
  const lignes = dessiner(cadre, cellulesDeLaFenetre(monde, cadre).map((c) => tirerLaCellule(monde, c)), [...monde.villes.values()]);
  expect(lignes).toHaveLength(48);
  expect(lignes.every((l) => [...l].length === 48)).toBe(true);
  expect(lignes.join("")).toContain("V");
  expect(lignes.join("")).toContain("#");
  expect(contree.sol.some((s) => s === SOL.champ)).toBe(true);
});
