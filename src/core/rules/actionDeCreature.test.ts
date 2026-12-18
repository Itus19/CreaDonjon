import { describe, expect, it } from "vitest";
import { zCreatureActionPlay } from "../schemas/rule-blocks/creatureBlocks";
import { ajouterActionsTraduites } from "./traductionCreature";
import { incantationDuPnj } from "./npcSpells";
import { actionJouee, apparierTraduction, creatureEnFormeStandard, fusionnerTraduction, jeuDe, jeuDuTexte } from "./actionDeCreature";
import { npcSaveActionFromAction } from "./actionsDeSauvegarde";
import { creatureResourcesFrom } from "./creatureRecharge";
import { multiattaqueDesActions } from "./multiattaque";
import { npcAttackFromAction } from "./npcRolls";

// Le Dragon rouge adulte du SRD 5.2.1 (texte anglais tel qu'importé) et sa traduction officielle.
const REND = { id: "rend", name: "Rend", text: "Melee Attack Roll: +14, reach 10 ft. Hit: 13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage." };
const SOUFFLE = {
  id: "fire-breath",
  name: "Fire Breath (Recharge 5-6)",
  text: "Dexterity Saving Throw: DC 21, each creature in a 60-foot Cone. Failure: 59 (17d6) Fire damage. Success: Half damage.",
};
const MULTI = { id: "multiattack", name: "Multiattack", text: "The dragon makes three Rend attacks. It can replace one attack with a use of Spellcasting to cast Scorching Ray." };
const SORTS = { id: "spellcasting", name: "Spellcasting", text: "The dragon casts one of the following spells (spell save DC 20, +12 to hit with spell attacks): At Will: Command" };
const VOISINES = [MULTI, REND, SOUFFLE, SORTS];

