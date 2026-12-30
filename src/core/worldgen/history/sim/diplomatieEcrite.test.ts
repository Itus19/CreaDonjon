import { describe, expect, it } from "vitest";
import { CLES_D_INSTITUTIONS } from "../../societe";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { stepAccords } from "./accords";
import { ecrireLesAlliances } from "./diplomatieEcrite";
import { travailPolitique } from "./politique";
import { diplomatieInitiale } from "./pactes";
import { runSimulation } from "./pas";

function essai() {
  const { state, monde } = runSimulation(grandMonde(), { years: 50 });
  const tp = travailPolitique(state, monde);
  state.diplomatie = diplomatieInitiale();
  const [a, b, c] = state.states.flatMap((s, e) => (s.founded && s.mort === null && tp.capitale[e]! >= 0 ? [e] : [])) as [number, number, number];
  const vus: HistoryEvent[] = [];
  const nom = (e: number) => state.states[e]!.name;
  return { state, monde, tp, a, b, c, nom, vus, siege: tp.capitale[a]!, emit: (e: HistoryEvent) => void vus.push(e), d: state.diplomatie };
}

describe("les alliances écrites par le MJ (V4-279, spec §3.10)", () => {
  it("un pacte écrit se signe une fois, tient tant que la ligne reste, puis l'histoire reprend la main", () => {
    const m = essai();
    const ecrire = (pacts: Parameters<typeof ecrireLesAlliances>[3]["pacts"]) => ecrireLesAlliances(m.state, m.siege, m.a, { pacts }, m.emit);
    const ligne = { pact: "trade" as const, with: ` ${m.nom(m.b).toUpperCase()} `, posed: true };
    ecrire([ligne]);
    ecrire([ligne]);
    expect(m.vus.map((e) => e.kind)).toEqual(["pact_signed"]);
    expect(m.d.pactes).toMatchObject([{ genre: "trade", ecrit: m.a }]);
    expect([...m.d.pactes[0]!.membres].sort()).toEqual([m.a, m.b].sort());
    // Brouillés, ils ne le rompent pas : c'est écrit.
    m.state.politique.relation[m.a]![m.b] = m.state.politique.relation[m.b]![m.a] = -1;
    const passer = () => stepAccords(m.state, m.state.year, 1, m.monde, m.tp, m.emit);
    passer();
    expect(m.d.pactes).toHaveLength(1);
    ecrire([]);
    expect(m.d.pactes[0]!.ecrit).toBeUndefined();
    passer();
    expect(m.vus.at(-1)).toMatchObject({ kind: "pact_broken", reason: "estranged" });
  });

  it("un pacte dit rompu se rompt ; un nom que personne ne porte ne fait rien ; au réglage simple, rien", () => {
    const m = essai();
    ecrireLesAlliances(m.state, m.siege, m.a, { pacts: [{ pact: "truce", with: m.nom(m.b), posed: true }, { pact: "truce", with: "Nulle part", posed: true }] }, m.emit);
    ecrireLesAlliances(m.state, m.siege, m.a, { pacts: [{ pact: "truce", with: m.nom(m.b), posed: false }] }, m.emit);
    expect(m.d.pactes).toEqual([]);
    expect(m.vus).toMatchObject([{ kind: "pact_signed" }, { kind: "pact_broken", reason: "decreed" }]);
    delete m.state.diplomatie;
    ecrireLesAlliances(m.state, m.siege, m.a, { pacts: [{ pact: "truce", with: m.nom(m.b), posed: true }] }, m.emit);
    expect(m.state.diplomatie).toBeUndefined();
  });

  it("un troisième entre dans le pacte de défense qui tient déjà", () => {
    const m = essai();
    const ligne = (e: number) => ({ pact: "defence" as const, with: m.nom(e), posed: true });
    ecrireLesAlliances(m.state, m.siege, m.a, { pacts: [ligne(m.b), ligne(m.c)] }, m.emit);
    expect(m.d.pactes).toHaveLength(1);
    expect(m.d.pactes[0]!.membres).toHaveLength(3);
  });

  it("un corps écrit siège dans la capitale avec les maisons du pays, et se dissout quand on l'écrit", () => {
    const m = essai();
    const rang = CLES_D_INSTITUTIONS.indexOf("military_order");
    m.state.societe!.villes = m.monde.siteIds.map((_, i) => (m.state.politique.maitre[i] === m.a ? [[rang, 1, 1, 0]] : []));
    ecrireLesAlliances(m.state, m.siege, m.a, { bodies: [{ body: "military_order", posed: true }] }, m.emit);
    const c = m.d.corps[0]!;
    expect(c).toMatchObject({ genre: "military_order", siege: m.siege, ecrit: true });
    expect(c.maisons.every((i) => m.state.politique.maitre[i] === m.a)).toBe(true);
    ecrireLesAlliances(m.state, m.siege, m.a, { bodies: [{ body: "military_order", posed: false }] }, m.emit);
    expect(m.d.corps).toEqual([]);
    expect(m.vus.at(-1)).toMatchObject({ kind: "body_ended", reason: "decreed" });
  });
});
