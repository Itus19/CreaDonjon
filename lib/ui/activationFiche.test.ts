import { describe, expect, it, vi } from "vitest";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { FormulaNode } from "@/src/core/formula/ast";
import {
  activationsVisibles,
  rageAProlonger,
  basculerCible,
  evaluerNombre,
  gesteChoisi,
  ligneResultat,
  nombresDeLaFiche,
  resumeActivation,
  ressourceManquante,
  ressourceRestante,
  tempsRestant,
  epargnablesJoueur,
  epargnablesMj,
  zoneEpargnable,
} from "@/lib/ui/activationFiche";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";

const nombres = nombresDeLaFiche({
  niveau: 9,
  bonusMaitrise: 4,
  modificateurs: { str: 2, dex: 0, con: 1, int: 0, wis: 1, cha: 3 },
  ddDeSort: 15,
});

const bloc: ActivationBlockData = {
  activations: [
    {
      id: "abjure",
      label: { fr: "Abjuration d'ennemis" },
      cost: { action: "magic", resources: [{ key: "channel-divinity", amount: { op: "num", value: 1 } }] },
      targets: { kind: "enemy", count: { op: "max", args: [{ op: "ref", name: "ability.cha" }, { op: "num", value: 1 }] } },
      effects: [
        {
          action: "saving_throw",
          who: "target",
          ability: "WIS",
          dc: { op: "ref", name: "spell_save_dc" },
          on_fail: [{ action: "apply_effect", who: "target", effect: "frightened" }],
        },
      ],
      variants: null,
    },
    {
      id: "extra",
      label: { fr: "Frappe supplémentaire" },
      cost: { action: "free", resources: [] },
      targets: { kind: "self" },
      effects: [],
      variants: null,
    },
  ],
  durable_effects: [
    {
      id: "frightened",
      label: { fr: "Effrayé" },
      conditions: ["frightened"],
      modifiers: [],
      duration: { unit: "minute", amount: 1 },
      concentration: false,
      ends_on: [],
      token: null,
    },
    {
      id: "boost",
      label: { fr: "Élan" },
      conditions: [],
      modifiers: [],
      duration: { unit: "round", amount: 3 },
      concentration: false,
      ends_on: [],
      token: { uses: 1, grants: "extra" },
    },
  ],
};

function effet(extra: Partial<ActiveDurableEffect>): ActiveDurableEffect {
  return {
    instanceId: "i",
    effectId: "boost",
    activationId: "x",
    label: "Élan",
    bearer: "e1",
    source: "e1",
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: null,
    ...extra,
  };
}

describe("nombresDeLaFiche et evaluerNombre", () => {
  it("pose les nombres que le serveur pose", () => {
    expect(nombres).toMatchObject({ level: 9, proficiency: 4, spell_save_dc: 15, "ability.cha": 3, "ability.str": 2 });
  });

  it("n'invente pas de DD sans lanceur de sorts", () => {
    const sans = nombresDeLaFiche({ niveau: 1, bonusMaitrise: 2, modificateurs: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, ddDeSort: null });
    expect("spell_save_dc" in sans).toBe(false);
  });

  it("évalue en moyenne, sans dé lancé", () => {
    expect(evaluerNombre({ op: "ref", name: "ability.cha" }, nombres)).toBe(3);
    expect(evaluerNombre({ op: "dice", count: 2, faces: 6 }, nombres)).toBe(7);
  });

  it("rend null pour un nombre inconnu, et le dit en console", () => {
    const espion = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(evaluerNombre({ op: "ref", name: "inconnu" }, nombres)).toBeNull();
    expect(espion).toHaveBeenCalled();
    espion.mockRestore();
  });
});

describe("resumeActivation", () => {
  it("résume l'Abjuration : coût, cibles, DD, durée", () => {
    const r = resumeActivation(bloc, bloc.activations[0]!, nombres);
    expect(r.action).toBe("magic");
    expect(r.couts).toEqual([{ cle: "channel-divinity", montant: 1 }]);
    expect(r.cibles).toEqual({ genre: "enemy", max: 3 });
    expect(r.sauvegarde).toEqual({ caracteristique: "wis", dd: 15 });
    expect(r.duree).toEqual({ unit: "minute", amount: 1 });
  });

  it("une activation sur soi n'a pas de cibles", () => {
    expect(resumeActivation(bloc, bloc.activations[1]!, nombres).cibles).toBeNull();
  });

  it("sans formule de nombre, une seule cible", () => {
    const a = { ...bloc.activations[0]!, targets: { kind: "creature" as const } };
    expect(resumeActivation(bloc, a, nombres).cibles).toEqual({ genre: "creature", max: 1 });
  });

  it("une variante apporte son coût et ses effets", () => {
    const a = {
      ...bloc.activations[0]!,
      variants: [{ id: "v", label: { fr: "V" }, effects: [], cost: { action: "bonus" as const, resources: [] } }],
    };
    const r = resumeActivation(bloc, a, nombres, "v");
    expect(r.action).toBe("bonus");
    expect(r.couts).toEqual([]);
    expect(r.sauvegarde).toBeNull();
    expect(r.duree).toBeNull();
  });
});

