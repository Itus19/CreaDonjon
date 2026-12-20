import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { ResolvedEffect } from "@/src/core/rules/triggers";

/**
 * V4-116 — le monde répond aux sorts, en solo : la base est simulée (la scène,
 * la carte, les fiches des PNJ, l'état de concentration).
 */

vi.mock("server-only", () => ({}));

let scene: SceneState;
let concentration: string | null = "silent-image";
let ecrite: SceneState | null = null;
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => { ecrite = p.state; } }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: concentration ? { spell_key: concentration } : null }) }));
// V4-196 : les « Particularités du lieu » des pages (autre plan, cercle).
let particularites: Record<string, { other_plane: boolean; teleport_circle: boolean }> = {};
// V4-196 : la « Magie du lieu » que le MJ a posée sur une page.
let magies: Record<string, unknown> = {};
// V4-198 : les fiches allégées des PNJ.
let statblocks: Record<string, unknown> = {};
let lectures = 0;
// V4-198 : les pièces du wiki d'un lieu (bloc « Pièces »), d'où peut venir la voix de l'appât.
let pieces: Record<string, { visibility_level: string; rooms: { id: string; name: string; description: string }[] }[]> = {};
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => {
    if (type === "rooms") return ids.flatMap((id) => (pieces[id] ?? []).map((b) => ({ entity_id: id, visibility_level: b.visibility_level, data: { __v: 1, rooms: b.rooms } })));
    if (type === "statblock") return ids.filter((id) => statblocks[id]).map((id) => ({ entity_id: id, data: statblocks[id] }));
    if (type === "world_magic") {
      lectures++;
      return ids.filter((id) => magies[id]).map((id) => ({ entity_id: id, data: magies[id] }));
    }
    return type === "place_traits" ? ids.filter((id) => particularites[id]).map((id) => ({ entity_id: id, data: { __v: 1, ...particularites[id] } })) : [];
  },
  listBlocksOfTypeForWorld: async () => Object.entries(particularites).map(([id, d]) => ({ entity_id: id, data: { __v: 1, ...d } })),
}));
// V4-198 : la concentration des PNJ, sur leur dernière ligne de combat.
let concentrationsDesPnj: Record<string, string | null> = {};
vi.mock("@/src/server/repos/combats", () => ({
  listLatestCombatLinesForEntities: async (_s: unknown, p: { entityIds: string[] }) =>
    new Map(p.entityIds.filter((id) => id in concentrationsDesPnj).map((id) => [id, { hpCurrent: 1, hpMax: 1, conditions: [], concentration: concentrationsDesPnj[id] }])),
}));
let inventaire: { items: unknown[] } | null = null;
vi.mock("@/src/server/services/inventoryActions", () => ({ readInventorySnapshot: async () => inventaire }));
const NOMS: Record<string, string> = { garde: "Le garde", astral: "Plan astral", temple: "Temple d'Ostral" };
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: NOMS[id] ?? "La geôle", aliases: id === "astral" ? ["l'Astral"] : [] })) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({
  lireLaCarte: async () => ({
    map: {
      world: {
        sites: [
          { id: "s1", name: "Ostral", settlement: { biome: "temperate_deciduous_forest", zone: "capitale", wealth: "correcte" } },
          { id: "s2", name: "Gué-Salé", settlement: { biome: "temperate_deciduous_forest", zone: "bourg", wealth: "modeste" } },
          { id: "s3", name: "Givreval", settlement: { biome: "glacier", zone: "ville", wealth: "reputee", townFeatures: { temple: true } } },
        ],
        links: [
          { a: "s1", b: "s2", distanceKm: 20, kind: "road" },
          { a: "s2", b: "s3", distanceKm: 300, kind: "road" },
        ],
      },
      places: [],
    },
  }),
}));
vi.mock("@/src/server/services/voyage", () => ({ pageDeLaVille: async (_s: unknown, p: { siteId: string }) => `page-${p.siteId}` }));
let facettes: { entityId: string; facets: string[] }[] = [];
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  revealFacets: async (_s: unknown, p: { entityId: string; facets: string[] }) => {
    facettes.push(p);
    return { revealed: p.facets };
  },
}));
let faces: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max - 1, (faces.shift() ?? 1) - 1) } }));

