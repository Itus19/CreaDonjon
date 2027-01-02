import { describe, expect, it } from "vitest";
import { zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "../../schemas/blocks/generatedWorld";
import type { RetoucheDuMonde } from "../../schemas/blocks/mapEdits";
import { mondeDEssai } from "../contree/essai";
import { retoucherLaGeometrie, retoucherLeMonde } from "./monde";
import { annulerLeReimport, reimporterLaCarte, type CarteNouvelle } from "./reimport";

/** V5-78 — une carte corrigée sur un monde qui vit : la terre change, le reste tient. */
const { geo, aIndexer } = mondeDEssai();
geo.cells.state = geo.cells.state.map(() => null);
const tire: GeneratedWorldBlockData = zGeneratedWorldBlockData.parse({ __v: 1, world: { __v: 1, presentYear: 300, cultures: [], states: [], seed: aIndexer.seed, sites: aIndexer.sites, links: aIndexer.links, travelLinks: aIndexer.links }, places: [], factions: [] });
const copie = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const fichier = (changer: (c: CarteNouvelle) => void = () => {}): CarteNouvelle => {
  const c = copie({ sites: tire.world.sites, links: tire.world.links, travelLinks: tire.world.travelLinks, geometrie: geo });
  changer(c);
  return c;
};
const reimporter = (nouvelle: CarteNouvelle, plus: Partial<Parameters<typeof reimporterLaCarte>[0]> = {}) => {
  const r = reimporterLaCarte({ tire, geometrie: geo, edits: [], nouvelle, jour: 12, annee: 301, ...plus });
  if (!r.ok) throw new Error(r.raison);
  return r;
};
const retirer = (c: CarteNouvelle, id: string) => {
  c.sites = c.sites.filter((s) => s.id !== id);
  c.links = c.links.filter((l) => l.a !== id && l.b !== id);
  c.travelLinks = c.travelLinks!.filter((l) => l.a !== id && l.b !== id);
  c.geometrie.sites = c.geometrie.sites.filter((s) => s.id !== id);
};
const ajouter = (c: CarteNouvelle, id = "b-9", name = "Neuville") => {
  c.sites.push({ ...copie(c.sites[1]!), id, name, stateId: "s-77", cultureId: "c-77" });
  c.travelLinks!.push({ a: "b-2", b: id, kind: "road", distanceKm: 33 });
  c.geometrie.sites.push({ id, x: 350, y: 250 });
};

describe("réimporter le même fichier", () => {
  it("ne change rien, à l'octet près, même quand l'histoire a changé des habitants et un climat", () => {
    const vecu = copie(tire);
    vecu.world.sites[0]!.settlement.population = 12;
    vecu.world.sites[0]!.settlement.climate = { mean_temp_c: 3 };
    const r = reimporter(fichier(), { tire: vecu });
    expect(r.identique).toBe(true);
    expect(JSON.stringify(r.tire)).toBe(JSON.stringify(vecu));
    expect(JSON.stringify(r.geometrie)).toBe(JSON.stringify(geo));
    expect(r.edits).toEqual([]);
  });

  it("une correction réimportée deux fois ne se fait qu'une fois, même un autre jour", () => {
    const corrigee = fichier((c) => {
      retirer(c, "b-3");
      ajouter(c);
      c.sites[0]!.name = "Hornmer";
    });
    const un = reimporter(corrigee);
    const deux = reimporter(copie(corrigee), { tire: un.tire, geometrie: un.geometrie, edits: un.edits, jour: 99, annee: 340 });
    expect(deux.identique).toBe(true);
    expect(un.edits.map((e) => [e.op, e.jour])).toEqual([["ville-ajouter", 12], ["ville-renommer", 12], ["ville-retirer", 12]]);
  });
});

describe("la terre change, l'histoire reste", () => {
  it("une ville déplacée a sa nouvelle place, sa terre et ses distances ; ses habitants et son rang restent", () => {
    const r = reimporter(
      fichier((c) => {
        Object.assign(c.geometrie.sites[1]!, { x: 250, y: 50 });
        Object.assign(c.sites[1]!, { river: true });
        c.sites[1]!.settlement = { ...c.sites[1]!.settlement, biome: "taiga", population: 9 };
        c.links[0]!.distanceKm = 61;
      })
    );
    const ville = r.tire.world.sites[1]!;
    expect(r.geometrie.sites[1]).toEqual({ id: "b-2", x: 250, y: 50 });
    expect([ville.river, ville.settlement.biome, ville.settlement.population]).toEqual([true, "taiga", 3_000]);
    expect(r.tire.world.links[0]!.distanceKm).toBe(61);
    expect(r.ecarts).toMatchObject({ deplacees: [{ nom: "Ostral" }], retirees: [], ajoutees: [], terres: 1 });
    expect(r.tire.world.sites.map((s) => s.id)).toEqual(tire.world.sites.map((s) => s.id));
    expect(r.edits).toEqual([]);
  });

  it("une ville effacée devient une ruine datée ; la ville neuve se visite, sans État inventé", () => {
    const r = reimporter(fichier((c) => { retirer(c, "b-3"); ajouter(c); }));
    expect(r.tire.world.sites).toHaveLength(3);
    const { carte, retirees } = retoucherLeMonde(r.tire, r.edits);
    expect([...retirees]).toEqual(["b-3"]);
    expect(r.edits.at(-1)).toMatchObject({ op: "ville-retirer", annee: 301, valeur: { ruine: { ancre: { siteId: expect.stringMatching(/^b-[12]$/) } } } });
    expect(carte.world.sites.at(-1)).toMatchObject({ id: "b-9", name: "Neuville", stateId: null, cultureId: null });
    expect(carte.world.travelLinks).toContainEqual({ a: "b-9", b: "b-2", kind: "road", distanceKm: 33 });
    expect(retoucherLaGeometrie(r.geometrie, r.tire.world, r.edits).geometrie.sites.map((s) => s.id)).toEqual(["b-1", "b-2", "b-3", "b-9"]);
  });

  it("un État dont la capitale est effacée garde ses terres", () => {
    const avecEtat = copie(tire);
    avecEtat.world.states = [{ id: "s-1", name: "Hornmark" }] as never;
    const frontieres = geo.cells.water.map((eau, c) => (eau === 0 && c < 8 ? "s-1" : null));
    const avant = { ...geo, cells: { ...geo.cells, state: frontieres } };
    const r = reimporter(fichier((c) => retirer(c, "b-3")), { tire: avecEtat, geometrie: avant });
    expect(frontieres).toContain("s-1");
    expect(r.geometrie.cells.state).toEqual(frontieres);
  });

  it("effacée puis remise, elle revit ; ajoutée puis effacée, il en reste des ruines", () => {
    const sans = reimporter(fichier((c) => { retirer(c, "b-3"); ajouter(c); }));
    const r = reimporter(fichier(), { tire: sans.tire, geometrie: sans.geometrie, edits: sans.edits });
    expect(r.ecarts).toMatchObject({ revenues: [{ id: "b-3" }], retirees: [{ id: "b-9", nom: "Neuville" }] });
    expect(r.edits.map((e) => e.id)).toEqual(["carte-ajout-b-9", "carte-fin-b-9"]);
  });
});

describe("les retouches du MJ", () => {
  const meta = { jour: 1, annee: 300, palier: "monde" as const };
  const duMj: RetoucheDuMonde[] = [
    { ...meta, id: "aaaa", op: "ville-renommer", cible: { siteId: "b-1" }, valeur: { nom: "Le Havre noir" } },
    { ...meta, id: "bbbb", op: "biome-peindre", cible: { cellules: [5] }, valeur: { biome: "glacier" } },
    { ...meta, id: "cccc", op: "ville-retirer", cible: { siteId: "b-3" }, valeur: {} },
  ];

  it("se rejouent par-dessus : son nom l'emporte, et une ville qu'il avait retirée ne l'est pas deux fois", () => {
    const r = reimporter(fichier((c) => { c.sites[0]!.name = "Hornmer"; retirer(c, "b-3"); }), { edits: duMj });
    const { carte, orphelines } = retoucherLeMonde(r.tire, r.edits);
    expect(carte.world.sites[0]!.name).toBe("Le Havre noir");
    expect(orphelines).toEqual([]);
    expect(r.edits.filter((e) => e.op === "ville-retirer")).toHaveLength(1);
  });

  it("une peinture retrouve sa cellule sous son nouveau numéro, ou devient orpheline sans s'effacer", () => {
    const renumerotee = fichier((c) => {
      const { cells } = c.geometrie;
      for (const col of [cells.height, cells.biome, cells.state, cells.water, cells.temp!, cells.prec!, cells.vertices] as unknown[][]) col.push(col.shift());
      cells.center.push(...cells.center.splice(0, 2));
      c.geometrie.rivers = [];
    });
    const r = reimporter(renumerotee, { edits: duMj });
    expect(r.edits.find((e) => e.id === "bbbb")).toMatchObject({ cible: { cellules: [4] } });
    const noyee = reimporter(fichier((c) => void (c.geometrie.cells.water[5] = 1)), { edits: duMj });
    expect(noyee.ecarts.orphelines).toEqual(["bbbb"]);
    expect(noyee.edits).toHaveLength(3);
  });
});

it("une autre carte est refusée", () => {
  const autre = fichier((c) => {
    for (const s of c.sites) s.name = `Autre ${s.name}`;
    for (const s of c.geometrie.sites) [s.x, s.y] = [s.x + 90, s.y - 60];
  });
  expect(reimporterLaCarte({ tire, geometrie: geo, edits: [], nouvelle: autre, jour: 0, annee: 300 })).toMatchObject({ ok: false, raison: "autre_carte", villes: 3 });
});

it("annuler rend la carte d'avant, garde ce que l'histoire et le MJ ont fait depuis", () => {
  const r = reimporter(fichier((c) => { retirer(c, "b-3"); Object.assign(c.geometrie.sites[1]!, { x: 250, y: 50 }); c.links[0]!.distanceKm = 61; c.sites[1]!.river = true; }));
  const rien = annulerLeReimport({ tire: r.tire, edits: r.edits, avant: r.avant });
  expect(rien.tire).toEqual(tire);
  expect([rien.geometrie, rien.edits]).toEqual([geo, []]);
  const depuis = copie(r.tire);
  depuis.world.sites[1]!.settlement.population = 77;
  const pose: RetoucheDuMonde = { id: "dddd", jour: 20, annee: 302, palier: "monde", op: "lien-retirer", cible: { a: "b-1", b: "b-2" } };
  const apres = annulerLeReimport({ tire: depuis, edits: [...r.edits, pose], avant: r.avant });
  expect(apres.tire.world.sites[1]!.settlement.population).toBe(77);
  expect(apres.edits).toEqual([pose]);
});
