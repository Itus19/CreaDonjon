import { describe, expect, it } from "vitest";
import { CLES_DE_RANG, JEUX_DE_LIBELLES, RANGS, avisDuComptoir, dangerDeLaMenace, droitsDuRang, estUnRefus, rangDeLaCompagnie, rangDeLaQuete, rangDuPnj, type Rang } from "./rangs";
import { afficheDeLaQuete, auRegistre, suiteAuRegistre, type AfficheAuJournal } from "./registreDeGuilde";
import type { JournalEvent } from "./turnUndo";
import fr from "@/messages/fr.json";
import en from "@/messages/en.json";

/** V4-353 (`specs/societes.md` §11.5) — les rangs, déduits et jamais gardés. */
const [E, D, C, B, A, S, SS] = [0, 1, 2, 3, 4, 5, 6] as const;

describe("les données", () => {
  it("sept rangs, dans l'ordre des dangers, des points et des seuils", () => {
    expect(RANGS.map((r) => r.cle)).toEqual([...CLES_DE_RANG]);
    for (const k of ["fpMax", "ddMax", "points", "niveau", "primePo"] as const) for (let i = 1; i < 7; i++) expect(RANGS[i]![k]).toBeGreaterThan(RANGS[i - 1]![k] as number);
    expect(RANGS.reduce((n, r) => n + r.pyramide, 0)).toBe(1_000);
  });
  it("trois jeux de libellés, dans les deux langues", () => {
    for (const m of [fr, en]) for (const jeu of JEUX_DE_LIBELLES) expect(Object.keys(m.solo.guilde.rangs[jeu])).toEqual([...CLES_DE_RANG]);
  });
});

describe("le rang d'une quête", () => {
  it("lit le facteur de puissance, sinon le DD", () => {
    expect([0, 0.5, 1, 2, 3, 5, 6, 9, 10, 14, 15, 19, 20, 30].map((fp) => rangDeLaQuete({ fp }))).toEqual([E, E, D, D, C, C, B, B, A, A, S, S, SS, SS]);
    expect([5, 10, 15, 20, 25, 30].map((dd) => rangDeLaQuete({ dd }))).toEqual([E, E, D, C, B, A]);
  });
  it("les étapes d'une menace donnent E, D, C, B", () => {
    expect([0, 1, 2, 3].map((e) => rangDeLaQuete(dangerDeLaMenace(e)))).toEqual([E, D, C, B]);
  });
});

describe("le comptoir", () => {
  const avis = (quete: Rang, compagnie: Rang, plus = {}) => avisDuComptoir({ quete, compagnie, taille: 4, aLEpreuve: false, ...plus });
  it("ne donne pas une quête de rang C à une compagnie de rang E", () => {
    expect(avis(C, E)).toBe("refus_rang");
    expect(estUnRefus(avis(C, E))).toBe(true);
    expect(avis(D, E)).toBe("au_dessus");
    expect(avis(E, E)).toBe("ok");
  });
  it("avertit une compagnie à court de bras, sans la refuser", () => {
    expect(avis(C, C, { taille: 2 })).toBe("a_court_de_bras");
    expect(avis(D, C, { taille: 1 })).toBe("ok");
  });
  it("la mise à l'épreuve demande une quête du rang en dessous", () => {
    expect(avis(C, C, { aLEpreuve: true })).toBe("refus_epreuve");
    expect(avis(D, C, { aLEpreuve: true })).toBe("ok");
    expect(avis(E, E, { aLEpreuve: true })).toBe("ok");
  });
  it("une compagnie vaut son deuxième membre", () => {
    expect(rangDeLaCompagnie([A, E, E, E])).toBe(E);
    expect(rangDeLaCompagnie([C, D, B])).toBe(C);
    expect(rangDeLaCompagnie([B])).toBe(B);
  });
});

