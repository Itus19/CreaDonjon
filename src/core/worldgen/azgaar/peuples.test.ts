import { describe, expect, it } from "vitest";
import type { EspeceDePeuple } from "../longevite";
import { petiteCarte } from "./petiteCarte";
import { choixDOffice, especesChoisies, peuplesDeLaCarte, tirerLesEspeces, type PeupleDeCarte } from "./peuples";
import { azgaarFileToWorldExport } from "./toWorldExport";

const HUMAIN: EspeceDePeuple = { key: "human", name: "Humain", lifespan: 90, adult: 18 };
const ELFE: EspeceDePeuple = { key: "elf", name: "Elfe", lifespan: 750, adult: 150 };
const p = (id: string, parentId: string | null = null, proposee: string | null = null): PeupleDeCarte => ({ id, name: id, parentId, villes: 1, proposee });

describe("l'espèce des peuples d'une carte (V4-41)", () => {
  it("lit les peuples de la carte, et l'espèce que dit leur langue", () => {
    expect(peuplesDeLaCarte(petiteCarte()).map((x) => [x.name, x.proposee])).toEqual([["Granois", null]]);
    const elfique = structuredClone(petiteCarte()) as { pack: { cultures: { i: number; base?: number }[] }; nameBases?: unknown };
    elfique.pack.cultures[1]!.base = 0;
    elfique.nameBases = [{ name: "Elven", b: "Aelin,Tharn" }];
    const peuples = peuplesDeLaCarte(elfique);
    expect(peuples[0]!.proposee).toBe("elf");
    expect(choixDOffice(peuples)).toEqual({ "c-1": "elf" });
    expect(peuplesDeLaCarte({})).toEqual([]);
  });

  it("tire la même chose pour une même graine, et un peuple issu d'un autre garde son espèce", () => {
    const peuples = [p("c-1"), p("c-2", "c-1"), p("c-3", "c-2"), ...Array.from({ length: 30 }, (_, k) => p(`c-${k + 10}`))];
    const cles = ["human", "elf", "dwarf", "orc"];
    const a = tirerLesEspeces(peuples, cles, 7);
    expect(tirerLesEspeces(peuples, cles, 7)).toEqual(a);
    expect(tirerLesEspeces(peuples, cles, 8)).not.toEqual(a);
    expect([a["c-2"], a["c-3"]]).toEqual([a["c-1"], a["c-1"]]);
    expect(new Set(Object.values(a))).toEqual(new Set(cles));
  });

  it("tous humains : rien n'est écrit, le monde reste celui d'avant", () => {
    expect(especesChoisies({ "c-1": "human" }, [HUMAIN, ELFE])).toBeUndefined();
    expect(especesChoisies({ "c-1": "elf", "c-2": "human" }, [HUMAIN, ELFE])).toEqual({ "c-1": ELFE, "c-2": HUMAIN });
  });

  it("l'espèce choisie entre dans le monde importé et sur la page des villes", () => {
    const { data } = azgaarFileToWorldExport(petiteCarte(), { especes: { "c-1": ELFE } });
    const monde = data.blocks.find((b) => b.blockType === "generated_world")!.data as { world: { cultures: { species?: EspeceDePeuple }[] } };
    expect(monde.world.cultures[0]!.species).toEqual(ELFE);
    const villes = data.blocks.filter((b) => b.blockType === "settlement").map((b) => b.data as { history_present?: { species?: unknown } });
    expect(villes.some((v) => v.history_present?.species !== undefined)).toBe(true);
  });
});
