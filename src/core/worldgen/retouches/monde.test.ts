import { describe, expect, it } from "vitest";
import type { GeneratedWorldBlockData } from "../../schemas/blocks/generatedWorld";
import { zMapEditsBlockData, type RetoucheDuMonde } from "../../schemas/blocks/mapEdits";
import { itineraire } from "../../voyage/itineraire";
import { azgaarFileToWorldExport } from "../azgaar/toWorldExport";
import { petiteCarteDessinable } from "../azgaar/petiteCarte";
import { BIOMES } from "../biomes";
import { mondeDEssai } from "../contree/essai";
import { indexerLaContree } from "../contree/monde";
import { commerceDuMonde } from "../../economie/prix";
import { carteAvecLesLieux, ceQuOnEnDit, contenuDuLieu, lieuxDuResume } from "../history/pagesDesLieux";
import { mapViewOf } from "../mapView";
import { sitesToReveal } from "../reveal";
import { zAbstractWorld, type AbstractWorld } from "../world";
import { retoucherLaGeometrie, retoucherLeMonde, villesRetirees } from "./monde";
import { longueurDuLien, villeAjoutee, villeDeplacee, villeRetiree } from "./poser";

const { geo, aIndexer } = mondeDEssai();
const world: AbstractWorld = zAbstractWorld.parse({ __v: 1, seed: aIndexer.seed, presentYear: 300, cultures: [], states: [], sites: aIndexer.sites, links: aIndexer.links });
const tire: GeneratedWorldBlockData = { __v: 1, world, places: [], factions: [], history: { __v: 1, startYear: 0, presentYear: 300, states: [], towns: [], ruins: [], places: [[1, "Tombeau d'Ors", "b-1", 8, "ruin:120:b-1", null, null]] } as unknown as NonNullable<GeneratedWorldBlockData["history"]> };
const commun = { palier: "monde" as const, jour: 3, annee: 300 };
/** Le centre de la cellule 10, au sud-est, loin de toute ville. */
const LA = { x: 250, y: 250 };
const ajout = (id = "abcd"): RetoucheDuMonde => ({ ...commun, id, op: "ville-ajouter", cible: LA, valeur: villeAjoutee({ geo, world }, LA, { retouche: id, nom: "Valneuve", population: 900 })! });
const poser = (...r: RetoucheDuMonde[]) => ({ ...retoucherLeMonde(tire, r), ...retoucherLaGeometrie(geo, world, r) });

describe("une ville ajoutée", () => {
  const { carte, geometrie } = poser(ajout());

  it("prend la terre de sa case, le chemin de sa voisine, et tient dans le bloc", () => {
    const ville = carte.world.sites.at(-1)!;
    expect(ville).toMatchObject({ id: "aj-abcd", name: "Valneuve", settlement: { population: 900, zone: "bourg", biome: "grassland" } });
    expect(ville.settlement.trades.length).toBeGreaterThan(0);
    expect(zAbstractWorld.safeParse(carte.world).success).toBe(true);
    expect(zMapEditsBlockData.safeParse({ __v: 1, tirage: 1, edits: [ajout()] }).success).toBe(true);
  });

  it("se voit sur la carte du MJ, et la personne qui joue n'en reçoit rien tant qu'elle ne l'a pas découverte", () => {
    expect(mapViewOf(geometrie, carte.world, { kind: "all" }).sites.map((s) => s.name)).toContain("Valneuve");
    const vue = (siteIds: string[]) => JSON.stringify(mapViewOf(geometrie, carte.world, { kind: "known", siteIds: new Set(siteIds), stateIds: new Set(), radiusKm: 80 }));
    expect(vue(["b-1", "b-3"])).not.toMatch(/Valneuve|aj-abcd/);
    expect(vue(["b-1", "aj-abcd"])).toContain("Valneuve");
  });

  it("entre dans le voyage : on y va, et ses pages naissent en approchant", () => {
    expect(itineraire(carte.world, "b-1", "aj-abcd", { rythme: "normal", moyen: "pied", mer: false }).ok).toBe(true);
    expect(sitesToReveal(carte.world, "b-3", { radiusKm: 80, placed: new Set(), max: 10 })).toContain("aj-abcd");
    expect(() => commerceDuMonde(carte.world, undefined).marche("aj-abcd")).not.toThrow();
  });

  it("ne déplace ni les pays ni les ruraux des villes tirées", () => {
    const avant = indexerLaContree(geo, aIndexer);
    const apres = indexerLaContree(geometrie, carte.world, { geo, sites: world.sites });
    expect(apres.villes.has("aj-abcd")).toBe(true);
    expect(apres.cellules.map((c) => [c.pays, c.ruraux])).toEqual(avant.cellules.map((c) => [c.pays, c.ruraux]));
  });

  it("ne se pose pas sur la mer", () => expect(villeAjoutee({ geo, world }, { x: 50, y: 50 }, { retouche: "abcd", nom: "X", population: 100 })).toBeNull());
});

