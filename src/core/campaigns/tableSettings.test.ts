import { describe, expect, it } from "vitest";
import { DEFAULT_RECIT } from "./recit";
import { DEFAULT_TABLE_SETTINGS, estEnReserve, mayPlayerChange, planVisibleAuxJoueuses, mergeTableSettings, parseTableSettings, sheetControls, showsRemotePlay, withPlayStyle, zCampaignTableSettings } from "./tableSettings";

describe("réglages de table (V3.1-108, ADR 0036 §5 et 0043)", () => {
  it("donne les valeurs par défaut décidées à une colonne vide", () => {
    expect(parseTableSettings({})).toEqual({
      inspiration_max: 1,
      monstres_devoiles: {},
      play_style: "table",
      players_level: true,
      player_can_edit: { conditions: false, inspiration: false, hp: true, currency: true, spell_slots: true, hit_dice: true },
      reserve: [],
      solo_show_outcome: false,
      recit: DEFAULT_RECIT,
      solo_permadeath: false,
      solo_hunger_thirst: false,
      solo_costly_components: false,
      solo_lifestyle: null,
      solo_intrigue_density: "ordinary",
      solo_road_danger: "normal",
      solo_nature_names: "world",
      solo_destiny: "notable",
      world_seed: 0,
      source_world_id: null,
      save_base: null,
      descendue: null,
      sources: null,
      birth: { channeling: "learned", gift_budget: 3, starting_hours: null },
      remote_plan_shown: false,
      player_can_end_turn: true,
      harmonisation: null,
      aging: true,
      gods: "answer",
    });
    expect(DEFAULT_TABLE_SETTINGS.player_can_edit.hp).toBe(true);
  });

  it("la vieillesse joue par défaut, se coupe et se rallume (V5-28)", () => {
    expect(parseTableSettings({ aging: "non" }).aging).toBe(true);
    const coupee = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { aging: false });
    expect(parseTableSettings(coupee).aging).toBe(false);
    expect(mergeTableSettings(coupee, {}).aging).toBe(false);
    // V5-34 : les dieux, de même.
    expect(parseTableSettings(mergeTableSettings(DEFAULT_TABLE_SETTINGS, { gods: "silent" })).gods).toBe("silent");
    expect(parseTableSettings({ gods: "parfois" }).gods).toBe("answer");
  });

  it("complète un réglage partiel champ par champ", () => {
    const s = parseTableSettings({ inspiration_max: 3, player_can_edit: { hp: false } });
    expect(s.inspiration_max).toBe(3);
    expect(s.player_can_edit).toEqual({ conditions: false, inspiration: false, hp: false, currency: true, spell_slots: true, hit_dice: true });
  });

  it("une valeur illisible retombe sur les défauts, jamais sur « tout permis »", () => {
    expect(parseTableSettings("n'importe quoi")).toEqual(DEFAULT_TABLE_SETTINGS);
    expect(parseTableSettings({ player_can_edit: { hp: "oui" } }).player_can_edit.hp).toBe(true);
    expect(parseTableSettings(null)).toEqual(DEFAULT_TABLE_SETTINGS);
  });

  it("le schéma d'écriture refuse une clé inconnue et une borne hors limite", () => {
    expect(zCampaignTableSettings.safeParse({ player_can_edit: { xp: true } }).success).toBe(false);
    expect(zCampaignTableSettings.safeParse({ inspiration_max: 0 }).success).toBe(false);
    expect(zCampaignTableSettings.safeParse({ inspiration_max: 6 }).success).toBe(false);
    expect(zCampaignTableSettings.safeParse({ inspiration_max: 2, player_can_edit: { conditions: true } }).success).toBe(true);
  });
});

describe("mayPlayerChange", () => {
  const s = parseTableSettings({ player_can_edit: { hp: false } });

  it("le MJ change tout, interrupteur coupé ou non", () => {
    expect(mayPlayerChange("hp", s, { callerIsGm: true })).toBe(true);
    expect(mayPlayerChange("inspiration", s, { callerIsGm: true })).toBe(true);
  });

  it("une joueuse suit les interrupteurs", () => {
    expect(mayPlayerChange("hp", s, { callerIsGm: false })).toBe(false);
    expect(mayPlayerChange("inspiration", s, { callerIsGm: false })).toBe(false);
    expect(mayPlayerChange("hit_dice", s, { callerIsGm: false })).toBe(true);
  });
});

