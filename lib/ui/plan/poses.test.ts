import { describe, expect, it, vi } from "vitest";
import {
  corpsDeLaPose,
  etapeDeLaPose,
  jetonSeGlisse,
  jetonsDepuisLignes,
  poseDemandee,
  posePrete,
  poussees,
  prisParLaPose,
  refusDArrivee,
  rendreALaRangee,
  toucherJetonEnPose,
  toucherPose,
  type DemandeDePose,
  type JetonPlan,
  type PoseDeTeleportation,
  type PoseDeZone,
  type PoseDuPlan,
  type ZoneDurable,
} from "@/lib/ui/planCombat";

/** V4-209 — un seul mode de pose : toucher, voir qui est pris, valider. */
const jeton = (id: string, x: number, y: number, plus: Partial<JetonPlan> = {}): JetonPlan => ({ id, label: id, pos: { x, y }, camp: "enemy", abattu: false, actif: false, ...plus });
const jetons = [jeton("moi", 0, 0), jeton("gob", 6, 0), jeton("orc", 6, 3), jeton("mur", 6, 0, { objetDeSort: true })];
const zoneMur = (plus: Partial<NonNullable<ZoneDurable["mur"]>> = {}): ZoneDurable => ({
  id: "z", label: "Mur", forme: "cercle", taille: 9, ancreId: "mur", opaque: false,
  mur: { forme: "ligne", angle: 0, taille: 9, tailleMax: 18, epaisseur: 1.5, cote: null, portee: null, bloquePassage: true, bloqueVue: false, posable: true, ...plus },
});
const base = { cle: "1", lanceurId: "moi", envoi: false, onAnnuler: () => {} };
const zone = (plus: Partial<DemandeDePose & { genre: "zone" }> = {}) => poseDemandee({ ...base, genre: "zone", spec: { shape: "sphere", size: 3, origin: "point" }, choisir: false, onValider: () => {}, ...plus }) as PoseDeZone;
const mur: PoseDuPlan = { genre: "mur", zoneId: "z", coudes: [], retournes: [] };
const toucher = (pose: PoseDuPlan, zones: ZoneDurable[], ...points: [number, number][]) => points.reduce((p, [x, y]) => toucherPose(p, { x, y }, { jetons, zones }), pose);

describe("V4-209 — pendant une pose, aucun jeton ne bouge", () => {
  it.each<[string, PoseDuPlan]>([
    ["zone", zone()],
    ["téléportation", poseDemandee({ ...base, genre: "teleportation", porteeM: 9, onValider: () => {} })],
    ["mur", mur],
    ["direction", { genre: "direction", zoneId: "z" }],
    ["saut", { genre: "saut", jetonId: "moi" }],
  ])("%s", (_nom, pose) => {
    expect(jetonSeGlisse({ envoyable: true, pose, sien: true })).toBe(false);
  });
  it("sans pose, le sien se glisse, pas celui d'une autre personne", () => {
    expect(jetonSeGlisse({ envoyable: true, pose: null, sien: true })).toBe(true);
    expect(jetonSeGlisse({ envoyable: true, pose: null, sien: false })).toBe(false);
  });
});

describe("V4-209 — la zone", () => {
  it("se pose, se reprend d'une autre touche, et rend la main avec son point", () => {
    const onValider = vi.fn();
    const ou = { jetons, zones: [] };
    const vide = zone({ onValider });
    expect(posePrete(vide, ou)).toBe(false);
    rendreALaRangee(vide, ou);
    expect(onValider).not.toHaveBeenCalled();
    const posee = toucher(vide, [], [-20, -20], [6, 0]) as PoseDeZone;
    expect(posee.point).toEqual({ x: 6, y: 0 });
    expect(prisParLaPose(posee, ou)).toEqual(expect.arrayContaining(["gob", "orc"]));
    rendreALaRangee(posee, ou);
    expect(onValider).toHaveBeenCalledWith({ point: { x: 6, y: 0 } }, []);
  });
  it("les cibles retirées ne partent pas ; toutes retirées, on ne valide pas", () => {
    const onValider = vi.fn();
    const ou = { jetons: jetons.slice(0, 3), zones: [] };
    const posee = toucher(zone({ choisir: true, onValider }), [], [6, 0]) as PoseDeZone;
    rendreALaRangee({ ...posee, retirees: ["orc"] }, ou);
    expect(onValider).toHaveBeenCalledWith({ point: { x: 6, y: 0 } }, ["gob"]);
    expect(posePrete({ ...posee, retirees: ["gob", "orc"] }, ou)).toBe(false);
  });
  it("un cône ne demande que sa direction ; une zone depuis soi, rien", () => {
    expect(etapeDeLaPose(zone({ spec: { shape: "cone", size: 9, origin: "self" } }))).toBe("aim");
    const soi = zone({ spec: { shape: "sphere", size: 9, origin: "self" } });
    expect(etapeDeLaPose(soi)).toBeNull();
    expect(posePrete(soi, { jetons, zones: [] })).toBe(true);
  });
  it("partie au serveur, elle ne se touche plus", () => {
    const pose = zone({ envoi: true });
    expect(toucher(pose, [], [6, 0])).toBe(pose);
  });
});