const { apparenceDeLaPhrase, illusionsDeLObjetEnSolo, leMondeRepondEnSolo, mondeDuTour } = await import("./mondeRepondAuxSortsSolo");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "c", worldId: "w", callerId: "u", casterId: "pj", casterName: "Ysolde" };

beforeEach(() => {
  scene = emptyScene("geole");
  concentration = "silent-image";
  faces = [];
  particularites = {};
  magies = {};
  lectures = 0;
  concentrationsDesPnj = {};
  inventaire = null;
});

describe("V4-116 — le monde répond aux sorts, en solo", () => {
  it("lit l'apparence de l'illusion dans la phrase", () => {
    expect(apparenceDeLaPhrase("Je lance Image silencieuse : un mur de pierre ferme le couloir.", "Image silencieuse")).toBe("un mur de pierre ferme le couloir");
    expect(apparenceDeLaPhrase("Je lance Image silencieuse", "Image silencieuse")).toBe("une image immobile");
  });

  it("Déblocage ouvre la porte nommée de la scène ; un crochetage ensuite ne rencontre rien", async () => {
    const knock: ResolvedEffect = { action: "object_effect", who: "pj", op: "open", releases: ["lock", "bar", "stuck"], suppress_minutes: 10, noise_m: 90 };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Je lance Déblocage sur la porte", spell: { key: "knock", label: "Déblocage", durationRounds: null, concentration: false }, resolus: [knock] });
    expect(r.facts[0]).toContain("la porte se déverrouille");
    expect(r.facts[0]).toContain("90 m");
    const tour = await mondeDuTour(supabase, { scene, record: { detail: { world: r.monde } }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(Object.values(tour.scene.objetsDuMonde ?? {})[0]).toMatchObject({ nom: "porte", fermetures: [] });
  });

  it("Image silencieuse trompe le garde jusqu'à son test réussi ; le joueur trompé n'y lit jamais « illusion »", async () => {
    scene = { ...scene, activeCombatId: "combat", present: [{ entityId: "garde", zone: "near" }] };
    const image: ResolvedEffect = { action: "create_illusion", who: "pj", sense: "image", size_m: 4.5, dc: 15, see_through: true };
    const lance = await leMondeRepondEnSolo(supabase, { ...base, text: "Je lance Image silencieuse : un éboulis bouche le couloir", spell: { key: "silent-image", label: "Image silencieuse", durationRounds: 100, concentration: true }, resolus: [image] });
    faces = [10]; // le garde : d20 = 10, sans fiche (+0) : 10 contre DD 15, il y croit
    const tour = await mondeDuTour(supabase, { scene, record: { detail: { world: lance.monde } }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(tour.faits).toContain("Le garde examine un éboulis bouche le couloir : il ou elle y croit.");
    expect(tour.scene.illusions?.[0]?.percee).toEqual([]);
    // Le garde ne réexamine pas ; la concentration rompue efface l'image.
    concentration = null;
    const apres = await mondeDuTour(supabase, { scene: tour.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(apres.scene.illusions).toBeUndefined();
  });

  it("le personnage examine l'illusion d'un autre : trompé, rien d'étrange ; réussi, il la perce", async () => {
    scene = { ...scene, illusions: [{ id: "i", lanceurId: "mage", sortCle: "minor-illusion", sortNom: "Illusion mineure", apparence: "un petit coffre", sens: "image", tailleM: 1.5, dd: 13, locationId: "geole", piece: null, jusquA: 10_000_000, concentration: false, transparenteUneFoisPercee: false, percee: [], examinee: [] }] };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 20 });
    expect(vu.faits).toEqual(["On voit ici : un petit coffre."]);
    const rate = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "j'examine le coffre", jetDInvestigation: () => 12 });
    expect(rate.faits[0]).toBe("Le personnage examine un petit coffre et n'y trouve rien d'étrange.");
    const reussi = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "j'examine le coffre", jetDInvestigation: () => 13 });
    expect(reussi.faits[0]).toContain("une illusion, percée");
  });

  it("Téléportation vers une ville vue une fois : la table se tire, le groupe arrive sur place", async () => {
    faces = [90];
    const tp: ResolvedEffect = { action: "travel_far", who: "pj", to: "known_place", travelers: 9, familiarity: true };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Je lance Téléportation vers Ostral", spell: { key: "teleport", label: "Téléportation", durationRounds: null, concentration: false }, resolus: [tp] });
    expect(r.facts).toEqual(["Téléportation vers Ostral : familiarité « vu une fois ou décrit ».", "Téléportation : d100 90, sur place ; le personnage arrive à Ostral."]);
    expect(r.monde.lieu).toBe("page-s1");
  });

  it("Téléportation : un incident blesse de 3d10 de force, puis une déviation mène à la ville voisine", async () => {
    faces = [10, 3, 4, 5, 60, 6, 7, 3];
    const tp: ResolvedEffect = { action: "travel_far", who: "pj", to: "known_place", travelers: 9, familiarity: true };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Téléportation vers Ostral", spell: { key: "teleport", label: "Téléportation", durationRounds: null, concentration: false }, resolus: [tp] });
    expect(r.effects).toEqual([{ action: "deal_damage", who: "pj", amount: 12, damage_type: "force" }]);
    expect(r.monde.lieu).toBe("page-s2");
  });

  it("Mot de retour : le premier lancer désigne le sanctuaire, le suivant y ramène", async () => {
    const mot: ResolvedEffect = { action: "travel_far", who: "pj", to: "sanctuary", travelers: 6 };
    const spell = { key: "word-of-recall", label: "Mot de retour", durationRounds: null, concentration: false };
    const d = await leMondeRepondEnSolo(supabase, { ...base, text: "Mot de retour", spell, resolus: [mot] });
    expect(d.monde.sanctuaires).toEqual({ pj: { locationId: "geole", nom: "La geôle" } });
    scene = { ...emptyScene("ailleurs"), sanctuaires: d.monde.sanctuaires };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Mot de retour", spell, resolus: [mot] });
    expect(r.monde.lieu).toBe("geole");
  });
});

