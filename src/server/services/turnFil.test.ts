import type { Json } from "@/src/types/database";
import { describe, expect, it } from "vitest";
import { mapOpportunite, mapPret, mapSessionEventToFilItem, noteDeCombat, visibleInFil, withTurnSummaries } from "./turnFil";
import type { SessionEventRow } from "@/src/server/repos/sessions";

/**
 * V3-D4 — `mapSessionEventToFilItem` traduit une ligne `session_events`
 * brute (le format que chaque écriture de B1/B2/B4/B5 choisit pour SON
 * propre besoin) en la forme unique que le fil affiche. Verrouillé par
 * test parce que c'est le seul endroit qui doit connaître ces formes : le
 * jour où l'un des payloads change, ce fichier doit rougir avant l'écran.
 */

function row(overrides: Partial<SessionEventRow>): SessionEventRow {
  return {
    id: "evt-1",
    session_id: "sess-1",
    seq: 1,
    kind: "player_action",
    actor: "player",
    actor_user_id: "user-1",
    payload: {},
    created_at: "2026-09-24T10:00:00Z",
    ...overrides,
  };
}

describe("mapSessionEventToFilItem", () => {
  it("V4-228 : le fil ne porte rien de ce qu'une personne a tu ni de l'issue décidée (règle 5)", () => {
    const payload = { __v: 1, source: "presents", du_tour: "t", changes_text: ["Bran répond."], conversation: { cle: "self" }, conversation_mj: { issue: "ment", couche: "gardee", mensonge: { decele: false } } };
    expect(JSON.stringify(mapSessionEventToFilItem(row({ kind: "rule_application", payload })))).not.toMatch(/conversation|ment"|gardee|mensonge/);
  });

  it("narration écrite avant qu'on garde le nom : texte et réaction, nom et attitude à null", () => {
    const item = mapSessionEventToFilItem(
      row({ kind: "narration", payload: { __v: 1, text: "La porte grince.", npc_reaction: { npc_id: "pnj-1", text: "Qui va la ?" } } })
    );
    expect(item).toEqual({
      id: "evt-1",
      seq: 1,
      createdAt: "2026-09-24T10:00:00Z",
      kind: "narration",
      text: "La porte grince.",
      npcReaction: { npcId: "pnj-1", text: "Qui va la ?", npcName: null, attitude: null },
    });
  });

  it("narration : le nom et l'attitude du PNJ qui parle, figés dans le journal", () => {
    const item = mapSessionEventToFilItem(
      row({
        kind: "narration",
        payload: { __v: 1, text: "Mabelle te jauge.", npc_reaction: { npc_id: "pnj-1", text: "Il m'en reste une.", npc_name: "Mabelle, du Fanal", npc_attitude: "accueillante" } },
      })
    );
    expect((item as { npcReaction: unknown }).npcReaction).toEqual({ npcId: "pnj-1", text: "Il m'en reste une.", npcName: "Mabelle, du Fanal", attitude: "accueillante" });
  });

  it("narration : une esquisse sans attitude suivie garde son nom, l'attitude reste null", () => {
    const item = mapSessionEventToFilItem(
      row({ kind: "narration", payload: { text: "…", npc_reaction: { npc_id: "esq-1", text: "Bonsoir.", npc_name: "Une elfe", npc_attitude: null } } })
    );
    expect((item as { npcReaction: unknown }).npcReaction).toEqual({ npcId: "esq-1", text: "Bonsoir.", npcName: "Une elfe", attitude: null });
  });

  it("narration sans reaction de PNJ : npcReaction reste null, jamais absent", () => {
    const item = mapSessionEventToFilItem(row({ kind: "narration", payload: { text: "Le silence retombe.", npc_reaction: null } }));
    expect(item.kind).toBe("narration");
    expect((item as { npcReaction: unknown }).npcReaction).toBeNull();
  });

  it("player_action : reprend le texte de l'intention et les faits", () => {
    const item = mapSessionEventToFilItem(
      row({ kind: "player_action", payload: { intent: { text: "je regarde autour de moi" }, facts: ["Perrin : je regarde autour de moi"], resolution: "aucune" } })
    );
    expect(item).toMatchObject({ kind: "player_action", text: "je regarde autour de moi", facts: ["Perrin : je regarde autour de moi"] });
  });

  it("roll — test/sauvegarde : lit `check`", () => {
    const item = mapSessionEventToFilItem(
      row({
        kind: "roll",
        payload: {
          facts: ["Perrin — Athlétisme : 14 contre DD 12 — réussite."],
          check: { what: "Athlétisme", expression: "14 (annoncé) + 2", total: 14, dc: 12, verdict: "success", trace: [{ text: "annoncé", value: 12 }] },
          origin: "a_la_main",
          intent: { text: "j'escalade le mur", kind: "skill_check" },
        },
      })
    );
    expect(item).toMatchObject({
      kind: "roll",
      actionText: "j'escalade le mur",
      facts: ["Perrin — Athlétisme : 14 contre DD 12 — réussite."],
      total: 14,
      verdict: "success",
      origin: "a_la_main",
    });
  });

  it("roll — attaque : lit `attack`, traduit hit/miss en success/fail", () => {
    const hit = mapSessionEventToFilItem(
      row({ kind: "roll", payload: { facts: ["touché"], attack: { expression: "1d20+5", total: 18, critical: false, trace: [] }, ac: 15, verdict: "hit", damage: null, origin: "fiche" } })
    );
    expect(hit).toMatchObject({ kind: "roll", total: 18, verdict: "success", origin: "fiche" });

    const miss = mapSessionEventToFilItem(
      row({ kind: "roll", payload: { facts: ["raté"], attack: { expression: "1d20+5", total: 8, critical: false, trace: [] }, ac: 15, verdict: "miss", damage: null, origin: "fiche" } })
    );
    expect(miss).toMatchObject({ kind: "roll", total: 8, verdict: "fail" });
  });

  it("roll — degats : lit `damage`, jamais de verdict (un degat ne reussit ni n'echoue)", () => {
    const item = mapSessionEventToFilItem(
      row({ kind: "roll", payload: { facts: ["7 degats"], attack: null, ac: null, verdict: null, damage: { expression: "1d6+3", total: 7, trace: [] }, origin: "volet" } })
    );
    expect(item).toMatchObject({ kind: "roll", total: 7, verdict: null, origin: "volet", actionText: null });
  });

  it("rule_application : relit changes_text/hints_text/ignored_text, jamais recalcule depuis `changes`", () => {
    const item = mapSessionEventToFilItem(
      row({
        kind: "rule_application",
        payload: { changes: [{ kind: "hp" }], changes_text: ["Gobelin 2 : 7 → 2 PV"], hints_text: ["une prose possible"], ignored_text: ["portee inconnue"] },
      })
    );
    expect(item).toEqual({
      id: "evt-1",
      seq: 1,
      createdAt: "2026-09-24T10:00:00Z",
      kind: "rule_application",
      changes: ["Gobelin 2 : 7 → 2 PV"],
      hints: ["une prose possible"],
      ignored: ["portee inconnue"],
    });
  });

  it("world_update : la note telle quelle, qu'elle vienne d'un tour ou d'une demande posee/abandonnee/honoree", () => {
    const item = mapSessionEventToFilItem(row({ kind: "world_update", payload: { entity_id: "e1", patch: {}, note: "Jet demandé : Discrétion" } }));
    expect(item).toEqual({ id: "evt-1", seq: 1, createdAt: "2026-09-24T10:00:00Z", kind: "world_update", note: "Jet demandé : Discrétion" });
  });

  it("note : la reponse du MJ a une question posee hors du temps de jeu (V3-D4, bouton MJ)", () => {
    const item = mapSessionEventToFilItem(row({ kind: "note", payload: { question: "Combien de PV me reste-t-il ?", answer: "Il t'en reste 7 sur 12." } }));
    expect(item).toEqual({
      id: "evt-1",
      seq: 1,
      createdAt: "2026-09-24T10:00:00Z",
      kind: "note",
      question: "Combien de PV me reste-t-il ?",
      answer: "Il t'en reste 7 sur 12.",
    });
  });

  it("un genre inattendu (system, jamais ecrit aujourd'hui) tombe sur un repli, jamais une exception", () => {
    const item = mapSessionEventToFilItem(row({ kind: "system", payload: { anything: true } }));
    expect(item).toEqual({ id: "evt-1", seq: 1, createdAt: "2026-09-24T10:00:00Z", kind: "other", label: "system" });
  });

  it("un roll sans check/attack/damage (ne devrait jamais arriver) ne casse pas l'ecran", () => {
    const item = mapSessionEventToFilItem(row({ kind: "roll", payload: { facts: ["?"], origin: null } }));
    expect(item).toMatchObject({ kind: "roll", total: null, verdict: null, trace: [] });
  });
});

describe("V3-F2 — visibleInFil", () => {
  it("cache les événements d'un tour annulé et l'annulation elle-même, garde le reste", () => {
    const evts = [
      row({ id: "a", seq: 1 }),
      row({ id: "b", seq: 2, kind: "roll" }),
      row({ id: "n", seq: 3, kind: "narration", actor: "ai" }),
      row({ id: "u", seq: 4, kind: "system", payload: { __v: 1, undo_turn: { event_ids: ["b", "n"] } } }),
    ];
    expect(visibleInFil(evts).map((e) => e.id)).toEqual(["a"]);
  });
});


describe("V3.2-27 — withTurnSummaries", () => {
  it("pose la ligne après le dernier événement du tour et y replie les changements ; hors tour, ils restent", () => {
    const evts = [
      row({ id: "w0", seq: 1, kind: "world_update", actor: "system", payload: { note: "Scène posée" } }),
      row({ id: "a", seq: 2, payload: { intent: { text: "je dors" }, undo_before: { entity_id: "pj", runtime: null, scene: { time: { day: 1, hour: 22, minute: 0 }, activeCombatId: null } } } }),
      row({ id: "r", seq: 3, kind: "rule_application", actor: "system", payload: { changes_text: ["Repos long"] } }),
      row({ id: "n", seq: 4, kind: "narration", actor: "ai", payload: { text: "Tu dors." } }),
    ];
    const items = withTurnSummaries(evts, { day: 2, hour: 6, minute: 0 });
    expect(items.map((i) => i.kind)).toEqual(["world_update", "player_action", "narration", "turn_summary"]);
    expect(items[3]).toMatchObject({ id: "tour-a", seq: 4, time: "+8 h · 06:00, jour 2", changes: ["Repos long"], last: true });
  });

  it("V4-166 : déplié (journal de l'écran de bataille), chaque effet garde sa ligne et son heure, sans ligne du tour", () => {
    const evts = [
      row({ id: "a", seq: 1, payload: { intent: { text: "j'attaque" } } }),
      row({ id: "r1", seq: 2, kind: "rule_application", actor: "system", created_at: "2026-12-13T10:00:00Z", payload: { changes_text: ["Gobelin : 7 → 0 PV"] } }),
      row({ id: "r2", seq: 3, kind: "rule_application", actor: "system", created_at: "2026-12-13T16:00:00Z", payload: { changes_text: ["Jet contre la mort : 15"] } }),
    ];
    const items = withTurnSummaries(evts, null, false);
    expect(items.map((i) => i.kind)).toEqual(["player_action", "rule_application", "rule_application"]);
    expect(items[2]).toMatchObject({ id: "r2", createdAt: "2026-12-13T16:00:00Z" });
  });

  it("V4-166 : le journal du MJ prend les notes du combat ; sans elles (joueuse, solo), rien ne change", () => {
    const evts = [
      row({ id: "c1", seq: 1, kind: "combat", actor: "gm", payload: { combatId: "k", target: "participant", targetId: "m", after: { label: "Mage" }, note: "Mage commence à lancer Boule de feu : Lia (Contresort) peut le contrer." } }),
      row({ id: "c2", seq: 2, kind: "combat", actor: "gm", payload: { combatId: "k", target: "participant", targetId: "m", after: { label: "Mage" }, note: "Cibler — Dégâts sur Mage : 7." } }),
      row({ id: "c3", seq: 3, kind: "combat", actor: "gm", payload: { combatId: "k", target: "participant", targetId: "g", after: { label: "Gobelin" }, note: "PV -5", by_hand: true } }),
    ];
    expect(withTurnSummaries(evts, null, false, true)).toMatchObject([
      { id: "c1", kind: "combat_note", note: "Mage commence à lancer Boule de feu : Lia (Contresort) peut le contrer.", byHand: false },
      { id: "c3", kind: "combat_note", note: "Gobelin : PV -5", byHand: true },
    ]);
    expect(withTurnSummaries(evts, null, false).every((i) => i.kind === "other")).toBe(true);
  });

  it("V4-166 : noteDeCombat écarte une note vide et nomme le combat sans participant", () => {
    expect(noteDeCombat({ target: "combat", note: "Tour suivant" })).toEqual({ note: "Tour suivant", byHand: false });
    expect(noteDeCombat({ target: "combat", note: "  " })).toBeNull();
  });
});

describe("V4-355 — la carte du tableau de la guilde", () => {
  const tableau = { lieu: "Au comptoir de la guilde, à Brumeval", affiches: [{ rang: "E", titre: "Le loup", prime: "10 po", reste: "à finir en 5 jours", fait: "Un loup rôde.", phrase: "Je décroche l'affiche « Le loup ».", refus: null }], note: null };
  it("se lit dans le tour où on l'a lue ; un contenu illisible n'en fait pas une", () => {
    const lire = (guild_board: Json) => withTurnSummaries([row({ id: "a", seq: 1, payload: { intent: { text: "je lis le tableau" } } }), row({ id: "o", seq: 2, kind: "world_update", actor: "system", payload: { guild_board } })], null);
    const items = lire(tableau);
    expect(items.map((i) => i.kind)).toEqual(["player_action", "guild_board", "turn_summary"]);
    expect(items[1]).toMatchObject(tableau);
    // La carte suffit : la ligne du tour ne la répète pas.
    expect(items[2]).toMatchObject({ changes: [] });
    expect(lire({ lieu: 3 }).map((i) => i.kind)).not.toContain("guild_board");
  });
});

describe("V3.2-94 — la carte d'une offre de quête", () => {
  const offre = { quest_offer: { block_id: "q1", entity_id: "e1", title: "L'anneau perdu", giver_name: "Mira", objectives: ["Retrouver l'anneau"], reward_text: "30 XP" } };
  it("reste dans le fil même dans un tour, et suit la réponse ; la note de la réponse va dans la ligne du tour", () => {
    const evts = [
      row({ id: "a", seq: 1, payload: { intent: { text: "je parle à Mira" } } }),
      row({ id: "o", seq: 2, kind: "world_update", actor: "system", payload: offre }),
    ];
    const items = withTurnSummaries(evts, null);
    expect(items.map((i) => i.kind)).toEqual(["player_action", "quest_offer", "turn_summary"]);
    expect(items[1]).toMatchObject({ kind: "quest_offer", blockId: "q1", title: "L'anneau perdu", giverName: "Mira", objectives: ["Retrouver l'anneau"], rewardText: "30 XP", etat: "en_attente" });

    const apres = withTurnSummaries(
      [
        ...evts,
        row({ id: "b", seq: 3, payload: { intent: { text: "J'accepte." } } }),
        row({ id: "c", seq: 4, kind: "world_update", payload: { note: "Quête acceptée : L'anneau perdu", quest_change: { block_id: "q1", decision: "accepted" } } }),
      ],
      null
    );
    expect(apres.find((i) => i.kind === "quest_offer")).toMatchObject({ etat: "acceptee" });
    expect(apres.at(-1)).toMatchObject({ kind: "turn_summary", changes: ["Quête acceptée : L'anneau perdu"] });
  });
  it("V4-24 : posée avant le récit, elle se lit après lui ; sans récit, à la fin de son tour", () => {
    const tour = [row({ id: "a", seq: 1, payload: { intent: { text: "je parle à Mira" } } }), row({ id: "o", seq: 2, kind: "world_update", actor: "system", payload: offre })];
    const recit = row({ id: "n", seq: 3, kind: "narration", actor: "ai", payload: { from_event: "a", text: "Mira se penche." } });
    const suivant = row({ id: "b", seq: 4, payload: { intent: { text: "je sors" } } });
    expect(withTurnSummaries([...tour, recit, suivant], null).map((i) => i.kind)).toEqual(["player_action", "narration", "quest_offer", "turn_summary", "player_action", "turn_summary"]);
    expect(withTurnSummaries([...tour, suivant], null).map((i) => i.kind)).toEqual(["player_action", "quest_offer", "turn_summary", "player_action", "turn_summary"]);
    expect(withTurnSummaries([...tour, recit], null, false).map((i) => i.kind)).toEqual(["player_action", "narration", "quest_offer"]);
  });
});

describe("V3.2-68 — la carte « Ordre d'initiative »", () => {
  it("suit le jet d'initiative, qui ne répète ni l'ordre ni la phrase de l'attaque suivante", () => {
    const evts = [
      row({
        id: "ini",
        seq: 1,
        kind: "roll",
        payload: {
          intent: { text: "J'attaque Mabelle", kind: "initiative" },
          facts: ["Le combat commence : Bram contre Mabelle.", "Bram — Initiative : 12 (dé : 10).", "Ordre d'initiative : Mabelle (18), Bram (12)."],
          check: { total: 12, verdict: null, trace: [] },
          initiative_order: { round: 1, rangs: [{ label: "Mabelle", initiative: 18, soi: false, camp: "adverse" }, { label: "Bram", initiative: 12, soi: true, camp: "allie" }] },
        },
      }),
      row({ id: "att", seq: 2, kind: "roll", payload: { intent: { text: "J'attaque Mabelle", kind: "weapon_attack", after_initiative: true }, facts: ["Bram attaque Mabelle."], attack: { total: 9, trace: [] }, verdict: "miss" } }),
    ];
    const items = withTurnSummaries(evts, null).filter((i) => i.kind !== "turn_summary");
    expect(items.map((i) => i.kind)).toEqual(["roll", "initiative_order", "roll"]);
    const jet = items[0] as Extract<(typeof items)[number], { kind: "roll" }>;
    expect(jet.facts).toEqual(["Le combat commence : Bram contre Mabelle.", "Bram — Initiative : 12 (dé : 10)."]);
    expect(jet.actionText).toBe("J'attaque Mabelle");
    expect(items[1]).toMatchObject({ id: "initiative-ini", round: 1, rangs: [{ label: "Mabelle", initiative: 18 }, { label: "Bram", soi: true }] });
    expect((items[2] as Extract<(typeof items)[number], { kind: "roll" }>).actionText).toBeNull();
  });
});

describe("V3.2-213 — l'ouverture, une mise en contexte plutôt que « 2 changements »", () => {
  const ouverture = (payload: Record<string, unknown> = {}) =>
    row({
      id: "o",
      seq: 1,
      kind: "rule_application",
      actor: "system",
      actor_user_id: null,
      payload: {
        __v: 1,
        source: "opening",
        opening: { location_id: "lieu", hour: 8, hook: "reveil" },
        changes_text: ["Il s'est passé trois ans.", "Ouverture de la partie à Paignter, jour 1, 8 h.", "Accroche (Réveil à l'auberge) : Le personnage se réveille…"],
        ...payload,
      },
    });

  it("le moteur écrit le texte, même sans narration ; les faits qui ne le répètent pas restent à part", () => {
    const items = withTurnSummaries([ouverture()], null);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "opening", narrated: false, others: ["Il s'est passé trois ans."] });
    expect(items[0]!.kind === "opening" && items[0]!.text).toContain("Tu te réveilles dans une chambre louée à Paignter");
  });

  it("une narration qui la raconte la marque comme racontée", () => {
    const items = withTurnSummaries([ouverture(), row({ id: "n", seq: 2, kind: "narration", actor: "ai", payload: { from_event: "o", text: "Le jour filtre." } })], null);
    expect(items.map((i) => i.kind)).toEqual(["opening", "narration"]);
    expect(items[0]).toMatchObject({ narrated: true });
  });

  it("une autre application de règles reste une ligne de changements", () => {
    const items = withTurnSummaries([row({ kind: "rule_application", actor: "system", payload: { changes_text: ["Repos long"] } })], null);
    expect(items[0]!.kind).toBe("rule_application");
  });
});

