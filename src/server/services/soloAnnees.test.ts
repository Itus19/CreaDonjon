import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { yearLength } from "@/src/core/calendar/sortKey";
import { emptyScene } from "@/src/core/rules/scene";
import { houseTitle } from "@/src/core/worldgen/history/timeline";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { compresserInstantane, type InstantaneGarde } from "@/src/core/worldgen/history/sim/instantane";

/** V3.2-158 — La base est simulée : on vérifie ce que les années écrivent, et où. */

const ecrits: string[] = [];
/** V3.2-196 : l'état de la simulation au présent, gardé compressé dans le monde généré. */
const simulation: InstantaneGarde = await compresserInstantane(simulateHistory(MONDE_ESSAI, { years: 300, instantane: true }).instantane!);
const monde = { frise: true, graine: 7, vieillesse: true, world: MONDE_ESSAI as unknown, simulation: simulation as InstantaneGarde | undefined };
/** V5-28 : les compétences et les heures d'une partie sans classes. */
const jeu: { sansClasses: unknown; etats: unknown[] } = { sansClasses: null, etats: [] };
const an = (year: number) => ({ year, month: null, day: null, precision: "year", end: null, label: null });

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => DEFAULT_CALENDAR }));
vi.mock("./competencesDuRuleset", () => ({ jeuDeNaissance: async () => jeu.sansClasses }));
const auMetier = vi.hoisted(() => ({ vecus: new Map<string, { age: number; mort: number | null }>() }));
vi.mock("@/src/server/services/viesDesPnj", () => ({ vivreLeursAnnees: async () => auMetier.vecus }));
vi.mock("./memoireDesRegles", () => ({ rulesetDeLaCampagne: async () => "r" }));
vi.mock("@/src/server/services/tableSettings", () => ({ readReglagesDesAnnees: async () => ({ graine: monde.graine, vieillesse: monde.vieillesse }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ listPcEntityIdsForWorld: async () => ["defunt", "autre-pj"] }));
vi.mock("@/src/server/services/traitsDeFamille", () => ({
  poserLesTraitsDeFamille: async (_s: unknown, p: { ids: string[]; traits: string[] }) => {
    for (const id of p.ids) ecrits.push(`traits:${id}:${p.traits.join(",")}`);
  },
}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByIds: async () => [],
  listEntitiesByKinds: async (_s: unknown, worldId: string, kinds: string[]) => {
    ecrits.push(`lit:${worldId}:${kinds.join(",")}`);
    if (kinds.includes("world_timeline")) return monde.frise ? [{ id: "frise" }] : [];
    return ["defunt", "autre-pj", "fille", "vieux", "deja-mort", "jeune", "jeune2"].map((id) => ({ id, name: id, entity_kind: "character" }));
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => ["vieux", "jeune", "jeune2"].includes(id)).map((id) => ({ id: `fiche-${id}`, entity_id: id, version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data: { age: id === "vieux" ? 400 : 20, ...(id === "jeune" ? { family_name: "Brandt" } : {}) } })),
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) =>
    types.includes("settlement")
      ? ids.filter((id) => id === "page-berton").map((id) => ({ id: "ville-berton", entity_id: id, block_type: "settlement", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data: MONDE_ESSAI.sites.find((x) => x.id === "v-berton")!.settlement }))
      : [
    // V4-285 : le monde rangé en trois blocs.
    { id: "gen", block_type: "generated_world", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, world: monde.world, places: [], factions: [] } },
    { id: "pages", block_type: "world_pages", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, places: [{ siteId: "v-berton", entity: { kind: "entity", id: "page-berton" } }], factions: [] } },
    { id: "saison", block_type: "world_season", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, ...(monde.simulation ? { simulation: monde.simulation } : {}) } },
    { id: "bloc-frise", block_type: "timeline", version: 3, display: {}, visibility_level: "public", visibility_scope_id: null, data: { __v: 1, entries: [
      { id: "history:house:orsel:s-grania", date: an(200), kind: "founding", title: houseTitle("Orsel"), summary: "", visibility: { level: "gm", scopeId: null } },
      { id: "history:house:dren:s-vriia", date: an(210), kind: "founding", title: houseTitle("Dren"), summary: "", visibility: { level: "gm", scopeId: null } },
    ], groupBy: "none" } },
  ],
}));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => [{ entity_id: "deja-mort", state: { death_saves: { success: 0, fail: 3 } } }, ...jeu.etats] }));
vi.mock("@/src/core/schemas/runtimeState", () => ({ zRuntimeState: { safeParse: (s: unknown) => ({ success: true, data: s }) } }));
vi.mock("@/src/server/services/runtimeState", () => ({
  applyRuntimeStateChange: async (_s: unknown, p: { entityId: string; campaignId: string; patch: { practice?: { hours: Record<string, number>; aged?: unknown } } }) => {
    if (p.patch.practice) ecrits.push(`heures:${p.entityId}:${JSON.stringify(p.patch.practice)}`);
    else ecrits.push(`mort:${p.campaignId}:${p.entityId}`);
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; data: { entries?: { id: string }[] } }) => {
    ecrits.push(p.id === "bloc-frise" ? `frise:${(p.data.entries ?? []).filter((e) => !e.id.startsWith("history:house:")).length}` : p.id === "gen" ? "monde-genere" : p.id === "saison" ? "saison-du-monde" : `fiche:${p.id}`);
    return { ok: true };
  },
  createBlockWithData: async () => ({ ok: true }),
}));
vi.mock("@/src/server/repos/relations", () => ({
  listFamilyRelationsForWorld: async () => [{ id: "r1", source_entity_id: "jeune", target_entity_id: "jeune2", relation_type: "married_to" }],
  listRelationsOfTypeFromSources: async () => [],
  listRelationsOfTypesToTargets: async () => [],
  listRelationsOfTypesFromSources: async () => [],
  listNotablePostsOf: async () => [],
}));
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeedsSince: async () => [] }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({ effetsDesPorteurs: async () => [] }));
vi.mock("@/src/server/services/relations", () => ({
  addRelation: async (_s: unknown, p: { sourceEntityId: string; targetEntityId: string; relationType: string }) => {
    ecrits.push(`lien:${p.relationType}:${p.sourceEntityId}:${p.targetEntityId}`);
    return { ok: true };
  },
  removeRelation: async () => undefined,
}));
vi.mock("@/src/server/services/entities", () => ({
  createEntity: async (_s: unknown, p: { worldId: string; name: string }) => {
    ecrits.push(`naissance:${p.worldId}:${p.name}`);
    return { id: `enfant-${p.name}` };
  },
}));
vi.mock("@/src/server/services/pageDuDefunt", () => ({
  ecrireSurLaPage: async (_s: unknown, p: { entityId: string; texte: string }) => {
    ecrits.push(`page:${p.entityId}:${p.texte}`);
  },
}));