describe("mergeTableSettings", () => {
  it("ne change que ce que le réglage partiel nomme", () => {
    const merged = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { player_can_edit: { inspiration: true } });
    expect(merged.player_can_edit).toEqual({ ...DEFAULT_TABLE_SETTINGS.player_can_edit, inspiration: true });
    expect(merged.inspiration_max).toBe(1);
  });

  it("une valeur absente n'efface jamais un interrupteur", () => {
    const merged = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { player_can_edit: { hp: undefined } });
    expect(merged.player_can_edit.hp).toBe(true);
  });
});

describe("sheetControls (V3.1-109)", () => {
  const tout = { conditions: true, inspiration: true, hp: true, currency: true, spell_slots: true, hit_dice: true };

  it("la joueuse : les interrupteurs de la campagne, champ par champ", () => {
    expect(sheetControls(DEFAULT_TABLE_SETTINGS, { callerIsGm: false })).toEqual(DEFAULT_TABLE_SETTINGS.player_can_edit);
  });

  it("le MJ garde toutes les commandes, quels que soient les interrupteurs", () => {
    const fermes = { ...DEFAULT_TABLE_SETTINGS, player_can_edit: { ...tout, hp: false, currency: false } };
    expect(sheetControls(fermes, { callerIsGm: true })).toEqual(tout);
  });

  it("hors campagne, pas de table, donc pas d'interrupteur", () => {
    expect(sheetControls(null, { callerIsGm: false })).toEqual(tout);
  });

  it("rend une copie : la modifier ne touche pas aux réglages", () => {
    const controles = sheetControls(DEFAULT_TABLE_SETTINGS, { callerIsGm: false });
    controles.hp = false;
    expect(DEFAULT_TABLE_SETTINGS.player_can_edit.hp).toBe(true);
  });
});

describe("la façon de jouer (ADR 0103)", () => {
  it("se lit, retombe sur « à table » si illisible", () => {
    expect(parseTableSettings({ play_style: "remote" }).play_style).toBe("remote");
    expect(parseTableSettings({ play_style: "partout" }).play_style).toBe("table");
  });

  it("ne passe jamais par le schéma d'écriture commun, ni ne bouge au passage d'un autre réglage", () => {
    expect(zCampaignTableSettings.safeParse({ play_style: "remote" }).success).toBe(false);
    const distance = withPlayStyle(DEFAULT_TABLE_SETTINGS, "remote");
    expect(mergeTableSettings(distance, { inspiration_max: 2 }).play_style).toBe("remote");
  });

  it("l'écran à distance existe pour « à distance » et « les deux »", () => {
    expect(showsRemotePlay(withPlayStyle(DEFAULT_TABLE_SETTINGS, "table"))).toBe(false);
    expect(showsRemotePlay(withPlayStyle(DEFAULT_TABLE_SETTINGS, "remote"))).toBe(true);
    expect(showsRemotePlay(withPlayStyle(DEFAULT_TABLE_SETTINGS, "both"))).toBe(true);
  });
});

describe("les PJ en réserve (AG-14)", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  it("se lisent comme une liste d'identifiants, sans doublon ni valeur illisible", () => {
    expect(parseTableSettings({ reserve: [A, A, 42, "pas-un-id", B] }).reserve).toEqual([A, B]);
    expect(parseTableSettings({ reserve: "x" }).reserve).toEqual([]);
  });
  it("s'écrivent d'un bloc, et ne touchent ni à la façon de jouer ni aux autres réglages", () => {
    expect(zCampaignTableSettings.safeParse({ reserve: [A] }).success).toBe(true);
    expect(zCampaignTableSettings.safeParse({ reserve: ["pas-un-id"] }).success).toBe(false);
    const distance = withPlayStyle(DEFAULT_TABLE_SETTINGS, "remote");
    const apres = mergeTableSettings(distance, { reserve: [A] });
    expect(apres.reserve).toEqual([A]);
    expect(apres.play_style).toBe("remote");
    expect(mergeTableSettings(apres, { inspiration_max: 2 }).reserve).toEqual([A]);
  });
  it("dit si un PJ est en réserve", () => {
    const s = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { reserve: [A] });
    expect(estEnReserve(s, A)).toBe(true);
    expect(estEnReserve(s, B)).toBe(false);
  });
});

