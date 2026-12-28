import { describe, expect, it } from "vitest";
import { aDesDegatsEpargnes, sansDegatsEpargnes } from "./effectList";
import { planActivation } from "./activation";
import { profilDEtats } from "./etats";
import { represaillesDesEffets } from "./represailles";
import { desDeVieApresDepense } from "./pacteDeLaLame";
import { coupArme, figerZone, repousseeParLaZone, resoudreCoup } from "./zones";
import { filtreDeCible } from "./targetRestriction";
import { bonusDeConcentrationDesEffets } from "./concentration";
import { ciblesQuiSeSouviennent } from "./spellCast";
import { attaquesOuvertesParLeBonus, budgetForTurn } from "./turnBudget";
import { passageDuPortail, portailsSousLePas } from "./portail";
import { distance } from "./geometry";
import { bornerALaLaisse, horsDeLaLaisse } from "./laisse";
import { CIBLE_REUSSITE_SANS_DEGATS, faitsDeSauvegarde, reussiteSansDegatsEnSituation } from "./situation";
import { degatsAvecDerobade } from "./roublard";
import { effectsForSaveOutcome } from "./saveRequest";
import { bloqueLesSoinsALaTouche, marqueDeSoinsBloques, sansLesSoinsBloquesDe } from "./soinsBloques";
import { applyEffects } from "./turn";
import { emptyScene } from "./scene";
import { abriTotalDEngloutissement } from "./declencheursDeMonstre";
import { bandeauDeConduite, conduiteDuTour, faitDeConduite, tirerALaBascule } from "./conduite";
import { effectFromRow, effectToRow, expireEffects, instantiateDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import type { FormulaNode } from "../formula/ast";
import { zDurableEffect, zRollsBrick } from "../schemas/rule-blocks/effectVocabulary";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zInventoryItem } from "../schemas/blocks/inventory";
import { zEffect, type EffectNode, type TriggerContext } from "./triggers";

// V4-247 — les briques des sorts personnels du Manuel, sur des données inventées.
describe("V4-247 — des dégâts plus forts sur une cible blessée (`amount_if_wounded`)", () => {
  const liste: EffectNode[] = [
    {
      action: "saving_throw",
      who: "target",
      ability: "wis",
      dc: { op: "num", value: 13 },
      on_fail: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 8 }, amount_if_wounded: { op: "dice", count: 1, faces: 12 }, damage_type: "necrotic" }],
    },
  ];
  const degats = (l: EffectNode[]) => (l[0]!.action === "saving_throw" ? l[0]!.on_fail![0]! : null);

  it("demande le profil des cibles, et se valide", () => {
    expect(aDesDegatsEpargnes(liste)).toBe(true);
    expect(zEffect.safeParse(liste[0]).success).toBe(true);
  });

  it("prend le second montant sur une cible blessée, le premier sur une cible indemne ou de PV inconnus", () => {
    const blessee = degats(sansDegatsEpargnes(liste, { creatureType: "humanoid", conditionImmunities: [], hp: { current: 5, max: 12 } }));
    expect(blessee).toEqual({ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 12 }, damage_type: "necrotic" });
    const indemne = degats(sansDegatsEpargnes(liste, { creatureType: "humanoid", conditionImmunities: [], hp: { current: 12, max: 12 } }));
    expect(indemne).toEqual({ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 8 }, damage_type: "necrotic" });
    const inconnue = degats(sansDegatsEpargnes(liste, { creatureType: null, conditionImmunities: [] }));
    expect(inconnue && "amount" in inconnue ? inconnue.amount : null).toEqual({ op: "dice", count: 1, faces: 8 });
  });
});

