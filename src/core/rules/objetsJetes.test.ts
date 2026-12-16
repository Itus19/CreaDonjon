import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zItemPropertiesBlockData } from "../schemas/rule-blocks/blocks";
import { planActivation } from "./activation";
import { SeededRng } from "../dice/rng";
import type { TriggerContext } from "./triggers";
import { conditionLabel, expiredMasteryMarkers, vitesseRalentie } from "./weaponMastery";
import { armesAEnduire, EN_FEU, estFeuGregeois, extinctionDe, MARQUE_PIEDS_BLESSES, objetCommun, objetPoseNomme, ramassagesPossibles, estObjetJete, gesteDObjet, secoursDemande, MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE, OBJETS_JETES_OU_POSES } from "./objetsJetes";
import { DEPLACEMENT_DES_OBJETS_DE_SORT } from "./targeting";
import { FACTEUR_DU_PAS_PRUDENT, vaPrudemment } from "./deplacement";
import { coupQuiReferme, coupsALEntree, evitePrudemment, figerZone, liberationsPossibles, retensionsPossibles, zZoneFigee, type ZonePosee } from "./zones";

const OBJETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
/** V4-132 : les clés propres au SRD 5.1 (fiole, flasque, sac de 1000 billes) se lisent dans `objets-2014.json`. */
const OBJETS_2014 = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2014.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const bloc = (cle: string) => zActivationBlockData.parse((OBJETS[cle] ?? OBJETS_2014[cle])?.activation);

const acteur = (numbers: Record<string, number> = {}) => ({ hp: 10, maxHp: 10, conditions: [], features: [], numbers, effects: [] });
function ctx(): TriggerContext {
  return {
    actors: {
      pj: acteur({ "ability.dex": 3, proficiency: 2 }),
      gob: acteur({ "save.dex": 0 }),
    },
  } as unknown as TriggerContext;
}

function jouer(cle: string, activationId: string, cibles: string[], graine = 1) {
  return planActivation({
    block: bloc(cle),
    activationId,
    actorId: "pj",
    targetIds: cibles,
    ctx: ctx(),
    resources: [],
    used: {},
    budget: null,
    currentTurn: null,
    round: null,
    rng: new SeededRng(graine),
  });
}