describe("le niveau « Joueurs » (AG-10)", () => {
  it("est utilisé par défaut, et une valeur illisible le garde", () => {
    expect(parseTableSettings({}).players_level).toBe(true);
    expect(parseTableSettings({ players_level: "non" }).players_level).toBe(true);
    expect(parseTableSettings({ players_level: false }).players_level).toBe(false);
  });
  it("se coupe par le schéma d'écriture, sans toucher au reste", () => {
    expect(zCampaignTableSettings.safeParse({ players_level: false }).success).toBe(true);
    const coupe = mergeTableSettings(withPlayStyle(DEFAULT_TABLE_SETTINGS, "remote"), { players_level: false });
    expect(coupe.players_level).toBe(false);
    expect(coupe.play_style).toBe("remote");
    expect(mergeTableSettings(coupe, { inspiration_max: 2 }).players_level).toBe(false);
  });
});

describe("le DD et l'issue des jets dans le solo (V3.2-20)", () => {
  it("sont masqués par défaut, et une valeur illisible les garde masqués", () => {
    expect(parseTableSettings({}).solo_show_outcome).toBe(false);
    expect(parseTableSettings({ solo_show_outcome: "oui" }).solo_show_outcome).toBe(false);
    expect(parseTableSettings({ solo_show_outcome: true }).solo_show_outcome).toBe(true);
  });
  it("s'affichent par le schéma d'écriture, sans toucher au reste", () => {
    expect(zCampaignTableSettings.safeParse({ solo_show_outcome: true }).success).toBe(true);
    expect(zCampaignTableSettings.safeParse({ solo_show_outcome: "oui" }).success).toBe(false);
    const montre = mergeTableSettings(withPlayStyle(DEFAULT_TABLE_SETTINGS, "remote"), { solo_show_outcome: true });
    expect(montre.solo_show_outcome).toBe(true);
    expect(montre.play_style).toBe("remote");
    expect(mergeTableSettings(montre, { inspiration_max: 2 }).solo_show_outcome).toBe(true);
  });
});

describe("la mort et la survie du solo (V3.2-91, 105, 106)", () => {
  it("par défaut : revenir avant le coup fatal est permis, faim et soif coupées ; une valeur illisible ne change rien", () => {
    const s = parseTableSettings({ solo_permadeath: "oui", solo_hunger_thirst: 1 });
    expect(s.solo_permadeath).toBe(false);
    expect(s.solo_hunger_thirst).toBe(false);
  });
  it("se règlent par le schéma d'écriture, en cours de partie comme au départ", () => {
    expect(zCampaignTableSettings.safeParse({ solo_permadeath: true, solo_hunger_thirst: true }).success).toBe(true);
    const s = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { solo_permadeath: true, solo_hunger_thirst: true });
    expect(s.solo_permadeath).toBe(true);
    expect(s.solo_hunger_thirst).toBe(true);
    expect(mergeTableSettings(s, { inspiration_max: 2 }).solo_hunger_thirst).toBe(true);
  });
});

describe("les composantes coûteuses (V3.2-222)", () => {
  it("coupées par défaut, une valeur illisible ne les allume pas ; se règlent en cours de partie", () => {
    expect(parseTableSettings({}).solo_costly_components).toBe(false);
    expect(parseTableSettings({ solo_costly_components: "oui" }).solo_costly_components).toBe(false);
    expect(zCampaignTableSettings.safeParse({ solo_costly_components: true }).success).toBe(true);
    const s = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { solo_costly_components: true });
    expect(s.solo_costly_components).toBe(true);
    expect(mergeTableSettings(s, { inspiration_max: 2 }).solo_costly_components).toBe(true);
  });
});

describe("le train de vie (V4-97)", () => {
  it("coupé par défaut, un palier inconnu ne l'allume pas ; se règle et se coupe en cours de partie", () => {
    expect(parseTableSettings({}).solo_lifestyle).toBeNull();
    expect(parseTableSettings({ solo_lifestyle: "royal" }).solo_lifestyle).toBeNull();
    expect(zCampaignTableSettings.safeParse({ solo_lifestyle: "royal" }).success).toBe(false);
    const s = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { solo_lifestyle: "modeste" });
    expect(s.solo_lifestyle).toBe("modeste");
    expect(mergeTableSettings(s, { inspiration_max: 2 }).solo_lifestyle).toBe("modeste");
    expect(mergeTableSettings(s, { solo_lifestyle: null }).solo_lifestyle).toBeNull();
  });
});

