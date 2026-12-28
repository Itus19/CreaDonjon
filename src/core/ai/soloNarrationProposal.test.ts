import { describe, expect, it } from "vitest";
import { soloNarrationSchema, soloNarrationToolSchema } from "./soloNarrationProposal";

describe("soloNarrationSchema", () => {
  it("accepte une narration seule", () => {
    const result = soloNarrationSchema(["npc-1"]).safeParse({ narration: "Bram sert une bière." });
    expect(result.success).toBe(true);
  });

  it("accepte une reaction d'un PNJ present", () => {
    const result = soloNarrationSchema(["npc-1", "npc-2"]).safeParse({
      narration: "Bram fronce les sourcils.",
      npc_reaction: { npc_id: "npc-2", text: "Il grommelle." },
    });
    expect(result.success).toBe(true);
  });

  it("rejette un identifiant de PNJ invente — le garde-fou anti-hallucination", () => {
    const result = soloNarrationSchema(["npc-1"]).safeParse({
      narration: "Un inconnu reagit.",
      npc_reaction: { npc_id: "invente-par-le-modele", text: "..." },
    });
    expect(result.success).toBe(false);
  });

  it("rejette une narration vide", () => {
    expect(soloNarrationSchema(["npc-1"]).safeParse({ narration: "" }).success).toBe(false);
  });

  it("aucun PNJ present : npc_reaction n'existe meme pas dans le schema, jamais un enum vide", () => {
    const schema = soloNarrationSchema([]);
    expect(schema.safeParse({ narration: "Le vent souffle." }).success).toBe(true);
    expect(schema.safeParse({ narration: "Le vent souffle.", npc_reaction: { npc_id: "x", text: "y" } }).success).toBe(false);
  });

  it("V3-C3 — accepte une suggestion redactionnelle sur une entite connue", () => {
    const result = soloNarrationSchema([], ["loc-1"]).safeParse({
      narration: "Le vent tourne.",
      world_note: { entity_id: "loc-1", text: "Le vent y tourne souvent à cette heure." },
    });
    expect(result.success).toBe(true);
  });

  it("V3-C3 — rejette une entite inventee, meme garde-fou que npc_reaction", () => {
    const result = soloNarrationSchema([], ["loc-1"]).safeParse({
      narration: "Le vent tourne.",
      world_note: { entity_id: "invente-par-le-modele", text: "..." },
    });
    expect(result.success).toBe(false);
  });

  it("V3-C3 — aucune entite connue : world_note ne peut meme pas etre pose", () => {
    const result = soloNarrationSchema([], []).safeParse({
      narration: "Le vent tourne.",
      world_note: { entity_id: "loc-1", text: "..." },
    });
    expect(result.success).toBe(false);
  });
});

describe("soloNarrationToolSchema", () => {
  it("liste les ids reels dans l'enum, jamais une chaine libre", () => {
    const schema = soloNarrationToolSchema(["npc-1", "npc-2"]);
    const props = schema.properties as { npc_reaction?: { properties: { npc_id: { enum: readonly string[] } } } };
    expect(props.npc_reaction?.properties.npc_id.enum).toEqual(["npc-1", "npc-2"]);
  });

  it("omet npc_reaction quand personne n'est present", () => {
    const schema = soloNarrationToolSchema([]);
    expect("npc_reaction" in schema.properties).toBe(false);
  });

  it("V3-C3 — liste les entites connues dans l'enum de world_note", () => {
    const schema = soloNarrationToolSchema([], ["loc-1", "npc-1"]);
    const props = schema.properties as { world_note?: { properties: { entity_id: { enum: readonly string[] } } } };
    expect(props.world_note?.properties.entity_id.enum).toEqual(["loc-1", "npc-1"]);
  });

  it("V3-C3 — omet world_note quand aucune entite n'est connue", () => {
    const schema = soloNarrationToolSchema([]);
    expect("world_note" in schema.properties).toBe(false);
  });
});

describe("V4-20 — le moteur lit le déplacement et la durée : six champs quittent le schéma", () => {
  it("l'outil n'offre plus move_to, walk_street, enter_room, leave_room, room_with ni elapsed", () => {
    const tool = soloNarrationToolSchema(["mabelle"], ["loc-1"]) as unknown as { properties: Record<string, unknown> };
    for (const champ of ["move_to", "walk_street", "enter_room", "leave_room", "room_with", "elapsed"]) expect(tool.properties[champ], champ).toBeUndefined();
  });
  it("un ancien champ envoyé quand même est refusé, comme tout champ inconnu (schéma strict)", () => {
    expect(soloNarrationSchema(["mabelle"]).safeParse({ narration: "x", move_to: { location_id: "cuisine" } }).success).toBe(false);
    expect(soloNarrationSchema([]).safeParse({ narration: "x", elapsed: { kind: "une_heure" } }).success).toBe(false);
  });
});

describe("V4-21 — le moteur décide ce que font les présents : six champs quittent le schéma", () => {
  const champs = { npc_check: { npc_id: "mabelle", action: "soulever", tier: "moyen" }, npc_item: { npc_id: "mabelle", name: "chope" }, observations: [{ npc_id: "mabelle", kind: "emotion", text: "las" }], npc_facade: { npc_id: "mabelle", axis: "trust_distrust", shows: "neutral" }, room_feature: { kind: "object", name: "une bougie" }, new_character: { role: "un garde" } };

  it.each(Object.entries(champs))("%s : ni offert, ni accepté", (champ, valeur) => {
    expect(soloNarrationToolSchema(["mabelle"], ["loc-1"]).properties).not.toHaveProperty(champ);
    expect(soloNarrationSchema(["mabelle"]).safeParse({ narration: "x", [champ]: valeur }).success).toBe(false);
  });
});

describe("V4-22 — le moteur décide ce que disent les présents : six champs quittent le schéma", () => {
  const champs = { npc_confide: { npc_id: "mabelle", ref: "limit:0" }, npc_share: { from_npc: "mabelle", to_npc: "bram" }, npc_rumour: { npc_id: "bram", claim: "il ment" }, pc_hears_rumour: { npc_id: "bram" }, schedule: { who: "bram", place_id: "p", day_offset: 1, hour: 9, hours: 1, reason: "x" }, testimony: { informant_id: "bram", about_id: "n", claim: "x" } };

  it.each(Object.entries(champs))("%s : ni offert, ni accepté", (champ, valeur) => {
    expect(soloNarrationToolSchema(["mabelle", "bram"], ["loc-1"]).properties).not.toHaveProperty(champ);
    expect(soloNarrationSchema(["mabelle", "bram"]).safeParse({ narration: "x", [champ]: valeur }).success).toBe(false);
  });
});

describe("V4-24 — le récit ne propose plus rien sur les quêtes ni les intrigues", () => {
  it.each(["new_quest", "quest_offer", "notice_quest", "quest_step", "intrigue_help"])("%s n'est ni offert au modèle, ni accepté", (champ) => {
    expect(champ in soloNarrationToolSchema(["mira"], ["loc-1"]).properties).toBe(false);
    expect(soloNarrationSchema(["mira"]).safeParse({ narration: "x", [champ]: { title: "Le trésor" } }).success).toBe(false);
  });
});