describe("V4-247 — une activation réservée à la cible qui porte sa marque (`requires` sur `target`)", () => {
  const LANCEUSE = "lanceuse";
  const bloc = zActivationBlockData.parse({
    activations: [
      {
        id: "arc",
        label: { fr: "Arc inventé" },
        cost: { action: "bonus", resources: [] },
        requires: { op: "bears_effect", who: "target", key: "marque-inventee", from: "self" },
        targets: { kind: "creature" },
        effects: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 3 }, damage_type: "lightning" }],
        variants: null,
      },
    ],
    durable_effects: [],
  });
  const scene = (marques: { effect: string; source: string }[]): TriggerContext => ({
    actors: {
      [LANCEUSE]: { conditions: [], features: [], numbers: {} },
      gobelin: { conditions: [], features: [], numbers: {}, marks: marques },
    },
  });
  const lancer = (ctx: TriggerContext) =>
    planActivation({ block: bloc, activationId: "arc", actorId: LANCEUSE, targetIds: ["gobelin"], ctx, resources: [], used: {}, budget: null, currentTurn: LANCEUSE, round: 1, locale: "fr", rng: { nextInt: () => 0 } });

  it("joue contre la cible marquée par la lanceuse, refuse une autre", () => {
    expect(lancer(scene([{ effect: "marque-inventee", source: LANCEUSE }])).ok).toBe(true);
    const refus = lancer(scene([{ effect: "marque-inventee", source: "autre" }]));
    expect(refus.ok === false && refus.reason).toBe("requires_not_met");
    const sansMarque = lancer(scene([]));
    expect(sansMarque.ok === false && sansMarque.reason).toBe("requires_not_met");
  });
});

describe("V4-247 — un dé retiré des attaques contre le porteur (`rolls.dice_against`)", () => {
  it("se valide sur un effet qui dure et passe dans le profil des états de la cible", () => {
    expect(zRollsBrick.safeParse({ dice_against: { count: 1, faces: 4 } }).success).toBe(true);
    expect(zRollsBrick.safeParse({ dice_against: { count: 0, faces: 4 } }).success).toBe(false);
    const profil = profilDEtats({ conditions: [], effets: [{ sourceId: "lanceuse", conditions: [], rolls: { dice_against: { count: 1, faces: 4 } } }] });
    expect(profil.desContre).toEqual([{ count: 1, faces: 4 }]);
    expect(profilDEtats({ conditions: [] }).desContre).toEqual([]);
  });
});

describe("V4-247 — les représailles au corps à corps lues sur les effets d'un PJ (à la table)", () => {
  it("rend le montant figé par type, et rien sans PV temporaires", () => {
    const effets = [{ label: "Armure inventée", modifiers: [{ target: "retaliation.melee.cold", op: "add" as const, value: { op: "mul" as const, args: [{ op: "num" as const, value: 5 }, { op: "num" as const, value: 2 }] as [FormulaNode, FormulaNode] } }, { target: "ac", op: "add" as const, value: 1 }] }];
    expect(represaillesDesEffets(effets, 3)).toEqual([{ type: "cold", amount: 10, label: "Armure inventée" }]);
    expect(represaillesDesEffets(effets, 0)).toEqual([]);
  });
});

describe("V4-247 — dépenser plusieurs dés de vie (Vigueur arcanique)", () => {
  it("prend les plus gros d'abord, sans passer sous zéro", () => {
    expect(desDeVieApresDepense({ d10: 1, d8: 3 }, 2)).toEqual({ d10: 0, d8: 2 });
    expect(desDeVieApresDepense({ d8: 3 }, 1)).toEqual({ d8: 2 });
    expect(desDeVieApresDepense({ d6: 1 }, 3)).toEqual({ d6: 0 });
  });
});

describe("V4-247 — repoussée par une zone qui n'est pas une ligne (Présence royale)", () => {
  it("droit loin du centre ; au centre, nulle part", () => {
    const z = { centre: { x: 0, y: 0 }, zone: { area: { shape: "emanation", size: 3, origin: "self" } } } as unknown as Parameters<typeof repousseeParLaZone>[0];
    expect(repousseeParLaZone(z, { x: 1.5, y: 0 }, 3)).toEqual({ x: 4.5, y: 0 });
    expect(repousseeParLaZone(z, { x: 0, y: 0 }, 3)).toBeNull();
  });
});