describe("annuler", () => {
  it("rend le tirage d'origine, qui n'a jamais été modifié", () => {
    const avant = JSON.stringify([tire, geo]);
    poser(ajout(), { ...commun, id: "efgh", op: "lien-retirer", cible: { a: "b-1", b: "b-2" } }, { ...commun, id: "ijkl", op: "biome-peindre", cible: { cellules: [5] }, valeur: { biome: "taiga" } });
    expect(JSON.stringify([tire, geo])).toBe(avant);
    expect(retoucherLeMonde(tire, []).carte).toBe(tire);
    expect(JSON.stringify(poser().geometrie)).toBe(JSON.stringify(geo));
  });
});

describe("une ville retirée", () => {
  const valeur = villeRetiree({ geo, world }, "b-2")!;
  const { carte, geometrie, retirees, places } = poser({ ...commun, id: "abcd", op: "ville-retirer", cible: { siteId: "b-2" }, valeur });

  it("devient un lieu d'aventure daté, qu'on atteint et qui se raconte", () => {
    const [ruine] = lieuxDuResume(carte.history).filter((l) => l.genre === "ville_morte");
    expect(ruine).toMatchObject({ id: "lieu:0:b-2", name: "Ruines d'Ostral", year: 300, ruinSiteId: "b-2" });
    expect(places.get("lieu:0:b-2")).toEqual({ i: 140, j: 60 });
    expect(itineraire(carteAvecLesLieux(carte.world, [ruine!]), "b-1", ruine!.id, { rythme: "normal", moyen: "pied", mer: false }).ok).toBe(true);
    const contenu = contenuDuLieu(ruine!, carte.world, carte.history!);
    expect(contenu.pieces.length).toBeGreaterThan(0);
    expect(JSON.stringify(ceQuOnEnDit(ruine!, contenu, { world: carte.world, resume: carte.history!, ville: "Hornver" }))).toContain("Ostral");
  });

  it("se dessine en ruine, et l'histoire l'apprend comme d'une page du wiki", () => {
    const vue = mapViewOf(geometrie, carte.world, { kind: "all" }, new Map(), retirees);
    expect(vue.sites.map((s) => s.id)).toEqual(["b-1", "b-3"]);
    expect(vue.ruines?.map((r) => r.name)).toEqual(["Ostral"]);
    expect([...villesRetirees([{ ...commun, id: "abcd", op: "ville-retirer", cible: { siteId: "b-2" }, valeur }])]).toEqual([["b-2", 0]]);
  });

  it("dont la page est inconnue, ne dit rien d'elle à la personne qui joue", () => {
    expect(JSON.stringify(mapViewOf(geometrie, carte.world, { kind: "known", siteIds: new Set(["b-1"]), stateIds: new Set(), radiusKm: 80 }, new Map(), retirees))).not.toContain("Ostral");
  });
});

describe("déplacer, renommer, relier", () => {
  it("allonge les chemins d'une ville déplacée comme la ligne droite", () => {
    const vers = { x: 350, y: 50 };
    const { carte, geometrie } = poser({ ...commun, id: "abcd", op: "ville-deplacer", cible: { siteId: "b-2" }, valeur: villeDeplacee({ geo, world }, "b-2", vers)! });
    expect(geometrie.sites.find((s) => s.id === "b-2")).toMatchObject(vers);
    expect(carte.world.links[0]).toMatchObject({ a: "b-1", b: "b-2", distanceKm: 89.4 });
    expect(villeDeplacee({ geo, world }, "b-2", { x: 50, y: 50 })).toBeNull();
  });

  it("trace une route neuve et efface celle qu'on retire, du voyage comme du dessin", () => {
    const km = longueurDuLien({ geo, world }, "b-2", "b-3", "road")!;
    const neuf = poser({ ...commun, id: "abcd", op: "lien-ajouter", cible: { a: "b-2", b: "b-3" }, valeur: { kind: "road", distanceKm: km } });
    expect(neuf.carte.world.links).toHaveLength(3);
    expect(neuf.geometrie.routes).toHaveLength(2);
    const sans = poser({ ...commun, id: "abcd", op: "lien-retirer", cible: { a: "b-1", b: "b-2" } });
    expect(sans.carte.world.links.map((l) => l.b)).toEqual(["b-3"]);
    expect(sans.geometrie.routes.map((r) => r.points)).toEqual([geo.routes[0]!.points.slice(0, 4)]);
  });

  it("renomme une ville et un lieu", () => {
    const { carte } = poser({ ...commun, id: "abcd", op: "ville-renommer", cible: { siteId: "b-1" }, valeur: { nom: "Valgris" } }, { ...commun, id: "efgh", op: "lieu-renommer", cible: { lieuId: "lieu:1:b-1" }, valeur: { nom: "La Fosse" } });
    expect(carte.world.sites[0]!.name).toBe("Valgris");
    expect(lieuxDuResume(carte.history)[0]!.name).toBe("La Fosse");
  });
});