describe("V4-209 — le mur", () => {
  it("deux touches, une troisième déplace la fin ; rien ne part avant de valider", () => {
    const zones = [zoneMur()];
    expect(posePrete(toucher(mur, zones, [3, 0]), { jetons, zones })).toBe(false);
    const pose = toucher(mur, zones, [3, 0], [9, 9], [9, 0]);
    expect(posePrete(pose, { jetons, zones })).toBe(true);
    expect(prisParLaPose(pose, { jetons, zones })).toEqual(["gob"]);
    expect(poussees(pose, { jetons, zones })).toEqual([]);
    expect(corpsDeLaPose(pose as typeof mur & { genre: "mur" }, zones)).toEqual({ zoneId: "z", a: { x: 3, y: 0 }, b: { x: 9, y: 0 } });
  });
  it("un mur qui repousse : toucher une créature prise change son côté, même si elle porte une lumière", () => {
    const zones = [zoneMur({ repousseALaPose: true }), { ...zoneMur(), id: "torche", ancreId: "gob", mur: undefined, halo: { vive: 6, faible: 6 } }];
    const ou = { jetons, zones };
    const pose = toucher(mur, zones, [3, 0.2], [9, 0.2]);
    const [avant] = poussees(pose, ou);
    expect(avant?.id).toBe("gob");
    const retournee = toucherJetonEnPose(pose, "gob", { x: 6, y: 0 }, ou);
    expect(poussees(retournee, ou)[0]!.vers.y).not.toBe(avant!.vers.y);
    expect(corpsDeLaPose(retournee as typeof mur & { genre: "mur" }, zones)).toMatchObject({ retournes: ["gob"] });
  });
  it("à coudes : dès deux points, et il dit qui il prend", () => {
    const zones = [zoneMur({ formeLibre: true })];
    const pose = toucher(mur, zones, [3, 0], [6, 0], [6, 6]);
    expect(prisParLaPose(pose, { jetons, zones })).toEqual(["gob", "orc"]);
    expect(corpsDeLaPose(pose as typeof mur & { genre: "mur" }, zones)).toEqual({ zoneId: "z", points: [{ x: 3, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }] });
  });
});

describe("V4-209 — direction, téléportation, saut", () => {
  it("une ligne de vent montre qui elle prend avant la touche ; une lanterne part par sa fiche", () => {
    const vent: ZoneDurable = { id: "v", label: "Bourrasque", forme: "cercle", taille: 0, ancreId: "moi", opaque: false, ligne: { angle: null, longueur: 18, largeur: 3, dirigeable: true } };
    const pose = { genre: "direction", zoneId: "v", visee: { x: 5, y: 0 } } as const;
    expect(prisParLaPose(pose, { jetons, zones: [vent] })).toEqual(["gob"]);
    expect(posePrete(pose, { jetons, zones: [vent] })).toBe(false);
    expect(corpsDeLaPose({ ...pose, vers: { x: 5, y: 0 } }, [vent])).toEqual({ zoneId: "v", vers: { x: 5, y: 0 } });
    const lanterne: ZoneDurable = { ...vent, ligne: undefined, faisceau: { angle: null, vive: 6, faible: 3, entityId: "e", tournable: true } };
    expect(corpsDeLaPose({ ...pose, vers: { x: 5, y: 0 } }, [lanterne])).toEqual({ lanterneDe: "e", vers: { x: 5, y: 0 } });
  });
  it("une arrivée trop loin ou occupée se refuse d'avance", () => {
    const onValider = vi.fn();
    const ou = { jetons, zones: [] };
    const pose = poseDemandee({ ...base, genre: "teleportation", porteeM: 9, onValider }) as PoseDeTeleportation;
    const loin = toucher(pose, [], [20, 0]) as PoseDeTeleportation;
    expect(refusDArrivee(loin, jetons)).toBe("too_far");
    expect(refusDArrivee(toucherJetonEnPose(pose, "gob", { x: 6, y: 0 }, ou) as PoseDeTeleportation, jetons)).toBe("occupied");
    rendreALaRangee(loin, ou);
    expect(onValider).not.toHaveBeenCalled();
    rendreALaRangee(toucher(pose, [], [0, 6]) as PoseDeTeleportation, ou);
    expect(onValider).toHaveBeenCalledWith({ x: 0, y: 6 });
  });
  it("un saut arrive au centre d'une case libre", () => {
    const pose = toucher({ genre: "saut", jetonId: "moi" }, [], [2, 1]);
    expect(pose).toMatchObject({ vers: { x: 2.25, y: 0.75 } });
    expect(posePrete(pose, { jetons, zones: [] })).toBe(true);
  });
  it("l'objet d'un sort est marqué, une créature non", () => {
    const l = { id: "a", label: "A", is_ally: false, source_kind: "statblock", pos_x: 0, pos_y: 0, hp_max: null, hp_current: null };
    expect(jetonsDepuisLignes([{ ...l, summoned_by: "moi", rule_key: "web", source_rule_key: "web" }], null)[0]!.objetDeSort).toBe(true);
    expect(jetonsDepuisLignes([{ ...l, summoned_by: "moi", rule_key: "loup", source_rule_key: "appel" }], null)[0]).not.toHaveProperty("objetDeSort");
  });
});