describe("V4-65 — la carte d'une attaque d'opportunité", () => {
  const base = { id: "e1", seq: 5, createdAt: "" };
  const offre = { source: "npc_turns", opportunite: { pnj_participant_id: "l-b", pnj_label: "le brigand" } };
  it("en attente tant qu'aucune reprise ne lui répond", () => {
    expect(mapOpportunite(base, offre, [])).toEqual({ ...base, id: "opportunite-e1", kind: "opportunity_offer", pnjParticipantId: "l-b", pnjLabel: "le brigand", etat: "en_attente" });
  });
  it("frappé ou laissé partir, selon la reprise qui suit", () => {
    const etat = (i: ReturnType<typeof mapOpportunite>) => (i?.kind === "opportunity_offer" ? i.etat : null);
    expect(etat(mapOpportunite(base, offre, [{ seq: 6, payload: { reprise_opportunite: { pnj_participant_id: "l-b", frappe: true } } }]))).toBe("frappe");
    expect(etat(mapOpportunite(base, offre, [{ seq: 6, payload: { reprise_opportunite: { pnj_participant_id: "l-b", frappe: false } } }]))).toBe("laisse");
    expect(etat(mapOpportunite(base, offre, [{ seq: 4, payload: { reprise_opportunite: { pnj_participant_id: "l-b", frappe: true } } }]))).toBe("en_attente");
  });
  it("rien sans offre", () => {
    expect(mapOpportunite(base, { source: "npc_turns" }, [])).toBeNull();
  });
});

