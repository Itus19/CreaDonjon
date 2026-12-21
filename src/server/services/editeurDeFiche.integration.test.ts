import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ClassProgressionBlockData } from "@/src/core/schemas/rule-blocks";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { enregistrerFiche, lireFichePourEditeur } = await import("./editeurDeFiche");
const { createRulesetVariant, resolveEntryBlocksInRuleset } = await import("./rules");
const { assembleResolvedRuleset } = await import("./resolvedRuleset");
const { aptitudesDeLaClasse, avecAptitudes, progressionNeuve } = await import("@/lib/ui/classeEditeur");

/**
 * V4-63 (ADR 0181) — l'éditeur de fiche unique écrit dans la VARIANTE du monde,
 * jamais dans l'officielle (règle 18) : un sort créé sans JSON avec deux
 * briques, une fiche du SRD surchargée bloc par bloc (l'officielle intacte),
 * puis rendue à l'identique. Monde et variante jetables, comptes réutilisés
 * (docs/TESTS.md). Coût : une trentaine de requêtes.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

const SRD = "fire-bolt";
const SORT = [
  {
    block_type: "spell_casting",
    data: {
      level: 0,
      school: "Evocation",
      classes: [],
      casting_time: { unit: "action", amount: 1 },
      range: { kind: "distance", value: 18, unit: "m" },
      duration: { unit: "instantaneous" },
      concentration: false,
      components: ["V", "S"],
      ritual: false,
    },
  },
  {
    block_type: "effects",
    data: {
      targets: { kind: "creature" },
      effects: [
        {
          action: "attack",
          who: "target",
          reach: "ranged",
          source: "spell",
          bonus: { op: "ref", name: "spell_attack_bonus" },
          on_hit: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 8 }, damage_type: "cold" }],
        },
      ],
      durable_effects: [],
      variants: null,
    },
  },
  { block_type: "description", data: { segments: [{ text: "Un trait de givre." }] } },
];

describe.skipIf(!hasCreds)("éditeur de fiche unique (V4-63, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let worldId: string;
  let officialId: string;
  let variantId: string;
  const client = () => gm.client as unknown as SupabaseClient<Database>;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).limit(1).single();
    officialId = official!.id;
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test éditeur", slug: `integration-test-editeur-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officialId })
      .select("id")
      .single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
  });

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
    if (variantId) await admin.from("rulesets").delete().eq("id", variantId);
  });

  it("sur une base officielle : refusé (règle 18)", async () => {
    expect(await enregistrerFiche(client(), { worldId, entryType: "spell", name: "Trait de givre", blocks: SORT })).toMatchObject({ ok: false, reason: "no_variant" });
    expect(await lireFichePourEditeur(client(), { worldId, entryKey: SRD })).toEqual({ ok: false, reason: "no_variant" });
  });

  it("dans une variante : crée un sort à deux briques, le modifie en place", async () => {
    const variante = await createRulesetVariant(client(), { name: "Variante de test éditeur", parentRulesetId: officialId });
    variantId = variante!.id;
    await admin.from("worlds").update({ default_ruleset_id: variantId }).eq("id", worldId);

    const cree = await enregistrerFiche(client(), { worldId, entryType: "spell", name: "Trait de givre", blocks: SORT });
    if (!cree.ok) throw new Error(cree.message);
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: cree.entryKey });
    expect(lue).toMatchObject({ ok: true, fiche: { origine: "maison", entryType: "spell", name: "Trait de givre" } });
    if (!lue.ok) return;
    expect(lue.fiche.blocks.map((b) => b.block_type).sort()).toEqual(["description", "effects", "spell_casting"]);

    const renomme = await enregistrerFiche(client(), { worldId, entryKey: cree.entryKey, entryType: "spell", name: "Trait de givre amélioré", blocks: SORT.filter((b) => b.block_type !== "description") });
    expect(renomme).toMatchObject({ ok: true, entryKey: cree.entryKey });
    const relue = await lireFichePourEditeur(client(), { worldId, entryKey: cree.entryKey });
    expect(relue).toMatchObject({ ok: true, fiche: { name: "Trait de givre amélioré" } });
    if (relue.ok) expect(relue.fiche.blocks.some((b) => b.block_type === "description")).toBe(false);
  });

  it("crée un don avec un prérequis et sa catégorie", async () => {
    const r = await enregistrerFiche(client(), {
      worldId,
      entryType: "feature",
      name: "Don de givre",
      blocks: [
        { block_type: "feat", data: { category: "general" } },
        { block_type: "prerequisites", data: { all: [{ kind: "level", min: 4 }, { kind: "ability", any: [{ ability: "int", min: 13 }] }] } },
        { block_type: "description", data: { segments: [{ text: "Le froid vous obéit." }] } },
      ],
    });
    if (!r.ok) throw new Error(r.message);
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: r.entryKey });
    expect(lue).toMatchObject({ ok: true, fiche: { entryType: "feature", origine: "maison" } });
    if (lue.ok) expect(lue.fiche.blocks.find((b) => b.block_type === "prerequisites")?.data).toEqual({ all: [{ kind: "level", min: 4 }, { kind: "ability", any: [{ ability: "int", min: 13 }] }] });
  });

  it("crée un état que le moteur joue (interdits, jets subis, lien à la source)", async () => {
    const effect = {
      id: "etat",
      label: { fr: "Ébloui" },
      conditions: ["incapacitated"],
      modifiers: [{ target: "attack", op: "disadvantage" }],
      duration: { unit: "permanent" },
      concentration: false,
      ends_on: [],
      token: null,
      restrictions: ["no_reaction"],
      rolls: { attacks_against: [{ roll: "advantage", range: "any" }] },
      source_link: { no_approach: true },
    };
    const r = await enregistrerFiche(client(), {
      worldId,
      entryType: "condition",
      name: "Ébloui",
      blocks: [
        { block_type: "condition_effects", data: { effects: [{ name: "Ébloui", description: "La lumière vous aveugle à demi." }], effect } },
        { block_type: "description", data: { segments: [{ text: "Une lumière trop vive." }] } },
      ],
    });
    if (!r.ok) throw new Error(r.message);
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: r.entryKey });
    expect(lue).toMatchObject({ ok: true, fiche: { entryType: "condition", origine: "maison" } });
    if (lue.ok) expect((lue.fiche.blocks.find((b) => b.block_type === "condition_effects")?.data as { effect?: unknown }).effect).toEqual(effect);
  });

  it("crée une sous-classe avec une aptitude nouvelle, l'inscrit dans sa classe, puis lui en ajoute une", async () => {
    const sansClasse = await enregistrerFiche(client(), { worldId, entryType: "subclass", name: "Lame de givre", blocks: [] });
    expect(sansClasse).toMatchObject({ ok: false, reason: "invalid", message: "Choisis la classe de la sous-classe." });

    const r = await enregistrerFiche(client(), {
      worldId,
      entryType: "subclass",
      name: "Lame de givre",
      parentClassKey: "fighter",
      blocks: [
        {
          block_type: "subclass_features",
          data: { features: [{ feature: "nouvelle:1", level: 3 }], nouvelles: [{ ref: "nouvelle:1", name: "Morsure du froid", text: "Vos armes gèlent." }] },
        },
      ],
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.entryKey).toBe("lame-de-givre");
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: r.entryKey });
    if (!lue.ok) throw new Error(lue.reason);
    const aptitudes = lue.fiche.blocks.find((b) => b.block_type === "subclass_features")?.data as { features: { feature: string; level: number }[] };
    expect(aptitudes.features).toEqual([{ feature: "lame-de-givre-morsure-du-froid", level: 3 }]);
    const aptitude = await lireFichePourEditeur(client(), { worldId, entryKey: "lame-de-givre-morsure-du-froid" });
    expect(aptitude).toMatchObject({ ok: true, fiche: { entryType: "feature", name: "Morsure du froid", origine: "maison" } });
    const classe = await resolveEntryBlocksInRuleset(client(), r.rulesetId, "fighter");
    expect((classe?.blocksByType.get("subclass_slot") as { options: { key: string }[] }).options.map((o) => o.key)).toContain("lame-de-givre");

    const r2 = await enregistrerFiche(client(), {
      worldId,
      entryKey: r.entryKey,
      entryType: "subclass",
      name: "Lame de givre",
      blocks: [
        {
          block_type: "subclass_features",
          data: {
            features: [...aptitudes.features, { feature: "nouvelle:1", level: 7 }],
            nouvelles: [{ ref: "nouvelle:1", name: "Hiver sans fin", text: "" }],
          },
        },
      ],
    });
    if (!r2.ok) throw new Error(r2.message);
    const relue = await lireFichePourEditeur(client(), { worldId, entryKey: r.entryKey });
    if (!relue.ok) throw new Error(relue.reason);
    expect((relue.fiche.blocks.find((b) => b.block_type === "subclass_features")?.data as { features: { feature: string }[] }).features.map((f) => f.feature)).toEqual([
      "lame-de-givre-morsure-du-froid",
      "lame-de-givre-hiver-sans-fin",
    ]);
  });

  it("crée une espèce avec un trait nouveau, et un historique dont le don existe", async () => {
    const espece = await enregistrerFiche(client(), {
      worldId,
      entryType: "species",
      name: "Sylvain",
      blocks: [
        {
          block_type: "species_traits",
          data: { creature_type: "fey", sizes: [{ label: "Medium", size: "medium" }], speed: { value: 30, unit: "ft" }, traits: [{ kind: "rule", key: "nouvelle:1" }], nouvelles: [{ ref: "nouvelle:1", name: "Peau d'écorce", text: "Votre CA vaut au moins 16." }] },
        },
      ],
    });
    if (!espece.ok) throw new Error(espece.message);
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: espece.entryKey });
    if (!lue.ok) throw new Error(lue.reason);
    expect((lue.fiche.blocks.find((b) => b.block_type === "species_traits")?.data as { traits: { key: string }[] }).traits).toEqual([{ kind: "rule", key: "sylvain-peau-d-ecorce" }]);
    expect(await lireFichePourEditeur(client(), { worldId, entryKey: "sylvain-peau-d-ecorce" })).toMatchObject({ ok: true, fiche: { entryType: "feature" } });

    const historique = (feat: string) => [
      { block_type: "background", data: { ability_scores: ["str", "dex", "con"], feat: { kind: "rule", key: feat }, skill_proficiencies: ["athletics"], equipment_options: [{ label: "A", items: [], gold: { value: 50, unit: "gp" } }] } },
    ];
    expect(await enregistrerFiche(client(), { worldId, entryType: "background", name: "Bûcheron", blocks: historique("") })).toMatchObject({ ok: false, reason: "invalid" });
    const r = await enregistrerFiche(client(), { worldId, entryType: "background", name: "Bûcheron", blocks: historique("alert") });
    if (!r.ok) throw new Error(r.message);
    expect(r.entryKey).toBe("bucheron");
  });

  it("crée une arme et un objet magique qui lance un sort sur ses charges", async () => {
    const arme = await enregistrerFiche(client(), {
      worldId,
      entryType: "weapon",
      name: "Hachette de givre",
      blocks: [
        { block_type: "weapon", data: { category: "simple", is_ranged: false, damage: { dice: { op: "dice", count: 1, faces: 6 }, type: "slashing" }, properties: [{ kind: "rule", key: "weapon-property-light" }, { kind: "rule", key: "weapon-property-thrown" }], range: { normal: { value: 20, unit: "ft" }, long: { value: 60, unit: "ft" } } } },
      ],
    });
    if (!arme.ok) throw new Error(arme.message);
    expect(arme.entryKey).toBe("hachette-de-givre");
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: arme.entryKey });
    expect(lue).toMatchObject({ ok: true, fiche: { entryType: "weapon" } });

    const baguette = await enregistrerFiche(client(), {
      worldId,
      entryType: "magic_item",
      name: "Baguette de givre",
      blocks: [
        { block_type: "item_properties", data: { rarity: "Rare", requires_attunement: true, attunement_by: { spellcaster: true } } },
        { block_type: "resources", data: { resources: [{ key: "charges", label: { fr: "Charges" }, max: { op: "num", value: 7 }, recharge: "dawn" }] } },
        {
          block_type: "activation",
          data: {
            activations: [
              {
                id: "lancer",
                label: { fr: "Lancer Trait de feu" },
                cost: { action: "magic", resources: [{ key: "charges", amount: { op: "num", value: 1 } }] },
                targets: { kind: "self" },
                effects: [{ action: "cast_spell", who: "self", spell: "fire-bolt", free: true, dc: { op: "num", value: 15 } }],
                variants: null,
              },
            ],
            durable_effects: [],
          },
        },
      ],
    });
    if (!baguette.ok) throw new Error(baguette.message);
    const relue = await lireFichePourEditeur(client(), { worldId, entryKey: baguette.entryKey });
    if (!relue.ok) throw new Error(relue.reason);
    const activation = relue.fiche.blocks.find((b) => b.block_type === "activation")?.data as { activations: { effects: { dc?: unknown }[] }[] };
    expect(activation.activations[0]!.effects[0]!.dc).toEqual({ op: "num", value: 15 });
  });

  it("crée une créature avec une attaque et une multiattaque ; une créature du SRD rouverte sans changement n'écrit rien", async () => {
    const r = await enregistrerFiche(client(), {
      worldId,
      entryType: "monster",
      name: "Loup de givre",
      blocks: [
        {
          block_type: "stat_block",
          data: { size: "Large", creature_type: "Beast", armor_class: 13, hit_points: 37, hit_dice: "5d10 + 10", speed: { walk: { value: 15, unit: "m" } }, abilities: { str: 17, dex: 15, con: 15, int: 3, wis: 12, cha: 7 }, challenge_rating: 2, proficiency_bonus: 2, senses: { darkvision: "18 m", passive_perception: "13" } },
        },
        {
          block_type: "actions",
          data: {
            actions: [
              { id: "multiattaque", name: "Attaques multiples", description: "Le loup attaque deux fois avec Morsure.", play: { cost: "action", multiattack: { options: [{ steps: [{ attacks: ["morsure"], count: 2 }] }] } } },
              {
                id: "morsure",
                name: "Morsure",
                description: "Jet d'attaque au corps à corps : +5, allonge 1,5 m. Touché : 7 (1d8 + 3) dégâts perforants plus 3 (1d6) dégâts de froid.",
                play: { cost: "action", reach: { value: 1.5, unit: "m" }, effects: [{ action: "attack", who: "target", reach: "melee", source: "weapon", bonus: { op: "num", value: 5 }, on_hit: [{ action: "deal_damage", who: "target", amount: { op: "add", args: [{ op: "dice", count: 1, faces: 8 }, { op: "num", value: 3 }] }, damage_type: "piercing" }] }] },
              },
            ],
          },
        },
      ],
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.entryKey).toBe("loup-de-givre");

    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: "goblin-warrior", locale: "fr" });
    if (!lue.ok) throw new Error(lue.reason);
    expect(await enregistrerFiche(client(), { worldId, entryKey: "goblin-warrior", entryType: "monster", name: lue.fiche.name, blocks: lue.fiche.blocks, locale: "fr" })).toMatchObject({ ok: true });
    const { count } = await admin.from("ruleset_overrides").select("id", { count: "exact", head: true }).eq("ruleset_id", variantId).eq("entry_key", "goblin-warrior");
    expect(count).toBe(0);
  });

  it("crée une classe avec une aptitude nouvelle à deux niveaux ; une classe du SRD relue par l'éditeur et rouverte sans changement n'écrit rien", async () => {
    const progression = progressionNeuve();
    progression.rows[0]!.features = [{ feature: "nouvelle:1" }];
    progression.rows[4]!.features = [{ feature: "nouvelle:1" }];
    const r = await enregistrerFiche(client(), {
      worldId,
      entryType: "class",
      name: "Forgeron de runes",
      blocks: [
        {
          block_type: "class_basics",
          data: { hit_die: 10, saving_throw_proficiencies: ["str", "con"], armor_proficiencies: ["Light Armor"], caster_weight: { fraction: "third", rounding: "up" }, skill_choices: { count: 2, options: ["athletics", "history", "arcana"] } },
        },
        { block_type: "spellcasting_progression", data: { ability: "int", starts_at_level: 3, info: [] } },
        { block_type: "class_progression", data: { ...progression, nouvelles: [{ ref: "nouvelle:1", name: "Rune gravée", text: "Vous gravez une rune." }] } },
        { block_type: "subclass_slot", data: { label: "Atelier", chosen_at_level: 3 } },
      ],
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.entryKey).toBe("forgeron-de-runes");
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: r.entryKey });
    if (!lue.ok) throw new Error(lue.reason);
    const cp = lue.fiche.blocks.find((b) => b.block_type === "class_progression")?.data as ClassProgressionBlockData;
    expect(aptitudesDeLaClasse(cp)).toEqual([{ feature: "forgeron-de-runes-rune-gravee", niveaux: [1, 5] }]);
    expect(await lireFichePourEditeur(client(), { worldId, entryKey: "forgeron-de-runes-rune-gravee" })).toMatchObject({ ok: true, fiche: { entryType: "feature", name: "Rune gravée" } });

    // Elle se joue à la création de personnage comme une classe du SRD : ses blocs, pas de données d'origine.
    const assemblee = await assembleResolvedRuleset(client(), r.rulesetId, { classes: [{ key: "forgeron-de-runes", level: 5 }] }, "fr");
    expect(assemblee.ruleset.classes["forgeron-de-runes"]).toMatchObject({ hitDie: 10, savingThrowProficiencies: ["str", "con"], spellcasting: { ability: "int" } });
    expect(assemblee.remainingChoices.find((c) => c.id === "forgeron-de-runes.skills")).toMatchObject({ count: 2, options: ["athletics", "history", "arcana"] });
    expect(assemblee.ruleset.features["forgeron-de-runes-rune-gravee"]).toBeDefined();

    const barbare = await lireFichePourEditeur(client(), { worldId, entryKey: "barbarian", locale: "fr" });
    if (!barbare.ok) throw new Error(barbare.reason);
    // Ce que fait l'éditeur quand on touche à la liste des aptitudes : relire la table, la réécrire.
    const blocks = barbare.fiche.blocks.map((b) => (b.block_type === "class_progression" ? { ...b, data: avecAptitudes(b.data as ClassProgressionBlockData, aptitudesDeLaClasse(b.data as ClassProgressionBlockData)) } : b));
    expect(await enregistrerFiche(client(), { worldId, entryKey: "barbarian", entryType: "class", name: barbare.fiche.name, blocks, locale: "fr" })).toMatchObject({ ok: true });
    const { count } = await admin.from("ruleset_overrides").select("id", { count: "exact", head: true }).eq("ruleset_id", variantId).eq("entry_key", "barbarian");
    expect(count).toBe(0);
  });

  it("lit une fiche du SRD dans la langue de la personne, sans rien écrire si rien ne change", async () => {
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: "acid-splash", locale: "fr" });
    if (!lue.ok) throw new Error(lue.reason);
    expect(lue.fiche.name).not.toBe("Acid Splash");
    expect(await enregistrerFiche(client(), { worldId, entryKey: "acid-splash", entryType: "spell", name: lue.fiche.name, blocks: lue.fiche.blocks, locale: "fr" })).toMatchObject({ ok: true });
    const { count } = await admin.from("ruleset_overrides").select("id", { count: "exact", head: true }).eq("ruleset_id", variantId).eq("entry_key", "acid-splash");
    expect(count).toBe(0);
  });

  it("refuse un bloc invalide, bloc par bloc", async () => {
    const r = await enregistrerFiche(client(), { worldId, entryType: "spell", name: "Cassé", blocks: [{ block_type: "spell_casting", data: { level: 12 } }] });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
    if (!r.ok) expect(r.erreurs.some((e) => e.bloc === "spell_casting")).toBe(true);
  });

  it("surcharge une fiche du SRD bloc par bloc ; l'officielle reste intacte ; revenir à l'origine réécrit la surcharge à l'identique de la base", async () => {
    const lue = await lireFichePourEditeur(client(), { worldId, entryKey: SRD });
    if (!lue.ok) throw new Error(lue.reason);
    expect(lue.fiche.origine).toBe("heritee");
    const originaux = lue.fiche.blocks;
    const incantation = originaux.find((b) => b.block_type === "spell_casting")!;
    const portee45 = originaux.map((b) =>
      b.block_type === "spell_casting" ? { ...b, data: { ...(incantation.data as object), range: { kind: "distance", value: 45, unit: "m" } } } : b,
    );
    const ecrit = await enregistrerFiche(client(), { worldId, entryKey: SRD, entryType: "spell", name: lue.fiche.name, blocks: portee45 });
    expect(ecrit).toMatchObject({ ok: true });

    const { data: surcharges } = await admin.from("ruleset_overrides").select("action, block_type").eq("ruleset_id", variantId).eq("entry_key", SRD);
    expect(surcharges).toEqual([{ action: "replace_block", block_type: "spell_casting" }]);
    const { count } = await admin.from("ruleset_overrides").select("id", { count: "exact", head: true }).eq("ruleset_id", officialId).eq("entry_key", SRD);
    expect(count).toBe(0);
    const apres = await lireFichePourEditeur(client(), { worldId, entryKey: SRD });
    if (apres.ok) expect((apres.fiche.blocks.find((b) => b.block_type === "spell_casting")?.data as { range: { value: number } }).range.value).toBe(45);

    // Revenir à la portée d'origine (36 m) : la surcharge propre se réécrit à l'identique de la base.
    expect(await enregistrerFiche(client(), { worldId, entryKey: SRD, entryType: "spell", name: lue.fiche.name, blocks: originaux })).toMatchObject({ ok: true });
    const retour = await lireFichePourEditeur(client(), { worldId, entryKey: SRD });
    if (retour.ok) expect((retour.fiche.blocks.find((b) => b.block_type === "spell_casting")?.data as { range: { value: number } }).range.value).toBe(36);
  });
});