const { laisserPasserLesAnnees } = await import("./soloAnnees");
const supabase = {} as SupabaseClient<Database>;
const scene = { ...emptyScene("lieu", { day: 4, hour: 22, minute: 0 }), releve: true as const };

beforeEach(() => {
  ecrits.length = 0;
  jeu.sansClasses = null;
  jeu.etats = [];
  monde.frise = true;
  monde.graine = 7;
  monde.vieillesse = true;
  monde.simulation = simulation;
});

describe("laisserPasserLesAnnees (V3.2-158)", () => {
  it("sans classes, qui a des heures vieillit par ses jets : l'âge épuisé tue, une jeunesse passe sans perte (V5-28)", async () => {
    jeu.sansClasses = { competences: [{ key: "t-vigueur", name: "Vigueur", family: "fond", core: "vigor" }], dons: [], origines: [], donsDesEspeces: {} };
    const heures = { death_saves: { success: 0, fail: 0 }, practice: { hours: { "t-vigueur": 480 } } };
    jeu.etats = [{ entity_id: "vieux", state: heures }, { entity_id: "jeune", state: heures }];
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: ["fille"] });
    expect(ecrits).toContain("mort:c:vieux");
    expect(ecrits.find((e) => e.startsWith("heures:jeune"))).toContain('"t-vigueur":480');
    expect(ecrits.find((e) => e.startsWith("heures:jeune"))).toContain('"age":30');
  });
  it("vieillesse coupée : personne ne meurt de l'âge, avec ou sans heures, et les années se comptent", async () => {
    monde.vieillesse = false;
    jeu.sansClasses = { competences: [{ key: "t-vigueur", name: "Vigueur", family: "fond", core: "vigor" }], dons: [], origines: [], donsDesEspeces: {} };
    const heures = { death_saves: { success: 0, fail: 0 }, practice: { hours: { "t-vigueur": 480 } } };
    jeu.etats = [{ entity_id: "vieux", state: heures }];
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: ["fille"] });
    expect(ecrits).not.toContain("mort:c:vieux");
    expect(ecrits.find((e) => e.startsWith("heures:vieux"))).toContain('"t-vigueur":480');
    // Le même vieillard, sans une heure notée : l'âge ne l'emporte pas non plus.
    ecrits.length = 0;
    jeu.etats = [];
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: ["fille"] });
    expect(ecrits).not.toContain("mort:c:vieux");
  });
  it("V5-47 : un PNJ à la fiche allégée meurt quand ses jets de vieillesse le disent", async () => {
    jeu.sansClasses = { competences: [], dons: [], origines: [], donsDesEspeces: {} };
    jeu.etats = [];
    auMetier.vecus = new Map([["fille", { age: 88, mort: 93 }]]);
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: [] });
    expect(ecrits).toContain("mort:c:fille");
    auMetier.vecus = new Map();
  });
  it("fait mourir les très vieux dans la partie, épargne le défunt, les PJ et l'héritier, puis avance la scène", async () => {
    const apres = await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 300, scene, epargnes: ["fille"] });
    expect(ecrits).toContain("mort:c:vieux");
    expect(ecrits.filter((e) => e.startsWith("mort:")).every((e) => ["mort:c:vieux", "mort:c:jeune", "mort:c:jeune2"].includes(e))).toBe(true);
    expect(ecrits.some((e) => /mort:c:(defunt|autre-pj|fille|deja-mort)$/.test(e))).toBe(false);
    // Le calendrier par défaut n'a pas de date du jour : ni date sur la fiche, ni année dans la phrase.
    expect(ecrits).not.toContain("fiche:fiche-vieux");
    expect(ecrits).toContain("page:vieux:Est décédé·e pendant les années qui ont suivi la mort du personnage précédent.");
    expect(apres.time).toEqual({ day: 4 + 25 * yearLength(DEFAULT_CALENDAR), hour: 22, minute: 0 });
    expect(apres.absence?.mois).toBe(300);
    expect(apres.absence?.faits[0]).toBe("Vingt-cinq ans ont passé depuis la mort du personnage précédent.");
    expect(apres.releve).toBe(true);
    // Rien d'autre que le monde de la partie n'est lu.
    expect(ecrits.filter((e) => e.startsWith("lit:")).every((e) => e.startsWith("lit:w:"))).toBe(true);
  });

  it("écrit les règnes et les guerres dans la frise, le monde généré à jour, et les raconte, quand le monde est né d'une carte", async () => {
    let apres = scene as Awaited<ReturnType<typeof laisserPasserLesAnnees>>;
    for (monde.graine = 1; monde.graine < 40 && !ecrits.some((e) => e.startsWith("frise:")); monde.graine++) {
      ecrits.length = 0;
      apres = await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 300, scene, epargnes: [] });
    }
    expect(ecrits.some((e) => e.startsWith("frise:"))).toBe(true);
    expect(ecrits).toContain("monde-genere");
    expect(ecrits).toContain("saison-du-monde");
    expect((apres.absence?.faits ?? []).some((f) => /Grania|Vriia/.test(f))).toBe(true);
  });

  it("une ville qui a sa page prend sa population nouvelle", async () => {
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: [] });
    expect(ecrits).toContain("fiche:ville-berton");
  });

  it("fait naître un enfant au jeune couple marié, avec le nom de famille du premier parent et ses deux liens", async () => {
    let vu = false;
    for (monde.graine = 1; monde.graine < 40 && !vu; monde.graine++) {
      ecrits.length = 0;
      await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: [] });
      vu = ecrits.some((e) => e.startsWith("naissance:"));
    }
    expect(vu).toBe(true);
    const naissance = ecrits.find((e) => e.startsWith("naissance:"))!;
    expect(naissance).toMatch(/^naissance:w:\S+ Brandt$/);
    const enfant = `enfant-${naissance.slice("naissance:w:".length)}`;
    expect(ecrits).toContain(`lien:parent_of:jeune:${enfant}`);
    expect(ecrits).toContain(`lien:parent_of:jeune2:${enfant}`);
  });

  it("un monde créé avant (sans état de simulation) ne fait passer que les règnes : le monde généré n'est pas touché", async () => {
    monde.simulation = undefined;
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 300, scene, epargnes: [] });
    expect(ecrits).not.toContain("monde-genere");
    expect(ecrits).not.toContain("saison-du-monde");
    expect(ecrits).not.toContain("fiche:ville-berton");
  });

  it("un monde fait à la main n'a pas de règnes : la frise n'est pas touchée", async () => {
    monde.frise = false;
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: [] });
    expect(ecrits.some((e) => e.startsWith("frise:"))).toBe(false);
  });
});