describe("V4-67 — la carte de l'action prête (esquisse B)", () => {
  const base = { id: "e2", seq: 5, createdAt: "" };
  const offre = { source: "npc_turns", pret: { pnj_participant_id: "l-g", pnj_label: "le garde", action: "attaque", cibles: [{ id: "l-g", label: "le garde" }, { id: "l-c", label: "le chef" }] } };
  it("en attente, avec toutes les cibles proposées", () => {
    expect(mapPret(base, offre, [])).toEqual({
      ...base,
      id: "pret-e2",
      kind: "ready_offer",
      pnjParticipantId: "l-g",
      pnjLabel: "le garde",
      action: "attaque",
      sort: null,
      cibles: [{ id: "l-g", label: "le garde" }, { id: "l-c", label: "le chef" }],
      etat: "en_attente",
      cibleLabel: null,
    });
  });
  it("jouée sur une cible, gardée pour plus tard, ou reculée, selon la reprise qui suit", () => {
    const lu = (p: Record<string, unknown>) => {
      const i = mapPret(base, offre, [{ seq: 6, payload: { reprise_pret: { pnj_participant_id: "l-g", ...p } } }]);
      return i?.kind === "ready_offer" ? [i.etat, i.cibleLabel] : null;
    };
    expect(lu({ cible_label: "le chef" })).toEqual(["joue", "le chef"]);
    expect(lu({ cible_label: null })).toEqual(["garde", null]);
    expect(lu({ cible_label: null, recul: true })).toEqual(["joue", null]);
  });
  it("rien sans offre", () => {
    expect(mapPret(base, { source: "npc_turns" }, [])).toBeNull();
  });
});