describe("V4-196 — familiarité suivie, plans, cercles, plantes", () => {
  const tp: ResolvedEffect = { action: "travel_far", who: "pj", to: "known_place", travelers: 9, familiarity: true };
  const teleport = { key: "teleport", label: "Téléportation", durationRounds: null, concentration: false };

  it("une semaine passée à Ostral : grande familiarité", async () => {
    scene = { ...scene, tempsEnVille: { s1: { minutes: 7 * 24 * 60, sejours: 1 } } };
    faces = [90];
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Téléportation vers Ostral", spell: teleport, resolus: [tp] });
    expect(r.facts[0]).toBe("Téléportation vers Ostral : familiarité « grande familiarité ».");
  });

  it("un objet acheté à Ostral il y a moins de six mois : objet lié, sans d100 d'incident", async () => {
    inventaire = { items: [{ id: "livre", qty: 1, label: "Livre de comptes", taken_from: { location_id: "page-s1", site_id: "s1", day: 1 } }] };
    faces = [1];
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Téléportation vers Ostral", spell: teleport, resolus: [tp] });
    expect(r.facts[0]).toBe("Téléportation vers Ostral : familiarité « objet lié » (Livre de comptes, pris là-bas).");
    expect(r.monde.lieu).toBe("page-s1");
    expect(r.effects).toEqual([]);
  });

  it("Changement de plan : vers la page qui a la pastille « Autre plan », nommée par un alias ; sans plan décrit, rien ne bouge", async () => {
    const plan: ResolvedEffect = { action: "travel_far", who: "pj", to: "plane", travelers: 9 };
    const spell = { key: "plane-shift", label: "Changement de plan", durationRounds: null, concentration: false };
    const rien = await leMondeRepondEnSolo(supabase, { ...base, text: "Changement de plan vers l'Astral", spell, resolus: [plan] });
    expect(rien.monde.lieu).toBeUndefined();
    expect(rien.facts[0]).toContain("aucun autre plan");
    particularites = { astral: { other_plane: true, teleport_circle: false } };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Changement de plan vers l'Astral", spell, resolus: [plan] });
    expect(r.monde.lieu).toBe("astral");
    // Depuis le plan astral, la Téléportation vers une ville de la carte ne part pas (« du même plan »).
    scene = emptyScene("astral");
    const t = await leMondeRepondEnSolo(supabase, { ...base, text: "Téléportation vers Ostral", spell: teleport, resolus: [tp] });
    expect(t.monde.lieu).toBeUndefined();
    // Changement de plan vers une ville de la carte ramène sur le plan de la carte.
    const retour = await leMondeRepondEnSolo(supabase, { ...base, text: "Changement de plan vers Ostral", spell, resolus: [plan] });
    expect(retour.monde.lieu).toBe("page-s1");
  });

  it("Cercle de téléportation : la première fois, le moteur donne les deux villes à cercle les plus proches ; le portail mène à celle que nomme la phrase", async () => {
    const cercle: ResolvedEffect = { action: "travel_far", who: "pj", to: "circle", travelers: 20 };
    const spell = { key: "teleportation-circle", label: "Cercle de téléportation", durationRounds: 1, concentration: false };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Cercle de téléportation vers Givreval", spell, resolus: [cercle] });
    expect(r.facts[0]).toBe("Cercle de téléportation : le personnage connaît la séquence de runes des cercles permanents de Givreval et d'Ostral.");
    expect(r.monde.lieu).toBe("page-s3");
    expect(r.monde.cerclesConnus?.pj?.map((c) => c.siteId)).toEqual(["s3", "s1"]);
  });

  it("étudier le cercle d'un temple marqué apprend sa séquence", async () => {
    scene = emptyScene("temple");
    particularites = { temple: { other_plane: false, teleport_circle: true } };
    const tour = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je mémorise la séquence de runes du cercle", jetDInvestigation: () => 1 });
    expect(tour.faits[0]).toBe("Le personnage étudie le cercle permanent de Temple d'Ostral une minute et en grave la séquence de runes.");
    expect(tour.scene.cerclesConnus?.pj).toEqual([{ locationId: "temple", nom: "Temple d'Ostral" }]);
  });

  it("Voie végétale : vers une ville déjà vue qui a de grands arbres ; jamais vue ou sur la glace, le lien ne s'ouvre pas", async () => {
    const plante: ResolvedEffect = { action: "travel_far", who: "pj", to: "plant", travelers: 20 };
    const spell = { key: "transport-via-plants", label: "Voie végétale", durationRounds: 10, concentration: false };
    const jamais = await leMondeRepondEnSolo(supabase, { ...base, text: "Voie végétale vers Ostral", spell, resolus: [plante] });
    expect(jamais.monde.lieu).toBeUndefined();
    scene = { ...scene, tempsEnVille: { s1: { minutes: 30, sejours: 1 }, s3: { minutes: 30, sejours: 1 } } };
    const ok = await leMondeRepondEnSolo(supabase, { ...base, text: "Voie végétale vers Ostral", spell, resolus: [plante] });
    expect(ok.monde.lieu).toBe("page-s1");
    const glace = await leMondeRepondEnSolo(supabase, { ...base, text: "Voie végétale vers Givreval", spell, resolus: [plante] });
    expect(glace.monde.lieu).toBeUndefined();
    expect(glace.facts[0]).toContain("rien d'assez grand");
  });
});