describe("activationsVisibles", () => {
  it("ne montre pas « achever » la Paume vibratoire : la rangée qui nomme la cible s'en charge (V4-166)", () => {
    const paume = { ...bloc, activations: [{ ...bloc.activations[0]!, id: "quivering-palm-end" }] };
    expect(activationsVisibles(paume, [], "open-hand-quivering-palm")).toEqual([]);
    expect(activationsVisibles(paume, [], "x")).toHaveLength(1);
  });
  it("cache l'activation qu'un jeton accorde tant qu'aucun effet n'en porte le jeton", () => {
    expect(activationsVisibles(bloc, [], "x").map((a) => a.id)).toEqual(["abjure"]);
  });

  it("la montre tant qu'un effet actif a des usages de jeton", () => {
    const ids = activationsVisibles(bloc, [effet({ tokenGrants: "extra", tokenUsesLeft: 1 })], "x").map((a) => a.id);
    expect(ids).toEqual(["abjure", "extra"]);
  });

  it("la cache quand le jeton est épuisé", () => {
    expect(activationsVisibles(bloc, [effet({ tokenGrants: "extra", tokenUsesLeft: 0 })], "x").map((a) => a.id)).toEqual(["abjure"]);
  });

  it("V4-137 : cache l'activation qu'une autre enchaîne (`follow_up`, À terre de la Frappe occulte)", () => {
    const enchaine = { ...bloc, activations: [{ ...bloc.activations[0]!, follow_up: "suite" }, { ...bloc.activations[0]!, id: "suite" }] };
    expect(activationsVisibles(enchaine, [], "x").map((a) => a.id)).toEqual(["abjure"]);
  });
});

describe("ressources", () => {
  const ressources = [{ key: "channel-divinity", label: { fr: "Conduit divin" }, max: 2, recharge: "short_rest_one" as const, source: "paladin" }];

  it("le restant est le maximum moins les usages consommés", () => {
    expect(ressourceRestante(ressources[0]!, { "channel-divinity": 1 })).toEqual({ cle: "channel-divinity", max: 2, restants: 1 });
    expect(ressourceRestante(ressources[0]!, {}).restants).toBe(2);
    expect(ressourceRestante(ressources[0]!, { "channel-divinity": 5 }).restants).toBe(0);
  });

  it("repère la ressource que le coût ne peut pas payer", () => {
    const cout = [{ cle: "channel-divinity", montant: 1 }];
    expect(ressourceManquante(cout, ressources, { "channel-divinity": 1 })).toBeNull();
    expect(ressourceManquante(cout, ressources, { "channel-divinity": 2 })).toBe("channel-divinity");
    expect(ressourceManquante([{ cle: "inconnue", montant: 1 }], ressources, {})).toBe("inconnue");
    expect(ressourceManquante([], ressources, {})).toBeNull();
  });
});

