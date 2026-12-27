import { describe, expect, it } from "vitest";
import { evenementsDesAuteurs, sortsVoles, activeEffectsForSheet, consumeToken, grantedActivations, effectFromRow, activationUnlocked, aggraverLEffet, effectToRow, effetsQuiFinissentAuGeste, effectsDueForRepeatSave, effetApresLaFin, expireEffects, instantiateDurableEffect, rollRepeatSave, apresLeJetRepete, retenueDuJetRate, type ActiveDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/playable";

/**
 * V3.1-129 (ADR 0060 §3) — les effets qui durent. L'expiration est une
 * fonction pure : on lui donne un événement, elle rend ce qui reste et ce
 * qui part, avec la raison. Un effet retiré n'est jamais retiré en silence.
 */

const EFFRAYE: DurableEffect = {
  id: "frightened-abjure",
  label: { fr: "Effrayé (Abjuration)" },
  conditions: ["frightened"],
  modifiers: [],
  duration: { unit: "minute", amount: 1 },
  concentration: false,
  ends_on: [{ event: "damage_taken", subject: "bearer" }],
  token: null,
};

const effraye = (bearer = "g1"): ActiveDurableEffect =>
  instantiateDurableEffect(EFFRAYE, { bearer, source: "paladin", activationId: "abjure", round: 1, currentTurn: "paladin" });

describe("Effrayé d'Abjuration d'ennemis", () => {
  it("disparaît dès que son porteur subit des dégâts", () => {
    const r = expireEffects([effraye("g1"), effraye("g2")], { kind: "game_event", event: "damage_taken", subject: "g1" });
    expect(r.kept.map((e) => e.bearer)).toEqual(["g2"]);
    expect(r.expired).toEqual([{ effect: expect.objectContaining({ bearer: "g1" }), reason: "ends_on:damage_taken" }]);
  });

  it("des dégâts subis par la SOURCE ne le retirent pas", () => {
    expect(expireEffects([effraye()], { kind: "game_event", event: "damage_taken", subject: "paladin" }).expired).toEqual([]);
  });

  it("dure 10 rounds sinon : décompté au début du tour de la source, retiré au dixième", () => {
    let effets = [effraye()];
    for (let round = 2; round <= 10; round++) {
      const r = expireEffects(effets, { kind: "turn_start", actor: "paladin" });
      expect(r.expired).toEqual([]);
      effets = r.kept;
    }
    const fin = expireEffects(effets, { kind: "turn_start", actor: "paladin" });
    expect(fin.kept).toEqual([]);
    expect(fin.expired[0].reason).toBe("duration");
  });

  it("le début du tour d'un autre ne décompte rien", () => {
    const r = expireEffects([effraye()], { kind: "turn_start", actor: "g1" });
    expect(r.kept[0].remainingRounds).toBe(10);
  });

  it("hors combat, l'avance du temps décompte en minutes (1 minute = 10 rounds)", () => {
    expect(expireEffects([effraye()], { kind: "time", minutes: 1 }).expired).toHaveLength(1);
    expect(expireEffects([effraye()], { kind: "time", minutes: 0.5 }).kept[0].remainingRounds).toBe(5);
  });
});

describe("autres durées et fins", () => {
  const fx = (d: Partial<DurableEffect>, ctx = { currentTurn: "paladin" }) =>
    instantiateDurableEffect({ ...EFFRAYE, ends_on: [], ...d }, { bearer: "allie", source: "paladin", activationId: "a", round: 1, currentTurn: ctx.currentTurn });

  it("« jusqu'à la fin de votre prochain tour », posé pendant ce tour : survit à la fin du tour courant", () => {
    const e = fx({ duration: { unit: "until_turn_end", whose: "source", which: "next" } });
    const r1 = expireEffects([e], { kind: "turn_end", actor: "paladin" });
    expect(r1.kept).toHaveLength(1);
    expect(expireEffects(r1.kept, { kind: "turn_end", actor: "paladin" }).expired[0].reason).toBe("duration");
  });

  it("« jusqu'à la fin du tour » du porteur, posé hors de son tour : part à la fin de son prochain tour", () => {
    const e = fx({ duration: { unit: "until_turn_end", whose: "bearer", which: "current" } });
    expect(expireEffects([e], { kind: "turn_end", actor: "paladin" }).kept).toHaveLength(1);
    expect(expireEffects([e], { kind: "turn_end", actor: "allie" }).expired).toHaveLength(1);
  });

  it("« jusqu'au repos » : un repos court ou long le retire ; « permanent » jamais par le temps", () => {
    expect(expireEffects([fx({ duration: { unit: "until_rest" } })], { kind: "rest", rest: "short" }).expired[0].reason).toBe("rest");
    const p = fx({ duration: { unit: "permanent" } });
    expect(expireEffects([p], { kind: "time", minutes: 100000 }).kept).toHaveLength(1);
    expect(expireEffects([p], { kind: "rest", rest: "long" }).kept).toHaveLength(1);
  });

  it("un repos fait avancer le temps (court : 1 h, long : 8 h) : un effet de 2 h survit au court, pas au long", () => {
    const h = fx({ duration: { unit: "hour", amount: 2 } });
    expect(expireEffects([h], { kind: "rest", rest: "long" }).expired[0].reason).toBe("duration");
    const court = expireEffects([h], { kind: "rest", rest: "short" });
    expect(court.kept).toHaveLength(1);
    expect(court.kept[0].remainingRounds).toBe(600);
  });

  it("concentration rompue par la source : l'effet lié part ; un autre lanceur ne touche à rien", () => {
    const c = fx({ concentration: true, duration: { unit: "minute", amount: 10 } });
    expect(expireEffects([c], { kind: "concentration_broken", source: "autre" }).kept).toHaveLength(1);
    expect(expireEffects([c], { kind: "concentration_broken", source: "paladin" }).expired[0].reason).toBe("concentration");
  });

  it("« au choix » : seul le porteur ou la source peut y mettre fin", () => {
    const d = fx({ ends_on: [{ event: "dismissed" }], duration: { unit: "hour", amount: 1 } });
    expect(expireEffects([d], { kind: "dismissed", by: "g9", effectInstanceId: d.instanceId }).kept).toHaveLength(1);
    expect(expireEffects([d], { kind: "dismissed", by: "allie", effectInstanceId: d.instanceId }).expired[0].reason).toBe("dismissed");
  });
});

describe("jetons (ADR 0060 §3)", () => {
  const jeton = instantiateDurableEffect(
    { ...EFFRAYE, id: "edge", label: { fr: "Avantage à un jet" }, conditions: [], ends_on: [], duration: { unit: "hour", amount: 1 }, token: { uses: 1, grants: "use-edge" } },
    { bearer: "allie", source: "barde", activationId: "inspire", round: null, currentTurn: null },
  );

  it("« avantage à un jet de votre choix » s'engage une fois puis disparaît", () => {
    const r = consumeToken([jeton], { instanceId: jeton.instanceId, by: "allie" });
    if (!r.ok) throw new Error(r.reason);
    expect(r.grants).toBe("use-edge");
    expect(r.kept).toEqual([]);
    expect(r.expired).toEqual([{ effect: jeton, reason: "token_used" }]);
    expect(consumeToken(r.kept, { instanceId: jeton.instanceId, by: "allie" })).toEqual({ ok: false, reason: "no_token" });
  });

  it("un jeton à deux usages reste après le premier", () => {
    const deux = { ...jeton, tokenUsesLeft: 2 };
    const r = consumeToken([deux], { instanceId: jeton.instanceId, by: "allie" });
    if (!r.ok) throw new Error(r.reason);
    expect(r.kept[0].tokenUsesLeft).toBe(1);
    expect(r.expired).toEqual([]);
  });

  it("seul le porteur engage son jeton", () => {
    expect(consumeToken([jeton], { instanceId: jeton.instanceId, by: "barde" })).toEqual({ ok: false, reason: "not_bearer" });
  });
});

describe("activeEffectsForSheet — la couche 7 de la fiche", () => {
  it("les modificateurs déclarés d'un effet porté deviennent des modificateurs de couche 7, ceux des autres porteurs non", () => {
    const beni = instantiateDurableEffect(
      { ...EFFRAYE, id: "bless", label: { fr: "Bénédiction" }, conditions: [], modifiers: [{ target: "save.wis", op: "add", value: 2 }] },
      { bearer: "allie", source: "clerc", activationId: "bless", round: 1, currentTurn: "clerc" },
    );
    expect(activeEffectsForSheet([beni, effraye("g1")], "allie")).toEqual([
      { key: beni.instanceId, label: "Bénédiction", modifiers: [{ target: "save.wis", op: "add", value: 2, source: `effect:${beni.instanceId}`, label: "Bénédiction", layer: 7 }] },
    ]);
  });
});

describe("forme stockée (V3.1-130, ADR 0073)", () => {
  it("un effet passe en ligne et revient identique, l'identifiant de la ligne devenant celui de l'instance", () => {
    const e = { ...effraye("g1"), tokenGrants: null };
    const ligne = effectToRow(e, "channel-divinity-paladin");
    expect(ligne.source_key).toBe("channel-divinity-paladin");
    const relu = effectFromRow({ id: "row-1", ...ligne }, "g1");
    // V3.1-158 : la relecture garde aussi la règle qui l'a posé.
    expect(relu).toEqual({ ...e, instanceId: "row-1", ruleKey: "channel-divinity-paladin" });
  });

  it("une ligne mal formée est écartée (null), jamais devinée", () => {
    expect(effectFromRow({ id: "x", label: "X", modifiers: [], duration: {}, payload: {} }, "g1")).toBeNull();
  });
});

describe("V3.1-195 — le JS répété à la fin de chaque tour du porteur", () => {
  const CHARME: DurableEffect = {
    id: "charme-envoutant",
    label: { fr: "Charmé (Magie envoûtante)" },
    conditions: ["charmed"],
    modifiers: [],
    duration: { unit: "minute", amount: 1 },
    concentration: false,
    ends_on: [],
    token: null,
    repeat_save: { ability: "wis", dc: { op: "ref", name: "spell_save_dc" } },
  };
  const charme = (bearer = "g1") =>
    instantiateDurableEffect(CHARME, { bearer, source: "barde", activationId: "envoutement", round: 1, currentTurn: "barde", repeatSaveDc: 14 });

  it("l'instance garde la caractéristique et le DD, déjà calculé à la pose", () => {
    expect(charme().repeatSave).toEqual({ ability: "wis", dc: 14 });
    expect(effraye().repeatSave).toBeUndefined();
  });

  it("seuls les effets du porteur qui finit son tour sont à rejouer", () => {
    expect(effectsDueForRepeatSave([charme("g1"), charme("g2"), effraye("g1")], "g1").map((e) => e.bearer)).toEqual(["g1"]);
  });

  it("le jet : d20 + bonus + dés de bonus contre le DD ; égal au DD, c'est réussi", () => {
    const rng = { nextInt: (max: number) => (max === 20 ? 11 : 1) }; // d20 = 12, d4 = 2
    expect(rollRepeatSave(charme(), { bonus: 0, dice: [] }, rng)).toEqual({ roll: 12, total: 12, dc: 14, passed: false });
    expect(rollRepeatSave(charme(), { bonus: 0, dice: [{ count: 1, faces: 4 }] }, rng)).toEqual({ roll: 12, total: 14, dc: 14, passed: true });
  });

  it("une sauvegarde réussie retire l'effet, pour cette instance seulement", () => {
    const a = { ...charme("g1"), instanceId: "a" };
    const b = { ...charme("g2"), instanceId: "b" };
    const r = expireEffects([a, b], { kind: "save_passed", effectInstanceId: "a" });
    expect(r.kept).toEqual([b]);
    expect(r.expired).toEqual([{ effect: a, reason: "save" }]);
  });

  it("V4-112 (C20) : les instances dissipées prennent fin, raison « ended » ; le niveau et les étiquettes se gardent en base", () => {
    const a = { ...charme("g1"), instanceId: "a", spellLevel: 3, tags: ["curse" as const] };
    const b = { ...charme("g2"), instanceId: "b" };
    const r = expireEffects([a, b], { kind: "ended", effectInstanceIds: ["a"] });
    expect(r.kept).toEqual([b]);
    expect(r.expired).toEqual([{ effect: a, reason: "ended" }]);
    const relu = effectFromRow({ id: "r", ...effectToRow(a, "bestow-curse") }, "g1");
    expect([relu?.spellLevel, relu?.tags]).toEqual([3, ["curse"]]);
  });

  it("V4-197 : le sort volé se garde en base, et se lit selon le côté (préparé ou interdit)", () => {
    const voleur = { ...charme("pj"), sortVole: { cle: "fireball", vers: "voleur" as const } };
    const relu = effectFromRow({ id: "r", ...effectToRow(voleur, "arnaqueur-voleur-de-sorts") }, "pj");
    expect(relu?.sortVole).toEqual({ cle: "fireball", vers: "voleur" });
    expect(sortsVoles([relu!, charme("pj")], "voleur")).toEqual(["fireball"]);
    expect(sortsVoles([relu!], "vole")).toEqual([]);
  });

  it("la forme stockée le garde ; une ancienne ligne sans lui se relit", () => {
    const e = charme("g1");
    expect(effectFromRow({ id: "r", ...effectToRow(e, "magie-envoutante") }, "g1")?.repeatSave).toEqual({ ability: "wis", dc: 14 });
    const ancienne = effectToRow(effraye("g1"), "x");
    expect(effectFromRow({ id: "r", ...ancienne }, "g1")?.repeatSave).toBeUndefined();
  });
});

describe("V3.1-197 — une activation qu'un jeton accorde n'existe que tant que l'effet dure", () => {
  const bloc = {
    activations: [{ id: "utilisation" }, { id: "utilisation-2" }],
    durable_effects: [{ token: { uses: 1, grants: "utilisation-2" } }, { token: null }],
  };
  const presence = (over: Partial<ActiveDurableEffect> = {}): ActiveDurableEffect => ({
    ...effraye("barde"),
    tokenGrants: "utilisation-2",
    tokenUsesLeft: 1,
    ruleKey: "majeste-souveraine",
    ...over,
  });

  it("une activation sans jeton est toujours là", () => {
    expect(activationUnlocked(bloc, "utilisation", [], "majeste-souveraine")).toBe(true);
  });

  it("l'activation accordée attend un effet actif qui en porte le jeton", () => {
    expect(activationUnlocked(bloc, "utilisation-2", [], "majeste-souveraine")).toBe(false);
    expect(activationUnlocked(bloc, "utilisation-2", [presence()], "majeste-souveraine")).toBe(true);
    expect(activationUnlocked(bloc, "utilisation-2", [presence({ tokenUsesLeft: 0 })], "majeste-souveraine")).toBe(false);
  });

  it("le jeton d'une AUTRE règle ne l'ouvre pas, même avec le même identifiant d'activation", () => {
    expect(activationUnlocked(bloc, "utilisation-2", [presence({ ruleKey: "autre-aptitude" })], "majeste-souveraine")).toBe(false);
  });
});

describe("V3.1-163 (ADR 0101) — le jeton porte des valeurs figées à la pose et une règle d'ailleurs", () => {
  const DE: DurableEffect = {
    id: "bardic-inspiration-die",
    label: { fr: "Inspiration bardique" },
    conditions: [],
    modifiers: [],
    duration: { unit: "hour", amount: 1 },
    concentration: false,
    ends_on: [],
    token: { uses: 1, grants: "bardic-inspiration-roll", values: { die: { op: "num", value: 8 } } },
  };
  const de = (bearer = "lia") => ({
    ...instantiateDurableEffect(DE, { bearer, source: "lyra", activationId: "bardic-inspiration", round: null, currentTurn: null, tokenValues: { die: 8 } }),
    ruleKey: "bard-bardic-inspiration",
  });

  it("l'instance garde les valeurs du jeton, calculées à la pose", () => {
    expect(de().tokenValues).toEqual({ die: 8 });
  });

  it("la forme stockée les garde ; une ancienne ligne sans elles se relit", () => {
    expect(effectFromRow({ id: "r", ...effectToRow(de(), "bard-bardic-inspiration") }, "lia")?.tokenValues).toEqual({ die: 8 });
    expect(effectFromRow({ id: "r", ...effectToRow({ ...de(), tokenValues: undefined }, "x") }, "lia")?.tokenValues).toBeUndefined();
  });

  it("les activations accordées à un porteur : règle, activation, instance, valeurs ; pas celles d'un autre, ni un jeton épuisé", () => {
    const epuise = { ...de("lia"), instanceId: "vide", tokenUsesLeft: 0 };
    expect(grantedActivations([{ ...de("lia"), instanceId: "i1" }, de("garde"), epuise], "lia")).toEqual([
      { ruleKey: "bard-bardic-inspiration", activationId: "bardic-inspiration-roll", instanceId: "i1", values: { die: 8 }, usesLeft: 1 },
    ]);
  });
});


describe("V4-133 — un effet qui finit quand son porteur attaque ou lance un sort (Fusion avec l'ombre)", () => {
  const FUSION: DurableEffect = {
    id: "shadow-merge",
    label: { fr: "Invisible (Fusion avec l'ombre)" },
    conditions: ["invisible"],
    modifiers: [],
    duration: { unit: "permanent" },
    concentration: false,
    ends_on: [{ event: "attack_hit", subject: "bearer" }, { event: "attack_miss", subject: "bearer" }, { event: "spell_cast", subject: "bearer" }],
    token: null,
  };
  const fusion = instantiateDurableEffect(FUSION, { bearer: "pj", source: "pj", activationId: "shadow-merge", round: 1, currentTurn: "pj" });
  it("n'est lu que si le porteur porte un tel effet (rien à lire sinon)", () => {
    expect(effetsQuiFinissentAuGeste([fusion], "pj", ["attack_hit"])).toBe(true);
    expect(effetsQuiFinissentAuGeste([fusion], "pj", ["damage_taken"])).toBe(false);
    expect(effetsQuiFinissentAuGeste([effraye("pj")], "pj", ["attack_hit"])).toBe(false);
    expect(effetsQuiFinissentAuGeste([fusion], "autre", ["spell_cast"])).toBe(false);
  });
  it("le geste fait tomber l'effet", () => {
    const r = expireEffects([fusion], { kind: "game_event", event: "spell_cast", subject: "pj" });
    expect(r.expired.map((e) => e.reason)).toEqual(["ends_on:spell_cast"]);
  });
});

describe("V4-114 — une fin sur les dégâts du camp de la source seulement (Suggestion)", () => {
  const suggestion = (): ActiveDurableEffect =>
    instantiateDurableEffect(
      { ...EFFRAYE, id: "suggestion-flee", conditions: ["charmed"], ends_on: [{ event: "damage_taken", subject: "bearer", by: "source_side" }] },
      { bearer: "garde", source: "mira", activationId: "suggestion", round: 1, currentTurn: "mira" },
    );
  it("des dégâts de la lanceuse ou de ses alliés y mettent fin", () => {
    expect(expireEffects([suggestion()], { kind: "game_event", event: "damage_taken", subject: "garde", by: ["brug", "mira"] }).expired).toHaveLength(1);
  });
  it("ceux d'un ennemi de la lanceuse, non", () => {
    expect(expireEffects([suggestion()], { kind: "game_event", event: "damage_taken", subject: "garde", by: ["chef-des-gardes"] }).expired).toEqual([]);
  });
  it("un auteur inconnu : prudence, l'effet tombe comme avant", () => {
    expect(expireEffects([suggestion()], { kind: "game_event", event: "damage_taken", subject: "garde" }).expired).toHaveLength(1);
  });
});

describe("V4-195 — Fou rire : le JS refait en fin de tour ET aux dégâts, avec l'Avantage", () => {
  const rire = instantiateDurableEffect(
    { ...EFFRAYE, id: "hideous-laughter", conditions: ["prone", "incapacitated"], ends_on: [], repeat_save: { ability: "wis", dc: { op: "num", value: 13 }, also_on_damage: { advantage: true } } },
    { bearer: "garde", source: "mira", activationId: "hideous-laughter", round: 1, currentTurn: "mira", repeatSaveDc: 13 },
  );
  it("garde les deux moments, et l'Avantage aux dégâts", () => {
    expect(rire.repeatSave).toEqual({ ability: "wis", dc: 13, alsoOnDamage: { advantage: true } });
    expect(effectsDueForRepeatSave([rire], "garde")).toEqual([rire]);
    expect(effectsDueForRepeatSave([rire], "garde", "damage_taken")).toEqual([rire]);
  });
  it("l'Avantage : deux d20, le meilleur gardé", () => {
    const des = [3, 15];
    const rng = { nextInt: () => des.shift()! - 1 };
    expect(rollRepeatSave(rire, { bonus: 0, dice: [] }, rng, { avantage: true })).toEqual({ roll: 15, total: 15, dc: 13, passed: true });
  });
  it("se relit d'une ligne stockée", () => {
    const row = effectToRow(rire, "hideous-laughter");
    expect(effectFromRow({ id: "x", label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload }, "garde")?.repeatSave).toEqual(rire.repeatSave);
  });
});

describe("V4-114 — un JS répété quand le porteur subit des dégâts (Domination)", () => {
  const domine = instantiateDurableEffect(
    { ...EFFRAYE, id: "dominate-person", conditions: ["charmed"], ends_on: [], repeat_save: { ability: "wis", dc: { op: "num", value: 15 }, on: "damage_taken" } },
    { bearer: "garde", source: "mira", activationId: "dominate-person", round: 1, currentTurn: "mira", repeatSaveDc: 15 },
  );
  it("garde le moment du jet", () => {
    expect(domine.repeatSave).toEqual({ ability: "wis", dc: 15, on: "damage_taken" });
  });
  it("n'est pas dû en fin de tour, il l'est aux dégâts", () => {
    expect(effectsDueForRepeatSave([domine], "garde")).toEqual([]);
    expect(effectsDueForRepeatSave([domine], "garde", "damage_taken")).toEqual([domine]);
  });
  it("un JS répété ordinaire reste dû en fin de tour seulement", () => {
    const tenu = { ...domine, repeatSave: { ability: "wis" as const, dc: 15 } };
    expect(effectsDueForRepeatSave([tenu], "garde")).toEqual([tenu]);
    expect(effectsDueForRepeatSave([tenu], "garde", "damage_taken")).toEqual([]);
  });
  it("se relit d'une ligne stockée", () => {
    const row = effectToRow(domine, "dominate-person");
    expect(effectFromRow({ id: "x", ...row }, "garde")?.repeatSave).toEqual({ ability: "wis", dc: 15, on: "damage_taken" });
  });
});

describe("V4-184 — l'état qui s'aggrave à la seconde sauvegarde ratée", () => {
  const base: ActiveDurableEffect = {
    instanceId: "e1",
    effectId: "sleep-breath",
    activationId: "cast:sleep-breath",
    label: "Sleep Breath",
    bearer: "pj",
    source: "participant:d",
    conditions: ["incapacitated"],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: 1,
    repeatSave: { ability: "con", dc: 11, escalate: { conditions: ["unconscious"], repeat: false, rounds: 10, endsOnDamage: true } },
  };

  it("Sommeil : Inconscient 1 minute, sans sauvegarde refaite, réveillé par des dégâts ; la forme stockée le garde", () => {
    const pire = aggraverLEffet(base)!;
    expect(pire.conditions).toEqual(["unconscious"]);
    expect(pire.remainingRounds).toBe(10);
    expect(pire.repeatSave).toBeUndefined();
    expect(pire.endsOn).toEqual([{ event: "damage_taken", subject: "bearer" }]);
    expect(effectFromRow({ id: "e1", ...effectToRow(base, "sleep-breath") }, "pj")?.repeatSave?.escalate?.conditions).toEqual(["unconscious"]);
  });

  it("Paralysie : Paralysé, la sauvegarde refaite à chaque fin de tour, sans s'aggraver encore", () => {
    const pire = aggraverLEffet({ ...base, repeatSave: { ability: "con", dc: 13, escalate: { conditions: ["paralyzed"], repeat: true, rounds: 10, endsOnDamage: false } } })!;
    expect(pire.conditions).toEqual(["paralyzed"]);
    expect(pire.repeatSave).toEqual({ ability: "con", dc: 13 });
    expect(aggraverLEffet(pire)).toBeNull();
  });
});

describe("V4-187 — une lumière maison écrite en briques", () => {
  it("une flamme nue (`open_flame`) et un cône (`beam`) passent de la fiche à l'effet posé", () => {
    const lanterne: DurableEffect = {
      ...EFFRAYE,
      id: "lanterne-elfique",
      label: { fr: "Lanterne elfique allumée" },
      conditions: [],
      ends_on: [],
      duration: { unit: "hour", amount: 2 },
      tags: ["open_flame"],
      beam: { bright: 12, dim: 12 },
    };
    const e = instantiateDurableEffect(lanterne, { bearer: "ilse", source: "ilse", activationId: "a", round: null, currentTurn: null });
    expect(e.tags).toEqual(["open_flame"]);
    expect(e.faisceau).toEqual({ bright: 12, dim: 12 });
    expect(effectFromRow({ id: "x", ...effectToRow(e, "lanterne-elfique") }, "ilse")?.faisceau).toEqual({ bright: 12, dim: 12 });
  });
});

describe("V4-192 — un modificateur qui suit l'emplacement est figé à la pose", () => {
  const aide: DurableEffect = {
    id: "aid",
    label: { fr: "Aide" },
    conditions: [],
    // 5 PV max de plus par niveau d'emplacement au-delà du 1er (Aide : 5 au 2e, 10 au 3e).
    modifiers: [{ target: "hp.max", op: "add", value: { op: "mul", args: [{ op: "num", value: 5 }, { op: "sub", args: [{ op: "ref", name: "slot.level" }, { op: "num", value: 1 }] }] } }],
    duration: { unit: "hour", amount: 8 },
    concentration: false,
    ends_on: [],
    token: null,
  };
  const at = { bearer: "b", source: "s", activationId: "cast:aid", round: null, currentTurn: null };

  it("le niveau de l'emplacement remplace `slot.level` dans les formules des modificateurs", () => {
    const e = instantiateDurableEffect(aide, { ...at, slotLevel: 3 });
    expect(e.modifiers[0]!.value).toEqual({ op: "mul", args: [{ op: "num", value: 5 }, { op: "sub", args: [{ op: "num", value: 3 }, { op: "num", value: 1 }] }] });
    // Lu par la fiche (couche 7) : 10 PV max de plus.
    const [lu] = activeEffectsForSheet([e], "b");
    expect(lu!.modifiers[0]!.formula).toBeDefined();
  });

  it("sans emplacement connu, la formule reste telle quelle", () => {
    expect(instantiateDurableEffect(aide, at).modifiers).toEqual(aide.modifiers);
  });
});

describe("V4-195 — Hâte : la léthargie à la fin de l'effet", () => {
  const hate = instantiateDurableEffect(
    {
      id: "haste", label: { fr: "Hâte" }, conditions: [], modifiers: [{ target: "ac", op: "add", value: 2 }], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null,
      after_end: { label: { fr: "Léthargie (Hâte)" }, conditions: ["incapacitated"], restrictions: ["no_movement"] },
    },
    { bearer: "pj", source: "mage", activationId: "haste", round: 1, currentTurn: "mage" },
  );

  it("la suite se garde à la pose, et se relit d'une ligne stockée", () => {
    expect(hate.ensuite).toEqual({ label: "Léthargie (Hâte)", conditions: ["incapacitated"], restrictions: ["no_movement"] });
    const row = effectToRow(hate, "haste");
    expect(effectFromRow({ id: "x", label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload }, "pj")?.ensuite).toEqual(hate.ensuite);
  });

  it("à la fin : Neutralisé et Vitesse 0 jusqu'à la fin du prochain tour du porteur", () => {
    const apres = effetApresLaFin(hate, "mage")!;
    expect(apres).toMatchObject({ label: "Léthargie (Hâte)", bearer: "pj", conditions: ["incapacitated"], restrictions: ["no_movement"], concentration: false, untilTurnEnd: { actor: "pj", left: 1 } });
    // Pendant son propre tour, celui-ci ne compte pas : la fin du suivant.
    expect(effetApresLaFin(hate, "pj")!.untilTurnEnd).toEqual({ actor: "pj", left: 2 });
    expect(effetApresLaFin({ ...hate, ensuite: undefined }, null)).toBeNull();
  });
});

describe("V4-195 — Lien de protection : la brique `damage_link`", () => {
  it("se garde à la pose et se relit d'une ligne stockée", () => {
    const lien = instantiateDurableEffect(
      { id: "warding-bond", label: { fr: "Lien de protection" }, conditions: [], modifiers: [], duration: { unit: "hour", amount: 1 }, concentration: false, ends_on: [], token: null, damage_link: { to: "source" } },
      { bearer: "participant:p1", source: "clerc", activationId: "warding-bond", round: 1, currentTurn: null },
    );
    expect(lien.lieALaSource).toBe(true);
    const row = effectToRow(lien, "warding-bond");
    expect(effectFromRow({ id: "x", label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload }, "participant:p1")?.lieALaSource).toBe(true);
  });
});

describe("V4-195 — Malédiction : la Concentration et la durée selon l'emplacement", () => {
  const malediction = {
    id: "curse",
    label: { fr: "Malédiction" },
    conditions: [],
    modifiers: [],
    duration: { unit: "minute" as const, amount: 1, amount_by_slot: [{ from_level: 4, amount: 10 }, { from_level: 5, amount: 480 }] },
    concentration: true,
    no_concentration_from_slot: 5,
    ends_on: [],
    token: null,
  };
  const poser = (slotLevel: number) => instantiateDurableEffect(malediction, { bearer: "participant:p1", source: "clerc", activationId: "bestow-curse", round: 1, currentTurn: null, slotLevel });

  it("au niveau 4 : Concentration, 10 minutes ; au niveau 5 : sans Concentration, 8 heures", () => {
    expect(poser(4)).toMatchObject({ concentration: true, remainingRounds: 100 });
    expect(poser(5)).toMatchObject({ concentration: false, remainingRounds: 4800 });
  });
});

describe("V4-197 — ce que font les auteurs (Voile psychique)", () => {
  it("infliger des dégâts à une autre créature, imposer une sauvegarde à une autre créature", () => {
    expect(evenementsDesAuteurs([{ who: "participant:g1", by: "pj" }, { who: "participant:g2", by: "pj" }], [{ who: "participant:g1" }], "pj")).toEqual([
      { kind: "game_event", event: "damage_dealt", subject: "pj" },
      { kind: "game_event", event: "forced_save", subject: "pj" },
    ]);
  });

  it("se blesser soi-même ou sauvegarder soi-même ne compte pas ; sans auteur, pas de sauvegarde imposée", () => {
    expect(evenementsDesAuteurs([{ who: "pj", by: "pj" }], [{ who: "pj" }, { who: "entity:pj" }], "pj")).toEqual([]);
    expect(evenementsDesAuteurs([], [{ who: "participant:g1" }], undefined)).toEqual([]);
  });
});

describe("V4-195 — Malédiction : le JS du début de tour qui fait perdre l'action", () => {
  const maudit: ActiveDurableEffect = {
    instanceId: "m1",
    effectId: "bestow-curse-action",
    activationId: "cast:bestow-curse",
    label: "Malédiction (action perdue)",
    bearer: "participant:g",
    source: "pj",
    conditions: [],
    modifiers: [],
    concentration: true,
    endsOn: [],
    remainingRounds: 10,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: 1,
    repeatSave: { ability: "wis", dc: 14, on: "turn_start", holdOnFail: { restrictions: ["no_action"] } },
  };

  it("réussi ou raté, le JS ne finit pas la malédiction", () => {
    expect(apresLeJetRepete(maudit.repeatSave!, true).fin).toBeNull();
    expect(apresLeJetRepete(maudit.repeatSave!, false).fin).toBeNull();
  });

  it("raté : l'action est interdite jusqu'à la fin du tour en cours du porteur", () => {
    const r = retenueDuJetRate(maudit);
    expect(r).toMatchObject({ instanceId: "m1:retenue", bearer: "participant:g", source: "pj", restrictions: ["no_action"], untilTurnEnd: { actor: "participant:g", left: 1 }, concentration: false, remainingRounds: null });
    expect(r!.repeatSave).toBeUndefined();
  });

  it("sans retenue sur l'échec : rien", () => {
    expect(retenueDuJetRate({ ...maudit, repeatSave: { ability: "wis", dc: 14 } })).toBeNull();
  });
});

describe("V4-195 — Terreur : le JS refait hors de vue de la source", () => {
  it("le drapeau de la fiche passe sur l'instance, avec son DD figé", () => {
    const e = instantiateDurableEffect({ ...EFFRAYE, ends_on: [], repeat_save: { ability: "wis", dc: { op: "num", value: 13 }, only_if_source_unseen: true } }, { bearer: "g", source: "pj", activationId: "fear", round: 1, currentTurn: "pj", repeatSaveDc: 13 });
    expect(e.repeatSave).toEqual({ ability: "wis", dc: 13, siLaSourceNeSeVoitPas: true });
  });
});

describe("V4-197 — un effet qui tombe avec un autre du même porteur (Rage du prédateur : `ends_with`)", () => {
  const RAGE: DurableEffect = { id: "rage", label: { fr: "Rage" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 10 }, concentration: false, ends_on: [{ event: "dismissed" }], token: null };
  const OURS: DurableEffect = { ...RAGE, id: "ours", label: { fr: "Ours" }, ends_on: [], ends_with: "rage" };
  const at = (bearer: string) => ({ bearer, source: bearer, activationId: "a", round: 1, currentTurn: bearer });

  it("se garde dans la ligne et tombe quand la Rage du même porteur tombe, pas celle d'un autre", () => {
    const ours = instantiateDurableEffect(OURS, at("brune"));
    expect(effectFromRow({ ...effectToRow(ours, "voie"), id: "x" } as never, "brune")?.finitAvec).toBe("rage");
    const effets = [instantiateDurableEffect(RAGE, at("brune")), ours, instantiateDurableEffect(OURS, at("ari"))];
    const r = expireEffects(effets, { kind: "dismissed", by: "brune", effectInstanceId: effets[0]!.instanceId });
    expect(r.expired.map((x) => [x.effect.effectId, x.effect.bearer, x.reason])).toEqual([["rage", "brune", "dismissed"], ["ours", "brune", "ended"]]);
    expect(r.kept.map((x) => x.bearer)).toEqual(["ari"]);
  });
});