describe("V4-132 — les six fiches jetées ou posées", () => {
  it("chaque fiche porte une activation valide qui consomme l'objet lui-même", () => {
    for (const cle of OBJETS_JETES_OU_POSES) {
      const b = bloc(cle);
      expect(b.activations.length, cle).toBeGreaterThan(0);
      // Chaque geste consomme l'objet, sauf celui qu'un effet posé accorde (Éteindre les flammes, accordé par « En feu »).
      for (const a of b.activations) {
        const accordee = b.durable_effects.some((d) => d.token?.grants === a.id);
        expect(accordee ? a.cost.consume_item : a.cost.consume_item?.key, `${cle}:${a.id}`).toBe(accordee ? undefined : cle);
      }
      expect(estObjetJete(b, cle), cle).toBe(true);
    }
  });

  it("la fiole d'acide : JS de Dextérité contre 8 + Dex + maîtrise, 2d6 d'acide sur un échec, l'objet consommé", () => {
    let rate = false;
    let reussi = false;
    for (let graine = 1; graine < 60 && !(rate && reussi); graine++) {
      const r = jouer("acid", "throw", ["gob"], graine);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.plan.consume).toEqual({ key: "acid", count: 1 });
      const js = r.plan.effects.find((e) => e.action === "saving_throw");
      expect(js && js.action === "saving_throw" ? js.dc : null).toBe(13);
      const degats = r.plan.effects.filter((e) => e.action === "deal_damage");
      if (js && js.action === "saving_throw" && js.passed) {
        reussi = true;
        expect(degats).toHaveLength(0);
      } else {
        rate = true;
        expect(degats).toHaveLength(1);
        const d = degats[0]!;
        if (d.action !== "deal_damage") return;
        expect(d.damage_type).toBe("acid");
        expect(d.amount).toBeGreaterThanOrEqual(2);
        expect(d.amount).toBeLessThanOrEqual(12);
      }
    }
    expect(rate && reussi).toBe(true);
  });

  it("la fiole se jette en remplaçant une attaque, à 6 m", () => {
    const a = bloc("acid").activations[0]!;
    expect(a.cost.action).toBe("attack");
    expect(a.targets.range?.value).toBe(6);
  });

  it("l'eau bénite ne vise qu'un Fiélon ou un Mort-vivant", () => {
    expect(bloc("holy-water").activations[0]!.targets.filter?.creature_types).toEqual(["fiend", "undead"]);
  });

  it("les chausse-trappes : un objet posé qui porte une zone de 1,5 m, JS de Dex DD 15, 1 dégât perforant et Vitesse 0", () => {
    const b = bloc("caltrops");
    const a = b.activations[0]!;
    expect(a.effects.some((e) => e.action === "summon" && e.creature === "caltrops")).toBe(true);
    const zone = b.durable_effects.find((d) => d.id === "caltrops")?.zone;
    expect(zone?.anchor).toBe("spell_object");
    expect(zone?.area.size).toBe(1.5);
    const coup = zone?.hits?.[0];
    expect(coup?.when).toEqual(["enter"]);
    expect(coup?.save?.ability).toBe("dex");
    expect(coup?.save?.dc).toEqual({ op: "num", value: 15 });
    expect(coup?.conditions).toEqual([MARQUE_IMMOBILISE]);
    expect(DEPLACEMENT_DES_OBJETS_DE_SORT.caltrops?.placement).toBe(1.5);
  });

  it("le piège à mâchoires retient jusqu'à ce qu'on s'en libère (Force (Athlétisme) DD 13)", () => {
    const coup = bloc("hunting-trap").durable_effects[0]?.zone?.hits?.[0];
    expect(coup?.conditions).toEqual([MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE]);
    expect(coup?.escape).toEqual({ ability: "str", skill: "athletics", dc: { op: "num", value: 13 }, fail_damage: { amount: { op: "num", value: 1 }, damage_type: "piercing" } });
  });

});

describe("V4-132 — les armes qu'un poison peut enduire à la table", () => {
  it("seules les armes tenues, perforantes ou tranchantes (à distance comprises)", () => {
    const sac = [
      { id: "masse", equipped: true, arme: { damageType: "bludgeoning" } },
      { id: "dague", equipped: true, arme: { damageType: "piercing" } },
      { id: "arc", equipped: true, arme: { damageType: "piercing" } },
      { id: "hache", equipped: false, arme: { damageType: "slashing" } },
      { id: "corde", equipped: true, arme: null },
    ];
    expect(armesAEnduire(sac).map((o) => o.id)).toEqual(["dague", "arc"]);
  });
});

