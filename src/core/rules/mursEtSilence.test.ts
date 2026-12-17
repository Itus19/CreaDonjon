import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zActivationBlockData, type ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zZoneBrick } from "../schemas/rule-blocks/effectVocabulary";
import { planActivation } from "./activation";
import { apresLeJetRepete, effectFromRow, effectToRow, effectsDueForRepeatSave, type ActiveDurableEffect } from "./durableEffects";
import { canSee, lightAt, type Perceiver, type PerceptionWorld } from "./perception";
import { refusComposantes } from "./composantes";
import { armeMagique } from "./sheet";
import { terrainPourLePas } from "./deplacement";
import { stepToward } from "./npcPlanMoves";
import type { SpacePlan } from "../worldgen/spacePlan";
import type { TriggerContext } from "./triggers";
import {
  abriDesMurs,
  arretAvantLeMur,
  angleVers,
  gazDisperses,
  repousseeLeLongDeLaLigne,
  pointDeDerive,
  MARQUE_FORME_GAZEUSE,
  coucheDuDessus,
  couchesTombees,
  coupsActifs,
  frapperUneCouche,
  longueurDuTrace,
  lumiereDesZones,
  dansLaZone,
  sceneSurLaVue,
  murPoseParCoudes,
  brechesDuMur,
  degatsDesPans,
  frapperUnPan,
  milieuDuPan,
  nombreDePans,
  panDuPoint,
  boutsDuMur,
  coteOppose,
  coupsALApparition,
  coupsALEntree,
  coutDuPas,
  facteurDesZonesEn,
  zonesDuPas,
  ventsContraires,
  flammesSoufflees,
  coupsDuMoment,
  defensesAvecLesZones,
  dansLeMur,
  etatsDeLaScene,
  figerZone,
  murEntre,
  murEntreLanceurEtCibles,
  murQuiDevie,
  murQuiArreteLesSorts,
  presDuMur,
  retournesParLeLanceur,
  estUnProjectile,
  murPoseParDeuxPoints,
  modificateursDesZones,
  murQuiBloqueLePas,
  normaliserAngle,
  poussesHorsDuMur,
  presDuCoteActif,
  resoudreCoup,
  varianteNommee,
  zonesPosees,
  type ZoneFigee,
  type ZonePosee,
} from "./zones";
import type { Point } from "./geometry";

/**
 * V4-143 — les murs (Mur de feu, Mur de force, Mur de pierre) et le silence
 * d'une zone (Silence), sur les fiches jouables du SRD.
 */

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const bloc = (cle: string): ActivationBlockData => zActivationBlockData.parse(PLAYABLE[cle]?.activation);

const des = (): Rng => ({
  nextInt() {
    throw new Error("aucun dé prévu");
  },
});

/** Chaque dé tombe sur sa plus haute face. */
const auMax: Rng = { nextInt: (max: number) => max - 1 };

const MAGE = "mage";
const ctx: TriggerContext = { actors: { [MAGE]: { conditions: [], features: [], numbers: { level: 9, proficiency: 4, spell_save_dc: 16, spell_attack_bonus: 8 } } } };
const base = { actorId: MAGE, resources: [], used: {}, budget: null, currentTurn: MAGE, round: 1, locale: "fr" };

function lancer(cle: string, slotLevel: number, variantId?: string): ActiveDurableEffect[] {
  const r = planActivation({ ...base, block: bloc(cle), activationId: cle, targetIds: [MAGE], ctx, slotLevel, rng: des(), ...(variantId ? { variantId } : {}) });
  if (!r.ok) throw new Error(`${r.reason} ${"detail" in r ? r.detail : ""}`);
  return r.plan.applied;
}

/** La zone posée au centre donné (l'objet du sort), relue comme en base. */
function poser(effets: ActiveDurableEffect[], centre: Point, angle = 0): ZonePosee {
  const relus = effets.map((e, i) => effectFromRow({ id: `row-${i}`, ...effectToRow(e, e.instanceId) }, MAGE)!);
  const z = zonesPosees(relus, () => centre)[0]!;
  return angle === 0 ? z : { ...z, zone: { ...z.zone, wall: { ...z.zone.wall!, angle } } };
}

const camp = (id: string) => (id === MAGE ? "allies" : "adversaires");
const ogre = { id: "ogre", team: "adversaires" };
const jamais = () => false;

describe("V4-143 — un mur en ligne", () => {
  // Le Mur de feu horizontal, au centre (10, 10) : de (1, 10) à (19, 10) ; la face droite (vue sur le plan) est vers le bas (+y).
  const feu = poser(lancer("wall-of-fire", 4), { x: 10, y: 10 });

  it("se fige avec son angle et ses bouts", () => {
    expect(boutsDuMur(feu)).toEqual([
      { x: 1, y: 10 },
      { x: 19, y: 10 },
    ]);
    expect(normaliserAngle(270)).toBe(-90);
    expect(feu.zone.wall).toMatchObject({ blocks_sight: true, active_side: "right", side_reach: 3, angle: 0 });
  });

  it("une créature dont la case est traversée est dans le mur ; à côté, non", () => {
    expect(dansLeMur(feu, { x: 5, y: 10 })).toBe(true);
    expect(dansLeMur(feu, { x: 5, y: 11.5 })).toBe(false);
    expect(dansLeMur(feu, { x: 25, y: 10 })).toBe(false);
  });

  it("le côté brûlant : à 3 m ou moins du côté choisi, pas de l'autre", () => {
    expect(presDuCoteActif(feu, { x: 5, y: 12.5 })).toBe(true);
    expect(presDuCoteActif(feu, { x: 5, y: 13 })).toBe(true);
    expect(presDuCoteActif(feu, { x: 5, y: 13.5 })).toBe(false);
    expect(presDuCoteActif(feu, { x: 5, y: 8 })).toBe(false);
  });

  it("Mur de feu blesse qui finit son tour près de la face brûlante ou dedans, pas de l'autre côté", () => {
    const fin = (pos: Point) => coupsDuMoment({ zones: [feu], creature: { ...ogre, pos }, moment: "turn_end", campDe: camp, dejaFrappe: jamais });
    const pres = fin({ x: 5, y: 12 });
    expect(pres).toHaveLength(1);
    expect(pres[0]!.coup.where).toBe("active_side");
    // 5d8 au niveau 4 : le nombre de dés suit l'emplacement.
    expect(resoudreCoup(pres[0]!.coup, null, auMax).degats).toEqual({ amount: 40, damage_type: "fire" });
    expect(fin({ x: 5, y: 10 })).toHaveLength(1);
    expect(fin({ x: 5, y: 10 })[0]!.coup.where).toBeUndefined();
    expect(fin({ x: 5, y: 8 })).toHaveLength(0);
  });

  it("traverser le mur frappe une fois ; longer l'autre côté, jamais", () => {
    const traverse = coupsALEntree({ zones: [feu], creature: ogre, avant: { x: 5, y: 7 }, apres: { x: 5, y: 14 }, campDe: camp, dejaFrappe: jamais });
    expect(traverse.map((c) => c.coup.where ?? "inside")).toContain("inside");
    expect(coupsALEntree({ zones: [feu], creature: ogre, avant: { x: 2, y: 7 }, apres: { x: 18, y: 7 }, campDe: camp, dejaFrappe: jamais })).toHaveLength(0);
  });

  it("retourné, il brûle de l'autre côté", () => {
    const gauche = { ...feu, zone: { ...feu.zone, wall: { ...feu.zone.wall!, active_side: coteOppose(feu.zone.wall!.active_side!) } } };
    expect(presDuCoteActif(gauche, { x: 5, y: 8 })).toBe(true);
    expect(presDuCoteActif(gauche, { x: 5, y: 12 })).toBe(false);
  });

  it("posé par deux touches : centre au milieu, longueur bornée à 18 m, angle du tracé", () => {
    const { centre, wall } = murPoseParDeuxPoints(feu.zone.wall!, feu.zone.area, { x: 0, y: 0 }, { x: 0, y: 12 });
    expect(centre).toEqual({ x: 0, y: 6 });
    expect(wall).toMatchObject({ angle: 90, size: 12 });
    const borne = murPoseParDeuxPoints(feu.zone.wall!, feu.zone.area, { x: 0, y: 0 }, { x: 30, y: 0 }, "left");
    expect(borne.centre).toEqual({ x: 9, y: 0 });
    expect(borne.wall).toMatchObject({ angle: 0, size: 18, active_side: "left" });
    const pose = { ...feu, centre: borne.centre, zone: { ...feu.zone, wall: borne.wall } };
    expect(dansLeMur(pose, { x: 17, y: 0 })).toBe(true);
    expect(dansLeMur(pose, { x: 20, y: 0 })).toBe(false);
    // Un côté qui ne va pas avec la forme est ignoré.
    expect(murPoseParDeuxPoints(feu.zone.wall!, feu.zone.area, { x: 0, y: 0 }, { x: 5, y: 0 }, "inside").wall.active_side).toBe("right");
  });

  it("tourné, il suit son angle", () => {
    const vertical = poser(lancer("wall-of-fire", 4), { x: 10, y: 10 }, 90);
    expect(dansLeMur(vertical, { x: 10, y: 3 })).toBe(true);
    expect(dansLeMur(vertical, { x: 3, y: 10 })).toBe(false);
  });
});