describe("V4-196 — les illusions d'un objet, en solo", () => {
  it("Tarot fantasmagorique : chaque lame entre dans la scène, jusqu'à dissipation, et se perce comme une autre", async () => {
    ecrite = null;
    const lame = (appearance: string): ResolvedEffect => ({ action: "create_illusion", who: "pj", sense: "image", size_m: 3, dc: 15, appearance, until_dispelled: true });
    const p = { campaignId: "c", casterId: "pj", casterName: "Brann", label: "Tarot fantasmagorique", ruleKey: "deck-of-illusions", callerId: "u" };
    expect(await illusionsDeLObjetEnSolo(supabase, { ...p, resolus: [lame("un troll")] })).toEqual(["Tarot fantasmagorique : apparaît un troll (DD 15 pour la percer, jusqu'à dissipation)."]);
    scene = ecrite!;
    const deux = await illusionsDeLObjetEnSolo(supabase, { ...p, resolus: [lame("le double de la personne qui a tiré la lame")] });
    expect(deux[0]).toContain("le double de Brann");
    expect(ecrite!.illusions?.map((i) => i.apparence)).toEqual(["un troll", "le double de Brann"]);
    expect(await illusionsDeLObjetEnSolo(supabase, { ...p, resolus: [{ action: "narrate_hint", text: "x" }] })).toEqual([]);
    const touche = await mondeDuTour(supabase, { scene: ecrite!, record: { detail: {} }, campaignId: "c", pcId: "garde", text: "je touche le troll", jetDInvestigation: () => 1 });
    expect(touche.scene.illusions?.[0]?.percee).toEqual(["garde"]);
  });
});