describe("V4-18 — un récit coupé, un tour muet", () => {
  const geste = row({ id: "a", seq: 1, payload: { intent: { text: "je pousse la porte" } } });
  const coupe = row({ id: "n1", seq: 2, kind: "narration", actor: "ai", payload: { from_event: "a", text: "La porte cède.", coupe: "delai" } });
  const recits = (evts: SessionEventRow[]) => withTurnSummaries(evts, null).filter((i) => i.kind === "narration");
  const aRaconter = (evts: SessionEventRow[]) => withTurnSummaries(evts, null).flatMap((i) => (i.kind === "turn_summary" ? [i.aRaconter ?? null] : []));

  it("le récit coupé le dit et garde de quoi redemander son tour ; redemandé, le nouveau prend sa place", () => {
    expect(recits([geste, coupe])).toMatchObject([{ id: "n1", coupe: { raison: "delai", tourId: "a" } }]);
    const redit = recits([geste, coupe, row({ id: "n2", seq: 3, kind: "narration", actor: "ai", payload: { from_event: "a", text: "La porte cède enfin." } })]);
    expect(redit.map((i) => i.id)).toEqual(["n2"]);
    expect(redit[0]).not.toHaveProperty("coupe");
  });

  it("un tour sans récit donne son dernier geste à redemander, jamais un jet de PNJ ; un tour raconté, rien", () => {
    const jetPnj = row({ id: "p", seq: 3, kind: "roll", actor: "system" });
    expect(aRaconter([geste, row({ id: "d", seq: 2, kind: "roll", payload: { suite_du_tour: true } }), jetPnj])).toEqual(["d"]);
    expect(aRaconter([geste, coupe])).toEqual([null]);
    expect(aRaconter([geste, row({ id: "b", seq: 4 })])).toEqual([null, "b"]);
  });
});

