import { describe, expect, it } from "vitest";
import type { QuestBlockData } from "../schemas/blocks/quest";
import type { JournalEvent } from "./turnUndo";
import {
  abandonDansLaPhrase,
  ENJEU_DUNE_QUETE_LIBRE,
  abandonnerQuete,
  bilanDesQuetes,
  cocherEtapes,
  construireQueteProposee,
  echecDeLaQuete,
  objetsPresentsDansLeSac,
  queteVisee,
  remiseDesRecompenses,
  recompensesARemettre,
  etapesConstatees,
  RIEN_A_CONSTATER,
  seCocheALaMain,
  etatDesOffres,
  offresEnAttente,
  recompensesSelonEnjeu,
  repondreALOffre,
  reponseDansLaPhrase,
  validerNouvelleQuete,
  validerOffreExistante,
  validerAnnonce,
} from "./soloQuests";

const quete = (patch: Partial<QuestBlockData> = {}): QuestBlockData => ({
  __v: 1,
  state: "not_started",
  giver: { kind: "entity", id: "mira" },
  objectives: [{ id: "o1", text: "Retrouver l'anneau", done: false }],
  rewards: [],
  prerequisites: [],
  ...patch,
});

describe("validerNouvelleQuete", () => {
  const proposition = { giverId: "mira", title: "L'anneau perdu", objectives: [{ text: "Retrouver l'anneau" }, { text: " Le rapporter à Mira ", check: { kind: "item_given" as const, name: "anneau", entity_id: "mira" } }], stakes: "modeste" as const };

  it("accepte une quête dont le donneur est présent", () => {
    const v = validerNouvelleQuete(proposition, { presentIds: ["mira", "grelin"], titresConnus: [] });
    expect(v).toEqual({ ok: true, title: "L'anneau perdu", objectives: [{ text: "Retrouver l'anneau" }, { text: "Le rapporter à Mira", check: { kind: "item_given", name: "anneau", entity_id: "mira" } }] });
  });

  it("refuse une quête dont le donneur n'est pas présent", () => {
    expect(validerNouvelleQuete(proposition, { presentIds: ["grelin"], titresConnus: [] })).toEqual({ ok: false, raison: "donneur_absent" });
  });

  it("refuse une quête sans étape ou sans titre", () => {
    expect(validerNouvelleQuete({ ...proposition, objectives: [{ text: "  " }] }, { presentIds: ["mira"], titresConnus: [] })).toEqual({ ok: false, raison: "sans_etape" });
    expect(validerNouvelleQuete({ ...proposition, title: " " }, { presentIds: ["mira"], titresConnus: [] })).toEqual({ ok: false, raison: "sans_titre" });
  });

  it("refuse une quête qui existe déjà sous ce titre, sans tenir compte des accents ni de la casse", () => {
    expect(validerNouvelleQuete({ ...proposition, title: "l'ANNEAU perdu" }, { presentIds: ["mira"], titresConnus: ["L'anneau perdu"] })).toEqual({ ok: false, raison: "deja_connue" });
  });

  it("garde cinq étapes au plus", () => {
    const v = validerNouvelleQuete({ ...proposition, objectives: ["a", "b", "c", "d", "e", "f"].map((text) => ({ text })) }, { presentIds: ["mira"], titresConnus: [] });
    expect(v.ok && v.objectives.map((o) => o.text)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("validerAnnonce", () => {
  it("une annonce n'a pas de donneur présent ; elle garde les autres refus", () => {
    expect(validerAnnonce({ title: "Loups au moulin", objectives: [{ text: "Chasser les loups" }], stakes: "serieux" }, { titresConnus: [] })).toEqual({ ok: true, title: "Loups au moulin", objectives: [{ text: "Chasser les loups" }] });
    expect(validerAnnonce({ title: "loups au moulin", objectives: [{ text: "x" }], stakes: "serieux" }, { titresConnus: ["Loups au moulin"] })).toEqual({ ok: false, raison: "deja_connue" });
    expect(validerAnnonce({ title: "x", objectives: [], stakes: "serieux" }, { titresConnus: [] })).toEqual({ ok: false, raison: "sans_etape" });
  });
});

describe("validerOffreExistante", () => {
  it("propose une quête du wiki pas commencée dont le donneur est là", () => {
    expect(validerOffreExistante(quete(), ["mira"])).toEqual({ ok: true });
  });
  it("refuse si le donneur est absent, ou sans donneur", () => {
    expect(validerOffreExistante(quete(), ["grelin"])).toEqual({ ok: false, raison: "donneur_absent" });
    expect(validerOffreExistante(quete({ giver: null }), ["mira"])).toEqual({ ok: false, raison: "donneur_absent" });
  });
  it("refuse une quête déjà commencée ou finie", () => {
    expect(validerOffreExistante(quete({ state: "in_progress" }), ["mira"])).toEqual({ ok: false, raison: "deja_commencee" });
  });
});

describe("recompensesSelonEnjeu", () => {
  it("chiffre l'XP selon l'enjeu et le niveau, jamais l'IA, et jamais d'or", () => {
    expect(recompensesSelonEnjeu("modeste", 1)).toEqual([{ id: "recompense-xp", text: "30 XP", grant: { kind: "xp", amount: 30 } }]);
    // Niveau 3 : 2 700 - 900 = 1 800 PX vers le niveau 4 ; un grand enjeu en vaut la moitié.
    expect(recompensesSelonEnjeu("grand", 3).map((r) => r.grant)).toEqual([{ kind: "xp", amount: 900 }]);
    expect(recompensesSelonEnjeu("serieux", 3).map((r) => r.grant)).toEqual([{ kind: "xp", amount: 450 }]);
  });
  it("donne toujours un peu d'XP, même au niveau 20", () => {
    expect(recompensesSelonEnjeu("modeste", 20)[0]?.grant).toEqual({ kind: "xp", amount: 5000 });
  });
});

describe("construireQueteProposee", () => {
  it("pose une quête pas commencée, son donneur et ses étapes non cochées", () => {
    let n = 0;
    const data = construireQueteProposee({ title: "L'anneau perdu", objectives: [{ text: "Retrouver l'anneau" }, { text: "Le rapporter", check: { kind: "have_item", name: "anneau" } }] }, { giverId: "mira", rewards: [], newId: () => `id-${++n}` });
    expect(data).toEqual({
      __v: 1,
      state: "not_started",
      giver: { kind: "entity", id: "mira" },
      objectives: [
        { id: "id-1", text: "Retrouver l'anneau", done: false },
        // V3.2-95 : l'objet à rapporter devient une vérification du moteur.
        { id: "id-2", text: "Le rapporter", done: false, check: { kind: "have_item", name: "anneau" } },
      ],
      rewards: [],
      prerequisites: [],
    });
  });
});

describe("reponseDansLaPhrase", () => {
  it.each([
    ["J'accepte.", "accept"],
    ["D'accord, je m'en charge", "accept"],
    ["Marché conclu !", "accept"],
    ["Je refuse poliment.", "refuse"],
    ["Non merci, sans moi.", "refuse"],
    ["Je n'accepte pas", "refuse"],
    ["Je décline l'offre", "refuse"],
    ["Je bois ma bière", null],
    ["J'accepte la quête « L'anneau perdu ».", "accept"],
  ])("%s → %s", (phrase, attendu) => {
    expect(reponseDansLaPhrase(phrase)).toBe(attendu);
  });
});

describe("repondreALOffre", () => {
  it("accepter fait passer la quête en cours", () => {
    expect(repondreALOffre(quete(), "accept")).toEqual({ ok: true, data: quete({ state: "in_progress" }) });
  });
  it("refuser la laisse pas commencée : elle pourra être reproposée", () => {
    expect(repondreALOffre(quete(), "refuse")).toEqual({ ok: true, data: quete() });
  });
  it("on ne répond pas à une quête déjà commencée", () => {
    expect(repondreALOffre(quete({ state: "in_progress" }), "accept")).toEqual({ ok: false, raison: "pas_en_attente" });
  });
});

const ev = (id: string, seq: number, kind: string, payload: Record<string, unknown>, actor = "system"): JournalEvent => ({ id, seq, kind, actor, payload });
const offre = (id: string, seq: number, blockId: string, title = "L'anneau perdu") =>
  ev(id, seq, "world_update", { quest_offer: { block_id: blockId, entity_id: `e-${blockId}`, title, giver_name: "Mira", objectives: ["Retrouver l'anneau"], reward_text: null } });
const reponse = (id: string, seq: number, blockId: string, decision: "accepted" | "refused") =>
  ev(id, seq, "world_update", { quest_change: { block_id: blockId, entity_id: `e-${blockId}`, title: "L'anneau perdu", from: "not_started", to: decision === "accepted" ? "in_progress" : "not_started", decision } });

describe("etatDesOffres et offresEnAttente", () => {
  it("une offre sans réponse est en attente, puis acceptée ou refusée", () => {
    const journal = [offre("a", 1, "q1"), offre("b", 2, "q2"), reponse("c", 3, "q2", "refused")];
    expect(etatDesOffres(journal)).toEqual(new Map([["a", "en_attente"], ["b", "refusee"]]));
    expect(offresEnAttente(journal).map((o) => o.blockId)).toEqual(["q1"]);
    expect(etatDesOffres([...journal, reponse("d", 4, "q1", "accepted")]).get("a")).toBe("acceptee");
  });

  it("une réponse défaite par « Annuler ce tour » rend l'offre de nouveau en attente", () => {
    const journal = [offre("a", 1, "q1"), ev("p", 2, "player_action", {}, "player"), reponse("c", 3, "q1", "accepted"), ev("u", 4, "system", { undo_turn: { event_ids: ["p", "c"] } })];
    expect(etatDesOffres(journal).get("a")).toBe("en_attente");
    expect(offresEnAttente(journal).map((o) => o.blockId)).toEqual(["q1"]);
  });

  it("une offre défaite disparaît", () => {
    const journal = [offre("a", 1, "q1"), ev("u", 2, "system", { undo_turn: { event_ids: ["a"] } })];
    expect(etatDesOffres(journal).size).toBe(0);
    expect(offresEnAttente(journal)).toEqual([]);
  });

  it("une quête reproposée après un refus redevient en attente", () => {
    const journal = [offre("a", 1, "q1"), reponse("b", 2, "q1", "refused"), offre("c", 3, "q1")];
    expect(etatDesOffres(journal)).toEqual(new Map([["a", "refusee"], ["c", "en_attente"]]));
    expect(offresEnAttente(journal).map((o) => o.eventId)).toEqual(["c"]);
  });
});

// ——— V3.2-95 : la quête avance avec l'histoire ———

const enCours = (patch: Partial<QuestBlockData> = {}): QuestBlockData =>
  quete({
    state: "in_progress",
    objectives: [
      { id: "o1", text: "Retrouver l'anneau", done: false },
      { id: "o2", text: "Rapporter l'anneau à Mira", done: false, check: { kind: "have_item", name: "anneau" } },
    ],
    rewards: [{ id: "recompense-xp", text: "30 XP", grant: { kind: "xp", amount: 30 } }],
    ...patch,
  });

describe("V4-24 — etapesConstatees : un fait du moteur coche, jamais la parole du récit", () => {
  const etapes = (...objectives: QuestBlockData["objectives"]) => enCours({ objectives });
  const etape = (id: string, check?: QuestBlockData["objectives"][number]["check"], text = id) => ({ id, text, done: false, ...(check ? { check } : {}) });
  const donner = { ...RIEN_A_CONSTATER, dons: [{ objet: "« Anneau de Mira »", a: "mira" }] };

  it("« rapporter l'objet » se coche quand l'objet est remis à la bonne personne, pas quand il est dans le sac", () => {
    const q = etapes(etape("o1", { kind: "have_item", name: "anneau" }, "Retrouver l'anneau"), etape("o2", { kind: "item_given", name: "anneau", entity_id: "mira" }, "Rapporter l'anneau à Mira"));
    expect(etapesConstatees(q, { ...RIEN_A_CONSTATER, objets: ["Anneau de Mira"] })).toEqual(["o1"]);
    expect(etapesConstatees(q, { ...RIEN_A_CONSTATER, dons: [{ objet: "Anneau de Mira", a: "odon" }] })).toEqual([]);
    // Trouvé et remis dans le même tour : l'étape d'avant suit.
    expect(etapesConstatees(q, donner)).toEqual(["o1", "o2"]);
  });
  it("une quête d'avant V4-24 dit « le rapporter » avec un simple objet à avoir : il faut quand même le remettre", () => {
    const q = etapes(etape("o1", { kind: "have_item", name: "anneau" }, "Le rapporter à Mira"));
    expect(etapesConstatees(q, { ...RIEN_A_CONSTATER, objets: ["Anneau de Mira"] })).toEqual([]);
    expect(etapesConstatees(q, donner)).toEqual(["o1"]);
  });
  it("un mort, un lieu atteint, une menace détruite, une intrigue déjouée", () => {
    const q = etapes(etape("mort", { kind: "npc_dead", entity_id: "loup" }), etape("lieu", { kind: "reach_location", entity_id: "tour" }));
    expect(etapesConstatees(q, { ...RIEN_A_CONSTATER, morts: new Set(["loup"]), lieux: ["auberge"] })).toEqual(["mort"]);
    expect(etapesConstatees(q, { ...RIEN_A_CONSTATER, lieux: ["tour"] })).toEqual(["lieu"]);
    // La fin emporte le chemin, même ce que rien ne vérifiait.
    const menace = etapes(etape("trouver"), etape("detruire", { kind: "threat_destroyed", seed: 7 }), etape("raconter"));
    expect(etapesConstatees(menace, { ...RIEN_A_CONSTATER, menacesDetruites: new Set([8]) })).toEqual([]);
    expect(etapesConstatees(menace, { ...RIEN_A_CONSTATER, menacesDetruites: new Set([7]) })).toEqual(["trouver", "detruire"]);
    expect(etapesConstatees(etapes(etape("a"), etape("b", { kind: "intrigue_foiled", seed: 7 })), { ...RIEN_A_CONSTATER, intriguesDejouees: new Set([7]) })).toEqual(["a", "b"]);
  });
  it("« revenir en parler » attend que le reste soit fait", () => {
    const q = etapes(etape("aller", { kind: "reach_location", entity_id: "tour" }), etape("revenir", { kind: "talked_to", entity_id: "mira" }));
    const parler = { ...RIEN_A_CONSTATER, parleA: new Set(["mira"]) };
    expect(etapesConstatees(q, parler)).toEqual([]);
    expect(etapesConstatees({ ...q, objectives: [{ ...q.objectives[0]!, done: true }, q.objectives[1]!] }, parler)).toEqual(["revenir"]);
  });
  it("rien pour une étape sans vérification, déjà faite, ou une quête pas en cours", () => {
    expect(etapesConstatees(etapes(etape("convaincre")), donner)).toEqual([]);
    const q = etapes(etape("o1", { kind: "item_given", name: "anneau", entity_id: "mira" }));
    expect(etapesConstatees({ ...q, state: "not_started" }, donner)).toEqual([]);
    expect(etapesConstatees({ ...q, objectives: [{ ...q.objectives[0]!, done: true }] }, donner)).toEqual([]);
  });
  it("se coche à la main ce que le moteur ne vérifie pas, ou pas entièrement", () => {
    expect(seCocheALaMain(etape("convaincre"))).toBe(true);
    expect(seCocheALaMain(etape("dejouer", { kind: "intrigue_foiled", seed: 1 }))).toBe(true);
    expect(seCocheALaMain(etape("rapporter", { kind: "have_item", name: "anneau" }))).toBe(false);
    expect(seCocheALaMain({ ...etape("convaincre"), done: true })).toBe(false);
  });
});

describe("cocherEtapes", () => {
  it("coche l'étape ; la dernière fait réussir la quête", () => {
    const une = cocherEtapes(enCours(), ["o1"]);
    expect(une).toEqual({ ok: true, data: { ...enCours(), objectives: [{ ...enCours().objectives[0]!, done: true }, enCours().objectives[1]!] }, reussie: false });
    const deux = cocherEtapes(une.ok ? une.data : enCours(), ["o2"]);
    expect(deux.ok && deux.data.state).toBe("succeeded");
    expect(cocherEtapes(enCours(), ["o1", "o2"])).toMatchObject({ ok: true, reussie: true });
  });
  it("rien sur une quête qui n'est pas en cours, ou une étape inconnue", () => {
    expect(cocherEtapes(enCours({ state: "succeeded" }), ["o1"])).toEqual({ ok: false, raison: "pas_en_cours" });
    expect(cocherEtapes(enCours(), ["zz"])).toEqual({ ok: false, raison: "etape_inconnue" });
    expect(cocherEtapes(enCours(), [])).toEqual({ ok: false, raison: "etape_inconnue" });
  });
});

describe("recompensesARemettre", () => {
  it("rend ce que le moteur remet, jamais une récompense en texte seul", () => {
    const data = enCours({ rewards: [{ id: "a", text: "30 XP", grant: { kind: "xp", amount: 30 } }, { id: "b", text: "la gratitude du village" }, { id: "c", text: "10 po", grant: { kind: "coins", coin: "gp", amount: 10 } }] });
    expect(recompensesARemettre(data)).toEqual([{ kind: "xp", amount: 30 }, { kind: "coins", coin: "gp", amount: 10 }]);
  });
});

describe("remiseDesRecompenses", () => {
  it("sépare l'XP de ce qui entre dans le sac", () => {
    expect(remiseDesRecompenses([{ kind: "xp", amount: 30 }, { kind: "xp", amount: 5 }, { kind: "coins", coin: "gp", amount: 10 }, { kind: "item", name: "Anneau de Mira" }])).toEqual({
      xp: 35,
      receive: [{ kind: "coins", coin: "gp", amount: 10 }, { kind: "item", item: { label: "Anneau de Mira" }, qty: 1 }],
    });
  });
  it("rien à remettre : rien", () => {
    expect(remiseDesRecompenses([])).toEqual({ xp: 0, receive: [] });
  });
});

describe("queteVisee", () => {
  const quetes = [{ blockId: "a", title: "L'anneau perdu" }, { blockId: "b", title: "La cave aux rats" }];
  it("la quête nommée dans la phrase", () => {
    expect(queteVisee("J'abandonne la quête de la cave aux rats", quetes)).toBe("b");
  });
  it("une seule quête en cours : elle", () => {
    expect(queteVisee("J'abandonne la quête", [quetes[0]!])).toBe("a");
  });
  it("plusieurs, aucune nommée : aucune, le moteur ne devine pas", () => {
    expect(queteVisee("J'abandonne la quête", quetes)).toBeNull();
    expect(queteVisee("J'abandonne la quête", [])).toBeNull();
  });
});

describe("echecDeLaQuete", () => {
  const maintenant = { day: 3, hour: 12, minute: 0 };
  it("échoue quand le donneur est mort, ou le délai passé", () => {
    expect(echecDeLaQuete(enCours(), { donneurMort: true, maintenant })).toBe("donneur_mort");
    expect(echecDeLaQuete(enCours({ deadline: { day: 3, hour: 11, minute: 59 } }), { donneurMort: false, maintenant })).toBe("delai_passe");
    expect(echecDeLaQuete(enCours({ deadline: { day: 3, hour: 12, minute: 0 } }), { donneurMort: false, maintenant })).toBeNull();
  });
  it("seulement pour une quête en cours", () => {
    expect(echecDeLaQuete(enCours({ state: "succeeded" }), { donneurMort: true, maintenant })).toBeNull();
  });
});

describe("abandon", () => {
  it.each([
    ["J'abandonne la quête.", true],
    ["Je laisse tomber cette quête", true],
    ["je renonce à cette quête", true],
    ["je renonce à boire", false],
    ["J'abandonne le combat", false],
    ["Je bois", false],
  ])("%s → %s", (phrase, attendu) => {
    expect(abandonDansLaPhrase(phrase)).toBe(attendu);
  });
  it("une quête en cours passe abandonnée", () => {
    expect(abandonnerQuete(enCours())).toEqual({ ok: true, data: enCours({ state: "abandoned" }) });
    expect(abandonnerQuete(quete())).toEqual({ ok: false, raison: "pas_en_cours" });
  });
});

describe("objetsPresentsDansLeSac", () => {
  it("lit les libellés libres et les noms des fiches visées", () => {
    const sac = { __v: 1 as const, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, items: [
      { id: "a", qty: 1, label: "Corde" },
      { id: "b", qty: 1, ref: { kind: "entity" as const, id: "anneau-id" } },
      { id: "c", qty: 0, label: "Torche usée" },
    ] };
    expect(objetsPresentsDansLeSac(sac, new Map([["anneau-id", "Anneau de Mira"]]))).toEqual(["Corde", "Anneau de Mira"]);
  });
});

describe("bilanDesQuetes", () => {
  const chg = (id: string, seq: number, to: string) => ev(id, seq, "world_update", { quest_change: { block_id: `q-${id}`, from: "in_progress", to } });
  it("compte les quêtes réussies et échouées, sans ce qu'une annulation a défait", () => {
    const journal = [chg("a", 1, "succeeded"), chg("b", 2, "failed"), chg("c", 3, "succeeded"), chg("d", 4, "abandoned"), ev("u", 5, "system", { undo_turn: { event_ids: ["c"] } })];
    expect(bilanDesQuetes(journal)).toEqual({ reussies: 1, echouees: 1, abandonnees: 1 });
  });
});

describe("ENJEU_DUNE_QUETE_LIBRE (V3.2-112)", () => {
  it("une quête libre de l'IA reste modeste", () => {
    expect(ENJEU_DUNE_QUETE_LIBRE).toBe("modeste");
  });
});