describe("V4-247 — filtre de cible `hp_at_most` (Châtiment du ban)", () => {
  it("prend la cible à 50 PV ou moins, refuse au-delà, prend des PV inconnus", () => {
    expect(filtreDeCible({ hp_at_most: 50 }, { creatureType: "fiend", conditionImmunities: [], hp: { current: 50, max: 120 } }).ok).toBe(true);
    expect(filtreDeCible({ hp_at_most: 50 }, { creatureType: "fiend", conditionImmunities: [], hp: { current: 51, max: 120 } })).toEqual({ ok: false, reason: "too_many_hp", detail: "51" });
    expect(filtreDeCible({ hp_at_most: 50 }, { creatureType: "fiend", conditionImmunities: [] }).ok).toBe(true);
  });
});

describe("V4-247 — ce que les effets d'un PNJ ajoutent à son jet de Concentration (Perturbations synaptiques, Imprécation)", () => {
  it("additionne les modificateurs de sauvegarde, de Constitution et de Concentration, dés du Rng", () => {
    const moinsUnD6: FormulaNode = { op: "sub", args: [{ op: "num", value: 0 }, { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 6 } }] };
    const effets = [
      { modifiers: [{ target: "save.concentration", op: "add", value: moinsUnD6 }, { target: "attack", op: "add", value: moinsUnD6 }] },
      { modifiers: [{ target: "save", op: "add", value: -1 }, { target: "save.dex", op: "add", value: 5 }] },
    ];
    // Le d6 tombe sur 4 (nextInt rend 3).
    expect(bonusDeConcentrationDesEffets(effets, { nextInt: () => 3 })).toBe(-5);
    expect(bonusDeConcentrationDesEffets([], { nextInt: () => 3 })).toBe(0);
  });
});

describe("V4-247 — un coup de zone à deux types de dégâts sous une sauvegarde (Tempête radieuse)", () => {
  const coup = { when: ["turn_end" as const], save: { ability: "con" as const, dc: 15, half_on_success: true }, damage: { amount: { op: "num" as const, value: 10 }, damage_type: "radiant" }, also_damage: { amount: { op: "num" as const, value: 7 }, damage_type: "thunder" } };
  it("ratée, les deux entiers ; réussie, la moitié de chacun", () => {
    expect(resoudreCoup(coup, 3, { nextInt: () => 0 })).toMatchObject({ degats: { amount: 10, damage_type: "radiant" }, degatsEnPlus: { amount: 7, damage_type: "thunder" } });
    expect(resoudreCoup(coup, 20, { nextInt: () => 0 })).toMatchObject({ degats: { amount: 5 }, degatsEnPlus: { amount: 3 } });
  });
});

describe("V4-247 — la cible qui se souvient du sort réussit d'office (Amis)", () => {
  it("seulement l'effet de ce lanceur, sur cette cible", () => {
    const effets = [
      { bearer: "pnj-1", effectId: "souvenir", source: "pj" },
      { bearer: "pnj-2", effectId: "souvenir", source: "autre" },
      { bearer: "pnj-3", effectId: "autre-effet", source: "pj" },
    ];
    expect([...ciblesQuiSeSouviennent(effets, { effectId: "souvenir", lanceur: "pj", cibles: ["pnj-1", "pnj-2", "pnj-3", "pnj-4"] })]).toEqual(["pnj-1"]);
  });
});

describe("V4-247 — l'action Bonus qui ouvre deux attaques (Vif carquois)", () => {
  it("laisse une attaque à faire après celle qui vient d'être payée", () => {
    const b = { ...budgetForTurn(undefined, "1:0"), action: 0, bonus: 0, attacks: 0 };
    expect(attaquesOuvertesParLeBonus(b, 2).attacks).toBe(1);
    expect(attaquesOuvertesParLeBonus(b, 1).attacks).toBe(0);
  });
});