describe("basculerCible", () => {
  it("coche, décoche et respecte le plafond", () => {
    expect(basculerCible([], "a", 2)).toEqual(["a"]);
    expect(basculerCible(["a"], "b", 2)).toEqual(["a", "b"]);
    expect(basculerCible(["a", "b"], "c", 2)).toEqual(["a", "b"]);
    expect(basculerCible(["a", "b"], "a", 2)).toEqual(["b"]);
  });

  it("sans plafond connu, laisse cocher (le serveur tranche)", () => {
    expect(basculerCible(["a", "b", "c"], "d", null)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("ligneResultat", () => {
  const cible = { participantId: "p", label: "Gobelin A", saved: false, applied: ["Effrayé"], save: { roll: 7, total: 6, dc: 15 } };

  it("le MJ voit le jet et le DD", () => {
    expect(ligneResultat(cible, true)).toEqual({ nom: "Gobelin A", verdict: "echec", appliques: ["Effrayé"], jet: { total: 6, dc: 15 } });
  });

  it("une joueuse ne voit jamais le jet, même si la réponse le portait", () => {
    expect(ligneResultat(cible, false).jet).toBeNull();
    expect(ligneResultat(cible, false).verdict).toBe("echec");
  });

  it("une réussite, et une cible sans sauvegarde", () => {
    expect(ligneResultat({ ...cible, saved: true, applied: [] }, false).verdict).toBe("reussite");
    expect(ligneResultat({ participantId: "p", label: "A", saved: null, applied: ["X"] }, true)).toEqual({ nom: "A", verdict: null, appliques: ["X"], jet: null });
  });
});

describe("tempsRestant", () => {
  it("dit les rounds, la fin de tour, le repos ou rien de chiffré", () => {
    expect(tempsRestant({ remainingRounds: 7, untilTurnEnd: null, untilRest: false })).toEqual({ genre: "rounds", rounds: 7 });
    expect(tempsRestant({ remainingRounds: 10, untilTurnEnd: null, untilRest: false })).toEqual({ genre: "minutes", minutes: 1 });
    expect(tempsRestant({ remainingRounds: 100, untilTurnEnd: null, untilRest: false })).toEqual({ genre: "minutes", minutes: 10 });
    expect(tempsRestant({ remainingRounds: 600, untilTurnEnd: null, untilRest: false })).toEqual({ genre: "heures", heures: 1 });
    expect(tempsRestant({ remainingRounds: 95, untilTurnEnd: null, untilRest: false })).toEqual({ genre: "rounds", rounds: 95 });
    expect(tempsRestant({ remainingRounds: null, untilTurnEnd: { actor: "a", left: 1 }, untilRest: false })).toEqual({ genre: "finDeTour" });
    expect(tempsRestant({ remainingRounds: null, untilTurnEnd: null, untilRest: true })).toEqual({ genre: "repos" });
    expect(tempsRestant({ remainingRounds: null, untilTurnEnd: null, untilRest: false })).toEqual({ genre: "permanent" });
  });
});

describe("rageAProlonger (V4-130, esquisse A)", () => {
  const effet = (ruleKey: string, effectId: string) => ({ ruleKey, effectId }) as unknown as ActiveDurableEffect;
  it("la carte de la Rage propose de la prolonger tant qu'elle dure", () => {
    expect(rageAProlonger("barbarian-rage", [effet("barbarian-rage", "rage")])).toBe(true);
    expect(rageAProlonger("barbarian-rage", [])).toBe(false);
    expect(rageAProlonger("fighter-second-wind", [effet("barbarian-rage", "rage")])).toBe(false);
  });
});

describe("gesteChoisi — l'Imposition des mains et le Toucher réparateur (V4-146)", () => {
  const ref = (name: string) => ({ op: "ref" as const, name });
  const imposition = {
    id: "lay-on-hands",
    label: { fr: "Imposition des mains" },
    cost: { action: "bonus" as const, resources: [{ key: "lay-on-hands", amount: ref("amount") }] },
    targets: { kind: "creature" as const },
    effects: [],
    variants: null,
    amount: { max: { op: "mul" as const, args: [{ op: "num" as const, value: 5 }, ref("class.level")] as [FormulaNode, FormulaNode] } },
  };
  const avecToucher = { ...imposition, removable_conditions: { keys: ["charmed", "frightened"], resource: "lay-on-hands", cost_each: 5 } };
  const n = { "class.level": 14 };

  it("le maximum se lit sur la fiche ; la réserve compte les PV et 5 points par état", () => {
    expect(gesteChoisi(avecToucher, n, 10, ["charmed", "frightened"])).toEqual({ max: 70, couts: [{ cle: "lay-on-hands", montant: 20 }], valide: true });
  });

  it("0 PV n'est jouable qu'avec un état retiré ; au-delà du maximum, jamais ; un maximum illisible laisse le serveur borner", () => {
    expect(gesteChoisi(imposition, {}, 500, []).valide).toBe(true);
    expect(gesteChoisi(avecToucher, n, 0, ["charmed"]).valide).toBe(true);
    expect(gesteChoisi(avecToucher, n, 0, []).valide).toBe(false);
    expect(gesteChoisi(imposition, n, 71, []).valide).toBe(false);
  });
});

describe("V4-108 — les créatures que la zone épargne (esquisse A)", () => {
  const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
  const textes = { allie: "allié", adversaire: "adversaire", blessure: () => "" };

  it("seuls les Esprits gardiens proposent la liste, dans leurs deux variantes", () => {
    const esprits = zActivationBlockData.parse(PLAYABLE["spirit-guardians"]?.activation);
    const act = esprits.activations[0]!;
    expect(zoneEpargnable(esprits, act.effects)).toBe(true);
    for (const v of act.variants ?? []) expect(zoneEpargnable(esprits, v.effects)).toBe(true);
    const toile = zActivationBlockData.parse(PLAYABLE["web"]?.activation);
    expect(zoneEpargnable(toile, toile.activations[0]!.effects)).toBe(false);
  });

  it("la liste du MJ : sans le lanceur ni l'objet de sort, alliés cochés d'office", () => {
    const ligne = (id: string, o: Partial<CombatParticipantRow>) => ({ id, label: id, entity_id: null, is_ally: false, hp_current: null, hp_max: null, temp_hp: 0, rule_key: null, source_rule_key: null, summoned_by: null, ...o }) as CombatParticipantRow;
    const liste = epargnablesMj([ligne("ilse", { entity_id: "e-ilse", is_ally: true }), ligne("brunhild", { is_ally: true }), ligne("gobelin", {})], "e-ilse", textes);
    expect(liste.map((x) => [x.id, x.allie])).toEqual([
      ["brunhild", true],
      ["gobelin", false],
    ]);
  });

  it("la liste d'une joueuse : même tri sur la vue filtrée", () => {
    const vue = (id: string, o: Partial<PlayerCombatParticipant>) => ({ id, label: id, entityId: null, side: "enemy", hp: null, wound: null, ...o }) as PlayerCombatParticipant;
    const liste = epargnablesJoueur([vue("moi", { entityId: "e-moi", side: "ally" }), vue("ami", { side: "ally" }), vue("ogre", {}), vue("arme", { spellObject: true })], "e-moi", textes);
    expect(liste.map((x) => [x.id, x.allie])).toEqual([
      ["ami", true],
      ["ogre", false],
    ]);
  });
});

describe("V4-137 — l'arme de pacte a sa carte", () => {
  it("la carte générique de l'activation pact-weapon est cachée pour le Pacte de la lame ; ailleurs elle reste", () => {
    const bloc = { activations: [{ id: "pact-weapon", label: { fr: "Arme de pacte" }, cost: { action: "bonus" as const, resources: [] }, targets: { kind: "self" as const }, effects: [], variants: null }], durable_effects: [] };
    expect(activationsVisibles(bloc, [], "pact-of-the-blade")).toHaveLength(0);
    expect(activationsVisibles(bloc, [], "autre-regle")).toHaveLength(1);
  });
});

describe("V4-146 — l'Arme sacrée n'a plus de carte", () => {
  it("se prend dans l'outil d'attaque : la carte est cachée ; une autre activation de la même fiche resterait", () => {
    const bloc = { activations: [{ id: "sacred-weapon", label: { fr: "Arme sacrée" }, cost: { action: "none" as const, resources: [] }, targets: { kind: "self" as const }, effects: [], variants: null }], durable_effects: [] };
    expect(activationsVisibles(bloc, [], "devotion-sacred-weapon")).toHaveLength(0);
    expect(activationsVisibles(bloc, [], "autre-regle")).toHaveLength(1);
  });
});

describe("apercuDeReserve (V4-171, Survivance esquisse 1A)", () => {
  const reserve = [
    { action: "heal" as const, who: "target", amount: { op: "mul" as const, args: [{ op: "num" as const, value: 5 }, { op: "ref" as const, name: "class.level" }] as [FormulaNode, FormulaNode] }, up_to_half: true as const, pool: true as const },
  ];
  it("répartit dans l'ordre coché, chacune jusqu'à la moitié de son maximum", async () => {
    const { apercuDeReserve } = await import("./activationFiche");
    const a = apercuDeReserve(reserve, { "class.level": 4 }, [
      { id: "a", pv: { current: 2, max: 30 } },
      { id: "b" },
      { id: "c", pv: { current: 1, max: 20 } },
    ]);
    expect(a).toEqual({ reserve: 20, parts: [{ id: "a", soin: 13 }, { id: "b", soin: null }, { id: "c", soin: 7 }], reste: 0 });
  });
  it("rien sans réserve", async () => {
    const { apercuDeReserve } = await import("./activationFiche");
    expect(apercuDeReserve([{ action: "heal", who: "target", amount: { op: "num", value: 3 } }], {}, [{ id: "a" }])).toBeNull();
  });
});
