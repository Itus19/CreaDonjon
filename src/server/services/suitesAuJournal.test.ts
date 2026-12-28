import { beforeEach, describe, expect, it, vi } from "vitest";

const { ecrit } = vi.hoisted(() => ({ ecrit: vi.fn() }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: ecrit, nextEventSeq: async () => 7, findEventSuitesDuTour: async () => ({ payload: { faits: ["un indice", 3, ""] } }) }));

import { faitsDesSuites, noterLesSuites, sansConsigne } from "./suitesAuJournal";

const base = { sessionId: "s", eventId: "ev" };
beforeEach(() => ecrit.mockReset());

describe("suitesAuJournal (V4-242)", () => {
  it("rien à noter, rien d'écrit", async () => {
    await noterLesSuites({} as never, { ...base, faits: [], sansRecit: true });
    expect(ecrit).not.toHaveBeenCalled();
  });

  it("avec un récit, l'écran attend qu'il les dise ; sans récit, il les montre sans les consignes", async () => {
    const faits = ["Rien trouvé sur Odon : ne dis pas s'il y avait quelque chose à trouver, et n'invente aucun détail.", "Le personnage accepte la quête « Le puits »."];
    await noterLesSuites({} as never, { ...base, faits, sansRecit: false });
    await noterLesSuites({} as never, { ...base, faits, sansRecit: true });
    const payloads = ecrit.mock.calls.map((c) => (c[1] as { payload: Record<string, unknown> }).payload);
    expect(payloads[0]).toMatchObject({ suites_de: "ev", faits, changes_text: [] });
    expect(payloads[0]).not.toHaveProperty("from_event");
    expect(payloads[1]).toMatchObject({ faits, changes_text: ["Rien trouvé sur Odon.", "Le personnage accepte la quête « Le puits »."] });
  });

  it("relit les faits, et rien d'autre", async () => {
    expect(await faitsDesSuites({} as never, "s", "ev")).toEqual(["un indice"]);
  });

  it("garde un fait ordinaire tel quel", () => {
    expect(sansConsigne("Odon : le personnage ne reconnaît pas le sort qu'il a vu lancer. Ne le nomme pas.")).toBe("Odon : le personnage ne reconnaît pas le sort qu'il a vu lancer.");
    expect(sansConsigne("Indices découverts sur Odon : CA 10, noble (caché).")).toBe("Indices découverts sur Odon : CA 10, noble (caché).");
  });
});