describe("V4-143 — un mur en anneau", () => {
  const anneau = poser(lancer("wall-of-fire", 5, "ring"), { x: 0, y: 0 });

  it("brûle dedans, pas dehors, et un niveau de plus ajoute un dé", () => {
    expect(dansLeMur(anneau, { x: 3, y: 0 })).toBe(true);
    expect(presDuCoteActif(anneau, { x: 1, y: 0 })).toBe(true);
    expect(presDuCoteActif(anneau, { x: 5, y: 0 })).toBe(false);
    expect(resoudreCoup(anneau.zone.hits![0]!, null, auMax).degats?.amount).toBe(48);
  });
});

describe("V4-143 — un mur qui bloque", () => {
  const force = poser(lancer("wall-of-force", 5), { x: 10, y: 10 });
  const pierre = poser(lancer("wall-of-stone", 5), { x: 10, y: 10 });

  it("un mur de force bloque le passage, pas la vue", () => {
    expect(murQuiBloqueLePas([force], { x: 5, y: 7 }, { x: 5, y: 13 })?.instanceId).toBe(force.instanceId);
    expect(murQuiBloqueLePas([force], { x: 5, y: 7 }, { x: 5, y: 10 })).not.toBeNull();
    expect(murQuiBloqueLePas([force], { x: 5, y: 7 }, { x: 30, y: 7 })).toBeNull();
    // Contourner par le bout : le mur fait 30 m, centré en x = 10.
    expect(murQuiBloqueLePas([force], { x: 27, y: 7 }, { x: 27, y: 13 })).toBeNull();
    // Pris dedans à la pose, on en sort.
    expect(murQuiBloqueLePas([force], { x: 5, y: 10 }, { x: 5, y: 13 })).toBeNull();
    expect(murEntre([force], { x: 5, y: 7 }, { x: 6, y: 13 })).not.toBeNull();
  });

  const world = (zones: ZonePosee[]): PerceptionWorld => ({ ambient: "bright", sources: [], planned: true, zones });
  const qui = (id: string, pos: Point): Perceiver => ({ id, pos, conditions: [], senses: {} });

  it("un mur opaque bloque la vue ; le mur de force, invisible, non", () => {
    expect(canSee(qui("a", { x: 5, y: 7 }), qui("b", { x: 5, y: 13 }), world([pierre]))).toBe("unseen");
    expect(canSee(qui("a", { x: 5, y: 7 }), qui("b", { x: 5, y: 13 }), world([force]))).toBe("clear");
    expect(canSee(qui("a", { x: 5, y: 7 }), qui("b", { x: 8, y: 7 }), world([pierre]))).toBe("clear");
  });

  it("un mur sans coup ni scène est une zone qui dure valable ; une ligne sans mur, non", () => {
    const mur = { area: { shape: "line", size: 6, width: 0.3, origin: "point" }, anchor: "spell_object", affects: "all", wall: { blocks_movement: true } };
    expect(zZoneBrick.safeParse(mur).success).toBe(true);
    expect(zZoneBrick.safeParse({ ...mur, wall: undefined, scene: { silence: true } }).success).toBe(false);
    const fige: ZoneFigee = figerZone(zZoneBrick.parse(mur), {}, undefined, undefined, 450);
    expect(fige.wall?.angle).toBe(90);
  });
});

describe("V4-143 — Silence", () => {
  const silence = poser(lancer("silence", 2), { x: 0, y: 0 });

  it("dans la sphère : Assourdi, et aucun sort à composante verbale", () => {
    const etats = etatsDeLaScene([silence], { x: 4, y: 0 });
    expect(etats).toEqual(["deafened", "silenced"]);
    expect(refusComposantes({ composantes: ["V", "S"], mainsOccupees: 0, etats, mageDeGuerre: false })).toBe("bouche");
    expect(refusComposantes({ composantes: ["S", "M"], mainsOccupees: 0, etats, mageDeGuerre: false })).toBeNull();
  });

  it("dehors, rien", () => {
    expect(etatsDeLaScene([silence], { x: 7, y: 0 })).toEqual([]);
    expect(etatsDeLaScene([silence], null)).toEqual([]);
  });
});

