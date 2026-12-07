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

  it("V3-C2 — accepte une demande de personnage incident, un role seulement", () => {
    const result = soloNarrationSchema([]).safeParse({ narration: "Quelqu'un approche.", new_character: { role: "le tavernier" } });
    expect(result.success).toBe(true);
  });

  it("V3-C2 — rejette un role vide", () => {
    const result = soloNarrationSchema([]).safeParse({ narration: "Quelqu'un approche.", new_character: { role: "" } });
    expect(result.success).toBe(false);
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

  it("V3-C2 — new_character reste offert meme sans aucun PNJ present", () => {
    const schema = soloNarrationToolSchema([]);
    expect("new_character" in schema.properties).toBe(true);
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

describe("V3.2-18 — elapsed, une durée proposée dans une liste fermée", () => {
  it("accepte un choix de la liste", () => {
    expect(soloNarrationSchema([]).safeParse({ narration: "La discussion s'étire.", elapsed: { kind: "demi_heure" } }).data?.elapsed).toEqual({ kind: "demi_heure" });
  });
  it("ignore une durée hors liste, sans perdre la narration : jamais de minutes libres ni d'ellipse décidée par l'IA", () => {
    const libre = soloNarrationSchema([]).safeParse({ narration: "x", elapsed: { kind: "180 minutes" } });
    expect(libre.success).toBe(true);
    expect(libre.data?.elapsed).toBeUndefined();
    expect(soloNarrationSchema([]).safeParse({ narration: "Tu dors.", elapsed: { kind: "jusqu_au_matin" } }).data?.elapsed).toBeUndefined();
  });
  it("l'outil offre la liste fermée, sans ellipse", () => {
    const tool = soloNarrationToolSchema([]);
    expect(tool.properties.elapsed.properties.kind.enum).toContain("une_heure");
    expect(tool.properties.elapsed.properties.kind.enum).not.toContain("jusqu_au_matin");
  });
});

describe("V3.2-19 — move_to, un déplacement vers un lieu voisin fourni", () => {
  it("accepte un lieu accessible et des PNJ présents qui suivent", () => {
    expect(soloNarrationSchema(["mabelle"], [], ["cuisine"]).safeParse({ narration: "x", move_to: { location_id: "cuisine", with: ["mabelle"] } }).success).toBe(true);
  });
  it("rejette un lieu inventé ou un PNJ absent", () => {
    expect(soloNarrationSchema(["mabelle"], [], ["cuisine"]).safeParse({ narration: "x", move_to: { location_id: "cave" } }).success).toBe(false);
    expect(soloNarrationSchema(["mabelle"], [], ["cuisine"]).safeParse({ narration: "x", move_to: { location_id: "cuisine", with: ["inconnu"] } }).success).toBe(false);
  });
  it("sans lieu accessible, l'outil n'offre pas move_to", () => {
    expect("move_to" in soloNarrationToolSchema([]).properties).toBe(false);
    expect("move_to" in soloNarrationToolSchema([], [], ["cuisine"]).properties).toBe(true);
  });
});

describe("V3.2-19 — enter_room et leave_room", () => {
  it("accepte une pièce avec ou sans description, et la sortie", () => {
    expect(soloNarrationSchema([]).safeParse({ narration: "x", enter_room: { name: "la cuisine", description: "Basse." } }).success).toBe(true);
    expect(soloNarrationSchema([]).safeParse({ narration: "x", enter_room: { name: "la cuisine" } }).success).toBe(true);
    expect(soloNarrationSchema([]).safeParse({ narration: "x", leave_room: true }).success).toBe(true);
  });
  it("rejette un nom vide ou trop long", () => {
    expect(soloNarrationSchema([]).safeParse({ narration: "x", enter_room: { name: "" } }).success).toBe(false);
    expect(soloNarrationSchema([]).safeParse({ narration: "x", enter_room: { name: "x".repeat(81) } }).success).toBe(false);
  });

  it("V3.2-52 — une tentative de PNJ : une action de la liste fermée et un palier, jamais un nombre", () => {
    const schema = soloNarrationSchema(["mabelle"]);
    expect(schema.safeParse({ narration: "Mabelle s'arc-boute sous le tonneau.", npc_check: { npc_id: "mabelle", action: "soulever", tier: "moyen" } }).success).toBe(true);
    expect(schema.safeParse({ narration: "x", npc_check: { npc_id: "invente", action: "soulever", tier: "moyen" } }).success).toBe(false);
    expect(schema.safeParse({ narration: "x", npc_check: { npc_id: "mabelle", action: "voler", tier: "moyen" } }).success).toBe(false);
    // Un DD chiffré glissé par le modèle est retiré par Zod : il n'atteint jamais le moteur.
    expect(schema.safeParse({ narration: "x", npc_check: { npc_id: "mabelle", action: "soulever", tier: "moyen", dc: 12 } }).data?.npc_check).toEqual({ npc_id: "mabelle", action: "soulever", tier: "moyen" });
    expect(soloNarrationToolSchema([]).properties).not.toHaveProperty("npc_check");
  });

  it("V3.2-80 — partage et rumeur : seulement entre PNJ présents, une rumeur d'une phrase", () => {
    const schema = soloNarrationSchema(["mabelle", "bram"]);
    expect(schema.safeParse({ narration: "x", npc_share: { from_npc: "mabelle", to_npc: "bram" } }).success).toBe(true);
    expect(schema.safeParse({ narration: "x", npc_share: { from_npc: "mabelle", to_npc: "invente" } }).success).toBe(false);
    expect(schema.safeParse({ narration: "x", npc_rumour: { npc_id: "bram", claim: "il est recherché à Port-Brume" } }).success).toBe(true);
    expect(schema.safeParse({ narration: "x", npc_rumour: { npc_id: "bram", claim: "x".repeat(301) } }).success).toBe(false);
    expect(schema.safeParse({ narration: "x", npc_check: { npc_id: "bram", action: "reperer", tier: "facile", target: "pc" } }).data?.npc_check?.target).toBe("pc");
  });
});

describe("V3.2-116 — notice_quest", () => {
  it("une annonce n'a pas de donneur, et jamais de somme", () => {
    const annonce = { title: "Loups au moulin", objectives: [{ text: "Chasser les loups" }], stakes: "serieux" };
    expect(soloNarrationSchema([]).safeParse({ narration: "x", notice_quest: annonce }).success).toBe(true);
    expect("notice_quest" in soloNarrationToolSchema([]).properties).toBe(true);
    expect(soloNarrationSchema([]).safeParse({ narration: "x", notice_quest: { ...annonce, stakes: "enorme" } }).success).toBe(false);
    const parsed = soloNarrationSchema([]).safeParse({ narration: "x", notice_quest: { ...annonce, reward: 50 } });
    expect(parsed.success && "reward" in (parsed.data.notice_quest ?? {})).toBe(false);
  });
});

describe("V3.2-94 — new_quest et quest_offer", () => {
  const quete = { giver_id: "mira", title: "L'anneau perdu", objectives: [{ text: "Retrouver l'anneau" }, { text: "Le rapporter à Mira", item: "anneau" }], stakes: "modeste" };
  it("accepte une quête confiée par un présent, ou une quête à confier de la liste", () => {
    expect(soloNarrationSchema(["mira"]).safeParse({ narration: "x", new_quest: quete }).success).toBe(true);
    expect(soloNarrationSchema(["mira"], [], [], { offerableQuestIds: ["q1"] }).safeParse({ narration: "x", quest_offer: { quest_id: "q1" } }).success).toBe(true);
  });
  it("rejette un donneur absent, un enjeu hors liste, une quête hors liste", () => {
    expect(soloNarrationSchema(["mira"]).safeParse({ narration: "x", new_quest: { ...quete, giver_id: "inconnu" } }).success).toBe(false);
    expect(soloNarrationSchema(["mira"]).safeParse({ narration: "x", new_quest: { ...quete, stakes: "enorme" } }).success).toBe(false);
    expect(soloNarrationSchema(["mira"], [], [], { offerableQuestIds: ["q1"] }).safeParse({ narration: "x", quest_offer: { quest_id: "q2" } }).success).toBe(false);
  });
  it("l'outil n'offre new_quest qu'avec des présents, quest_offer qu'avec des quêtes à confier", () => {
    expect("new_quest" in soloNarrationToolSchema([]).properties).toBe(false);
    expect("new_quest" in soloNarrationToolSchema(["mira"]).properties).toBe(true);
    expect("quest_offer" in soloNarrationToolSchema(["mira"]).properties).toBe(false);
    expect("quest_offer" in soloNarrationToolSchema(["mira"], [], [], { offerableQuestIds: ["q1"] }).properties).toBe(true);
  });
});

describe("V3.2-95 — quest_step, une étape ouverte par son repère", () => {
  it("accepte un repère d'étape ouverte, rejette un repère inventé", () => {
    expect(soloNarrationSchema([], [], [], { questStepIds: ["E1"] }).safeParse({ narration: "x", quest_step: { step_id: "E1" } }).success).toBe(true);
    expect(soloNarrationSchema([], [], [], { questStepIds: ["E1"] }).safeParse({ narration: "x", quest_step: { step_id: "E9" } }).success).toBe(false);
  });
  it("sans étape ouverte, l'outil n'offre pas quest_step", () => {
    expect("quest_step" in soloNarrationToolSchema([]).properties).toBe(false);
    expect("quest_step" in soloNarrationToolSchema([], [], [], { questStepIds: ["E1"] }).properties).toBe(true);
  });
});

describe("V3.2-112 — intrigue_help, une intrigue touchée par son repère", () => {
  it("accepte un repère connu, refuse un repère inventé", () => {
    expect(soloNarrationSchema([], [], [], { intrigueIds: ["I1"] }).safeParse({ narration: "x", intrigue_help: { intrigue_id: "I1" } }).success).toBe(true);
    expect(soloNarrationSchema([], [], [], { intrigueIds: ["I1"] }).safeParse({ narration: "x", intrigue_help: { intrigue_id: "I4" } }).success).toBe(false);
  });
  it("sans intrigue touchée, l'outil n'offre pas intrigue_help", () => {
    expect("intrigue_help" in soloNarrationToolSchema([]).properties).toBe(false);
    expect("intrigue_help" in soloNarrationToolSchema([], [], [], { intrigueIds: ["I1"] }).properties).toBe(true);
  });
});

describe("V3.2-38 — testimony, un présent parle d'un absent", () => {
  it("n'apparaît dans l'outil qu'avec des présents et des absents, l'absent dans une liste fermée", () => {
    const sans = soloNarrationToolSchema(["mabelle"], [], [], {}).properties as Record<string, unknown>;
    expect(sans.testimony).toBeUndefined();
    const avec = soloNarrationToolSchema(["mabelle"], [], [], { absentIds: ["notable:v:0"] }).properties as unknown as Record<string, { properties: { about_id: { enum: string[] } } }>;
    expect(avec.testimony!.properties.about_id.enum).toEqual(["notable:v:0"]);
  });

  it("une forme fausse est ignorée sans jeter la narration", () => {
    const parsed = soloNarrationSchema(["mabelle"]).safeParse({ narration: "Elle hausse les épaules.", testimony: { informant_id: "mabelle" } });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.testimony).toBeUndefined();
  });

  it("une forme juste passe : c'est le moteur qui juge l'informateur et l'absent", () => {
    const parsed = soloNarrationSchema(["mabelle"]).safeParse({ narration: "« Le forgeron ? Au Chaudron. »", testimony: { informant_id: "mabelle", about_id: "notable:v:3", claim: "il boit au Chaudron" } });
    expect(parsed.success && parsed.data.testimony?.about_id).toBe("notable:v:3");
  });
});

describe("observations — V3.2-64", () => {
  it("accepte la façon de parler et l'émotion d'un présent", () => {
    const r = soloNarrationSchema(["npc-1"]).safeParse({
      narration: "Bram grogne.",
      observations: [
        { npc_id: "npc-1", kind: "speech", text: "phrases brèves" },
        { npc_id: "npc-1", kind: "emotion", text: "méfiant" },
      ],
    });
    expect(r.success && r.data.observations).toHaveLength(2);
  });

  it("un PNJ inventé est refusé ; une forme fausse est ignorée, la narration reste", () => {
    expect(soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", observations: [{ npc_id: "autre", kind: "emotion", text: "las" }] }).success).toBe(false);
    const r = soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", observations: [{ npc_id: "npc-1", kind: "odeur", text: "ail" }] });
    expect(r.success && r.data.observations).toBeUndefined();
  });

  it("l'outil propose les observations seulement quand un PNJ est présent", () => {
    expect(JSON.stringify(soloNarrationToolSchema(["npc-1"]))).toContain('"observations"');
    expect(JSON.stringify(soloNarrationToolSchema([]))).not.toContain('"observations"');
  });
});

describe("V3.2-171 — walk_street, une flânerie vers une rue voisine fournie", () => {
  const rues = { streetIds: ["rue-2-0", "place"] };
  it("accepte une rue voisine fournie, avec ceux qui suivent", () => {
    expect(soloNarrationSchema(["mabelle"], [], [], rues).safeParse({ narration: "x", walk_street: { street_id: "place", with: ["mabelle"] } }).success).toBe(true);
  });

  it("refuse une rue inventée ou un PNJ absent", () => {
    expect(soloNarrationSchema(["mabelle"], [], [], rues).safeParse({ narration: "x", walk_street: { street_id: "rue-9-9" } }).success).toBe(false);
    expect(soloNarrationSchema(["mabelle"], [], [], rues).safeParse({ narration: "x", walk_street: { street_id: "place", with: ["inconnu"] } }).success).toBe(false);
  });

  it("hors de la rue, l'outil n'offre pas walk_street ; dans la rue, son enum est fermé", () => {
    const sans = soloNarrationToolSchema([], [], [], {}) as unknown as { properties: Record<string, unknown> };
    expect(sans.properties.walk_street).toBeUndefined();
    const avec = soloNarrationToolSchema([], [], [], rues) as unknown as { properties: Record<string, { properties: { street_id: { enum: string[] } } }> };
    expect(avec.properties.walk_street!.properties.street_id.enum).toEqual(["rue-2-0", "place"]);
  });
});

describe("npc_feelings — V3.2-157", () => {
  const ressenti = { npc_id: "npc-1", axis: "trust_distrust", toward: "more", weight: "notable", cause: "Tu lui as rendu sa bourse." };

  it("accepte un axe, un sens, une ampleur nommée et une cause ; jamais un nombre", () => {
    const r = soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", npc_feelings: [ressenti] });
    expect(r.success && r.data.npc_feelings).toEqual([ressenti]);
    const chiffre = soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", npc_feelings: [{ ...ressenti, weight: 12 }] });
    expect(chiffre.success && chiffre.data.npc_feelings).toBeUndefined();
  });

  it("refuse un PNJ inventé", () => {
    expect(soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", npc_feelings: [{ ...ressenti, npc_id: "autre" }] }).success).toBe(false);
  });

  it("l'outil le propose seulement quand un PNJ est présent", () => {
    expect(JSON.stringify(soloNarrationToolSchema(["npc-1"]))).toContain('"npc_feelings"');
    expect(JSON.stringify(soloNarrationToolSchema([]))).not.toContain('"npc_feelings"');
  });
});

describe("pc_deed — V3.2-166", () => {
  it("une nature de la liste, une gravité nommée, une victime présente", () => {
    const r = soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", pc_deed: { kind: "vol", gravity: "notable", victim_id: "npc-1" } });
    expect(r.success && r.data.pc_deed).toEqual({ kind: "vol", gravity: "notable", victim_id: "npc-1" });
  });

  it("une nature hors liste ou « légendaire » est ignorée ; une victime inventée refusée", () => {
    const hors = soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", pc_deed: { kind: "exploit" } });
    expect(hors.success && hors.data.pc_deed).toBeUndefined();
    const legende = soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", pc_deed: { kind: "sauvetage", gravity: "legendaire" } });
    expect(legende.success && legende.data.pc_deed).toBeUndefined();
    expect(soloNarrationSchema(["npc-1"]).safeParse({ narration: "x", pc_deed: { kind: "vol", victim_id: "autre" } }).success).toBe(false);
  });
});
