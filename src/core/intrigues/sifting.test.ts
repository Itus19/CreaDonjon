import { describe, expect, it } from "vitest";
import { grudgeNotables, siftGrudges } from "./sifting";
import { castIntrigue } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { simulateHistory } from "../worldgen/history/simulate";
import { chronicleToTimelineEntries } from "../worldgen/history/timeline";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";

const at = (id: string, year: number, title?: string) => ({ id, year, title, date: { year } });

/** Une chronique de test : Varn renverse Orsel à Grania en 200, Orsel part à Ostral. */
const CHRONIQUE = [
  at("history:house:orsel:s-grania", 50, "Fondation de la maison Orsel"),
  at("history:house:varn:s-grania", 200, "Fondation de la maison Varn"),
  at("history:usurpation:200:s-grania:varn:orsel", 200),
  at("history:exile:200:orsel:v-ostral", 200),
  at("history:founding:v-hornver", 50),
];

describe("siftGrudges — V3.2-115", () => {
  it("une trahison suivie d'une lignée vivante en exil, l'usurpatrice toujours au pouvoir : une rancune", () => {
    expect(siftGrudges(CHRONIQUE)).toEqual([
      { seeker: { id: "orsel", name: "Orsel" }, target: { id: "varn", name: "Varn" }, stateId: "s-grania", exileSiteId: "v-ostral", sinceYear: 200, sourceId: "history:usurpation:200:s-grania:varn:orsel" },
    ]);
  });

  it("l'usurpatrice renversée à son tour : plus de rancune contre elle, mais une nouvelle", () => {
    const out = siftGrudges([...CHRONIQUE, at("history:house:tar:s-grania", 260, "Fondation de la maison Tar"), at("history:usurpation:260:s-grania:tar:varn", 260), at("history:exile:260:varn:v-ostral", 260)]);
    expect(out.map((g) => `${g.seeker.id}>${g.target.id}`)).toEqual(["varn>tar"]);
  });

  it("sans exil connu, ou rien dans la chronique : aucune rancune (rien ne s'invente)", () => {
    expect(siftGrudges(CHRONIQUE.filter((e) => !e.id.startsWith("history:exile")))).toEqual([]);
    expect(siftGrudges([])).toEqual([]);
    expect(siftGrudges([at("custom-1", 200, "La maison Orsel trahit tout le monde")])).toEqual([]);
  });

  it("la rancune donne un vengeur et sa cible à un gabarit de vengeance, dans la ville d'exil seulement", () => {
    const grudges = siftGrudges(CHRONIQUE);
    expect(grudgeNotables(grudges, { cityId: "ville-hornver", siteId: "v-hornver" }).people).toEqual([]);
    const { people, relations } = grudgeNotables(grudges, { cityId: "ville-ostral", siteId: "v-ostral" });
    expect(people.map((p) => p.label)).toEqual(["héritier·e en exil de la maison Orsel", "émissaire de la maison Varn"]);
    const vengeance = INTRIGUE_TEMPLATES.find((t) => t.key === "vengeance_ancienne")!;
    const casting = castIntrigue(vengeance, { siteId: "ville-ostral", regime: {}, people, relations }, 1, { playerMayTakeRoles: false });
    expect(casting?.roles.instigateur).toBe("notable:ville-ostral:rancune:orsel");
    expect(casting?.roles.cible).toBe("notable:ville-ostral:emissaire:varn");
  });

  it("sur une histoire générée (V3.2-146), le tamis retrouve les usurpations encore vivantes", () => {
    for (let seed = 1; seed < 200; seed++) {
      const world = { ...MONDE_ESSAI, seed };
      const c = simulateHistory(world, { years: 300 });
      const grudges = siftGrudges(chronicleToTimelineEntries(c, world));
      for (const g of grudges) {
        const lastRuler = c.lineages.rulers.filter((r) => r.stateId === g.stateId).at(-1)!;
        expect(lastRuler.houseId).toBe(g.target.id);
      }
      if (grudges.length > 0) return;
    }
    throw new Error("aucune rancune en 200 graines");
  });
});
