import { describe, expect, it } from "vitest";
import { COMBAT_SOURCE, resteARaconter, texteDuCombat, type EvenementLu } from "./combatAuJournal";
import { rangerLesFaits, ref, type FaitNarrable } from "./fait";

const coup = (qui: string): FaitNarrable => ({ id: "0", sorte: "coup", acteur: ref(qui, qui), issue: "echec", texte: `${qui} rate.` });
let seq = 0;
const ev = (kind: string, payload: Record<string, unknown>): EvenementLu => ({ id: `e${++seq}`, seq, kind, payload });
const range = (qui: string) => rangerLesFaits([coup(qui)], [`${qui} rate.`]);

describe("resteARaconter", () => {
  it("prend les faits depuis le dernier texte, et l'accroche au dernier geste", () => {
    const evs = [
      ev("roll", { types: range("vieux") }),
      ev("rule_application", { source: COMBAT_SOURCE, texte: "Hier.", tournures: ["a"] }),
      ev("roll", { types: range("pj") }),
      ev("rule_application", { source: "npc_turns", types: range("gobelin") }),
      ev("rule_application", { source: "suites", types: range("fantome") }),
    ];
    const r = resteARaconter([...evs].reverse(), [coup("enChemin"), { sorte: "repas", acteur: ref("x", "x") } as unknown as FaitNarrable]);
    expect(r?.geste).toBe(evs[2]!.id);
    expect(r?.dejaDites).toEqual(["a"]);
    expect(r?.faits.map((f) => f.acteur?.id)).toEqual(["pj", "enChemin", "gobelin"]);
  });

  it("sans geste au journal, il n'y a rien à quoi l'accrocher", () => {
    expect(resteARaconter([ev("rule_application", { source: "npc_turns" })], [])).toBeNull();
  });

  it("ne relit que son propre texte", () => {
    expect(texteDuCombat({ source: COMBAT_SOURCE, texte: "Le gobelin tombe." })).toBe("Le gobelin tombe.");
    expect(texteDuCombat({ source: "scene", texte: "Le gobelin tombe." })).toBeNull();
    expect(texteDuCombat({ source: COMBAT_SOURCE, texte: "" })).toBeNull();
  });
});
