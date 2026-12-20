import { describe, expect, it } from "vitest";
import type { FilItem } from "@/lib/solo/types";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { aurasNommees, avecSecondsToursCompacts, entreesDuJournal, estGrandEcran, lignesCompactes, partiesDeDuree, zonesEtEffets } from "./ecranBataille";

const base = { seq: 1, createdAt: "2026-12-12T10:00:00.000Z" };
function ligne(p: Partial<CombatParticipantRow>): CombatParticipantRow {
  return {
    id: "p1", combat_id: "c", source_kind: "statblock", entity_id: null, rule_key: null, label: "Gobelin 1", initiative: 12, ac: 15, hp_max: 10, hp_current: 7, temp_hp: 0,
    conditions: [], concentration: null, resources_used: {}, turn_usage: {}, is_ally: false, display_order: 0, created_at: "", pos_x: null, pos_y: null, hidden_from_players: false,
    stealth_total: null, form: null, summoned_by: null, controlled_by: null, source_rule_key: null, ...p,
  };
}

describe("estGrandEcran (V4-158)", () => {
  it("demande l'écran large ET un conteneur assez large pour trois colonnes", () => {
    expect(estGrandEcran(true, 1200)).toBe(true);
    expect(estGrandEcran(true, 500)).toBe(false);
    expect(estGrandEcran(false, 1200)).toBe(false);
  });
});

describe("lignesCompactes", () => {
  it("donne rang, nom, CA, premier état, PV chiffrés et anneau, dans l'ordre reçu", () => {
    const l = lignesCompactes([ligne({ id: "a", conditions: ["Empoigné", "À terre"] }), ligne({ id: "b", label: "Lyra", hp_max: null, hp_current: null, ac: null })], "b");
    expect(l[0]).toMatchObject({ id: "a", rang: 1, nom: "Gobelin 1", ca: 15, premierEtat: "Empoigné", autresEtats: 1, pv: "7/10", actif: false });
    expect(l[0]!.anneau).not.toBeNull();
    expect(l[1]).toMatchObject({ id: "b", rang: 2, ca: null, premierEtat: null, autresEtats: 0, pv: null, anneau: null, actif: true });
  });

  it("une créature à 0 PV est marquée hors de combat", () => {
    expect(lignesCompactes([ligne({ hp_current: 0 })], null)[0]!.horsCombat).toBe(true);
  });
  it("V4-114 : la pastille de conduite suit sa ligne, et seulement elle", () => {
    const l = lignesCompactes([ligne({ id: "a" }), ligne({ id: "b" })], null, [{ participantId: "b", texte: "Confusion · d10 = 4 : ne bouge pas, ne fait rien" }]);
    expect(l.map((x) => x.conduite)).toEqual([null, "Confusion · d10 = 4 : ne bouge pas, ne fait rien"]);
  });
});

describe("entreesDuJournal", () => {
  const jet: FilItem = { ...base, id: "j", kind: "roll", facts: ["Lyra attaque : touche"], total: 17, verdict: "success", trace: [], origin: null, actionText: null };
  const effet: FilItem = { ...base, id: "e", seq: 2, createdAt: "2026-12-12T10:01:00.000Z", kind: "rule_application", changes: ["Gobelin 1 : -5 PV"], hints: [], ignored: [] };
  const recit: FilItem = { ...base, id: "n", seq: 3, kind: "narration", text: "Il pleut.", npcReaction: null };
  const ancien: FilItem = { ...base, id: "v", seq: 0, createdAt: "2026-12-12T08:00:00.000Z", kind: "roll", facts: ["avant le combat"], total: 3, verdict: null, trace: [], origin: null, actionText: null };

  it("garde les jets et les effets du combat, jamais le récit ni ce qui précède le combat", () => {
    const e = entreesDuJournal([ancien, jet, effet, recit], "2026-12-12T09:00:00.000Z", []);
    expect(e.map((x) => [x.id, x.marque])).toEqual([["j", "jet"], ["e", "effet"]]);
    expect(e[0]).toMatchObject({ texte: "Lyra attaque : touche", total: 17 });
  });

  it("marque les corrections faites à la main et les range par date avec le reste", () => {
    const e = entreesDuJournal([jet, effet], "2026-12-12T09:00:00.000Z", [{ id: "m1", quand: "2026-12-12T10:00:30.000Z", texte: "PV -5" }]);
    expect(e.map((x) => x.id)).toEqual(["j", "m1", "e"]);
    expect(e[1]!.marque).toBe("main");
  });

  it("V4-166 : montre la note de monde d'un jet contre la mort comme un effet", () => {
    const mort: FilItem = { ...base, id: "m", seq: 4, createdAt: "2026-12-12T10:02:00.000Z", kind: "world_update", note: "Jet contre la mort : 15" };
    const e = entreesDuJournal([jet, mort], "2026-12-12T09:00:00.000Z", []);
    expect(e.map((x) => [x.id, x.marque, x.texte])).toEqual([["j", "jet", "Lyra attaque : touche"], ["m", "effet", "Jet contre la mort : 15"]]);
  });

  it("V4-166 : une note du combat est un effet, une correction à la main garde sa marque", () => {
    const note: FilItem = { ...base, id: "c", seq: 5, createdAt: "2026-12-12T10:03:00.000Z", kind: "combat_note", note: "Mage commence à lancer Boule de feu", byHand: false };
    const main: FilItem = { ...base, id: "h", seq: 6, createdAt: "2026-12-12T10:04:00.000Z", kind: "combat_note", note: "Gobelin 1 : PV -5", byHand: true };
    const e = entreesDuJournal([note, main], "2026-12-12T09:00:00.000Z", []);
    expect(e.map((x) => [x.id, x.marque])).toEqual([["c", "effet"], ["h", "main"]]);
  });
});

