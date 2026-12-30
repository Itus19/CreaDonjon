import { describe, expect, it } from "vitest";
import { zZoneBrick } from "../schemas/rule-blocks/effectVocabulary";
import { figerZone, lumieresPorteesDissipees, zonesDissipees, zonesDissipeesDansLeRayon, zZoneFigee, type ZonePosee } from "./zones";

/**
 * V4-195 — Lumière du jour et Ténèbres : « si une partie de la zone de ce sort
 * chevauche une zone de Ténèbres créée par un sort de niveau 3 ou moins, ce
 * sort-là est dissipé » ; Ténèbres dissipe de même la lumière d'un sort de
 * niveau 2 ou moins. La zone porte `dispels` ; le niveau de chaque zone se
 * fige à la pose (`slot.level`).
 */
const jour = zZoneBrick.parse({ area: { shape: "sphere", size: 18, origin: "point" }, anchor: "spell_object", affects: "all", scene: { light: { bright: 18, dim: 18 }, sunlight: true }, dispels: { what: "magical_darkness", max_level: 3 } });
const tenebres = zZoneBrick.parse({ area: { shape: "sphere", size: 4.5, origin: "point" }, anchor: "spell_object", affects: "all", scene: { darkness: "magical", obscured: "heavy" }, dispels: { what: "magical_light", max_level: 2 } });

const posee = (id: string, zone: ReturnType<typeof figerZone>, x: number): ZonePosee => ({ instanceId: id, label: id, source: "pj", bearer: "pj", centre: { x, y: 0 }, zone });

describe("zonesDissipees", () => {
  it("le niveau d'emplacement se fige avec la zone", () => {
    expect(figerZone(tenebres, { "slot.level": 2 }).level).toBe(2);
    expect(figerZone(jour, { "slot.level": 3 }).dispels).toEqual({ what: "magical_darkness", max_level: 3 });
  });

  it("Lumière du jour qui chevauche des Ténèbres de niveau 2 : elles sont dissipées", () => {
    const ombre = posee("ombre", figerZone(tenebres, { "slot.level": 2 }), 20);
    const soleil = posee("soleil", figerZone(jour, { "slot.level": 3 }), 0);
    expect(zonesDissipees(soleil, [ombre, soleil]).map((z) => z.instanceId)).toEqual(["ombre"]);
  });

  it("trop loin, ou des Ténèbres lancées au niveau 4 : rien", () => {
    const soleil = posee("soleil", figerZone(jour, { "slot.level": 3 }), 0);
    expect(zonesDissipees(soleil, [posee("loin", figerZone(tenebres, { "slot.level": 2 }), 30)])).toEqual([]);
    expect(zonesDissipees(soleil, [posee("haut", figerZone(tenebres, { "slot.level": 4 }), 10)])).toEqual([]);
  });

  it("Ténèbres (niveau 2 au plus) ne dissipe pas Lumière du jour (niveau 3)", () => {
    const ombre = posee("ombre", figerZone(tenebres, { "slot.level": 2 }), 10);
    expect(zonesDissipees(ombre, [posee("soleil", figerZone(jour, { "slot.level": 3 }), 0)])).toEqual([]);
  });

  it("V4-197 (Radiance de l'aube) : un disque autour de soi dissipe les Ténèbres qu'il touche, quel que soit leur niveau", () => {
    const haut = posee("haut", figerZone(tenebres, { "slot.level": 5 }), 10);
    const loin = posee("loin", figerZone(tenebres, { "slot.level": 2 }), 20);
    const soleil = posee("soleil", figerZone(jour, { "slot.level": 3 }), 5);
    expect(zonesDissipeesDansLeRayon({ centre: { x: 0, y: 0 }, rayon: 9, what: "magical_darkness" }, [haut, loin, soleil]).map((z) => z.instanceId)).toEqual(["haut"]);
  });

  it("une zone sans `dispels` ne dissipe rien", () => {
    const sans = posee("sans", figerZone({ ...tenebres, dispels: undefined }, { "slot.level": 2 }), 0);
    expect(zonesDissipees(sans, [posee("soleil", figerZone(jour, { "slot.level": 1 }), 0)])).toEqual([]);
  });
});

describe("la zone rangée garde ce qu'elle dissipe, son niveau et ses coups qui rompent la Concentration", () => {
  it("relue telle quelle", () => {
    const figee = figerZone(zZoneBrick.parse({ ...jour, hits: [{ when: ["turn_start"], save: { ability: "dex", dc: { op: "num", value: 13 } }, conditions: ["prone"], breaks_concentration: true }] }), { "slot.level": 3 });
    expect(zZoneFigee.parse(JSON.parse(JSON.stringify(figee)))).toEqual(figee);
  });
});

describe("V4-195 — les Ténèbres dissipent la Lumière portée qu'elles chevauchent", () => {
  const ombre = posee("ombre", figerZone(tenebres, { "slot.level": 2 }), 0);
  const lumiere = (id: string, bearer: string, ruleKey: string, vive = 6, faible = 6) => ({
    instanceId: id, label: id, bearer, ruleKey,
    modifiers: [...(vive > 0 ? [{ target: "light.bright", value: vive }] : []), ...(faible > 0 ? [{ target: "light.dim", value: faible }] : [])],
  });
  it("la Lumière (niveau 0) et la Flamme éternelle (niveau 2) dont l'éclat touche la sphère tombent ; plus loin, non", () => {
    const porteurs = [{ cle: "a", pos: { x: 10, y: 0 } }, { cle: "b", pos: { x: 20, y: 0 } }];
    expect(lumieresPorteesDissipees(ombre, porteurs, [lumiere("l1", "a", "light"), lumiere("l2", "a", "continual-flame"), lumiere("l3", "b", "light")]).map((x) => x.instanceId)).toEqual(["l1", "l2"]);
  });
  it("une lumière couverte (sans éclat), une torche, ou la Lumière du jour qui chasse les ténèbres : rien", () => {
    const porteurs = [{ cle: "a", pos: { x: 1, y: 0 } }];
    expect(lumieresPorteesDissipees(ombre, porteurs, [lumiere("l1", "a", "light", 0, 0), lumiere("t", "a", "torch")])).toEqual([]);
    const soleil = posee("soleil", figerZone(jour, { "slot.level": 3 }), 0);
    expect(lumieresPorteesDissipees(soleil, porteurs, [lumiere("l1", "a", "light")])).toEqual([]);
  });
});
