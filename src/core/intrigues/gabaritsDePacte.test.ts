import { describe, expect, it } from "vitest";
import { reclamer, rompre, sceller } from "../rules/pacte";
import type { PacteGarde } from "../schemas/pacte";
import type { CastPool } from "./casting";
import { DETTE_DU_PACTE, ouvrirLaDette, serviceEnQuete } from "./gabaritsDePacte";
import { ALL_INTRIGUE_TEMPLATES } from "./gabaritsDeSuite";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { advanceIntrigue, thwartIntrigue } from "./progress";
import { VIVIER_ESSAI } from "./vivierEssai";

/** V5-35 — la puissance réclame son dû par une intrigue. */
const VILLE: CastPool = { ...VIVIER_ESSAI, people: [...VIVIER_ESSAI.people.map((p) => ({ ...p, isPlayer: false })), { id: "moi", siteId: VIVIER_ESSAI.siteId, motive: null, archetype: null, poles: {}, isPlayer: true }] };
const signe = (jour: number, graine: number): PacteGarde => {
  const r = sceller(undefined, { kind: "dragon", name: "Vorath", source: "power_rise:1120:12:dragon" }, { niveau: 3, jour, graine });
  if (!r.ok) throw new Error(r.refus);
  return r.pacte;
};
const ouvrir = (pacte: PacteGarde, jour: number) => ouvrirLaDette(pacte, { pool: VILLE, playerId: "moi", jour, semaine: Math.floor((jour - 1) / 7) });

describe("la dette d'un pacte", () => {
  it("donne naissance à une intrigue au plus tard dans l'année, quelle que soit la graine", () => {
    for (let g = 0; g < 200; g += 1) {
      const pacte = signe(40, g * 104_729);
      let ne: number | null = null;
      for (let jour = 47; jour <= 40 + 365 && ne === null; jour += 7) if (ouvrir(pacte, jour)) ne = jour;
      expect(ne).not.toBeNull();
    }
  });

  it("vise qui a signé, et ne se réclame qu'une fois", () => {
    const pas = ouvrir(signe(40, 3), 400)!;
    expect(pas.state.roles.debiteur).toBe("moi");
    expect(pas.state.roles.instigateur).not.toBe("moi");
    expect(ouvrir(reclamer(signe(40, 3), pas.state.seed), 400)).toBeNull();
  });

  it("ne naît plus si la puissance a disparu, mais poursuit qui a rompu", () => {
    expect(ouvrir(rompre(signe(40, 3), "gone"), 400)).toBeNull();
    expect(ouvrir(rompre(signe(40, 3), "refused", 50), 51)).not.toBeNull();
  });

  it("ne se tire jamais au sort, mais se retrouve par sa clé", () => {
    expect(INTRIGUE_TEMPLATES).not.toContain(DETTE_DU_PACTE);
    expect(ALL_INTRIGUE_TEMPLATES).toContain(DETTE_DU_PACTE);
  });

  it("ignorée, elle fait du personnage un traître ; le service rendu l'arrête", () => {
    const { state } = ouvrir(signe(40, 3), 400)!;
    const fin = advanceIntrigue(state, DETTE_DU_PACTE, { personStates: {} }, state.startedWeek + 13);
    expect(fin.state.status).toBe("succeeded");
    expect(fin.events.flatMap((e) => e.effects)).toContainEqual(expect.objectContaining({ kind: "wrong", wrong: "betrayal", author: "moi", victim: state.roles.instigateur }));
    expect(thwartIntrigue(state, DETTE_DU_PACTE, state.startedWeek + 1).state.status).toBe("thwarted");
  });

  it("le service se constate, et suit le poids de la dette et la conduite de la puissance", () => {
    const noms = new Map([["a", "Bram"], ["b", "Ysolde"]]);
    const quete = (poids: number, conduite: "ransoms" | "protects", roles: Record<string, string | null> = { instigateur: "a", vise: "b" }) => serviceEnQuete({ puissance: "Vorath", conduite, poids, intrigue: { roles, siteId: "v" }, noms, ville: "Hornver", jour: 100 });
    const sortes = (q: ReturnType<typeof quete>) => q.objectives.map((o) => o.check?.kind);
    expect(sortes(quete(1, "ransoms"))).toEqual(["talked_to", "talked_to"]);
    expect(sortes(quete(3, "ransoms"))).toEqual(["npc_dead", "talked_to"]);
    expect(sortes(quete(3, "protects"))).toEqual(["guard_held", "talked_to"]);
    expect(sortes(quete(1, "ransoms", { instigateur: "a", vise: null }))).toEqual(["guard_held", "talked_to"]);
  });
});