describe("V4-247 — une zone aux tirs comptés (Cordon de flèches)", () => {
  it("fige les tirs à la pose ; à zéro, plus aucun coup", () => {
    const zone = {
      area: { shape: "emanation", size: 9, origin: "point" },
      anchor: "spell_object",
      affects: "all",
      ammo: { op: "add", args: [{ op: "num", value: 4 }, { op: "mul", args: [{ op: "num", value: 2 }, { op: "sub", args: [{ op: "ref", name: "slot.level" }, { op: "num", value: 2 }] }] }] },
      hits: [{ when: ["enter", "turn_end"], save: { ability: "dex", dc: { op: "num", value: 14 } }, damage: { amount: { op: "num", value: 5 }, damage_type: "piercing" } }],
    } as unknown as Parameters<typeof figerZone>[0];
    const figee = figerZone(zone, { "slot.level": 3 });
    expect(figee.ammo).toBe(6);
    const coup = figee.hits![0]!;
    expect(coupArme({ zone: figee }, coup)).toBe(true);
    expect(coupArme({ zone: { ...figee, ammo: 0 } }, coup)).toBe(false);
  });
});

describe("V4-247 — l'attaque imposée sur une créature choisie par la source (Couronne du dément)", () => {
  const des = (...faces: number[]) => {
    let i = 0;
    return { nextInt: (max: number) => Math.min(max - 1, (faces[i++] ?? 1) - 1) };
  };
  it("frappe une créature que la source choisit, parmi celles au contact ; sans choix possible, agit librement", () => {
    const c = conduiteDuTour({ order: "attack_chosen" }, des(2), { aPortee: ["pj", "bandit-2", "bandit-3"], choisies: ["bandit-2", "bandit-3"] });
    expect(c.geste).toEqual({ kind: "attack_random", targetId: "bandit-3" });
    expect(conduiteDuTour({ order: "attack_chosen" }, des(1), { aPortee: ["pj"], choisies: [] }).geste).toEqual({ kind: "free" });
    expect(faitDeConduite({ nom: "Bandit 1", sourceNom: "Mira", conduite: c, libelle: "Couronne du dément", cibleNom: "Bandit 3" })).toBe("Bandit 1, sous Couronne du dément, attaque Bandit 3, que Mira lui désigne.");
    expect(bandeauDeConduite({ libelle: "Couronne du dément", conduite: c, sourceNom: "le mage", cibleNom: "Bran" }).consigne).toBe("Avant de bouger, tu attaques au corps à corps Bran, que le mage te désigne.");
  });
  it("se tire à chaque tour du porteur, comme la fureur", () => {
    expect(tirerALaBascule({ order: "attack_chosen" }, "3:1", des(1), { aPortee: ["a"], choisies: ["a"] })?.geste).toEqual({ kind: "attack_random", targetId: "a" });
  });
  it("tombe quand l'effet de la source qui le tient prend fin (`ends_with_source`), même posé deux fois", () => {
    const base: DurableEffect = { id: "tenue", label: { fr: "Tenue" }, conditions: [], modifiers: [], duration: { unit: "until_turn_end", whose: "bearer", which: "next" }, concentration: false, ends_on: [{ event: "dismissed" }], token: null };
    const couronne: DurableEffect = { ...base, id: "couronne", label: { fr: "Couronne" }, duration: { unit: "minute", amount: 1 }, conditions: ["charmed"], ends_with_source: "tenue" };
    const c = instantiateDurableEffect(couronne, { bearer: "participant:g", source: "pj", activationId: "a", round: 1, currentTurn: "pj" });
    expect(effectFromRow({ ...effectToRow(c, "couronne-du-dement"), id: "x" } as never, "participant:g")?.finitAvecLaSource).toBe("tenue");
    const t1 = instantiateDurableEffect(base, { bearer: "pj", source: "pj", activationId: "a", round: 1, currentTurn: "pj" });
    const autre = instantiateDurableEffect(base, { bearer: "pnj", source: "pnj", activationId: "a", round: 1, currentTurn: "pj" });
    const r = expireEffects([t1, c, autre], { kind: "dismissed", by: "pj", effectInstanceId: t1.instanceId });
    expect(r.expired.map((x) => x.effect.effectId)).toEqual(["tenue", "couronne"]);
    const t2 = { ...t1, instanceId: "t2" };
    expect(expireEffects([t1, t2, c], { kind: "dismissed", by: "pj", effectInstanceId: t1.instanceId }).kept.map((x) => x.effectId)).toEqual(["tenue", "couronne"]);
  });
});

