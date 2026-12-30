import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
let facettes = new Set<string>();
const lireLeBloc = vi.fn(async (): Promise<{ data: object }[]> => [{ data: VILLE }]);
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map([["ville", facettes]]) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: lireLeBloc }));

const VILLE = {
  __v: 1,
  seed: 7,
  population: 5_000,
  zone: "bourg",
  wealth: "correcte",
  biome: "temperate_deciduous_forest",
  history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [-8, -9, 0, 8, 2, 3] },
};

const { lireLesLoisConnues } = await import("./loisConnues");
const lire = () => lireLesLoisConnues({} as never, { campaignId: "c", entityId: "ville", userId: "u" });

describe("lireLesLoisConnues — V4-47", () => {
  it("rien d'appris : rien, et le bloc réservé au MJ n'est même pas lu", async () => {
    facettes = new Set(["ac"]);
    expect(await lire()).toBeNull();
    expect(lireLeBloc).not.toHaveBeenCalled();
  });

  it("V4-87 : dit ce qu'il sait du commerce réglé, et rien des denrées qu'il ignore", async () => {
    lireLeBloc.mockResolvedValue([{ data: { ...VILLE, history_present: { ...VILLE.history_present, edicts: [{ policy: "monopoly", family: "salt", since: 290 }, { policy: "tax", family: "drink", since: 300 }] } } }]);
    facettes = new Set(["edict:salt"]);
    expect(await lire()).toMatchObject({ lois: [], commerce: ["Monopole du sel, depuis l'an 290 : une seule maison a le droit de vendre, et elle vend cher."] });
    // L'édit appris a été levé : la page n'en dit plus rien.
    lireLeBloc.mockResolvedValue([{ data: VILLE }]);
    expect(await lire()).toBeNull();
  });

  it("n'envoie que les délits appris, en mots, et dit qu'il en reste (règle 5)", async () => {
    facettes = new Set(["law:theft", "law:murder"]);
    const vue = await lire();
    expect(vue?.lois.flatMap((l) => l.delits).sort()).toEqual(["Meurtre", "Vol"]);
    expect(vue?.resteAApprendre).toBe(true);
    expect(JSON.stringify(vue)).not.toMatch(/Sacrilège|corruption|zele|\d/);
  });
});

describe("les usages des couples et des unions (V4-49)", () => {
  it("n'envoie que les usages appris, en mots ; une histoire plus ancienne n'en a pas", async () => {
    facettes = new Set(["custom:arranged_by"]);
    expect((await lire())?.usages ?? []).toEqual([]);
    lireLeBloc.mockResolvedValueOnce([{ data: { ...VILLE, history_present: { ...VILLE.history_present, intimates: [-8, -8, -8, -8] } } }] as never);
    const vue = await lire();
    expect(vue?.usages).toEqual(["Le pouvoir a son mot à dire sur chaque union."]);
  });
});