describe("zonesEtEffets", () => {
  it("liste les zones, les auras portées et les états posés", () => {
    const ps = [ligne({ id: "a", label: "Bruna", entity_id: "e1", source_kind: "entity" }), ligne({ id: "b", label: "Gobelin 1", conditions: ["Effrayé"] })];
    const l = zonesEtEffets({ zones: [{ id: "z", label: "Toile d'araignée", forme: "cercle", taille: 3, ancreId: "b", opaque: false }], participants: ps, porteursDAura: ["a"] });
    expect(l.map((x) => [x.genre, x.titre])).toEqual([["zone", "Toile d'araignée"], ["aura", "Bruna"], ["etat", "Effrayé"]]);
    expect(l[0]!.detail).toContain("Gobelin 1");
    expect(l[2]!.detail).toBe("Gobelin 1");
    expect(l[0]!.duree).toEqual([]);
  });
  it("porte la durée d'une zone quand la lecture la donne", () => {
    const ps = [ligne({ id: "b", label: "Gobelin 1" })];
    const l = zonesEtEffets({ zones: [{ id: "z", label: "Toile", forme: "cercle", taille: 3, ancreId: "b", opaque: false, duree: { tours: 10, finDeTourDe: null, concentration: true, repos: false } }], participants: ps, porteursDAura: [] });
    expect(l[0]!.duree).toEqual([{ cle: "tours", nombre: 10 }, { cle: "concentration" }]);
  });
});

describe("partiesDeDuree", () => {
  const nomDe = (id: string) => (id === "a" ? "Bruna" : "—");
  it("rend les tours, la fin de tour d'un participant, la concentration et le repos", () => {
    expect(partiesDeDuree({ tours: 3, finDeTourDe: null, concentration: true, repos: false }, nomDe)).toEqual([{ cle: "tours", nombre: 3 }, { cle: "concentration" }]);
    expect(partiesDeDuree({ tours: null, finDeTourDe: "a", concentration: false, repos: false }, nomDe)).toEqual([{ cle: "finDeTour", nom: "Bruna" }]);
    expect(partiesDeDuree({ tours: null, finDeTourDe: null, concentration: false, repos: true }, nomDe)).toEqual([{ cle: "repos" }]);
  });
  it("ne rend rien quand la durée est absente ou non chiffrée", () => {
    expect(partiesDeDuree(undefined, nomDe)).toEqual([]);
    expect(partiesDeDuree({ tours: null, finDeTourDe: null, concentration: false, repos: false }, nomDe)).toEqual([]);
  });
});

describe("avecSecondsToursCompacts (V4-126)", () => {
  const ps = [ligne({ id: "a", label: "Ogre", initiative: 20 }), ligne({ id: "v", label: "Voleur", initiative: 15 }), ligne({ id: "g", label: "Gobelin", initiative: 8 })];
  it("insère la ligne « 2e tour » à rang − 10 et la rend active à son tour", () => {
    const l = avecSecondsToursCompacts(lignesCompactes(ps, null), ps, [{ index: 1, rang: 5, ouvert: true }], { turnIndex: 1, enCours: true });
    expect(l.map((x) => x.id)).toEqual(["a", "v", "g", "v"]);
    expect(l[3]).toMatchObject({ second: true, rang: 5, actif: true });
    expect(l[1]?.actif).toBe(false);
  });
  it("sans second tour : les lignes telles quelles", () => {
    expect(avecSecondsToursCompacts(lignesCompactes(ps, "a"), ps, [], { turnIndex: 0, enCours: true })).toHaveLength(3);
  });
});

describe("V4-188 (esquisse 1A) : la monture contrôlée dans l'ordre compact", () => {
  it("passe sous son cavalier, en retrait", async () => {
    const { monturesEnRetrait } = await import("./ecranBataille");
    const l = (id: string) => ({ id, rang: 1, nom: id, ca: null, premierEtat: null, autresEtats: 0, pv: null, anneau: null, actif: false, horsCombat: false, conduite: null }) as unknown as import("./ecranBataille").LigneCompacte;
    const participants = [
      { id: "cheval", conditions: ["monture_de:pj:controlee"] },
      { id: "pj", conditions: ["en_selle_sur:cheval:9"] },
    ] as unknown as Parameters<typeof monturesEnRetrait>[1];
    expect(monturesEnRetrait([l("cheval"), l("pj")], participants).map((x) => [x.id, x.enRetrait ?? false])).toEqual([["pj", false], ["cheval", true]]);
  });
});

describe("aurasNommees (V4-166)", () => {
  it("nomme chaque aura par son porteur et oublie celle d'une ligne disparue", () => {
    expect(aurasNommees([{ porteurId: "a", rayonM: 3 }, { porteurId: "x", rayonM: 9 }], [ligne({ id: "a", label: "Bruna" })])).toEqual([{ porteurId: "a", rayonM: 3, nom: "Bruna" }]);
  });

  it("zonesEtEffets dit le rayon d'une aura connue", () => {
    const l = zonesEtEffets({ zones: [], participants: [ligne({ id: "a", label: "Bruna" })], porteursDAura: ["a"], aurasDuPlan: [{ porteurId: "a", rayonM: 3 }] });
    expect(l).toEqual([{ id: "a:a", genre: "aura", titre: "Bruna", detail: "3 m", duree: [] }]);
  });
});