describe("un lieu d'aventure", () => {
  it("s'ajoute, se déplace sans changer de nom ni de page, et se retire", () => {
    const { carte, places } = poser(
      { ...commun, id: "abcd", op: "lieu-ajouter", cible: { i: 90, j: 90 }, valeur: { genre: 4, nom: "Mine de l'Ourse", ancre: { siteId: "b-3", km: 22 } } },
      { ...commun, id: "efgh", op: "lieu-deplacer", cible: { lieuId: "lieu:1:b-1" }, valeur: { place: { i: 70, j: 60 }, km: 12 } }
    );
    const lieux = lieuxDuResume(carte.history);
    expect(lieux.map((l) => [l.id, l.km])).toEqual([["lieu:1:b-1", 12], ["lieu:4:aj-abcd", 22]]);
    expect([...places.values()]).toEqual([{ i: 90, j: 90 }, { i: 70, j: 60 }]);
    expect(lieuxDuResume(poser({ ...commun, id: "abcd", op: "lieu-retirer", cible: { lieuId: "lieu:1:b-1" } }).carte.history)).toEqual([]);
  });
});

describe("le terrain", () => {
  it("se repeint sur la terre seule : ni la mer ni les côtes ne bougent", () => {
    const { geometrie, orphelines } = poser(
      { ...commun, id: "abcd", op: "biome-peindre", cible: { cellules: [0, 5] }, valeur: { biome: "taiga" } },
      { ...commun, id: "efgh", op: "hauteur-peindre", cible: { cellules: [5] }, valeur: { hauteur: 70 } },
      { ...commun, id: "ijkl", op: "hauteur-peindre", cible: { cellules: [0] }, valeur: { hauteur: 70 } }
    );
    expect(geometrie.cells.biome[5]).toBe(BIOMES.indexOf("taiga"));
    expect([geometrie.cells.biome[0], geometrie.cells.height[0], geometrie.cells.height[5]]).toEqual([0, 5, 70]);
    expect(orphelines).toEqual(["ijkl"]);
  });
});

describe("une retouche sans ancre", () => {
  it("est rendue orpheline, et ne casse rien", () => {
    const r = retoucherLeMonde(tire, [
      { ...commun, id: "abcd", op: "ville-retirer", cible: { siteId: "b-99" }, valeur: {} },
      { ...commun, id: "efgh", op: "lien-retirer", cible: { a: "b-2", b: "b-3" } },
      { ...commun, id: "ijkl", op: "lieu-retirer", cible: { lieuId: "lieu:9:x" } },
    ]);
    expect(r.orphelines).toEqual(["abcd", "efgh", "ijkl"]);
    expect(r.carte.world.sites).toEqual(world.sites);
  });
});

it("vaut sur une vraie carte importée", () => {
  const exp = azgaarFileToWorldExport(petiteCarteDessinable()).data;
  const bloc = (type: string) => exp.blocks.find((b) => b.blockType === type)?.data as never;
  const [g, m] = [bloc("map_geometry") as typeof geo, bloc("generated_world") as GeneratedWorldBlockData];
  const site = m.world.sites[0]!;
  const r = retoucherLeMonde(m, [{ ...commun, id: "abcd", op: "ville-retirer", cible: { siteId: site.id }, valeur: villeRetiree({ geo: g, world: m.world }, site.id)! }]);
  expect(r.orphelines).toEqual([]);
  expect(zAbstractWorld.safeParse(r.carte.world).success).toBe(true);
});