describe("V4-179 — le mur posé par le moteur en solo (esquisse C)", () => {
  const feu = poser(lancer("wall-of-fire", 4), { x: 0, y: 0 });
  const anneau = poser(lancer("wall-of-fire", 4, "ring"), { x: 0, y: 0 });

  it("entre le lanceur et la cible, perpendiculaire, le côté brûlant vers elle", () => {
    const lanceur = { x: 0, y: 0 };
    const gobelin = { x: 6, y: 0 };
    const geste = murEntreLanceurEtCibles(feu.zone.wall!, feu.zone.area, lanceur, [gobelin])!;
    const { centre, wall } = murPoseParDeuxPoints(feu.zone.wall!, feu.zone.area, geste.a, geste.b, geste.cote);
    // À 1,5 m devant la cible : elle est à portée du côté brûlant, sans être dans le mur.
    expect(centre).toEqual({ x: 4.5, y: 0 });
    expect(Math.abs(wall.angle)).toBe(90);
    const pose = { ...feu, centre, zone: { ...feu.zone, wall } };
    expect(presDuCoteActif(pose, gobelin)).toBe(true);
    expect(presDuCoteActif(pose, lanceur)).toBe(false);
    expect(dansLeMur(pose, gobelin)).toBe(false);
    const fin = coupsDuMoment({ zones: [pose], creature: { ...ogre, pos: gobelin }, moment: "turn_end", campDe: camp, dejaFrappe: jamais });
    expect(fin).toHaveLength(1);
  });

  it("au contact, au milieu ; plusieurs cibles, vers leur centre", () => {
    const pres = murEntreLanceurEtCibles(feu.zone.wall!, feu.zone.area, { x: 0, y: 0 }, [{ x: 0, y: 1.5 }])!;
    expect(murPoseParDeuxPoints(feu.zone.wall!, feu.zone.area, pres.a, pres.b, pres.cote).centre).toEqual({ x: 0, y: 0.75 });
    const deux = murEntreLanceurEtCibles(feu.zone.wall!, feu.zone.area, { x: 0, y: 0 }, [{ x: 8, y: 2 }, { x: 8, y: -2 }])!;
    const { centre, wall } = murPoseParDeuxPoints(feu.zone.wall!, feu.zone.area, deux.a, deux.b, deux.cote);
    expect(centre).toEqual({ x: 6.5, y: 0 });
    const pose = { ...feu, centre, zone: { ...feu.zone, wall } };
    expect(presDuCoteActif(pose, { x: 8, y: 2 })).toBe(true);
    expect(presDuCoteActif(pose, { x: 8, y: -2 })).toBe(true);
  });

  it("un anneau se pose autour de la cible, brûlant dedans", () => {
    const geste = murEntreLanceurEtCibles(anneau.zone.wall!, anneau.zone.area, { x: 0, y: 0 }, [{ x: 9, y: 0 }])!;
    const { centre, wall } = murPoseParDeuxPoints(anneau.zone.wall!, anneau.zone.area, geste.a, geste.b, geste.cote);
    expect(centre).toEqual({ x: 9, y: 0 });
    expect(wall).toMatchObject({ size: 3, active_side: "inside" });
  });

  it("sans cible ni place connue, le moteur ne le pose pas", () => {
    expect(murEntreLanceurEtCibles(feu.zone.wall!, feu.zone.area, { x: 2, y: 2 }, [])).toBeNull();
    expect(murEntreLanceurEtCibles(feu.zone.wall!, feu.zone.area, { x: 2, y: 2 }, [{ x: 2, y: 2 }])).toBeNull();
  });
});

describe("V4-179 — la forme du mur se lit dans la phrase", () => {
  const variantes = bloc("wall-of-fire").activations[0]!.variants ?? [];
  it("anneau nommé, sinon la première", () => {
    expect(varianteNommee(variantes, "je lance un anneau de feu autour du gobelin")).toBe("ring");
    expect(varianteNommee(variantes, "je lance Mur de feu entre moi et les gobelins")).toBe("line");
    expect(varianteNommee(bloc("wall-of-force").activations[0]!.variants ?? [], "un GLOBE de force sur l'ogre")).toBe("globe");
    expect(varianteNommee([], "rien")).toBeNull();
  });
});

describe("V4-179 — le Silence protège du tonnerre", () => {
  const silence = poser(lancer("silence", 2), { x: 0, y: 0 });
  it("dans la sphère, l'Immunité au tonnerre ; dehors, rien", () => {
    expect(modificateursDesZones([silence], { ...ogre, pos: { x: 3, y: 0 } }, camp)[0]?.modifiers).toEqual([{ target: "immune.thunder", op: "add", value: 1 }]);
    expect(modificateursDesZones([silence], { ...ogre, pos: { x: 9, y: 0 } }, camp)).toEqual([]);
  });
});

describe("V4-179 — les défenses d'une zone, pour un monstre", () => {
  it("s'ajoutent aux siennes, sans doublon", () => {
    expect(defensesAvecLesZones({ resist: ["fire"], vulnerable: [], immune: ["poison"] }, [{ target: "immune.thunder" }, { target: "immune.poison" }])).toEqual({ resist: ["fire"], vulnerable: [], immune: ["poison", "thunder"] });
    expect(defensesAvecLesZones(undefined, [{ target: "immune.thunder" }])).toEqual({ resist: [], vulnerable: [], immune: ["thunder"] });
    expect(defensesAvecLesZones(undefined, [{ target: "speed" }])).toBeUndefined();
  });
});

describe("V4-179 — un pas arrêté par un mur", () => {
  const force = poser(lancer("wall-of-force", 5), { x: 10, y: 10 });
  it("s'arrête avant le mur ; sans mur sur le trajet, rien", () => {
    const arret = arretAvantLeMur([force], { x: 5, y: 6 }, { x: 5, y: 14 });
    expect(arret).not.toBeNull();
    expect(arret!.point.x).toBe(5);
    expect(arret!.point.y).toBeLessThan(10);
    expect(murQuiBloqueLePas([force], { x: 5, y: 6 }, arret!.point)).toBeNull();
    expect(arretAvantLeMur([force], { x: 5, y: 6 }, { x: 8, y: 6 })).toBeNull();
  });
});

describe("V4-179 — ce que fait un mur quand il apparaît", () => {
  it("Mur de feu : sauvegarde de Dextérité de qui est dans le mur, pas à côté", () => {
    const feu = poser(lancer("wall-of-fire", 4), { x: 10, y: 10 });
    const dus = coupsALApparition({ zone: feu, creatures: [{ ...ogre, pos: { x: 5, y: 10 } }, { id: "loup", team: "adversaires", pos: { x: 5, y: 12 } }], campDe: camp });
    expect(dus).toHaveLength(1);
    expect(dus[0]!.coup.save).toMatchObject({ ability: "dex", dc: 16, half_on_success: true });
    expect(resoudreCoup(dus[0]!.coup, 20, auMax).degats).toEqual({ amount: 20, damage_type: "fire" });
    // La fin du tour ne rejoue pas l'apparition.
    expect(coupsDuMoment({ zones: [feu], creature: { ...ogre, pos: { x: 5, y: 10 } }, moment: "turn_end", campDe: camp, dejaFrappe: jamais }).every((c) => !c.coup.when.includes("appear"))).toBe(true);
  });

  it("Mur de force : qui est dans son épaisseur en sort, du côté où il se tient", () => {
    const force = poser(lancer("wall-of-force", 5), { x: 10, y: 10 });
    const pousses = poussesHorsDuMur(force, [
      { id: "a", pos: { x: 5, y: 10.4 } },
      { id: "b", pos: { x: 6, y: 9.8 } },
      { id: "c", pos: { x: 6, y: 14 } },
    ]);
    expect(pousses.map((x) => x.id)).toEqual(["a", "b"]);
    expect(pousses[0]!.point.y).toBeGreaterThan(10.75);
    expect(pousses[1]!.point.y).toBeLessThan(9.25);
    for (const x of pousses) expect(dansLeMur(force, x.point)).toBe(false);
    // Un mur de feu ne repousse personne.
    expect(poussesHorsDuMur(poser(lancer("wall-of-fire", 4), { x: 10, y: 10 }), [{ id: "a", pos: { x: 5, y: 10 } }])).toEqual([]);
  });

  it("Mur de force en globe : dedans reste dedans, dehors reste dehors", () => {
    const globe = poser(lancer("wall-of-force", 5, "globe"), { x: 0, y: 0 });
    const [dedans, dehors] = poussesHorsDuMur(globe, [
      { id: "in", pos: { x: 2.6, y: 0 } },
      { id: "out", pos: { x: 3.4, y: 0 } },
    ]);
    expect(dedans!.point.x).toBeLessThan(2.25);
    expect(dehors!.point.x).toBeGreaterThan(3.75);
  });
});

