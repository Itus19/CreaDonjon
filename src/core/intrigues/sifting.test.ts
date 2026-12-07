import { describe, expect, it } from "vitest";
import { grudgeNotables, siftGrudges } from "./sifting";
import { castIntrigue } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { simulateHistory } from "../worldgen/history/simulate";
import { chronicleToTimelineEntries } from "../worldgen/history/timeline";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import type { HistorySummary } from "../schemas/blocks/historySummary";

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
      { kind: "usurpation", seeker: { id: "orsel", name: "Orsel" }, target: { id: "varn", name: "Varn" }, stateId: "s-grania", exileSiteId: "v-ostral", sinceYear: 200, sourceId: "history:usurpation:200:s-grania:varn:orsel" },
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

describe("siftGrudges — V3.2-193, le résumé de l'histoire simulée", () => {
  const resume: HistorySummary = {
    __v: 1,
    startYear: 0,
    presentYear: 1000,
    climate: { globalAnomalyC: 0, centuryTrendC: 0 },
    towns: [
      ["v-ostral", 10, [[10, "s-grania"], [950, "s-keld"]], 3000, 900, null, null, [], []],
      ["v-lisk", 10, [[10, "s-keld"], [500, "s-grania"]], 1000, 400, null, null, [], []],
      ["v-arve", 20, [[20, "x-old"], [700, "s-keld"]], 2000, 650, null, null, [], []],
    ],
    states: [
      ["s-grania", "Grania", null, null, null, [[0, "v-hornver"]], [500, 4], []],
      ["s-keld", "Keld", null, null, null, [[0, "v-keld"]], [900, 5], []],
      ["x-old", "Royaume d'Arve", 20, 700, "conquete", [[20, "v-arve"]], [300, 3], ["v-arve"]],
    ],
    ruins: [],
    grudges: [["s-grania", "s-keld", "v-ostral", 3, "war_end:950:s-keld+s-grania"]],
  };
  const chronique = [...CHRONIQUE, at("history:house:arvel:x-old", 20, "Fondation de la maison Arvel")];

  it("relit les rancunes d'États, les royaumes disparus dont une maison survit et les villes perdues depuis moins d'un siècle", () => {
    const out = siftGrudges(chronique, resume);
    expect(out.filter((g) => g.kind === "etat")).toEqual([
      { kind: "etat", seeker: { id: "s-grania", name: "Grania" }, target: { id: "s-keld", name: "Keld" }, stateId: "s-grania", exileSiteId: "v-ostral", sinceYear: 950, sourceId: "history:war_end:950:s-keld+s-grania" },
    ]);
    const dechu = out.find((g) => g.kind === "royaume_dechu");
    expect(dechu).toMatchObject({ seeker: { id: "arvel", name: "Arvel" }, target: { id: "s-keld" }, exileSiteId: "v-arve", sinceYear: 700, fallenStateName: "Royaume d'Arve" });
    // Ostral, perdue en 950 : oui ; Lisk, perdue il y a 500 ans : non.
    expect(out.filter((g) => g.kind === "ville_perdue").map((g) => g.exileSiteId)).toEqual(["v-ostral"]);
  });

  it("sans résumé, rien de plus que les usurpations ; une ruine ne garde personne", () => {
    expect(siftGrudges(chronique).every((g) => g.kind === "usurpation")).toBe(true);
    const enRuine = { ...resume, ruins: [["v-ostral", "Ostral", null, 10, 990, "famine", "s-keld"]] as HistorySummary["ruins"] };
    expect(siftGrudges(chronique, enRuine).some((g) => g.exileSiteId === "v-ostral" && g.kind !== "usurpation")).toBe(false);
  });

  it("donne à chaque rancune ses deux habitants, avec des libellés propres à sa source", () => {
    const { people, relations } = grudgeNotables(siftGrudges(chronique, resume), { cityId: "ville-arve", siteId: "v-arve" });
    expect(people.map((p) => p.label)).toEqual(["héritier·e de la maison Arvel, qui régnait sur Royaume d'Arve", "gouverneur·e pour Keld"]);
    expect(relations).toHaveLength(1);
  });

  it("sur une histoire simulée, chaque rancune vise une ville habitée au présent", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 1000 });
    const out = siftGrudges(chronicleToTimelineEntries(c, MONDE_ESSAI), c.summary);
    const ruines = new Set(c.summary!.ruins.map((r) => r[0]));
    for (const g of out) expect(ruines.has(g.exileSiteId)).toBe(false);
  });
});