describe("le rang d'une personne de la guilde", () => {
  const tirer = (n: number, p: Partial<Parameters<typeof rangDuPnj>[0]> = {}) => Array.from({ length: n }, (_, graine) => rangDuPnj({ graine, niveau: 20, age: 40, maison: "hall", ...p }));
  it("suit la pyramide d'une salle", () => {
    const parts = [E, D, C, B, A, S].map((r) => tirer(5_000).filter((x) => x === r).length / 50);
    [55, 25, 12, 5, 2, 1].forEach((voulu, i) => expect(Math.abs(parts[i]! - voulu)).toBeLessThan(2));
  });
  it("est borné par le niveau, l'âge et la maison, et ne change pas", () => {
    expect(Math.max(...tirer(2_000, { niveau: 4 }))).toBe(D);
    expect(Math.max(...tirer(2_000, { age: 17 }))).toBe(D);
    expect(Math.max(...tirer(2_000, { maison: "counter" }))).toBe(B);
    expect(tirer(50)).toEqual(tirer(50));
  });
});

describe("ce qu'un rang ouvre", () => {
  it("s'ajoute aux rangs d'en dessous, et dépend du statut", () => {
    expect(droitsDuRang(D, "tolerated")).toEqual(["notice_board", "common_room", "sell_spoils", "identify"]);
    expect(droitsDuRang(D, "chartered")).toContain("gate_toll_free");
    expect(droitsDuRang(SS, "banned")).toEqual([]);
  });
});

// ——— Le registre ———

let seq = 0;
const ev = (payload: Record<string, unknown>, kind = "world_update"): JournalEvent => ({ id: `e${++seq}`, seq, kind, actor: "system", payload });
const inscrire = () => ev({ guild_change: { kind: "enrolled", pc: "pj", house: "brumeval", name: "Brumeval" } });
let quete = 0;
const jouer = (rank: Rang, to: string, plus: Partial<AfficheAuJournal> = {}) => {
  const block_id = `q${++quete}`;
  return [ev({ quest_change: { block_id, decision: "accepted", to: "in_progress", guild: { rank, deposit_cp: 10, house: "brumeval", ...plus } } }), ev({ quest_change: { block_id, to } })];
};
const plusieurs = (n: number, rank: Rang, to = "succeeded", plus = {}) => Array.from({ length: n }, () => jouer(rank, to, plus)).flat();