describe("V4-179 — les autres murs du SRD", () => {
  it("Barrière de lames : Abri supérieur derrière, sans bloquer ; le mur de force, abri total", () => {
    const lames = poser(lancer("blade-barrier", 6), { x: 10, y: 10 });
    const force = poser(lancer("wall-of-force", 5), { x: 10, y: 30 });
    expect(abriDesMurs([lames], { x: 5, y: 6 }, { x: 5, y: 14 })).toEqual({ label: "Barrière de lames", bonus: 5 });
    expect(abriDesMurs([lames], { x: 5, y: 6 }, { x: 8, y: 6 })).toBeNull();
    expect(murQuiBloqueLePas([lames], { x: 5, y: 6 }, { x: 5, y: 14 })).toBeNull();
    expect(abriDesMurs([lames, force], { x: 5, y: 26 }, { x: 5, y: 34 })).toEqual({ label: "Mur de force", bonus: null });
    expect(lames.zone.scene?.difficult_terrain).toBe(true);
  });

  it("Barrière de lames : apparition, entrée et fin de tour, 6d10 force, une fois par tour", () => {
    const lames = poser(lancer("blade-barrier", 6), { x: 10, y: 10 });
    const dus = coupsALApparition({ zone: lames, creatures: [{ ...ogre, pos: { x: 5, y: 10.5 } }], campDe: camp });
    expect(dus).toHaveLength(1);
    expect(resoudreCoup(dus[0]!.coup, 1, auMax).degats).toEqual({ amount: 60, damage_type: "force" });
    expect(resoudreCoup(dus[0]!.coup, 20, auMax).degats).toEqual({ amount: 30, damage_type: "force" });
  });

  it("Mur d'épines : perforants à l'apparition, tranchants ensuite, +1d8 par niveau", () => {
    const epines = poser(lancer("wall-of-thorns", 7), { x: 10, y: 10 });
    const [apparition] = coupsALApparition({ zone: epines, creatures: [{ ...ogre, pos: { x: 5, y: 10 } }], campDe: camp });
    expect(resoudreCoup(apparition!.coup, 1, auMax).degats).toEqual({ amount: 64, damage_type: "piercing" });
    const [fin] = coupsDuMoment({ zones: [epines], creature: { ...ogre, pos: { x: 5, y: 10 } }, moment: "turn_end", campDe: camp, dejaFrappe: jamais });
    expect(resoudreCoup(fin!.coup, 1, auMax).degats).toEqual({ amount: 64, damage_type: "slashing" });
    expect(epines.zone.wall?.blocks_sight).toBe(true);
  });

  it("Mur de glace : repousse, bloque, et 10d6 froid à l'apparition (+2d6 par niveau)", () => {
    const glace = poser(lancer("wall-of-ice", 7), { x: 10, y: 10 });
    expect(poussesHorsDuMur(glace, [{ id: "ogre", pos: { x: 5, y: 10.1 } }])).toHaveLength(1);
    const [coup] = coupsALApparition({ zone: glace, creatures: [{ ...ogre, pos: { x: 5, y: 10.1 } }], campDe: camp });
    expect(resoudreCoup(coup!.coup, 1, auMax).degats).toEqual({ amount: 72, damage_type: "cold" });
    expect(murQuiBloqueLePas([glace], { x: 5, y: 6 }, { x: 5, y: 14 })).not.toBeNull();
  });
});

describe("V4-179 — briser un mur (esquisse A : des pans qu'on vise)", () => {
  const pierre = poser(lancer("wall-of-stone", 5), { x: 10, y: 10 });

  it("le Mur de pierre a dix pans de 3 m ; un point se rattache au pan le plus proche", () => {
    expect(nombreDePans(pierre)).toBe(10);
    // Le mur va de x = -5 à x = 25 (angle 0) : le premier pan couvre -5..-2.
    expect(panDuPoint(pierre, { x: -4, y: 10 })).toBe(0);
    expect(panDuPoint(pierre, { x: 9, y: 12 })).toBe(4);
    expect(panDuPoint(pierre, { x: 40, y: 10 })).toBe(9);
    expect(milieuDuPan(pierre, 4)).toEqual({ x: 8.5, y: 10 });
    const globe = poser(lancer("wall-of-ice", 6, "ring"), { x: 0, y: 0 });
    expect(nombreDePans(globe)).toBe(7);
    expect(panDuPoint(globe, milieuDuPan(globe, 6))).toBe(6);
  });

  it("frapper un pan : immunités et vulnérabilités, la marque sur l'objet du sort, la brèche à 0 PV", () => {
    const glace = poser(lancer("wall-of-ice", 6), { x: 10, y: 10 });
    const feu = frapperUnPan(glace.zone, [], 2, { degats: [{ type: "fire", montant: 10 }, { type: "cold", montant: 50 }] });
    expect(feu).toEqual({ conditions: ["pan:2:20"], subis: 20, restants: 10, cede: false });
    const encore = frapperUnPan(glace.zone, feu.conditions, 2, { degats: [{ type: "bludgeoning", montant: 25 }] });
    expect(encore).toMatchObject({ conditions: ["pan:2:30"], subis: 10, restants: 0, cede: true });
    expect(degatsDesPans(encore.conditions).get(2)).toBe(30);
    expect(brechesDuMur(glace.zone, encore.conditions)).toEqual([2]);
    expect(frapperUnPan(pierre.zone, ["autre"], 0, { ouvrir: true })).toMatchObject({ conditions: ["autre", "pan:0:180"], cede: true });
  });

  it("par la brèche, le pas et la vue passent ; à côté, non", () => {
    const breche = { ...pierre, breches: [4] };
    // Le pan 4 couvre x = 7..10.
    expect(murQuiBloqueLePas([breche], { x: 8.5, y: 7 }, { x: 8.5, y: 13 })).toBeNull();
    expect(murQuiBloqueLePas([breche], { x: 5, y: 7 }, { x: 5, y: 13 })).not.toBeNull();
    expect(dansLeMur(breche, { x: 8.5, y: 10 })).toBe(false);
    expect(dansLeMur(breche, { x: 5, y: 10 })).toBe(true);
    expect(abriDesMurs([breche], { x: 8.5, y: 7 }, { x: 8.5, y: 13 })).toBeNull();
    expect(canSee({ id: "a", pos: { x: 8.5, y: 7 }, conditions: [], senses: {} }, { id: "b", pos: { x: 8.5, y: 13 }, conditions: [], senses: {} }, { ambient: "bright", sources: [], planned: true, zones: [breche] })).toBe("clear");
  });
});