describe("V4-196 — la mimique du bloc « Magie du lieu », en solo", () => {
  it("la scène reprend la magie du lieu une fois ; toucher la mimique la révèle et l'englue", async () => {
    const { jouerSurLaMagieDuLieu } = await import("@/src/core/rules/magieDuLieu");
    const { DEFAULT_WORLD_MAGIC_BLOCK_DATA } = await import("@/src/core/schemas/blocks/worldMagic");
    const r = jouerSurLaMagieDuLieu(DEFAULT_WORLD_MAGIC_BLOCK_DATA, "geole", { kind: "mimique_poser", apparence: "un coffre cerclé de fer", piece: null, id: "m" });
    if ("erreur" in r) throw new Error(r.erreur);
    magies = { geole: r.data };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 1 });
    expect(vu.scene.magieLue).toEqual(["geole"]);
    expect(vu.faits).toEqual(["On voit ici : un coffre cerclé de fer."]);
    expect(vu.mimique).toBeUndefined();
    const touche = await mondeDuTour(supabase, { scene: vu.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je touche le coffre", jetDInvestigation: () => 1 });
    expect(lectures).toBe(1);
    expect(touche.mimique).toEqual({ apparence: "un coffre cerclé de fer" });
    expect(touche.scene.illusions).toBeUndefined();
    expect(touche.faits[0]).toContain("c'est une mimique");
    expect(touche.faits[0]).toContain("évasion DD 13");
  });
});

describe("V4-196 — la mimique que le moteur cache seul, en solo", () => {
  it("dans une crypte tirée, une mimique attend ; le tirage ne se refait pas, et la toucher l'englue", async () => {
    const { mimiqueTiree } = await import("@/src/core/rules/magieDuLieu");
    const id = Array.from({ length: 200 }, (_, k) => `crypte${k}`).find((x) => mimiqueTiree({ locationId: x, lieuNom: "La crypte", piece: null }).apparence)!;
    const apparence = mimiqueTiree({ locationId: id, lieuNom: "La crypte", piece: null }).apparence!;
    NOMS[id] = "La crypte";
    scene = emptyScene(id);
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 1 });
    expect(vu.faits).toEqual([`On voit ici : ${apparence}.`]);
    expect(vu.scene.mimiquesTirees).toHaveLength(1);
    const touche = await mondeDuTour(supabase, { scene: vu.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: `je touche ${apparence.split(" ").slice(0, 2).join(" ")}`, jetDInvestigation: () => 1 });
    expect(touche.mimique).toEqual({ apparence });
    const apres = await mondeDuTour(supabase, { scene: touche.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 1 });
    expect(apres.scene.illusions).toBeUndefined();
    delete NOMS[id];
  });
});

