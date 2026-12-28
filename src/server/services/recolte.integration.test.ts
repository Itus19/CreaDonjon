import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import type { Database, Json } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import { PLANTS } from "@/src/core/nature/catalogue";
import { ajouterLePied, voirLesTrouvailles } from "@/src/core/nature/reconnaitre";
import type { TrouvailleVue } from "@/src/core/nature/recolte";
import { blocsDEspece } from "./pagesDeLaNature";
import { mangerDuSac } from "./plantes";
import { gesteSurUnPiedSolo } from "./piedsAlteres";
import type { CharacterActionContext } from "./characterActions";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { rangerLaRecolte, tenterUneRecolte } from "./recolte";
import { apresLeCombatDesBetes, approcherLaBete, rangerLaCarcasse, tenterUneTraque } from "./traque";
import { depecer } from "@/src/core/nature/traque";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";

/**
 * V4-76 — sur la vraie base, avec les droits de la personne qui joue : une
 * récolte au bois remplit le sac et fait naître la page de l'espèce ; la
 * seconde n'en crée pas d'autre ; une espèce inconnue ne laisse sa clé que
 * dans le secret. Coût (docs/QUOTAS.md T2) : un monde de deux fiches, une
 * trentaine de requêtes, puis leur suppression. V4-78 : une traque ouvre le
 * combat contre la fiche du SRD, et la bête tuée se dépèce (autant de requêtes).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("V4-76 — la récolte s'écrit au sac et au wiki (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let client: SupabaseClient<Database>;
  let userId = "";
  let worldId = "";
  let campaignId = "";
  let pj = "";
  let bois = "";

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const gm = await getReusableTestAccount(admin, "gm");
    client = gm.client as SupabaseClient<Database>;
    userId = gm.id;
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    const { data: monde, error } = await admin.from("worlds").insert({ name: "Monde de la récolte (test)", slug: `integration-test-recolte-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officiel!.id }).select("id").single();
    if (error || !monde) throw new Error(error?.message ?? "creation monde echouee");
    worldId = monde.id;
    const { data: campagne, error: e2 } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie de la récolte (test)", mode: "solo", ruleset_id: officiel!.id, table_settings: { world_seed: 42 } }).select("id").single();
    if (e2 || !campagne) throw new Error(e2?.message ?? "creation campagne echouee");
    campaignId = campagne.id;
    await admin.from("campaign_members").upsert({ campaign_id: campaignId, user_id: gm.id, role: "gm" });
    const { data: fiches, error: e3 } = await admin
      .from("entities")
      .insert([
        { world_id: worldId, slug: "lia", name: "Lia", entity_kind: "character", created_by: gm.id },
        { world_id: worldId, slug: "bois-de-sorbe", name: "Le bois de Sorbe", entity_kind: "location", created_by: gm.id },
      ])
      .select("id, slug");
    if (e3 || !fiches) throw new Error(e3?.message ?? "creation fiches echouee");
    pj = fiches.find((f) => f.slug === "lia")!.id;
    bois = fiches.find((f) => f.slug === "bois-de-sorbe")!.id;
    const { error: e4 } = await admin.from("blocks").insert({ entity_id: pj, block_type: "inventory", data: defaultBlockData("inventory") as Json, display: {}, display_order: 0, visibility_level: "public", created_by: gm.id });
    if (e4) throw new Error(e4.message);
  });

  afterAll(async () => {
    if (!worldId) return;
    const { data: fiches } = await admin.from("entities").select("id").eq("world_id", worldId);
    if (fiches?.length) {
      await admin.from("entity_runtime_state").delete().in("entity_id", fiches.map((f) => f.id));
      await admin.from("blocks").delete().in("entity_id", fiches.map((f) => f.id));
    }
    if (campaignId) await admin.from("campaigns").delete().eq("id", campaignId);
    const { error } = await admin.from("worlds").delete().eq("id", worldId);
    if (error) throw new Error(`monde de test ${worldId} non supprimé : ${error.message}`);
  });

  it("une page par espèce, une ligne par trouvaille, et le secret d'une plante inconnue à part", async () => {
    const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
    const scene: SceneState = { ...emptyScene(bois), time: { day: 1, hour: 10, minute: 0 } };
    const contexte = { climate: climateOf({ biome: "taiga" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar: calendrier, roomBlocks: [], buildingHint: false, elevationM: null, biome: "taiga" as const };
    const recolte = await tenterUneRecolte(client, { scene, texte: "Je cueille des baies", worldId, campaignId, contexte, motsDuLieu: "Le bois de Sorbe", jetDeSurvie: () => 30, modSagesse: 2, nature: { jet: () => ({ total: 30, materiel: false }), origine: "taiga" }, arcanes: () => 1 });
    const reconnue = recolte!.heure!.trouvailles.find((t) => t.known)!;
    const alise = PLANTS.find((p) => p.wild?.family === "fruits" && p.wild.rarity === "uncommon" && !p.wild.uses.includes("toxic") && !p.wild.lookalike)!;
    const w = alise.wild!;
    const [inconnue] = voirLesTrouvailles(
      [{ key: alise.key, kind: "plant", family: "fruits", name: alise.name, signs: w.signs, rarity: w.rarity, uses: w.uses, edible: true, weight: 1, portions: 2, kg: 0.5 }],
      { total: 14, materiel: false, connues: new Set(), origine: null },
      (_k, nom) => nom
    ) as [TrouvailleVue];
    const ranger = async (trouvailles: Parameters<typeof rangerLaRecolte>[1]["trouvailles"]) =>
      rangerLaRecolte(client, { worldId, campaignId, entityId: pj, userId, scene, calendrier, trouvailles, especes: await blocsDEspece(client, worldId), mange: new Map() });

    expect(await ranger([reconnue, inconnue])).toEqual([]);
    expect(await ranger([reconnue])).toEqual([]);

    const { data: pages } = await admin.from("entities").select("id, name, blocks(block_type, data)").eq("world_id", worldId).not("id", "in", `(${pj},${bois})`);
    expect(pages!.map((p) => p.name)).toEqual([reconnue.nom]);
    expect(pages![0]!.blocks).toEqual([{ block_type: "species", data: expect.objectContaining({ key: reconnue.key, finds: [expect.objectContaining({ name: "Le bois de Sorbe" })] }) }]);
    const { data: vues } = await admin.from("entity_discoveries").select("detail_level").eq("entity_id", pages![0]!.id).eq("campaign_id", campaignId);
    expect(vues).toEqual([{ detail_level: "known" }]);

    const { data: lieu } = await client.from("blocks").select("data").eq("entity_id", bois).eq("block_type", "place_finds").single();
    expect((lieu!.data as { entries: { name: string; page: unknown }[] }).entries.map((e) => [e.name, e.page !== null])).toEqual([[reconnue.nom, true], [inconnue.nom, false]]);

    const { data: sac } = await client.from("blocks").select("data").eq("entity_id", pj).eq("block_type", "inventory").single();
    const items = (sac!.data as { items: { id: string; qty: number; wild: { known: boolean } }[] }).items;
    expect(items.map((i) => i.qty).sort()).toEqual([2, reconnue.portions * 2].sort());
    expect(JSON.stringify([sac, lieu])).not.toContain(alise.key);
    expect(JSON.stringify([sac, lieu])).not.toContain(alise.name);
    const { data: secret } = await admin.from("inventory_item_secrets").select("secret").eq("entity_id", pj).eq("item_id", items.find((i) => !i.wild.known)!.id).single();
    expect(secret!.secret).toMatchObject({ species: alise.key });

    // V4-77 : y goûter la nomme : au sac, sur sa page, et là où on l'avait trouvée.
    const gout = await mangerDuSac(client, { worldId, campaignId, userId, entityId: pj, scene, itemId: items.find((i) => !i.wild.known)!.id, portions: 1, aPeine: true });
    expect(gout).toEqual([`La plante inconnue est « ${alise.name} ».`]);
    const { data: apres } = await client.from("blocks").select("data").eq("entity_id", bois).eq("block_type", "place_finds").single();
    expect((apres!.data as { entries: { name: string; page: unknown }[] }).entries.map((e) => [e.name, e.page !== null])).toEqual([[reconnue.nom, true], [alise.name, true]]);
    const { data: page } = await client.from("blocks").select("data, entities!inner(name, world_id)").eq("block_type", "species").eq("entities.world_id", worldId).eq("entities.name", alise.name).single();
    expect(page!.data).toMatchObject({ key: alise.key, finds: [{ name: "Le bois de Sorbe", day: 1 }] });
    const { data: sacApres } = await client.from("blocks").select("data").eq("entity_id", pj).eq("block_type", "inventory").single();
    expect((sacApres!.data as { items: { label: string; qty: number }[] }).items).toContainEqual(expect.objectContaining({ label: alise.name, qty: 1 }));
  });

  it("V4-99 : un pied altéré garde son secret, puis son effet se pose et sa page l'apprend", async () => {
    const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
    const scene: SceneState = { ...emptyScene(bois), time: { day: 2, hour: 10, minute: 0 } };
    const myrtille = PLANTS.find((p) => p.key === "vaccinium_myrtillus")!;
    const w = myrtille.wild!;
    const t = { key: myrtille.key, kind: "plant" as const, family: w.family, name: myrtille.name, signs: w.signs, rarity: w.rarity, uses: w.uses, edible: true, weight: 1, portions: 3, kg: 0.75 };
    const trouvailles = ajouterLePied([{ ...t, known: true, nom: t.name }], { ...t, portions: 1, kg: 0.25, alteration: "frostbloom" }, { arcanes: () => 1, dejaSue: false }, (_k, nom) => nom);
    await rangerLaRecolte(client, { worldId, campaignId, entityId: pj, userId, scene, calendrier, trouvailles, especes: await blocsDEspece(client, worldId), mange: new Map() });
    const lireLeSac = async () => (await client.from("blocks").select("data").eq("entity_id", pj).eq("block_type", "inventory").single()).data!.data as unknown as InventoryBlockData;
    const avant = await lireLeSac();
    expect(JSON.stringify(avant)).toContain("Myrtille étrange");
    expect(JSON.stringify(avant)).not.toMatch(/frostbloom|givrelle/i);

    const { error: ePj } = await admin.from("campaign_characters").upsert({ campaign_id: campaignId, entity_id: pj, user_id: userId, is_pc: true });
    if (ePj) throw new Error(ePj.message);
    const ctx = { entityName: "Lia", inventoryData: avant } as unknown as CharacterActionContext;
    const faits = await gesteSurUnPiedSolo(client, { ctx, scene, texte: "Je goûte la myrtille étrange", worldId, campaignId, userId, entityId: pj, calendrier });
    expect(faits!.join(" ")).toContain("Givrelle (myrtille)");
    const { data: effets } = await admin.from("entity_active_effects").select("label, modifiers").eq("campaign_id", campaignId);
    expect(effets).toEqual([{ label: "Givrelle", modifiers: [expect.objectContaining({ target: "resist.fire" })] }]);
    const page = (await blocsDEspece(client, worldId)).find((b) => (b.data as { key: string }).key === t.key)!;
    expect(page.data).toMatchObject({ altered: { property: "frostbloom", name: "Givrelle (myrtille)", day: 2 } });
  });

  it("V4-78 : une traque réussie ouvre un combat avec surprise contre la fiche du SRD, et rend une carcasse", async () => {
    const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
    const scene: SceneState = { ...emptyScene(bois), time: { day: 4, hour: 10, minute: 0 } };
    const contexte = { climate: climateOf({ biome: "taiga" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar: calendrier, roomBlocks: [], buildingHint: false, elevationM: null, biome: "taiga" as const };
    await putSceneState(client, { campaignId, state: scene, updatedBy: userId });
    const traque = await tenterUneTraque(client, { scene, texte: "Je traque un cerf", worldId, campaignId, contexte, motsDuLieu: "Le bois de Sorbe", jetDeSurvie: () => 30, niveau: 1 });
    expect(traque).toMatchObject({ minutes: 240, piste: { bete: { key: "deer" } } });
    const approche = await approcherLaBete(client, { piste: traque!.piste!, worldId, campaignId, callerId: userId, pcEntityId: pj, locale: "fr", jetDeDiscretion: () => 30 });
    expect(approche.combat).toBe(true);

    const enCours = await getSceneState(client, campaignId);
    const cerf = enCours!.betes!.creatures[0]!.entityId;
    const { data: combattants } = await admin.from("combat_participants").select("entity_id, is_ally, hp_max, ac, conditions").eq("combat_id", enCours!.activeCombatId!);
    // La fiche du SRD : le cerf a 4 points de vie et une classe d'armure de 13.
    expect(combattants).toContainEqual(expect.objectContaining({ entity_id: cerf, is_ally: false, hp_max: 4, ac: 13 }));
    expect(enCours!.combatMinds!.esprits[cerf]).toMatchObject({ but: "survivre", proie: true });

    expect(await apresLeCombatDesBetes(client, { campaignId, callerId: userId, gagne: true, morts: new Set([cerf]) })).toEqual(["À dépecer sur place, une heure de travail : cerf."]);
    const apres = (await getSceneState(client, campaignId))!;
    expect(apres.prelevements).toEqual([expect.objectContaining({ famille: "big_game" })]);
    const depecage = depecer(apres.carcasses!, { locationId: bois, jour: 4, placeLb: null, phrase: "Je dépèce le cerf" })!;
    expect((await rangerLaCarcasse(client, { worldId, campaignId, entityId: pj, userId, scene: apres, calendrier, depecage })).fait).toContain("35 kg de viande et la peau");
    const { data: sac } = await client.from("blocks").select("data").eq("entity_id", pj).eq("block_type", "inventory").single();
    expect((sac!.data as { items: { label: string }[] }).items.map((i) => i.label)).toEqual(expect.arrayContaining(["Viande de cerf", "Peau de cerf"]));
  });
});
