import { describe, expect, it } from "vitest";
import { RELATION_LABELS_FR } from "@/src/i18n/fr";
import type { RelationsGraph } from "./buildRelationsGraph";
import { NATURE_PAR_TYPE, natureDuLien, natureDuType, naturesDesFiches } from "./natureDuLien";

const noeud = (id: string, degree: number) => ({ id, name: id, slug: id, entityKind: "character", hasPortrait: false, degree });
const lien = (id: string, fromId: string, toId: string, relationType: string) => ({
  id,
  fromId,
  toId,
  relationType,
  label: relationType,
  visibilityLevel: "public",
});

describe("natureDuLien", () => {
  it("range explicitement chaque type de RELATION_LABELS_FR", () => {
    for (const type of Object.keys(RELATION_LABELS_FR)) {
      expect(NATURE_PAR_TYPE[type], type).toBeDefined();
    }
  });

  it("range les types connus et met l'inconnu dans « autres »", () => {
    expect(natureDuType("parent_of")).toBe("famille");
    expect(natureDuType("loves")).toBe("amours");
    expect(natureDuType("rival_of")).toBe("hostilites");
    expect(natureDuType("type_invente")).toBe("autres");
    expect(natureDuLien({ relationType: "owns" })).toBe("lieux");
  });

  it("donne à une fiche la nature de son lien vers le centre, et à une fiche lointaine celle de la voisine qui l'y relie", () => {
    const graph: RelationsGraph = {
      nodes: [noeud("c", 0), noeud("a", 1), noeud("b", 1), noeud("z", 2)],
      edges: [lien("1", "c", "a", "friend_of"), lien("2", "b", "c", "member_of"), lien("3", "a", "z", "hates")],
    };
    const natures = naturesDesFiches(graph);
    expect(natures.has("c")).toBe(false);
    expect(natures.get("a")).toBe("amities");
    expect(natures.get("b")).toBe("allegeances");
    expect(natures.get("z")).toBe("amities");
  });
});