describe("V4-198 — l'image d'un PNJ tombe avec sa concentration", () => {
  it("tenue tant que sa ligne de combat se concentre sur ce sort ; rompue, elle disparaît", async () => {
    const { illusionDeCachette } = await import("@/src/core/rules/illusionsDePnj");
    const { incantationDuPnj } = await import("@/src/core/rules/npcSpells");
    const { minutesAbsolues } = await import("@/src/core/rules/objetDuMonde");
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 1/Day Each: Silent Image" }])!;
    const { illusion } = illusionDeCachette({ incantation, utilises: {}, lanceurId: "mage", lanceurNom: "Le mage", locationId: "geole", piece: null, maintenant: minutesAbsolues(emptyScene("geole").time), id: "c", peutSeConcentrer: true })!;
    scene = { ...emptyScene("geole"), activeCombatId: "k", illusions: [illusion], magieLue: ["geole"], concentrationsPnj: { mage: { sort: "Image silencieuse", combatId: "k" } } };
    concentrationsDesPnj = { mage: "Image silencieuse" };
    const tient = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(tient.faits).toContain("On voit ici : une pile de caisses.");
    concentrationsDesPnj = { mage: null };
    const tombe = await mondeDuTour(supabase, { scene: tient.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(tombe.scene.illusions).toBeUndefined();
  });
});

describe("V4-198 — hors combat, un PNJ hostile mure la sortie", () => {
  it("faute d'image, avec Illusion mineure, il attire le personnage d'un bruit trompeur, sans concentration", async () => {
    statblocks = { mage: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, traits: [], actions: [{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Minor Illusion" }], reactions: [], legendary_actions: [] } };
    scene = { ...emptyScene("geole"), magieLue: ["geole"], present: [{ entityId: "mage", zone: "near", disposition: "hostile" }] };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(vu.faits).toContain("On entend ici : une voix qui appelle à l'aide, un peu plus loin.");
    expect(vu.scene.illusions).toEqual([expect.objectContaining({ lanceurId: "mage", sortCle: "minor-illusion", concentration: false })]);
    expect(vu.scene.concentrationsPnj).toBeUndefined();
    expect(vu.scene.usagesPnj).toBeUndefined();
    // Le personnage suit la voix : elle se tait, la mage l'attend (le combat s'ouvre une fois la scène écrite).
    const suivie = await mondeDuTour(supabase, { scene: vu.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "Je suis la voix", jetDInvestigation: () => 1 });
    expect(suivie.appat).toEqual({ lanceurId: "mage", complices: [], dejoue: false });
    expect(suivie.faits).toContain("Le personnage suit la voix qui appelait à l'aide ; elle se tait.");
    expect(suivie.scene.illusions).toBeUndefined();
    statblocks = {};
  });

  it("la voix vient d'une pièce voisine du wiki (jamais la pièce secrète) : il s'y glisse, la suivre y emmène le personnage", async () => {
    statblocks = { mage: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, traits: [], actions: [{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Minor Illusion" }], reactions: [], legendary_actions: [] } };
    pieces = { geole: [{ visibility_level: "public", rooms: [{ id: "cellier", name: "Cellier", description: "Des tonneaux." }] }, { visibility_level: "gm", rooms: [{ id: "cache", name: "Cache secrète", description: "" }] }] };
    scene = { ...emptyScene("geole"), magieLue: ["geole"], present: [{ entityId: "pj", zone: "near" }, { entityId: "mage", zone: "near", disposition: "hostile" }, { entityId: "brute", zone: "near", disposition: "hostile" }, { entityId: "aubergiste", zone: "near", disposition: "neutre" }] };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(vu.faits).toContain("On entend ici : une voix qui appelle à l'aide, depuis la pièce voisine « Cellier ».");
    expect(vu.scene.present.find((x) => x.entityId === "mage")?.room).toBe("Cellier");
    // La brute hostile le suit ; l'aubergiste reste.
    expect(vu.scene.present.find((x) => x.entityId === "brute")?.room).toBe("Cellier");
    expect(vu.scene.present.find((x) => x.entityId === "aubergiste")?.room).toBeUndefined();
    const suivie = await mondeDuTour(supabase, { scene: vu.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "Je vais voir d'où vient cet appel", jetDInvestigation: () => 1 });
    expect(suivie.faits).toContain("Le personnage suit la voix qui appelait à l'aide jusqu'à « Cellier » ; elle se tait.");
    expect(suivie.scene.room).toEqual({ locationId: "geole", name: "Cellier", description: "Des tonneaux.", anchored: true });
    expect(suivie.scene.present.find((x) => x.entityId === "pj")?.room).toBe("Cellier");
    expect(suivie.appat).toEqual({ lanceurId: "mage", complices: ["brute"], dejoue: false });
    // L'ayant percé, il y va quand même : il entre prêt, c'est lui qui les prend de court.
    const percee = { ...vu.scene, illusions: vu.scene.illusions!.map((i) => ({ ...i, percee: ["pj"] })) };
    const dejoue = await mondeDuTour(supabase, { scene: percee, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "Je vais voir d'où vient cet appel", jetDInvestigation: () => 1 });
    expect(dejoue.faits).toContain("Le personnage, qui sait la voix fausse, entre prêt dans « Cellier ».");
    expect(dejoue.appat).toEqual({ lanceurId: "mage", complices: ["brute"], dejoue: true });
    statblocks = {};
    pieces = {};
  });

  it("avec Image majeure et une pièce voisine : une silhouette blessée l'appelle, sa concentration suivie ; sans pièce voisine, le mur", async () => {
    statblocks = { mage: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, traits: [], actions: [{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 1/Day Each: Major Image" }], reactions: [], legendary_actions: [] } };
    pieces = { geole: [{ visibility_level: "public", rooms: [{ id: "cellier", name: "Cellier", description: "" }] }] };
    scene = { ...emptyScene("geole"), magieLue: ["geole"], present: [{ entityId: "pj", zone: "near" }, { entityId: "mage", zone: "near", disposition: "hostile" }] };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(vu.faits.join(" ")).toContain("une silhouette blessée qui appelle à l'aide, au fond de la pièce voisine « Cellier »");
    expect(vu.scene.concentrationsPnj).toEqual({ mage: { sort: "Image majeure" } });
    expect(vu.scene.present.find((x) => x.entityId === "mage")?.room).toBe("Cellier");
    const suivie = await mondeDuTour(supabase, { scene: vu.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je cours vers la voix", jetDInvestigation: () => 1 });
    expect(suivie.appat).toEqual({ lanceurId: "mage", complices: [], dejoue: false });
    expect(suivie.scene.concentrationsPnj).toBeUndefined();
    pieces = {};
    const sansVoisine = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(sansVoisine.faits).toContain("On voit ici : un mur de pierre qui ferme la sortie.");
    statblocks = {};
  });

  it("une fois par PNJ et par pièce ; sa concentration suivie par la scène tient l'image", async () => {
    statblocks = { mage: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, traits: [], actions: [{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 1/Day Each: Silent Image" }], reactions: [], legendary_actions: [] } };
    scene = { ...emptyScene("geole"), magieLue: ["geole"], present: [{ entityId: "mage", zone: "near", disposition: "hostile" }] };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(vu.faits).toContain("On voit ici : un mur de pierre qui ferme la sortie.");
    expect(vu.scene.concentrationsPnj).toEqual({ mage: { sort: "Image silencieuse" } });
    const encore = await mondeDuTour(supabase, { scene: vu.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(encore.scene.illusions).toHaveLength(1);
    const rompue = await mondeDuTour(supabase, { scene: { ...encore.scene, concentrationsPnj: undefined }, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(rompue.scene.illusions).toBeUndefined();
    expect(rompue.scene.mimiquesTirees?.some((k) => k.startsWith("piege:"))).toBe(true);
    // Son Image silencieuse 1/jour est dépensée jusqu'à son repos long : dans une autre pièce, plus de mur.
    expect(vu.scene.usagesPnj).toEqual({ mage: { retour: (await import("@/src/core/rules/reposDuPnj")).retourDesUsages((await import("@/src/core/rules/objetDuMonde")).minutesAbsolues(vu.scene.time), null), cles: { "spell:silent-image": 1 } } });
    const ailleurs = await mondeDuTour(supabase, { scene: { ...rompue.scene, room: { locationId: "geole", name: "Cellier", description: "", anchored: false }, present: [{ entityId: "mage", zone: "near", disposition: "hostile", room: "Cellier" }] }, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(ailleurs.scene.illusions).toBeUndefined();
    statblocks = {};
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));

describe("V4-184 — les déguisements percés par les passifs, en solo", () => {
  it("la Perception passive perce la mimique du lieu sans qu'on la touche", async () => {
    const { jouerSurLaMagieDuLieu } = await import("@/src/core/rules/magieDuLieu");
    const { DEFAULT_WORLD_MAGIC_BLOCK_DATA } = await import("@/src/core/schemas/blocks/worldMagic");
    const r = jouerSurLaMagieDuLieu(DEFAULT_WORLD_MAGIC_BLOCK_DATA, "geole", { kind: "mimique_poser", apparence: "un coffre cerclé de fer", piece: null, id: "m" });
    if ("erreur" in r) throw new Error(r.erreur);
    magies = { geole: r.data };
    const trompe = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 1, passives: { perception: 14, insight: 10, callerId: "u" } });
    expect(trompe.faits.join(" ")).not.toContain("mimique");
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 1, passives: { perception: 15, insight: 10, callerId: "u" } });
    expect(vu.faits).toContain("Sans chercher, le personnage remarque que un coffre cerclé de fer n'est pas ce qu'il paraît : c'est une mimique, qui attend qu'on la touche.");
    expect(vu.scene.illusions?.[0]?.percee).toEqual(["pj"]);
  });

  it("l'Intuition passive perce un métamorphe de la pièce (DD 10 + Tromperie), une fois", async () => {
    facettes = [];
    statblocks = {
      garde: { __v: 1, size: "Medium", creature_type: "Fiend", ac: { value: 15 }, hp: { value: 71 }, speed: "30 ft.", abilities: { str: 8, dex: 17, con: 13, int: 15, wis: 12, cha: 20 }, skills: { Deception: 9 }, traits: [], actions: [{ name: "Shape-Shift", text: "The succubus shape-shifts into a Medium or Small Humanoid, or it returns to its true form." }], reactions: [], legendary_actions: [] },
    };
    const ici: SceneState = { ...scene, present: [...scene.present, { entityId: "garde", zone: "near" }] };
    const rate = await mondeDuTour(supabase, { scene: ici, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1, passives: { perception: 10, insight: 18, callerId: "u" } });
    expect(rate.faits.join(" ")).not.toContain("forme d'emprunt");
    expect(facettes).toEqual([]);
    const perce = await mondeDuTour(supabase, { scene: ici, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1, passives: { perception: 10, insight: 19, callerId: "u" } });
    expect(perce.faits).toContain("Sans chercher, le personnage sent que Le garde n'est pas ce qu'il paraît : un fiélon sous une forme d'emprunt.");
    expect(facettes).toEqual([{ entityId: "garde", facets: ["nature"], userId: "u", campaignId: "c" }]);
    const encore = await mondeDuTour(supabase, { scene: perce.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1, passives: { perception: 10, insight: 19, callerId: "u" } });
    expect(encore.faits.join(" ")).not.toContain("forme d'emprunt");
  });
});
