import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { mondeBrutDesBlocs } from "@/src/core/worldgen/rangementDuMonde";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { Room } from "@/src/core/schemas/blocks/rooms";
import { BUDGET_SRD, lieux, profond, resume } from "@/src/core/worldgen/history/donjons/essai";
import { enigmeDuNiveau } from "@/src/core/worldgen/history/donjons/enigmes";
import { niveauDe, type Niveau } from "@/src/core/worldgen/history/donjons/niveau";
import { profondeurDe } from "@/src/core/worldgen/history/donjons/profondeur";
import { niveauVivant } from "@/src/core/worldgen/history/donjons/vie";
import { piecesDuNiveau } from "@/src/i18n/donjonsFr";
import { clesDeLEnigme } from "@/src/i18n/enigmesFr";

/** V4-359 — la base en mémoire : un monde profond, un lieu à plusieurs niveaux, et la scène de la partie. */
type Bloc = { id: string; entity_id: string; block_type: string; version: number; display: object; visibility_level: string; visibility_scope_id: null; display_order: number; data: unknown };
const base = {
  blocs: [] as Bloc[],
  scene: null as SceneState | null,
  pages: 0,
  noms: new Map<string, string>(),
  liens: [] as { sourceEntityId: string; targetEntityId: string }[],
  sac: [] as InventoryItem[],
  recu: [] as { kind: string; coin?: string; amount?: number; item?: { label?: string } }[],
  donne: [] as unknown[],
  combats: [] as string[][],
  pieges: 0,
  lectures: 0,
  fiches: true,
};