describe("les actions de créature en briques (V4-60)", () => {
  it("lit une attaque : bonus, allonge, dégâts typés", () => {
    const play = jeuDuTexte(REND, VOISINES, "action");
    expect(zCreatureActionPlay.safeParse(play).success).toBe(true);
    expect(play.reach).toEqual({ value: 3, unit: "m" });
    const attaque = npcAttackFromAction({ ...REND, play });
    expect(attaque).toMatchObject({ melee: true, ranged: false, attackBonus: 14 });
    expect(attaque!.damage).toEqual([
      { count: 1, faces: 10, bonus: 8, type: "slashing" },
      { count: 2, faces: 4, bonus: 0, type: "fire" },
    ]);
  });

  it("lit un souffle : sauvegarde, cône, demi-dégâts, recharge 5-6", () => {
    const play = jeuDuTexte(SOUFFLE, VOISINES, "action");
    expect(zCreatureActionPlay.safeParse(play).success).toBe(true);
    expect(play.usage).toEqual({ kind: "recharge", min: 5, max: 6 });
    expect(play.targets).toEqual({ kind: "area", area: { shape: "cone", size: 18, origin: "self" } });
    const s = npcSaveActionFromAction({ ...SOUFFLE, play, text: "" });
    expect(s).toMatchObject({ ability: "dex", dc: 21, halfOnSuccess: true, failDamage: { count: 17, faces: 6, bonus: 0, type: "fire" } });
    expect(creatureResourcesFrom([{ ...SOUFFLE, name: "Souffle de feu", play }])[0]).toMatchObject({ recharge_roll: { min: 5, max: 6 } });
  });

  it("écrit la multiattaque en identifiants, que le moteur relit sous les noms traduits", () => {
    const play = jeuDuTexte(MULTI, VOISINES, "action");
    expect(play.multiattack?.options[0]!.steps).toEqual([{ attacks: ["rend"], count: 3 }]);
    expect(play.multiattack?.uses).toEqual(["spellcasting"]);
    const fr = [
      { id: "multiattack", name: "Attaques multiples", text: "…", play },
      { id: "rend", name: "Saignée", text: "Corps à corps : +14, allonge 3 m." },
    ];
    expect(multiattaqueDesActions(fr)?.options[0]!.steps).toEqual([{ attacks: ["Saignée"], count: 3 }]);
  });

  it("garde une action qu'il ne sait pas lire : son coût seul, rien de deviné", () => {
    const play = jeuDuTexte({ name: "Change Shape", text: "The dragon shape-shifts into a Humanoid or Beast." }, VOISINES, "action");
    expect(play).toEqual({ cost: "action" });
    expect(actionJouee(play)).toBe(false);
    expect(jeuDuTexte({ name: "Wing Attack (Costs 2 Actions)", text: "The dragon beats its wings." }, [], "legendary")).toEqual({ cost: "legendary", legendary_cost: 2 });
  });

  it("écrit l'incantation en briques, que le moteur relit sous un nom et un texte traduits (V4-135)", () => {
    const texte = "The dragon casts one of the following spells, requiring no Material components and using Charisma as the spellcasting ability (spell save DC 20, +12 to hit with spell attacks): At Will: Command (level 2 version), Detect Magic, Scorching Ray 1/Day: Fireball";
    const play = jeuDuTexte({ name: "Spellcasting", text: texte }, VOISINES, "action");
    expect(play.spellcasting).toEqual({
      ability: "cha",
      dc: 20,
      attack_bonus: 12,
      no_material: true,
      spells: [
        { key: "command", uses: null, level: 2 },
        { key: "detect-magic", uses: null },
        { key: "scorching-ray", uses: null },
        { key: "fireball", uses: 1 },
      ],
    });
    expect(actionJouee(play)).toBe(true);
    const lue = incantationDuPnj([{ name: "Incantation", text: "Le dragon lance l’un des sorts suivants (DD de sauvegarde 20) : À volonté : injonction", play }]);
    expect(lue).toMatchObject({ caracteristique: "cha", dd: 20, sansMateriel: true });
    expect(lue?.sorts.map((s) => s.key)).toEqual(["command", "detect-magic", "scorching-ray", "fireball"]);
    // Sans briques, un texte français ne donne pas de clé de sort : rien de deviné.
    expect(incantationDuPnj([{ name: "Incantation", text: "Le dragon lance l’un des sorts suivants : À volonté : injonction" }])).toBeNull();
  });

  it("lit une fiche saisie en français (SRD 5.2.1 officiel), sans briques", () => {
    const saignee = { name: "Saignée", text: "Corps à corps : +14, allonge 3 m. Touché : 13 (1d10 + 8) dégâts tranchants plus 5 (2d4) dégâts de feu." };
    expect(npcAttackFromAction(saignee)).toMatchObject({ attackBonus: 14, melee: true, damage: [{ count: 1, faces: 10, bonus: 8, type: "slashing" }, { type: "fire" }] });
    const souffle = { name: "Souffle de feu (recharge 5–6)", text: "JS Dextérité : DD 21, chaque créature dans un Cône de 18 m. Échec : 59 (17d6) dégâts de feu. Réussite : demi-dégâts." };
    expect(npcSaveActionFromAction(souffle)).toMatchObject({ ability: "dex", dc: 21, zone: { shape: "cone", size: 18 }, halfOnSuccess: true });
    const arc = { name: "Arc long", text: "Distance : +4, portée 45/180 m. Touché : 6 (1d8 + 2) dégâts perforants." };
    expect(jeuDe(arc, [arc])).toMatchObject({ range: { normal: { value: 45 }, long: { value: 180 } }, effects: [{ action: "attack", reach: "ranged" }] });
    const multi = { name: "Attaques multiples", text: "Le loup-garou effectue deux attaques de Griffe et une attaque de Morsure." };
    const voisines = [multi, { name: "Griffe", text: "" }, { name: "Morsure", text: "" }];
    expect(multiattaqueDesActions(voisines)?.options[0]!.steps).toEqual([
      { attacks: ["Griffe"], count: 2 },
      { attacks: ["Morsure"], count: 1 },
    ]);
  });

  it("préfère les briques au texte, et complète un coût seul par le texte", () => {
    const play = jeuDuTexte(REND, VOISINES, "action");
    expect(jeuDe({ ...REND, text: "illisible", play }, VOISINES)).toBe(play);
    expect(jeuDe({ ...REND, play: { cost: "bonus" } }, VOISINES)).toMatchObject({ cost: "bonus", effects: [{ action: "attack" }] });
  });
});