describe("V4-247 — la prise bornée en taille et en nombre par source (Liane avide)", () => {
  it("se valide sur un effet qui dure, et refuse une taille inconnue", () => {
    const agrippee = { id: "agrippee", label: { fr: "Agrippée" }, conditions: ["grappled"], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null, bearer_max_size: "large", per_source_max: { op: "ref", name: "token.max" }, ends_with_source: "liane" };
    expect(zDurableEffect.safeParse(agrippee).success).toBe(true);
    expect(zDurableEffect.safeParse({ ...agrippee, bearer_max_size: "immense" }).success).toBe(false);
  });
});

describe("V4-247 — un objet qui apparaît dans le sac (Chaudron bouillonnant de Tasha)", () => {
  it("l'effet `give_item` se valide, et la ligne du sac garde la règle qui l'a fait apparaître", () => {
    expect(zEffect.safeParse({ action: "give_item", who: "self", item: "potion-of-healing" }).success).toBe(true);
    expect(zEffect.safeParse({ action: "give_item", who: "self" }).success).toBe(false);
    expect(zInventoryItem.safeParse({ id: "o1", ref: { kind: "rule", key: "potion-of-healing" }, qty: 1, conjured_by: "chaudron-bouillonnant-de-tasha" }).success).toBe(true);
  });
  it("l'activation qui reprend ce que sa règle a fait apparaître se valide", () => {
    const bloc = { activations: [{ id: "c", label: { fr: "C" }, cost: { action: "magic", resources: [] }, targets: { kind: "self" }, clears_conjured: true, effects: [{ action: "give_item", who: "self", item: "potion-of-healing" }], variants: null }], durable_effects: [] };
    expect(zActivationBlockData.safeParse(bloc).success).toBe(true);
  });
});

describe("V4-247 — passer d'un portail à l'autre (Portail arcanique)", () => {
  const portails = [{ id: "p1", pos: { x: 0, y: 0 } }, { id: "p2", pos: { x: 60, y: 0 } }];
  it("au contact de l'un, sort à côté de l'autre, dans une place libre", () => {
    const r = passageDuPortail({ ici: { x: 1.5, y: 0 }, portails, autres: [] });
    expect(r.ok && r.par).toBe("p2");
    expect(r.ok && Math.abs(r.vers.x - 60) <= 1.5 && Math.abs(r.vers.y) <= 1.5 && !(r.vers.x === 60 && r.vers.y === 0)).toBe(true);
  });
  it("trop loin des deux, ou un seul portail : refusé", () => {
    expect(passageDuPortail({ ici: { x: 9, y: 0 }, portails, autres: [] })).toEqual({ ok: false, raison: "trop_loin" });
    expect(passageDuPortail({ ici: { x: 0, y: 0 }, portails: portails.slice(0, 1), autres: [] })).toEqual({ ok: false, raison: "deux_portails" });
  });
});

describe("V4-247 — bannie dans un demi-plan (Châtiment du ban)", () => {
  it("ni atteinte ni atteignant, sauf elle-même", () => {
    const bannie = { id: "g", conditions: ["incapacitated", "dans_un_demi_plan"] };
    const pj = { id: "pj", conditions: [] };
    expect(abriTotalDEngloutissement(pj, bannie)).toBe(true);
    expect(abriTotalDEngloutissement(bannie, pj)).toBe(true);
    expect(abriTotalDEngloutissement(bannie, bannie)).toBe(false);
    expect(abriTotalDEngloutissement(pj, { id: "o", conditions: [] })).toBe(false);
  });
});