describe("V4-181 — les derniers détails des murs", () => {
  it("Mur d'épines : chaque mètre dans la haie en coûte quatre", () => {
    const epines = poser(lancer("wall-of-thorns", 6), { x: 10, y: 10 });
    // Traverser la haie (1,5 m d'épaisseur) de y = 8 à y = 12 : 4 m, dont environ 1 à 1,5 m dans la haie (tronçons de 0,5 m).
    const cout = coutDuPas([epines], { x: 5, y: 8 }, { x: 5, y: 12 });
    expect(cout).toBeGreaterThanOrEqual(3 + 1 * 4);
    expect(cout).toBeLessThanOrEqual(2.5 + 1.5 * 4);
    expect(coutDuPas([epines], { x: 5, y: 2 }, { x: 5, y: 6 })).toBe(4);
  });

  it("Mur de glace : la nappe d'air glacial d'un pan brisé frappe qui y entre (Constitution, 5d6 froid)", () => {
    const glace = { ...poser(lancer("wall-of-ice", 6), { x: 10, y: 10 }), breches: [4] };
    // Le pan 4 couvre x = 7..10 (le mur va de -5 à 25).
    const dus = coupsALEntree({ zones: [glace], creature: ogre, avant: { x: 8.5, y: 7 }, apres: { x: 8.5, y: 13 }, campDe: camp, dejaFrappe: jamais });
    expect(dus).toHaveLength(1);
    expect(dus[0]!.coup.save).toMatchObject({ ability: "con", dc: 16, half_on_success: true });
    expect(resoudreCoup(dus[0]!.coup, 1, auMax).degats).toEqual({ amount: 30, damage_type: "cold" });
    // À côté, le mur tient : on n'y entre pas, rien.
    expect(coupsALEntree({ zones: [glace], creature: ogre, avant: { x: 5, y: 7 }, apres: { x: 5, y: 9 }, campDe: camp, dejaFrappe: jamais })).toEqual([]);
  });
  it("Mur de vent : Force 4d8 contondants à l'apparition, et un projectile tiré à travers rate", () => {
    const vent = poser(lancer("wind-wall", 3), { x: 10, y: 10 });
    const dus = coupsALApparition({ zone: vent, creatures: [{ ...ogre, pos: { x: 8, y: 10 } }], campDe: camp });
    expect(dus).toHaveLength(1);
    expect(dus[0]!.coup.save).toMatchObject({ ability: "str", dc: 16, half_on_success: true });
    expect(resoudreCoup(dus[0]!.coup, 1, auMax).degats).toEqual({ amount: 32, damage_type: "bludgeoning" });
    // Le vent ne bloque ni le pas ni la vue, mais dévie ce qui le traverse.
    expect(vent.zone.wall?.blocks_movement).toBeUndefined();
    expect(murQuiDevie([vent], { x: 10, y: 5 }, { x: 10, y: 15 })).toBe(vent);
    expect(murQuiDevie([vent], { x: 10, y: 5 }, { x: 12, y: 8 })).toBeNull();
    expect(murEntre([vent], { x: 10, y: 5 }, { x: 10, y: 15 })).toBeNull();
    expect(estUnProjectile({ proprietes: ["ammunition", "two-handed"] })).toBe(true);
    expect(estUnProjectile({ texte: "Arc long. Attaque à distance" })).toBe(true);
    expect(estUnProjectile({ texte: "Longbow" })).toBe(true);
    expect(estUnProjectile({ texte: "Rock. Ranged Attack" })).toBe(false);
  });
  it("Mur prismatique : le traverser, c'est sept sauvegardes de Dextérité ; le lanceur passe sans risque", () => {
    const prisme = poser(lancer("prismatic-wall", 9), { x: 10, y: 10 });
    const dus = coupsALEntree({ zones: [prisme], creature: ogre, avant: { x: 10, y: 8 }, apres: { x: 10, y: 12 }, campDe: camp, dejaFrappe: jamais });
    expect(dus).toHaveLength(7);
    expect(dus.every((d) => d.coup.save?.ability === "dex")).toBe(true);
    expect(dus.slice(0, 5).map((d) => resoudreCoup(d.coup, 1, auMax).degats?.damage_type)).toEqual(["fire", "acid", "lightning", "poison", "cold"]);
    expect(resoudreCoup(dus[0]!.coup, 1, auMax).degats?.amount).toBe(72);
    expect(dus.slice(5).map((d) => d.coup.conditions)).toEqual([["restrained"], ["blinded"]]);
    expect(coupsALEntree({ zones: [prisme], creature: { id: MAGE, team: "allies" }, avant: { x: 10, y: 8 }, apres: { x: 10, y: 12 }, campDe: camp, dejaFrappe: jamais })).toEqual([]);
    expect(murQuiDevie([prisme], { x: 10, y: 5 }, { x: 10, y: 15 })).toBe(prisme);
  });
  it("Le lanceur choisit le côté de la poussée ; en solo, ses adversaires loin de lui, ses alliés de son côté", () => {
    const pierre = poser(lancer("wall-of-stone", 5), { x: 10, y: 10 });
    const [a] = poussesHorsDuMur(pierre, [{ id: "a", pos: { x: 5, y: 10.1 }, retourne: true }]);
    expect(a!.point.y).toBeLessThan(10);
    const retournes = retournesParLeLanceur(pierre, { x: 5, y: 4 }, [
      { id: "loin", pos: { x: 5, y: 10.1 }, allie: false },
      { id: "pres", pos: { x: 6, y: 9.9 }, allie: false },
      { id: "ami", pos: { x: 7, y: 10.1 }, allie: true },
      { id: "dehors", pos: { x: 7, y: 2 }, allie: false },
    ]);
    expect(retournes.sort()).toEqual(["ami", "pres"]);
    const globe = poser(lancer("wall-of-force", 5, "globe"), { x: 0, y: 0 });
    const [g] = poussesHorsDuMur(globe, [{ id: "in", pos: { x: 2.6, y: 0 }, retourne: true }]);
    expect(g!.point.x).toBeGreaterThan(3);
  });
});

describe("V4-181 — les restes du Mur prismatique", () => {
  const prisme = () => poser(lancer("prismatic-wall", 9), { x: 10, y: 10 });

  it("à 6 m ou moins, qui voit le mur fait une sauvegarde de Constitution ou est Aveuglé 1 minute ; Aveuglé, rien", () => {
    const z = prisme();
    expect(presDuMur(z, { x: 10, y: 15.5 }, 6)).toBe(true);
    expect(presDuMur(z, { x: 10, y: 17 }, 6)).toBe(false);
    const debut = coupsDuMoment({ zones: [z], creature: { ...ogre, pos: { x: 10, y: 14 } }, moment: "turn_start", campDe: camp, dejaFrappe: jamais });
    expect(debut).toHaveLength(1);
    expect(debut[0]!.coup).toMatchObject({ save: { ability: "con", dc: 16 }, conditions: ["blinded"], hold: { rounds: 10 } });
    expect(coupsDuMoment({ zones: [z], creature: { ...ogre, etats: ["blinded"], pos: { x: 10, y: 14 } }, moment: "turn_start", campDe: camp, dejaFrappe: jamais })).toEqual([]);
    // S'approcher de loin : l'aveuglement, à l'entrée dans les 6 m.
    const approche = coupsALEntree({ zones: [z], creature: ogre, avant: { x: 10, y: 20 }, apres: { x: 10, y: 15 }, campDe: camp, dejaFrappe: jamais });
    expect(approche.map((d) => d.coup.conditions)).toEqual([["blinded"]]);
  });

  it("indigo : trois réussites libèrent, trois échecs pétrifient ; violette : au début du tour du lanceur, ratée, exil", () => {
    const z = prisme();
    const indigo = z.zone.hits!.find((h) => h.conditions?.includes("restrained"))!;
    expect(indigo.hold?.repeat_save).toMatchObject({ ability: "con", dc: 16, needed: 3, on_fail_limit: ["petrified"] });
    const rs = { ability: "con" as const, dc: 16, tally: { needed: 3, passed: 0, failed: 0, on_fail_limit: ["petrified"] } };
    const un = apresLeJetRepete(rs, false);
    expect(un.fin).toBeNull();
    const deux = apresLeJetRepete(un.repeatSave, true);
    const trois = apresLeJetRepete(apresLeJetRepete(deux.repeatSave, false).repeatSave, false);
    expect(trois).toMatchObject({ fin: "failed", poser: ["petrified"], quitteLePlan: false });
    expect(apresLeJetRepete({ ability: "wis", dc: 16 }, true).fin).toBe("passed");
    const violette = z.zone.hits!.find((h) => h.conditions?.includes("blinded") && h.where === undefined)!;
    expect(violette.hold?.repeat_save).toMatchObject({ ability: "wis", on: "source_turn_start", leaves_plan: true });
    expect(apresLeJetRepete({ ability: "wis", dc: 16, on: "source_turn_start", tally: { needed: 1, passed: 0, failed: 0, leaves_plan: true } }, false)).toMatchObject({ fin: "failed", quitteLePlan: true });
    const tenu = { bearer: "participant:ogre", source: MAGE, repeatSave: { ability: "wis" as const, dc: 16, on: "source_turn_start" as const } } as ActiveDurableEffect;
    expect(effectsDueForRepeatSave([tenu], MAGE, "source_turn_start")).toHaveLength(1);
    expect(effectsDueForRepeatSave([tenu], "participant:ogre", "turn_end")).toHaveLength(0);
  });

  it("les sorts ne le traversent pas ; posé sur une créature, il est marqué pour prendre fin", () => {
    const z = prisme();
    expect(murQuiArreteLesSorts([z], { x: 10, y: 5 }, { x: 10, y: 15 })).toBe(z);
    expect(abriDesMurs([z], { x: 10, y: 5 }, { x: 10, y: 15 })).toBeNull();
    expect(abriDesMurs([z], { x: 10, y: 5 }, { x: 10, y: 15 }, { sort: true })).toEqual({ label: "Mur prismatique", bonus: null });
    expect(z.zone.wall?.fails_if_occupied).toBe(true);
  });
});