describe("la traduction ne porte que les mots (V4-60)", () => {
  const base = { actions: [
    { id: "multiattack", name: "Multiattack", description: MULTI.text, play: { cost: "action" } },
    { id: "rend", name: "Rend", description: REND.text, attack_bonus: 14 },
    { id: "fire-breath", name: "Fire Breath (Recharge 5-6)", description: SOUFFLE.text, play: { cost: "action", usage: { kind: "recharge", min: 5, max: 6 } } },
    { id: "spellcasting", name: "Spellcasting", description: "(spell save DC 20, +12 to hit with spell attacks)" },
  ] };
  // L'ordre du texte français du SRD : Incantation avant Souffle de feu, et des dégâts recopiés à tort.
  const fr = { actions: [
    { name: "Attaques multiples", description: "Le dragon effectue trois attaques de Saignée." },
    { name: "Saignée", description: "Corps à corps : +14, allonge 3 m. Touché : 13 (1d10 + 8) dégâts tranchants plus 5 (2d4) dégâts de feu." },
    { name: "Incantation", description: "(DD de sauvegarde 20, +12 pour toucher)", damage: [{ dice: { op: "dice", count: 17, faces: 6 } }] },
    { name: "Souffle de feu (recharge 5–6)", description: "JS Dextérité : DD 21, chaque créature dans un Cône de 18 m. Échec : 59 (17d6) dégâts de feu." },
  ] };

  it("apparie par les nombres, pas par la position", () => {
    expect(apparierTraduction(base.actions, fr.actions)).toEqual([0, 1, 3, 2]);
  });

  it("garde de la base ce que le moteur joue, prend les mots de la traduction", () => {
    const f = fusionnerTraduction("actions", base, fr) as { actions: Record<string, unknown>[] };
    expect(f.actions.map((a) => a.name)).toEqual(["Attaques multiples", "Saignée", "Souffle de feu (recharge 5–6)", "Incantation"]);
    expect(f.actions[2]).toMatchObject({ id: "fire-breath", play: { usage: { kind: "recharge" } } });
    expect(f.actions[3]!.damage).toBeUndefined();
  });

  it("apparie par identifiant quand la traduction le porte", () => {
    expect(apparierTraduction(base.actions, [{ id: "rend", name: "Saignée" }])).toEqual([-1, 0, -1, -1]);
  });

  it("apparie une traduction mêlée : les entrées ajoutées par identifiant, les anciennes par leurs nombres (V4-135)", () => {
    const avecReaction = [...base.actions, { id: "tail-swipe", name: "Tail Swipe", description: "…", play: { cost: "reaction" } }];
    const traduit = [...fr.actions, { id: "tail-swipe", name: "Balayage caudal", description: "…" }];
    expect(apparierTraduction(avecReaction, traduit)).toEqual([0, 1, 3, 2, 4]);
  });

  it("verse les actions bonus, réactions et légendaires traduites, sans doublon au second passage", () => {
    const ajout = { reactions: [{ id: "tail-swipe", name: "Balayage caudal", desc: "…" }], legendary_actions: [{ id: "pounce", name: "Assaut incisif", desc: "…" }] };
    const une = ajouterActionsTraduites({ actions: fr }, ajout);
    const deux = ajouterActionsTraduites(une, ajout);
    expect(deux).toEqual(une);
    expect((une.actions as { actions: unknown[] }).actions).toHaveLength(5);
    expect(une.legendary_actions).toEqual({ actions: [{ id: "pounce", name: "Assaut incisif", description: "…" }] });
  });

  it("bâtit la traduction d'une créature ajoutée : traits, actions, puis réactions à la suite (V4-139)", () => {
    const ajout = {
      traits: [{ id: "flyby", name: "Repli aérien", desc: "…" }],
      actions: [{ id: "bite", name: "Morsure", desc: "…" }],
      reactions: [{ id: "riposte", name: "Parade-riposte", desc: "…" }],
    };
    const blocs = ajouterActionsTraduites({}, ajout);
    expect(blocs.traits).toEqual({ traits: [{ id: "flyby", name: "Repli aérien", description: "…" }] });
    expect((blocs.actions as { actions: { id: string }[] }).actions.map((a) => a.id)).toEqual(["bite", "riposte"]);
    expect(ajouterActionsTraduites(blocs, ajout)).toEqual(blocs);
  });
});