describe("V4-247 — les soins bloqués (Griffes du slaad)", () => {
  const acteur = (conditions: string[]) => ({ hp: { current: 5, max: 20, temp: 0 }, conditions, resources: {}, budget: { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 } });
  it("lit la touche qui bloque les soins, en français comme en anglais", () => {
    expect(bloqueLesSoinsALaTouche("Touché : 1d10 + 3 dégâts perforants, et la cible ne peut pas regagner de points de vie avant le début du prochain tour de l'esprit.")).toBe(true);
    expect(bloqueLesSoinsALaTouche("the target can't regain Hit Points until the start of the spirit's next turn")).toBe(true);
    expect(bloqueLesSoinsALaTouche("Touché : 1d10 dégâts perforants.")).toBe(false);
  });
  it("marqué, le soin ne prend pas ; la marque de cette source tombe au début de son tour", () => {
    const marque = marqueDeSoinsBloques("slaad");
    const bloque = applyEffects({ scene: emptyScene("salle"), actors: { pj: acteur([marque]) } }, [{ action: "heal", who: "pj", amount: 8 }]);
    expect(bloque.state.actors.pj!.hp.current).toBe(5);
    const libre = applyEffects({ scene: emptyScene("salle"), actors: { pj: acteur(sansLesSoinsBloquesDe([marque, "prone"], "slaad")) } }, [{ action: "heal", who: "pj", amount: 8 }]);
    expect(libre.state.actors.pj!.hp.current).toBe(13);
    expect(sansLesSoinsBloquesDe([marque, marqueDeSoinsBloques("autre")], "slaad")).toEqual([marqueDeSoinsBloques("autre")]);
  });
});

describe("V4-247 — Cercle de pouvoir : une réussite contre la magie, aucun dégât", () => {
  const mods = [{ target: CIBLE_REUSSITE_SANS_DEGATS, op: "set", value: 1, if: { op: "situation" as const, key: "save_vs_magic" as const } }];
  it("joue contre un sort, pas contre un souffle", () => {
    expect(reussiteSansDegatsEnSituation(mods, faitsDeSauvegarde({ sort: true }))).toBe(true);
    expect(reussiteSansDegatsEnSituation(mods, faitsDeSauvegarde({}))).toBe(false);
  });
  it("des dégâts déjà lancés : rien sur une réussite, entiers sur un échec", () => {
    const base = { degats: 20, moitieSurReussite: true, ability: "dex", evasion: [] as string[], conditions: [], reussiteSansDegats: true };
    expect(degatsAvecDerobade({ ...base, reussie: true })).toBe(0);
    expect(degatsAvecDerobade({ ...base, reussie: false })).toBe(20);
    expect(degatsAvecDerobade({ ...base, reussie: true, moitieSurReussite: false })).toBe(0);
    expect(degatsAvecDerobade({ ...base, reussie: true, reussiteSansDegats: false })).toBe(10);
  });
  it("la demande de sauvegarde de la table : la réussite garde ses états, sans dégâts", () => {
    const effet = { on_success: { damage: 7, damage_type: "fire", conditions: [] }, on_fail: { damage: 14, damage_type: "fire", conditions: [] } };
    expect(effectsForSaveOutcome(effet, true, "pj", { ability: "dex", evasion: [], conditions: [], reussiteSansDegats: true })).toEqual([]);
    expect(effectsForSaveOutcome(effet, false, "pj", { ability: "dex", evasion: [], conditions: [], reussiteSansDegats: true })[0]).toMatchObject({ action: "deal_damage", amount: 14 });
  });
});

describe("V4-247 — une zone garde la situation de ses modificateurs", () => {
  it("figée, l'émanation du Cercle de pouvoir ne joue que contre la magie", () => {
    const si = { op: "situation" as const, key: "save_vs_magic" as const };
    const figee = figerZone({ area: { shape: "emanation", size: 9, origin: "self" }, anchor: "bearer", affects: "allies", self: true, aura: true, modifiers: [{ target: CIBLE_REUSSITE_SANS_DEGATS, op: "set", value: 1, if: si }] }, {});
    expect(figee.modifiers).toEqual([{ target: CIBLE_REUSSITE_SANS_DEGATS, op: "set", value: 1, if: si }]);
    expect(reussiteSansDegatsEnSituation(figee.modifiers ?? [], faitsDeSauvegarde({ sort: true }))).toBe(true);
  });
});