describe("V4-181 (esquisse A) — les couches du Mur prismatique se détruisent une à une", () => {
  /** Le mur relu avec les marques de couches de son objet de sort. */
  const prismeAvec = (conds: string[]) => {
    const effets = lancer("prismatic-wall", 9).map((e, i) => effectFromRow({ id: `row-${i}`, ...effectToRow(e, e.instanceId) }, MAGE)!);
    return zonesPosees(effets, () => ({ x: 10, y: 10 }), undefined, (e) => couchesTombees(e.zone.wall!, conds))[0]!;
  };

  it("sept couches dans l'ordre, CA 10 ; la rouge est dessus", () => {
    const z = prismeAvec([]);
    expect(z.zone.wall?.layers?.map((c) => c.id)).toEqual(["rouge", "orange", "jaune", "verte", "bleue", "indigo", "violette"]);
    expect(z.zone.wall?.layers_ac).toBe(10);
    expect(coucheDuDessus(z.zone.wall!, [])).toBe(0);
    expect(coupsActifs(z)).toHaveLength(8);
  });

  it("seuls les dégâts du bon type comptent : 25 de froid font tomber la rouge, qui n'arrête plus les flèches", () => {
    const wall = prismeAvec([]).zone.wall!;
    const feu = frapperUneCouche(wall, [], 0, { degats: [{ type: "fire", montant: 40 }] });
    expect(feu).toMatchObject({ subis: 0, restants: 25, cede: false });
    const froid = frapperUneCouche(wall, ["couche:rouge:10"], 0, { degats: [{ type: "cold", montant: 15 }] });
    expect(froid).toMatchObject({ subis: 15, restants: 0, cede: true, murTombe: false });
    expect(froid.conditions).toContain("couche:rouge:25");
    const z = prismeAvec(froid.conditions);
    expect(z.couchesTombees).toEqual(["rouge"]);
    expect(coucheDuDessus(z.zone.wall!, z.couchesTombees!)).toBe(1);
    expect(coupsActifs(z)).toHaveLength(7);
    expect(coupsActifs(z).some((h) => h.damage?.damage_type === "fire")).toBe(false);
    expect(murQuiDevie([z], { x: 10, y: 5 }, { x: 10, y: 15 })).toBeNull();
    // L'indigo tient encore : les sorts sont toujours arrêtés.
    expect(murQuiArreteLesSorts([z], { x: 10, y: 5 }, { x: 10, y: 15 })).toBe(z);
  });

  it("son sort défait une couche d'un coup ; l'indigo tombée, les sorts passent, sauf une attaque magique si l'orange tient", () => {
    const wall = prismeAvec([]).zone.wall!;
    const sansIndigo = ["couche:rouge:x", "couche:jaune:x", "couche:verte:x", "couche:bleue:x", "couche:indigo:x"];
    const z = prismeAvec(sansIndigo);
    expect(murQuiArreteLesSorts([z], { x: 10, y: 5 }, { x: 10, y: 15 })).toBeNull();
    expect(murQuiArreteLesSorts([z], { x: 10, y: 5 }, { x: 10, y: 15 }, true)).toBe(z);
    const orange = frapperUneCouche(wall, sansIndigo, 1, { ouvrir: true });
    expect(orange).toMatchObject({ cede: true, murTombe: false });
    const derniere = frapperUneCouche(wall, orange.conditions, 6, { ouvrir: true });
    expect(derniere.murTombe).toBe(true);
  });
});

describe("V4-181 (esquisse A) — le Mur de vent posé à coudes, jusqu'à 15 m", () => {
  const vent = () => poser(lancer("wind-wall", 3), { x: 0, y: 0 });

  it("les touches font des coudes ; la longueur est coupée à 15 m ; l'objet du sort va à mi-longueur", () => {
    const z = vent();
    expect(z.zone.wall?.free_shape).toBe(true);
    // Un L : 6 m vers l'est, puis 6 m vers le sud, puis 10 m vers l'ouest (coupé à 3 m).
    const pose = murPoseParCoudes(z.zone.wall!, z.zone.area, [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }, { x: -4, y: 6 }])!;
    expect(pose.wall.size).toBe(15);
    expect(pose.centre).toEqual({ x: 6, y: 1.5 });
    const absolus = pose.wall.trace!.map((p) => ({ x: p.x + pose.centre.x, y: p.y + pose.centre.y }));
    expect(absolus).toEqual([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }, { x: 3, y: 6 }]);
    expect(longueurDuTrace(absolus)).toBe(15);
    expect(murPoseParCoudes(z.zone.wall!, z.zone.area, [{ x: 1, y: 1 }, { x: 1, y: 1 }])).toBeNull();
  });

  it("chaque tronçon compte : dedans, traversé, et la flèche déviée derrière le coude", () => {
    const z = vent();
    const pose = murPoseParCoudes(z.zone.wall!, z.zone.area, [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }])!;
    const coude: ZonePosee = { ...z, centre: pose.centre, zone: { ...z.zone, wall: pose.wall } };
    expect(dansLeMur(coude, { x: 6, y: 4 })).toBe(true);
    expect(dansLeMur(coude, { x: 3, y: 3 })).toBe(false);
    // Tirer d'est en ouest à travers le second tronçon (x = 6) : dévié ; le long, sans croiser : non.
    expect(murQuiDevie([coude], { x: 10, y: 3 }, { x: 3, y: 3 })).toBe(coude);
    expect(murQuiDevie([coude], { x: 3, y: 3 }, { x: 3, y: 5 })).toBeNull();
    // Deux touches refont un mur droit : le tracé à coudes ne tient plus.
    expect(murPoseParDeuxPoints(pose.wall, z.zone.area, { x: 0, y: 0 }, { x: 5, y: 0 }).wall.trace).toBeUndefined();
  });
});

