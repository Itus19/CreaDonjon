import { describe, expect, it } from "vitest";
import type { RelationsGraph } from "@/src/core/relationsGraph/buildRelationsGraph";
import { naturesDesFiches } from "@/src/core/relationsGraph/natureDuLien";
import { ancres, placer, TICKS_REPRISE } from "./reseauPlacement";

const noeud = (id: string, degree: number) => ({ id, name: id, slug: id, entityKind: "character", hasPortrait: false, degree });
const lien = (id: string, fromId: string, toId: string, relationType: string) => ({ id, fromId, toId, relationType, label: "", visibilityLevel: "public" });

const graph: RelationsGraph = {
  nodes: [noeud("c", 0), noeud("a", 1), noeud("b", 1), noeud("d", 1)],
  edges: [lien("1", "c", "a", "friend_of"), lien("2", "c", "b", "hates"), lien("3", "c", "d", "parent_of")],
};
const natures = naturesDesFiches(graph);

describe("placer", () => {
  it("garde la fiche du centre à l'origine et donne une position à chaque fiche", () => {
    const pos = placer(graph, natures);
    expect(pos.get("c")).toEqual({ x: 0, y: 0 });
    expect(pos.size).toBe(4);
  });
  it("est reproductible", () => {
    expect(placer(graph, natures)).toEqual(placer(graph, natures));
  });
  it("répartit une ancre par nature présente", () => {
    expect(ancres(graph, natures).size).toBe(3);
  });
  it("une sphère déplacée reste où on l'a posée à la reprise", () => {
    const depart = placer(graph, natures);
    depart.set("a", { x: 400, y: -300 });
    const apres = placer(graph, natures, { depart, fixes: new Set(["a"]), ticks: TICKS_REPRISE });
    expect(apres.get("a")).toEqual({ x: 400, y: -300 });
  });
});