describe("le registre, relu dans le journal", () => {
  it("sans inscription, aucune plaque et aucun point", () => {
    expect(auRegistre(plusieurs(12, E), "pj")).toMatchObject({ maison: null, rang: E, points: 0 });
  });
  it("dix points font passer au rang D ; une quête ordinaire ne compte pas", () => {
    expect(auRegistre([inscrire(), ...plusieurs(9, E), ev({ quest_change: { block_id: "x", to: "succeeded" } })], "pj")).toMatchObject({ rang: E, points: 9 });
    expect(auRegistre([inscrire(), ...plusieurs(10, E)], "pj")).toMatchObject({ rang: D, points: 10, maison: { cityId: "brumeval" } });
  });
  it("annuler un tour fait redescendre", () => {
    const j = [inscrire(), ...plusieurs(10, E)];
    const dernier = j.at(-1)!;
    expect(auRegistre([...j, ev({ undo_turn: { event_ids: [dernier.id] } }, "system")], "pj")).toMatchObject({ rang: E, points: 9 });
  });
  it("le rang C attend son épreuve : une quête de rang C, une fois les points là", () => {
    const j = [inscrire(), ...plusieurs(15, D)];
    expect(auRegistre(j, "pj")).toMatchObject({ rang: D, points: 30, epreuveOuverte: C });
    expect(auRegistre([...j, ...jouer(D, "succeeded")], "pj")).toMatchObject({ rang: D });
    // V4-354 : l'épreuve se passe sous les yeux de quelqu'un du comptoir.
    expect(auRegistre([...j, ...jouer(C, "succeeded")], "pj")).toMatchObject({ rang: D, epreuveOuverte: C });
    expect(auRegistre([...j, ...jouer(C, "succeeded", { observer: "Orla" })], "pj")).toMatchObject({ rang: C, epreuveOuverte: null });
  });
  it("le rang A se passe hors de sa ville, et le rang S se reçoit", () => {
    const j = [inscrire(), ...plusieurs(15, D), ...plusieurs(50, C, "succeeded", { observer: "Orla" })];
    expect(auRegistre(j, "pj")).toMatchObject({ rang: B, epreuveOuverte: A });
    expect(auRegistre([...j, ...jouer(A, "succeeded")], "pj")).toMatchObject({ rang: B });
    expect(auRegistre([...j, ...jouer(A, "succeeded", { house: "orsene" })], "pj")).toMatchObject({ rang: A });
    expect(auRegistre([...j, ev({ guild_change: { kind: "named", rank: S } })], "pj")).toMatchObject({ rang: S });
  });
  it("deux rangs sous le sien, rien ne se gagne", () => {
    const j = [inscrire(), ...plusieurs(15, D), ...jouer(C, "succeeded", { observer: "Orla" })];
    expect(auRegistre([...j, ...jouer(E, "succeeded")], "pj").points).toBe(auRegistre(j, "pj").points);
  });
  it("échouer retire la moitié des points de la quête, abandonner le quart, sans jamais faire perdre le rang", () => {
    const j = [inscrire(), ...plusieurs(5, D)];
    expect(auRegistre([...j, ...jouer(D, "failed")], "pj")).toMatchObject({ rang: D, points: 9 });
    expect(auRegistre([...j, ...jouer(D, "abandoned")], "pj")).toMatchObject({ rang: D, points: 9.5 });
  });
  it("deux échecs de suite à son rang mettent à l'épreuve ; une réussite en sort", () => {
    const j = [inscrire(), ...plusieurs(5, D), ...plusieurs(2, D, "failed")];
    expect(auRegistre(j, "pj").aLEpreuve).toBe(true);
    expect(auRegistre([...j, ...jouer(E, "succeeded")], "pj").aLEpreuve).toBe(false);
  });
  it("une plaque brisée fait tout perdre ; on peut se réinscrire de rien", () => {
    const j = [inscrire(), ...plusieurs(10, E), ev({ guild_change: { kind: "broken", reason: "false_plate" } })];
    expect(auRegistre(j, "pj")).toMatchObject({ maison: null, rang: E, points: 0, brisee: "false_plate" });
    expect(auRegistre([...j, inscrire()], "pj")).toMatchObject({ rang: E, points: 0, brisee: null });
  });
  it("une affiche d'un simple panneau ne compte pas", () => {
    expect(auRegistre([inscrire(), ...plusieurs(10, E, "succeeded", { unregistered: true })], "pj").points).toBe(0);
  });
  it("l'affiche d'une quête se retrouve, avec sa caution", () => {
    const j = jouer(D, "succeeded");
    expect(afficheDeLaQuete(j, `q${quete}`)).toMatchObject({ rank: D, deposit_cp: 10 });
    expect(afficheDeLaQuete(j, "autre")).toBeNull();
  });

  it("ne passe pas à la relève", () => {
    const j = [inscrire(), ...plusieurs(10, E)];
    expect(auRegistre(j, "la-releve")).toMatchObject({ maison: null });
    expect(auRegistre([...j, ev({ guild_change: { kind: "enrolled", pc: "la-releve", house: "brumeval", name: "Brumeval" } })], "la-releve")).toMatchObject({ rang: E, points: 0, maison: { cityId: "brumeval" } });
  });

  it("dit ce que l'issue d'une quête change", () => {
    const j = [inscrire(), ...plusieurs(9, E), ...jouer(E, "succeeded").slice(0, 1)];
    const { avant, apres } = suiteAuRegistre(j, "pj", { blockId: `q${quete}`, to: "succeeded" });
    expect([avant.rang, apres.rang]).toEqual([E, D]);
  });
});