describe("V4-181 — les derniers écarts du Mur prismatique : sa lumière, les tirs magiques", () => {
  const prismeAvec = (conds: string[]) => {
    const effets = lancer("prismatic-wall", 9).map((e, i) => effectFromRow({ id: `row-${i}`, ...effectToRow(e, e.instanceId) }, MAGE)!);
    return zonesPosees(effets, () => ({ x: 10, y: 10 }), undefined, (e) => couchesTombees(e.zone.wall!, conds))[0]!;
  };

  it("lumière vive à 30 m de son tracé, faible 30 m de plus, rien au-delà ; dans le noir, l'ogre près du mur se voit", () => {
    const z = prismeAvec([]);
    expect(lumiereDesZones([z], { x: 10, y: 35 })).toBe("bright");
    expect(lumiereDesZones([z], { x: 10, y: 60 })).toBe("dim");
    expect(lumiereDesZones([z], { x: 10, y: 80 })).toBeNull();
    expect(lightAt({ x: 10, y: 60 }, { ambient: "dark", sources: [], zones: [z] })).toBe("dim");
    const monde: PerceptionWorld = { ambient: "dark", sources: [], planned: true, zones: [z] };
    const humain: Perceiver = { id: "h", pos: { x: 10, y: 25 }, conditions: [], senses: {} };
    expect(canSee(humain, { id: "ogre", pos: { x: 12, y: 30 }, conditions: [], senses: {} }, monde)).toBe("clear");
  });

  it("un tir non magique s'arrête sur la rouge, un tir magique sur l'orange ; le Mur de vent laisse passer la flèche magique", () => {
    const z = prismeAvec([]);
    const de = { x: 10, y: 5 };
    const vers = { x: 10, y: 15 };
    expect(murQuiDevie([z], de, vers, { projectile: false, magique: false })).toBe(z);
    expect(murQuiDevie([z], de, vers, { projectile: true, magique: true })).toBe(z);
    const sansRouge = prismeAvec(["couche:rouge:x"]);
    expect(murQuiDevie([sansRouge], de, vers, { projectile: true, magique: false })).toBeNull();
    expect(murQuiDevie([sansRouge], de, vers, { projectile: true, magique: true })).toBe(sansRouge);
    const sansOrange = prismeAvec(["couche:rouge:x", "couche:orange:x"]);
    expect(murQuiDevie([sansOrange], de, vers, { projectile: true, magique: true })).toBeNull();
    const vent = poser(lancer("wind-wall", 3), { x: 10, y: 10 });
    expect(murQuiDevie([vent], de, vers, { projectile: true, magique: true })).toBeNull();
    expect(murQuiDevie([vent], de, vers, { projectile: false, magique: false })).toBeNull();
  });

  it("une arme est magique quand un modificateur « avec cette arme » vient d'elle (Arme +1, Arme sacrée)", () => {
    const mod = (source: string) => ({ target: "attack.weapon", op: "add" as const, value: 1, source, label: "Arme +1", when: { this_item: true } });
    const fiche = { rollModifiers: [mod("item:arc")] } as unknown as Parameters<typeof armeMagique>[0];
    expect(armeMagique(fiche, "arc")).toBe(true);
    expect(armeMagique(fiche, "arbalete")).toBe(false);
  });
});

describe("V4-181 — les gaz : le Mur de vent les tient à distance", () => {
  /** Toutes les zones relues ensemble, chacune posée à son centre. */
  const ensemble = (poses: [ActiveDurableEffect[], Point][]) => {
    const relus = poses.flatMap(([effets, centre], j) => effets.map((e, i) => ({ e: effectFromRow({ id: `row-${j}-${i}`, ...effectToRow(e, e.instanceId) }, MAGE)!, centre })));
    return zonesPosees(relus.map((r) => r.e), (e) => relus.find((r) => r.e.instanceId === e.instanceId)!.centre);
  };

  it("la Nappe de brouillard est un gaz à Visibilité nulle ; là où souffle le Mur de vent, elle n'est plus", () => {
    const seule = ensemble([[lancer("fog-cloud", 1), { x: 10, y: 10 }]]);
    expect(seule[0]!.zone.scene).toMatchObject({ obscured: "heavy", gas: true });
    expect(sceneSurLaVue(seule, { x: 10, y: 0 }, { x: 10, y: 10 }).obscured).toBe("heavy");
    const avecVent = ensemble([
      [lancer("fog-cloud", 1), { x: 10, y: 10 }],
      [lancer("wind-wall", 3), { x: 10, y: 10 }],
    ]);
    const brouillard = avecVent.find((z) => z.zone.scene?.gas)!;
    expect(brouillard.chasseePar).toHaveLength(1);
    // Dans l'épaisseur du mur (y = 10) : plus de brouillard ; à 3 m de lui, toujours.
    expect(dansLaZone(brouillard, { x: 10, y: 10 })).toBe(false);
    expect(dansLaZone(brouillard, { x: 10, y: 13 })).toBe(true);
  });

  it("Nuage nauséabond : au début du tour, Constitution ou Empoisonné jusqu'à la fin du tour, sans action ni action Bonus", () => {
    const [z] = ensemble([[lancer("stinking-cloud", 3), { x: 10, y: 10 }]]);
    expect(z!.zone.hits![0]).toMatchObject({ when: ["turn_start"], save: { ability: "con", dc: 16 }, conditions: ["poisoned"], hold: { until_turn_end: true, restrictions: ["no_action", "no_bonus_action"] } });
  });

  it("Brume mortelle : 5d8 poison au niveau 5, un d8 de plus par niveau", () => {
    const au7 = ensemble([[lancer("cloudkill", 7), { x: 10, y: 10 }]])[0]!;
    const coup = au7.zone.hits![0]!;
    expect(coup.when).toEqual(["appear", "enter", "turn_end"]);
    expect(resoudreCoup(coup, 0, auMax).degats).toEqual({ amount: 56, damage_type: "poison" });
  });
});

describe("V4-181 — le Mur de vent arrête les petits volants et la forme gazeuse", () => {
  const vent = () => {
    const relus = lancer("wind-wall", 3).map((e) => effectFromRow({ id: `row-${e.instanceId}`, ...effectToRow(e, e.instanceId) }, MAGE)!);
    return zonesPosees(relus, () => ({ x: 10, y: 10 }));
  };
  const de = { x: 10, y: 8 };
  const vers = { x: 10, y: 12 };

  it("qui marche le traverse ; une créature Moyenne en vol aussi", () => {
    expect(murQuiBloqueLePas(vent(), de, vers)).toBeNull();
    expect(murQuiBloqueLePas(vent(), de, vers, { vole: false, taille: "tiny", etats: [] })).toBeNull();
    expect(murQuiBloqueLePas(vent(), de, vers, { vole: true, taille: "medium", etats: [] })).toBeNull();
  });

  it("une créature P ou TP qui vole ce pas-ci est arrêtée, avant le mur", () => {
    expect(murQuiBloqueLePas(vent(), de, vers, { vole: true, taille: "small" })?.label).toBe("Mur de vent");
    expect(murQuiBloqueLePas(vent(), de, vers, { vole: true, taille: "tiny" })).not.toBeNull();
    const arret = arretAvantLeMur(vent(), de, vers, { vole: true, taille: "tiny" })!;
    expect(arret.point.y).toBeLessThan(10);
  });

  it("sous Forme gazeuse, on ne le traverse pas, en vol ou non", () => {
    expect(murQuiBloqueLePas(vent(), de, vers, { etats: [MARQUE_FORME_GAZEUSE] })).not.toBeNull();
  });

  it("la Forme gazeuse pose son état, ses défenses, son vol de 3 m, et prend fin à 0 PV", () => {
    const [e] = lancer("gaseous-form", 3);
    expect(e!.conditions).toEqual([MARQUE_FORME_GAZEUSE]);
    expect(e!.modifiers).toEqual(expect.arrayContaining([{ target: "resist.slashing", op: "set", value: 1 }, { target: "immune_condition.prone", op: "set", value: 1 }, { target: "speed.fly", op: "set", value: 10 }]));
    expect(e!.restrictions).toEqual(["no_speech", "no_spellcasting", "no_attack"]);
    expect(e!.endsOn).toEqual(expect.arrayContaining([{ event: "drops_to_zero", subject: "bearer" }]));
  });
});