/** Le résumé du petit monde n'a presque que des lazarets : le lieu essayé prend leur place. */
const choisi = vi.hoisted(() => ({ lieux: null as unknown[] | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/core/worldgen/history/pagesDesLieux", async (original) => {
  const vrai = await original<typeof import("@/src/core/worldgen/history/pagesDesLieux")>();
  return { ...vrai, lieuxDuResume: (r: Parameters<typeof vrai.lieuxDuResume>[0]) => choisi.lieux ?? vrai.lieuxDuResume(r) };
});
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => base.blocs.filter((b) => ids.includes(b.entity_id) && b.block_type === type),
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => structuredClone(base.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type))),
}));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, items: { entityId: string; blockType: string; data: unknown; visibilityLevel: string; displayOrder: number }[]) => {
    for (const i of items) base.blocs.push({ id: `b-${base.blocs.length}`, entity_id: i.entityId, block_type: i.blockType, version: 1, display: {}, visibility_level: i.visibilityLevel, visibility_scope_id: null, display_order: i.displayOrder, data: structuredClone(i.data) });
  },
  insertImportedRelations: async (_s: unknown, r: typeof base.liens) => void base.liens.push(...r),
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => structuredClone(base.scene),
  // Comme en base : ce que le schéma ne connaît pas se perd.
  putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = zSceneState.parse(structuredClone(p.state)) as SceneState),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: base.noms.get(id) ?? id })) }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldById: async () => ({ id: "w", slug: "w" }) }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; data: unknown; expectedVersion: number }) => {
    const b = base.blocs.find((x) => x.id === p.id)!;
    if (b.version !== p.expectedVersion) return { ok: false, reason: "conflict" };
    b.data = structuredClone(p.data);
    b.version++;
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ rulesetId: "r", worldId: "w" }) }));
vi.mock("@/src/server/services/carteDuMonde", () => ({
  retenirSurLaCarte: async (_s: unknown, p: { deja: (m: GeneratedWorldBlockData) => boolean; changer: (m: GeneratedWorldBlockData) => GeneratedWorldBlockData }) => {
    const carte = base.blocs.find((b) => b.id === "carte")!;
    if (!p.deja(carte.data as GeneratedWorldBlockData)) carte.data = p.changer(carte.data as GeneratedWorldBlockData);
    return true;
  },
}));
vi.mock("@/src/server/services/checkClues", () => ({ totalDuTest: (d: { intent: { action_id: string }; check: { total: number } }, c: string) => (d.intent.action_id === c ? d.check.total : null) }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/services/embuscade", () => ({
  faireSurgirLaRencontre: async (_s: unknown, p: { composees: { label: string }[]; attaque: boolean }) => {
    const creatures = p.composees.map((c) => {
      const id = `page-${++base.pages}`;
      base.noms.set(id, c.label);
      return id;
    });
    base.scene = { ...base.scene!, present: [...base.scene!.present, ...creatures.map((entityId) => ({ entityId, zone: "near" as const }))], activeCombatId: p.attaque ? "combat" : null };
    if (p.attaque) base.combats.push(creatures);
    return { faits: ["Surgissent."], creatures, noms: p.composees.map((c) => c.label), combat: p.attaque };
  },
  ouvrirLeCombat: async (_s: unknown, p: { creatures: string[] }) => {
    base.combats.push(p.creatures);
    base.scene = { ...base.scene!, activeCombatId: "combat" };
    return { faits: ["Le combat commence."], combat: true };
  },
}));
vi.mock("@/src/server/services/encounters", () => ({ getEncounterBudgetTableForRuleset: async () => ({ rows: BUDGET_SRD }) }));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) =>
    p.items.map((i) => {
      const id = `page-${++base.pages}`;
      base.noms.set(id, i.name);
      return { id, name: i.name };
    }),
}));
vi.mock("@/src/server/services/etudes", () => ({ litIci: () => () => true }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ nameInventoryItems: async (_s: unknown, p: { items: { id: string; label?: string }[] }) => p.items.map((i) => ({ id: i.id, name: i.label ?? i.id })) }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  applyTrade: async (_s: unknown, p: { trade: { give: unknown[]; receive: typeof base.recu } }) => {
    base.donne.push(...p.trade.give);
    base.recu.push(...p.trade.receive);
    for (const r of p.trade.receive) if (r.item?.label) base.sac.push({ id: `s-${base.sac.length}`, qty: 1, label: r.item.label } as InventoryItem);
    return { block: {} };
  },
}));
vi.mock("@/src/server/services/lieuxAlentour", () => ({
  lireLaCarte: async () => (base.lectures++, { map: mondeBrutDesBlocs(structuredClone(base.blocs.filter((b) => b.id === "carte"))), timelineId: "frise" }),
}));
const ordinaire = vi.fn(async () => ({ faits: ["comme avant"], creatures: [], noms: [], combat: false }));
vi.mock("@/src/server/services/lieuxAventure", () => ({
  RIEN: { faits: [], creatures: [], noms: [], combat: false },
  bloc: (p: { entityId: string; type: string; data: unknown; ordre: number; visibilite: string }) => ({ entityId: p.entityId, blockType: p.type, data: p.data, displayOrder: p.ordre, visibilityLevel: p.visibilite }),
  estUnLieu: (blocs: { block_type: string }[]) => blocs.some((b) => b.block_type === "infobox"),
  pageConnue: (map: GeneratedWorldBlockData, l: { id: string }) => map.placePages?.find((x) => x.placeId === l.id)?.entity.id ?? null,
  entrerDansLeLieu: ordinaire,
}));
vi.mock("@/src/server/services/menaces", () => ({
  lireLesMenaces: async () => [],
  fichesDeLaPartie: async () => (base.fiches ? ["undead", "monstrosity", "beast", "ooze", "construct", "fiend", "dragon"].map((type) => ({ key: type, name: type, challengeRating: 0.25, xp: 50, type, intelligence: 3 })) : []),
}));
vi.mock("@/src/server/services/narrationScene", () => ({
  quiSuitLePersonnage: (_s: unknown, id: string) => new Set([id]),
  moveSceneAfterNarration: async (_s: unknown, p: { locationId: string; playerEntityId: string }) => {
    base.scene = { ...base.scene!, locationId: p.locationId, room: null, present: [{ entityId: p.playerEntityId, zone: "near" }] };
    return true;
  },
}));
vi.mock("@/src/server/services/pagesDesRecits", () => ({ preuveDuLieu: async () => [] }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/pieges", () => ({ frapperAvecLePiege: async () => (base.pieges++, ["Le piège frappe."]) }));
vi.mock("@/src/server/services/worlds", async () => ({ getCalendar: async () => (await import("@/src/core/calendar/startDate")).startCalendar("gregorian", { mode: "exact", month: 1, day: 1 }, 1200, 1) }));
vi.mock("@/src/server/services/rules", () => ({ listRuleEntryBlocksByKeys: async (_s: unknown, _w: string, cles: string[]) => Object.fromEntries(cles.map((k) => [k, [{ blockType: "gear", data: { cost: { value: 5, unit: "gp" } } }]])) }));

const { apresLeCombatDuDonjon, arriverDansUnLieu, tourDansLeDonjon } = await import("./donjon");
const { lireLeDonjon } = await import("./vueDuDonjon");
const supabase = {} as SupabaseClient<Database>;

const monde = { ...profond, enigmes: "nombreuses" as const };
const deux = lieux.filter((l) => profondeurDe(l, monde, resume) > 1);
type Lieu = (typeof lieux)[number];
const ici = { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr" as const, pcLevel: 3, perceptionPassive: 12, saitLire: () => true };
const tour = (text: string, detail: unknown = {}) => tourDansLeDonjon(supabase, { ...ici, text, detail, ctx: { inventoryData: { items: base.sac } } as never });
const jet = (action_id: string, total: number, verdict: "success" | "fail" = "success") => ({ intent: { kind: "skill_check", action_id }, check: { total, dc: 10, verdict } });
const pieces = (page: string): Room[] => (base.blocs.find((b) => b.entity_id === page && b.block_type === "rooms")?.data as { rooms: Room[] } | undefined)?.rooms ?? [];
const finir = async (morts: string[], gagne = true): Promise<string[]> => {
  const presents = new Set(base.combats.at(-1)!);
  base.scene = { ...base.scene!, activeCombatId: null, present: base.scene!.present.filter((x) => !morts.includes(x.entityId)) };
  return apresLeCombatDuDonjon(supabase, { campaignId: "c", callerId: "u", gagne, presents, morts: new Set(morts) });
};
/** Joue un pas ; si l'on tombe sur quelqu'un, le combat se gagne, et le pas se rejoue. */
const passer = async (text: string): Promise<string[]> => {
  const r = await tour(text);
  if (!r?.combat) return r?.faits ?? [];
  await finir(base.combats.at(-1)!);
  return r.faits;
};
const poser = (l: Lieu, world: object = monde, history: object = resume) => {
  choisi.lieux = [l];
  base.blocs = [
    { id: "carte", entity_id: "frise", block_type: "generated_world", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0, data: { __v: 1, world, places: [], factions: [], history, placePages: [{ placeId: l.id, entity: { kind: "entity", id: "lieu" } }] } },
    { id: "infobox", entity_id: "lieu", block_type: "infobox", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0, data: {} },
  ];
};

const niveau = (l: Lieu, rang: number): Niveau => niveauDe(l, rang, { world: monde, resume })!;
const noms = (n: Niveau) => piecesDuNiveau(n).map((r) => r.name);
const salle = () => base.scene!.room?.name ?? null;
const arriver = async () => {
  const r = await arriverDansUnLieu(supabase, { ...ici, locationId: "lieu" });
  if (r.combat) await finir(base.combats.at(-1)!);
  return r;
};
/** Le chemin des salles ouvertes de l'entrée jusqu'à `but`, sans rien fouiller. */
function route(n: Niveau, but: number): number[] | null {
  const venu = new Map<number, number>([[0, 0]]);
  for (const k of venu.keys()) for (const l of n.liens) if (l.acces === "open" && l.salles.includes(k)) {
    const j = l.salles[0] === k ? l.salles[1] : l.salles[0];
    if (!venu.has(j)) venu.set(j, k);
  }
  if (!venu.has(but)) return null;
  const r: number[] = [];
  for (let k = but; k !== 0; k = venu.get(k)!) r.unshift(k);
  return r;
}
/** Marche salle par salle ; un combat gagné arrête le pas dans la salle même. */
const aller = async (n: Niveau, but: number) => {
  for (const k of route(n, but)!) if (salle() !== noms(n)[k]) await passer(`Je vais dans ${noms(n)[k]!.toLowerCase()}`);
  expect(salle()).toBe(noms(n)[but]);
};
/** Un lieu dont la descente du premier niveau s'atteint sans rien ouvrir ni fouiller. */
const facile = deux.find((l) => {
  const n = niveau(l, 1);
  return n.descentes.some((d) => d.acces === "open" && d.salle !== 0 && route(n, d.salle));
})!;

beforeEach(() => {
  Object.assign(base, { scene: emptyScene("lieu", { day: 10, hour: 9, minute: 0 }), pages: 0, noms: new Map(), liens: [], sac: [], recu: [], donne: [], combats: [], pieges: 0, lectures: 0, fiches: false });
  base.scene = { ...base.scene!, present: [{ entityId: "pj", zone: "near" }] };
  ordinaire.mockClear();
  poser(facile);
});

describe("sans profondeur, rien ne change (V4-359)", () => {
  it("un lieu d'un seul niveau s'ouvre comme avant, et la scène n'en garde rien", async () => {
    poser(facile, { ...monde, profondeur: undefined });
    expect((await arriver()).faits).toEqual(["comme avant"]);
    expect(base.scene!.niveau).toBeUndefined();
    expect(base.scene!.donjons).toBeUndefined();
    expect(base.blocs).toHaveLength(2);
    base.lectures = 0;
    expect(await tour("Je descends")).toBeNull();
    expect(base.lectures).toBe(0);
  });

  it("une page ordinaire ne lit pas la carte", async () => {
    await arriverDansUnLieu(supabase, { ...ici, locationId: "auberge" });
    expect(base.lectures).toBe(0);
    expect(ordinaire).not.toHaveBeenCalled();
  });
});

describe("marcher, descendre, remonter (V4-359)", () => {
  it("on arrive dans l'entrée, et la page n'a que les salles où l'on est entré", async () => {
    const n = niveau(facile, 1);
    await arriver();
    expect(salle()).toBe(noms(n)[0]);
    expect(pieces("lieu").map((r) => r.id)).toEqual([n.salles[0]!.id]);
    const descente = n.descentes.find((d) => d.acces === "open" && route(n, d.salle))!;
    await aller(n, descente.salle);
    expect(new Set(pieces("lieu").map((r) => r.name))).toEqual(new Set([0, ...route(n, descente.salle)!].map((k) => noms(n)[k])));
    // Ce qui est réservé au MJ le reste.
    expect(base.blocs.filter((b) => ["inventory", "traps"].includes(b.block_type)).every((b) => b.visibility_level === "gm")).toBe(true);
  });

  it("descendre fait naître le niveau d'en dessous, relié ; on remonte par le même escalier, et tout est resté comme on l'a laissé", async () => {
    const n = niveau(facile, 1);
    await arriver();
    const descente = n.descentes.find((d) => d.acces === "open" && route(n, d.salle))!;
    await aller(n, descente.salle);
    const avant = structuredClone(base.scene!.donjons![facile.id]![1]!);
    const r = await tour("Je descends");
    expect(r!.bouge).toBe(true);
    expect(base.scene!.niveau!.rang).toBe(2);
    const page = base.scene!.locationId;
    expect(base.liens).toEqual([expect.objectContaining({ sourceEntityId: page, targetEntityId: "lieu" })]);
    expect(pieces(page)).toHaveLength(1);
    expect(salle()).toBe(noms(niveau(facile, 2))[0]);

    await tour("Je remonte");
    expect(base.scene!.locationId).toBe("lieu");
    expect(salle()).toBe(noms(n)[descente.salle]);
    expect(base.scene!.donjons![facile.id]![1]).toEqual(avant);
    // Redescendre ne refait pas la page.
    const pages = base.pages;
    await tour("Je redescends");
    expect(base.scene!.locationId).toBe(page);
    expect(base.pages).toBe(pages);
    expect(pieces(page)).toHaveLength(1);
  });

  it("du premier niveau, on ressort ; devant l'entrée, « j'avance » y ramène", async () => {
    await arriver();
    expect((await tour("Je sors du lieu"))!.faits).toContain("Le personnage ressort du lieu.");
    expect(salle()).toBeNull();
    await tour("J'avance");
    expect(salle()).toBe(noms(niveau(facile, 1))[0]);
  });

  it("une phrase qui ne touche pas le niveau ne lit rien", async () => {
    await arriver();
    base.lectures = 0;
    expect(await tour("Je bois une gorgée d'eau")).toBeNull();
    expect(base.lectures).toBe(0);
  });

  it("une partie d'avant garde les salles qu'elle connaissait, et ne se bat pas deux fois", async () => {
    base.fiches = true;
    const n = niveau(facile, 1);
    const connues = piecesDuNiveau(n).filter((_, k) => n.salles[k]!.piece);
    base.blocs.push({ id: "avant", entity_id: "lieu", block_type: "rooms", version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, display_order: 2, data: { __v: 1, rooms: connues } });
    expect((await arriver()).combat).toBe(false);
    expect(base.scene!.donjons![facile.id]![1]!.rooms!.length).toBeGreaterThanOrEqual(connues.length);
    expect(base.scene!.donjons![facile.id]![1]!.changes.every((e) => e.kind === "occupant")).toBe(true);
  });

  it("des pièces écrites par le MJ restent les siennes : on y va librement, et l'escalier marche", async () => {
    base.blocs.push({ id: "mj", entity_id: "lieu", block_type: "rooms", version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, display_order: 2, data: { __v: 1, rooms: [{ id: "a-moi", name: "Ma salle", description: "" }] } });
    await arriver();
    expect(base.scene!.niveau!.written).toBe(true);
    expect(pieces("lieu").map((r) => r.id)).toEqual(["a-moi"]);
    await tour("Je descends");
    expect(base.scene!.niveau!.rang).toBe(2);
    await tour("Je remonte");
    expect(base.scene!.locationId).toBe("lieu");
    expect(pieces("lieu").map((r) => r.id)).toEqual(["a-moi"]);
  });
});

describe("qui vit là (V4-359)", () => {
  const habite = deux.find((l) => {
    const n = niveau(l, 1);
    return n.salles.some((s, k) => s.role === "summit" && route(n, k));
  })!;
  it("un groupe tué n'est plus là au retour ; un groupe qui a fui s'en souvient", async () => {
    poser(habite);
    base.fiches = true;
    const n = niveau(habite, 1);
    await arriver();
    const sommet = n.salles.findIndex((s) => s.role === "summit");
    for (const k of route(n, sommet)!) if (salle() !== noms(n)[k]) await passer(`Je vais dans ${noms(n)[k]!.toLowerCase()}`);
    const combats = base.combats.length;
    expect(combats).toBeGreaterThan(0);
    const tues = base.scene!.donjons![habite.id]![1]!.changes.filter((e) => e.kind === "occupant");
    expect(tues.length).toBe(combats);
    await tour("Je sors du lieu");
    await tour("J'entre");
    expect(base.combats).toHaveLength(combats);
  });

  it("vaincu mais pas tué, il est noté en fuite, et ses survivants gardent leur page", async () => {
    poser(habite);
    base.fiches = true;
    const n = niveau(habite, 1);
    await arriver();
    for (const k of route(n, n.salles.findIndex((s) => s.role === "summit"))!) {
      const r = await tour(`Je vais dans ${noms(n)[k]!.toLowerCase()}`);
      if (!r?.combat) continue;
      const tous = base.combats.at(-1)!;
      await finir(tous.slice(1));
      const lu = base.scene!.donjons![habite.id]![1]!;
      expect(lu.changes.some((e) => e.kind === "alerted")).toBe(true);
      expect(Object.values(lu.met!)[0]!.creatures).toEqual([tous[0]]);
      return;
    }
    expect.unreachable("personne sur le chemin du sommet");
  });
});

describe("la porte, l'énigme et ce qu'elle garde (V4-359)", () => {
  /** Le premier niveau à énigme d'un mécanisme voulu, dont on rejoint la salle sans rien ouvrir. */
  const avec = (mecanisme: string) =>
    deux.find((l) => {
      const n = niveau(l, 1);
      const e = enigmeDuNiveau(l, n, { world: monde, resume });
      return e?.mecanisme === mecanisme && route(n, n.salles.findIndex((s) => s.id === e.salle));
    });
  const devant = async (l: Lieu) => {
    poser(l);
    const n = niveau(l, 1);
    const e = enigmeDuNiveau(l, n, { world: monde, resume })!;
    await arriver();
    await aller(n, n.salles.findIndex((s) => s.id === e.salle));
    expect(base.scene!.niveau!.puzzle).toBe(true);
    return { n, e };
  };
  const ouverte = (l: Lieu) => base.scene!.donjons![l.id]![1]!.changes.some((e) => e.kind === "door");

  it("un mot faux remet à zéro ou déclenche le piège une fois ; le bon ouvre, et la page dit le fait", async () => {
    const l = avec("password") ?? expect.unreachable("aucune porte à mot dans les lieux d'essai");
    const { e } = await devant(l!);
    await tour("Je dis « patate »");
    expect(ouverte(l!)).toBe(false);
    await tour("Je dis « patate »");
    expect(base.pieges).toBe(e.piege ? 1 : 0);
    const page = () => JSON.stringify(base.blocs.filter((b) => b.block_type === "text").map((b) => b.data));
    const nom = e.solution.of === "password" ? e.solution.name : "";
    expect(page().split(nom).length).toBe(1);
    await tour(`Je dis « ${nom} »`);
    expect(ouverte(l!)).toBe(true);
    expect(base.scene!.niveau!.puzzle).toBeUndefined();
    expect(page()).toContain("La porte est ouverte.");
  });

  it("une clé ne tourne que si on l'a prise", async () => {
    const l = avec("key_lock");
    if (!l) return;
    const { n, e } = await devant(l);
    const bonne = clesDeLEnigme(e, (id) => resume.states.find((x) => x[0] === id)?.[1] ?? null).find((c) => e.solution.of === "key_lock" && c.cle === e.solution.key)!.nom;
    const phrase = `Je tourne la ${bonne.toLowerCase()}`;
    expect(await tour(phrase)).toBeNull();
    const cles = n.salles.findIndex((s) => s.id === e.cles);
    if (!route(n, cles)) return;
    await aller(n, cles);
    await tour("Je prends les clés");
    expect(base.sac.length).toBeGreaterThan(1);
    await aller(n, n.salles.findIndex((s) => s.id === e.salle));
    await tour(phrase);
    expect(ouverte(l)).toBe(true);
  });

  it("chercher un indice : une réussite l'écrit sur la page, un échec attend le lendemain", async () => {
    const l = avec("lever_order") ?? avec("password")!;
    await devant(l);
    const rate = await tour("J'étudie le mécanisme", jet("investigation", 3, "fail"));
    expect(rate!.faits).toContain("Le personnage n'en tire rien de plus.");
    expect((await tour("J'étudie le mécanisme", jet("investigation", 30)))!.faits.join()).toContain("aujourd'hui");
    expect((await tour("Je réfléchis à l'histoire du lieu", jet("history", 30)))!.faits.join()).toContain("Le personnage comprend quelque chose");
    expect(JSON.stringify(base.blocs.filter((b) => b.block_type === "text").map((b) => b.data))).toContain("Qui a bâti ceci pensait");
  });

  it("forcer la porte l'ouvre et fait venir quelqu'un ; derrière, on prend ce que l'histoire a laissé, une fois", async () => {
    const l = deux.find((x) => {
      const n = niveau(x, 1);
      const p = n.liens.find((k) => k.acces === "closed")!;
      return p.salles.some((k) => route(n, k)) && x.genre === "tombeau";
    })!;
    poser(l);
    const n = niveau(l, 1);
    const porte = n.liens.find((k) => k.acces === "closed")!;
    await arriver();
    await aller(n, porte.salles.find((k) => route(n, k))!);
    expect(base.scene!.niveau!.door).toBe(true);
    // Un coffre qu'on force n'est pas la porte.
    expect(await tour("Je force le coffre", jet("athletics", 25))).toBeNull();
    const r = await tour("Je force la porte", jet("athletics", 25));
    expect(r!.faits.join()).toContain("tout le niveau l'a entendu");
    expect(base.scene!.niveau!.door).toBeUndefined();
    const prise = noms(n)[n.salles.findIndex((s) => s.role === "reward")]!;
    await passer(`Je vais dans ${prise.toLowerCase()}`);
    expect(salle()).toBe(prise);
  });

  it("un trésor en vue se prend une fois, en objets et en pièces", async () => {
    for (const l of deux.filter((x) => x.genre === "tombeau" || x.genre === "forteresse" || x.genre === "temple")) {
      Object.assign(base, { pages: 0, recu: [], scene: { ...emptyScene("lieu", { day: 10, hour: 9, minute: 0 }), present: [{ entityId: "pj", zone: "near" }] } });
      poser(l);
      await arriver();
      // Jusqu'au fond, par la magie s'il le faut : la porte ne protège que la prise.
      for (let rang = 1; rang <= profondeurDe(l, monde, resume); rang++) {
        const n = niveau(l, rang);
        for (let k = 0; k < n.salles.length; k++) if (route(n, k)) await aller(n, k);
        const fermee = n.liens.find((x) => x.acces === "closed")!;
        const dici = fermee.salles.find((k) => route(n, k));
        if (dici !== undefined) {
          await aller(n, dici);
          await tour("Je passe la porte", { spell: { key: "gaseous-form" } });
          if ((await tour("Je prends le trésor"))?.faits.length) {
            expect(base.recu.some((x) => x.kind === "coins")).toBe(true);
            expect(await tour("Je prends le trésor")).toBeNull();
            return;
          }
        }
        const bas = n.descentes.find((d) => d.acces !== "hidden" && route(n, d.salle));
        if (!bas) break;
        await aller(n, bas.salle);
        await tour("Je descends");
      }
    }
    expect.unreachable("aucun trésor en vue dans les lieux d'essai");
  });
});

describe("ce que l'onglet Plan en montre (V4-359)", () => {
  const fiche = { worldId: "w", characterData: { classes: [{ level: 3 }] }, sheet: { passives: { perception: { value: 12 } }, light: null, encumbrance: { carried: 44, capacity: 220 } }, activeEffects: [], inventoryData: { items: [{ id: "r", qty: 3, label: "Rations" }] } } as never;
  const vue = () => lireLeDonjon(supabase, { campaignId: "c", userId: "u", pcId: "pj", scene: base.scene!, fiche });

  it("hors d'un lieu profond, rien, et aucune lecture", async () => {
    expect(await vue()).toBeNull();
    expect(base.lectures).toBe(0);
  });

  it("un niveau de plus à la descente, sans jamais nommer ce qu'on n'a pas vu ni dire combien il en reste", async () => {
    const n = niveau(facile, 1);
    await arriver();
    const entree = (await vue())!;
    expect(entree.niveaux.map((x) => x.etat)).toEqual(["here"]);
    expect(entree.usure).toEqual(["Aucune lumière portée", "Rations : 3", "Sac : 20 kg sur 100"]);
    const voisines = new Set([0, ...n.liens.filter((l) => l.acces === "open" && l.salles.includes(0)).flatMap((l) => l.salles)]);
    noms(n).forEach((nom, k) => void (!voisines.has(k) && expect(entree.gestes.some((g) => g.libelle.startsWith(nom) && g.libelle.length <= nom.length + 13)).toBe(false)));
    await aller(n, n.descentes.find((d) => d.acces === "open" && route(n, d.salle))!.salle);
    expect((await vue())!.niveaux.map((x) => x.etat)).toEqual(["here", "unknown"]);
    await tour("Je descends");
    const bas = (await vue())!;
    expect(bas.niveaux.map((x) => x.etat).slice(0, 2)).toEqual(["seen", "here"]);
    expect(bas.gestes.map((g) => g.libelle)).toContain("Remonter");
    base.scene = { ...base.scene!, activeCombatId: "combat" };
    expect((await vue())!.gestes).toEqual([]);
  });

  it("devant un mécanisme, il se montre sans sa réponse", async () => {
    const devant = deux.find((l) => {
      const n = niveau(l, 1);
      const e = enigmeDuNiveau(l, n, { world: monde, resume });
      return e !== null && route(n, n.salles.findIndex((x) => x.id === e.salle)) !== null;
    })!;
    poser(devant);
    const n = niveau(devant, 1);
    const e = enigmeDuNiveau(devant, n, { world: monde, resume })!;
    await arriver();
    expect((await vue())!.enigme === null || n.salles[0]!.id === e.salle).toBe(true);
    await aller(n, n.salles.findIndex((x) => x.id === e.salle));
    const m = (await vue())!.enigme!;
    expect(m.mecanisme).toBe(e.mecanisme);
    for (const cle of ["solution", "leurre", "fait", "piege", "salle", "porte"]) expect(Object.keys(m)).not.toContain(cle);
  });
});

describe("la main du MJ sur le lieu (V4-359)", () => {
  const donjon = (data: object) => void base.blocs.push({ id: "donjon", entity_id: "lieu", block_type: "dungeon", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 3, data: { __v: 1, depth: null, bottom: null, doors: [], ...data } });

  it("un seul niveau voulu : le lieu s'ouvre comme avant", async () => {
    donjon({ depth: 1 });
    expect((await arriver()).faits).toEqual(["comme avant"]);
  });
  it("une profondeur voulue dans un monde plat : on descend, et la porte porte sa question", async () => {
    const plat = { ...monde, profondeur: "plats", enigmes: "aucune" };
    const accessible = (l: Lieu) => route(niveau(l, 1), niveau(l, 1).salles.findIndex((x) => x.role === "trial")) !== null;
    const choisie = deux.find(accessible)!;
    poser(choisie, plat);
    donjon({ depth: 3, doors: [{ level: 1, question: "Qui dort ici ?", answers: ["Anselme"] }] });
    const n = niveau(choisie, 1);
    await arriver();
    expect(base.scene!.niveau).toMatchObject({ rang: 1 });
    const epreuve = n.salles.findIndex((x) => x.role === "trial");
    await aller(n, epreuve);
    expect(JSON.stringify(base.blocs.filter((b) => b.block_type === "text"))).toContain("Qui dort ici ?");
    const r = await tour("Je dis à la porte : « Anselme ».");
    expect(r!.faits).toContain("La réponse était : Anselme.");
  });
  it("un bloc illisible n'empêche pas d'entrer", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    donjon({ depth: "beaucoup" });
    await arriver();
    expect(base.scene!.niveau).toMatchObject({ rang: 1 });
  });
});

describe("le fond d'un grand donjon (V4-360)", () => {
  // Deux niveaux, écrits par le MJ : le fond d'un grand donjon, sans en descendre vingt.
  const main = { __v: 1 as const, depth: 2, bottom: null, doors: [] };
  const essais = lieux.flatMap((l) => Array.from({ length: 12 }, (_, k) => ({ ...l, id: `${l.id}:grand`, genre: "antre" as const, factId: `power_rise:${300 + k}:${l.anchorSiteId}:dragon`, year: 300 + k })));
  const avecElle = (l: Lieu) => ({ ...resume, present: { ...resume.present!, powers: [[l.anchorSiteId, 0, 0, l.year, "Vharzul", [], l.anchorSiteId]] } });
  const salleDuChef = (l: Lieu) => {
    const n = niveauDe({ ...l, main }, 2, { world: monde, resume })!;
    const r = avecElle(l) as typeof resume;
    const v = niveauVivant({ lieu: { ...l, main }, rang: 2, world: monde, resume: r, ecarts: [], jour: 10, niveaux: [3], alentour: { menaces: [], bande: false } })!;
    const g = v.groupes.find((x) => x.id === "n2-g0");
    const k = n.salles.findIndex((_, i) => piecesDuNiveau(n)[i]!.id === g?.salle);
    return { n, k };
  };
  const grand = essais.find((l) => {
    const n = niveauDe({ ...l, main }, 1, { world: monde, resume })!;
    const { n: fond, k } = salleDuChef(l);
    return n.descentes.some((d) => d.acces === "open" && route(n, d.salle)) && k > 0 && route(fond, k);
  })!;
  const auFond = async () => {
    poser(grand, monde, avecElle(grand));
    base.blocs.push({ id: "donjon", entity_id: "lieu", block_type: "dungeon", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 3, data: main });
    base.fiches = true;
    await arriver();
    const n = niveauDe({ ...grand, main }, 1, { world: monde, resume })!;
    await aller(n, n.descentes.find((d) => d.acces === "open" && route(n, d.salle))!.salle);
    const descente = await tour("Je descends");
    if (descente?.combat) await finir(base.combats.at(-1)!);
    expect(base.scene!.niveau).toMatchObject({ rang: 2 });
    const { n: fond, k } = salleDuChef(grand);
    for (const s of route(fond, k)!) {
      if (salle() === noms(fond)[s]) continue;
      const r = await tour(`Je vais dans ${noms(fond)[s]!.toLowerCase()}`);
      if (s === k) return base.combats.at(-1)!;
      if (r?.combat) await finir(base.combats.at(-1)!);
    }
    return expect.unreachable("personne au fond");
  };

  it("celle qui le creuse y attend sous son nom ; elle vaincue, le récit le dit et l'histoire l'apprendra", async () => {
    const elle = await auFond();
    expect(base.noms.get(elle[0]!)).toBe("Vharzul");
    expect(base.scene!.faitsQuiPesent ?? []).toEqual([]);
    const phrases = await finir(elle);
    expect(phrases).toHaveLength(1);
    expect(phrases[0]).toContain("Vharzul");
    expect(base.scene!.faitsQuiPesent).toMatchObject([{ genre: "puissance_vaincue", puissance: grand.factId, ville: grand.anchorSiteId, source: "personnage" }]);
  });

  it("en fuite, elle vit encore : ni phrase, ni fait", async () => {
    const elle = await auFond();
    expect(await finir(elle.slice(1))).toEqual([]);
    expect(base.scene!.faitsQuiPesent ?? []).toEqual([]);
  });
});