describe("densité d'intrigues et destinée (V3.2-113)", () => {
  it("par défaut ordinaire et remarquable ; une valeur inconnue retombe sur le défaut", () => {
    const s = parseTableSettings({ solo_intrigue_density: "folle", solo_destiny: 3 });
    expect(s.solo_intrigue_density).toBe("ordinary");
    // V3.2-226 : un réglage des routes inconnu retombe sur « normal ».
    expect(parseTableSettings({ solo_road_danger: "mortel" }).solo_road_danger).toBe("normal");
    expect(parseTableSettings({ solo_road_danger: "perilous" }).solo_road_danger).toBe("perilous");
    expect(s.solo_destiny).toBe("notable");
    expect(parseTableSettings({ solo_intrigue_density: "calm", solo_destiny: "chosen" })).toMatchObject({ solo_intrigue_density: "calm", solo_destiny: "chosen" });
  });
  it("se règlent par le schéma d'écriture, en cours de partie comme au départ ; une valeur hors liste est refusée", () => {
    expect(zCampaignTableSettings.safeParse({ solo_intrigue_density: "turbulent", solo_destiny: "heroic" }).success).toBe(true);
    expect(zCampaignTableSettings.safeParse({ solo_destiny: "dieu" }).success).toBe(false);
    const s = mergeTableSettings(DEFAULT_TABLE_SETTINGS, { solo_intrigue_density: "turbulent", solo_destiny: "heroic" });
    expect(s).toMatchObject({ solo_intrigue_density: "turbulent", solo_destiny: "heroic" });
    expect(mergeTableSettings(s, { solo_permadeath: true }).solo_destiny).toBe("heroic");
  });
});

describe("la graine du monde (V3.2-90)", () => {
  it("se lit ; absente ou illisible, elle vaut 0 (aucune graine, les tirages d'avant)", () => {
    expect(parseTableSettings({ world_seed: 42 }).world_seed).toBe(42);
    expect(parseTableSettings({}).world_seed).toBe(0);
    expect(parseTableSettings({ world_seed: -3 }).world_seed).toBe(0);
    expect(parseTableSettings({ world_seed: "42" }).world_seed).toBe(0);
    expect(parseTableSettings({ world_seed: 2 ** 32 }).world_seed).toBe(0);
  });

  it("ne passe jamais par le schéma d'écriture, ni ne bouge au passage d'un autre réglage", () => {
    expect(zCampaignTableSettings.safeParse({ world_seed: 7 }).success).toBe(false);
    const courant = parseTableSettings({ world_seed: 42 });
    expect(mergeTableSettings(courant, { solo_show_outcome: true }).world_seed).toBe(42);
  });
});

describe("le monde source d'une partie (V3.2-89, ADR 0126)", () => {
  const source = "3f2b6c1e-9a4d-4e8b-8c1a-2b3c4d5e6f70";
  it("se lit ; absent ou illisible, il vaut null", () => {
    expect(parseTableSettings({ source_world_id: source }).source_world_id).toBe(source);
    expect(parseTableSettings({}).source_world_id).toBeNull();
    expect(parseTableSettings({ source_world_id: "pas-un-uuid" }).source_world_id).toBeNull();
  });

  it("ne passe jamais par le schéma d'écriture, ni ne bouge au passage d'un autre réglage", () => {
    expect(zCampaignTableSettings.safeParse({ source_world_id: source }).success).toBe(false);
    expect(mergeTableSettings(parseTableSettings({ source_world_id: source }), { players_level: false }).source_world_id).toBe(source);
  });
});

describe("la version dont part la partie (V3.2-239, ADR 0140)", () => {
  const base = { turn: 12, head: "3f2b6c1e-9a4d-4e8b-8c1a-2b3c4d5e6f70" };
  it("se lit ; absente ou illisible, elle vaut null", () => {
    expect(parseTableSettings({ save_base: base }).save_base).toEqual(base);
    expect(parseTableSettings({ save_base: { turn: 0, head: null } }).save_base).toEqual({ turn: 0, head: null });
    expect(parseTableSettings({}).save_base).toBeNull();
    expect(parseTableSettings({ save_base: { turn: -1, head: null } }).save_base).toBeNull();
    expect(parseTableSettings({ save_base: { turn: 3, head: "x" } }).save_base).toBeNull();
  });

  it("ne passe jamais par le schéma d'écriture, ni ne bouge au passage d'un autre réglage", () => {
    expect(zCampaignTableSettings.safeParse({ save_base: base }).success).toBe(false);
    expect(mergeTableSettings(parseTableSettings({ save_base: base }), { players_level: false }).save_base).toEqual(base);
  });
});

