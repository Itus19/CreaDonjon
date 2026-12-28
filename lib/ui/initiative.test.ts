import { describe, expect, it } from "vitest";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import {
  interventionDivineProposee,
  connaitLaCrosse,
  connaitLeCoupAuBut,
  aurasADire,
  actionsDeMonstre,
  choixDuBarbare,
  choixDuMoine,
  choixDuMagicien,
  sortsSansEmplacement,
  lancablesDeMonstre,
  ciblesCocheesDOffice,
  zoneDuSort,
  adversairesSansInitiative,
  appliquerPv,
  classerSort,
  corpsJetCible,
  corpsJetJoueur,
  demandeDegatsApres,
  desDeLaFormule,
  effetDesChanges,
  formeDe,
  invocateurDe,
  estUneArme,
  fractionsAnneau,
  joueusesEnAttente,
  libellePv,
  menaceRestante,
  nomOrigine,
  ordonner,
  pasInitiative,
  peutCommencerRound,
  phaseDe,
  sortieDepuisJetCible,
  tousAdversairesVaincus,
  validationMjRequise,
} from "./initiative";

function participant(extra: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow {
  return {
    combat_id: "c1",
    source_kind: "statblock",
    entity_id: null,
    rule_key: null,
    label: extra.id,
    initiative: null,
    ac: 12,
    hp_max: 10,
    hp_current: 10,
    temp_hp: 0,
    conditions: [],
    concentration: null,
    resources_used: {},
    turn_usage: { reaction_at: null, once: {} },
    is_ally: false,
    display_order: 0,
    created_at: "2026-10-24T00:00:00Z",
    pos_x: null,
    pos_y: null,
    hidden_from_players: false,
    stealth_total: null,
    form: null,
    summoned_by: null,
    controlled_by: null,
    source_rule_key: null,
    ...extra,
  };
}

const pj = (id: string, extra: Partial<CombatParticipantRow> = {}) =>
  participant({ id, source_kind: "entity", entity_id: `e-${id}`, is_ally: true, ...extra });

describe("aurasADire (V4-146, esquisse A)", () => {
  const aldric = pj("aldric");
  const lia = pj("lia");
  const gob = participant({ id: "gob" });
  const tous = [aldric, lia, gob];

  it("offre chaque porteur à un allié sans jeton, jamais à lui-même ni à un adversaire", () => {
    expect(aurasADire(lia, tous, ["aldric"]).map((q) => q.id)).toEqual(["aldric"]);
    expect(aurasADire(aldric, tous, ["aldric"])).toEqual([]);
    expect(aurasADire(gob, tous, ["aldric"])).toEqual([]);
    expect(aurasADire(lia, tous, [])).toEqual([]);
  });

  it("V4-149 : sur un adversaire, seulement le porteur dont le Nimbe sacré est allumé", () => {
    expect(aurasADire(gob, tous, ["aldric"], ["aldric"]).map((q) => q.id)).toEqual(["aldric"]);
    expect(aurasADire(gob, tous, ["aldric", "lia"], ["aldric"]).map((q) => q.id)).toEqual(["aldric"]);
    expect(aurasADire(gob, tous, ["aldric"], [])).toEqual([]);
    // un allié garde tous les porteurs
    expect(aurasADire(lia, tous, ["aldric"], []).map((q) => q.id)).toEqual(["aldric"]);
  });

  it("posés tous deux, le plan mesure : rien à dire, sauf une pastille déjà allumée, pour l'éteindre", () => {
    const poses = [pj("aldric", { pos_x: 0, pos_y: 0 }), pj("lia", { pos_x: 3, pos_y: 0 })];
    expect(aurasADire(poses[1]!, poses, ["aldric"])).toEqual([]);
    const allumee = pj("lia", { pos_x: 3, pos_y: 0, in_aura_of: ["aldric"] });
    expect(aurasADire(allumee, [poses[0]!, allumee], ["aldric"]).map((q) => q.id)).toEqual(["aldric"]);
    // un seul posé : la pastille reste offerte
    expect(aurasADire(pj("lia", { pos_x: 3, pos_y: 0 }), [aldric, lia], ["aldric"]).map((q) => q.id)).toEqual(["aldric"]);
  });
});

describe("phaseDe", () => {
  it("reconnaît les cinq statuts et se replie sur « draft » pour une valeur inconnue", () => {
    expect(phaseDe("rolling")).toBe("rolling");
    expect(phaseDe("paused")).toBe("paused");
    expect(phaseDe("ended")).toBe("ended");
    expect(phaseDe("n'importe quoi")).toBe("draft");
  });
});

describe("ordonner", () => {
  it("trie par initiative décroissante, les sans-score en dernier, égalité par ordre d'ajout", () => {
    const rows = [
      participant({ id: "a", initiative: 10, display_order: 0 }),
      participant({ id: "b", initiative: null, display_order: 1 }),
      participant({ id: "c", initiative: 15, display_order: 2 }),
      participant({ id: "d", initiative: 10, display_order: 3 }),
    ];
    expect(ordonner(rows).map((p) => p.id)).toEqual(["c", "a", "d", "b"]);
  });
});

describe("qui manque", () => {
  const rows = [
    pj("p1", { initiative: 14 }),
    pj("p2"),
    participant({ id: "g1" }),
    participant({ id: "g2", initiative: 9 }),
  ];
  it("les joueuses en attente sont les PJ sans score", () => {
    expect(joueusesEnAttente(rows).map((p) => p.id)).toEqual(["p2"]);
  });
  it("les adversaires sans score sont les non-PJ sans score", () => {
    expect(adversairesSansInitiative(rows).map((p) => p.id)).toEqual(["g1"]);
  });
  it("le Round 1 attend que tout le monde ait un score, et au moins un participant", () => {
    expect(peutCommencerRound(rows)).toBe(false);
    expect(peutCommencerRound([pj("p1", { initiative: 3 }), participant({ id: "g", initiative: 5 })])).toBe(true);
    expect(peutCommencerRound([])).toBe(false);
  });
});

describe("menaceRestante", () => {
  const xp = { gob: 50, worg: 100 };
  it("rapporte l'XP des adversaires debout à celle de tous les adversaires", () => {
    const rows = [
      participant({ id: "w", rule_key: "worg" }),
      participant({ id: "g1", rule_key: "gob", hp_current: 0 }),
      participant({ id: "g2", rule_key: "gob" }),
      pj("p1"),
    ];
    expect(menaceRestante(rows, xp)).toEqual({ restant: 150, total: 200, pourcent: 75 });
  });
  it("ignore les adversaires sans XP connue (saisie libre) et rend null sans rien à mesurer", () => {
    expect(menaceRestante([participant({ id: "x", source_kind: "custom" }), pj("p1")], xp)).toBeNull();
  });
  it("un adversaire sans PV connus compte comme debout", () => {
    const rows = [participant({ id: "g", rule_key: "gob", hp_max: null, hp_current: null })];
    expect(menaceRestante(rows, xp)?.restant).toBe(50);
  });
});

describe("tousAdversairesVaincus", () => {
  it("vrai quand tous les adversaires à PV connus sont à 0", () => {
    const rows = [pj("p1"), participant({ id: "g1", hp_current: 0 }), participant({ id: "g2", hp_current: 0 })];
    expect(tousAdversairesVaincus(rows)).toBe(true);
  });
  it("faux dès qu'un adversaire tient debout", () => {
    expect(tousAdversairesVaincus([participant({ id: "g1", hp_current: 0 }), participant({ id: "g2" })])).toBe(false);
  });
  it("faux sans adversaire à PV connus : rien à confirmer", () => {
    expect(tousAdversairesVaincus([pj("p1")])).toBe(false);
    expect(tousAdversairesVaincus([participant({ id: "piege", hp_max: null, hp_current: null })])).toBe(false);
  });
  it("un allié (PNJ) à 0 PV n'est pas un adversaire", () => {
    expect(tousAdversairesVaincus([participant({ id: "pnj", is_ally: true, hp_current: 0 }), participant({ id: "g" })])).toBe(false);
  });
});

describe("appliquerPv", () => {
  it("les dégâts entament d'abord les PV temporaires", () => {
    expect(appliquerPv(participant({ id: "a", hp_current: 10, hp_max: 10, temp_hp: 3 }), -5)).toEqual({ hpCurrent: 8, tempHp: 0 });
    expect(appliquerPv(participant({ id: "a", hp_current: 10, hp_max: 10, temp_hp: 8 }), -5)).toEqual({ hpCurrent: 10, tempHp: 3 });
  });
  it("jamais sous 0 PV", () => {
    expect(appliquerPv(participant({ id: "a", hp_current: 2, hp_max: 10 }), -5)).toEqual({ hpCurrent: 0, tempHp: 0 });
  });
  it("un soin remonte jusqu'au maximum, sans toucher aux PV temporaires", () => {
    expect(appliquerPv(participant({ id: "a", hp_current: 9, hp_max: 10, temp_hp: 4 }), 5)).toEqual({ hpCurrent: 10, tempHp: 4 });
  });
});

describe("l'anneau de PV", () => {
  it("la fraction des PV, sa couleur, et l'arc des PV temporaires autour", () => {
    expect(fractionsAnneau(participant({ id: "a", hp_current: 15, hp_max: 15, temp_hp: 5 }))).toEqual({ pv: 100, temp: 33, ton: "plein" });
    expect(fractionsAnneau(participant({ id: "a", hp_current: 5, hp_max: 15 }))).toEqual({ pv: 33, temp: 0, ton: "bas" });
    expect(fractionsAnneau(participant({ id: "a", hp_current: 9, hp_max: 15 }))?.ton).toBe("moyen");
    expect(fractionsAnneau(participant({ id: "a", hp_current: 0, hp_max: 15 }))?.ton).toBe("hors");
  });
  it("les PV temporaires sont plafonnés à un tour complet", () => {
    expect(fractionsAnneau(participant({ id: "a", hp_current: 10, hp_max: 10, temp_hp: 40 }))?.temp).toBe(100);
  });
  it("sans PV maximum, pas d'anneau", () => {
    expect(fractionsAnneau(participant({ id: "a", hp_max: null, hp_current: null }))).toBeNull();
  });
  it("l'annotation « PV+temporaires / max »", () => {
    expect(libellePv(participant({ id: "a", hp_current: 15, hp_max: 15, temp_hp: 5 }))).toBe("20/15");
    expect(libellePv(participant({ id: "a", hp_current: 7, hp_max: 15 }))).toBe("7/15");
    expect(libellePv(participant({ id: "a", hp_max: null, hp_current: null }))).toBeNull();
  });
});

describe("nomOrigine", () => {
  const noms = { gobelin: "Gobelin", worg: "Worg" };
  it("rien tant que le nom affiché commence par le nom du monstre", () => {
    expect(nomOrigine(participant({ id: "a", rule_key: "gobelin", label: "Gobelin 1" }), noms)).toBeNull();
    expect(nomOrigine(participant({ id: "a", rule_key: "gobelin", label: "gobelin" }), noms)).toBeNull();
  });
  it("le nom d'origine quand l'adversaire est renommé", () => {
    expect(nomOrigine(participant({ id: "a", rule_key: "gobelin", label: "Monstre non identifié" }), noms)).toBe("Gobelin");
  });
  it("rien pour une saisie libre ou une clé inconnue", () => {
    expect(nomOrigine(participant({ id: "a", source_kind: "custom", label: "Piège" }), noms)).toBeNull();
    expect(nomOrigine(participant({ id: "a", rule_key: "inconnu", label: "X" }), noms)).toBeNull();
  });
});

describe("pasInitiative", () => {
  it("▲▼ d'un cran, dans les bornes de la table", () => {
    expect(pasInitiative(10, 1)).toBe(11);
    expect(pasInitiative(10, -1)).toBe(9);
    expect(pasInitiative(40, 1)).toBe(40);
    expect(pasInitiative(-10, -1)).toBe(-10);
  });
});

describe("actionsDeMonstre", () => {
  const caracteristiques = {
    kind: "monster" as const,
    statBlock: {} as never,
    actions: {
      actions: [
        { name: "Morsure", description: "Corps à corps.", attack_bonus: 5, damage: [{ dice: { op: "dice" as const, count: 1, faces: 6 }, type: "perçant" }] },
        { name: "Souffle", description: "Le monstre exhale. Jet de sauvegarde de Dextérité DD 13 pour éviter." },
        { name: "Posture", description: "Rien de mécanique." },
      ],
    },
  };
  it("une ligne par action, avec touche, dégâts ou DD quand ils existent", () => {
    const actions = actionsDeMonstre(caracteristiques);
    expect(actions[0]).toMatchObject({ nom: "Morsure", touche: 5, degats: "1d6 perçant", dd: null });
    expect(actions[1]).toMatchObject({ nom: "Souffle", touche: null, degats: null, dd: 13 });
    expect(actions[2]).toMatchObject({ nom: "Posture", touche: null, degats: null, dd: null });
  });
  it("V4-166 : traduit le type de dégâts écrit en anglais par le SRD", () => {
    const a = actionsDeMonstre({ ...caracteristiques, actions: { actions: [{ name: "Cimeterre", description: "", attack_bonus: 4, damage: [{ dice: { op: "dice" as const, count: 1, faces: 6 }, type: "Slashing" }] }] } });
    expect(a[0]!.degats).toBe("1d6 tranchants");
  });
  it("rien pour un participant sans bloc d'actions", () => {
    expect(actionsDeMonstre({ kind: "none" })).toEqual([]);
  });
});

describe("classer les fiches de règle d'un personnage", () => {
  it("une arme a un bloc weapon", () => {
    expect(estUneArme([{ blockType: "weapon", data: {} }])).toBe(true);
    expect(estUneArme([{ blockType: "armor", data: {} }])).toBe(false);
    expect(estUneArme(undefined)).toBe(false);
  });
  const effet = (partiel: object) => [
    { blockType: "spell_casting", data: { level: 2 } },
    { blockType: "effects", data: { effects: [{ id: "e1", ...partiel }] } },
  ];
  it("un sort à attaque, à sauvegarde, de soin, et son niveau", () => {
    expect(classerSort(effet({ attack: { range: "ranged" }, damage_type: "fire" }))).toEqual({ genre: "spell_attack", niveau: 2 });
    expect(classerSort(effet({ save: { ability: "dex" }, damage_type: "fire" }))).toEqual({ genre: "spell_save", niveau: 2 });
    expect(classerSort(effet({ formula: { op: "dice", count: 1, faces: 8 } }))).toEqual({ genre: "heal", niveau: 2 });
  });
  it("un sort sans mécanique d'attaque, de sauvegarde ou de soin n'a pas de bouton", () => {
    expect(classerSort(effet({ damage_type: "force", formula: { op: "num", value: 3 } }))).toEqual({ genre: null, niveau: 2 });
    expect(classerSort(undefined)).toEqual({ genre: null, niveau: 0 });
  });
  it("V4-175 : un sort qui relève dit son délai en minutes (Retour à la vie : 1, Rappel à la vie : 14 400)", () => {
    const sort = (within: object) => [
      { blockType: "spell_casting", data: { level: 3 } },
      { blockType: "effects", data: { targets: { kind: "creature" }, effects: [{ action: "raise_dead", who: "target", within, hp: { op: "num", value: 1 } }], durable_effects: [], variants: null } },
    ];
    expect(classerSort(sort({ amount: 1, unit: "minute" }))).toEqual({ genre: "spell_effect", niveau: 3, geste: "relever", delaiMinutes: 1 });
    expect(classerSort(sort({ amount: 10, unit: "day" })).delaiMinutes).toBe(14400);
  });
});

describe("corpsJetCible", () => {
  it("décrit le jet sans jamais en donner le résultat", () => {
    expect(
      corpsJetCible({
        kind: "attack",
        acteur: { kind: "participant", participantId: "p1" },
        action: { kind: "monster_action", name: "Morsure" },
        cibleId: "c1",
      })
    ).toEqual({
      kind: "attack",
      actor: { kind: "participant", participantId: "p1" },
      action: { kind: "monster_action", name: "Morsure" },
      targetId: "c1",
      advantage: "normal",
      critical: false,
      secret: true,
    });
  });
});

describe("sortieDepuisJetCible", () => {
  const libelle = (cle: string, cible: string) => `${cle} — ${cible}`;
  const base = { ok: true as const, verdict: null, amount: null, facts: [], changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: "r", saveRequestId: null, dice: null };
  it("une touche se lit « touche » avec un verdict de réussite", () => {
    const sortie = sortieDepuisJetCible({ ...base, verdict: "hit" }, "attack", { acteur: "Worg", cible: "Léonie", libelle });
    expect(sortie).toMatchObject({ who: "Worg", what: "touche — Léonie", verdict: "success", total: 0, trace: [] });
  });
  it("un coup raté est un échec", () => {
    expect(sortieDepuisJetCible({ ...base, verdict: "miss" }, "attack", { acteur: "Worg", cible: "Léonie", libelle }).verdict).toBe("fail");
  });
  it("des dégâts portent le montant, sans verdict", () => {
    expect(sortieDepuisJetCible({ ...base, amount: 7 }, "damage", { acteur: "Worg", cible: "Léonie", libelle })).toMatchObject({ what: "degats — Léonie", total: 7, verdict: null });
  });
});

describe("sortieDepuisJetCible : sauvegarde demandée (V3.1-112)", () => {
  const libelle = (cle: string, cible: string) => `${cle} — ${cible}`;
  const base = { ok: true as const, verdict: null, amount: null, facts: [], changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: "r", saveRequestId: null, dice: null };
  it("un sort à sauvegarde porte la demande, sans total", () => {
    const sortie = sortieDepuisJetCible({ ...base, saveRequestId: "s1" }, "spell_save", { acteur: "Mira", cible: "Worg", libelle });
    expect(sortie).toMatchObject({ sauvegardeId: "s1", sansTotal: true });
  });
  it("sans demande, ou pour un autre genre de jet, rien de tel", () => {
    expect(sortieDepuisJetCible(base, "spell_save", { acteur: "Mira", cible: "Worg", libelle }).sauvegardeId).toBeUndefined();
    expect(sortieDepuisJetCible({ ...base, saveRequestId: "s1" }, "damage", { acteur: "Mira", cible: "Worg", libelle }).sauvegardeId).toBeUndefined();
  });
});

describe("sortieDepuisJetCible : fenêtre de réaction (V3.1-161)", () => {
  const libelle = (cle: string, cible: string) => `${cle} — ${cible}`;
  const base = { ok: true as const, verdict: null, amount: null, facts: [], changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: "w1", saveRequestId: null, dice: null };
  it("un jet en attente des réactions n'a ni verdict ni total, et ne plante pas sans événement", () => {
    const sortie = sortieDepuisJetCible(base, "attack", { acteur: "Worg", cible: "Léonie", libelle });
    expect(sortie).toMatchObject({ what: "attenteReactions — Léonie", verdict: null, sansTotal: true });
  });
  it("sans fenêtre, le verdict reste celui du jet", () => {
    const sortie = sortieDepuisJetCible({ ...base, rollWindowId: null, rollEventId: "r", verdict: "hit" }, "attack", { acteur: "Worg", cible: "Léonie", libelle });
    expect(sortie.verdict).toBe("success");
  });
});

describe("jets ciblés : dés, avantage, suite (V3.1-38 suite)", () => {
  const libelle = (cle: string, cible: string) => `${cle} — ${cible}`;
  const base = { ok: true as const, verdict: null, amount: null, facts: [], changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: "r", saveRequestId: null, dice: null };
  const demande = {
    kind: "attack" as const,
    acteur: { kind: "character" as const, entityId: "e1" },
    action: { kind: "weapon" as const, itemId: "i1" },
    cibleId: "c1",
  };

  it("une attaque montre ses dés : total de l'attaque, paire d'avantage, d20 gardé", () => {
    const dice = { total: 22, trace: [{ text: "2d20kh1 (7, 17)", value: 17 }, { text: "+5", value: 5 }], pair: { mode: "advantage" as const, rolls: [7, 17] as [number, number], keptIndex: 1 as const }, naturalD20: 17 };
    expect(sortieDepuisJetCible({ ...base, verdict: "hit", dice }, "attack", { acteur: "Naivara", cible: "Worg", libelle })).toMatchObject({
      total: 22,
      trace: dice.trace,
      pair: dice.pair,
      naturalD20: 17,
      verdict: "success",
    });
  });

  it("l'avantage et le critique choisis passent dans la demande", () => {
    expect(corpsJetCible(demande, { avantage: "disadvantage" })).toMatchObject({ advantage: "disadvantage", critical: false, secret: false });
    expect(corpsJetCible({ ...demande, kind: "damage" }, { critique: true })).toMatchObject({ kind: "damage", advantage: "normal", critical: true });
  });

  it("une touche propose les dégâts sur la même cible, critique compris ; un raté, rien", () => {
    const chained = { kind: "damage" as const, actor: demande.acteur, action: demande.action, targetId: "c1", critical: true };
    expect(demandeDegatsApres({ ...base, verdict: "hit", chained })).toEqual({
      demande: { kind: "damage", acteur: demande.acteur, action: demande.action, cibleId: "c1" },
      critique: true,
      jeton: null,
    });
    expect(demandeDegatsApres({ ...base, verdict: "hit", chained: { ...chained, token: "jeton-signe" } })?.jeton).toBe("jeton-signe");
    // V4-133 : le 20 au dé passe de la touche aux dégâts (Frappe écrasante), et du MJ au serveur.
    expect(demandeDegatsApres({ ...base, verdict: "hit", chained: { ...chained, natural20: true } })?.vingt).toBe(true);
    expect(corpsJetCible(demande, { vingt: true })).toMatchObject({ natural20: true });
    expect(corpsJetCible(demande, {})).not.toHaveProperty("natural20");
    expect(demandeDegatsApres({ ...base, verdict: "miss" })).toBeNull();
  });
});

describe("effet d'un jet de dégâts (V3.1-106)", () => {
  const libelle = (cle: string, cible: string) => `${cle} — ${cible}`;
  const base = { ok: true as const, verdict: null, amount: 3, facts: [], changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: "r", saveRequestId: null, dice: null };

  it("retire la note entre parenthèses du journal et joint les lignes", () => {
    expect(effetDesChanges(["Worg : 7 → 4 PV (Cibler — Naivara attaque)"])).toBe("Worg : 7 → 4 PV");
    expect(effetDesChanges(["Worg : 7 → 4 PV (n)", "Worg subit : prone"])).toBe("Worg : 7 → 4 PV · Worg subit : prone");
    expect(effetDesChanges([])).toBeNull();
  });
  it("des dégâts ciblés affichent l'effet à la place de « Dégâts — X », sans verdict", () => {
    const sortie = sortieDepuisJetCible({ ...base, changes: ["Worg : 7 → 4 PV (note)"] }, "damage", { acteur: "Naivara", cible: "Worg", libelle });
    expect(sortie).toMatchObject({ what: "Worg : 7 → 4 PV", verdict: null, total: 3 });
  });
  it("sans changement, le libellé du jet reste", () => {
    expect(sortieDepuisJetCible(base, "damage", { acteur: "Naivara", cible: "Worg", libelle }).what).toBe("degats — Worg");
  });
  it("un soin affiche aussi son effet", () => {
    expect(sortieDepuisJetCible({ ...base, changes: ["Tharnok : 3 → 10 PV (n)"] }, "heal", { acteur: "Naivara", cible: "Tharnok", libelle }).what).toBe("Tharnok : 3 → 10 PV");
  });
});

describe("validationMjRequise (V3.1-106)", () => {
  const monstre = { kind: "participant" as const, participantId: "p1" };
  const pj = { kind: "character" as const, entityId: "e1" };
  it("un monstre qui vise un allié attend la validation du MJ", () => {
    expect(validationMjRequise(monstre, { is_ally: true })).toBe(true);
  });
  it("un monstre qui vise un adversaire, ou un personnage qui vise un allié, non", () => {
    expect(validationMjRequise(monstre, { is_ally: false })).toBe(false);
    expect(validationMjRequise(pj, { is_ally: true })).toBe(false);
    expect(validationMjRequise(monstre, undefined)).toBe(false);
  });
});

describe("desDeLaFormule", () => {
  it("lit les dés et le modificateur d'une formule", () => {
    expect(desDeLaFormule("2d6+3 perçant")).toEqual({ dice: { d6: 2 }, modifier: 3 });
    expect(desDeLaFormule("1d8")).toEqual({ dice: { d8: 1 }, modifier: 0 });
    expect(desDeLaFormule("1d8-1")).toEqual({ dice: { d8: 1 }, modifier: -1 });
  });
  it("se replie sur un d6 quand la formule est illisible", () => {
    expect(desDeLaFormule(null)).toEqual({ dice: { d6: 1 }, modifier: 0 });
    expect(desDeLaFormule("1d7")).toEqual({ dice: { d6: 1 }, modifier: 0 });
  });
});

describe("V3.1-200 (ADR 0099) — le jet ciblé d'une joueuse", () => {
  const acteur = { kind: "character" as const, entityId: "9b2f8a64-1c1e-4f0a-8a55-0b9f2d1e6c11" };
  const cibleId = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

  it("un sort à sauvegarde se cible aussi : le corps décrit le jet, jamais son résultat", () => {
    expect(corpsJetJoueur({ kind: "spell_save", acteur, action: { kind: "spell", spellKey: "command", slotLevel: 1 }, cibleId })).toEqual({
      kind: "spell_save",
      actor: acteur,
      action: { kind: "spell", spellKey: "command", slotLevel: 1 },
      targetId: cibleId,
      advantage: "normal",
    });
  });

  it("une action de monstre reste refusée", () => {
    expect(() => corpsJetJoueur({ kind: "attack", acteur, action: { kind: "monster_action", name: "Dague" }, cibleId })).toThrow();
  });

  it("V3.1-184 : la créature pilotée agit par une action de son bloc de stats, jamais avec une arme de fiche", () => {
    const creature = { kind: "participant" as const, participantId: "22222222-2222-4222-8222-222222222222" };
    expect(corpsJetJoueur({ kind: "attack", acteur: creature, action: { kind: "monster_action", name: "Serres" }, cibleId })).toEqual({
      kind: "attack",
      actor: creature,
      action: { kind: "monster_action", name: "Serres" },
      targetId: cibleId,
      advantage: "normal",
    });
    expect(() => corpsJetJoueur({ kind: "attack", acteur: creature, action: { kind: "weapon", itemId: "x" }, cibleId })).toThrow();
  });
});

describe("V3.1-184 : forme portée et créature invoquée", () => {
  it("lit le libellé de la forme, rien sans forme ni avec une colonne mal formée", () => {
    expect(formeDe(participant({ id: "a", form: { rule_key: "loup", mode: "overlay", label: "Loup" } }))).toBe("Loup");
    expect(formeDe(participant({ id: "a", form: null }))).toBeNull();
    expect(formeDe(participant({ id: "a", form: ["x"] }))).toBeNull();
  });

  it("nomme l'invocateur d'une créature invoquée, pas d'une autre", () => {
    const druide = pj("d", { label: "Aela" });
    const familier = participant({ id: "f", summoned_by: "d" });
    expect(invocateurDe(familier, [druide, familier])).toBe("Aela");
    expect(invocateurDe(participant({ id: "g" }), [druide])).toBeNull();
    expect(invocateurDe(participant({ id: "h", summoned_by: "parti" }), [druide])).toBeNull();
  });
});

describe("choixDuMagicien (V4-129)", () => {
  const evocateur = (level: number) => [{ class: { kind: "rule", key: "wizard" }, level, subclass: { kind: "rule", key: "evoker" } }];
  it("Surcharge au niveau 14, pour un sort de niveau 1 à 5 qui inflige des dégâts", () => {
    expect(choixDuMagicien({ classes: evocateur(14), genre: "spell_save", niveau: 3, ecole: "Evocation" }).surcharge).toBe(true);
    expect(choixDuMagicien({ classes: evocateur(13), genre: "spell_save", niveau: 3, ecole: "Evocation" }).surcharge).toBe(false);
    expect(choixDuMagicien({ classes: evocateur(20), genre: "spell_save", niveau: 6, ecole: "Evocation" }).surcharge).toBe(false);
    expect(choixDuMagicien({ classes: evocateur(20), genre: "heal", niveau: 1, ecole: "Evocation" }).surcharge).toBe(false);
  });
  it("épargne au niveau 6, pour une évocation à sauvegarde", () => {
    expect(choixDuMagicien({ classes: evocateur(6), genre: "spell_save", niveau: 3, ecole: "Evocation" }).epargne).toBe(true);
    expect(choixDuMagicien({ classes: evocateur(6), genre: "spell_attack", niveau: 1, ecole: "Evocation" }).epargne).toBe(false);
    expect(choixDuMagicien({ classes: evocateur(6), genre: "spell_save", niveau: 3, ecole: "Conjuration" }).epargne).toBe(false);
  });
  it("rien pour un magicien d'une autre sous-classe", () => {
    const autre = [{ class: { kind: "rule", key: "wizard" }, level: 20, subclass: { kind: "rule", key: "abjurer" } }];
    expect(choixDuMagicien({ classes: autre, genre: "spell_save", niveau: 3, ecole: "Evocation" })).toEqual({ surcharge: false, epargne: false });
  });
});

describe("sortsSansEmplacement (V4-129)", () => {
  it("la Maîtrise des sorts à volonté, les Sorts de prédilection une fois par repos", () => {
    const m = sortsSansEmplacement({ "wizard-spell-mastery.level-1": ["magic-missile"], "wizard-spell-mastery.level-2": ["misty-step"], "wizard-signature-spells.spells": ["counterspell", "fireball"], "wizard.l1.c1": ["arcana"] });
    expect([...m]).toEqual([
      ["magic-missile", "a_volonte"],
      ["misty-step", "a_volonte"],
      ["counterspell", "par_repos"],
      ["fireball", "par_repos"],
    ]);
    expect(sortsSansEmplacement(undefined).size).toBe(0);
  });
});

describe("lancablesDeMonstre (V4-127)", () => {
  const actions = [
    { name: "Bite", text: "Melee Attack Roll: +10, reach 10 ft. Hit: 17 (2d10 + 6) Piercing damage." },
    { name: "Fire Breath (Recharge 5–6)", text: "Dexterity Saving Throw: DC 17, each creature in a 30-foot Cone. Failure: 56 (16d6) Fire damage. Success: Half damage." },
    {
      name: "Spellcasting",
      text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Light 1/Day Each: Fireball, Counterspell",
    },
  ];

  it("liste l'action à sauvegarde avec sa recharge, puis les sorts avec leurs usages", () => {
    const l = lancablesDeMonstre(actions, { "fire-breath": 1, "spell:fireball": 1 });
    expect(l.map((x) => [x.kind, x.cle, x.reste])).toEqual([
      ["sauvegarde", "Fire Breath (Recharge 5–6)", 0],
      ["sort", "light", null],
      ["sort", "fireball", 0],
      ["sort", "counterspell", 1],
    ]);
    expect(l[0]).toMatchObject({ nom: "Fire Breath", dd: 17, recharge: true, usages: 1 });
    expect(l[2]).toMatchObject({ dd: 14, usages: 1 });
  });

  it("rien pour une fiche sans incantation ni sauvegarde", () => {
    expect(lancablesDeMonstre([actions[0]!], null)).toEqual([]);
  });
});

describe("ciblesCocheesDOffice (V4-127)", () => {
  const p = (id: string, x: number | null, y: number | null, extra: Partial<CombatParticipantRow> = {}) =>
    ({ id, label: id, pos_x: x, pos_y: y, is_ally: true, hp_current: 10, ...extra }) as unknown as CombatParticipantRow;
  const mage = p("mage", 0, 0, { is_ally: false });
  const kaelis = p("kaelis", 20, 0);
  const brann = p("brann", 23, 0);
  const loin = p("loin", 40, 0);
  const tous = [mage, kaelis, brann, loin];
  const sphere = { shape: "sphere" as const, size: 6, origin: "point" as const };

  it("une sphère posée sur la première prend celles du rayon, jamais le lanceur", () => {
    expect(ciblesCocheesDOffice({ zone: sphere, acteur: mage, participants: tous, premiere: "kaelis" })).toEqual(["kaelis", "brann"]);
  });
  it("sans zone ou sans plan : la première seule", () => {
    expect(ciblesCocheesDOffice({ zone: null, acteur: mage, participants: tous, premiere: "kaelis" })).toEqual(["kaelis"]);
    expect(ciblesCocheesDOffice({ zone: sphere, acteur: p("mage", null, null), participants: tous, premiere: "kaelis" })).toEqual(["kaelis"]);
  });
  it("lit la zone d'un sort dans sa fiche de règle", () => {
    expect(zoneDuSort([{ blockType: "spell_casting", data: { level: 3, area: sphere } }])).toEqual(sphere);
    expect(zoneDuSort([{ blockType: "spell_casting", data: { level: 1 } }])).toBeNull();
  });
});

describe("choixDuBarbare (V4-130)", () => {
  const barbare = (level: number) => [{ class: { kind: "rule", key: "barbarian" }, level }];
  it("Témérité au niveau 2, Coup brutal au 9 (deux effets), quatre effets au 13, deux à la fois au 17", () => {
    expect(choixDuBarbare({ classes: barbare(1) })).toEqual({ temerite: false, coupBrutal: false, effets: [], maxEffets: 0 });
    expect(choixDuBarbare({ classes: barbare(2) })).toMatchObject({ temerite: true, coupBrutal: false });
    expect(choixDuBarbare({ classes: barbare(9) })).toEqual({ temerite: true, coupBrutal: true, effets: ["forceful", "hamstring"], maxEffets: 1 });
    expect(choixDuBarbare({ classes: barbare(13) }).effets).toEqual(["forceful", "hamstring", "staggering", "sundering"]);
    expect(choixDuBarbare({ classes: barbare(17) }).maxEffets).toBe(2);
  });
  it("sans niveau de barbare : rien", () => {
    expect(choixDuBarbare({ classes: [{ class: { kind: "rule", key: "fighter" }, level: 20 }] }).temerite).toBe(false);
  });
});

describe("interventionDivineProposee (V4-171, esquisse 2A)", () => {
  const clerc = (level: number) => [{ class: { kind: "rule", key: "cleric" }, level }];
  it("du 1er au 5e niveau dès Clerc 10, Souhait au 20", () => {
    expect(interventionDivineProposee({ classes: clerc(9), spellKey: "cure-wounds", niveau: 1 })).toBe(false);
    expect(interventionDivineProposee({ classes: clerc(10), spellKey: "cure-wounds", niveau: 1 })).toBe(true);
    expect(interventionDivineProposee({ classes: clerc(10), spellKey: "sacred-flame", niveau: 0 })).toBe(false);
    expect(interventionDivineProposee({ classes: clerc(19), spellKey: "heal", niveau: 6 })).toBe(false);
    expect(interventionDivineProposee({ classes: clerc(19), spellKey: "wish", niveau: 9 })).toBe(false);
    expect(interventionDivineProposee({ classes: clerc(20), spellKey: "wish", niveau: 9 })).toBe(true);
  });
});

describe("choixDuMoine (V4-172, esquisse 1A)", () => {
  const moine = (level: number, paume = false) => ({ classes: [{ class: { kind: "rule", key: "monk" }, level, subclass: paume ? { kind: "rule", key: "warrior-of-the-open-hand" } : null }] });

  it("ouvre mains nues, Déluge, Frappe étourdissante, Paume et Paume vibratoire à leurs niveaux", () => {
    expect(choixDuMoine(moine(1))).toEqual({ mainsNues: true, deluge: false, etourdir: false, paume: false, vibratoire: false });
    expect(choixDuMoine(moine(5, true))).toEqual({ mainsNues: true, deluge: true, etourdir: true, paume: true, vibratoire: false });
    expect(choixDuMoine(moine(17, true)).vibratoire).toBe(true);
    expect(choixDuMoine(moine(17)).vibratoire).toBe(false);
  });

  it("rien sans niveau de moine", () => {
    expect(choixDuMoine({ classes: [{ class: { kind: "rule", key: "fighter" }, level: 5 }] }).mainsNues).toBe(false);
  });
});

describe("connaitLeCoupAuBut (V4-195)", () => {
  it("offre la pastille quand le sort est dans les sorts connus", () => {
    expect(connaitLeCoupAuBut({ known: [{ ref: { kind: "rule", key: "true-strike" } }] })).toBe(true);
    expect(connaitLeCoupAuBut({ known: [{ ref: { kind: "rule", key: "fire-bolt" } }] })).toBe(false);
    expect(connaitLeCoupAuBut(undefined)).toBe(false);
  });
});

describe("connaitLaCrosse (V4-195)", () => {
  it("offre la pastille de force quand Crosse des druides est connue", () => {
    expect(connaitLaCrosse({ known: [{ ref: { kind: "rule", key: "shillelagh" } }] })).toBe(true);
    expect(connaitLaCrosse({ known: [{ ref: { kind: "rule", key: "true-strike" } }] })).toBe(false);
  });
});