describe("V4-132 — En feu, et s'éteindre", () => {
  it("le feu grégeois pose « En feu » (1d4 de feu au début de chaque tour), qui accorde « Éteindre les flammes » une fois", () => {
    const b = bloc("alchemists-fire");
    const feu = b.durable_effects.find((d) => d.id === EN_FEU)!;
    expect(feu.periodic).toEqual([{ when: "turn_start", kind: "damage", amount: { op: "dice", count: 1, faces: 4 }, damage_type: "fire" }]);
    expect(feu.token).toEqual({ uses: 1, grants: "extinguish" });
  });

  it("s'éteindre coûte une action, met À terre et ne consomme pas d'objet", () => {
    const b = bloc("alchemists-fire");
    const r = planActivation({ block: b, activationId: "extinguish", actorId: "pj", targetIds: [], ctx: ctx(), resources: [], used: {}, budget: null, currentTurn: null, round: null, rng: new SeededRng(1) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.consume).toBeUndefined();
    expect(r.plan.effects).toContainEqual({ action: "apply_condition", who: "pj", key: "prone" });
  });
});

describe("V4-132 — la marque « Vitesse 0 jusqu'au début de son prochain tour »", () => {
  it("met la Vitesse à 0, comme d'être pris au piège", () => {
    expect(vitesseRalentie(9, [MARQUE_IMMOBILISE])).toBe(0);
    expect(vitesseRalentie(9, [MARQUE_PRIS_AU_PIEGE])).toBe(0);
    expect(vitesseRalentie(9, [])).toBe(9);
  });

  it("tombe au début du tour de son porteur, pas avant ; le piège reste", () => {
    expect(expiredMasteryMarkers([MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE], { startingSource: "autre", endingSource: null, round: 2, bearer: "gob" })).toEqual([]);
    expect(expiredMasteryMarkers([MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE], { startingSource: "gob", endingSource: null, round: 2, bearer: "gob" })).toEqual([MARQUE_IMMOBILISE]);
  });

  it("se lit en français", () => {
    expect(conditionLabel(MARQUE_IMMOBILISE)).toBe("Vitesse 0");
    expect(conditionLabel(MARQUE_PRIS_AU_PIEGE)).toBe("Pris au piège");
  });
});

describe("V4-132 — le geste par la phrase (solo)", () => {
  const sac = [
    { key: "acid", nom: "Acide" },
    { key: "caltrops", nom: "Chausse-trappes (sac de 20)" },
    { key: "holy-water", nom: "Eau bénite" },
    { key: "alchemists-fire", nom: "Feu grégeois" },
    { key: "ball-bearings", nom: "Billes" },
    { key: "hunting-trap", nom: "Piège à mâchoires" },
  ];
  it("reconnaît le lancer et la pose ; l'enduit est aux afflictions (V4-94)", () => {
    expect(gesteDObjet("Je lance une fiole d'acide sur le gobelin", sac)).toEqual({ key: "acid", activationId: "throw" });
    expect(gesteDObjet("je jette mon feu grégeois sur le bandit", sac)).toEqual({ key: "alchemists-fire", activationId: "throw" });
    expect(gesteDObjet("J'asperge le zombie d'eau bénite", sac)).toEqual({ key: "holy-water", activationId: "throw" });
    expect(gesteDObjet("je répands mes chausse-trapes devant moi", sac)).toEqual({ key: "caltrops", activationId: "spread" });
    expect(gesteDObjet("je pose le piège à mâchoires", sac)).toEqual({ key: "hunting-trap", activationId: "set" });
    expect(gesteDObjet("j'éparpille les billes", sac)).toEqual({ key: "ball-bearings", activationId: "spill" });
    expect(gesteDObjet("j'enduis ma dague de poison", [...sac, { key: "poison-basic" }])).toBeNull();
  });

  it("ne joue rien pour un objet absent du sac ni pour une autre phrase", () => {
    expect(gesteDObjet("je lance une fiole d'acide", [{ key: "caltrops" }])).toBeNull();
    expect(gesteDObjet("je lance un sort de feu", sac)).toBeNull();
    expect(gesteDObjet("je regarde l'acide ronger la porte", sac)).toBeNull();
  });
});

describe("V4-132 — item_properties sans damage ni save", () => {
  it("une ancienne fiche se relit : ses champs disparus sont ignorés", () => {
    const lu = zItemPropertiesBlockData.safeParse({ weight: { value: 1, unit: "lb" }, damage: { formula: { op: "dice", count: 2, faces: 6 }, damage_type: "Acid" }, save: { ability: "dex", dc: "13" } });
    expect(lu.success).toBe(true);
    if (lu.success) expect("damage" in lu.data || "save" in lu.data).toBe(false);
  });
});

describe("V4-132 — se libérer du piège à mâchoires : le dégât d'un test raté", () => {
  it("le dégât du test raté est figé avec la zone et offert à la libération", () => {
    const zone = bloc("hunting-trap").durable_effects[0]!.zone!;
    const figee = figerZone(zone, {});
    expect(figee.hits?.[0]?.escape).toEqual({ ability: "str", skill: "athletics", dc: 13, fail_damage: { amount: { op: "num", value: 1 }, damage_type: "piercing" } });
    const posee = { instanceId: "z1", label: "Piège à mâchoires", ruleKey: "hunting-trap", source: "pj", bearer: "pj", zone: figee, centre: { x: 0, y: 0 } } as unknown as ZonePosee;
    const [lib] = liberationsPossibles([posee], { pos: { x: 0, y: 0 }, conditions: [MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE] });
    expect(lib?.failDamage).toEqual({ amount: { op: "num", value: 1 }, damage_type: "piercing" });
    expect(lib?.conditions).toEqual([MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE]);
  });
});

describe("V4-132 — le piège à mâchoires ne se referme qu'une fois", () => {
  const figee = () => figerZone(bloc("hunting-trap").durable_effects[0]!.zone!, {});
  const posee = (zone: ReturnType<typeof figee>) => ({ instanceId: "z1", label: "Piège à mâchoires", ruleKey: "hunting-trap", source: "pj", bearer: "pj", zone, centre: { x: 0, y: 0 } }) as unknown as ZonePosee;
  const entrer = (z: ZonePosee) =>
    coupsALEntree({ zones: [z], creature: { id: "participant:loup", team: "pnj" }, avant: { x: 4, y: 0 }, apres: { x: 0, y: 0 }, campDe: () => "pnj", dejaFrappe: () => false });

  it("le coup du piège le referme : raté, oui ; réussi, non", () => {
    const coup = figee().hits![0]!;
    expect(coup.springs).toBe(true);
    expect(coupQuiReferme(coup, { reussie: false })).toBe(true);
    expect(coupQuiReferme(coup, { reussie: true })).toBe(false);
  });

  it("armé, il prend qui entre ; refermé, plus personne, mais la créature prise peut encore s'en libérer", () => {
    expect(entrer(posee(figee()))).toHaveLength(1);
    const refermee = zZoneFigee.parse({ ...figee(), sprung: true });
    expect(entrer(posee(refermee))).toHaveLength(0);
    expect(liberationsPossibles([posee(refermee)], { pos: { x: 0, y: 0 }, conditions: [MARQUE_PRIS_AU_PIEGE] })).toHaveLength(1);
  });

  it("refermé et vide, il se retend à portée de main ; pas s'il retient encore quelqu'un, ni de loin, ni armé", () => {
    const refermee = posee(zZoneFigee.parse({ ...figee(), sprung: true }));
    const a = (x: number, conditions: string[] = []) => ({ pos: { x, y: 0 }, conditions });
    expect(retensionsPossibles([refermee], a(1.5), [])).toEqual([{ zoneId: "z1", label: "Piège à mâchoires" }]);
    expect(retensionsPossibles([refermee], a(4), [])).toEqual([]);
    expect(retensionsPossibles([refermee], a(1.5), [a(0, [MARQUE_PRIS_AU_PIEGE])])).toEqual([]);
    expect(retensionsPossibles([refermee], a(0, [MARQUE_PRIS_AU_PIEGE]), [])).toEqual([]);
    expect(retensionsPossibles([posee(figee())], a(1.5), [])).toEqual([]);
  });

  it("les chausse-trappes, elles, piquent à chaque entrée", () => {
    const z = figerZone(bloc("caltrops").durable_effects[0]!.zone!, {});
    expect(z.hits![0]!.springs).toBeUndefined();
    expect(entrer(posee({ ...z, sprung: true }))).toHaveLength(1);
  });
});

describe("V4-132 — s'éteindre et se libérer du piège, par la phrase", () => {
  it("reconnaît les deux gestes", () => {
    expect(secoursDemande("je me roule par terre pour éteindre les flammes")).toBe("extinguish");
    expect(secoursDemande("J'éteins le feu sur mes vêtements")).toBe("extinguish");
    expect(secoursDemande("je me libère du piège")).toBe("escape_trap");
    expect(secoursDemande("j'essaie d'ouvrir les mâchoires du piège")).toBe("escape_trap");
    expect(secoursDemande("je retends le piège à mâchoires")).toBe("reset_trap");
    expect(secoursDemande("je pose le piège")).toBeNull();
    expect(secoursDemande("je ramasse les chausse-trappes")).toBe("pick_up");
    expect(secoursDemande("je récupère mes billes")).toBe("pick_up");
    expect(secoursDemande("je ramasse le piège à mâchoires")).toBe("pick_up");
    expect(secoursDemande("je ramasse l'épée du garde")).toBeNull();
    expect(secoursDemande("j'éteins la lanterne")).toBeNull();
  });
});

describe("V4-132 — ramasser un objet posé", () => {
  const posee = (key: string, extra: Record<string, unknown> = {}) =>
    ({ instanceId: `z-${key}`, label: key, ruleKey: key, source: "pj", bearer: "pj", zone: zZoneFigee.parse({ ...figerZone(bloc(key).durable_effects[0]!.zone!, {}), ...extra }), centre: { x: 0, y: 0 } }) as unknown as ZonePosee;
  const a = (x: number, conditions: string[] = []) => ({ pos: { x, y: 0 }, conditions });

  it("chausse-trappes, billes et piège se ramassent à portée de main, pas de loin", () => {
    const zones = [posee("caltrops"), posee("ball-bearings"), posee("hunting-trap")];
    expect(ramassagesPossibles(zones, a(1.5), []).map((r) => r.ruleKey)).toEqual(["caltrops", "ball-bearings", "hunting-trap"]);
    expect(ramassagesPossibles(zones, a(6), [])).toEqual([]);
    expect(ramassagesPossibles(zones, { pos: null, conditions: [] }, [])).toEqual([]);
  });

  it("un piège qui retient quelqu'un ne se ramasse pas ; on ramasse les chausse-trappes même immobilisé", () => {
    expect(ramassagesPossibles([posee("hunting-trap", { sprung: true })], a(1.5), [a(0, [MARQUE_PRIS_AU_PIEGE])])).toEqual([]);
    expect(ramassagesPossibles([posee("hunting-trap", { sprung: true })], a(0, [MARQUE_PRIS_AU_PIEGE]), [])).toEqual([]);
    expect(ramassagesPossibles([posee("hunting-trap", { sprung: true })], a(1.5), [])).toHaveLength(1);
    expect(ramassagesPossibles([posee("caltrops")], a(0, [MARQUE_IMMOBILISE]), [])).toHaveLength(1);
  });

  it("la phrase nomme l'objet à ramasser", () => {
    expect(objetPoseNomme("je ramasse les billes")).toBe("ball-bearings");
    expect(objetPoseNomme("je récupère mes chausse-trappes")).toBe("caltrops");
    expect(objetPoseNomme("je ramasse le piège")).toBe("hunting-trap");
    expect(objetPoseNomme("je ramasse tout")).toBeNull();
  });

  it("une zone d'une autre règle (la Toile) ne se ramasse pas", () => {
    const toile = { ...posee("caltrops"), ruleKey: "web" } as ZonePosee;
    expect(ramassagesPossibles([toile], a(0), [])).toEqual([]);
  });
});

describe("V4-132 — les fiches du SRD 5.1 (2014)", () => {
  const sac2014 = [{ key: "acid-vial" }, { key: "ball-bearings-bag-of-1000" }, { key: "alchemists-fire-flask" }];

  it("la phrase vise la fiole de 2014 comme celle de 2024", () => {
    expect(gesteDObjet("je lance une fiole d'acide sur le gobelin", sac2014)).toEqual({ key: "acid-vial", activationId: "throw" });
    expect(gesteDObjet("je répands mes billes", sac2014)).toEqual({ key: "ball-bearings-bag-of-1000", activationId: "spill" });
  });

  it("clé commune, feu grégeois et extinction selon l'édition", () => {
    expect(objetCommun("ball-bearings-bag-of-1000")).toBe("ball-bearings");
    expect(objetCommun("caltrops")).toBe("caltrops");
    expect(objetCommun("rope")).toBeNull();
    expect(estFeuGregeois("alchemists-fire-flask")).toBe(true);
    expect(estFeuGregeois("acid")).toBe(false);
    expect(extinctionDe("alchemists-fire")).toEqual({ kind: "prone" });
    expect(extinctionDe("alchemists-fire-flask")).toEqual({ kind: "check", ability: "dex", dc: 10 });
  });

  it("les billes de 2014 se ramassent et se nomment comme celles de 2024", () => {
    const z = { instanceId: "z", label: "Billes", ruleKey: "ball-bearings-bag-of-1000", source: "pj", bearer: "pj", zone: figerZone(bloc("ball-bearings").durable_effects[0]!.zone!, {}), centre: { x: 0, y: 0 } } as unknown as ZonePosee;
    expect(ramassagesPossibles([z], { pos: { x: 1, y: 0 }, conditions: [] }, [])).toHaveLength(1);
    expect(objetPoseNomme("je ramasse les billes")).toBe("ball-bearings");
  });

  it("les pieds blessés retirent 3 m à la Vitesse", () => {
    expect(vitesseRalentie(9, [MARQUE_PIEDS_BLESSES])).toBe(6);
    expect(conditionLabel(MARQUE_PIEDS_BLESSES)).toMatch(/Pieds blessés/);
  });
});

describe("V4-132 — la fiole du SRD 5.1 se lance par un jet d'attaque", () => {
  const avecCa = (ca: number | null): TriggerContext =>
    ({ actors: { pj: acteur({ "ability.dex": 3, proficiency: 2 }), gob: acteur(ca === null ? {} : { ac: ca }) } }) as unknown as TriggerContext;
  const lancer = (ca: number | null, graine: number) =>
    planActivation({ block: bloc("acid-vial"), activationId: "throw", actorId: "pj", targetIds: ["gob"], ctx: avecCa(ca), resources: [], used: {}, budget: null, currentTurn: null, round: null, rng: new SeededRng(graine) });

  it("contre la CA : touché, 2d6 d'acide ; manqué, rien ; sans CA, aucun verdict", () => {
    const touche = lancer(1, 1);
    const manque = lancer(40, 1);
    const inconnue = lancer(null, 1);
    if (!touche.ok || !manque.ok || !inconnue.ok) throw new Error("plan");
    const att = (p: typeof touche) => (p.ok ? p.plan.effects.find((e) => e.action === "attack") : undefined);
    // Le d20 + Dextérité (3), sans maîtrise : une arme improvisée.
    expect(att(touche)).toMatchObject({ action: "attack", who: "gob", reach: "ranged" });
    const a = att(touche) as { natural: number; total: number; hit: boolean | null };
    expect(a.total).toBe(a.natural + 3);
    if (a.natural !== 1) expect(touche.plan.effects).toContainEqual(expect.objectContaining({ action: "deal_damage", who: "gob", damage_type: "acid" }));
    if ((att(manque) as { natural: number }).natural !== 20) expect(manque.plan.effects.some((e) => e.action === "deal_damage")).toBe(false);
    expect((att(inconnue) as { hit: boolean | null }).hit).toBeNull();
    expect(touche.plan.consume).toEqual({ key: "acid-vial", count: 1 });
  });
});

describe("V4-132 (SRD 5.1) — traverser à la moitié de sa Vitesse dispense du jet", () => {
  const bloc2014 = (cle: string) => zActivationBlockData.parse(OBJETS_2014[cle]?.activation);
  const coupDe = (b: ReturnType<typeof bloc2014>) => figerZone(b.durable_effects[0]!.zone!, {}).hits![0]!;

  it("les chausse-trappes et les billes de 2014 le disent ; le pas prudent les évite", () => {
    for (const cle of ["caltrops", "ball-bearings-bag-of-1000"]) {
      const coup = coupDe(bloc2014(cle));
      expect(coup.half_speed_safe).toBe(true);
      expect(evitePrudemment(coup, true)).toBe(true);
      expect(evitePrudemment(coup, false)).toBe(false);
    }
  });

  it("en 2024, plus d'exception ; le piège à mâchoires de 2014 non plus", () => {
    expect(evitePrudemment(coupDe(bloc("caltrops")), true)).toBe(false);
    expect(evitePrudemment(coupDe(bloc("ball-bearings")), true)).toBe(false);
    expect(evitePrudemment(coupDe(bloc2014("hunting-trap")), true)).toBe(false);
  });

  it("le pas prudent coûte double", () => {
    expect(FACTEUR_DU_PAS_PRUDENT).toBe(2);
  });

  it("un PNJ va prudemment tant que son tour tient dans la moitié de sa Vitesse", () => {
    expect(vaPrudemment(0, 4.5, 9)).toBe(true);
    expect(vaPrudemment(3, 1.5, 9)).toBe(true);
    expect(vaPrudemment(3, 3, 9)).toBe(false);
    expect(vaPrudemment(0, 1, 0)).toBe(false);
  });
});