describe("le plan montré aux joueuses (V4-174)", () => {
  it("est coupé par défaut et se règle par le schéma d'écriture", () => {
    expect(parseTableSettings({}).remote_plan_shown).toBe(false);
    expect(zCampaignTableSettings.safeParse({ remote_plan_shown: true }).success).toBe(true);
    expect(mergeTableSettings(parseTableSettings({}), { remote_plan_shown: true }).remote_plan_shown).toBe(true);
    expect(mergeTableSettings(parseTableSettings({ remote_plan_shown: true }), { players_level: false }).remote_plan_shown).toBe(true);
  });
  it("ne cache le plan qu'à distance, tant que le MJ ne l'a pas montré", () => {
    expect(planVisibleAuxJoueuses(parseTableSettings({ play_style: "remote" }))).toBe(false);
    expect(planVisibleAuxJoueuses(parseTableSettings({ play_style: "remote", remote_plan_shown: true }))).toBe(true);
    expect(planVisibleAuxJoueuses(parseTableSettings({ play_style: "table" }))).toBe(true);
    expect(planVisibleAuxJoueuses(parseTableSettings({ play_style: "both" }))).toBe(true);
  });
});

describe("finir son tour depuis son écran (V4-170)", () => {
  it("est permis par défaut ; seul un « false » écrit le coupe", () => {
    expect(parseTableSettings({}).player_can_end_turn).toBe(true);
    expect(parseTableSettings({ player_can_end_turn: "non" }).player_can_end_turn).toBe(true);
    expect(parseTableSettings({ player_can_end_turn: false }).player_can_end_turn).toBe(false);
    expect(zCampaignTableSettings.safeParse({ player_can_end_turn: false }).success).toBe(true);
    expect(mergeTableSettings(parseTableSettings({}), { player_can_end_turn: false }).player_can_end_turn).toBe(false);
    expect(mergeTableSettings(parseTableSettings({ player_can_end_turn: false }), { players_level: false }).player_can_end_turn).toBe(false);
  });
});

describe("le nom des plantes et des bêtes (V4-76)", () => {
  it("celui du monde par défaut ; une valeur illisible le garde, et il se règle en cours de partie", () => {
    expect(parseTableSettings({ solo_nature_names: "latin" }).solo_nature_names).toBe("world");
    const patch = zCampaignTableSettings.parse({ solo_nature_names: "real" });
    expect(mergeTableSettings(DEFAULT_TABLE_SETTINGS, patch)).toEqual({ ...DEFAULT_TABLE_SETTINGS, solo_nature_names: "real" });
    expect(zCampaignTableSettings.safeParse({ solo_nature_names: "latin" }).success).toBe(false);
  });
});

describe("les sources des domaines (V4-416)", () => {
  it("posées à la création : lues, gardées par un autre réglage, jamais écrites en jeu", () => {
    const partie = parseTableSettings({ sources: { longevite: "monde" } });
    expect(partie.sources).toEqual({ longevite: "monde" });
    expect(mergeTableSettings(partie, { solo_permadeath: true }).sources).toEqual({ longevite: "monde" });
    expect(zCampaignTableSettings.safeParse({ sources: { longevite: "regles" } }).success).toBe(false);
    expect(parseTableSettings({ sources: { magie: "ailleurs" } }).sources).toBeNull();
  });
  it("V5-37 : ce que fixe la naissance se lit, reste, et ne s'écrit jamais en jeu", () => {
    const partie = parseTableSettings({ birth: { channeling: "reserved", gift_budget: 5, starting_hours: 4_000 } });
    expect(partie.birth).toEqual({ channeling: "reserved", gift_budget: 5, starting_hours: 4_000 });
    expect(mergeTableSettings(partie, { solo_permadeath: true }).birth).toEqual(partie.birth);
    expect(zCampaignTableSettings.safeParse({ birth: { channeling: "common" } }).success).toBe(false);
    expect(parseTableSettings({ birth: { channeling: "tous" } }).birth).toEqual(DEFAULT_TABLE_SETTINGS.birth);
  });
});