describe("V4-247 — Duel forcé : les fins par l'autre créature", () => {
  const duel: DurableEffect = {
    id: "duel-force", label: { fr: "Duel forcé" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: true, token: null,
    ends_on: [
      { event: "attack_hit", subject: "source", other: "not_bearer" },
      { event: "spell_cast", subject: "source", other: "not_bearer" },
      { event: "damage_taken", subject: "bearer", by: "source_side", other: "not_source" },
    ],
  };
  const e = instantiateDurableEffect(duel, { bearer: "participant:ogre", source: "pj", activationId: "duel-force", round: 1, currentTurn: "pj" });
  const tombe = (ev: Parameters<typeof expireEffects>[1]) => expireEffects([e], ev).expired.length === 1;
  it("la source attaque un autre ennemi : le sort cesse ; la cible même, non", () => {
    expect(tombe({ kind: "game_event", event: "attack_hit", subject: "pj", autre: ["participant:gob", "gob"] })).toBe(true);
    expect(tombe({ kind: "game_event", event: "attack_hit", subject: "pj", autre: ["participant:ogre"] })).toBe(false);
    expect(tombe({ kind: "game_event", event: "attack_hit", subject: "pj" })).toBe(false);
    expect(tombe({ kind: "game_event", event: "spell_cast", subject: "pj", autre: ["participant:gob"] })).toBe(true);
  });
  it("un allié de la source blesse la cible : le sort cesse ; la source elle-même ou un ennemi, non", () => {
    expect(tombe({ kind: "game_event", event: "damage_taken", subject: "participant:ogre", by: ["pj", "participant:loup"], autre: ["participant:loup"] })).toBe(true);
    expect(tombe({ kind: "game_event", event: "damage_taken", subject: "participant:ogre", by: ["pj", "participant:loup"], autre: ["participant:pj", "pj"] })).toBe(false);
    expect(tombe({ kind: "game_event", event: "damage_taken", subject: "participant:ogre", by: ["participant:gob"], autre: ["participant:gob"] })).toBe(false);
  });
});

describe("V4-247 — Duel forcé : la laisse de 9 m", () => {
  const lanceur = { x: 0, y: 0 };
  it("un pas qui reste dans la laisse passe tel quel", () => {
    expect(bornerALaLaisse({ x: 3, y: 0 }, { x: 8, y: 0 }, lanceur, 9)).toEqual({ x: 8, y: 0 });
    expect(horsDeLaLaisse({ x: 3, y: 0 }, { x: 8, y: 0 }, lanceur, 9)).toBe(false);
  });
  it("un pas qui s'éloigne au-delà s'arrête au bout de la laisse", () => {
    const p = bornerALaLaisse({ x: 3, y: 0 }, { x: 15, y: 0 }, lanceur, 9);
    expect(p.x).toBeCloseTo(9, 5);
    expect(horsDeLaLaisse({ x: 3, y: 0 }, { x: 15, y: 0 }, lanceur, 9)).toBe(true);
  });
  it("déjà au-delà (poussée), il peut revenir, pas s'éloigner davantage", () => {
    expect(bornerALaLaisse({ x: 12, y: 0 }, { x: 10, y: 0 }, lanceur, 9)).toEqual({ x: 10, y: 0 });
    expect(bornerALaLaisse({ x: 12, y: 0 }, { x: 14, y: 0 }, lanceur, 9).x).toBeCloseTo(12, 5);
  });
});

describe("V4-247 — Portail arcanique : toute créature qui y entre sort par l'autre", () => {
  const objets = [
    { id: "p1", pos: { x: 0, y: 0 }, groupe: "mage|portail" },
    { id: "p2", pos: { x: 20, y: 0 }, groupe: "mage|portail" },
    { id: "mur", pos: { x: 5, y: 5 }, groupe: "mage|mur" },
  ];
  it("un pas sur la case d'un portail trouve la paire ; au contact seulement, non", () => {
    expect(portailsSousLePas({ x: 0.5, y: 0 }, objets)?.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(portailsSousLePas({ x: 1.5, y: 0 }, objets)).toBeNull();
    expect(portailsSousLePas({ x: 5, y: 5 }, objets)).toBeNull();
  });
  it("la paire trouvée, le passage sort près de l'autre portail", () => {
    const paire = portailsSousLePas({ x: 0, y: 0.5 }, objets)!;
    const p = passageDuPortail({ ici: { x: 0, y: 0.5 }, portails: paire, autres: [] });
    expect(p.ok && distance(p.vers, { x: 20, y: 0 }) <= 1.6).toBe(true);
  });
});