describe("V4-226 — la scène dite par le moteur", () => {
  const geste = row({ id: "a", seq: 1, payload: { intent: { text: "j'entre" }, facts: ["Le personnage entre."] } });
  const dite = (du_tour: string, seq: number) =>
    row({ id: `s-${du_tour}`, seq, kind: "rule_application", actor: "system", payload: { source: "presents", du_tour, scene: { texte: "Voici Le Fanal.", tournures: ["arrivee:0"], moment: { day: 1, hour: 9, minute: 0 }, meteo: null, nouvelles: [] }, changes_text: [] } });
  const scenes = (evts: SessionEventRow[]) => withTurnSummaries(evts, null).flatMap((i) => (i.kind === "player_action" || i.kind === "roll" ? [i.scene ?? null] : []));

  it("se lit sous le geste ou le jet de son tour, et cède la place à un récit, même coupé", () => {
    expect(scenes([geste, dite("a", 2)])).toEqual(["Voici Le Fanal."]);
    expect(scenes([row({ id: "d", seq: 1, kind: "roll" }), dite("d", 2)])).toEqual(["Voici Le Fanal."]);
    expect(scenes([geste, dite("a", 2), row({ id: "n", seq: 3, kind: "narration", actor: "ai", payload: { from_event: "a", text: "La salle est pleine.", coupe: "delai" } })])).toEqual([null]);
  });

  it("n'envoie que le texte : ni tournures, ni clé de météo ; un payload abîmé ne casse rien", () => {
    expect(JSON.stringify(withTurnSummaries([geste, dite("a", 2)], null))).not.toMatch(/tournures|arrivee:0/);
    expect(scenes([geste, row({ id: "s", seq: 2, kind: "rule_application", actor: "system", payload: { du_tour: "a", scene: { texte: 3 } } })])).toEqual([null]);
  });

  it("V4-316 — porte les causes d'un détail quand le journal les a gardées, et rien sinon", () => {
    const avecCauses = row({ id: "s", seq: 2, kind: "rule_application", actor: "system", payload: { source: "presents", du_tour: "a", scene: { texte: "Il fait noir.", tournures: [], moment: { day: 1, hour: 23, minute: 0 }, meteo: null, nouvelles: [], causes: ["la nuit, dedans, sans lumière"] }, changes_text: [] } });
    expect(withTurnSummaries([geste, avecCauses], null).find((i) => i.kind === "player_action")).toMatchObject({ scene: "Il fait noir.", causes: ["la nuit, dedans, sans lumière"] });
    expect(withTurnSummaries([geste, dite("a", 2)], null).find((i) => i.kind === "player_action")).not.toHaveProperty("causes");
  });
});

