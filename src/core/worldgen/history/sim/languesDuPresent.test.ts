import { describe, expect, it } from "vitest";
import { azgaarToAbstractWorld, zAzgaarExport } from "../../azgaar/import";
import { petiteCarteClimat } from "../../azgaar/petiteCarte";
import { zHistorySummary } from "../../../schemas/blocks/historySummary";
import { zParlersDeVille } from "../../parlers";
import { MONDE_ESSAI } from "../mondeEssai";
import { presentDe, presentPourLaVille } from "../present";
import { simulateHistory } from "../simulate";

/** V4-375 — les langues au présent d'un monde, du résumé à la page de la ville. */

const base = { ...azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarteClimat())), seed: 3 };
const histoire = (world: typeof base) => simulateHistory(world, { years: 200 }).summary!;

describe("les langues au présent", () => {
  it("par peuple : chaque ville dit la sienne, celle du trône et du commerce ; l'histoire n'en change pas", () => {
    for (const world of [base, MONDE_ESSAI]) {
      const simple = histoire(world);
      const avec = histoire({ ...world, langues: "peoples" });
      expect(simple.present?.languages).toBeUndefined();
      const { languages, ...reste } = avec.present!;
      expect(languages?.peoples).toHaveLength(world.cultures.length);
      expect({ ...avec, present: reste }).toEqual(simple);
      expect(zHistorySummary.safeParse(avec).success).toBe(true);
      const pages = world.sites.flatMap((s) => {
        const p = presentDe(s.id, avec, s.regionId);
        const page = p && presentPourLaVille(p).languages;
        return page ? [page] : [];
      });
      expect(pages.length).toBeGreaterThan(0);
      for (const p of pages) expect(zParlersDeVille.safeParse(p).success).toBe(true);
      expect(pages.some((p) => p.trade && p.court)).toBe(true);
      // V4-380 : chaque langue a sa force, chaque ville vivante la sienne, et la page dit celle de l'histoire.
      expect(languages!.strength).toHaveLength(world.cultures.length);
      const villes = languages!.towns!.flatMap(([, ids]) => ids);
      expect(new Set(villes).size).toBe(villes.length);
      for (const [langues, ids] of languages!.towns!) for (const id of ids.slice(0, 2)) expect(presentDe(id, avec, "")!.parlers!.people.key).toBe(languages!.peoples[langues[0]!]![0]);
    }
  });

  it("un résumé d'avant la couche des langues : une ville y parle comme ses peuples", () => {
    const avec = histoire({ ...MONDE_ESSAI, langues: "peoples" });
    const { towns: _t, strength: _s, ...avant } = avec.present!.languages!;
    void _t;
    void _s;
    const vieux = { ...avec, present: { ...avec.present!, languages: avant } };
    expect(zHistorySummary.safeParse(vieux).success).toBe(true);
    expect(presentDe("v-ostral", vieux, "")!.parlers!.people.key).toBe("c-vrie");
  });

  it("la langue savante d'une espèce va à son peuple que nul autre n'a fait naître", () => {
    const [premier, second] = MONDE_ESSAI.cultures;
    const elfe = { key: "elf", name: "Elfe", lifespan: 750, adult: 100 };
    const cultures = MONDE_ESSAI.cultures.map((c) => (c === premier ? { ...c, parentId: second!.id, species: elfe } : c === second ? { id: c.id, name: c.name, species: elfe } : c));
    const l = histoire({ ...MONDE_ESSAI, cultures, langues: "peoples" }).present!.languages!;
    expect(l.scholarly).toEqual([["elvish", 1]]);
  });
});