describe("V4-181 — les nuages : taille selon l'emplacement, apparition, dérive", () => {
  it("la Nappe de brouillard grandit de 6 m de rayon par niveau au-delà du 1er", () => {
    expect(lancer("fog-cloud", 1)[0]!.zone!.area.size).toBe(6);
    expect(lancer("fog-cloud", 3)[0]!.zone!.area.size).toBe(18);
  });

  it("la Brume mortelle frappe aussi à son apparition, et s'éloigne de 3 m de son lanceur au début de ses tours", () => {
    const z = lancer("cloudkill", 5)[0]!.zone!;
    expect(z.hits![0]!.when).toEqual(["appear", "enter", "turn_end"]);
    expect(z.drift).toEqual({ metres: 3, away_from: "source" });
    expect(pointDeDerive({ x: 10, y: 10 }, { x: 4, y: 10 }, 3)).toEqual({ x: 13, y: 10 });
    expect(pointDeDerive({ x: 10, y: 10 }, { x: 10, y: 10 }, 3)).toBeNull();
  });
});

describe("V4-181 (esquisse A) — la Bourrasque : une ligne dirigée depuis le lanceur", () => {
  const ensemble = (poses: [ActiveDurableEffect[], Point][]) => {
    const relus = poses.flatMap(([effets, centre], j) => effets.map((e, i) => ({ e: effectFromRow({ id: `row-${j}-${i}`, ...effectToRow(e, e.instanceId) }, MAGE)!, centre })));
    return zonesPosees(relus.map((r) => r.e), (e) => relus.find((r) => r.e.instanceId === e.instanceId)!.centre);
  };
  const dirige = (effets: ActiveDurableEffect[], angle: number) => effets.map((e) => ({ ...e, zone: { ...e.zone!, aim: angle } }));

  it("non dirigée, elle n'est nulle part ; dirigée vers +x, elle couvre 18 m sur 3 m devant le lanceur", () => {
    const [nulle] = ensemble([[lancer("gust-of-wind", 2), { x: 0, y: 10 }]]);
    expect(dansLaZone(nulle!, { x: 5, y: 10 })).toBe(false);
    const [vent] = ensemble([[dirige(lancer("gust-of-wind", 2), 0), { x: 0, y: 10 }]]);
    expect(dansLaZone(vent!, { x: 5, y: 10 })).toBe(true);
    expect(dansLaZone(vent!, { x: 5, y: 11.4 })).toBe(true);
    expect(dansLaZone(vent!, { x: 5, y: 12 })).toBe(false);
    expect(dansLaZone(vent!, { x: 19, y: 10 })).toBe(false);
    expect(angleVers({ x: 0, y: 10 }, { x: 0, y: 20 })).toBe(90);
  });

  it("repousse de 4,50 m le long de la ligne ; avancer vers le lanceur coûte le double, s'en éloigner non", () => {
    const [vent] = ensemble([[dirige(lancer("gust-of-wind", 2), 0), { x: 0, y: 10 }]]);
    expect(vent!.zone.hits![0]).toMatchObject({ when: ["appear", "turn_end"], save: { ability: "str", dc: 16 }, push: { metres: 4.5 } });
    expect(repousseeLeLongDeLaLigne(vent!, { x: 6, y: 10 }, 4.5)).toEqual({ x: 10.5, y: 10 });
    expect(coutDuPas([vent!], { x: 9, y: 10 }, { x: 6, y: 10 })).toBe(6);
    expect(coutDuPas([vent!], { x: 6, y: 10 }, { x: 9, y: 10 })).toBe(3);
  });

  it("souffle les chandelles dans la ligne, pas la lanterne ni la chandelle hors de la ligne", () => {
    const [vent] = ensemble([[dirige(lancer("gust-of-wind", 2), 0), { x: 0, y: 10 }]]);
    const meubles = [
      { id: "chandelle-1", x: 5.75, y: 9.75, w: 0.5, d: 0.5, light: { bright: 1.5, dim: 1.5, open: true } },
      { id: "lanterne-1", x: 7.75, y: 9.75, w: 0.5, d: 0.5, light: { bright: 3, dim: 3 } },
      { id: "chandelle-2", x: 5.75, y: 14, w: 0.5, d: 0.5, light: { bright: 1.5, dim: 1.5, open: true } },
    ];
    expect(flammesSoufflees(meubles, vent!).map((f) => f.id)).toEqual(["chandelle-1"]);
    const [nulle] = ensemble([[lancer("gust-of-wind", 2), { x: 0, y: 10 }]]);
    expect(flammesSoufflees(meubles, nulle!)).toEqual([]);
  });

  it("un PNJ qui va vers le lanceur a le vent contre lui ; celui qui s'en éloigne, non", () => {
    const [vent] = ensemble([[dirige(lancer("gust-of-wind", 2), 0), { x: 0, y: 10 }]]);
    expect(ventsContraires([vent!], { x: 12, y: 10 }, { x: 0, y: 10 })).toHaveLength(1);
    expect(ventsContraires([vent!], { x: 12, y: 10 }, { x: 20, y: 10 })).toHaveLength(0);
  });

  it("disperse la Brume mortelle qu'elle touche, pas celle qu'elle manque", () => {
    const zones = ensemble([
      [dirige(lancer("gust-of-wind", 2), 0), { x: 0, y: 10 }],
      [lancer("cloudkill", 5), { x: 20, y: 10 }],
      [lancer("fog-cloud", 1), { x: 10, y: 40 }],
    ]);
    const vent = zones.find((z) => z.zone.aimed)!;
    expect(gazDisperses(zones, vent).map((z) => z.label)).toEqual(["Brume mortelle"]);
  });
});

describe("V4-186 — le Mur d'épines dans le pas en solo", () => {
  const epines = poser(lancer("wall-of-thorns", 6), { x: 10, y: 10 });

  it("le facteur des zones vaut 4 dans la haie, 1 dehors", () => {
    expect(facteurDesZonesEn([epines], { x: 5, y: 10 })).toBe(4);
    expect(facteurDesZonesEn([epines], { x: 5, y: 5 })).toBe(1);
  });

  it("le mur ralentit tout le monde, son lanceur compris ; le terrain difficile d'une zone, seulement ceux qu'elle touche", () => {
    expect(zonesDuPas([epines], { id: MAGE, team: "allies" }, camp)).toHaveLength(1);
    const boue = { ...epines, zone: { ...epines.zone, wall: undefined, affects: "enemies" as const } };
    expect(zonesDuPas([boue], { id: "allie", team: "allies" }, camp)).toHaveLength(0);
    expect(zonesDuPas([boue], ogre, camp)).toHaveLength(1);
  });

  it("traverser la haie sur le plan coûte quatre mètres par mètre", () => {
    const salle: SpacePlan = { width: 12, depth: 20, exits: [], furniture: [], unplaced: [] };
    const terrain = terrainPourLePas({ allure: { mode: "marche", aTerre: false, traine: false, vitesses: {} }, soi: "medium", autres: [], lieuDifficile: false, facteurDesZones: (pt) => facteurDesZonesEn([epines], pt) });
    const pas = stepToward(salle, { pj: { x: 5, y: 7 } }, "pj", { x: 5, y: 13 }, 30, terrain)!;
    expect(pas.reached).toBe(true);
    // 6 m de trajet, dont environ 1 à 1,5 m dans la haie : chaque mètre de haie en coûte quatre.
    expect(pas.metres).toBeGreaterThanOrEqual(5 + 1 * 4);
    expect(pas.metres).toBeLessThanOrEqual(4.5 + 1.5 * 4);
    // Avec 9 m, il ne passe pas : il reste dans la haie ou devant.
    expect(stepToward(salle, { pj: { x: 5, y: 7 } }, "pj", { x: 5, y: 13 }, 9, terrain)!.reached).toBe(false);
  });
});