describe("V4-313 — le combat raconté", () => {
  const ligne = "Aube attaque Loup avec Hache : 17 (dé : 12) contre CA 14 — touché.";
  const geste = row({ id: "a", seq: 1, kind: "roll", payload: { intent: { kind: "weapon_attack", text: "je frappe" }, facts: [ligne], attack: { expression: "1d20+5", total: 17 } } });
  const combat = (seq: number, texte: string) => row({ id: `c${seq}`, seq, kind: "rule_application", actor: "system", payload: { source: "combat_raconte", combat_de: "a", texte, tournures: ["coup:3"], changes_text: [] } });
  const pnj = row({ id: "p", seq: 3, kind: "rule_application", actor: "system", payload: { source: "npc_turns", changes_text: ["Loup touche Aube (18 contre CA 15), 6 dégâts perforants."] } });

  it("se lit sous le jet du tour, la suite d'un tour repris après le début, la scène du même tour après elles", () => {
    const scene = row({ id: "s", seq: 6, kind: "rule_application", actor: "system", payload: { source: "presents", du_tour: "a", scene: { texte: "Le calme revient.", tournures: [], moment: { day: 1, hour: 9, minute: 0 }, meteo: null, nouvelles: [] }, changes_text: [] } });
    const items = withTurnSummaries([geste, combat(2, "Ta hache mord."), pnj, combat(5, "Le loup réplique."), scene], null);
    expect(items[0]).toMatchObject({ kind: "roll", scene: "Ta hache mord. Le loup réplique. Le calme revient." });
  });

  it("le total, la CA et les dégâts restent lisibles dessous, et les tournures ne partent pas", () => {
    const envoye = JSON.stringify(withTurnSummaries([geste, combat(2, "Ta hache mord."), pnj], null));
    expect(envoye).toContain(ligne);
    expect(envoye).toContain("Loup touche Aube (18 contre CA 15), 6 dégâts perforants.");
    expect(envoye).not.toContain("coup:3");
  });

  it("cède la place à un récit d'IA", () => {
    const items = withTurnSummaries([geste, combat(2, "Ta hache mord."), row({ id: "n", seq: 4, kind: "narration", actor: "ai", payload: { from_event: "a", text: "Le loup recule." } })], null);
    expect(JSON.stringify(items)).not.toContain("Ta hache mord");
  });
});