describe("remettre une fiche personnelle dans la forme standard (V4-60)", () => {
  const rows = [
    { block_type: "stat_block", schema_version: 1, data: { size: "Medium", speed: { walk: "9 m", fly: "9 m (stationnaire)" } } },
    { block_type: "traits", schema_version: 1, data: { traits: [{ name: "Résistance (2/jour)", description: "…" }] } },
    { block_type: "actions", schema_version: 1, data: { actions: [{ name: "Coup", description: "Corps à corps : +5, allonge 1,50 m. Touché : 7 (1d8 + 3) dégâts contondants." }] } },
  ];
  it("type les vitesses, donne un id et des briques aux actions, un usage aux traits", () => {
    const changes = creatureEnFormeStandard(rows);
    expect(changes.map((c) => c.index)).toEqual([0, 1, 2]);
    expect(changes[0]).toMatchObject({ schema_version: 2, data: { speed: { walk: { value: 9, unit: "m" }, fly: { value: 9, unit: "m" }, hover: true } } });
    expect(changes[1]!.data).toMatchObject({ traits: [{ id: "resistance", usage: { kind: "per_day", times: 2 } }] });
    expect(changes[2]!.data).toMatchObject({ actions: [{ id: "coup", play: { cost: "action", reach: { value: 1.5 }, effects: [{ action: "attack" }] } }] });
  });
  it("ne change plus rien une fois convertie", () => {
    const apres = rows.map((r, i) => {
      const c = creatureEnFormeStandard(rows).find((x) => x.index === i);
      return c ? { ...r, schema_version: c.schema_version, data: c.data } : r;
    });
    expect(creatureEnFormeStandard(apres)).toEqual([]);
  });
});

describe("une fiche saisie à la main, au format court (V4-60)", () => {
  it("lit l'attaque sans deux-points ni « dégâts », au corps à corps ou à distance", () => {
    const javeline = { name: "Javeline", text: "corps à corps ou à distance +3, allonge 1,50 m ou portée 9/36 m, une cible ; 4 (1d6 + 1) perforants." };
    expect(npcAttackFromAction(javeline)).toMatchObject({ melee: true, ranged: true, attackBonus: 3, damage: [{ count: 1, faces: 6, bonus: 1, type: "piercing" }] });
    expect(jeuDe(javeline, [javeline])).toMatchObject({ reach: { value: 1.5 }, range: { normal: { value: 9 }, long: { value: 36 } } });
    const tentacule = { name: "Tentacule", text: "corps à corps +4, allonge 1,50 m ; 4 (1d4 + 2) dégâts d'acide." };
    expect(npcAttackFromAction(tentacule)?.damage).toEqual([{ count: 1, faces: 4, bonus: 2, type: "acid" }]);
  });
  it("lit une multiattaque à deux variantes", () => {
    const actions = [{ name: "Attaques multiples", text: "deux attaques de Poing ou deux de Javeline." }, { name: "Poing", text: "" }, { name: "Javeline", text: "" }];
    expect(multiattaqueDesActions(actions)?.options).toEqual([{ steps: [{ attacks: ["Poing"], count: 2 }] }, { steps: [{ attacks: ["Javeline"], count: 2 }] }]);
  });
});

describe("une nuée qui frappe dans son espace (« reach 0 ft. »)", () => {
  it("n'écrit pas d'allonge nulle, que la brique refuserait", () => {
    const play = jeuDuTexte({ name: "Bites", text: "Melee Weapon Attack: +3 to hit, reach 0 ft., one creature in the swarm's space. Hit: 7 (2d6) piercing damage." }, [], "action");
    expect(play.reach).toBeUndefined();
    expect(zCreatureActionPlay.safeParse(play).success).toBe(true);
  });
});

describe("V4-184 — un sort lancé « using the same spellcasting ability as Spellcasting »", () => {
  const base = jeuDuTexte({ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Detect Magic, Light" }, [], "action").spellcasting;

  it("reprend la caractéristique et le DD de l'incantation (Foulée brumeuse, Magie protectrice)", () => {
    expect(jeuDuTexte({ name: "Misty Step (3/Day)", text: "The mage casts Misty Step, using the same spellcasting ability as Spellcasting." }, [], "bonus", base).spellcasting).toEqual({ ability: "int", dc: 14, spells: [{ key: "misty-step", uses: null }] });
    expect(jeuDuTexte({ name: "Protective Magic (3/Day)", text: "The mage casts Counterspell or Shield in response to the spell's trigger, using the same spellcasting ability as Spellcasting." }, [], "reaction", base).spellcasting?.spells.map((s) => s.key)).toEqual(["counterspell", "shield"]);
    expect(jeuDe({ name: "Misty Step (3/Day)", text: "The mage casts Misty Step, using the same spellcasting ability as Spellcasting.", play: { cost: "bonus" } }, [], "bonus", base).spellcasting?.spells[0]?.key).toBe("misty-step");
  });

  it("ne lit pas un sort lancé sous une condition (« While on the Ethereal Plane »)", () => {
    expect(jeuDuTexte({ name: "Nightmare Haunting (1/Day)", text: "While on the Ethereal Plane, the hag casts Dream, using the same spellcasting ability as Spellcasting." }, [], "action", base).spellcasting).toBeUndefined();
  });
});
