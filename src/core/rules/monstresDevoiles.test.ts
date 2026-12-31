import { describe, expect, it } from "vitest";
import { blocsPourLaTable, lireDevoilements, monstrePourLaTable, monstreVisible } from "./monstresDevoiles";

const fiche = { name: "Gobelin", blocks: ["stat_block"], missingBlocks: [], outgoingRefs: [1], incomingRefs: [2] };

describe("monstres dévoilés (V4-463)", () => {
  it("cache tout par défaut", () => {
    expect(monstrePourLaTable(fiche, undefined)).toBeNull();
    expect(monstrePourLaTable(fiche, { histoire: false, fiche: false, texte: "Secret" })).toBeNull();
    expect(monstreVisible({ histoire: true, fiche: false, texte: "  " })).toBe(false);
  });

  it("donne l'histoire sans aucune caractéristique", () => {
    const vue = monstrePourLaTable(fiche, { histoire: true, fiche: false, texte: "Il vit sous le pont." });
    expect(vue).toMatchObject({ histoire: "Il vit sous le pont.", blocks: [], outgoingRefs: [], incomingRefs: [] });
  });

  it("donne les caractéristiques sans l'histoire", () => {
    const vue = monstrePourLaTable(fiche, { histoire: false, fiche: true, texte: "Secret" });
    expect(vue?.blocks).toEqual(["stat_block"]);
    expect(vue && "histoire" in vue).toBe(false);
  });

  it("lit une valeur abîmée comme « caché »", () => {
    expect(lireDevoilements(null)).toEqual({});
    expect(lireDevoilements({ gobelin: { fiche: "oui" }, orc: { histoire: false, fiche: true, texte: "" } })).toEqual({
      orc: { histoire: false, fiche: true, texte: "" },
    });
  });

  it("retire des lots les monstres cachés, sauf les bêtes de FP 0", () => {
    const profil = (cr: number, creature_type: string) => [{ blockType: "stat_block", data: { cr, creature_type } }];
    const lot = { dragon: profil(17, "dragon"), chat: profil(0, "beast"), orc: profil(1, "humanoid"), epee: [{ blockType: "description", data: {} }] };
    expect(Object.keys(blocsPourLaTable(lot, { orc: { histoire: false, fiche: true, texte: "" } }))).toEqual(["chat", "orc", "epee"]);
  });
});
