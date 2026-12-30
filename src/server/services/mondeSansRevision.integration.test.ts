import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { yearLength } from "@/src/core/calendar/sortKey";
import { emptyScene } from "@/src/core/rules/scene";
import type { SceneLife } from "@/src/core/rules/sceneLife";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { compresserInstantane } from "@/src/core/worldgen/history/sim/instantane";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { faireVivreLAnneeDeJeu } from "./mondeApresLePresent";
import { rattraperLaVilleDeLaScene } from "./rattrapageDeLaVille";
import { addTimelineEvent } from "./timeline";

/**
 * V4-260 — sur la vraie base : les saisons d'une ville puis une année de jeu
 * récrivent la fiche de la frise (carte et chronologie) sans y laisser de
 * révision ; un événement ajouté par le MJ en laisse une. Coût
 * (docs/QUOTAS.md T2) : un monde de cinq villes, une fiche, une trentaine de
 * requêtes, puis sa suppression.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 354, month: null, day: null, precision: "year" as const, end: null, label: null } };
const AN = yearLength(calendrier) || 365;
const HIVER = Math.floor(AN * 0.8);

describe.skipIf(!hasCreds)("le monde simulé ne remplit pas les révisions (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: { id: string; client: SupabaseClient<Database> };
  let worldId = "";
  let campaignId = "";
  let friseId = "";
  let villeId = "";

  const revisions = async () => {
    const { count, error } = await admin.from("entity_revisions").select("id", { count: "exact", head: true }).eq("entity_id", friseId);
    if (error) throw new Error(error.message);
    return count;
  };
  const versionDeLaCarte = async () => (await admin.from("blocks").select("version").eq("entity_id", friseId).eq("block_type", "generated_world").single()).data!.version;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    const { data: monde, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test sans révision", slug: `integration-test-sans-revision-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officiel!.id, calendar: calendrier as unknown as Json })
      .select("id")
      .single();
    if (error || !monde) throw new Error(error?.message ?? "creation monde echouee");
    worldId = monde.id;
    const { data: campagne, error: erreurCampagne } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie de test", ruleset_id: officiel!.id, mode: "solo" }).select("id").single();
    if (erreurCampagne || !campagne) throw new Error(erreurCampagne?.message ?? "creation campagne echouee");
    campaignId = campagne.id;
    const { data: fiches, error: erreurFiches } = await admin
      .from("entities")
      .insert([
        { world_id: worldId, slug: "chronologie-du-monde", name: "Chronologie du monde", entity_kind: "world_timeline", created_by: gm.id },
        { world_id: worldId, slug: "hornver", name: "Hornver", entity_kind: "location", created_by: gm.id },
      ])
      .select("id, slug");
    if (erreurFiches || !fiches) throw new Error(erreurFiches?.message ?? "creation fiches echouee");
    friseId = fiches.find((f) => f.slug === "chronologie-du-monde")!.id;
    villeId = fiches.find((f) => f.slug === "hornver")!.id;

    const chronique = simulateHistory(MONDE_ESSAI, { years: 300, instantane: true });
    const carte = { __v: 1, world: MONDE_ESSAI, places: [], factions: [], history: chronique.summary, simulation: await compresserInstantane(chronique.instantane!) };
    const { error: erreurBlocs } = await admin.from("blocks").insert([
      { entity_id: friseId, block_type: "generated_world", data: carte as unknown as Json, display: {}, display_order: 0, visibility_level: "gm", created_by: gm.id },
      { entity_id: friseId, block_type: "timeline", data: { __v: 1, entries: [], groupBy: "none" }, display: {}, display_order: 1000, visibility_level: "public", created_by: gm.id },
    ]);
    if (erreurBlocs) throw new Error(erreurBlocs.message);
  });

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("trois saisons de ville, puis une année de jeu : la carte est récrite, aucune révision", async () => {
    const vie = { locationId: villeId, placeType: "inn", settlement: { ...MONDE_ESSAI.sites[0]!.settlement, siteId: "v-hornver" }, workers: [], agenda: [], regime: null, cityId: villeId, computed: [], news: [] } as SceneLife;
    const arrivee = { ...emptyScene(villeId, { day: HIVER, hour: 9, minute: 0 }), life: vie };
    const apres = await rattraperLaVilleDeLaScene(gm.client, { campaignId, worldId, userId: gm.id, scene: arrivee });
    expect(apres.visitesDesVilles?.["v-hornver"]?.quand).toBe(354 * 4 + 3);
    const version = await versionDeLaCarte();
    expect(version).toBe(2);

    const annee = await faireVivreLAnneeDeJeu(gm.client, { campaignId, worldId, userId: gm.id, jourAvant: AN, scene: emptyScene(villeId, { day: AN + 1, hour: 9, minute: 0 }) });
    expect(annee.passees).toBe(1);
    expect(await versionDeLaCarte()).toBe(3);
    expect(await revisions()).toBe(0);
  });

  it("un événement ajouté par le MJ sur la même fiche laisse une révision ; celui du moteur, aucune", async () => {
    const event = (title: string) => ({ date: { year: 355, month: null, day: null, precision: "year" as const, end: null, label: null }, kind: "custom" as const, title, summary: "", visibility: { level: "gm" as const, scopeId: null } });
    expect((await addTimelineEvent(gm.client, { worldId, userId: gm.id, target: { kind: "world" }, event: event("Dénouement"), sansRevision: true })).ok).toBe(true);
    expect(await revisions()).toBe(0);
    expect((await addTimelineEvent(gm.client, { worldId, userId: gm.id, target: { kind: "world" }, event: event("Fête du MJ") })).ok).toBe(true);
    expect(await revisions()).toBe(1);
  });
});
